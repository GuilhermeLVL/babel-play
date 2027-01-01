/**
 * O EFEITO DE UM EVENTO DE COBRANÇA — separado da rota para poder ser REAPLICADO.
 *
 * Por que existe (auditoria de 2026-09-07, achado A05): o webhook respondia 200 e caía num
 * `break` silencioso em dois casos — pagamento confirmado cuja assinatura divergia da registrada,
 * e cobrança avulsa que não casava com compra nenhuma. O Asaas trata 200 como entregue e não
 * reenvia; a marca de idempotência já tinha sido gravada; o pagante ficava sem o plano e ninguém
 * tinha como reprocessar. Aqui todo evento termina com um ESTADO e um MOTIVO, e a mesma função
 * serve ao webhook e à rota administrativa de reprocessamento.
 *
 * Estados: `aplicado` (teve efeito, com `motivo` quando houve divergência a registrar),
 * `nao-aplicado` (deveria ter tido efeito e não teve — fica pendente para um administrador),
 * `ignorado` (evento sem usuário ou que este servidor não trata — auditado, nunca pendente).
 */
import { z } from 'zod'

import {
  type CicloDeCobranca,
  ehPlanoPago,
  lerVersaoDaMatriz,
  matrizDe,
  normalizarPlano,
  PARCELAS_DO_ANUAL,
  type PlanoDeAssinatura,
  type PlanoPago,
  planoPagoMaisBarato,
  planoPeloPagamento,
  PLANOS_PAGOS,
  valoresCobraveis,
  type VersaoDaMatriz,
} from '../../src/core/planos'
import { billingEventsRepo } from '../db/repositories/billingEvents'
import { creditsRepo } from '../db/repositories/credits'
import { type Subscription, subscriptionsRepo } from '../db/repositories/subscriptions'
import { usoCreditosRepo } from '../db/repositories/usoCreditos'
import {
  asaasConfigurado,
  type AssinaturaDetalhadaAsaas,
  buscarPagamento,
  conferirAssinatura,
  estornarParcelamento,
  type PagamentoAsaas,
} from './asaas'
import { asUserId, type UserId } from './authContext'
import { type AdocaoDeTentativa, adocaoPeloAsaas, type Tentativa } from './checkoutIdempotente'
import { log } from './logger'
import { pedirEstorno } from './pedidosDeEstorno'

/**
 * A LINHA ESTÁ PAGA PELA COBRANÇA REGISTRADA? Ativa (ou atrasada) com período por vencer, ou sem período (a do
 * admin). `trialing` é checkout nunca pago; `canceled` não tem cobrança viva. É o que separa uma tentativa
 * substituível (pode ser trocada pela que foi paga) de uma assinatura que já está cobrando.
 */
function pagaPelaRegistrada(atual: Subscription): boolean {
  if (atual.status !== 'active' && atual.status !== 'past_due') return false
  return atual.currentPeriodEnd == null || atual.currentPeriodEnd > Date.now()
}

/**
 * O período que um pagamento confirmado concede: o ciclo mais cinco dias para a próxima cobrança
 * compensar. O ANUAL vale para as duas formas de pagar o ano — a assinatura `YEARLY` paga inteira e o
 * 12x (contado do vencimento da 1ª parcela).
 */
export const DIAS_DO_PERIODO_MENSAL = 35
export const DIAS_DO_PERIODO_ANUAL = 370

const DIA_MS = 86_400_000

/** O vencimento `AAAA-MM-DD` ao meio-dia UTC (longe da virada do dia em qualquer fuso do Brasil). */
const meioDiaDo = (iso: string | undefined): number => (iso ? Date.parse(`${iso}T12:00:00Z`) : NaN)

/**
 * O VENCIMENTO DA 1ª PARCELA, a partir de qualquer uma delas: as parcelas do Asaas vencem todo mês no
 * mesmo dia (sondagem de 29/09/2026), então a n-ésima vence n − 1 meses depois da primeira. É isso
 * que faz as 12 confirmações do cartão concederem o MESMO ano — sem a âncora, a 12ª parcela daria
 * onze meses a mais. No fim de mês (31 → 28/30) a conta volta um ou dois dias; o "nunca encurta"
 * abaixo segura a data maior.
 */
export function vencimentoDaPrimeiraParcela(dueDate: string | undefined, numero: number | undefined): number {
  const venc = meioDiaDo(dueDate)
  if (!Number.isFinite(venc)) return NaN
  const n = Number.isInteger(numero) && (numero as number) > 1 ? (numero as number) : 1
  const d = new Date(venc)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - (n - 1), d.getUTCDate(), 12)
}

/**
 * A assinatura concede AGORA um período pago à frente? O mesmo critério de `subConcede`
 * (entitlements), repetido aqui só para a regra de não encurtar.
 */
function periodoPagoAFrente(sub: Subscription | null, agora: number): number | null {
  if (!sub || sub.currentPeriodEnd == null || sub.currentPeriodEnd <= agora) return null
  if (sub.status === 'active' || sub.status === 'past_due' || sub.status === 'canceled') return sub.currentPeriodEnd
  return null
}

/**
 * UM PAGAMENTO NUNCA ENCURTA O QUE JÁ FOI PAGO (C5). Com o anual e o 12x, a mesma conta pode
 * receber a confirmação de uma cobrança menor depois de uma maior: a mensalidade de uma assinatura
 * antiga que o Asaas ainda cobrou, ou a parcela 12 do cartão chegando depois do anual. Gravar o
 * período do pagamento mais recente derrubaria o ano pago para um mês. Vale o fim MAIOR, com o ciclo
 * que o concedeu.
 */
function periodoQueVale(
  atual: Subscription | null,
  fim: number,
  ciclo: CicloDeCobranca,
  agora = Date.now(),
): { fim: number; ciclo: CicloDeCobranca; manteve: boolean } {
  const jaPago = periodoPagoAFrente(atual, agora)
  if (jaPago !== null && jaPago > fim) {
    return { fim: jaPago, ciclo: atual?.ciclo === 'anual' ? 'anual' : 'mensal', manteve: true }
  }
  return { fim, ciclo, manteve: false }
}

/**
 * A LINHA É A DE UMA ASSINATURA CANCELADA PARA A RENOVAÇÃO, e o pagamento é DELA (auditoria de
 * 15/10/2026, B1)? No cartão o Asaas manda `PAYMENT_CONFIRMED` na compra e `PAYMENT_RECEIVED` uns 30
 * dias depois, quando o dinheiro cai. Quem cancelou nesse meio fica `canceled` + `cancelAtPeriodEnd = 1`
 * (`encerramentoDeAssinatura`), e o RECEIVED atrasado — que passa na conferência da API, porque o
 * pagamento é mesmo `RECEIVED` e a assinatura é a registrada — regravava `active` sem renovar nada.
 *
 * O `cancelAtPeriodEnd = 1` diz que a assinatura REGISTRADA foi cancelada: quem assina de novo grava os
 * ids da nova e zera a marca (`POST /api/billing/assinar`), então o pagamento da nova reativa.
 */
function canceladaSemRenovar(
  atual: Subscription | null,
  fluxo: { assinatura?: string; parcelamento?: string },
): atual is Subscription {
  if (!atual || atual.status !== 'canceled' || atual.cancelAtPeriodEnd !== 1) return false
  if (fluxo.assinatura && fluxo.assinatura === atual.providerSubscriptionId) return true
  return Boolean(fluxo.parcelamento && fluxo.parcelamento === atual.providerInstallmentId)
}

/**
 * O pagamento da cancelada não reativa: a linha segue `canceled` e sem renovar, e o período fica o que
 * o cancelamento gravou (o fim que o Asaas informou para o que já foi pago) — nunca encurta, e não
 * ganha os cinco dias de folga, que existem para a PRÓXIMA cobrança compensar e aqui não haverá
 * próxima. Só a linha sem período nenhum recebe o que este pagamento cobre.
 */
async function manterCancelada(
  userId: UserId,
  atual: Subscription,
  fimDoPagamento: number,
  inicioDoPagamento: number,
  motivo: string | null,
  requestId: string | undefined,
): Promise<ResultadoDoEvento> {
  if (atual.currentPeriodEnd == null) {
    await subscriptionsRepo.upsert(userId, { currentPeriodEnd: fimDoPagamento, periodoPagoDesde: inicioDoPagamento })
  }
  const nota = 'cancelada-sem-renovar: o pagamento é da assinatura cancelada; segue cancelada até o fim do período pago'
  log('info', { event: 'billing_pagamento_da_cancelada', requestId })
  return { estado: 'aplicado', motivo: motivo ? `${motivo}; ${nota}` : nota }
}

