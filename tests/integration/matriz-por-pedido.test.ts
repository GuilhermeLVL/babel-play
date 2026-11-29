/**
 * A MATRIZ DE PLANOS É POR PEDIDO, NUNCA GLOBAL (revisão de segurança da economia de uso, 28/11/2026; achados 1, 2 e 3).
 *
 *  1. `venda_planos_v5` com regra (`ids: [A]`, `percentual: 0`): A compra na v5 e B na atual — o preço do checkout, a versão
 *     gravada, o mapeamento do webhook e as cotas de B seguem a atual. Antes, a flag `habilitada` ligava a v5 para o processo
 *     inteiro e B pagava (e recebia) pela matriz de A.
 *  2. Flags ilegíveis: o checkout FALHA FECHADO (503 `matriz_indisponivel`, nada no Asaas, nada gravado). O webhook não depende
 *     da flag: lê a versão gravada no checkout.
 *  3. Checkout na atual, a flag muda para todos, o pagamento chega: vale o plano do checkout, lido na versão do checkout.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { asUserId } from '../../server/lib/authContext'
import { FLAG_VENDA_PLANOS_V4, FLAG_VENDA_PLANOS_V5 } from '../../src/core/planos'
import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'

const SEGREDO = 'segredo-webhook-matriz-por-pedido'
let h: EphemeralDb
let billingRouter: any
let asaasWebhookRouter: any
let subs: any
let ent: any
let idades: any
let flagsRepo: any
let quota: typeof import('../../server/lib/usageQuota')
let flags: typeof import('../../server/lib/flags')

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

const tokenCom = (email: string) =>
  `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(JSON.stringify({ email })).toString('base64url')}.x`

const req = (userId: string, body: unknown = {}, cabecalhos: Record<string, string> = {}) => ({
  userId: asUserId(userId),
  requestId: 'req-teste',
  path: '/assinar',
  body,
  header: (k: string) =>
    k.toLowerCase() === 'authorization' ? `Bearer ${tokenCom(`${userId}@exemplo.com`)}` : cabecalhos[k.toLowerCase()],
})

/** O Asaas de mentira: cliente, assinatura (o id é da conta) e a conferência do pagamento pelo webhook. */
function asaasSimulado(pagamentos: Record<string, Record<string, unknown>> = {}) {
  const chamadas: Array<{ metodo: string; url: string; corpo: any }> = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init?: any) => {
    const url = String(input)
    const metodo = String(init?.method ?? 'GET')
    const corpo = init?.body ? JSON.parse(String(init.body)) : undefined
    chamadas.push({ metodo, url, corpo })
    if (metodo === 'POST' && url.endsWith('/customers')) return json({ id: `cus_${corpo?.externalReference ?? 'x'}` })
    if (metodo === 'POST' && url.endsWith('/subscriptions'))
      return json({ id: `sub_${corpo?.externalReference}`, cycle: corpo?.cycle })
    if (metodo === 'GET' && /\/subscriptions\/[^/]+\/payments/.test(url))
      return json({ data: [{ id: 'pay_1', invoiceUrl: 'https://sandbox.asaas.com/i/1' }] })
    const pagamento = /\/payments\/([^/?]+)$/.exec(url)
    if (metodo === 'GET' && pagamento) {
      const p = pagamentos[decodeURIComponent(pagamento[1])]
      return p ? json(p) : json({ errors: [{ code: 'not_found' }] }, 404)
    }
    return json({ erro: 'rota não simulada' }, 404)
  })
  return chamadas
}

async function assinar(userId: string, plano: string, cabecalhos: Record<string, string> = {}) {
  await idades.declarar(asUserId(userId), '1990-01-01')
  const chamadas = asaasSimulado()
  const res = mockRes()
  await rota(
    billingRouter,
    '/assinar',
    'post',
  )(req(userId, { plano, nome: 'Pessoa de Teste', cpfCnpj: '24971563792' }, cabecalhos), res)
  vi.restoreAllMocks()
  const valor = chamadas.find((c) => c.metodo === 'POST' && c.url.endsWith('/subscriptions'))?.corpo?.value
  return { res, chamadas, valor }
}

/** O pagamento da assinatura de `userId` chegando pelo webhook DE VERDADE (rota), conferido na API simulada. */
async function pagou(userId: string, evento: string, value: number) {
  const pagamento = { id: `pay_${evento}`, value, subscription: `sub_${userId}` }
  asaasSimulado({ [pagamento.id]: { ...pagamento, status: 'CONFIRMED', externalReference: userId } })
  const res = mockRes()
  await rota(
    asaasWebhookRouter,
    '/',
    'post',
  )(
    {
      body: { id: evento, event: 'PAYMENT_CONFIRMED', payment: { ...pagamento, externalReference: userId } },
      header: (k: string) => (k.toLowerCase() === 'asaas-access-token' ? SEGREDO : undefined),
    },
    res,
  )
  vi.restoreAllMocks()
  return res
}

