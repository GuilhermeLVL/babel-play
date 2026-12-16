/**
 * SEC-F4-3 — 429 sem `Retry-After`.
 *
 * - `POST /api/ai/feedback` (`server/ai/feedback.ts:46`): `standardHeaders: false` e `legacyHeaders: false`, então o
 *   express-rate-limit não põe `Retry-After` nem `RateLimit-*`.
 * - `POST /api/rank/:jogo` (`server/routes/rank.ts:86`): o 429 da trava de um envio por minuto sai sem cabeçalho.
 * Controle: o `writeLimiter` (via `/api/me/exportar`, em SEC-F4-1) traz `Retry-After`.
 *
 * Rodar: npx vitest run --config security/evidence/F4/vitest.f4.config.ts security/evidence/F4/SEC-F4-3
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, noComecoDeUmMinuto, rajada, registrar, subirApp } from '../_comum'

let s: AppDeTeste
let trustAnterior: string | undefined

beforeAll(async () => {
  trustAnterior = process.env.TRUST_PROXY
  process.env.TRUST_PROXY = '1'
  s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
}, 60_000)

afterAll(async () => {
  await s.encerrar()
  if (trustAnterior === undefined) delete process.env.TRUST_PROXY
  else process.env.TRUST_PROXY = trustAnterior
})

describe('SEC-F4-3 — 429 sem Retry-After', () => {
  it('feedback de IA: 31º pedido é 429 sem Retry-After', async () => {
    await noComecoDeUmMinuto()
    const token = await s.token('f4-feedback')
    const r = await rajada(s, 32, 'POST', '/api/ai/feedback', { token, body: {} })
    registrar('feedback', r)
    expect(r.primeiro429).toBe(31)
    expect(r.retryAfter).toBeNull()
  })

  it('placar: 2º envio é 429 sem Retry-After', async () => {
    const token = await s.token('f4-placar-ra')
    const { MINIGAME_IDS } = await s.load('../../src/core/minigames/revelavel')
    const headers = { 'x-forwarded-for': '198.51.100.50' }
    const r = await rajada(s, 2, 'POST', `/api/rank/${MINIGAME_IDS[0]}`, {
      token,
      headers,
      body: { apelido: 'semretry', pontos: 10, combo: 1 },
    })
    registrar('placar', r)
    expect(r.primeiro429).toBe(2)
    expect(r.retryAfter).toBeNull()
  })

  it('controle: o limitador de exportação manda Retry-After', async () => {
    const token = await s.token('f4-controle-ra')
    const r = await rajada(s, 6, 'GET', '/api/me/exportar', { token })
    registrar('controle exportar', r)
    expect(r.retryAfter).not.toBeNull()
  })
})