/** GAP-011: confere um pagamento contra a fonte autoritativa (a API do Asaas). Injetável p/ teste. */
export type VerificadorDePagamento = (id: string) => Promise<PagamentoAsaas | null>
/** O par dele para os eventos de ASSINATURA (`SUBSCRIPTION_DELETED`/`_INACTIVATED`). `null` = 404. */
export type VerificadorDeAssinatura = (id: string) => Promise<AssinaturaDetalhadaAsaas | null>

/**
 * `null` É AUSÊNCIA. A API do Asaas devolve os campos vazios como `null` (`"paymentDate": null`,
 * `"installmentNumber": null`), e o `.optional()` do zod recusa `null`: um pagamento confirmado que
 * trouxesse `"subscription": null` cairia em "corpo fora da forma", responderia 200 e sumiria SEM
 * nem ser registrado. Os nulos saem antes da validação, no evento e nos dois objetos que lemos.
 */
function semNulos(v: unknown): unknown {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return v
  const limpar = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, x]) => x !== null))
  const ev = limpar(v as Record<string, unknown>)
  for (const parte of ['payment', 'subscription']) {
    const x = ev[parte]
    if (typeof x === 'object' && x !== null && !Array.isArray(x)) ev[parte] = limpar(x as Record<string, unknown>)
  }
  return ev
}

const formaDoEvento = z
  .object({
    id: z.string().min(4).max(80),
    event: z.string().min(3).max(60),
    payment: z
      .object({
        id: z.string().optional(),
        subscription: z.string().optional(),
        externalReference: z.string().optional(),
        dueDate: z.string().optional(),
        /* O VALOR PAGO. Entrou em 01/09: sem ele, o webhook não tinha como saber se a parcela que
       confirmou era a do plano que ele estava prestes a conceder. */
        value: z.number().optional(),
        /* C5 — a PARCELA do 12x: `installment` presente e `subscription` ausente é o discriminador
           do ramo do parcelamento (sondagem de 29/09/2026). Sem estes campos no schema, o zod os
           descartaria e a parcela cairia no ramo da compra avulsa. */
        installment: z.string().optional(),
        installmentNumber: z.number().optional(),
        billingType: z.string().optional(),
      })
      .optional(),
    subscription: z
      .object({
        id: z.string().optional(),
        externalReference: z.string().optional(),
      })
      .optional(),
  })
  .passthrough()

export const eventoSchema = z.preprocess(semNulos, formaDoEvento)

export type EventoAsaas = z.infer<typeof formaDoEvento>
export type EstadoDoEvento = 'aplicado' | 'nao-aplicado' | 'ignorado'

export interface ResultadoDoEvento {
  estado: EstadoDoEvento
  motivo: string | null
  /** Evento sem `externalReference`: auditado, sem efeito (contrato antigo da resposta). */
  semUsuario?: boolean
}

export function referenciaDoEvento(ev: EventoAsaas): string | null {
  return ev.payment?.externalReference ?? ev.subscription?.externalReference ?? null
}

export function providerRefDoEvento(ev: EventoAsaas): string | null {
  return ev.payment?.id ?? ev.subscription?.id ?? null
}

/**
 * Aplica o evento. NÃO decide idempotência (isso é da marca em `billing_events`, antes daqui) e
 * NÃO engole falha: exceção sobe para o chamador desmarcar e responder 500, como sempre.
 */
