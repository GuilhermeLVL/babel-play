/**
 * COBRANÇA (E3) — Asaas: assinar, cancelar, e o webhook que é a fonte da verdade do plano.
 *
 * O DESENHO EM UMA FRASE: o cliente só INICIA (`/assinar` devolve o link de pagamento do Asaas);
 * quem PROMOVE o plano é exclusivamente o webhook, quando o dinheiro de fato entra. Nenhuma
 * resposta ao cliente muda `subscriptions` — senão bastaria chamar a rota para virar Pro.
 *
 * O webhook chega SEM JWT (o Asaas não tem a sessão de ninguém): é montado FORA do authMiddleware
 * e autenticado pelo header `asaas-access-token`, comparado ao nosso segredo. O usuário do evento
 * vem do `externalReference` que NÓS gravamos ao criar a assinatura.
 *
 * Idempotência: entrega *at-least-once* → `billingEventsRepo.marcarSeNovo` (INSERT com PK do
 * evento) decide e marca numa instrução. Evento repetido = 200 sem efeito.
 */
import { timingSafeEqual } from 'node:crypto'

import { json, Router } from 'express'
import { z } from 'zod'

import { centavosParaReais, pacotePorSku } from '../../src/core/creditos'
import { autorizarGastoDeCredito, ehRecusa } from '../../src/core/economiaAutoridade'
import {
  DIAS_DO_TESTE_PREMIUM,
  ehPlanoPago,
  FLAG_VENDA_PLANOS_V4,
  FLAG_VENDA_PLANOS_V5,
  matrizDe,
  normalizarPlano,
  PARCELAS_DO_ANUAL,
  planoDoTeste,
  type PlanoPago,
  PLANOS_PAGOS,
  planosAVenda,
  rotuloDoPlano,
  type VersaoDaMatriz,
  versaoPelaFlag,
  VERSOES_DA_MATRIZ,
} from '../../src/core/planos'
import { billingEventsRepo } from '../db/repositories/billingEvents'
import { creditsRepo } from '../db/repositories/credits'
import { subscriptionsRepo } from '../db/repositories/subscriptions'
import { type TestePremium, testesPremiumRepo } from '../db/repositories/testesPremium'
import { MENSAGEM_ANUAL_INDISPONIVEL, MENSAGEM_CHECKOUT_DESLIGADO } from '../lib/abertura'
import {
  alterarValorDaAssinatura,
  asaasConfigurado,
  buscarAssinatura,
  buscarClientePorReferencia,
  buscarPagamento,
  criarAssinatura,
  criarCliente,
  criarCobrancaAvulsa,
  criarParcelamento,
  listarCobrancasDaAssinatura,
  listarCobrancasDoParcelamento,
  primeiraCobranca,
  webhookToken,
} from '../lib/asaas'
import { authRequired, emailDaRequisicao } from '../lib/auth'
import { asUserId, type UserId } from '../lib/authContext'
import { aplicarEvento, eventoSchema, providerRefDoEvento, referenciaDoEvento } from '../lib/billingEventos'
import {
  cancelarTentativa,
  CheckoutEmAndamento,
  COMPRAS_PENDENTES_CONFERIDAS,
  comTravaDeCheckout,
  situacaoDaTentativa,
} from '../lib/checkoutIdempotente'
import { anualLigado, checkoutLigado } from '../lib/config'
import { memoDoRequest } from '../lib/contextoDeConvidado'
import { emailDescartavel } from '../lib/dominiosDescartaveis'
import { encerrarAssinatura } from '../lib/encerramentoDeAssinatura'
import { erroDeRota } from '../lib/erroDeRota'
import { responsavelVigente } from '../lib/familiaTeto'
import { flagLigada, flagLigadaOuFalha } from '../lib/flags'
import { ehAdultoDeclarado } from '../lib/idade'
import { criarLimitadorDeFalhas } from '../lib/limitadorDeFalhas'
import { log } from '../lib/logger'
import { MatrizIndisponivel, versaoGravada } from '../lib/matrizDePlanos'
import { METRIC_RATELIMIT_AUTH } from '../lib/rateLimitStore'
import { responderErro } from '../lib/respostaDeErro'
import {
  DURACAO_DO_TESTE_MS,
  emailConfirmado,
  marcaDoTeste,
  type OrigemDaMarca,
  planoDoTesteGravado,
  reservarTesteDoIp,
  type SituacaoDoTeste,
  situacaoDoTeste,
  testeAtivo,
  testeAtivoDe,
} from '../lib/testePremium'
import { parseOr400 } from '../validation'
import { creditosDeUsoRouter } from './creditosDeUso'

/* ------------------------------------------------------------------ rotas do usuário (atrás do auth) */

export const billingRouter = Router({ caseSensitive: true })

/* Créditos de uso (economia-de-uso, fase 3): compra, saldo, extrato e estorno do não usado, atrás de `creditos_de_uso`. */
billingRouter.use('/uso-creditos', creditosDeUsoRouter)

/**
 * GASTO DE CRÉDITOS. `amount` continua no contrato para o cliente declarar o que a tela mostrou —
 * e o servidor recusa quando não bate, em vez de cobrar em silêncio um valor que a pessoa não viu.
 * Mesma decisão do gasto de Seeds.
 */
const gastarCreditoSchema = z
  .object({
    spendId: z.string().min(8).max(64),
    amount: z.number().int().min(1).max(100_000),
    reason: z.string().min(1).max(80),
    ref: z.string().max(120).optional(),
  })
  .strip()

const assinarSchema = z
  .object({
    plano: z.string(),
    /** Nome e CPF/CNPJ vão DIRETO ao Asaas (obrigação regulatória é dele); não guardamos CPF. */
    nome: z.string().min(2).max(120),
    cpfCnpj: z.string().regex(/^\d{11}$|^\d{14}$/, 'CPF (11 dígitos) ou CNPJ (14), só números'),
    email: z.string().email().max(200).optional(),
    /** O RESPONSÁVEL paga pelo menor vinculado: a assinatura nasce na conta do menor. */
    paraUsuario: z.string().min(1).max(128).optional(),
    /* C5 — O CICLO E O MEIO. Ausentes = o mensal recorrente de sempre (a aba aberta com o bundle
       anterior continua assinando como antes). `parcelamento` é o anual em 12x no cartão;
       `pix_automatico` é a API de autorização à parte, ainda não integrada (501). */
    ciclo: z.enum(['mensal', 'anual']).default('mensal'),
    meio: z.enum(['assinatura', 'parcelamento', 'pix_automatico']).default('assinatura'),
  })
  .strip()

/**
 * A linha JÁ É PAGA no Asaas? Ativa (ou atrasada, ainda na graça) com um id de cobrança do provedor.
 * Quem está assim não abre uma SEGUNDA cobrança por `/assinar`: a assinatura antiga continuaria
 * cobrando junto (dois débitos por mês, ou o mensal por cima do anual), e a troca de ciclo é um
 * fluxo próprio da tela de Planos (C7). A fatura atrasada se paga pelo link dela, não assinando de
 * novo. A linha do admin (sem provedor) e a cancelada podem assinar.
 *
 * O 12x com o ano já vencido também pode (B1, 15/10/2026): o parcelamento não renova, não há nada no
 * Asaas cobrando junto, e a linha continua `active` porque nenhum evento chega depois da 12ª parcela —
 * sem esta saída, quem comprou o ano ficaria sem plano e sem como comprar de novo.
 */
function jaPagaNoAsaas(sub: Awaited<ReturnType<typeof subscriptionsRepo.getActive>>): boolean {
  if (!sub || sub.provider !== 'asaas') return false
  if (sub.status !== 'active' && sub.status !== 'past_due') return false
  const parcelamentoVencido =
    !sub.providerSubscriptionId && sub.currentPeriodEnd != null && sub.currentPeriodEnd <= Date.now()
  if (parcelamentoVencido) return false
  return Boolean(sub.providerSubscriptionId || sub.providerInstallmentId)
}

/**
 * PERFIL PROTEGIDO NÃO COMPRA — a régua do servidor, igual à `perfilProtegido()` do cliente
 * (`src/lib/protecaoDoMenor.ts`): menor de 18, ou quem ainda não declarou a data (a configuração
 * mais protetiva é a padrão, ECA Digital; compra sob controle do responsável, art. 18). Vale para
 * pagar em dinheiro (`/assinar`, `/comprar`) e para gastar Créditos (`/gastar`). Self-host não tem
 * idade: passa. Devolve `true` depois de já ter respondido o 403.
 */
async function recusouPerfilProtegido(
  req: import('express').Request,
  res: import('express').Response,
): Promise<boolean> {
  if (!authRequired()) return false
  const quem = await ehAdultoDeclarado(req.userId)
  if (!quem.informado) {
    responderErro(res, 403, 'informe a sua data de nascimento antes de pagar', 'idade_nao_informada')
    return true
  }
  if (!quem.adulto) {
    responderErro(
      res,
      403,
      'contas de menores de 18 anos não fazem compras: peça ao seu responsável para assinar por você',
      'menor_nao_compra',
    )
    return true
  }
  return false
}

