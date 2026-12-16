/**
 * SEC-F1-1 — A economia confia na RODADA auto-reportada pelo cliente.
 *
 * `POST /api/exercises/rodada` grava o resultado que o cliente afirma: `correct` por item,
 * `melhorSequencia` (combo) e `exerciseKind` são todos do corpo. `addRodada` só valida que um
 * `cardId` pertence ao usuário (zera quando não) — mas a rodada NÃO precisa de cartão nenhum:
 * `itemRef` é string livre. A partir daí:
 *   - a maestria do jogo (`maestriaPorJogo`) soma pontos dessas linhas → `maestria:<jogo>:<n>`
 *     credita Seeds+XP por `POST /api/metrics/seeds/creditar`;
 *   - o baú de fim de rodada (`drop:<roundId>`) exige 2 estrelas, que saem do `correct` reportado.
 *
 * Este PoC prova que, SEM estudar nada e SEM cartões reais, uma conta:
 *   (A) sobe a maestria de um jogo ao nível 1 com UMA rodada fabricada (20 acertos = 40 pts ≥ 30) e
 *       COLHE as Seeds de `maestria:memory:1`;
 *   (B) abre um baú (item ou Seeds) de uma rodada fabricada de 3 estrelas.
 *
 * Rode:
 *   npx vitest run --config security/evidence/F1/vitest.poc.config.ts security/evidence/F1/SEC-F1-1/farm.poc.ts
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../../../../tests/caracterizacao/_app'

/** Lê status + corpo JSON de uma resposta UMA vez (o body só pode ser consumido uma vez). */
async function ler(r: Response): Promise<{ status: number; corpo: any; texto: string }> {
  const texto = await r.text()
  let corpo: any
  try {
    corpo = JSON.parse(texto)
  } catch {
    corpo = undefined
  }
  return { status: r.status, corpo, texto }
}

/** Uma rodada 100% vencedora, SEM cartões reais (só `itemRef` livre). */
function rodadaFabricada(roundId: string, jogo: string, nItens = 20) {
  return {
    roundId,
    exerciseKind: jogo,
    origem: 'baralho',
    score: 99_999,
    melhorSequencia: nItens,
    duracaoMs: 60_000,
    itens: Array.from({ length: nItens }, (_, i) => ({
      itemRef: `inventado-${i}`, // string livre; nenhum cartão existe
      correct: 1,
      attempts: 1,
      ms: 500,
      hinted: 0,
      kind: jogo,
    })),
  }
}

describe('SEC-F1-1 · economia confia na rodada auto-reportada', () => {
  let s: AppDeTeste
  let t: string

  beforeAll(async () => {
    s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
    t = await s.token('trapaceiro')
    await s.get('/api/me', t) // provisiona a conta
  }, 60_000)

  afterAll(async () => {
    await s?.encerrar()
  })

  it('(A) uma rodada fabricada sobe a maestria e COLHE as Seeds, sem estudar nem ter cartões', async () => {
    // 1. Fabrica UMA rodada vencedora de "memory" (20 acertos → 40 pts de maestria ≥ 30 do nível 1).
    const r = await ler(await s.post('/api/exercises/rodada', rodadaFabricada('farm-maestria-1', 'memory'), t))
    expect(r.status, r.texto).toBe(200)
    expect(r.corpo.gravados).toBe(20)
    expect(r.corpo.jaExistia).toBe(false)

    // 2. O servidor agora ATESTA maestria nível >= 1 em "memory" — derivada da rodada fabricada.
    const m = await ler(await s.get('/api/metrics/maestria', t))
    const memory = (m.corpo.jogos as Array<{ jogo: string; pontos: number; nivel: number }>).find(
      (j) => j.jogo === 'memory',
    )
    expect(memory, 'memory deveria aparecer na maestria').toBeDefined()
    expect(memory!.pontos).toBeGreaterThanOrEqual(30)
    expect(memory!.nivel).toBeGreaterThanOrEqual(1)

    // 3. COLHE as Seeds do crédito de maestria: 1ª vez credita (jaExistia:false), 2ª é idempotente.
    const c1 = await ler(await s.post('/api/metrics/seeds/creditar', { creditoId: 'maestria:memory:1' }, t))
    expect(c1.status, c1.texto).toBe(200)
    expect(c1.corpo.jaExistia, 'o crédito de maestria NÃO foi concedido — refuta o achado').toBe(false)

    const c2 = await ler(await s.post('/api/metrics/seeds/creditar', { creditoId: 'maestria:memory:1' }, t))
    expect(c2.corpo.jaExistia, 'o reenvio deveria ser idempotente').toBe(true)

    // 4. O ganho apareceu no perfil (Seeds/XP > 0 sem ter jogado de verdade).
    const perfil = await ler(await s.get('/api/metrics/profile', t))
    const numeros = Object.values(perfil.corpo as Record<string, unknown>).filter(
      (v): v is number => typeof v === 'number',
    )
    expect(Math.max(0, ...numeros), 'o perfil deveria refletir Seeds/XP ganhos').toBeGreaterThan(0)
  })

  it('(B) uma rodada fabricada de 3 estrelas abre um bau, sem estudo real', async () => {
    const roundId = 'farm-bau-1'
    const r = await ler(await s.post('/api/exercises/rodada', rodadaFabricada(roundId, 'blitz'), t))
    expect(r.status, r.texto).toBe(200)

    const d = await ler(await s.post('/api/metrics/seeds/creditar', { creditoId: `drop:${roundId}` }, t))
    expect(d.status, d.texto).toBe(200)
    const bau = d.corpo as { item: string | null; repetido?: boolean; seeds: number; semBau?: string }
    // Abriu um baú de verdade: ou veio uma peça (item), ou Seeds de repetido — NUNCA 'rodada_sem_bau'.
    expect(bau.semBau, `baú recusado: ${d.texto}`).toBeUndefined()
    const ganhou = (typeof bau.item === 'string' && bau.item.length > 0) || bau.seeds > 0
    expect(ganhou, 'a rodada fabricada deveria render baú (item ou Seeds)').toBe(true)
  })
})