export async function aplicarEvento(
  ev: EventoAsaas,
  requestId?: string,
  /* GAP-011: por padrão confere na API do Asaas quando configurada; os testes injetam um stub, e sem
     `ASAAS_API_KEY` (self-host, ou o webhook desligado) fica `undefined` e cai no comportamento antigo. */
  verificar: VerificadorDePagamento | undefined = asaasConfigurado() ? buscarPagamento : undefined,
  /* Eventos INTERNOS (os que o nosso servidor grava, como o estorno do arrependimento) só são
     aplicados quando quem chama é o próprio servidor — a rota admin de reprocessamento. O webhook
     chama com `false`: um token vazado não pode disparar estornos. */
  interno = false,
  /* O conferidor dos eventos de ASSINATURA, com o mesmo padrão do de pagamento. É o último parâmetro
     para não mudar a chamada de quem já passava os outros. */
  verificarAssinatura: VerificadorDeAssinatura | undefined = asaasConfigurado() ? conferirAssinatura : undefined,
  /* SEC-F4-4: adotar a assinatura PAGA que não é a registrada (e cancelar a tentativa não paga que estava). Sem
     `ASAAS_API_KEY`, nada é adotado — o comportamento anterior. */
  adocao: AdocaoDeTentativa | undefined = asaasConfigurado() ? adocaoPeloAsaas : undefined,
): Promise<ResultadoDoEvento> {
  if (ev.event.startsWith('ESTORNO_') && !interno) {
    log('warn', { event: 'billing_evento_interno_no_webhook', error: ev.event, requestId })
    return { estado: 'ignorado', motivo: `evento interno não aceito pelo webhook: ${ev.event}` }
  }
  const referencia = referenciaDoEvento(ev)
  if (!referencia) {
    // Evento sem usuário (ex.: cobrança avulsa criada no painel) — auditado, sem efeito.
    log('warn', { event: 'billing_webhook_sem_referencia', error: ev.event, requestId })
    return { estado: 'ignorado', motivo: 'sem-referencia-de-usuario', semUsuario: true }
  }
  const userId = asUserId(referencia)

  switch (ev.event) {
    /* CONFIRMED = pagamento compensou; RECEIVED = dinheiro disponível. Qualquer um dos dois
       concede o plano — a distinção é de caixa, não de direito do assinante. */
    case 'PAYMENT_CONFIRMED':
    case 'PAYMENT_RECEIVED': {
      /**
       * GAP-011: CONFERE o pagamento na API do Asaas antes de qualquer efeito. O payload do webhook
       * chega autenticado só por um token estático — se ele vazar, `value`/`status`/`subscription`
       * são atacáveis. A API (nossa `ASAAS_API_KEY`) é a verdade: `value`, `status`, `subscription`,
       * `dueDate` e o dono (`externalReference`) passam a vir dela, não do atacante. Sem verificador
       * (self-host / webhook desligado / testes), cai no comportamento anterior baseado no payload.
       */
      const vId = ev.payment?.id
      let vValor = ev.payment?.value
      let vSub = ev.payment?.subscription
      let vVenc = ev.payment?.dueDate
      let vParcelamento = ev.payment?.installment
      let vNumero = ev.payment?.installmentNumber
      let vTipo = ev.payment?.billingType
      let userIdEfetivo = userId
      /* O pagamento foi CONFERIDO na API (dono, valor e assinatura vêm dela)? Só assim uma assinatura que não é a
         registrada pode ser adotada como a da conta (SEC-F4-4). */
      let conferidoNaApi = false
      if (verificar && vId) {
        const real = await verificar(vId)
        if (!real) {
          return { estado: 'nao-aplicado', motivo: `pagamento ${vId} não encontrado no Asaas (evento não confere)` }
        }
        /* O Asaas REENTREGA: um `CONFIRMED` que só chega depois de o pagamento ter sido estornado (ou de virar
           chargeback) não tem o que conceder — e é um caso RESOLVIDO, não uma pendência. Como `nao-aplicado` ele
           ficaria para sempre na fila do admin (e deixaria `cobranca_pendente` vermelha no vigia de saúde). */
        if (PAGAMENTO_JA_DESFEITO.has(real.status)) {
          return { estado: 'ignorado', motivo: `pagamento ${vId} já ${real.status} no Asaas: nada a conceder` }
        }
        if (real.status !== 'CONFIRMED' && real.status !== 'RECEIVED') {
          return {
            estado: 'nao-aplicado',
            motivo: `pagamento ${vId} com status ${real.status} no Asaas (não confirmado)`,
          }
        }
        vValor = real.value
        vSub = real.subscription
        vVenc = real.dueDate ?? vVenc
        // O parcelamento também vem da API: o payload não decide se é parcela nem de quê.
        vParcelamento = real.installment
        vNumero = real.installmentNumber
        vTipo = real.billingType
        if (real.externalReference) userIdEfetivo = asUserId(real.externalReference)
        conferidoNaApi = Boolean(real.externalReference)
      }

      /* PARCELA DO 12x (C5): `installment` presente e `subscription` ausente. Vem ANTES da compra
         avulsa, que também não tem `subscription` — sem esta ordem, a parcela do ano viraria
         "avulso desconhecido" e o pagante ficaria sem o plano. */
      if (!vSub && vParcelamento) {
        return aplicarParcela(userIdEfetivo, {
          parcelamento: vParcelamento,
          numero: vNumero,
          tipo: vTipo,
          valor: vValor,
          vencimento: vVenc,
          requestId,
        })
      }

      /**
       * ASSINATURA OU COMPRA AVULSA? `subscription` é o discriminador do provedor: presente = parcela
       * de assinatura; ausente = cobrança avulsa (créditos, passe). Sem esta pergunta, uma compra de
       * R$ 9,90 em moeda daria um plano de R$ 9,90/mês de graça.
       */
      if (!vSub && vId) {
        /* CRÉDITOS DE USO (economia-de-uso, D7): o pedido é achado pelo ID DO PAGAMENTO, nunca pelo valor (R$ 14,90 e 29,90 coincidem
           com mensalidades) e o valor pago é conferido contra o pedido. Vale com a flag desligada: o dinheiro já entrou. */
        const uso = await usoCreditosRepo.confirmarPedido(vId, Math.round((vValor ?? 0) * 100))
        if (uso.estado === 'confirmado' || uso.estado === 'ja-confirmado') {
          log('info', { event: 'billing_credito_de_uso_confirmado', requestId })
          return { estado: 'aplicado', motivo: null }
        }
        if (uso.estado === 'valor-divergente' || uso.estado === 'nao-pendente')
          return {
            estado: 'nao-aplicado',
            motivo: `credito-de-uso: pagamento ${vId} não confere com o pedido (${uso.estado}); nada foi creditado`,
          }
        const compra = await creditsRepo.confirmarPagamento(vId)
        if (compra) {
          log('info', { event: 'billing_credito_confirmado', requestId })
          return { estado: 'aplicado', motivo: null }
        }
        // Avulso que não é compra nossa: NÃO promove plano nenhum — e fica pendente, não some.
        return { estado: 'nao-aplicado', motivo: `avulso-desconhecido: pagamento ${vId} sem compra registrada` }
      }

      const atual = await subscriptionsRepo.getActive(userIdEfetivo)
      /* A VERSÃO DA MATRIZ É A DO CHECKOUT (revisão de segurança de 28/11/2026): `/assinar` grava `matrizDaCobranca` com o
         `planoDaCobranca`, e o valor pago é lido contra ELA — nunca contra a flag `venda_planos_v5` de agora (que pode ter mudado
         entre o checkout e o pagamento, ou valer só para outra conta). Linha de antes da 0069: `atual`. Versão ilegível: pendente. */
      const versao = versaoDaCobranca(atual)
      if (!versao) {
        return {
          estado: 'nao-aplicado',
          motivo: 'matriz-desconhecida: a cobrança registrada tem uma versão de matriz ilegível',
        }
      }
      /* O PLANO E O CICLO SAEM DO VALOR (matriz v3): cada mensalidade e cada anual da matriz é de um
         plano só (R$ 9,90 o Essencial, R$ 19,90 o Premium, R$ 39,90 o Ao Vivo; o anual só existe no Essencial
         e no Premium, o Ao Vivo não tem preço anual), e os
         preços da v2 não pagam mais nada (`src/core/planos.ts`). O ramo do parcelamento (`parcelas`,
         a parcela do 12x) é `aplicarParcela`. */
      const pago = planoPeloPagamento(vValor, versao)
      const planoPago = pago?.plano ?? null
      /* VALOR AMBÍGUO (planos v4): um valor que pagasse mais de um plano numa cobrança única não cai na intenção
         nem no plano mais barato — fica pendente. Hoje nenhuma mensalidade ou anual da matriz colide
         (`tests/planos-v4-matriz.test.ts`); a guarda existe para o dia em que um preço novo colidir. */
      const ambiguos = pago ? [] : candidatosDoValor(vValor, 1, versao)
      if (ambiguos.length > 1) {
        log('warn', { event: 'billing_valor_ambiguo', error: `R$ ${vValor}`, requestId })
        return {
          estado: 'nao-aplicado',
          motivo: `valor-ambiguo: R$ ${vValor} paga ${ambiguos.join(' e ')}; sem como saber qual, nada é concedido`,
        }
      }
      /* A intenção gravada pode ter nome antigo (linha de antes da 0041): lida como o atual. Sem
         intenção de plano pago (a linha não existe, ou é a do admin), o padrão é o plano pago MAIS
         BARATO da matriz: ele só vale quando o evento também veio sem valor, e sem saber quanto entrou
         não se concede o mais caro. */
      const planoGravado = atual ? normalizarPlano(atual.plan) : null
      /* O PLANO DESTA COBRANÇA vem antes do `plan` gravado (auditoria de 14/11/2026): `/assinar` numa linha
         existente troca os ids e grava `planoDaCobranca`, mas NÃO toca em `plan` — que pode ser o de outra
         cobrança, mais cara (o Premium antigo de quem assinou o Plus). */
      const destaCobranca = planoDestaAssinatura(atual, vSub)
      const planoDaIntencao: PlanoDeAssinatura =
        destaCobranca ?? (ehPlanoPago(planoGravado) ? planoGravado : planoPagoMaisBarato(versao))
      /* O CICLO DA COBRANÇA registrada vem de `cicloDaCobranca` (gravado por `/assinar` com o id), e não de `ciclo`, que
         é o do período CONCEDIDO e não muda quando a pessoa assina outro ciclo numa linha existente. Linha de antes da
         0019 (ou pagamento de outra assinatura): `ciclo`, como sempre. */
      const cicloRegistrado = destaCobranca ? atual?.cicloDaCobranca : null
      const cicloDaIntencao: CicloDeCobranca = (cicloRegistrado ?? atual?.ciclo) === 'anual' ? 'anual' : 'mensal'

      /**
       * A ASSINATURA QUE PAGOU TEM DE SER A QUE ESTÁ REGISTRADA — `POST /api/billing/assinar`
       * grava a intenção e é DE GRAÇA, então uma parcela de assinatura antiga não pode confirmar
       * a intenção mais recente. Se o VALOR PAGO casa com um plano, o pagante recebe o que pagou e a
       * divergência fica escrita; sem valor, o evento fica pendente para revisão humana.
       */
      let motivo: string | null = null
      if (atual?.providerSubscriptionId && vSub && atual.providerSubscriptionId !== vSub) {
        const divergencia = `assinatura-divergente: pago ${vSub}, registrado ${atual.providerSubscriptionId}`
        if (!planoPago) {
          return { estado: 'nao-aplicado', motivo: `${divergencia}; evento sem valor para deduzir o plano` }
        }
        log('warn', { event: 'billing_assinatura_divergente', error: divergencia, requestId })
        motivo = divergencia
      }

      /* VALOR FORA DA MATRIZ (juros/multa de boleto atrasado, desconto manual no painel): o valor não diz o
         plano. Os candidatos são o plano DESTA cobrança e, com troca pendente, o plano da troca — no CICLO da
         cobrança registrada (`atual.ciclo`: a assinatura anual cobra o ano). Vale o MAIS CARO cujo preço o valor
         cobre: a troca para cima paga com juros dá o plano novo; a fatura antiga da troca para baixo dá o antigo,
         que foi o que se pagou. Nenhum coberto, ou sem vínculo com esta cobrança: pendente para revisão humana —
         nunca mais do que foi pago, nunca o `plan` gravado de outra cobrança, nunca 35 dias por uma anuidade. */
      const trocaPedida = atual?.trocaPara ? normalizarPlano(atual.trocaPara) : null
      let foraDaMatriz: { plano: PlanoPago; ciclo: CicloDeCobranca } | null = null
      if (!pago && typeof vValor === 'number') {
        const candidatos: PlanoPago[] = destaCobranca ? [destaCobranca] : []
        if (destaCobranca && cicloDaIntencao === 'mensal' && ehPlanoPago(trocaPedida)) candidatos.push(trocaPedida)
        foraDaMatriz = maisCaroCoberto(candidatos, vValor, cicloDaIntencao, versao)
        if (!foraDaMatriz) {
          log('warn', { event: 'billing_valor_fora_da_matriz', error: `R$ ${vValor}`, requestId })
          return {
            estado: 'nao-aplicado',
            motivo: destaCobranca
              ? `valor-fora-da-matriz: R$ ${vValor} não cobre o preço ${cicloDaIntencao} de ${candidatos.join(' nem de ')}, o plano desta cobrança; nada é concedido`
              : `valor-fora-da-matriz: R$ ${vValor} não casa com plano nenhum e o pagamento não tem plano registrado; nada é concedido`,
          }
        }
        const nota = `valor-fora-da-matriz: R$ ${vValor} cobre ${foraDaMatriz.plano} ${foraDaMatriz.ciclo}, o plano desta cobrança — vale ele`
        log('warn', { event: 'billing_valor_fora_da_matriz', error: nota, requestId })
        motivo = motivo ? `${motivo}; ${nota}` : nota
      }

      /**
       * O PLANO SAI DO VALOR PAGO, não da intenção (fecha a escalada assinar-pro-pagar-essencial).
       * Sem valor no evento, cai na intenção: recusar toda promoção por falta de um campo trocaria
       * uma escalada por uma negação de serviço a quem pagou.
       */
      const plano: PlanoDeAssinatura = planoPago ?? foraDaMatriz?.plano ?? planoDaIntencao
      const ciclo: CicloDeCobranca = pago?.ciclo ?? foraDaMatriz?.ciclo ?? cicloDaIntencao
      /* A TROCA DE PLANO (etapa 8, `POST /api/billing/trocar`): a pessoa pediu outro plano, a assinatura
         passou ao valor novo no Asaas, e ESTE é o pagamento dele. Não é divergência: é a troca chegando,
         no ciclo combinado. Quem decide continua sendo o VALOR pago — a intenção gravada só explica o
         que aconteceu e é encerrada. Pago o valor ANTIGO (a fatura que já estava emitida), nada disto
         roda: o plano atual segue, e a troca continua pendente para a cobrança seguinte. */
      const quemPagou = pago ?? foraDaMatriz
      const trocaChegou = Boolean(
        quemPagou && trocaPedida && quemPagou.plano === trocaPedida && quemPagou.ciclo === 'mensal',
      )
      if (trocaChegou) {
        motivo = [motivo, `troca-de-plano: ${planoDaIntencao} → ${plano}, pedida pelo assinante`]
          .filter(Boolean)
          .join('; ')
      } else if (pago && (pago.plano !== planoDaIntencao || pago.ciclo !== cicloDaIntencao)) {
        const nota = `plano-divergente: pago ${pago.plano} ${pago.ciclo} (R$ ${vValor}), intenção ${planoDaIntencao} ${cicloDaIntencao} — vale o pago`
        log('warn', { event: 'billing_plano_divergente', error: nota, requestId })
        motivo = motivo ? `${motivo}; ${nota}` : nota
      }

      /* A validade sai do VENCIMENTO da parcela paga quando ele vem, com cinco dias de folga para a
         próxima cobrança compensar: um mês e cinco dias no mensal, um ano e cinco dias no anual pago
         inteiro (`YEARLY`). Sem `dueDate`, conta de hoje. E nunca encurta o que já foi pago. */
      const vencimento = meioDiaDo(vVenc)
      const base = Number.isFinite(vencimento) ? vencimento : Date.now()
      const dias = ciclo === 'anual' ? DIAS_DO_PERIODO_ANUAL : DIAS_DO_PERIODO_MENSAL
      const vale = periodoQueVale(atual, base + dias * DIA_MS, ciclo)
      if (vale.manteve) {
        const nota = 'periodo-mantido: o pago antes vale até mais tarde'
        log('warn', { event: 'billing_periodo_mantido', error: nota, requestId })
        motivo = motivo ? `${motivo}; ${nota}` : nota
      }
      /* A linha lida, fora do estreitamento do predicado abaixo (que, no `false`, a daria como `null`). */
      const linha: Subscription | null = atual
      if (canceladaSemRenovar(atual, { assinatura: vSub })) {
        return manterCancelada(userIdEfetivo, atual, vale.fim, base, motivo, requestId)
      }
      /**
       * A ASSINATURA PAGA QUE NÃO É A REGISTRADA (SEC-F4-4) — uma tentativa anterior desta MESMA conta (o dono vem da
       * API), paga numa corrida com o `/assinar` seguinte ou órfã de antes da trava. O plano é concedido pelo valor
       * pago, como sempre (acima); o que faltava: se a linha NÃO está paga pela registrada (é uma tentativa em
       * `trialing`, ou uma linha cancelada) e a paga continua VIVA no Asaas, ela passa a ser a registrada — senão o
       * "Cancelar" do app cancelaria a tentativa não paga e a paga seguiria cobrando todo mês, sem como parar. A
       * tentativa que estava registrada (não paga) é cancelada no Asaas depois. Linha paga pela registrada não é
       * adotada (concede pelo valor, divergência no motivo); registrada COM pagamento, mesmo fora do período, é
       * `nao-aplicado` (duas cobranças pagas: fila do admin).
       */
      const registrada: Tentativa | null = linha?.providerSubscriptionId
        ? { assinatura: linha.providerSubscriptionId }
        : linha?.providerInstallmentId
          ? { parcelamento: linha.providerInstallmentId }
          : null
      const outraTentativa = Boolean(
        vSub && registrada && linha?.providerSubscriptionId !== vSub && linha && !pagaPelaRegistrada(linha),
      )
      /* DUAS COBRANÇAS PAGAS da mesma conta (a registrada também tem pagamento: renovação atrasada dela, ou duas
         tentativas pagas antes do 1º webhook): nada é adotado nem concedido por conta própria — a pessoa está pagando
         em dobro e alguém precisa estornar uma. Fica `nao-aplicado`, na fila do admin, com as duas no motivo. */
      if (adocao && conferidoNaApi && outraTentativa && registrada && (await adocao.registradaPaga(registrada))) {
        const aRegistrada =
          'assinatura' in registrada ? registrada.assinatura : `parcelamento ${registrada.parcelamento}`
        const nota = `duas-cobrancas-pagas: ${vSub} paga e a registrada ${aRegistrada} também tem pagamento; estorne uma no painel do Asaas e reprocesse`
        log('error', { event: 'billing_duas_cobrancas_pagas', error: nota, requestId })
        return { estado: 'nao-aplicado', motivo: motivo ? `${motivo}; ${nota}` : nota }
      }
      const adotar = Boolean(adocao && conferidoNaApi && outraTentativa && vSub && (await adocao.viva(vSub)))
      if (adotar && registrada) {
        const antes = 'assinatura' in registrada ? registrada.assinatura : `parcelamento ${registrada.parcelamento}`
        const nota = `tentativa-adotada: ${vSub} (paga) passa a ser a registrada no lugar de ${antes}`
        log('warn', { event: 'billing_tentativa_adotada', error: nota, requestId })
        motivo = motivo ? `${motivo}; ${nota}` : nota
      }
      await subscriptionsRepo.upsert(userIdEfetivo, {
        plan: plano,
        /* As cotas do plano concedido saem da MESMA versão que leu o valor pago. */
        matrizDoPlano: versao,
        status: 'active',
        ciclo: vale.ciclo,
        currentPeriodEnd: vale.fim,
        cancelAtPeriodEnd: 0,
        /* A ÂNCORA DA JANELA DA COTA (change `cota-pelo-periodo-pago`): só um pagamento a grava, e só quando ELE
           concede o período (mantido o período maior pago antes, a âncora é a dele). */
        ...(vale.manteve ? {} : { periodoPagoDesde: base }),
        /* Chegada a troca, a assinatura registrada passa a cobrar o plano novo: `planoDaCobranca` anda junto,
           ou o próximo valor fora da matriz (juros) seria lido contra o preço do plano antigo. */
        ...(trocaChegou ? { trocaPara: null, trocaAPartirDe: null, planoDaCobranca: plano } : {}),
        /* A ADOTADA cobra o que foi pago: o plano e o ciclo saem do valor, na versão que o leu. */
        ...(adotar
          ? {
              provider: 'asaas',
              providerSubscriptionId: vSub,
              providerInstallmentId: null,
              meio: 'assinatura' as const,
              planoDaCobranca: plano,
              cicloDaCobranca: ciclo,
              matrizDaCobranca: versao,
            }
          : {}),
      })
      if (adotar && adocao && registrada) {
        const deslocada = await adocao.encerrarDeslocada(registrada)
        if (deslocada !== 'cancelada') {
          const nota = `tentativa-deslocada-nao-cancelada (${deslocada}): cancele no painel do Asaas`
          log('warn', { event: 'billing_tentativa_deslocada', error: nota, requestId })
          motivo = `${motivo}; ${nota}`
        }
      }
      return { estado: 'aplicado', motivo }
    }
    /**
     * DAQUI PARA BAIXO, OS EVENTOS QUE TIRAM ALGUMA COISA DE ALGUÉM — e por isso nenhum deles vale só
     * pelo payload quando há API para perguntar (auditoria de cobrança de 02/10/2026). O GAP-011
     * fechou a CONCESSÃO forjada; o atraso, o estorno e a assinatura removida continuavam aplicados
     * com o que o corpo dizia, e um token de webhook vazado derrubava o plano de qualquer conta com
     * um POST. A regra é a mesma do pagamento confirmado: a API confirma, ou o evento fica
     * `nao-aplicado` (fila do admin) e nada cai; API fora do ar sobe como exceção → 500 → o Asaas
     * reentrega.
     */
    case 'PAYMENT_OVERDUE': {
      const p = await conferirPagamento(ev, userId, verificar, STATUS_DE_ATRASO, STATUS_DE_PAGO)
      if ('estado' in p) return p
      /* Cobrança AVULSA vencida é checkout de créditos abandonado (vence em 3 dias): não é parcela do
         plano, e marcar `past_due` por causa dela punha o assinante em dia em "pagamento atrasado". */
      if (!p.assinatura && !p.parcelamento) {
        return { estado: 'ignorado', motivo: `cobrança avulsa ${p.id ?? '?'} vencida: não é parcela do plano` }
      }
      const atual = await subscriptionsRepo.getActive(p.userId)
      if (!atual) return { estado: 'ignorado', motivo: 'atraso sem assinatura registrada: nada a marcar' }
      const divergencia = divergenciaDaLinha(atual, p)
      if (divergencia) return { estado: 'nao-aplicado', motivo: `atraso não aplicado — ${divergencia}` }
      // A graça de `subConcede` mantém o acesso até `currentPeriodEnd`; o Asaas cobra o pagador.
      await subscriptionsRepo.upsert(p.userId, { status: 'past_due' })
      return { estado: 'aplicado', motivo: null }
    }
    case 'PAYMENT_REFUNDED':
      return aplicarDinheiroDevolvido(ev, userId, verificar, STATUS_DE_ESTORNO, 'estorno')
    /**
     * CHARGEBACK — o titular do cartão contestou a compra na operadora. `REQUESTED` = o dinheiro foi
     * retido e está em disputa; `DISPUTE` = nós contestamos, e ele segue retido. Nos dois o efeito é
     * o do estorno: não há período pago, o acesso termina agora (e a compra de créditos deixa de
     * conceder). Antes caíam no `default`: quem contestava ficava com o ano de acesso E com o
     * dinheiro de volta. Se a disputa for perdida, o Asaas manda `PAYMENT_REFUNDED` — o mesmo
     * efeito, de novo, sem dano.
     */
    case 'PAYMENT_CHARGEBACK_REQUESTED':
    case 'PAYMENT_CHARGEBACK_DISPUTE':
      return aplicarDinheiroDevolvido(ev, userId, verificar, STATUS_DE_CHARGEBACK, 'chargeback')
    case 'PAYMENT_AWAITING_CHARGEBACK_REVERSAL':
      /* A disputa foi ganha por NÓS e o dinheiro está voltando: este evento não derruba nada. Também
         não DEVOLVE o acesso sozinho — ele foi cortado quando o chargeback chegou, e reativar a conta
         de quem contestou é decisão de gente (rota admin de assinatura). Fica auditado e no log. */
      log('warn', { event: 'billing_chargeback_revertido', error: `${ev.payment?.id ?? '?'}`, requestId })
      return {
        estado: 'ignorado',
        motivo: `chargeback revertido a nosso favor (pagamento ${ev.payment?.id ?? '?'}): nada a derrubar; o acesso cortado na disputa não volta sozinho`,
      }
    case 'PAYMENT_DELETED': {
      /* A cobrança foi REMOVIDA no Asaas (pelo painel, ou junto com a assinatura/parcelamento).
         - Compra de créditos: a compra deixa de conceder — pendente, ela nunca mais poderá ser paga.
         - Fatura de assinatura ou parcela: o plano NÃO se decide por aqui. Uma fatura em aberto
           removida nunca concedeu nada; o que encerra o plano é o evento da assinatura (ou o estorno,
           se ela estava paga). Fica `ignorado` com o porquê, e não mais "evento-nao-tratado". */
      const id = ev.payment?.id
      let avulsa = !ev.payment?.subscription && !ev.payment?.installment
      if (verificar) {
        if (!id) {
          return { estado: 'nao-aplicado', motivo: 'cobrança removida sem id de pagamento para conferir no Asaas' }
        }
        const real = await verificar(id)
        // 404 também confirma: a cobrança não existe lá. Existindo, tem de estar marcada como removida.
        if (real && !real.deleted) {
          return {
            estado: 'nao-aplicado',
            motivo: `pagamento ${id} não está removido no Asaas (status ${real.status}) — evento não confere`,
          }
        }
        if (real) avulsa = !real.subscription && !real.installment
      }
      if (!avulsa || !id) {
        return {
          estado: 'ignorado',
          motivo: 'cobrança de assinatura/parcelamento removida: o plano segue os eventos da assinatura e do pagamento',
        }
      }
      await creditsRepo.cancelarCompra(id)
      await usoCreditosRepo.devolverPedidoDoProvedor(id)
      return { estado: 'aplicado', motivo: null }
    }
    case 'ESTORNO_ARREPENDIMENTO': {
      /* REAPLICAÇÃO de um arrependimento cujo estorno o Asaas recusou (fila do admin). Tenta o
         estorno de novo; falhando outra vez, continua pendente com o motivo novo. O do 12x estorna o
         PARCELAMENTO inteiro (`installment`), numa chamada só. */
      const pagamentoId = ev.payment?.id
      const parcelamentoId = ev.payment?.installment
      if (!pagamentoId && !parcelamentoId) return { estado: 'nao-aplicado', motivo: 'estorno sem id de pagamento' }
      try {
        const descricao = 'Arrependimento em 7 dias (CDC art. 49) — reprocessado'
        if (parcelamentoId) await estornarParcelamento(parcelamentoId, descricao)
        else {
          const valor = ev.payment?.value ?? (await buscarPagamento(pagamentoId as string))?.value
          if (valor === undefined) return { estado: 'nao-aplicado', motivo: 'estorno sem o valor da cobrança' }
          await pedirEstorno(pagamentoId as string, descricao, valor)
        }
      } catch (err) {
        return { estado: 'nao-aplicado', motivo: `estorno falhou de novo: ${String(err).slice(0, 200)}` }
      }
      await subscriptionsRepo.upsert(userId, { status: 'canceled', currentPeriodEnd: Date.now(), cancelAtPeriodEnd: 0 })
      return { estado: 'aplicado', motivo: 'estorno reprocessado' }
    }
    /**
     * A ASSINATURA DEIXOU DE RENOVAR — removida (`DELETED`) ou inativada (`INACTIVATED`, que caía no
     * `default`). O efeito é o do botão Cancelar fora dos 7 dias: `canceled` SEM mexer no
     * `currentPeriodEnd`, então o que já foi pago vale até o fim (entitlements.subConcede).
     *
     * A CONFERÊNCIA, nesta ordem:
     *  1. É A ASSINATURA REGISTRADA? Quem prova de quem ela é somos nós (`providerSubscriptionId`,
     *     gravado por `/assinar`), não o `externalReference` do corpo. A remoção de uma assinatura
     *     ANTIGA da mesma conta não cancela a atual (nem o 12x): é `ignorado`, com o porquê.
     *  2. ELA PAROU MESMO? A API tem de dizer removida, inativa/expirada — ou 404, que para o id que
     *     NÓS registramos só pode ser "não existe mais". Se ela segue ativa lá, o evento não confere:
     *     `nao-aplicado`, e ninguém perde a renovação.
     */
    case 'SUBSCRIPTION_DELETED':
    case 'SUBSCRIPTION_INACTIVATED': {
      const subId = ev.subscription?.id
      const atual = await subscriptionsRepo.getActive(userId)
      if (!atual) {
        return { estado: 'ignorado', motivo: 'assinatura encerrada no Asaas sem assinatura registrada aqui' }
      }
      const registrada = Boolean(subId && atual.providerSubscriptionId === subId)
      if (!registrada && (atual.providerSubscriptionId || atual.providerInstallmentId)) {
        const aRegistrada = atual.providerSubscriptionId ?? `parcelamento ${atual.providerInstallmentId}`
        return {
          estado: 'ignorado',
          motivo: `assinatura ${subId ?? '?'} encerrada no Asaas não é a registrada (${aRegistrada}): a atual segue como está`,
        }
      }
      if (verificarAssinatura) {
        if (!subId) return { estado: 'nao-aplicado', motivo: 'evento de assinatura sem id para conferir no Asaas' }
        const real = await verificarAssinatura(subId)
        if (!real) {
          /* 404. Para a assinatura registrada, confirma. Para uma linha SEM id do provedor (plano
             concedido pelo admin), não prova nada — qualquer id inventado dá 404. */
          if (!registrada) {
            return {
              estado: 'nao-aplicado',
              motivo: `assinatura ${subId} não encontrada no Asaas (evento não confere)`,
            }
          }
        } else {
          if (real.externalReference ? real.externalReference !== String(userId) : !registrada) {
            return {
              estado: 'nao-aplicado',
              motivo: `assinatura ${subId} não pertence a esta conta no Asaas (evento não confere)`,
            }
          }
          const parou = real.deleted === true || real.status === 'INACTIVE' || real.status === 'EXPIRED'
          if (!parou) {
            return {
              estado: 'nao-aplicado',
              motivo: `assinatura ${subId} segue ${real.status ?? 'de pé'} no Asaas (não removida nem inativa)`,
            }
          }
        }
      }
      /* `cancelAtPeriodEnd = 1`, como o botão Cancelar: a assinatura registrada não renova mais, e um
         pagamento atrasado dela não a reativa (`canceladaSemRenovar`). */
      await subscriptionsRepo.upsert(userId, { status: 'canceled', cancelAtPeriodEnd: 1 })
      return { estado: 'aplicado', motivo: null }
    }
    default:
      // Evento que não tratamos: auditado pela tabela, sem efeito — nunca pendente.
      return { estado: 'ignorado', motivo: `evento-nao-tratado: ${ev.event}` }
  }
}