/**
 * QUEM PAGA E PARA QUEM (Fases 3 e 4 do lançamento) — a porta comum de `/assinar` e `/comprar`.
 *
 * 1. `CHECKOUT_ENABLED=0` fecha a venda com mensagem clara (503 `checkout_desligado`).
 * 2. Quem PAGA é adulto declarado (18+): menor não compra nada com dinheiro (ECA Digital art. 18,
 *    II), e sem data declarada também não — a configuração protetiva é a padrão.
 * 3. `paraUsuario` = o responsável pagando pelo menor. Só vale com vínculo ACEITO entre os dois;
 *    a assinatura/compra nasce na conta do menor (é para ela que o webhook concede).
 *
 * Self-host não passa pelas regras 2 e 3 (não há idade nem venda de verdade). Devolve o id de
 * quem RECEBE, ou `null` depois de já ter respondido o erro.
 *
 * `exigeVendaAberta: false` dispensa só a regra 1, para o que NÃO é venda: desistir de uma troca de
 * plano pendente tem de continuar possível com a venda pausada.
 */
async function autorizarPagamento(
  req: import('express').Request,
  res: import('express').Response,
  paraUsuario: string | undefined,
  { exigeVendaAberta = true }: { exigeVendaAberta?: boolean } = {},
): Promise<UserId | null> {
  if (exigeVendaAberta && !checkoutLigado()) {
    responderErro(res, 503, MENSAGEM_CHECKOUT_DESLIGADO, 'checkout_desligado')
    return null
  }
  if (!authRequired()) return req.userId
  if (await recusouPerfilProtegido(req, res)) return null
  if (!paraUsuario || paraUsuario === req.userId) return req.userId
  const menor = asUserId(paraUsuario)
  /* A AUTORIDADE É RECONFERIDA AGORA: o alvo ainda é menor e o vínculo aceito ATUAL dele é deste responsável. */
  if (!(await responsavelVigente(req.userId, menor))) {
    responderErro(res, 403, 'você não está vinculado como responsável por esta conta', 'sem_vinculo')
    return null
  }
  return menor
}

/**
 * OS PLANOS À VENDA PARA ESTE PEDIDO (planos v3, ADR 0013). A matriz diz as chaves que abrem a venda de
 * cada plano (`flagsDeVenda`): o Essencial pede `venda_planos_v3`; o Ao Vivo, ela E `stt_ao_vivo`; o
 * Premium, nenhuma. As chaves nascem desligadas (migração 0048) — a venda dos planos novos é FECHADA
 * até o dono abrir. A flag é avaliada para o pedido (`flagLigada`), então dá para abrir aos poucos.
 *
 * É a régua de QUEM PODE COMPRAR, não de quem pode usar: o plano concedido pelo admin, ou pago com a
 * venda aberta, não depende disto.
 */
async function planosAVendaPara(req: import('express').Request): Promise<PlanoPago[]> {
  return (await vendaDoPedido(req, false)).aVenda
}

/**
 * A VENDA DESTE PEDIDO: os planos à venda E a versão da matriz em que eles se vendem, das MESMAS leituras de flag (revisão de
 * segurança de 28/11/2026: a versão é por pedido, nunca global). As chaves que ABREM (`flagsDeVenda`) e as que ENCERRAM
 * (`encerradoPor`) das duas versões, avaliadas uma vez cada.
 *
 * `estrito` (o `/assinar` e o `/trocar`, que cobram): a leitura de flag que falha LANÇA `MatrizIndisponivel` — a rota responde 503
 * e nada é cobrado. Sem `estrito` (a tela de status), a falha vale "desligada", como sempre.
 */
async function vendaDoPedido(
  req: import('express').Request,
  estrito: boolean,
): Promise<{ aVenda: PlanoPago[]; versao: VersaoDaMatriz }> {
  const chaves = [
    ...new Set([
      FLAG_VENDA_PLANOS_V5,
      ...VERSOES_DA_MATRIZ.flatMap((v) =>
        PLANOS_PAGOS.flatMap((p) => [...matrizDe(v)[p].flagsDeVenda, ...(matrizDe(v)[p].encerradoPor ?? [])]),
      ),
    ]),
  ]
  const ligadas = new Set<string>()
  try {
    for (const chave of chaves) if (await (estrito ? flagLigadaOuFalha : flagLigada)(req, chave)) ligadas.add(chave)
  } catch (err) {
    throw new MatrizIndisponivel(err)
  }
  return {
    aVenda: planosAVenda((chave) => ligadas.has(chave)),
    versao: versaoPelaFlag(ligadas.has(FLAG_VENDA_PLANOS_V5)),
  }
}

/** A venda não pôde ser decidida (flags ilegíveis): 503, sem cobrar nem gravar nada. */
function matrizIndisponivel(res: import('express').Response): void {
  responderErro(
    res,
    503,
    'não foi possível confirmar os planos à venda agora; tente de novo em instantes',
    'matriz_indisponivel',
  )
}

/**
 * O PLANO QUE O TESTE DE 3 DIAS DARIA AGORA a este pedido (planos v4): o Plus com `venda_planos_v4`
 * ligada, o Premium sem ela. Avaliado no início do teste e GRAVADO (`testes_premium.plano`).
 */
async function planoDoTesteParaOPedido(req: import('express').Request): Promise<PlanoPago> {
  return (await testeDoPedido(req, false)).plano
}

/**
 * O PLANO E A VERSÃO DA MATRIZ do teste para este pedido, das mesmas leituras. `estrito` (o início do teste, que GRAVA os dois):
 * a leitura que falha lança `MatrizIndisponivel`.
 */
async function testeDoPedido(
  req: import('express').Request,
  estrito: boolean,
): Promise<{ plano: PlanoPago; versao: VersaoDaMatriz }> {
  const ler = estrito ? flagLigadaOuFalha : flagLigada
  let v4: boolean
  let v5: boolean
  try {
    v4 = await ler(req, FLAG_VENDA_PLANOS_V4)
    v5 = await ler(req, FLAG_VENDA_PLANOS_V5)
  } catch (err) {
    throw new MatrizIndisponivel(err)
  }
  return {
    plano: planoDoTeste((chave) => (chave === FLAG_VENDA_PLANOS_V4 && v4) || (chave === FLAG_VENDA_PLANOS_V5 && v5)),
    versao: versaoPelaFlag(v5),
  }
}

/**
 * COMPRAR CRÉDITOS OU O PASSE — cobrança avulsa (mudança economia-legivel-e-moedas).
 *
 * Espelha `/assinar` de propósito, inclusive no que NÃO faz: devolve o link e grava a compra
 * como `pendente`. Quem concede é o webhook, quando o pagamento confirmar. Conceder aqui seria
 * dar crédito a quem abandonou o checkout — e o crédito é dinheiro.
 */
const comprarSchema = z.object({
  sku: z.string().min(2).max(24),
  nome: z.string().min(2).max(120),
  cpfCnpj: z.string().regex(/^\d{11}$|^\d{14}$/, 'CPF (11) ou CNPJ (14) dígitos'),
  email: z.string().email().max(160).optional(),
  paraUsuario: z.string().min(1).max(128).optional(),
})

billingRouter.post('/comprar', async (req, res) => {
  const dados = parseOr400(comprarSchema, req.body, res)
  if (!dados) return
  const destino = await autorizarPagamento(req, res, dados.paraUsuario)
  if (!destino) return
  if (!asaasConfigurado()) {
    res.status(501).json({ error: 'cobrança não configurada no servidor (ASAAS_API_KEY ausente)' })
    return
  }
  const pacote = pacotePorSku(dados.sku)
  if (!pacote) {
    res.status(400).json({ error: 'pacote inexistente' })
    return
  }

  try {
    /* SEC-F4-4: a mesma trava por conta de `/assinar` (as duas rotas podem criar o cliente Asaas da conta). */
    await comTravaDeCheckout(destino, async () => {
      /* A COBRANÇA DESTE PACOTE QUE AINDA SE PAGA é devolvida de novo, em vez de abrir outra a cada clique. Só a que o
       Asaas diz PENDENTE: a vencida, a removida e a já paga ficam como estão (a paga o webhook credita; a vencida
       ainda pode ser paga e creditar, por isso a compra dela NÃO é cancelada aqui) e uma nova nasce. */
      for (const compra of await creditsRepo.comprasPendentesDoPacote(
        destino,
        pacote.sku,
        COMPRAS_PENDENTES_CONFERIDAS,
      )) {
        if (!compra.providerPaymentId) continue
        const cobranca = await buscarPagamento(compra.providerPaymentId)
        if (cobranca && !cobranca.deleted && cobranca.status === 'PENDING' && cobranca.invoiceUrl) {
          log('info', {
            event: 'billing_compra_reaproveitada',
            route: '/api/billing/comprar',
            requestId: req.requestId,
          })
          res.json({ linkDePagamento: cobranca.invoiceUrl, cobranca: cobranca.id, reaproveitada: true })
          return
        }
      }
      // Um cliente Asaas por conta: o da assinatura, ou o que o Asaas já tem com o nosso `externalReference`.
      const atual = await subscriptionsRepo.getActive(destino)
      const clienteId =
        atual?.providerCustomerId ??
        (await buscarClientePorReferencia(destino)) ??
        (await criarCliente(destino, dados.nome, dados.cpfCnpj, dados.email)).id

      const cobranca = await criarCobrancaAvulsa(
        destino,
        clienteId,
        centavosParaReais(pacote.precoCentavos),
        `Frasy — ${pacote.nome}`,
      )
      await creditsRepo.registrarCompra(destino, {
        sku: pacote.sku as import('../db/repositories/credits').SkuDeCredito,
        creditos: pacote.creditos,
        valorCentavos: pacote.precoCentavos,
        providerPaymentId: cobranca.id,
      })
      log('info', { event: 'billing_compra_criada', route: '/api/billing/comprar', requestId: req.requestId })
      res.json({ linkDePagamento: cobranca.invoiceUrl ?? null, cobranca: cobranca.id })
    })
  } catch (err) {
    if (err instanceof CheckoutEmAndamento) {
      responderErro(
        res,
        409,
        'outra compra desta conta ainda está em andamento; tente de novo em instantes',
        'checkout_em_andamento',
      )
      return
    }
    res.status(502).json({ error: `falha ao criar cobrança: ${erroDeRota(err, { event: 'billing_error' })}` })
  }
})