const linha = (id: string) => subs.getActive(asUserId(id))
async function cotaDeNuvem(id: string) {
  const r = await ent.resolverPlano(asUserId(id))
  return { plano: r.plano, matriz: r.matriz, segundos: quota.capSegundosParaPlano(r.plano, false, r.matriz) }
}

beforeAll(async () => {
  h = await setupEphemeralDb()
  process.env.AUTH_REQUIRED = '1'
  process.env.ASAAS_API_KEY = 'chave-de-teste'
  process.env.ASAAS_WEBHOOK_TOKEN = SEGREDO
  ;({ billingRouter, asaasWebhookRouter } = (await h.load('../../server/routes/billing')) as any)
  ;({ subscriptionsRepo: subs } = (await h.load('../../server/db/repositories/subscriptions')) as any)
  ;({ idadesRepo: idades } = (await h.load('../../server/db/repositories/idades')) as any)
  ;({ flagsRepo } = (await h.load('../../server/db/repositories/flags')) as any)
  flags = (await h.load('../../server/lib/flags')) as typeof flags
  quota = (await h.load('../../server/lib/usageQuota')) as typeof quota
  ent = await h.load('../../server/lib/entitlements')
})
afterAll(async () => {
  delete process.env.AUTH_REQUIRED
  delete process.env.ASAAS_API_KEY
  delete process.env.ASAAS_WEBHOOK_TOKEN
  await h.cleanup()
})
afterEach(async () => {
  vi.restoreAllMocks()
  await flags.definirFlag(FLAG_VENDA_PLANOS_V5, { habilitada: false, regras: {} }, 'teste')
  await flags.definirFlag(FLAG_VENDA_PLANOS_V4, { habilitada: false, regras: {} }, 'teste')
})

describe('achado 1: a v5 ligada só para A não muda nada para B', () => {
  it('preço, versão gravada, webhook e cotas de B seguem a matriz atual', async () => {
    await flags.definirFlag(FLAG_VENDA_PLANOS_V4, { habilitada: true }, 'teste')
    await flags.definirFlag(
      FLAG_VENDA_PLANOS_V5,
      { habilitada: true, regras: { ids: ['mp-a'], percentual: 0 } },
      'teste',
    )

    const a = await assinar('mp-a', 'plus')
    expect(a.res.statusCode).toBe(200)
    expect(a.valor).toBe(19.9) // o Plus da v5

    const b = await assinar('mp-b', 'plus')
    expect(b.res.statusCode).toBe(200)
    expect(b.valor).toBe(14.9) // o Plus de hoje: a regra da flag não inclui B

    // O webhook de B mapeia R$ 14,90 pela atual (na v5 esse valor não paga plano nenhum).
    const rb = await pagou('mp-b', 'evt_mp_b', 14.9)
    expect(rb.body.estado).toBe('aplicado')
    expect(await ent.getPlanForUser(asUserId('mp-b'))).toBe('plus')
    expect(await cotaDeNuvem('mp-b')).toEqual({ plano: 'plus', matriz: 'atual', segundos: 28_800 })
    expect(await linha('mp-a')).toMatchObject({ planoDaCobranca: 'plus', matrizDaCobranca: 'v5' })
    expect(await linha('mp-b')).toMatchObject({
      plan: 'plus',
      status: 'active',
      planoDaCobranca: 'plus',
      matrizDaCobranca: 'atual',
      matrizDoPlano: 'atual',
    })

    // O de A, pela v5: as cotas do Plus v5.
    const ra = await pagou('mp-a', 'evt_mp_a', 19.9)
    expect(ra.body.estado).toBe('aplicado')
    expect(await cotaDeNuvem('mp-a')).toEqual({ plano: 'plus', matriz: 'v5', segundos: 75_600 })
  })
})

describe('mesma classe: a matriz do checkout não sai de cabeçalho do cliente', () => {
  it('regra de idioma na v5: mandar x-babel-idioma não troca a matriz (nem o preço) do checkout', async () => {
    await flags.definirFlag(FLAG_VENDA_PLANOS_V4, { habilitada: true }, 'teste')
    await flags.definirFlag(FLAG_VENDA_PLANOS_V5, { habilitada: true, regras: { idiomas: ['es'] } }, 'teste')
    const r = await assinar('mp-idioma', 'plus', { 'x-babel-idioma': 'es' })
    expect(r.res.statusCode).toBe(200)
    expect(r.valor).toBe(14.9)
    expect(await linha('mp-idioma')).toMatchObject({ matrizDaCobranca: 'atual' })
  })
})