/* Os status da API que CONFIRMAM cada evento (docs.asaas.com, status de cobrança). */
const STATUS_DE_PAGO = new Set(['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'])
const STATUS_DE_ATRASO = new Set(['OVERDUE'])
const STATUS_DE_ESTORNO = new Set(['REFUNDED'])
/* `AWAITING_CHARGEBACK_REVERSAL` fica FORA de propósito: é a disputa já ganha por nós. Um
   `CHARGEBACK_REQUESTED` reprocessado depois disso não pode derrubar ninguém. `REFUNDED` entra: é a
   disputa perdida, e o dinheiro voltou do mesmo jeito. */
const STATUS_DE_CHARGEBACK = new Set(['CHARGEBACK_REQUESTED', 'CHARGEBACK_DISPUTE', 'REFUNDED'])

/** O pagamento do evento, já trocado pelo que a API diz dele quando há verificador. */
interface PagamentoConferido {
  id: string | undefined
  assinatura: string | undefined
  parcelamento: string | undefined
  /** O dono: o `externalReference` da API quando ela o traz; senão, o do payload. */
  userId: UserId
  /** O vencimento (`AAAA-MM-DD`) e o valor da cobrança — da API quando há verificador. */
  vencimento: string | undefined
  valor: number | undefined
}

/**
 * CONFERE NA API o pagamento de um evento que TIRA alguma coisa. Devolve o pagamento como a API o
 * conhece — assinatura, parcelamento e DONO saem dela, não do corpo — ou o resultado que encerra o
 * evento sem efeito:
 *  - sem id, inexistente lá, ou com um status que não é o que o evento afirma → `nao-aplicado`;
 *  - com um status de `inofensivos` → `ignorado` (o atraso que chegou depois de a fatura ser paga
 *    não é fraude nem pendência: é ordem de entrega).
 * Sem verificador (self-host, webhook sem `ASAAS_API_KEY`) vale o payload, como sempre valeu.
 */
