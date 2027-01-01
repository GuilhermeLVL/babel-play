/**
 * CRÉDITOS DE USO (montada em `/api/billing/uso-creditos`; openspec `economia-de-uso`, fase 3, tarefas 4.2 a 4.7).
 *
 *   GET  /            a tabela da compra, saldo (comprado + mesada), extrato, pedidos estornáveis e a permissão de gasto automático
 *   POST /comprar     { reais, forma: pix|cartao|indefinida, nome, cpfCnpj, email? } -> link de pagamento do Asaas (pedido `pendente`)
 *                     `reais` é a ÚNICA coisa que o cliente decide: créditos, bônus e centavos saem do servidor
 *   POST /estornar    { pedidoId } -> devolve o NÃO USADO de um pedido pago em até 7 dias (evento inverso + estorno no Asaas)
 *
 * Tudo atrás da flag `creditos_de_uso` (desligada = 404 `recurso_indisponivel`), só ADULTO (perfil protegido = 403), com posse por
 * `user_id`, Zod `strict`. O crédito só entra pelo webhook (`server/lib/billingEventos.ts`), nunca aqui. A permissão de gasto
 * automático é a de `/api/me/permissao-de-creditos`. Compra para outra pessoa (presente do responsável) não existe: o menor
 * não vê nem gasta crédito (decisão assumida; `docs/backlog/decisoes-assumidas-2026-11-29.md`).
 */
import { Router } from 'express'
import { z } from 'zod'

import { bonusDoPedido, compraDeCreditos, estornoDoPedido } from '../../src/core/economia/creditosDeUso'
import {
  CREDITOS_DE_USO,
  FLAG_CREDITOS_DE_USO,
  FLAG_VENDA_PLANOS_V5,
  matrizDe,
  planosAVenda,
} from '../../src/core/planos'
import { estadoDaContaRepo } from '../db/repositories/estadoDaConta'
import { usoCreditosRepo } from '../db/repositories/usoCreditos'
import { MENSAGEM_CHECKOUT_DESLIGADO } from '../lib/abertura'
import { asaasConfigurado } from '../lib/asaas'
import { authRequired } from '../lib/auth'
import { checkoutLigado } from '../lib/config'
import { abrirCompra, estornarNaoUsado, garantirMesada, planoParaCreditos } from '../lib/creditosDeUso'
import { erroDeRota } from '../lib/erroDeRota'
import { flagLigada } from '../lib/flags'
import { ehAdultoDeclarado } from '../lib/idade'
import { log } from '../lib/logger'
import { responderErro } from '../lib/respostaDeErro'
import { parseOr400 } from '../validation'

export const creditosDeUsoRouter = Router({ caseSensitive: true })

const comprarSchema = z
  .object({
    reais: z.number().int(),
    forma: z.enum(['pix', 'cartao', 'indefinida']).default('indefinida'),
    nome: z.string().min(2).max(120),
    cpfCnpj: z.string().regex(/^\d{11}$|^\d{14}$/, 'CPF (11) ou CNPJ (14) dígitos'),
    email: z.string().email().max(160).optional(),
  })
  .strict()

const estornarSchema = z.object({ pedidoId: z.string().min(8).max(64) }).strict()

/** Flag e idade, nesta ordem. `true` depois de já ter respondido (404 desligada, 403 menor ou sem idade). */
async function recusou(req: import('express').Request, res: import('express').Response): Promise<boolean> {
  if (!(await flagLigada(req, FLAG_CREDITOS_DE_USO))) {
    responderErro(res, 404, 'recurso indisponível', 'recurso_indisponivel')
    return true
  }
  if (!authRequired()) return false
  const quem = await ehAdultoDeclarado(req.userId)
  if (!quem.informado) {
    responderErro(res, 403, 'informe a sua data de nascimento antes', 'idade_nao_informada')
    return true
  }
  if (!quem.adulto) {
    responderErro(res, 403, 'indisponível para este perfil', 'perfil_protegido')
    return true
  }
  return false
}

/** O Premium, se estiver à venda para este pedido: o preço e os minutos de nuvem do mês, para o aviso de que ele compensa mais. */
async function premiumAVenda(
  req: import('express').Request,
): Promise<{ precoCentavos: number; minutosMes: number } | null> {
  const premium = matrizDe('atual').premium
  const ligadas = new Set<string>()
  for (const chave of [FLAG_VENDA_PLANOS_V5, ...premium.flagsDeVenda, ...(premium.encerradoPor ?? [])])
    if (await flagLigada(req, chave)) ligadas.add(chave)
  if (!checkoutLigado() || !planosAVenda((chave) => ligadas.has(chave)).includes('premium')) return null
  if (premium.precoMensalBrl === null) return null
  return {
    precoCentavos: Math.round(premium.precoMensalBrl * 100),
    minutosMes: Math.floor((premium.quotas.sttSegundosMes ?? 0) / 60),
  }
}

