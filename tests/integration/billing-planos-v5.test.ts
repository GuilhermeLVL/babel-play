/**
 * COBRANÇA COM A v5 (openspec `economia-de-uso`, tarefa 2.3; decisão do dono de 28/11/2026: sem assinantes legados): com
 * `venda_planos_v5` ligada cada valor paga UM plano. R$ 19,90 é o Plus (nunca o Premium, mesmo com a intenção dele), e os
 * valores de hoje que a v5 troca (R$ 9,90 e R$ 14,90) deixam de pagar plano.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { asUserId } from '../../server/lib/authContext'
import { FLAG_VENDA_PLANOS_V5, type PlanoPago } from '../../src/core/planos'
import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'

let h: EphemeralDb
let asaasWebhookRouter: any
let subs: any
let ent: any
let idades: any
let flags: typeof import('../../server/lib/flags')
/** A versão que o `/assinar` gravaria agora (a flag avaliada para o pedido): o webhook lê o valor por ELA. */
let matrizDoCheckout: 'atual' | 'v5' = 'atual'

const SEGREDO = 'segredo-webhook-por-plano'
const PROXIMA = '2026-11-12'
const SEGUINTE = '2026-12-12'

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })

function rota(router: any, caminho: string, metodo: 'get' | 'post'): (req: any, res: any) => Promise<void> {
  const camada = router.stack.find((l: any) => l.route?.path === caminho && l.route?.methods?.[metodo])
  return camada.route.stack.at(-1).handle
}
function mockRes(): any {
  const r: any = { statusCode: 200, body: undefined }
  r.status = (c: number) => {
    r.statusCode = c
    return r
  }
  r.json = (b: any) => {
    r.body = b
    return r
  }
  r.setHeader = () => r
  return r
}
/** Um Asaas de mentira: a conferência do pagamento, a alteração da assinatura e as cobranças dela. */
function asaasSimulado(pagamentos: Record<string, Record<string, unknown>> = {}) {
  const chamadas: Array<{ metodo: string; url: string; corpo: any }> = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init?: any) => {
    const url = String(input)
    const metodo = String(init?.method ?? 'GET')
    const corpo = init?.body ? JSON.parse(String(init.body)) : undefined
    chamadas.push({ metodo, url, corpo })
    const assinatura = /\/subscriptions\/([^/?]+)$/.exec(url)
    if (metodo === 'PUT' && assinatura) {
      return json({ id: assinatura[1], value: corpo.value, nextDueDate: SEGUINTE, status: 'ACTIVE' })
    }
    if (metodo === 'GET' && /\/subscriptions\/[^/]+\/payments/.test(url)) {
      return json({ data: [{ id: 'pay_pendente', status: 'PENDING', value: 0, dueDate: PROXIMA }] })
    }
    if (metodo === 'GET' && assinatura) return json({ id: assinatura[1], nextDueDate: SEGUINTE })
    const pagamento = /\/payments\/([^/?]+)$/.exec(url)
    if (metodo === 'GET' && pagamento) {
      const p = pagamentos[decodeURIComponent(pagamento[1])]
      return p ? json(p) : json({ errors: [{ code: 'not_found' }] }, 404)
    }
    return json({ erro: 'rota não simulada' }, 404)
  })
  return chamadas
}

/** O webhook de verdade, com o pagamento conferido na API simulada (GAP-011). */
async function webhook(
  evento: string,
  eventoId: string,
  pagamento: { id: string; userId: string; value: number } & Record<string, unknown>,
  statusNaApi = 'CONFIRMED',
) {
  const { userId, ...resto } = pagamento
  const naApi = { ...resto, status: statusNaApi, externalReference: userId }
  asaasSimulado({ [pagamento.id]: naApi })
  const res = mockRes()
  await rota(
    asaasWebhookRouter,
    '/',
    'post',
  )(
    {
      body: { id: eventoId, event: evento, payment: { ...resto, externalReference: userId } },
      header: (k: string) => (k.toLowerCase() === 'asaas-access-token' ? SEGREDO : undefined),
    },
    res,
  )
  vi.restoreAllMocks()
  return res
}

/** Um pagamento de ASSINATURA (mensal ou `YEARLY`) da conta. */
const daAssinatura = (userId: string, n: string, value: number) => ({
  id: `pay_${userId}_${n}`,
  userId,
  value,
  subscription: `sub_${userId}`,
})

/** A intenção gravada por `/assinar`: a linha `trialing`, que não concede nada sozinha. */
async function checkoutIniciado(id: string, plano: PlanoPago, patch: Record<string, unknown> = {}) {
  await idades.declarar(asUserId(id), '1990-01-01')
  await subs.upsert(asUserId(id), {
    plan: plano,
    status: 'trialing',
    provider: 'asaas',
    meio: 'assinatura',
    ciclo: 'mensal',
    providerCustomerId: `cus_${id}`,
    providerSubscriptionId: `sub_${id}`,
    matrizDaCobranca: matrizDoCheckout,
    ...patch,
  })
}

const linha = (id: string) => subs.getActive(asUserId(id))
const planoDe = (id: string) => ent.getPlanForUser(asUserId(id))
const ligar = (chave: string, habilitada: boolean) => flags.definirFlag(chave, { habilitada }, 'teste')