/** Saldo e histórico — derivados do razão, nunca de um campo mutável. */
billingRouter.get('/creditos', async (req, res) => {
  try {
    const [saldo, compras, itensPremium] = await Promise.all([
      creditsRepo.saldo(req.userId),
      creditsRepo.comprasDoUsuario(req.userId, 10),
      creditsRepo.itensPremium(req.userId),
    ])
    res.json({
      saldo,
      /* A posse do que se pagou vem do SERVIDOR, sempre: nada comprado com dinheiro vive em
         localStorage (spec economia-de-creditos). O cliente só espelha. */
      itensPremium,
      compras: compras.map((c) => ({ sku: c.sku, status: c.status, creditos: c.creditos, em: c.createdAt })),
    })
  } catch (err) {
    res.status(500).json({ error: erroDeRota(err, { status: 500, event: 'billing_error' }) })
  }
})

/**
 * GASTA CRÉDITOS — a rota que faltava para a moeda comprada existir de verdade.
 *
 * `creditsRepo.debitar` estava escrito, testado e NUNCA CHAMADO: dava para comprar Créditos e não
 * havia onde gastá-los. Quem pagasse R$ 49,90 pelos 700 recebia um número que aparecia no
 * cabeçalho e não comprava nada — pior do que não vender, porque é vender uma promessa que o
 * código não cumpre.
 *
 * A régua é a mesma da Fase 1, e com mais razão: esta moeda custou dinheiro. Motivo em formato
 * fechado, preço do catálogo, saldo conferido. E a conferência de saldo só roda quando o gasto
 * ainda não foi cobrado, senão o reenvio de uma compra já paga viraria 402.
 */
billingRouter.post('/gastar', async (req, res) => {
  const payload = parseOr400(gastarCreditoSchema, req.body, res)
  if (!payload) return
  try {
    /* LOJA COM CRÉDITOS (recompensas v2, onda 6): perfil protegido não gasta — nem o saldo que o
       responsável comprou para ele, nem reenviando um `spendId` antigo. O 403 vem ANTES do motivo
       e da idempotência: a tela dele nem mostra a vitrine, então qualquer pedido daqui é recusa. */
    if (await recusouPerfilProtegido(req, res)) return
    const autorizacao = autorizarGastoDeCredito(payload.reason)
    if (ehRecusa(autorizacao)) {
      res.status(400).json({ error: autorizacao.erro })
      return
    }
    if (payload.amount !== autorizacao.preco) {
      res.status(400).json({ error: 'preço divergente do catálogo', preco: autorizacao.preco })
      return
    }
    if (!(await creditsRepo.jaGastou(req.userId, payload.spendId))) {
      const saldo = await creditsRepo.saldo(req.userId)
      if (saldo < autorizacao.preco) {
        res.status(402).json({ error: 'saldo de Créditos insuficiente', falta: autorizacao.preco - saldo, saldo })
        return
      }
    }
    /* `conferirSaldo` faz o banco avaliar `compras pagas - gastos >= amount` DENTRO do INSERT, sob
       a trava do usuário.
       A conferência acima continua, e não é redundante: ela é quem sabe dizer quanto falta. Esta
       é quem garante que duas compras simultâneas não passem as duas. */
    const { jaExistia, linha, recusadoPorSaldo } = await creditsRepo.debitar(
      req.userId,
      { ...payload, amount: autorizacao.preco },
      { conferirSaldo: true },
    )
    if (recusadoPorSaldo || !linha) {
      res.status(402).json({
        error: 'saldo de Créditos insuficiente',
        falta: autorizacao.preco,
        saldo: await creditsRepo.saldo(req.userId),
      })
      return
    }
    res.json({ jaExistia, gasto: autorizacao.preco, saldo: await creditsRepo.saldo(req.userId) })
  } catch (err) {
    res.status(400).json({
      error: erroDeRota(err, { status: 400, event: 'billing_error', route: req.path, requestId: req.requestId }),
    })
  }
})

/**
 * DEPRECIADA (recompensas v2, onda 5): os Créditos da trilha paga do Passe de 100 casas.
 *
 * O Passe saiu — a trilha paga agora é a de ASSINANTE da temporada (`core/temporada.ts`), que
 * entrega item e nunca Créditos. A rota fica, sem efeito, porque uma aba aberta com o bundle
 * anterior (ou um rollback) ainda a chama, e a política da API é depreciar antes de remover
 * (`tests/contratos/api-depreciacoes.json`). A resposta é a honesta de quem não tem o que receber.
 */
billingRouter.post('/creditar-passe', (_req, res) => {
  res.json({ creditado: 0, temPasse: false })
})

