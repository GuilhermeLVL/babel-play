/**
 * H-F4-placar — corrida na trava "um envio por minuto por origem" do placar (`server/routes/rank.ts:85`).
 *
 * `enviouRecentemente(ipHash)` e depois `registrar(...)`, sem transação: envios simultâneos do mesmo IP passam
 * todos pela checagem. Controle em série: o 2º envio é 429 (e sem `Retry-After`, ver SEC-F4-5).
 *
 * HIPÓTESE (não reproduzida com PGlite). Rodar: security/evidence/F4/rodar.sh HIPOTESES/H-F4-placar
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, registrar, subirApp } from '../../_comum'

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

async function jogo(): Promise<string> {
  const { MINIGAME_IDS } = await s.load('../../src/core/minigames/revelavel')
  return MINIGAME_IDS[0]
}

describe('H-F4-placar — envios simultâneos ao placar (corrida na trava por IP)', () => {
  it('em série: o 2º é 429 (controle)', async () => {
    const token = await s.token('f4-placar-serie')
    const j = await jogo()
    const headers = { 'x-forwarded-for': '198.51.100.40' }
    const a = await s.chamar('POST', `/api/rank/${j}`, { token, headers, body: { apelido: 'serie', pontos: 10, combo: 1 } })
    const b = await s.chamar('POST', `/api/rank/${j}`, { token, headers, body: { apelido: 'serie', pontos: 11, combo: 1 } })
    registrar('placar em série', [a.status, b.status])
    expect([a.status, b.status]).toEqual([200, 429])
  })

  it('20 em paralelo do mesmo IP: conta quantos são gravados', async () => {
    const token = await s.token('f4-placar-paralelo')
    const j = await jogo()
    const headers = { 'x-forwarded-for': '198.51.100.41' }
    const rs = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        s.chamar('POST', `/api/rank/${j}`, { token, headers, body: { apelido: `corrida${i}`, pontos: 4000 + i, combo: 1 } }),
      ),
    )
    const st = rs.map((r) => r.status)
    await Promise.all(rs.map((r) => r.arrayBuffer()))
    const gravados = st.filter((x) => x === 200).length
    registrar('placar em paralelo', { gravados, st })
    /* NÃO REPRODUZIDO no PGlite (uma conexão, consultas em série): fica HIPÓTESE para Postgres real. */
    expect(gravados).toBeGreaterThanOrEqual(1)
  })
})
