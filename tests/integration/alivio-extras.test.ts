/**
 * OS EXTRAS DO ALÍVIO DO APARELHO FRACO (openspec `economia-de-uso`, D4; tarefas 3.4 e 3.5), no servidor de verdade.
 *
 *  - A franquia do aparelho fraco é de 45 min por mês (2.700 s, 135.000 tokens, 1.050 chamadas, US$ 0,045; era 1 h até 29/11/2026).
 *  - O ganho por meta: 2 min, UMA meta por dia (reenvio não credita), até 20 min por mês, saldo de no máximo 60 min; o consumo
 *    é uma reserva atômica contra o creditado.
 *  - As legendas prontas: só texto (nenhum áudio, nenhum contador da franquia muda), teto de 60 mil tokens e US$ 0,01 por conta
 *    por mês, e o pool diário do alívio vale para elas.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type * as AlivioExtras from '../../server/lib/alivioExtras'
import { segundosDeGanhoPorMeta } from '../../src/core/economia/ganhoDoAparelhoFraco'
import { FRANQUIA_DE_ALIVIO, LEGENDAS_PRONTAS, NUVEM_DO_APARELHO_FRACO } from '../../src/core/planos'
import { type AppDeTeste, subirApp } from '../caracterizacao/_app'

let s: AppDeTeste
/* Tipado como `any` por causa do `UserId` de marca; o import de tipo acima só garante que o módulo é alcançável (knip). */
let extras: any
export type { AlivioExtras }
let repo: any
let alivio: any

const hojeUtc = () => new Date().toISOString().slice(0, 10)
const mesUtc = () => new Date().toISOString().slice(0, 7)

beforeAll(async () => {
  s = await subirApp({ modo: 'publico' })
  extras = await s.load('../../server/lib/alivioExtras')
  alivio = await s.load('../../server/lib/nuvemDeAlivio')
  repo = (await s.load('../../server/db/repositories/usageCounters')).usageCountersRepo
})
afterAll(async () => {
  await s.encerrar()
})

describe('a franquia do aparelho fraco é de 45 min', () => {
  it('os números da decisão de 28/11 (D4), reduzidos a 45/60 em 29/11 (sem Família)', () => {
    expect(FRANQUIA_DE_ALIVIO).toEqual({
      sttSegundosMes: 2_700,
      tokensMes: 135_000,
      chamadasMes: 1_050,
      tetoUsdMes: 0.045,
    })
    expect(NUVEM_DO_APARELHO_FRACO).toEqual({ ganhoPorMetaMin: 2, ganhoTetoMesMin: 20, saldoGanhoMaxMin: 60 })
  })
})

describe('o ganho por meta (regra pura)', () => {
  it('2 min por meta, limitado pelo mês (20 min) e pelo saldo (60 min)', () => {
    expect(segundosDeGanhoPorMeta({ ganhoDoMesSeg: 0, saldoSeg: 0 })).toBe(120)
    expect(segundosDeGanhoPorMeta({ ganhoDoMesSeg: 1140, saldoSeg: 0 })).toBe(60) // só cabem 60 s no mês
    expect(segundosDeGanhoPorMeta({ ganhoDoMesSeg: 1200, saldoSeg: 0 })).toBe(0)
    expect(segundosDeGanhoPorMeta({ ganhoDoMesSeg: 0, saldoSeg: 3540 })).toBe(60) // só cabem 60 s no saldo
    expect(segundosDeGanhoPorMeta({ ganhoDoMesSeg: 0, saldoSeg: 3600 })).toBe(0)
  })
})

