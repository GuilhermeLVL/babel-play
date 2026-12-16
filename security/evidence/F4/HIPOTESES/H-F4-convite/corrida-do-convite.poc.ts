/**
 * H-F4-convite — corrida no teto de convites do responsável (`server/routes/me.ts:186`).
 *
 * A rota CONTA os convites das últimas 24 h (`convitesDesde`) e só DEPOIS insere o novo (`convidar`), sem
 * transação nem trava. Pedidos simultâneos leem a mesma contagem e passam todos. Cada convite aceito dispara
 * um e-mail para um endereço digitado pela conta. Aqui o enviador é o de LOG (sem `RESEND_API_KEY`): nada sai
 * da máquina; um 201 é um envio que, em produção, iria pelo Resend.
 *
 * HIPÓTESE (não reproduzida com PGlite). Rodar: security/evidence/F4/rodar.sh HIPOTESES/H-F4-convite
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, registrar, subirApp } from '../../_comum'

let s: AppDeTeste

beforeAll(async () => {
  delete process.env.RESEND_API_KEY
  s = await subirApp({ modo: 'publico' })
}, 60_000)

afterAll(async () => {
  await s.encerrar()
})

async function tokenDeMenor(sub: string): Promise<string> {
  const { idadesRepo } = await s.load('../../server/db/repositories/idades')
  const { asUserId } = await s.load('../../server/lib/authContext')
  const ano = new Date().getUTCFullYear() - 13
  await idadesRepo.declarar(asUserId(sub), `${ano}-01-01`)
  return s.token(sub)
}

describe('H-F4-convite — convites simultâneos (corrida no teto de 5 por dia)', () => {
  it('em série: o 6º é 429 (controle)', async () => {
    const token = await tokenDeMenor('f4-convite-serie')
    const st: number[] = []
    for (let i = 0; i < 7; i++) {
      const r = await s.chamar('POST', '/api/me/responsavel/convite', { token, body: { email: `resp${i}@example.test` } })
      await r.arrayBuffer()
      st.push(r.status)
    }
    registrar('convites em série', st)
    expect(st.filter((x) => x === 201).length).toBe(5)
    expect(st[5]).toBe(429)
  })

  it('30 em paralelo: conta quantos são aceitos', async () => {
    const token = await tokenDeMenor('f4-convite-paralelo')
    const rs = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        s.chamar('POST', '/api/me/responsavel/convite', { token, body: { email: `alvo${i}@example.test` } }),
      ),
    )
    const st = rs.map((r) => r.status)
    await Promise.all(rs.map((r) => r.arrayBuffer()))
    const aceitos = st.filter((x) => x === 201).length
    registrar('convites em paralelo', { aceitos, porStatus: st.reduce<Record<number, number>>((a, x) => ((a[x] = (a[x] ?? 0) + 1), a), {}) })
    /* NÃO REPRODUZIDO no PGlite (uma conexão, consultas em série): fica HIPÓTESE para Postgres real. */
    expect(aceitos).toBeGreaterThanOrEqual(1)
  })
})