creditosDeUsoRouter.get('/', async (req, res) => {
  try {
    if (await recusou(req, res)) return
    await garantirMesada(req.userId).catch(() => false)
    const [plano, premium, saldo, extrato, pagos, permissao] = await Promise.all([
      planoParaCreditos(req.userId),
      premiumAVenda(req),
      usoCreditosRepo.saldo(req.userId),
      usoCreditosRepo.extrato(req.userId, 30),
      usoCreditosRepo.pedidosPagos(req.userId),
      estadoDaContaRepo.permissaoDeCreditos(req.userId),
    ])
    const agora = Date.now()
    const pedidosPagos = pagos.map((p) => ({
      id: p.id,
      creditos: p.creditos,
      valorCentavos: p.valorCentavos,
      paidAt: p.paidAt ?? 0,
      bonus: bonusDoPedido(p),
    }))
    const estornaveis = pedidosPagos.flatMap((p) => {
      const e = estornoDoPedido(pedidosPagos, saldo.comprado, p.id, agora)
      return e.ok
        ? [
            {
              pedidoId: p.id,
              creditos: e.creditos,
              valorCentavos: e.valorCentavos,
              ateEm: p.paidAt + CREDITOS_DE_USO.diasParaEstorno * 86_400_000,
            },
          ]
        : []
    })
    res.json({
      tabela: CREDITOS_DE_USO.valorLivre,
      podeComprar: plano.podeComprar,
      /** Sem plano: todo minuto de nuvem sai dos créditos, e a tela explica assim. */
      gratis: plano.gratis,
      emTeste: plano.emTeste,
      precoDoPlanoCentavos: plano.precoCentavos,
      premium,
      saldo,
      permite: permissao,
      estornaveis,
      extrato: extrato.map((e) => ({
        tipo: e.tipo,
        origem: e.origem,
        creditos: e.creditos,
        nivel: e.nivel,
        em: e.createdAt,
      })),
      vendaAberta: checkoutLigado() && asaasConfigurado(),
    })
  } catch (err) {
    res
      .status(500)
      .json({ error: erroDeRota(err, { status: 500, event: 'uso_creditos_error', requestId: req.requestId }) })
  }
})

creditosDeUsoRouter.post('/comprar', async (req, res) => {
  const dados = parseOr400(comprarSchema, req.body, res)
  if (!dados) return
  try {
    if (await recusou(req, res)) return
    if (!checkoutLigado()) return responderErro(res, 503, MENSAGEM_CHECKOUT_DESLIGADO, 'checkout_desligado')
    if (!asaasConfigurado())
      return responderErro(res, 501, 'cobrança não configurada no servidor', 'cobranca_nao_configurada')
    const compra = compraDeCreditos(dados.reais)
    if (!compra) {
      const { minReais, maxReais } = CREDITOS_DE_USO.valorLivre
      return responderErro(res, 400, `escolha um valor de R$ ${minReais} a R$ ${maxReais}`, 'valor_fora_do_intervalo')
    }
    if (!(await planoParaCreditos(req.userId)).podeComprar)
      return responderErro(
        res,
        409,
        'a compra de créditos abre quando o teste do Premium terminar',
        'creditos_depois_do_teste',
      )
    const r = await abrirCompra(req.userId, {
      compra,
      forma: dados.forma,
      nome: dados.nome,
      cpfCnpj: dados.cpfCnpj,
      email: dados.email,
    })
    log('info', {
      event: 'uso_creditos_compra_criada',
      route: '/api/billing/uso-creditos/comprar',
      requestId: req.requestId,
    })
    res.json({
      linkDePagamento: r.linkDePagamento,
      pedidoId: r.pedidoId,
      creditos: compra.creditos,
      valorCentavos: compra.valorCentavos,
    })
  } catch (err) {
    res.status(502).json({ error: `falha ao criar cobrança: ${erroDeRota(err, { event: 'uso_creditos_error' })}` })
  }
})

creditosDeUsoRouter.post('/estornar', async (req, res) => {
  const dados = parseOr400(estornarSchema, req.body, res)
  if (!dados) return
  try {
    if (await recusou(req, res)) return
    const r = await estornarNaoUsado(req.userId, dados.pedidoId)
    if (r.ok === true) {
      res.json({ creditos: r.creditos, valorCentavos: r.valorCentavos, situacao: r.situacao })
      return
    }
    const status = {
      desconhecido: 404,
      fora_do_prazo: 409,
      nada_a_devolver: 409,
      nao_configurado: 501,
      provedor_recusou: 502,
      em_analise: 409,
      estorno_amanha: 409,
    }[r.motivo]
    const mensagem =
      r.motivo === 'em_analise'
        ? 'o estorno está em conferência com o meio de pagamento; o saldo e o valor se acertam sozinhos'
        : r.motivo === 'estorno_amanha'
          ? 'o meio de pagamento só aceita um estorno por compra por dia; tente de novo amanhã, o saldo não mudou'
          : 'não foi possível estornar este pedido'
    responderErro(res, status, mensagem, r.motivo === 'estorno_amanha' ? 'estorno_amanha' : `estorno_${r.motivo}`)
  } catch (err) {
    res
      .status(500)
      .json({ error: erroDeRota(err, { status: 500, event: 'uso_creditos_error', requestId: req.requestId }) })
  }
})