async function conferirPagamento(
  ev: EventoAsaas,
  userId: UserId,
  verificar: VerificadorDePagamento | undefined,
  confirmam: ReadonlySet<string>,
  inofensivos?: ReadonlySet<string>,
): Promise<PagamentoConferido | ResultadoDoEvento> {
  const id = ev.payment?.id
  if (!verificar) {
    return {
      id,
      assinatura: ev.payment?.subscription,
      parcelamento: ev.payment?.installment,
      userId,
      vencimento: ev.payment?.dueDate,
      valor: ev.payment?.value,
    }
  }
  if (!id) return { estado: 'nao-aplicado', motivo: `${ev.event} sem id de pagamento para conferir no Asaas` }
  const real = await verificar(id)
  if (!real) return { estado: 'nao-aplicado', motivo: `pagamento ${id} não encontrado no Asaas (evento não confere)` }
  if (!confirmam.has(real.status)) {
    if (inofensivos?.has(real.status)) {
      return { estado: 'ignorado', motivo: `pagamento ${id} já está ${real.status} no Asaas: ${ev.event} superado` }
    }
    return {
      estado: 'nao-aplicado',
      motivo: `pagamento ${id} com status ${real.status} no Asaas (${ev.event} não confere)`,
    }
  }
  return {
    id,
    assinatura: real.subscription || undefined,
    parcelamento: real.installment || undefined,
    userId: real.externalReference ? asUserId(real.externalReference) : userId,
    vencimento: real.dueDate || undefined,
    valor: real.value,
  }
}

