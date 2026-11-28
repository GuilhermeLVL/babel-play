/**
 * A MATRIZ DE PLANOS SEGUE A FLAG `venda_planos_v5` NO SERVIDOR (openspec `economia-de-uso`, tarefa 2.1): desligada (a semente), as
 * cotas e os preços são os de hoje; ligada pelo operador, os ids `essencial`, `plus` e `familia` passam a ser os da v5, e as cotas
 * lidas por `definicaoDoPlano` (o que o servidor usa no STT, na voz e nos tokens) acompanham.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'

describe('a matriz de planos e a flag venda_planos_v5', () => {
  let h: EphemeralDb
  beforeAll(async () => {
    h = await setupEphemeralDb()
  })
  afterAll(async () => {
    await h.cleanup()
  })

  it('desligada é a matriz de hoje; ligada, a v5; desligada de novo, volta', async () => {
    const flags = await h.load<typeof import('../../server/lib/flags')>('../../server/lib/flags')
    const planos = await h.load<typeof import('../../src/core/planos')>('../../src/core/planos')
    const matriz = await h.load<typeof import('../../server/lib/matrizDePlanos')>('../../server/lib/matrizDePlanos')

    await matriz.garantirMatrizDePlanos()
    expect(planos.matrizV5Ativa()).toBe(false)
    expect(planos.definicaoDoPlano('plus').quotas.sttSegundosMes).toBe(28_800)
    expect(planos.PLAN_MATRIX.plus.precoMensalBrl).toBe(14.9)

    await flags.definirFlag('venda_planos_v5', { habilitada: true }, 'teste')
    await matriz.garantirMatrizDePlanos()
    expect(planos.matrizV5Ativa()).toBe(true)
    expect(planos.definicaoDoPlano('plus').quotas.sttSegundosMes).toBe(75_600)
    expect(planos.definicaoDoPlano('essencial').quotas.nuvemPorNivelSegundosMes).toEqual({
      rapida: 18_000,
      nuance: 0,
      polimento: 0,
    })
    expect(planos.PLAN_MATRIX.familia.precoMensalBrl).toBe(29.9)

    await flags.definirFlag('venda_planos_v5', { habilitada: false }, 'teste')
    await matriz.garantirMatrizDePlanos()
    expect(planos.matrizV5Ativa()).toBe(false)
    expect(planos.PLAN_MATRIX.plus.precoMensalBrl).toBe(14.9)
  })
})