beforeAll(async () => {
  h = await setupEphemeralDb()
  process.env.AUTH_REQUIRED = '1'
  process.env.ASAAS_API_KEY = 'chave-de-teste'
  process.env.ASAAS_WEBHOOK_TOKEN = SEGREDO
  process.env.ANUAL_ENABLED = '1'
  ;({ asaasWebhookRouter } = (await h.load('../../server/routes/billing')) as any)
  ;({ subscriptionsRepo: subs } = (await h.load('../../server/db/repositories/subscriptions')) as any)
  ;({ idadesRepo: idades } = (await h.load('../../server/db/repositories/idades')) as any)
  flags = (await h.load('../../server/lib/flags')) as typeof flags
  ent = await h.load('../../server/lib/entitlements')
})
afterAll(async () => {
  delete process.env.AUTH_REQUIRED
  delete process.env.ASAAS_API_KEY
  delete process.env.ASAAS_WEBHOOK_TOKEN
  delete process.env.ANUAL_ENABLED
  await h.cleanup()
})
afterEach(async () => {
  vi.restoreAllMocks()
  await ligar(FLAG_VENDA_PLANOS_V5, false)
  matrizDoCheckout = 'atual'
})

/* A flag ligada E o checkout feito nela (`matriz_da_cobranca`): é a versão gravada que o webhook usa, não a flag. */
async function comAV5(ligada: boolean) {
  await ligar(FLAG_VENDA_PLANOS_V5, ligada)
  matrizDoCheckout = ligada ? 'v5' : 'atual'
}

describe('a cobrança com a v5 ligada', () => {
  it.each([
    ['essencial', 11.9],
    ['plus', 19.9],
    ['familia', 29.9],
  ] as const)('PAYMENT_CONFIRMED de R$ %s concede o plano certo', async (plano, valor) => {
    await comAV5(true)
    const u = `u-v5-${plano}`
    await checkoutIniciado(u, plano)
    const res = await webhook('PAYMENT_CONFIRMED', `evt_v5_${plano}`, daAssinatura(u, '1', valor))
    expect(res.body.estado).toBe('aplicado')
    expect(res.body).not.toHaveProperty('motivo')
    expect(await linha(u)).toMatchObject({ plan: plano, status: 'active', ciclo: 'mensal' })
    expect(await planoDe(u)).toBe(plano)
  })

  it('R$ 19,90 com a intenção do Premium concede o Plus (um valor, um plano)', async () => {
    await comAV5(true)
    const u = 'u-v5-1990'
    await checkoutIniciado(u, 'premium')
    const res = await webhook('PAYMENT_CONFIRMED', 'evt_v5_1990', daAssinatura(u, '1', 19.9))
    expect(res.body.estado).toBe('aplicado')
    expect(res.body.motivo).toMatch(/plano-divergente: pago plus mensal/)
    expect(await linha(u)).toMatchObject({ plan: 'plus', status: 'active' })
  })

  it('o valor de hoje do Plus (R$ 14,90) já não concede plano algum', async () => {
    await comAV5(true)
    const u = 'u-v5-1490'
    await checkoutIniciado(u, 'plus')
    await webhook('PAYMENT_CONFIRMED', 'evt_v5_1490', daAssinatura(u, '1', 14.9))
    expect(await planoDe(u)).not.toBe('plus')
  })

  it('o anual de R$ 189,00 concede o ano do Plus', async () => {
    await comAV5(true)
    const u = 'u-v5-189'
    await checkoutIniciado(u, 'plus', { ciclo: 'anual' })
    const res = await webhook('PAYMENT_CONFIRMED', 'evt_v5_189', daAssinatura(u, '1', 189))
    expect(res.body.estado).toBe('aplicado')
    expect(await linha(u)).toMatchObject({ plan: 'plus', status: 'active', ciclo: 'anual' })
  })

  it('o anual do Essencial (R$ 99,90) e o da Família (R$ 279,00) concedem o ano de cada um', async () => {
    await comAV5(true)
    for (const [plano, valor] of [
      ['essencial', 99.9],
      ['familia', 279],
    ] as const) {
      const u = `u-v5-anual-${plano}`
      await checkoutIniciado(u, plano, { ciclo: 'anual' })
      const res = await webhook('PAYMENT_CONFIRMED', `evt_v5_anual_${plano}`, daAssinatura(u, '1', valor))
      expect(res.body.estado, plano).toBe('aplicado')
      expect(await linha(u), plano).toMatchObject({ plan: plano, status: 'active', ciclo: 'anual' })
    }
  })

  it('o preço do anual de outro plano não concede: R$ 189,00 numa intenção do Essencial é o Plus, nunca o Essencial', async () => {
    await comAV5(true)
    const u = 'u-v5-anual-cruzado'
    await checkoutIniciado(u, 'essencial', { ciclo: 'anual' })
    await webhook('PAYMENT_CONFIRMED', 'evt_v5_anual_cruzado', daAssinatura(u, '1', 189))
    expect(await planoDe(u)).not.toBe('essencial')
  })

  it('com a v5 desligada, R$ 19,90 continua sendo o Premium', async () => {
    await comAV5(false)
    const u = 'u-v5-off'
    await checkoutIniciado(u, 'premium')
    const res = await webhook('PAYMENT_CONFIRMED', 'evt_v5_off', daAssinatura(u, '1', 19.9))
    expect(res.body.estado).toBe('aplicado')
    expect(await linha(u)).toMatchObject({ plan: 'premium', status: 'active' })
  })
})