/**
 * O pagamento é do fluxo que a linha REGISTRA? Uma linha com id do provedor só é derrubada por um
 * pagamento da assinatura ou do parcelamento que ela guarda: o estorno (ou o atraso) de uma
 * assinatura ANTIGA da mesma conta não pode levar o plano atual junto. Linha sem id nenhum (plano
 * concedido pelo admin, ou de antes de os ids existirem) não tem com o que comparar e segue a regra
 * antiga. Devolve o motivo da divergência, ou `null` quando confere.
 */
function divergenciaDaLinha(atual: Subscription, p: PagamentoConferido): string | null {
  if (!atual.providerSubscriptionId && !atual.providerInstallmentId) return null
  if (p.assinatura && p.assinatura === atual.providerSubscriptionId) return null
  if (p.parcelamento && p.parcelamento === atual.providerInstallmentId) return null
  const pago = p.assinatura ? `assinatura ${p.assinatura}` : `parcelamento ${p.parcelamento}`
  const registrado = [
    atual.providerSubscriptionId ? `assinatura ${atual.providerSubscriptionId}` : '',
    atual.providerInstallmentId ? `parcelamento ${atual.providerInstallmentId}` : '',
  ]
    .filter(Boolean)
    .join(' / ')
  return `cobrança-divergente: pagamento ${p.id ?? '?'} é de ${pago}, registrado ${registrado}`
}

/**
 * O DINHEIRO VOLTOU (estorno) OU ESTÁ RETIDO (chargeback) — o efeito é um só.
 *  - Compra avulsa: a compra deixa de conceder crédito (evento inverso). A parcela do 12x também
 *    não tem `subscription` — mas tem `installment`, e o estorno dela é do PLANO.
 *  - Parcela de assinatura ou do 12x: não há período pago, então o acesso termina AGORA. Sem zerar
 *    `currentPeriodEnd`, o "cancelado mantém até o fim do período" (entitlements) deixaria quem foi
 *    reembolsado com o mês de graça.
 *
 * As exceções (revisões do PR #131) só existem na ASSINATURA recorrente e nunca deixam um CHARGEBACK sumir como
 * `ignorado`: o chargeback é do titular do cartão contra a operadora, e o que não revoga vai para revisão humana
 * (`nao-aplicado`). O ESTORNO é ato do lojista (nós ou o painel), e o que ele não revoga fica `ignorado` com o porquê.
 *  - a cobrança devolvida não é a do período em vigor (`cobrancaForaDoPeriodoEmVigor`);
 *  - ela é uma DUPLICATA: outra cobrança paga da mesma assinatura, com o MESMO vencimento (`duplicataPaga`).
 */
