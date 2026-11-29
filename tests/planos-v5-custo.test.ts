/**
 * A CONTA DE CUSTO DA v5 (skill `custo-de-ia`; openspec `economia-de-uso`, "Conta de custo fecha"): com a matriz v5 ligada, nenhum
 * plano (mensal ou anual) tem custo variável com a cota cheia, no pior caso, acima da receita líquida. O custo da nuvem é POR
 * NÍVEL (rápida, nuance, polimento), não a hora única de antes.
 */
import { afterEach, describe, expect, it } from 'vitest'

import {
  custoDoPlanoNoPiorCaso,
  margemDoAnual,
  PIOR_CUSTO_BRL_POR_MINUTO_POR_NIVEL,
  TAXA_DO_ANUAL,
} from '../scripts/ia/modeloDeCusto'
import { definirMatrizDaVitrine, PLAN_MATRIX } from '../src/core/planos'

afterEach(() => definirMatrizDaVitrine('atual'))

const PLANOS_V5 = ['essencial', 'plus', 'familia'] as const

describe('v5: a margem no pior caso', () => {
  it('a mensalidade e o anual de cada plano deixam margem ≥ 0 com a cota cheia', () => {
    definirMatrizDaVitrine('v5')
    for (const plano of PLANOS_V5) {
      const custo = custoDoPlanoNoPiorCaso(plano).totalMensalBrl
      const mensal = (PLAN_MATRIX[plano].precoMensalBrl as number) * (1 - TAXA_DO_ANUAL)
      expect(mensal - custo, `${plano} mensal`).toBeGreaterThanOrEqual(0)
      expect(margemDoAnual(plano).margemMensalBrl, `${plano} anual`).toBeGreaterThanOrEqual(0)
    }
  })

  it('a nuvem é cobrada por nível: o minuto de polimento custa mais que o de rápida', () => {
    definirMatrizDaVitrine('v5')
    const q = PLAN_MATRIX.plus.quotas.nuvemPorNivelSegundosMes
    expect(q).not.toBeNull()
    const esperado =
      (q!.rapida * PIOR_CUSTO_BRL_POR_MINUTO_POR_NIVEL.rapida +
        q!.nuance * PIOR_CUSTO_BRL_POR_MINUTO_POR_NIVEL.nuance +
        q!.polimento * PIOR_CUSTO_BRL_POR_MINUTO_POR_NIVEL.polimento) /
      60
    expect(custoDoPlanoNoPiorCaso('plus').nuvemBrl).toBeCloseTo(esperado, 6)
    expect(PIOR_CUSTO_BRL_POR_MINUTO_POR_NIVEL.polimento).toBeGreaterThan(PIOR_CUSTO_BRL_POR_MINUTO_POR_NIVEL.rapida)
  })

  it('o Essencial v5 não gasta nuance nem polimento (só a rápida)', () => {
    definirMatrizDaVitrine('v5')
    const q = PLAN_MATRIX.essencial.quotas.nuvemPorNivelSegundosMes
    expect(q).toEqual({ rapida: 18_000, nuance: 0, polimento: 0 })
  })

  it('com a v5 desligada o modelo é o de antes (hora única)', () => {
    expect(custoDoPlanoNoPiorCaso('plus').nuvemBrl).toBeCloseTo((28_800 / 3600) * 0.65, 6)
  })
})
