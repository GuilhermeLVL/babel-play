/**
 * A MATRIZ DE PLANOS NÃO É MAIS GLOBAL NO SERVIDOR (revisão de segurança de 28/11/2026). Ligar `venda_planos_v5` no banco não muda
 * a matriz de ninguém por si: as cotas saem da versão do plano CONCEDIDO (`matriz_do_plano`, gravada pelo webhook), e o preço, da
 * versão avaliada PARA O PEDIDO no checkout. Este teste prova as duas metades: a flag ligada para todos não mexe nas cotas de quem
 * tem o plano na `atual`, e a conta com o plano gravado na `v5` tem as cotas da v5 com a flag desligada.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { asUserId } from '../../server/lib/authContext'
import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'

describe('a matriz de planos e a flag venda_planos_v5', () => {
  let h: EphemeralDb
  beforeAll(async () => {
    process.env.AUTH_REQUIRED = '1'
    h = await setupEphemeralDb()
  })
  afterAll(async () => {
    delete process.env.AUTH_REQUIRED
    await h.cleanup()
  })

  it('as cotas seguem a versão gravada no plano, nunca a flag global', async () => {
    const flags = await h.load<typeof import('../../server/lib/flags')>('../../server/lib/flags')
    const planos = await h.load<typeof import('../../src/core/planos')>('../../src/core/planos')
    const ent = await h.load<typeof import('../../server/lib/entitlements')>('../../server/lib/entitlements')
    const quota = await h.load<typeof import('../../server/lib/usageQuota')>('../../server/lib/usageQuota')
    const { subscriptionsRepo } = await h.load<typeof import('../../server/db/repositories/subscriptions')>(
      '../../server/db/repositories/subscriptions',
    )
    const naAtual = asUserId('plus-atual')
    const naV5 = asUserId('plus-v5')
    await subscriptionsRepo.upsert(naAtual, { plan: 'plus', status: 'active' })
    await subscriptionsRepo.upsert(naV5, { plan: 'plus', status: 'active', matrizDoPlano: 'v5' })

    const cota = async (u: typeof naAtual) => {
      const r = await ent.resolverPlano(u)
      return { matriz: r.matriz, segundos: quota.capSegundosParaPlano(r.plano, false, r.matriz) }
    }
    expect(await cota(naAtual)).toEqual({ matriz: 'atual', segundos: 28_800 })
    expect(await cota(naV5)).toEqual({ matriz: 'v5', segundos: 75_600 })
    expect(planos.definicaoDoPlano('essencial', 'v5').quotas.nuvemPorNivelSegundosMes).toEqual({
      rapida: 18_000,
      nuance: 0,
      polimento: 0,
    })

    await flags.definirFlag('venda_planos_v5', { habilitada: true }, 'teste')
    expect(await cota(naAtual)).toEqual({ matriz: 'atual', segundos: 28_800 })
    expect(await cota(naV5)).toEqual({ matriz: 'v5', segundos: 75_600 })
    /* A vitrine do processo (só do navegador) não foi tocada pelo servidor. */
    expect(planos.matrizDaVitrine()).toBe('atual')
    expect(planos.PLAN_MATRIX.plus.precoMensalBrl).toBe(14.9)

    await flags.definirFlag('venda_planos_v5', { habilitada: false }, 'teste')
    expect(await cota(naV5)).toEqual({ matriz: 'v5', segundos: 75_600 })
  })
})