describe('o saldo de ganhos', () => {
  it('a meta do dia credita 2 min uma vez só: reenviar a mesma meta não credita de novo', async () => {
    expect(await extras.creditarGanhoDeMeta('g-1', '2026-11-30')).toBe(120)
    expect(await extras.creditarGanhoDeMeta('g-1', '2026-11-30')).toBe(0)
    expect(await extras.saldoDeGanhos('g-1')).toBe(120)
    expect(await extras.creditarGanhoDeMeta('g-1', '2026-12-01')).toBe(120)
    expect(await extras.saldoDeGanhos('g-1')).toBe(240)
  })

  it('metas simultâneas do mesmo dia creditam uma vez', async () => {
    const r = await Promise.all([1, 2, 3, 4].map(() => extras.creditarGanhoDeMeta('g-corrida', '2026-11-30')))
    expect(r.filter((x: number) => x > 0)).toEqual([120])
    expect(await extras.saldoDeGanhos('g-corrida')).toBe(120)
  })

  it('o mês fecha em 20 min (10 metas); a 11ª meta não credita', async () => {
    let total = 0
    for (let d = 1; d <= 11; d++)
      total += await extras.creditarGanhoDeMeta('g-mes', `2026-11-${String(d).padStart(2, '0')}`)
    expect(total).toBe(1200)
    expect(await extras.saldoDeGanhos('g-mes')).toBe(1200)
  })

  it('metas de DIAS DIFERENTES ao mesmo tempo não passam do teto do mês (revisão de segurança da onda A)', async () => {
    const dias = Array.from({ length: 20 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`)
    const r = await Promise.all(dias.map((d) => extras.creditarGanhoDeMeta('g-mes-corrida', d)))
    const total = r.reduce((a: number, b: number) => a + b, 0)
    expect(total).toBeLessThanOrEqual(NUVEM_DO_APARELHO_FRACO.ganhoTetoMesMin * 60)
    expect(await repo.get('g-mes-corrida', extras.METRIC_GANHO_DO_MES_SEG, mesUtc())).toBe(total)
  })

  it('o saldo não passa de 60 min: acima disso não acumula', async () => {
    // Três meses cheios de 20 min enchem os 60 min; o quarto não credita nada.
    const antes = repo
    expect(antes).toBeTruthy()
    for (const mes of ['2026-01', '2026-02', '2026-03', '2026-04']) {
      for (let d = 1; d <= 10; d++) {
        await extras.creditarGanhoDeMeta(
          'g-teto',
          `${mes}-${String(d).padStart(2, '0')}`,
          Date.parse(`${mes}-15T12:00:00Z`),
        )
      }
    }
    expect(await extras.saldoDeGanhos('g-teto')).toBe(3600)
  })

  it('o consumo é atômico contra o creditado: não gasta o que não tem', async () => {
    await extras.creditarGanhoDeMeta('g-gasta', '2026-11-30')
    expect(await extras.consumirGanho('g-gasta', 100)).toBe(true)
    expect(await extras.saldoDeGanhos('g-gasta')).toBe(20)
    expect(await extras.consumirGanho('g-gasta', 21)).toBe(false)
    expect(await extras.saldoDeGanhos('g-gasta')).toBe(20)
    expect(await extras.consumirGanho('g-gasta', 20)).toBe(true)
    expect(await extras.saldoDeGanhos('g-gasta')).toBe(0)
    expect(await extras.consumirGanho('g-sem-nada', 1)).toBe(false)
  })

  it('o saldo é de cada conta', async () => {
    await extras.creditarGanhoDeMeta('g-a', '2026-11-30')
    expect(await extras.saldoDeGanhos('g-b')).toBe(0)
  })
})

describe('legendas prontas na nuvem: só texto, fora da franquia, com teto por conta', () => {
  it('reserva tokens sem tocar nenhum contador da franquia do alívio', async () => {
    const r = await extras.reservarLegendaPronta('lp-1', 1000)
    expect(r).toEqual({ cabe: true, mes: mesUtc() })
    expect(await repo.get('lp-1', extras.METRIC_LEGENDA_PRONTA_TOKENS, mesUtc())).toBe(1000)
    // A franquia (segundos, tokens, chamadas, dólar) e os contadores de plano ficam como estavam: zero.
    for (const metrica of [
      'alivio_stt_seconds',
      'alivio_llm_tokens',
      'alivio_calls',
      alivio.METRIC_ALIVIO_GASTO_MICRO_USD,
      'managed_calls',
      'llm_tokens',
    ]) {
      expect(await repo.get('lp-1', metrica, mesUtc()), metrica).toBe(0)
    }
  })

  it('o teto de 60 mil tokens por mês: o que passa é recusado; estornar devolve', async () => {
    expect(LEGENDAS_PRONTAS.tokensMesPorConta).toBe(60_000)
    const r = await extras.reservarLegendaPronta('lp-tok', 59_000)
    expect(r.cabe).toBe(true)
    expect(await extras.reservarLegendaPronta('lp-tok', 1_001)).toEqual({ cabe: false, recusa: 'tokens' })
    await extras.estornarLegendaPronta('lp-tok', 59_000, r.mes)
    expect((await extras.reservarLegendaPronta('lp-tok', 60_000)).cabe).toBe(true)
  })

  it('o teto de US$ 0,01 por mês: gasto registrado fecha a conta, e soma no pool do dia do alívio', async () => {
    await extras.registrarCustoDaLegendaPronta('lp-usd', 0.004)
    expect((await extras.reservarLegendaPronta('lp-usd', 10)).cabe).toBe(true)
    await extras.registrarCustoDaLegendaPronta('lp-usd', 0.006)
    expect(await extras.reservarLegendaPronta('lp-usd', 10)).toEqual({ cabe: false, recusa: 'usd' })
    const pool = await repo.get(alivio.CHAVE_POOL_DO_ALIVIO, alivio.METRIC_GASTO_DO_POOL, hojeUtc())
    expect(pool).toBeGreaterThanOrEqual(10_000)
    // Nada do custo entrou no dólar da franquia da conta.
    expect(await repo.get('lp-usd', alivio.METRIC_ALIVIO_GASTO_MICRO_USD, mesUtc())).toBe(0)
  })

  it('a devolução volta para o MÊS DA RESERVA, mesmo depois da virada (revisão de segurança da onda A)', async () => {
    const outubro = Date.UTC(2026, 9, 31, 23, 59)
    const r = await extras.reservarLegendaPronta('lp-virada', 1000, outubro)
    expect(r).toEqual({ cabe: true, mes: '2026-10' })
    // A tradução falhou já em novembro: devolve para outubro, não para um mês em que nada foi reservado.
    await extras.estornarLegendaPronta('lp-virada', 1000, r.mes)
    expect(await repo.get('lp-virada', extras.METRIC_LEGENDA_PRONTA_TOKENS, '2026-10')).toBe(0)
    const r2 = await extras.reservarLegendaPronta('lp-virada', 1000, outubro)
    await extras.acertarLegendaPronta('lp-virada', 1000, 400, r2.mes)
    expect(await repo.get('lp-virada', extras.METRIC_LEGENDA_PRONTA_TOKENS, '2026-10')).toBe(400)
  })

  it('pool do dia cheio: nenhuma legenda pronta sai, mesmo com a conta no zero', async () => {
    process.env.ALIVIO_POOL_USD_DIA = '0.5'
    try {
      const teto = Math.round(alivio.poolDoAlivioDoDiaUsd() * 1_000_000)
      expect(teto).toBeGreaterThan(0)
      const ja = await repo.get(alivio.CHAVE_POOL_DO_ALIVIO, alivio.METRIC_GASTO_DO_POOL, hojeUtc())
      expect(await extras.poolDoAlivioEsgotado()).toBe(ja >= teto)
      await repo.increment(alivio.CHAVE_POOL_DO_ALIVIO, alivio.METRIC_GASTO_DO_POOL, hojeUtc(), Math.max(0, teto - ja))
      expect(await extras.poolDoAlivioEsgotado()).toBe(true)
      expect(await extras.reservarLegendaPronta('lp-pool', 10)).toEqual({ cabe: false, recusa: 'pool' })
    } finally {
      delete process.env.ALIVIO_POOL_USD_DIA
    }
  })
})