billingRouter.post('/assinar', async (req, res) => {
  const dados = parseOr400(assinarSchema, req.body, res)
  if (!dados) return
  const destino = await autorizarPagamento(req, res, dados.paraUsuario)
  if (!destino) return
  if (!asaasConfigurado()) {
    res.status(501).json({ error: 'cobrança não configurada no servidor (ASAAS_API_KEY ausente)' })
    return
  }
  /* O nome antigo (`pro`) de uma aba aberta com o bundle anterior é lido como o atual: quem clicou
     "Assinar o Pro" antes do deploy assina o Premium agora, em vez de receber um 400. */
  const plano = normalizarPlano(dados.plano)
  if (!ehPlanoPago(plano)) {
    res.status(400).json({ error: 'este plano não é vendável' })
    return
  }
  /* VENDA FECHADA (planos v3): o plano existe na matriz, mas as chaves da venda dele estão desligadas.
     Recusado AQUI, antes de qualquer conversa com o Asaas e sem gravar intenção. A VERSÃO DA MATRIZ (o preço) é a deste
     pedido, lida das mesmas flags e gravada com a intenção (`matrizDaCobranca`); flag ilegível = 503, nada é cobrado. */
  let venda: Awaited<ReturnType<typeof vendaDoPedido>>
  try {
    venda = await vendaDoPedido(req, true)
  } catch (err) {
    if (!(err instanceof MatrizIndisponivel)) throw err
    log('warn', { event: 'billing_matriz_indisponivel', route: '/api/billing/assinar', requestId: req.requestId })
    matrizIndisponivel(res)
    return
  }
  if (!venda.aVenda.includes(plano)) {
    responderErro(res, 503, 'este plano ainda não está à venda', 'plano_indisponivel')
    return
  }
  const versao = venda.versao
  const { ciclo, meio } = dados
  /* `ANUAL_ENABLED=0` (o MVP vende só o mensal até o jurídico validar os Termos §3–§4): o anual, à
     vista ou em 12x, é recusado AQUI, antes de qualquer conversa com o Asaas. Só a venda nova fecha —
     status, faturas, cancelamento e webhook de quem já tem o anual não passam por esta rota. */
  if (ciclo === 'anual' && !anualLigado()) {
    responderErro(res, 503, MENSAGEM_ANUAL_INDISPONIVEL, 'anual_indisponivel')
    return
  }
  /* O PIX AUTOMÁTICO é uma API de autorização à parte, e em produção exige conta PJ com CNPJ ativo há
     seis meses ou mais (sondagem do C5, `openspec/changes/planos-v2/design.md`). Enquanto a conta do
     serviço não for elegível, ele não é oferecido — e o servidor diz isso, em vez de cair noutro meio. */
  if (meio === 'pix_automatico') {
    responderErro(
      res,
      501,
      'o Pix Automático ainda não está disponível; escolha outra forma de pagamento',
      'pix_automatico_indisponivel',
    )
    return
  }
  // O 12x parcela o ANO; parcelar a mensalidade não é um produto.
  if (meio === 'parcelamento' && ciclo !== 'anual') {
    res.status(400).json({ error: 'o parcelamento em 12x é só do plano anual' })
    return
  }
  const preco = ciclo === 'anual' ? matrizDe(versao)[plano].precoAnualBrl : matrizDe(versao)[plano].precoMensalBrl
  if (preco === null) {
    res.status(400).json({ error: 'este plano não é vendável neste ciclo' })
    return
  }

  try {
    /* SEC-F4-4: UM CHECKOUT POR VEZ POR CONTA (a lease de `checkoutIdempotente.ts`). Sem ela, dez pedidos simultâneos
       de uma conta nova liam "sem linha" ao mesmo tempo e criavam dez clientes e dez assinaturas no Asaas. Com ela,
       quem chega depois espera e encontra a tentativa do primeiro — e devolve o MESMO link. */
    await comTravaDeCheckout(destino, async () => {
      const atual = await subscriptionsRepo.getActive(destino)
      if (jaPagaNoAsaas(atual)) {
        /* O NOME DO PLANO QUE ESTÁ PAGO (planos v3): com três planos pagos, "já tem o Premium" mentia para
         quem paga o Essencial ou o Ao Vivo. Linha com nome fora da matriz cai no genérico. */
        const planoPago = normalizarPlano(atual?.plan)
        const qual = ehPlanoPago(planoPago) ? `o ${rotuloDoPlano(planoPago)}` : 'um plano'
        responderErro(
          res,
          409,
          `esta conta já tem ${qual} pago; para trocar de ciclo, use Planos → Sua assinatura`,
          'ja_assinante',
        )
        return
      }
      /* A TENTATIVA ANTERIOR (SEC-F4-4): cada chamada criava uma assinatura recorrente nova e a anterior ficava órfã,
       cobrando todo mês. Agora: a mesma tentativa (plano, ciclo, meio e preço) devolve o link dela; outra é CANCELADA
       no Asaas antes de a nova nascer; uma já paga (webhook a caminho) não deixa criar nada. */
      const anterior = await situacaoDaTentativa(atual, { plano, ciclo, meio, versao, preco })
      if (anterior.tipo === 'em_confirmacao') {
        responderErro(
          res,
          409,
          'o pagamento da sua assinatura anterior está sendo confirmado; aguarde alguns minutos antes de assinar de novo',
          'pagamento_em_confirmacao',
        )
        return
      }
      if (anterior.tipo === 'pendente' && anterior.mesma) {
        log('info', {
          event: 'billing_assinatura_reaproveitada',
          route: '/api/billing/assinar',
          requestId: req.requestId,
        })
        res.json({
          linkDePagamento: anterior.link,
          ...('assinatura' in anterior.tentativa ? { assinatura: anterior.tentativa.assinatura } : {}),
          ...('parcelamento' in anterior.tentativa ? { parcelamento: anterior.tentativa.parcelamento } : {}),
          ciclo,
          meio,
          reaproveitada: true,
        })
        return
      }
      // Falhou o cancelamento: sobe (502) e NADA novo é criado — melhor uma tentativa a mais do que duas vivas.
      if (anterior.tipo === 'pendente') await cancelarTentativa(anterior.tentativa)

      /* UM CLIENTE ASAAS POR CONTA: o da linha, ou o que o Asaas já tem com o nosso `externalReference` (o de um
       `/comprar`, ou de uma tentativa que caiu depois de criá-lo). Só sem nenhum dos dois nasce um cadastro. */
      const clienteId =
        atual?.providerCustomerId ??
        (await buscarClientePorReferencia(destino)) ??
        (await criarCliente(destino, dados.nome, dados.cpfCnpj, dados.email)).id
      const descricao = `Frasy ${rotuloDoPlano(plano)}${ciclo === 'anual' ? ' anual' : ''}`

      /* A COBRANÇA NO ASAAS: a assinatura recorrente (mensal ou `YEARLY`) ou o parcelamento do 12x no
       cartão. Cada uma devolve o link da 1ª fatura por um caminho — e a linha guarda SÓ o id do fluxo
       desta tentativa (o outro fica nulo), para o cancelamento e as faturas saberem onde perguntar. */
      let ids: { providerSubscriptionId: string | null; providerInstallmentId: string | null }
      let link: string | null
      if (meio === 'parcelamento') {
        const parcela = await criarParcelamento(destino, clienteId, preco, PARCELAS_DO_ANUAL, descricao)
        if (!parcela.installment) throw new Error('o Asaas não devolveu o id do parcelamento')
        ids = { providerSubscriptionId: null, providerInstallmentId: parcela.installment }
        link = parcela.invoiceUrl ?? null
      } else {
        const assinatura = await criarAssinatura(destino, clienteId, preco, descricao, ciclo)
        ids = { providerSubscriptionId: assinatura.id, providerInstallmentId: null }
        link = (await primeiraCobranca(assinatura.id))?.invoiceUrl ?? null
      }

      /* NÃO conceder aqui (GAP-001, auditoria 2026-09-13): a promoção é EXCLUSIVA do webhook, quando o
       pagamento confirmar. O webhook decide o plano E O CICLO pelo VALOR pago (billingEventos.ts),
       então iniciar o checkout nunca pode dar plano (nem o ano) de graça.
       - Assinatura NOVA: grava a INTENÇÃO em `trialing`, que NÃO concede (entitlements.subConcede) e
         serve de fallback ao webhook quando o evento vier sem valor.
       - Assinatura JÁ existente (cancelada, ou tentativa anterior não paga): só atualiza os ids da
         nova tentativa de cobrança; NÃO toca em plan/status/ciclo. Sobrescrever `plan` promoveria
         sem pagar (a escalada que o GAP-001 fechou); baixar para `trialing` revogaria o período que
         a cancelada ainda tem. O `meio` diz só qual fluxo do Asaas cobra esta tentativa.
         `cancelAtPeriodEnd` volta a 0: a marca diz que a assinatura REGISTRADA foi cancelada, e a
         registrada agora é esta, nova — o pagamento dela reativa; o atrasado da antiga, não
         (billingEventos `canceladaSemRenovar`).
       - Nos DOIS casos grava `planoDaCobranca` (planos v4, migração 0008) e `cicloDaCobranca` (0019): o plano e o ciclo que ESTA cobrança cobra, junto
         do id dela. Não concede nada; é o que o webhook usa para desempatar a parcela ambígua do 12x (R$ 12,49 =
         Plus e Premium) — `plan` da linha existente pode ser o de outra cobrança. */
      await subscriptionsRepo.upsert(
        destino,
        atual
          ? {
              provider: 'asaas',
              providerCustomerId: clienteId,
              ...ids,
              meio,
              cancelAtPeriodEnd: 0,
              planoDaCobranca: plano,
              cicloDaCobranca: ciclo,
              matrizDaCobranca: versao,
            }
          : {
              provider: 'asaas',
              providerCustomerId: clienteId,
              ...ids,
              meio,
              ciclo,
              plan: plano,
              status: 'trialing',
              planoDaCobranca: plano,
              cicloDaCobranca: ciclo,
              matrizDaCobranca: versao,
            },
      )

      log('info', { event: 'billing_assinatura_criada', route: '/api/billing/assinar', requestId: req.requestId })
      res.json({
        linkDePagamento: link,
        ...(ids.providerSubscriptionId ? { assinatura: ids.providerSubscriptionId } : {}),
        ...(ids.providerInstallmentId ? { parcelamento: ids.providerInstallmentId } : {}),
        ciclo,
        meio,
      })
    })
  } catch (err) {
    if (err instanceof CheckoutEmAndamento) {
      responderErro(
        res,
        409,
        'outro pedido de assinatura desta conta ainda está em andamento; tente de novo em instantes',
        'checkout_em_andamento',
      )
      return
    }
    res.status(502).json({ error: `falha ao criar assinatura: ${erroDeRota(err, { event: 'billing_error' })}` })
  }
})

/* ------------------------------------------------------------------ troca de plano (planos v3, etapa 8) */

const trocarSchema = z
  .object({
    plano: z.string(),
    /** O RESPONSÁVEL troca o plano do menor vinculado — o mesmo `paraUsuario` do checkout. */
    paraUsuario: z.string().min(1).max(128).optional(),
  })
  .strip()

const cancelarTrocaSchema = trocarSchema.pick({ paraUsuario: true })

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/

/** O nome da assinatura no Asaas (a fatura do pagador), o mesmo de `/assinar` no mensal. */
const descricaoDoMensal = (plano: PlanoPago): string => `Frasy ${rotuloDoPlano(plano)}`

/** A mensalidade de um plano pago NUMA VERSÃO da matriz. Todo plano pago tem uma (`ehPlanoPago`); o `throw` é só o tipo. */
function mensalidadeDe(plano: PlanoPago, versao: VersaoDaMatriz): number {
  const preco = matrizDe(versao)[plano].precoMensalBrl
  if (preco === null) throw new Error(`plano ${plano} sem preço mensal`)
  return preco
}

type Recusa = { status: number; mensagem: string; codigo: string }

/**
 * QUEM PODE TROCAR DE PLANO: só a ASSINATURA mensal do Asaas, ativa e em dia. Devolve a recusa, com
 * código estável para a tela, ou `null`.
 *
 *  - `sem_assinatura_ativa`: não há o que trocar — nenhuma linha, só o checkout iniciado (`trialing`),
 *    ou plano concedido pelo admin (sem cobrança no provedor). O caminho é `/assinar`.
 *  - `em_teste`: o mesmo caso, com o teste de 3 dias valendo. O teste não tem cobrança para alterar.
 *  - `assinatura_cancelada`: a renovação parou; não há próxima cobrança para sair no valor novo.
 *  - `assinatura_em_atraso`: há uma fatura vencida em aberto. Alterar o valor agora mexeria NELA
 *    (`updatePendingPayments`), e pagar o atraso passaria a conceder outro plano.
 *  - `troca_so_no_mensal`: o anual (pago inteiro) e o 12x já pagaram o ano; trocar no meio dele pede
 *    pro-rata ou crédito, que a regra desta etapa não tem (`design.md` §11, item 11). Fica para depois.
 */
async function recusaDaTroca(
  destino: UserId,
  sub: Awaited<ReturnType<typeof subscriptionsRepo.getActive>>,
): Promise<Recusa | null> {
  const noAsaas = sub?.provider === 'asaas' && Boolean(sub.providerSubscriptionId || sub.providerInstallmentId)
  if (!sub || !noAsaas || sub.status === 'trialing' || !ehPlanoPago(normalizarPlano(sub.plan))) {
    if (await testeAtivoDe(destino)) {
      return {
        status: 409,
        mensagem: 'você está no teste grátis: para ficar com um plano, assine o que preferir',
        codigo: 'em_teste',
      }
    }
    return { status: 409, mensagem: 'esta conta não tem assinatura ativa para trocar', codigo: 'sem_assinatura_ativa' }
  }
  if (sub.status === 'canceled') {
    return {
      status: 409,
      mensagem: 'a assinatura está cancelada: assine de novo o plano que preferir',
      codigo: 'assinatura_cancelada',
    }
  }
  if (sub.status !== 'active') {
    return {
      status: 409,
      mensagem: 'há um pagamento em atraso: regularize a fatura antes de trocar de plano',
      codigo: 'assinatura_em_atraso',
    }
  }
  if (sub.ciclo === 'anual' || sub.meio === 'parcelamento' || !sub.providerSubscriptionId) {
    return {
      status: 409,
      mensagem:
        'a troca de plano ainda só vale para a assinatura mensal; no plano anual, o seu plano segue até o fim do período pago',
      codigo: 'troca_so_no_mensal',
    }
  }
  return null
}