async function aplicarDinheiroDevolvido(
  ev: EventoAsaas,
  userId: UserId,
  verificar: VerificadorDePagamento | undefined,
  confirmam: ReadonlySet<string>,
  oQue: 'estorno' | 'chargeback',
): Promise<ResultadoDoEvento> {
  const p = await conferirPagamento(ev, userId, verificar, confirmam)
  if ('estado' in p) return p
  if (!p.assinatura && !p.parcelamento && p.id) {
    await creditsRepo.cancelarCompra(p.id)
    await usoCreditosRepo.devolverPedidoDoProvedor(p.id)
    return { estado: 'aplicado', motivo: null }
  }
  const semRevogar = (porque: string): ResultadoDoEvento =>
    oQue === 'chargeback'
      ? { estado: 'nao-aplicado', motivo: `chargeback não revogado, para revisão — ${porque}` }
      : { estado: 'ignorado', motivo: `estorno não revoga — ${porque}` }
  /* Até DUAS leituras: a revogação é uma escrita condicional ao período lido (`revogarSePeriodoIgual`). Se um
     pagamento confirmou entre a leitura e a escrita, relê e reavalia uma vez; mudando de novo, não lança (o Asaas
     reentregaria em rajada de 500): estorno E chargeback ficam `nao-aplicado`, na fila do admin. NÃO `ignorado`: a
     reconciliação pula a cobrança que já tem evento de estorno em qualquer estado (`reconciliarDesfeitas`), e o
     reembolsado ficaria com o acesso sem ninguém saber. */
  for (let tentativa = 1; ; tentativa++) {
    const atual = await subscriptionsRepo.getActive(p.userId)
    if (!atual) return { estado: 'ignorado', motivo: `${oQue} sem assinatura registrada: nada a revogar` }
    const divergencia = divergenciaDaLinha(atual, p)
    if (divergencia) return { estado: 'nao-aplicado', motivo: `${oQue} não aplicado — ${divergencia}` }
    const fora = cobrancaForaDoPeriodoEmVigor(atual, p)
    if (fora) {
      log('warn', { event: 'billing_estorno_de_cobranca_antiga', error: fora })
      return semRevogar(`cobrança antiga, não é a do período em vigor: ${fora}`)
    }
    const duplicata = await duplicataPaga(p, verificar)
    if (duplicata) {
      log('warn', { event: 'billing_estorno_com_outra_paga', error: duplicata })
      return semRevogar(`cobrança duplicada: ${duplicata}`)
    }
    if (await subscriptionsRepo.revogarSePeriodoIgual(p.userId, atual.currentPeriodEnd ?? null)) {
      return { estado: 'aplicado', motivo: null }
    }
    log('warn', { event: 'billing_estorno_periodo_mudou', error: `${oQue} ${p.id ?? '?'} tentativa ${tentativa}` })
    if (tentativa >= 2) {
      return {
        estado: 'nao-aplicado',
        motivo: `${oQue} não revogado, para revisão — o período mudou durante a aplicação (outro pagamento confirmou no meio)`,
      }
    }
  }
}

/**
 * A DUPLICATA (só na assinatura recorrente): outra cobrança da MESMA assinatura, com o MESMO vencimento, que segue paga
 * no Asaas. Estornar uma das duas não tira o período que a outra pagou. Os candidatos são os pagamentos confirmados que
 * o servidor já recebeu deste titular (`billing_events`); quem decide é a API. Nunca no 12x: as 12 parcelas são o
 * MESMO ano e uma não é duplicata da outra. Sem verificador (self-host) ou sem vencimento, não há duplicata a provar.
 */
async function duplicataPaga(
  p: PagamentoConferido,
  verificar: VerificadorDePagamento | undefined,
): Promise<string | null> {
  if (!verificar || !p.id || !p.assinatura || p.parcelamento || !p.vencimento) return null
  const refs = await billingEventsRepo.pagamentosConfirmadosDoUsuario(String(p.userId), p.id)
  for (const ref of refs) {
    const real = await verificar(ref)
    if (!real || !STATUS_DE_PAGO.has(real.status)) continue
    if (real.subscription !== p.assinatura || real.installment || real.dueDate !== p.vencimento) continue
    return `o pagamento ${ref} (mesmo vencimento, ${real.dueDate}) segue pago no Asaas`
  }
  return null
}

/**
 * A COBRANÇA DEVOLVIDA NÃO É A DO PERÍODO EM VIGOR (auditoria de 14/11/2026)? O estorno de uma mensalidade ANTIGA da
 * assinatura registrada (a de outubro) não pode levar o novembro, que segue pago: a pessoa receberia MENOS do que
 * pagou.
 *  - Com a âncora (`periodoPagoDesde`, o vencimento da cobrança que concedeu o período — só o pagamento a grava): a
 *    cobrança é a do período se o vencimento dela bate com a âncora (folga de 7 dias, o ajuste de vencimento do Asaas).
 *    É o critério certo mesmo depois do cancelamento, que move o `currentPeriodEnd` mas não a âncora.
 *  - Sem âncora (linha de antes da 0019): o fim que ela concedeu (vencimento + ciclo) contra o `currentPeriodEnd`.
 * Só a ASSINATURA recorrente: o 12x ancora as 12 parcelas no mesmo ano (estornar uma parcela é desfazer o ano), e sem
 * vencimento não há com o que comparar — nos dois casos vale a regra de sempre (revoga). Devolve o porquê, ou `null`.
 */
function cobrancaForaDoPeriodoEmVigor(atual: Subscription, p: PagamentoConferido): string | null {
  if (!p.assinatura || p.parcelamento) return null
  const vencimento = meioDiaDo(p.vencimento)
  if (!Number.isFinite(vencimento)) return null
  const folga = 7 * DIA_MS
  if (atual.periodoPagoDesde != null) {
    if (Math.abs(vencimento - atual.periodoPagoDesde) <= folga) return null
    return `pagamento ${p.id ?? '?'} (vencimento ${p.vencimento}); o período em vigor foi concedido pela cobrança de ${new Date(atual.periodoPagoDesde).toISOString().slice(0, 10)} — mantido`
  }
  if (atual.currentPeriodEnd == null) return null
  const cicloDaLinha = atual.cicloDaCobranca ?? atual.ciclo
  const ciclo =
    planoPeloPagamento(p.valor, versaoDaCobranca(atual) ?? 'atual')?.ciclo ??
    (cicloDaLinha === 'anual' ? 'anual' : 'mensal')
  const fimDela = vencimento + (ciclo === 'anual' ? DIAS_DO_PERIODO_ANUAL : DIAS_DO_PERIODO_MENSAL) * DIA_MS
  if (atual.currentPeriodEnd <= fimDela + folga) return null
  return `pagamento ${p.id ?? '?'} (vencimento ${p.vencimento}) cobria até ${new Date(fimDela).toISOString().slice(0, 10)}; o período em vigor vai até ${new Date(atual.currentPeriodEnd).toISOString().slice(0, 10)}, pago depois — mantido`
}

/**
 * O EFEITO DE UMA PARCELA DO 12x CONFIRMADA (C5) — o ano inteiro, no vencimento da 1ª parcela.
 *
 * As três conferências, na ordem:
 *  1. A PARCELA É DO ANUAL: o valor é uma das parcelas que o Asaas cobra de `precoAnualBrl` em
 *     `PARCELAS_DO_ANUAL` vezes (no Premium, R$ 12,49, ou R$ 12,51 na última; `valoresDasParcelas`).
 *     Qualquer outro valor não paga plano nenhum — R$ 12,49 como mensalidade seria o Premium por
 *     menos que o Essencial.
 *  2. NO CARTÃO: o 12x só é criado com `CREDIT_CARD` (`criarParcelamento`), e só nele o ano inteiro
 *     é compromisso da operadora. Uma parcela de carnê (Pix/boleto) que confirme aqui não é nossa —
 *     fica pendente para o admin, em vez de dar o ano por uma parcela.
 *  3. O PARCELAMENTO É O REGISTRADO: se não for, o pagante recebe o que pagou e a divergência fica
 *     escrita (a mesma regra da assinatura divergente).
 *
 * IDEMPOTENTE POR CONSTRUÇÃO, além da marca do evento: as 12 confirmações ancoram no vencimento da
 * 1ª parcela (`vencimentoDaPrimeiraParcela`) e dão o MESMO fim; e o período nunca encurta.
 */
