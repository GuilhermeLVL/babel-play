/**
 * A FATIA 0 DA ECONOMIA DE USO EM `planos.ts` (openspec `economia-de-uso`, tarefa 0.1): as constantes novas entram sem mudar
 * nada do que existe. Com as sete flags desligadas (ou ligadas: nenhum plano de hoje as lê), `planosAVenda` e `PLAN_MATRIX`
 * respondem como antes. A matriz de antes está congelada em `tests/fixtures/economia/planos-antes-da-economia.json`, gerada da
 * `main` em 28/11/2026, antes desta change.
 */
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import {
  CREDITOS_DE_USO,
  FLAGS_DA_ECONOMIA_DE_USO,
  LEGENDAS_PRONTAS,
  MINUTOS_AO_VIVO,
  NUVEM_DO_APARELHO_FRACO,
  nuvemPorNivelConfere,
  PLAN_MATRIX,
  PLANO_CONVIDADO,
  PLANOS_DE_ASSINATURA,
  planosAVenda,
  type QuotasDoPlano,
} from '../src/core/planos'

const ANTES = JSON.parse(readFileSync('tests/fixtures/economia/planos-antes-da-economia.json', 'utf8')) as {
  PLAN_MATRIX: Record<string, unknown>
  PLANO_CONVIDADO: unknown
}

/** A definição sem o campo novo: o que existia antes da change. */
function semCampoNovo<T extends { quotas: QuotasDoPlano }>(d: T): unknown {
  const { nuvemPorNivelSegundosMes: _novo, ...quotas } = d.quotas
  return JSON.parse(JSON.stringify({ ...d, quotas }))
}

/** Todas as chaves de venda que algum plano lê hoje (abrir ou encerrar a venda). */
const CHAVES_DE_VENDA = [
  ...new Set(
    PLANOS_DE_ASSINATURA.flatMap((p) => [...PLAN_MATRIX[p].flagsDeVenda, ...(PLAN_MATRIX[p].encerradoPor ?? [])]),
  ),
]

describe('nuvemPorNivelSegundosMes', () => {
  it('é null em todos os planos atuais e no convidado', () => {
    for (const p of PLANOS_DE_ASSINATURA) expect(PLAN_MATRIX[p].quotas.nuvemPorNivelSegundosMes, p).toBeNull()
    expect(PLANO_CONVIDADO.quotas.nuvemPorNivelSegundosMes).toBeNull()
  })

  it('quando definida, a soma por nível é o sttSegundosMes', () => {
    for (const p of PLANOS_DE_ASSINATURA) expect(nuvemPorNivelConfere(PLAN_MATRIX[p].quotas), p).toBe(true)
    // O Plus v5 da tabela D8: 54.000 + 18.000 + 3.600 = 75.600.
    const plusV5 = {
      sttSegundosMes: 75_600,
      nuvemPorNivelSegundosMes: { rapida: 54_000, nuance: 18_000, polimento: 3_600 },
    }
    expect(nuvemPorNivelConfere(plusV5)).toBe(true)
    expect(nuvemPorNivelConfere({ ...plusV5, sttSegundosMes: 72_000 })).toBe(false)
    expect(nuvemPorNivelConfere({ ...plusV5, sttSegundosMes: null })).toBe(false)
  })
})

describe('com as flags novas, nada muda', () => {
  it('PLAN_MATRIX e PLANO_CONVIDADO são os de antes da change, campo a campo', () => {
    expect(Object.keys(PLAN_MATRIX).sort()).toEqual(Object.keys(ANTES.PLAN_MATRIX).sort())
    for (const p of PLANOS_DE_ASSINATURA) expect(semCampoNovo(PLAN_MATRIX[p]), p).toEqual(ANTES.PLAN_MATRIX[p])
    expect(semCampoNovo(PLANO_CONVIDADO)).toEqual(ANTES.PLANO_CONVIDADO)
  })

  /* `venda_planos_v5` é a ÚNICA flag da economia de uso que mexe em plano (a v5 substitui os de hoje; tests/planos-v5-matriz.test.ts). */
  it('nenhum plano de hoje lê uma flag da economia de uso além da venda_planos_v5', () => {
    for (const chave of FLAGS_DA_ECONOMIA_DE_USO.filter((c) => c !== 'venda_planos_v5'))
      expect(CHAVES_DE_VENDA, chave).not.toContain(chave)
  })

  it('planosAVenda responde igual com as seis flags sem plano desligadas ou ligadas, em toda combinação das chaves de venda de hoje', () => {
    expect(planosAVenda(() => false)).toEqual(['premium'])
    for (let mascara = 0; mascara < 1 << CHAVES_DE_VENDA.length; mascara++) {
      const ligadas = new Set(CHAVES_DE_VENDA.filter((_, i) => mascara & (1 << i)))
      const hoje = planosAVenda((c) => ligadas.has(c))
      const comAsNovas = planosAVenda(
        (c) =>
          ligadas.has(c) || ((FLAGS_DA_ECONOMIA_DE_USO as readonly string[]).includes(c) && c !== 'venda_planos_v5'),
      )
      expect(comAsNovas, [...ligadas].join(',')).toEqual(hoje)
    }
  })
})

describe('as constantes da Fatia 0 (design.md)', () => {
  it('Ao vivo no aparelho e ganhos por resultado', () => {
    expect(MINUTOS_AO_VIVO.tetoDiaGratisMin).toBe(180)
    expect(MINUTOS_AO_VIVO.ganhoTetoDiaMin).toBe(60)
    expect(MINUTOS_AO_VIVO.ganhos).toEqual({
      metaDoDia: { min: 30, vezesDia: 1 },
      rodada80: { min: 10, vezesDia: 4 },
      revisoes20: { min: 5, vezesDia: 4 },
    })
    expect(MINUTOS_AO_VIVO.premiado).toEqual({ min: 20, vezesDia: 3 })
  })

  it('aparelho fraco, legendas prontas e créditos de uso', () => {
    expect(NUVEM_DO_APARELHO_FRACO).toEqual({ ganhoPorMetaMin: 2, ganhoTetoMesMin: 20, saldoGanhoMaxMin: 60 })
    expect(LEGENDAS_PRONTAS).toEqual({ tokensMesPorConta: 60_000, tetoUsdMesPorConta: 0.01 })
    expect(CREDITOS_DE_USO.valorLivre).toEqual({
      sku: 'livre-10',
      minReais: 10,
      maxReais: 200,
      creditosPorReal: 10,
      faixas: [
        { deReais: 25, bonusPct: 10 },
        { deReais: 50, bonusPct: 20 },
        { deReais: 100, bonusPct: 30 },
      ],
    })
    expect(CREDITOS_DE_USO.creditosPorMinuto).toEqual({ rapida: 1, nuance: 2, polimento: 4 })
    expect(CREDITOS_DE_USO.minutosNoAparelhoPorCredito).toBe(10)
  })
})