/**
 * A PARTIR DE QUANDO o valor novo vale: o vencimento da cobrança PENDENTE mais próxima (o Asaas gera a
 * fatura até 40 dias antes; é ela que `updatePendingPayments` passou ao valor novo). Sem fatura
 * emitida, o próximo vencimento da assinatura. A listagem é só para a tela dizer a data: se ela
 * falhar, a troca — que já aconteceu no Asaas — não é desfeita, e vale o vencimento que o PUT devolveu.
 */
async function primeiroVencimentoNoValorNovo(assinaturaId: string, proximoVencimento?: string): Promise<string | null> {
  try {
    const pendentes = (await listarCobrancasDaAssinatura(assinaturaId))
      .filter((c) => c.status === 'PENDING' && typeof c.dueDate === 'string' && DATA_ISO.test(c.dueDate))
      .map((c) => c.dueDate as string)
      .sort()
    if (pendentes[0]) return pendentes[0]
  } catch (err) {
    log('warn', { event: 'billing_troca_sem_cobrancas', error: String(err).slice(0, 120) })
  }
  return typeof proximoVencimento === 'string' && DATA_ISO.test(proximoVencimento) ? proximoVencimento : null
}

/**
 * TROCAR DE PLANO — vale no PRÓXIMO ciclo, sem pro-rata (`design.md` §11, item 11; ADR 0013).
 *
 * O MESMO DESENHO DE `/assinar`: esta rota só INICIA. Ela muda o valor da assinatura no Asaas (a
 * cobrança já paga não é tocada) e grava a intenção — `trocaPara` e `trocaAPartirDe` —, mas NÃO toca
 * em `plan`, `status` nem no período: o plano concedido continua o que está pago. Quem troca o plano é
 * o webhook, quando um pagamento do VALOR NOVO confirmar (ele concede pelo valor pago). Subir e
 * rebaixar seguem a mesma regra: quem rebaixa fica com o plano de cima até o fim do que pagou.
 *
 * A ORDEM: quem pede é adulto e a venda está aberta (`autorizarPagamento`) → o destino é um plano pago
 * → a assinatura é trocável (`recusaDaTroca`) → o destino não é o plano atual → e está À VENDA para
 * este pedido (o mesmo 503 de `/assinar`). Só então o Asaas é chamado; falhando, nada muda no banco. Pedir de novo a troca que já está pendente devolve a mesma resposta sem falar com o Asaas.
 */
billingRouter.post('/trocar', async (req, res) => {
  const dados = parseOr400(trocarSchema, req.body, res)
  if (!dados) return
  const destino = await autorizarPagamento(req, res, dados.paraUsuario)
  if (!destino) return
  if (!asaasConfigurado()) {
    res.status(501).json({ error: 'cobrança não configurada no servidor (ASAAS_API_KEY ausente)' })
    return
  }
  const plano = normalizarPlano(dados.plano)
  if (!ehPlanoPago(plano)) {
    res.status(400).json({ error: 'este plano não é vendável' })
    return
  }

  try {
    const sub = await subscriptionsRepo.getActive(destino)
    const recusa = await recusaDaTroca(destino, sub)
    if (recusa || !sub?.providerSubscriptionId) {
      const r = recusa ?? {
        status: 409,
        mensagem: 'esta conta não tem assinatura ativa',
        codigo: 'sem_assinatura_ativa',
      }
      responderErro(res, r.status, r.mensagem, r.codigo)
      return
    }
    const planoAtual = normalizarPlano(sub.plan) as PlanoPago
    const pendente = normalizarPlano(sub.trocaPara)
    if (plano === planoAtual) {
      responderErro(
        res,
        409,
        pendente
          ? 'este já é o seu plano de agora; para desistir da troca pedida, cancele a troca'
          : 'este já é o seu plano',
        'mesmo_plano',
      )
      return
    }
    /* VENDA FECHADA: o mesmo 503 de `/assinar`, antes de qualquer conversa com o Asaas e sem gravar
       intenção. Vem depois do "mesmo plano" porque pedir o plano que já se tem não é uma compra. */
    let venda: Awaited<ReturnType<typeof vendaDoPedido>>
    try {
      venda = await vendaDoPedido(req, true)
    } catch (err) {
      if (!(err instanceof MatrizIndisponivel)) throw err
      log('warn', { event: 'billing_matriz_indisponivel', route: '/api/billing/trocar', requestId: req.requestId })
      matrizIndisponivel(res)
      return
    }
    if (!venda.aVenda.includes(plano)) {
      responderErro(res, 503, 'este plano ainda não está à venda', 'plano_indisponivel')
      return
    }
    /* A TROCA FICA NA MATRIZ DA COBRANÇA (revisão de segurança de 28/11/2026): o webhook lê o valor novo pela versão gravada
       no checkout, então trocar para um preço de OUTRA versão deixaria o pagamento sem plano. Quem mudou de matriz assina de
       novo no fim do período. */
    const versaoDaCobranca = versaoGravada(sub.matrizDaCobranca)
    if (versaoDaCobranca !== venda.versao) {
      responderErro(
        res,
        409,
        'os planos mudaram desde a sua assinatura; para ir para um plano novo, assine-o quando o período atual acabar',
        'troca_entre_matrizes',
      )
      return
    }
    // A MESMA troca pedida de novo (dois toques, a resposta que se perdeu): nada a refazer.
    if (pendente === plano) {
      res.json({
        ok: true,
        planoAtual,
        trocaPendente: { plano, aPartirDe: sub.trocaAPartirDe ?? null },
        jaEstavaPedida: true,
      })
      return
    }

    const assinatura = await alterarValorDaAssinatura(
      sub.providerSubscriptionId,
      mensalidadeDe(plano, venda.versao),
      descricaoDoMensal(plano),
    )
    const aPartirDe = await primeiroVencimentoNoValorNovo(sub.providerSubscriptionId, assinatura.nextDueDate)
    await subscriptionsRepo.upsert(destino, { trocaPara: plano, trocaAPartirDe: aPartirDe })
    log('info', { event: 'billing_troca_pedida', route: '/api/billing/trocar', requestId: req.requestId })
    res.json({ ok: true, planoAtual, trocaPendente: { plano, aPartirDe } })
  } catch (err) {
    res.status(502).json({ error: `falha ao trocar de plano: ${erroDeRota(err, { event: 'billing_error' })}` })
  }
})

/**
 * DESISTIR DA TROCA antes da virada: a assinatura volta ao valor do plano que está pago, e a intenção
 * some. Depois de o valor novo ser pago não há mais troca pendente (o webhook a encerrou): aí é uma
 * troca nova, no outro sentido.
 *
 * Não é venda, então a venda pausada (`CHECKOUT_ENABLED=0`) não a impede; continua sendo ato de adulto
 * declarado (o responsável desfaz a do menor pelo `paraUsuario`). Asaas falhando → 502 e a troca
 * continua pendente, igual estava.
 */
billingRouter.post('/trocar/cancelar', async (req, res) => {
  const dados = parseOr400(cancelarTrocaSchema, req.body ?? {}, res)
  if (!dados) return
  const destino = await autorizarPagamento(req, res, dados.paraUsuario, { exigeVendaAberta: false })
  if (!destino) return
  if (!asaasConfigurado()) {
    res.status(501).json({ error: 'cobrança não configurada no servidor (ASAAS_API_KEY ausente)' })
    return
  }
  try {
    const sub = await subscriptionsRepo.getActive(destino)
    if (!sub?.trocaPara) {
      responderErro(res, 404, 'não há troca de plano pendente', 'sem_troca_pendente')
      return
    }
    const planoAtual = normalizarPlano(sub.plan)
    /* Sem assinatura no provedor ou sem plano pago na linha não há valor para onde voltar (o
       repositório já apaga a troca quando a assinatura acaba; isto é só o resto): limpa a intenção. */
    /* Volta ao preço do plano atual NA MATRIZ DA COBRANÇA (a gravada no checkout); ilegível, não há valor seguro para voltar. */
    const versaoDaCobranca = versaoGravada(sub.matrizDaCobranca)
    if (sub.providerSubscriptionId && ehPlanoPago(planoAtual) && versaoDaCobranca) {
      await alterarValorDaAssinatura(
        sub.providerSubscriptionId,
        mensalidadeDe(planoAtual, versaoDaCobranca),
        descricaoDoMensal(planoAtual),
      )
    }
    await subscriptionsRepo.upsert(destino, { trocaPara: null, trocaAPartirDe: null })
    log('info', { event: 'billing_troca_cancelada', route: '/api/billing/trocar/cancelar', requestId: req.requestId })
    res.json({ ok: true, planoAtual: planoAtual ?? sub.plan, trocaPendente: null })
  } catch (err) {
    res.status(502).json({ error: `falha ao cancelar a troca: ${erroDeRota(err, { event: 'billing_error' })}` })
  }
})

/**
 * A PRÓXIMA COBRANÇA — o `nextDueDate` da assinatura no Asaas, que é a data que a tela promete
 * ("Próxima cobrança em 30/10"). NÃO é o `valeAte`: esse é o vencimento mais a graça de atraso,
 * até quando o acesso vale — mostrar um no lugar do outro dizia "renova em 04/11" para uma
 * cobrança do dia 30.
 *
 * Cache em memória de 10 min por assinatura: a tela de Planos e a espera do checkout perguntam o
 * status várias vezes, e o Asaas não precisa ouvir cada uma. Falha é silenciosa (o campo some,
 * o status continua): nenhuma data é melhor que a tela de Planos quebrada.
 */
