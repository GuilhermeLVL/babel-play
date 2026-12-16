/**
 * SEC-F4-1 — a CAIXA do caminho pula os limitadores montados num prefixo específico.
 *
 * `app.set('case sensitive routing', true)` vale para o router do APP (os `app.use('/api/me/exportar', …)`),
 * mas cada `Router()` de `server/routes/*` nasce com o padrão do Express (`caseSensitive: false`). Então
 * `/api/me/EXPORTAR` NÃO casa a montagem do limitador (`/api/me/exportar`) e CASA a rota `/exportar` do
 * `meRouter`. Mesmo desenho em `/api/images/SEARCH`, `/api/anki/IMPORTS/:id/notas` e `/api/anki/DECKS/:id/remapear`.
 *
 * Rodar: npx vitest run --config security/evidence/F4/vitest.f4.config.ts security/evidence/F4/SEC-F4-1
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

describe('SEC-F4-1 — variação de caixa no caminho', () => {
  it('GET /api/me/exportar: 5/h no balde; /api/me/EXPORTAR continua exportando depois do 429', async () => {
    const token = await s.token('f4-exporta')
    const minusc = await rajada(s, 7, 'GET', '/api/me/exportar', { token })
    const maiusc = await rajada(s, 30, 'GET', '/api/me/EXPORTAR', { token })
    registrar('exportar minúsculo', minusc)
    registrar('exportar MAIÚSCULO (depois do 429)', maiusc)
    expect(minusc.primeiro429, 'o balde de exportação existe').toBe(6)
    expect(maiusc.porStatus[200], 'a variante em maiúsculas exporta a conta inteira sem balde').toBe(30)
  })

  it('GET /api/images/search: 60/min no balde; /api/images/SEARCH segue respondendo', async () => {
    await noComecoDeUmMinuto()
    const token = await s.token('f4-imagens')
    const minusc = await rajada(s, 62, 'GET', '/api/images/search?q=', { token })
    const maiusc = await rajada(s, 100, 'GET', '/api/images/SEARCH?q=', { token })
    registrar('busca de imagem minúsculo', minusc)
    registrar('busca de imagem MAIÚSCULO (depois do 429)', maiusc)
    expect(minusc.primeiro429).toBeGreaterThan(0)
    expect(maiusc.porStatus[429] ?? 0, 'nenhum 429 na variante').toBe(0)
    expect(maiusc.porStatus[200]).toBe(100)
  })

  it('POST /api/anki/imports/:id/notas: 200/min; /api/anki/IMPORTS/:id/notas não tem limitador NENHUM', async () => {
    await noComecoDeUmMinuto(50_000)
    const token = await s.token('f4-lote-anki')
    /* Corpo inválido de propósito (400 do zod): o PoC mede o limitador, que roda antes do handler,
       sem gravar nota nenhuma. */
    const corpo = { notas: [] }
    const minusc = await rajada(s, 205, 'POST', '/api/anki/imports/qualquer/notas', { token, body: corpo })
    const maiusc = await rajada(s, 400, 'POST', '/api/anki/IMPORTS/qualquer/notas', { token, body: corpo })
    registrar('lote anki minúsculo', minusc)
    registrar('lote anki MAIÚSCULO (depois do 429)', maiusc)
    expect(minusc.primeiro429, 'o balde do lote existe').toBe(201)
    expect(maiusc.porStatus[429] ?? 0, 'nem o lote nem o writeLimiter contam a variante').toBe(0)
    expect(maiusc.porStatus[400]).toBe(400)
  })

  it('POST /api/anki/decks/:id/remapear: 10/min; /api/anki/DECKS/:id/remapear cai só no writeLimiter (120/min)', async () => {
    await noComecoDeUmMinuto()
    const token = await s.token('f4-remapear')
    const minusc = await rajada(s, 12, 'POST', '/api/anki/decks/inexistente/remapear', { token, body: {} })
    const maiusc = await rajada(s, 60, 'POST', '/api/anki/DECKS/inexistente/remapear', { token, body: {} })
    registrar('remapear minúsculo', minusc)
    registrar('remapear MAIÚSCULO (depois do 429)', maiusc)
    expect(minusc.primeiro429).toBe(11)
    expect(maiusc.porStatus[429] ?? 0).toBe(0)
  })
})
