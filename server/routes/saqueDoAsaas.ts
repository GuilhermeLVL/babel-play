/**
 * A VALIDAÇÃO DE SAQUE DO ASAAS: a rota que ele chama antes de soltar dinheiro da conta. Fica FORA do login (o Asaas não
 * tem JWT) e tem segredo PRÓPRIO, `ASAAS_SAQUE_TOKEN`: quem descobre o do webhook de cobrança não autoriza saque.
 *
 * FECHADA POR PADRÃO: sem o segredo (ou com ele curto, ou igual ao do outro webhook) responde 501 e não aprova nada. As
 * regras de quem passa moram em `server/lib/pedidosDeEstorno.ts`.
 */
import { timingSafeEqual } from 'node:crypto'

import { json, Router } from 'express'

import { asaasConfigurado } from '../lib/asaas'
import { authRequired } from '../lib/auth'
import { tokenDoSaque } from '../lib/config'
import { criarLimitadorDeFalhas } from '../lib/limitadorDeFalhas'
import { log } from '../lib/logger'
import { autorizarSaque } from '../lib/pedidosDeEstorno'
import { METRIC_RATELIMIT_AUTH } from '../lib/rateLimitStore'

function tokenConfere(recebido: string | undefined, esperado: string): boolean {
  if (!recebido) return false
  const a = Buffer.from(recebido)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}

export const saqueDoAsaasRouter = Router({ caseSensitive: true })

/* O mesmo balde das falhas de login e do webhook de cobrança: 30 tokens errados por 15 minutos, por IP. */
const limitadorDeTokenErrado = criarLimitadorDeFalhas({
  metric: METRIC_RATELIMIT_AUTH,
  janelaMs: 15 * 60_000,
  teto: 30,
  falhou: (_req, res) => res.statusCode === 401,
  code: 'muitas_falhas_de_autenticacao',
  mensagem: 'muitas tentativas de autenticação falharam; tente de novo mais tarde',
})
saqueDoAsaasRouter.use((req, res, next) => (authRequired() ? limitadorDeTokenErrado(req, res, next) : next()))
saqueDoAsaasRouter.use(json({ limit: '50kb' }))

saqueDoAsaasRouter.post('/', async (req, res) => {
  const segredo = tokenDoSaque()
  if (!segredo || !asaasConfigurado()) {
    res.status(501).json({ error: 'validação de saque não configurada' })
    return
  }
  if (!tokenConfere(req.header('asaas-access-token'), segredo)) {
    log('warn', { event: 'billing_saque_token_invalido', route: '/api/billing/saque/asaas' })
    res.status(401).json({ error: 'token inválido' })
    return
  }
  const decisao = await autorizarSaque(req.body)
  res
    .status(200)
    .json(
      decisao.aprovado === false
        ? { status: 'REFUSED', refuseReason: `não autorizado pelo Frasy: ${decisao.motivo}` }
        : { status: 'APPROVED' },
    )
})