const CACHE_DA_PROXIMA_COBRANCA_MS = 10 * 60_000
const proximasCobrancas = new Map<string, { data: string | null; ate: number }>()

async function proximaCobranca(assinaturaId: string): Promise<string | null> {
  const agora = Date.now()
  const guardada = proximasCobrancas.get(assinaturaId)
  if (guardada && guardada.ate > agora) return guardada.data
  try {
    const a = await buscarAssinatura(assinaturaId)
    const data = typeof a.nextDueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.nextDueDate) ? a.nextDueDate : null
    proximasCobrancas.set(assinaturaId, { data, ate: agora + CACHE_DA_PROXIMA_COBRANCA_MS })
    return data
  } catch (err) {
    log('warn', { event: 'billing_proxima_cobranca_falhou', error: String(err).slice(0, 120) })
    return null
  }
}

/* ------------------------------------------------------------------ o teste de 3 dias (C6) */

/**
 * A conta já teve um plano PAGO? Ativa, atrasada ou cancelada — qualquer linha de plano pago da matriz
 * (`ehPlanoPago`, não um nome) que não seja só o checkout iniciado (`trialing`). O teste é para quem
 * ainda não conhece a nuvem paga: quem já assinou e cancelou não ganha mais 3 dias por isso.
 */
function jaAssinou(sub: Awaited<ReturnType<typeof subscriptionsRepo.getActive>>): boolean {
  return !!sub && sub.status !== 'trialing' && ehPlanoPago(normalizarPlano(sub.plan))
}

/** A situação do teste para a tela (`/status`). Falha de leitura não derruba o status: some o campo. */
/**
 * A assinatura de quem pede, lida UMA vez por requisição: a mesma chave de memo que `resolverPlano`
 * usa (`server/lib/entitlements.ts`). Em `GET /api/billing/status` a rota, a situação do teste e o
 * plano por trás das flags de venda liam `subscriptions` cada um por conta própria: três vezes a
 * mesma linha, na rota que o checkout sonda a cada 5 s (auditoria de 10/10/2026, A11b). SÓ para
 * leitura: as rotas que GRAVAM a assinatura continuam lendo do repositório.
 */
function assinaturaDoPedido(req: import('express').Request) {
  return memoDoRequest(req.userId, 'assinatura', () => subscriptionsRepo.getActive(req.userId))
}

async function situacaoParaATela(req: import('express').Request): Promise<SituacaoDoTeste | null> {
  const dias = DIAS_DO_TESTE_PREMIUM
  try {
    const planoAgora = await planoDoTesteParaOPedido(req)
    if (!authRequired()) return { estado: 'indisponivel', dias, plano: planoAgora, motivo: 'selfhost' }
    if (req.convidado) return { estado: 'indisponivel', dias, plano: planoAgora, motivo: 'convidado' }
    const [sub, idade] = await Promise.all([assinaturaDoPedido(req), ehAdultoDeclarado(req.userId)])
    return await situacaoDoTeste(req.userId, {
      email: emailDaRequisicao(req),
      jaAssinou: jaAssinou(sub),
      idade,
      planoAgora,
    })
  } catch (err) {
    log('warn', { event: 'billing_teste_situacao_falhou', error: String(err).slice(0, 120) })
    return null
  }
}

const testeSchema = z
  .object({
    /** O RESPONSÁVEL ativa o teste para o menor vinculado — o mesmo `paraUsuario` do checkout. */
    paraUsuario: z.string().min(1).max(128).optional(),
  })
  .strip()

/**
 * COMEÇAR O TESTE DE 3 DIAS — um toque, sem cartão (C6, padrão do dono).
 *
 * NADA AQUI FALA COM O ASAAS: não há cartão para pedir, cobrança para criar nem renovação para
 * agendar. No fim a conta volta ao Grátis sozinha (`resolverPlano` deixa de ver o teste ativo).
 *
 * A ORDEM DAS RECUSAS: self-host (já tem tudo) → convidado (sem conta) → venda pausada (depois do
 * teste não haveria como assinar) → quem ativa é adulto declarado, e o menor não ativa sozinho
 * ("peça ao seu responsável"; o responsável vinculado ativa pelo `paraUsuario`) → a conta já testou
 * (o 2º toque devolve o MESMO teste; vencido, 409) → já assinou → sem e-mail não há marca → a marca
 * do e-mail já testou noutra conta (inclusive numa apagada). Só então a marca e o teste são gravados,
 * juntos (`testesPremiumRepo.iniciar`).
 *
 * O FREIO CONTRA A FÁBRICA DE CONTAS (change `teste-de-3-dias`), entre a marca e a gravação: e-mail de caixa
 * descartável (409) → a marca já usada (409, sem gastar consulta) → e-mail não confirmado no Supabase (403; a
 * consulta falhou: 503, fechado) → a vaga do IP no dia, RESERVADA numa instrução só (`reservarTesteDoIp`; sem vaga,
 * 429) e devolvida se o teste não começar. Só o teste que COMEÇA fica contado para o IP.
 */
billingRouter.post('/teste', async (req, res) => {
  const dados = parseOr400(testeSchema, req.body ?? {}, res)
  if (!dados) return
  if (!authRequired()) {
    responderErro(res, 409, 'no self-host o app já está todo liberado', 'teste_indisponivel')
    return
  }
  if (req.convidado) {
    const plano = await planoDoTesteParaOPedido(req)
    responderErro(res, 403, `crie uma conta para testar o ${rotuloDoPlano(plano)}`, 'exige_conta')
    return
  }
  if (!checkoutLigado()) {
    responderErro(res, 503, MENSAGEM_CHECKOUT_DESLIGADO, 'checkout_desligado')
    return
  }

  /* QUEM ATIVA é adulto declarado; QUEM RECEBE é a própria conta ou o menor vinculado. */
  const quem = await ehAdultoDeclarado(req.userId)
  if (!quem.informado) {
    responderErro(res, 403, 'informe a sua data de nascimento antes de começar o teste', 'idade_nao_informada')
    return
  }
  if (!quem.adulto) {
    responderErro(
      res,
      403,
      'contas de menores de 18 anos não começam o teste sozinhas: peça ao seu responsável — pela conta dele, vinculada à sua, ele ativa o teste para você',
      'teste_pelo_responsavel',
    )
    return
  }
  let destino: UserId = req.userId
  let origem: OrigemDaMarca = 'conta'
  if (dados.paraUsuario && dados.paraUsuario !== req.userId) {
    const menor = asUserId(dados.paraUsuario)
    if (!(await responsavelVigente(req.userId, menor))) {
      responderErro(res, 403, 'você não está vinculado como responsável por esta conta', 'sem_vinculo')
      return
    }
    destino = menor
    origem = 'responsavel'
  }

  try {
    const jaAtivo = (t: TestePremium) =>
      res.json({
        teste: {
          iniciadoEm: t.iniciadoEm,
          terminaEm: t.terminaEm,
          dias: DIAS_DO_TESTE_PREMIUM,
          plano: planoDoTesteGravado(t),
        },
        jaEstavaAtivo: true,
      })
    /* O nome do plano na mensagem é o do teste que ela usou (o gravado), ou o que daria agora. */
    const nomeDoTeste = async (t: TestePremium | null): Promise<string> =>
      rotuloDoPlano(t ? planoDoTesteGravado(t) : await planoDoTesteParaOPedido(req))
    const usado = async (t: TestePremium | null) =>
      responderErro(res, 409, `o teste do ${await nomeDoTeste(t)} já foi usado por esta pessoa`, 'teste_ja_usado')

    const existente = await testesPremiumRepo.doUsuario(destino)
    if (existente) {
      if (testeAtivo(existente)) jaAtivo(existente)
      else await usado(existente)
      return
    }
    if (jaAssinou(await subscriptionsRepo.getActive(destino))) {
      responderErro(
        res,
        409,
        `esta conta já tem (ou já teve) o ${rotuloDoPlano(await planoDoTesteParaOPedido(req))}`,
        'ja_assinante',
      )
      return
    }
    const email = emailDaRequisicao(req)
    const marca = email ? await marcaDoTeste(email, origem) : null
    if (!marca) {
      responderErro(res, 409, 'o teste precisa de uma conta com e-mail', 'teste_sem_email')
      return
    }
    if (email && emailDescartavel(email)) {
      responderErro(
        res,
        409,
        'o teste grátis não vale para e-mail temporário: use o seu e-mail de sempre',
        'teste_email_descartavel',
      )
      return
    }
    /* A marca já usada responde aqui, antes da consulta ao Supabase: o caso comum do abuso não custa uma ida à rede.
       Mas a marca pode ser DESTA conta: o 2º de dois toques simultâneos passou do `doUsuario` acima antes de o 1º
       gravar, e chega aqui depois (marca e teste gravados juntos). Relido, o teste ativo desta conta é a resposta,
       como no fim desta rota — não `teste_ja_usado` (reprovou o postgres-real em 15/12/2026). */
    if (await testesPremiumRepo.marcaExiste(marca)) {
      const agoraExiste = await testesPremiumRepo.doUsuario(destino)
      if (agoraExiste && testeAtivo(agoraExiste)) jaAtivo(agoraExiste)
      else await usado(agoraExiste)
      return
    }
    let confirmado: boolean
    try {
      confirmado = await emailConfirmado(req.userId)
    } catch (err) {
      log('error', { event: 'billing_teste_confirmacao_falhou', error: String(err).slice(0, 120) })
      responderErro(
        res,
        503,
        'não foi possível conferir o seu e-mail agora; tente de novo em instantes',
        'teste_indisponivel_agora',
      )
      return
    }
    if (!confirmado) {
      responderErro(
        res,
        403,
        'confirme o seu e-mail antes de começar o teste: o link está na mensagem que enviamos no cadastro',
        'teste_email_nao_confirmado',
      )
      return
    }
    /* A VAGA DO IP é reservada AGORA, numa instrução só (sem TOCTOU), depois de todas as recusas: descartável, marca
       usada e e-mail não confirmado já saíram acima sem reservar nada. Daqui até `iniciar`, o que não virar teste
       começado devolve a vaga (`liberar`, no `finally`). */
    const vaga = await reservarTesteDoIp(req)
    if (!vaga) {
      responderErro(res, 429, 'muitos testes começaram desta conexão hoje; tente de novo amanhã', 'teste_limite_por_ip')
      return
    }
    let comecou = false
    let r: Awaited<ReturnType<typeof testesPremiumRepo.iniciar>>
    try {
      /* O PLANO DO TESTE é decidido AGORA e gravado (planos v4): ligar ou desligar a v4 depois não muda o
         teste de quem já começou. A flag é avaliada para quem PEDE (o responsável, quando ativa pelo menor). */
      /* E A VERSÃO DA MATRIZ do plano do teste, gravada junto (as cotas do teste saem dela). Flag ilegível: 503 abaixo. */
      const { plano, versao } = await testeDoPedido(req, true)
      const agora = Date.now()
      r = await testesPremiumRepo.iniciar(destino, marca, agora, agora + DURACAO_DO_TESTE_MS, plano, versao)
      comecou = r.tipo === 'iniciado'
    } finally {
      if (!comecou)
        await vaga.liberar().catch((err) => {
          log('warn', { event: 'billing_teste_vaga_ip_nao_liberada', error: String(err).slice(0, 120) })
        })
    }
    if (r.tipo === 'iniciado') {
      log('info', { event: 'billing_teste_iniciado', route: '/api/billing/teste', requestId: req.requestId })
      res.json({
        teste: {
          iniciadoEm: r.teste.iniciadoEm,
          terminaEm: r.teste.terminaEm,
          dias: DIAS_DO_TESTE_PREMIUM,
          plano: planoDoTesteGravado(r.teste),
        },
      })
      return
    }
    /* `ja_existia`, ou a marca já estava gravada: pode ser o 2º toque que perdeu a corrida para o 1º
       (a mesma conta, o mesmo e-mail) — relido, o teste ativo desta conta é a resposta certa. */
    const agoraExiste = r.tipo === 'ja_existia' ? r.teste : await testesPremiumRepo.doUsuario(destino)
    if (agoraExiste && testeAtivo(agoraExiste)) jaAtivo(agoraExiste)
    else await usado(agoraExiste ?? null)
  } catch (err) {
    if (err instanceof MatrizIndisponivel) {
      matrizIndisponivel(res)
      return
    }
    res.status(500).json({ error: erroDeRota(err, { status: 500, event: 'billing_teste_error' }) })
  }
})