describe('achado 2: sem conseguir ler a flag, o checkout falha fechado', () => {
  it('flags ilegíveis: 503 matriz_indisponivel, nada vai ao Asaas, nada é gravado', async () => {
    flags.invalidarCacheDeFlags()
    vi.spyOn(flagsRepo, 'listar').mockRejectedValue(new Error('banco fora'))
    await idades.declarar(asUserId('mp-fechado'), '1990-01-01')
    const chamadas = asaasSimulado()
    const res = mockRes()
    await rota(
      billingRouter,
      '/assinar',
      'post',
    )(req('mp-fechado', { plano: 'premium', nome: 'Pessoa de Teste', cpfCnpj: '24971563792' }), res)
    expect(res.statusCode).toBe(503)
    expect(res.body.code).toBe('matriz_indisponivel')
    expect(chamadas).toHaveLength(0)
    vi.restoreAllMocks()
    expect(await linha('mp-fechado')).toBeNull()
  })

  it('o webhook não lê a flag: com as flags ilegíveis, o pagamento vale pela versão gravada no checkout', async () => {
    expect((await assinar('mp-webhook', 'premium')).res.statusCode).toBe(200)
    flags.invalidarCacheDeFlags()
    const quebrado = vi.spyOn(flagsRepo, 'listar').mockRejectedValue(new Error('banco fora'))
    const quebrado2 = vi.spyOn(flagsRepo, 'ler').mockRejectedValue(new Error('banco fora'))
    const r = await pagouSemRestaurar('mp-webhook', 'evt_mp_webhook', 19.9)
    expect(quebrado).not.toHaveBeenCalled()
    expect(quebrado2).not.toHaveBeenCalled()
    vi.restoreAllMocks()
    expect(r.body.estado).toBe('aplicado')
    expect(await linha('mp-webhook')).toMatchObject({ plan: 'premium', matrizDoPlano: 'atual' })
  })

  it('versão gravada ilegível: o webhook não concede (fica pendente)', async () => {
    expect((await assinar('mp-ilegivel', 'premium')).res.statusCode).toBe(200)
    await subs.upsert(asUserId('mp-ilegivel'), { matrizDaCobranca: 'v9' as never })
    const r = await pagou('mp-ilegivel', 'evt_mp_ilegivel', 19.9)
    expect(r.body.estado).toBe('nao-aplicado')
    expect(r.body.motivo).toMatch(/matriz-desconhecida/)
    expect(await ent.getPlanForUser(asUserId('mp-ilegivel'))).toBe('free')
  })
})

describe('achado 3: o webhook decide pela matriz do checkout', () => {
  it('checkout na atual, a flag liga para todos, o pagamento chega: concede o plano do checkout', async () => {
    expect((await assinar('mp-virada', 'premium')).valor).toBe(19.9)
    // A flag muda DEPOIS do checkout (para todo mundo): na v5, R$ 19,90 seria o Plus.
    await flags.definirFlag(FLAG_VENDA_PLANOS_V5, { habilitada: true }, 'teste')
    const r = await pagou('mp-virada', 'evt_mp_virada', 19.9)
    expect(r.body.estado).toBe('aplicado')
    expect(r.body).not.toHaveProperty('motivo')
    expect(await ent.getPlanForUser(asUserId('mp-virada'))).toBe('premium')
    expect(await cotaDeNuvem('mp-virada')).toEqual({ plano: 'premium', matriz: 'atual', segundos: 72_000 })
    expect(await linha('mp-virada')).toMatchObject({
      plan: 'premium',
      status: 'active',
      planoDaCobranca: 'premium',
      matrizDaCobranca: 'atual',
      matrizDoPlano: 'atual',
    })
  })
})

/** `pagou`, sem `restoreAllMocks` no fim (para o teste conferir os espiões que ele mesmo armou). */
async function pagouSemRestaurar(userId: string, evento: string, value: number) {
  const pagamento = { id: `pay_${evento}`, value, subscription: `sub_${userId}` }
  const verificar = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => json({ ...pagamento, status: 'CONFIRMED', externalReference: userId }))
  const res = mockRes()
  await rota(
    asaasWebhookRouter,
    '/',
    'post',
  )(
    {
      body: { id: evento, event: 'PAYMENT_CONFIRMED', payment: { ...pagamento, externalReference: userId } },
      header: (k: string) => (k.toLowerCase() === 'asaas-access-token' ? SEGREDO : undefined),
    },
    res,
  )
  verificar.mockRestore()
  return res
}
