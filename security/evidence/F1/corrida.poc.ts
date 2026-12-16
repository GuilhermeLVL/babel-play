/**
 * CORRIDA / REPLAY na economia — concorrência REAL.
 *
 * PGlite é de um processo e uma conexão: serializa tudo, então não REPRODUZ a corrida. Para valer,
 * rode contra Postgres de verdade:
 *
 *   docker run -d --name frasy-f1-pg -e POSTGRES_PASSWORD=f1 -e POSTGRES_USER=f1 -e POSTGRES_DB=f1 \
 *     -p 55433:5432 postgres:17
 *   BANCO_DE_TESTE=postgres TESTE_POSTGRES_URL=postgres://f1:f1@localhost:55433/f1 \
 *     npx vitest run --config security/evidence/F1/vitest.poc.config.ts security/evidence/F1/corrida.poc.ts
 *
 * Dois invariantes, 50 requisições simultâneas cada:
 *   (A) OVERSPEND — saldo para UMA compra, 50 compras distintas do mesmo item: exatamente 1 cobra,
 *       o resto 402; o gasto total nunca passa do saldo.
 *   (B) REPLAY de recompensa — 50 créditos idênticos (mesmo creditoId): credita UMA vez só.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../../../tests/caracterizacao/_app'

const ehPostgres = process.env.BANCO_DE_TESTE === 'postgres'
const N = 50

async function ler(r: Response): Promise<{ status: number; corpo: any }> {
  const texto = await r.text()
  let corpo: any
  try {
    corpo = JSON.parse(texto)
  } catch {
    /* cru */
  }
  return { status: r.status, corpo }
}

describe(`corrida/replay na economia (banco=${ehPostgres ? 'postgres' : 'pglite — serializado, não reproduz corrida'})`, () => {
  let s: AppDeTeste

  beforeAll(async () => {
    s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
  }, 60_000)
  afterAll(async () => {
    await s?.encerrar()
  })

  it('(A) 50 gastos simultâneos com saldo para UM: cobra exatamente um, sem estourar o saldo', async () => {
    const t = await s.token('gastador')
    await s.get('/api/me', t)
    const { economiaRepo } = await s.load('../../server/db/repositories/economia')
    const { seedSpendsRepo } = await s.load('../../server/db/repositories/seedSpends')
    const { asUserId } = await s.load('../../server/lib/authContext')
    const U = asUserId('gastador')

    const PRECO = 1000 // loja:tema-papel (catalogoV2)
    // Fundo: exatamente o preço de UMA compra.
    await economiaRepo.creditar(U, { creditoId: 'fundo-teste', amount: PRECO, xp: 0, reason: 'teste:fundo' })

    const reqs = Array.from({ length: N }, (_, i) =>
      s.post('/api/metrics/seeds/gastar', { spendId: `corrida-${i}-aaaaaaaa`, amount: PRECO, reason: 'loja:tema-papel' }, t),
    )
    const res = await Promise.all(reqs)
    const corpos = await Promise.all(res.map(ler))
    const ok = corpos.filter((c) => c.status === 200 && c.corpo?.jaExistia === false).length
    const recusados = corpos.filter((c) => c.status === 402).length

    const totalGasto = await seedSpendsRepo.totalGasto(U)
    // INVARIANTE DURO: nunca se gastou mais do que o saldo.
    expect(totalGasto, 'OVERSPEND: gasto total passou do saldo').toBeLessThanOrEqual(PRECO)
    expect(ok, 'deveria cobrar exatamente UMA compra').toBe(1)
    expect(recusados, 'as outras 49 deveriam ser 402').toBe(N - 1)
  })

  it('(B) 50 créditos de recompensa idênticos (replay): credita UMA vez só', async () => {
    const t = await s.token('colhedor')
    await s.get('/api/me', t)
    // Fabrica uma rodada para habilitar maestria:memory:1 (mesmo vetor do SEC-F1-1).
    await s.post(
      '/api/exercises/rodada',
      {
        roundId: 'replay-1',
        exerciseKind: 'memory',
        origem: 'baralho',
        melhorSequencia: 20,
        itens: Array.from({ length: 20 }, (_, i) => ({ itemRef: `x-${i}`, correct: 1 })),
      },
      t,
    )
    const reqs = Array.from({ length: N }, () =>
      s.post('/api/metrics/seeds/creditar', { creditoId: 'maestria:memory:1' }, t),
    )
    const corpos = await Promise.all((await Promise.all(reqs)).map(ler))
    const concedidos = corpos.filter((c) => c.status === 200 && c.corpo?.jaExistia === false).length

    const { economiaRepo } = await s.load('../../server/db/repositories/economia')
    const { asUserId } = await s.load('../../server/lib/authContext')
    const jaCreditado = await economiaRepo.jaCreditado(asUserId('colhedor'), 'maestria:memory:1')
    expect(jaCreditado, 'o crédito deveria ter landado exatamente uma vez').toBe(true)
    expect(concedidos, 'DUPLA CONCESSÃO: mais de um request creditou a mesma recompensa').toBe(1)
  })
})