/** O que a tela de Planos mostra: existe assinatura? em que estado? até quando vale? quando cobra? */
billingRouter.get('/status', async (req, res) => {
  const sub = await assinaturaDoPedido(req)
  const proxima =
    sub?.status === 'active' && sub.provider === 'asaas' && sub.providerSubscriptionId && asaasConfigurado()
      ? await proximaCobranca(sub.providerSubscriptionId)
      : null
  /* C6: a situação do teste de 3 dias — a tela de Planos (C7) oferece o toque só a quem o servidor
     deixaria começar, e diz por que não quando não. */
  const teste = await situacaoParaATela(req)
  /* A TROCA DE PLANO PENDENTE (etapa 8): o plano de destino e o vencimento da primeira cobrança no
     valor novo — a tela diz "a partir de DD/MM seu plano será X". `assinatura.plano` continua sendo o
     que está pago. O campo só existe enquanto há troca pendente (o webhook e o cancelamento a apagam). */
  const destinoDaTroca = sub?.trocaPara ? normalizarPlano(sub.trocaPara) : null
  res.json({
    ...(teste ? { teste } : {}),
    configurado: asaasConfigurado(),
    /* Os planos que `/assinar` aceitaria AGORA deste pedido (a venda dos planos novos nasce fechada):
       a tela oferece só o que o servidor vende. */
    planosAVenda: await planosAVendaPara(req),
    /* O plano no nome ATUAL (a linha pode ser de antes da 0041) e, desde a matriz v2, o ciclo e o
       meio — a tela de conta do C7 fala de "renova todo mês" ou "vale até <data> (anual)".
       `renovacaoAutomatica` é a promessa que a tela faz: só a ASSINATURA ativa renova sozinha
       (mensal ou `YEARLY`); o 12x acaba na 12ª parcela e a cancelada não renova mais. */
    assinatura: sub
      ? {
          plano: normalizarPlano(sub.plan) ?? sub.plan,
          status: sub.status,
          valeAte: sub.currentPeriodEnd,
          provedor: sub.provider,
          ciclo: sub.ciclo === 'anual' ? 'anual' : 'mensal',
          meio: sub.meio ?? null,
          renovacaoAutomatica: sub.status === 'active' && sub.meio === 'assinatura' && !!sub.providerSubscriptionId,
        }
      : null,
    ...(proxima ? { proximaCobranca: proxima } : {}),
    ...(sub && ehPlanoPago(destinoDaTroca)
      ? { trocaPendente: { plano: destinoDaTroca, aPartirDe: sub.trocaAPartirDe ?? null } }
      : {}),
  })
})

/* ------------------------------------------------------------------ faturas (só leitura) */

type StatusDeFatura = 'paga' | 'pendente' | 'falhou' | 'estornada'

/** O status do Asaas na língua da tela. O que não se conhece fica `pendente`: não promete "paga". */
function statusDaFatura(s: string): StatusDeFatura {
  if (s === 'RECEIVED' || s === 'CONFIRMED' || s === 'RECEIVED_IN_CASH') return 'paga'
  if (s === 'OVERDUE' || s.startsWith('DUNNING')) return 'falhou'
  if (s.startsWith('REFUND') || s.startsWith('CHARGEBACK') || s === 'AWAITING_CHARGEBACK_REVERSAL') return 'estornada'
  return 'pendente'
}

const METODO: Record<string, 'cartao' | 'pix' | 'boleto'> = { CREDIT_CARD: 'cartao', PIX: 'pix', BOLETO: 'boleto' }

/**
 * Link que o cliente vai ABRIR: só https num domínio do Asaas. A resposta do provedor é confiável,
 * mas o botão "Baixar recibo" faz `window.open` do valor — um `javascript:` ali seria execução.
 */
function linkDoAsaas(u: string | undefined): string | null {
  if (!u) return null
  try {
    const url = new URL(u)
    const host = url.hostname.toLowerCase()
    return url.protocol === 'https:' && (host === 'asaas.com' || host.endsWith('.asaas.com')) ? url.href : null
  } catch {
    return null
  }
}

/**
 * AS FATURAS DA ASSINATURA — o que a aba "Sua assinatura" lista.
 *
 * Só LEITURA e só da PRÓPRIA conta: o id da assinatura sai de `subscriptions` pelo `req.userId`,
 * e a rota não aceita parâmetro nenhum que aponte para outra. Nada aqui muda plano, status ou
 * período — quem muda é o webhook.
 */
billingRouter.get('/faturas', async (req, res) => {
  if (!asaasConfigurado()) {
    res.status(501).json({ error: 'cobrança não configurada no servidor (ASAAS_API_KEY ausente)' })
    return
  }
  const sub = await subscriptionsRepo.getActive(req.userId)
  /* O 12x não tem assinatura: as faturas são as PARCELAS do parcelamento (C5). */
  const parcelado = sub?.meio === 'parcelamento' && !!sub.providerInstallmentId
  if (!sub || (!parcelado && !sub.providerSubscriptionId)) {
    res.json({ faturas: [] })
    return
  }
  try {
    const plano = normalizarPlano(sub.plan)
    const ciclo = parcelado ? 'anual em 12x' : sub.ciclo === 'anual' ? 'anual' : 'mensal'
    const descricao = plano ? `${rotuloDoPlano(plano)} · ${ciclo}` : 'Assinatura'
    const cobrancas = parcelado
      ? await listarCobrancasDoParcelamento(sub.providerInstallmentId as string)
      : await listarCobrancasDaAssinatura(sub.providerSubscriptionId as string)
    res.json({
      faturas: cobrancas.map((c) => ({
        id: c.id,
        data: c.paymentDate ?? c.clientPaymentDate ?? c.dueDate ?? null,
        descricao,
        valor: c.value,
        metodo: (c.billingType && METODO[c.billingType]) || null,
        status: statusDaFatura(c.status),
        recibo: linkDoAsaas(c.transactionReceiptUrl),
        link: linkDoAsaas(c.invoiceUrl),
      })),
    })
  } catch (err) {
    res.status(502).json({ error: `falha ao buscar faturas: ${erroDeRota(err, { event: 'billing_error' })}` })
  }
})