async function aplicarParcela(
  userId: UserId,
  p: {
    parcelamento: string
    numero: number | undefined
    tipo: string | undefined
    valor: number | undefined
    vencimento: string | undefined
    requestId: string | undefined
  },
): Promise<ResultadoDoEvento> {
  const atual = await subscriptionsRepo.getActive(userId)
  /* A versão da matriz do checkout, como na assinatura (`versaoDaCobranca`). */
  const versao = versaoDaCobranca(atual)
  if (!versao) {
    return {
      estado: 'nao-aplicado',
      motivo: 'matriz-desconhecida: a cobrança registrada tem uma versão de matriz ilegível',
    }
  }
  const pago = planoPeloPagamento(p.valor, versao, {
    parcelas: PARCELAS_DO_ANUAL,
    preferido: planoDesteParcelamento(atual, p.parcelamento),
  })
  if (!pago) {
    /* Valor que é parcela de MAIS DE UM plano (R$ 12,49: a última do Plus e a padrão do Premium) sem vínculo
       confiável com o plano deste parcelamento: não se concede por palpite — nem o mais barato. Fica
       pendente para o admin, com o porquê. */
    const ambigua = candidatosDoValor(p.valor, PARCELAS_DO_ANUAL, versao).length > 1
    if (ambigua) log('warn', { event: 'billing_parcela_ambigua', error: `${p.parcelamento}`, requestId: p.requestId })
    return {
      estado: 'nao-aplicado',
      motivo: ambigua
        ? `parcela-desconhecida: R$ ${p.valor} é parcela do anual de ${candidatosDoValor(p.valor, PARCELAS_DO_ANUAL, versao).join(' e ')}, e o parcelamento ${p.parcelamento} não tem plano registrado que desempate`
        : `parcela-desconhecida: R$ ${p.valor} do parcelamento ${p.parcelamento} não é parcela do anual`,
    }
  }
  if (p.tipo && p.tipo !== 'CREDIT_CARD') {
    return {
      estado: 'nao-aplicado',
      motivo: `parcelamento ${p.parcelamento} fora do cartão (${p.tipo}): o 12x só concede o ano no cartão`,
    }
  }

  let motivo: string | null = null
  if (atual?.providerInstallmentId && atual.providerInstallmentId !== p.parcelamento) {
    motivo = `parcelamento-divergente: pago ${p.parcelamento}, registrado ${atual.providerInstallmentId}`
    log('warn', { event: 'billing_parcelamento_divergente', error: motivo, requestId: p.requestId })
  }

  const primeira = vencimentoDaPrimeiraParcela(p.vencimento, p.numero)
  const base = Number.isFinite(primeira) ? primeira : Date.now()
  const vale = periodoQueVale(atual, base + DIAS_DO_PERIODO_ANUAL * DIA_MS, 'anual')
  /* As parcelas do cartão confirmam juntas, mas cada RECEIVED cai no mês dela: o 12x cancelado depois
     dos 7 dias recebe parcelas pelo ano todo, e nenhuma delas o reativa. */
  if (canceladaSemRenovar(atual, { parcelamento: p.parcelamento })) {
    return manterCancelada(userId, atual, vale.fim, base, motivo, p.requestId)
  }
  await subscriptionsRepo.upsert(userId, {
    plan: pago.plano,
    matrizDoPlano: versao,
    status: 'active',
    ciclo: vale.ciclo,
    provider: 'asaas',
    meio: 'parcelamento',
    providerInstallmentId: p.parcelamento,
    /* O par (id do parcelamento, plano dele) anda junto: se a parcela de um parcelamento DIVERGENTE passou a
       ser o registrado, o plano registrado passa a ser o que ele pagou — senão a próxima parcela ambígua dele
       seria desempatada pelo plano do parcelamento anterior. */
    planoDaCobranca: pago.plano,
    currentPeriodEnd: vale.fim,
    cancelAtPeriodEnd: 0,
    // A âncora da janela da cota: o vencimento da 1ª parcela, o mesmo das 12 (change `cota-pelo-periodo-pago`).
    ...(vale.manteve ? {} : { periodoPagoDesde: base }),
  })
  return { estado: 'aplicado', motivo }
}

/**
 * O PLANO LIGADO A ESTE PARCELAMENTO — o desempate da parcela ambígua (planos v4). Só vale quando o
 * parcelamento pago é o REGISTRADO na linha: o plano de uma linha que aponta para outro parcelamento (o
 * Premium antigo de quem assinou o Plus, ou vice-versa) não diz nada sobre este.
 *  - `planoDaCobranca`: gravado por `/assinar` junto com o id (migração 0008). É o vínculo de verdade: `/assinar`
 *    numa linha existente troca os ids sem tocar em `plan` (GAP-001).
 *  - Linha de antes da 0008 (`planoDaCobranca` nulo): o `plan` gravado. Ela é de antes de o Plus existir, então
 *    o parcelamento dela só pode ser de um plano da v3.
 * Sem vínculo, ou com plano que não é pago (Grátis), `null`: a parcela ambígua não concede.
 */
function planoDesteParcelamento(atual: Subscription | null, parcelamento: string): PlanoPago | null {
  if (!atual || atual.providerInstallmentId !== parcelamento) return null
  const plano = normalizarPlano(atual.planoDaCobranca ?? atual.plan)
  return ehPlanoPago(plano) ? plano : null
}

/**
 * O PLANO DESTA ASSINATURA — o par de `planoDesteParcelamento` para a assinatura recorrente (auditoria de
 * 14/11/2026). Só vale quando a assinatura paga é a REGISTRADA na linha: aí `planoDaCobranca` (gravado por
 * `/assinar` junto com o id) é o plano que ela cobra. Linha de antes da 0008: o `plan` gravado, como no 12x.
 */
function planoDestaAssinatura(atual: Subscription | null, assinatura: string | undefined): PlanoPago | null {
  if (!atual || !assinatura || atual.providerSubscriptionId !== assinatura) return null
  const plano = normalizarPlano(atual.planoDaCobranca ?? atual.plan)
  return ehPlanoPago(plano) ? plano : null
}

/**
 * O PLANO QUE UM VALOR FORA DA MATRIZ PAGA: entre os candidatos (o plano desta cobrança e o da troca pendente),
 * o mais caro cujo preço NO CICLO DA COBRANÇA REGISTRADA o valor cobre. `null` = não cobre nenhum — nada é
 * concedido. O ciclo não sobe pelo valor: R$ 150 numa assinatura mensal é mensalidade com algo a mais, não um ano.
 */
function maisCaroCoberto(
  candidatos: readonly PlanoPago[],
  valor: number,
  ciclo: CicloDeCobranca,
  versao: VersaoDaMatriz,
): { plano: PlanoPago; ciclo: CicloDeCobranca } | null {
  let melhor: { plano: PlanoPago; preco: number } | null = null
  for (const plano of candidatos) {
    const { precoMensalBrl: mensal, precoAnualBrl: anual } = matrizDe(versao)[plano]
    const preco = ciclo === 'anual' ? anual : mensal
    if (preco === null || valor + 0.005 < preco) continue
    if (!melhor || preco > melhor.preco) melhor = { plano, preco }
  }
  return melhor ? { plano: melhor.plano, ciclo } : null
}

/** Estados do pagamento no Asaas em que o dinheiro voltou (ou está voltando): um confirmado tardio não concede nada. */
const PAGAMENTO_JA_DESFEITO: ReadonlySet<string> = new Set([
  'REFUNDED',
  'REFUND_REQUESTED',
  'REFUND_IN_PROGRESS',
  'CHARGEBACK_REQUESTED',
  'CHARGEBACK_DISPUTE',
  'AWAITING_CHARGEBACK_REVERSAL',
])

/**
 * Os planos que este valor paga, numa cobrança única (`parcelas` 1: mensalidade ou ano à vista) ou como parcela
 * do 12x (`PARCELAS_DO_ANUAL`). Mais de um = AMBÍGUO, e o webhook não concede por palpite.
 */
function candidatosDoValor(valor: number | undefined, parcelas: number, versao: VersaoDaMatriz): PlanoPago[] {
  if (typeof valor !== 'number') return []
  return PLANOS_PAGOS.filter((plano) =>
    valoresCobraveis(plano, versao).some((v) => v.parcelas === parcelas && Math.abs(v.valor - valor) < 0.005),
  )
}

/**
 * A VERSÃO DA MATRIZ DA COBRANÇA REGISTRADA (migração 0069): a que `/assinar` gravou com o `planoDaCobranca`. Sem linha, ou linha
 * de antes da coluna: `atual` (a única que existia). Texto ilegível: `null`, e quem concede fica pendente.
 */
function versaoDaCobranca(atual: Subscription | null): VersaoDaMatriz | null {
  return lerVersaoDaMatriz(atual?.matrizDaCobranca)
}
