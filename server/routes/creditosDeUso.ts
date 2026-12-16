/**
 * CRÉDITOS DE USO (montada em `/api/billing/uso-creditos`; openspec `economia-de-uso`, fase 3, tarefas 4.2 a 4.7).
 *
 *   GET  /            pacotes, saldo (comprado + mesada), extrato, pedidos estornáveis e a permissão de gasto automático
 *   POST /comprar     { sku, forma: pix|cartao|indefinida, nome, cpfCnpj, email? } -> link de pagamento do Asaas (pedido `pendente`)
 *   POST /estornar    { pedidoId } -> devolve o NÃO USADO de um pedido pago em até 7 dias (evento inverso + estorno no Asaas)
 *
 * Tudo atrás da flag `creditos_de_uso` (desligada = 404 `recurso_indisponivel`), só ADULTO (perfil protegido = 403), com posse por
 * `user_id`, Zod `strict`. O crédito só entra pelo webhook (`server/lib/billingEventos.ts`), nunca aqui. A permissão de gasto
 * automático é a de `/api/me/permissao-de-creditos`. Compra para outra pessoa (presente do responsável) não existe: o menor
 * não vê nem gasta crédito (decisão assumida; `docs/backlog/decisoes-assumidas-2026-11-29.md`).
 */
import { Router } from 'express'
import { z } from 'zod'

import { estornoDoPedido, pacoteDeUso, PACOTES_DE_USO } from '../../src/core/economia/creditosDeUso'
import { CREDITOS_DE_USO, FLAG_CREDITOS_DE_USO } from '../../src/core/planos'
import { estadoDaContaRepo } from '../db/repositories/estadoDaConta'
import { usoCreditosRepo } from '../db/repositories/usoCreditos'
import { MENSAGEM_CHECKOUT_DESLIGADO } from '../lib/abertura'
import { asaasConfigurado } from '../lib/asaas'
import { authRequired } from '../lib/auth'
import { checkoutLigado } from '../lib/config'
import { abrirCompra, estornarNaoUsado, garantirMesada } from '../lib/creditosDeUso'
import { erroDeRota } from '../lib/erroDeRota'
import { flagLigada } from '../lib/flags'
import { ehAdultoDeclarado } from '../lib/idade'
import { log } from '../lib/logger'
import { responderErro } from '../lib/respostaDeErro'
import { parseOr400 } from '../validation'

export const creditosDeUsoRouter = Router({ caseSensitive: true })

const comprarSchema = z
  .object({
    sku: z.string().min(2).max(24),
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

creditosDeUsoRouter.get('/', async (req, res) => {
  try {
    if (await recusou(req, res)) return
    await garantirMesada(req.userId).catch(() => false)
    const [saldo, extrato, pagos, permissao] = await Promise.all([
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
      pacotes: PACOTES_DE_USO,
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
    const pacote = pacoteDeUso(dados.sku)
    if (!pacote) return responderErro(res, 400, 'pacote inexistente', 'pacote_inexistente')
    const r = await abrirCompra(req.userId, {
      pacote,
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
    res.json({ linkDePagamento: r.linkDePagamento, pedidoId: r.pedidoId })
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
      res.json({ creditos: r.creditos, valorCentavos: r.valorCentavos })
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
