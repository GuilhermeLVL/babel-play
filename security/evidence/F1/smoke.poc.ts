/** Smoke: o harness sobe, emite token e provisiona conta. Prova que a base dos PoCs funciona. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../../../tests/caracterizacao/_app'

describe('smoke F1', () => {
  let s: AppDeTeste
  beforeAll(async () => {
    s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
  }, 60_000)
  afterAll(async () => {
    await s?.encerrar()
  })

  it('me responde para um token valido', async () => {
    const t = await s.token('fulano')
    const r = await s.get('/api/me', t)
    expect(r.status).toBe(200)
  })
})