/**
 * CANCELAR — o mesmo canal da assinatura, em poucos cliques (Decreto 11.034/2022).
 *
 * Toda a regra mora em `encerrarAssinatura` (server/lib/encerramentoDeAssinatura.ts), que a
 * exclusão de conta também usa: dentro de 7 dias do primeiro pagamento é ARREPENDIMENTO (cancela,
 * estorna tudo e o acesso acaba agora, com protocolo); depois, para a renovação e o período pago
 * vale até o próximo vencimento informado pelo Asaas. O anual e o 12x (C5) seguem a mesma regra: o
 * arrependimento estorna o ano inteiro (o 12x, o parcelamento inteiro); depois dos 7 dias não há
 * reembolso proporcional e o acesso vale até o fim do ano pago (a validar com o jurídico).
 */
billingRouter.post('/cancelar', async (req, res) => {
  if (!asaasConfigurado()) {
    res.status(501).json({ error: 'cobrança não configurada no servidor (ASAAS_API_KEY ausente)' })
    return
  }
  try {
    const r = await encerrarAssinatura(req.userId, { requestId: req.requestId })
    if (r.semAssinatura) {
      res.status(404).json({ error: 'nenhuma assinatura ativa para cancelar' })
      return
    }
    log('info', { event: 'billing_cancelada', route: '/api/billing/cancelar', requestId: req.requestId })
    res.json({ ok: true, valeAte: r.valeAte, arrependimento: r.arrependimento })
  } catch (err) {
    res.status(502).json({ error: `falha ao cancelar: ${erroDeRota(err, { event: 'billing_error' })}` })
  }
})

/* ------------------------------------------------------------------ webhook (FORA do auth) */

/* O schema do evento e o EFEITO dele vivem em `server/lib/billingEventos.ts`, porque a rota
   administrativa de reprocessamento aplica o mesmo efeito ao payload guardado (A05). */

/** Comparação em tempo constante — igualdade de string vaza o tamanho do prefixo certo. */
function tokenConfere(recebido: string | undefined, esperado: string): boolean {
  if (!recebido) return false
  const a = Buffer.from(recebido)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}

export const asaasWebhookRouter = Router({ caseSensitive: true })

/**
 * O 401 DO WEBHOOK CONTA COMO FALHA DE AUTENTICAÇÃO (S26-12, auditoria de segurança de 26/09/2026).
 *
 * Este router é montado ANTES do `authMiddleware` (o Asaas não tem JWT de ninguém) e, por isso,
 * antes também do limitador de falhas do `/api` em `server/http/app.ts`. Quem tentasse adivinhar o
 * `asaas-access-token` só encontrava o teto de escrita por IP (120 por minuto): cento e setenta mil
 * palpites por dia, por IP, sem nunca ser barrado por ERRAR.
 *
 * O limitador mora AQUI, no próprio router, e não na ordem de montagem do `app.ts`: assim ele
 * acompanha o webhook para onde quer que ele seja montado. É o MESMO balde das falhas de auth
 * (`METRIC_RATELIMIT_AUTH`, 30 por 15 minutos, por IP — sem usuário resolvido, `chaveDoRequest` cai
 * no IP): errar o token do webhook e errar o JWT são a mesma coisa vista do mesmo IP, e um balde só
 * não dá 30 palpites em cada porta. Só soma quando a resposta é 401; o Asaas, com o token certo,
 * nunca escreve nada aqui. Só em modo público, como o limitador do `/api` — e vem ANTES do `json`,
 * para o IP barrado não custar nem a leitura do corpo.
 *
 * O 429 é seguro para o Asaas pelo mesmo motivo do teto de escrita: ele reentrega o que não recebeu
 * 200, e a idempotência por id garante que a reentrega não duplica.
 */
const limitadorDeTokenErrado = criarLimitadorDeFalhas({
  metric: METRIC_RATELIMIT_AUTH,
  janelaMs: 15 * 60_000,
  teto: 30,
  falhou: (_req, res) => res.statusCode === 401,
  code: 'muitas_falhas_de_autenticacao',
  mensagem: 'muitas tentativas de autenticação falharam; tente de novo mais tarde',
})
asaasWebhookRouter.use((req, res, next) => (authRequired() ? limitadorDeTokenErrado(req, res, next) : next()))
asaasWebhookRouter.use(json({ limit: '100kb' }))

/**
 * O que dá para dizer de um corpo que a forma recusou SEM dado pessoal: o tipo do evento, os ids (do
 * evento, do pagamento, da assinatura) e os NOMES dos campos que falharam — nunca os valores. Só passa
 * o que tem cara de identificador (`[A-Za-z0-9_.:-]`, até 80): um nome ou um e-mail num campo de id
 * fica de fora.
 */
function rastroDoCorpo(corpo: unknown, problemas: ReadonlyArray<{ path: ReadonlyArray<PropertyKey> }>): string {
  const ident = (v: unknown): string | null => (typeof v === 'string' && /^[A-Za-z0-9_.:-]{1,80}$/.test(v) ? v : null)
  const obj = (v: unknown): Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  const c = obj(corpo)
  const partes = [
    `evento=${ident(c.event) ?? '?'}`,
    `id=${ident(c.id) ?? '?'}`,
    `pagamento=${ident(obj(c.payment).id) ?? '?'}`,
    `assinatura=${ident(obj(c.payment).subscription) ?? ident(obj(c.subscription).id) ?? '?'}`,
    `campos=${[...new Set(problemas.map((p) => p.path.map(String).join('.') || '(raiz)'))].slice(0, 6).join(',')}`,
  ]
  return partes.join(' ')
}

asaasWebhookRouter.post('/', async (req, res) => {
  const segredo = webhookToken()
  if (!segredo) {
    // Sem segredo configurado o webhook NÃO processa nada: aceitar evento sem autenticar seria
    // deixar qualquer POST da internet promover plano.
    res.status(501).json({ error: 'webhook não configurado (ASAAS_WEBHOOK_TOKEN ausente)' })
    return
  }
  if (!tokenConfere(req.header('asaas-access-token'), segredo)) {
    log('warn', { event: 'billing_webhook_token_invalido', route: '/api/billing/webhook/asaas' })
    res.status(401).json({ error: 'token inválido' })
    return
  }
  /* O valor pago decide o plano (`planoPeloPagamento`) NA VERSÃO DA MATRIZ GRAVADA NO CHECKOUT (`matrizDaCobranca`,
     `billingEventos.ts`): o webhook não lê a flag `venda_planos_v5` nem estado global nenhum. Banco fora = 500 e o Asaas reenvia. */

  const parsed = eventoSchema.safeParse(req.body ?? {})
  if (!parsed.success) {
    /* 200 de propósito: corpo estranho não é motivo para o Asaas ficar reentregando para sempre. Mas
       NÃO em silêncio (auditoria de 15/10/2026): se o Asaas mudar o payload, todo evento cai aqui, e
       sem rastro ninguém saberia que os pagamentos pararam de conceder plano. `error` chega ao Sentry. */
    log('error', {
      event: 'billing_webhook_corpo_fora_da_forma',
      route: '/api/billing/webhook/asaas',
      provider: 'asaas',
      error: rastroDoCorpo(req.body, parsed.error.issues),
    })
    res.status(200).json({ ok: false, motivo: 'corpo fora da forma' })
    return
  }
  const ev = parsed.data
  const referencia = referenciaDoEvento(ev)
  const providerRef = providerRefDoEvento(ev)

  // Idempotência ANTES de qualquer efeito: decidir e marcar são a mesma instrução. O payload vai
  // junto: é ele que um administrador reaplica se o evento terminar `nao-aplicado`. Vai o corpo
  // como chegou (o `ev` validado perde `status` e as datas, que o schema não declara), e é o
  // REPOSITÓRIO que guarda só os campos permitidos (GAP-017) — nome, CPF e cartão do pagador não ficam.
  const novo = await billingEventsRepo.marcarSeNovo(ev.id, 'asaas', ev.event, referencia, providerRef, req.body)
  if (!novo) {
    res.status(200).json({ ok: true, repetido: true })
    return
  }

  try {
    /* O efeito e o estado vivem em `aplicarEvento`. Antes, dois caminhos caíam num `break` e
       respondiam 200 — assinatura divergente e avulso desconhecido — e o Asaas não reentrega um
       200: o pagante ficava sem o plano e ninguém tinha como reprocessar (A05). Agora todo evento
       termina com estado gravado; `nao-aplicado` vira log de erro e entra na fila do admin. */
    const r = await aplicarEvento(ev, req.requestId)
    await billingEventsRepo.registrarResultado(ev.id, r.estado, r.motivo)
    if (r.estado === 'nao-aplicado') {
      log('error', {
        event: 'billing_evento_nao_aplicado',
        provider: 'asaas',
        error: `${ev.id}: ${r.motivo}`,
        requestId: req.requestId,
      })
    }
    log('info', { event: 'billing_webhook_ok', provider: 'asaas', error: `${ev.event} → ${r.estado}` })
    res.status(200).json({
      ok: true,
      estado: r.estado,
      ...(r.motivo ? { motivo: r.motivo } : {}),
      ...(r.semUsuario ? { semUsuario: true } : {}),
    })
  } catch (err) {
    /* FALHA NOSSA depois da marca: desmarca e responde 500, para o Asaas REENTREGAR — senão a
       promoção do assinante se perderia para sempre (o evento repetido seria "já processado").
       Se nem desmarcar der, loga ALTO: é o único caso em que um pagamento pode ficar sem efeito. */
    try {
      await billingEventsRepo.desmarcar(ev.id)
    } catch {
      log('error', { event: 'billing_webhook_marca_presa', provider: 'asaas', error: ev.id })
    }
    res.status(500).json({ error: erroDeRota(err, { status: 500, event: 'billing_webhook_error' }) })
  }
})
