/**
 * A COMPRA DE VALOR LIVRE pelo app inteiro, com o Asaas simulado: o servidor conta os créditos e o bônus, grava o pedido e cobra o
 * valor exato. O Grátis adulto compra sem plano; no teste do Premium, só depois que ele acabar.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { type AppDeTeste, subirApp } from '../caracterizacao/_app'

let s: AppDeTeste
let subs: any
let db: any
let tabelas: any
const salvo: Record<string, string | undefined> = {}
const CHAVES = ['ASAAS_API_KEY', 'ASAAS_BASE_URL', 'CHECKOUT_ENABLED']
const quem = { nome: 'Ana Silva', cpfCnpj: '12345678909', forma: 'pix' }

function comAsaas() {
  const real = globalThis.fetch
  const corpos: any[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url: any, init?: any) => {
    const u = String(url)
    if (!u.startsWith('https://asaas.teste/')) return real(url, init)
    if (init?.body) corpos.push({ caminho: u.replace(/^.*\/v3/, ''), ...JSON.parse(init.body) })
    return new Response(
      JSON.stringify({ id: `id_${corpos.length}`, invoiceUrl: 'https://www.asaas.com/i/x', data: [] }),
    )
  })
  return corpos
}

async function assinante(u: string, plano: string) {
  const t = await s.tokenAdulto(u)
  await subs.upsert(u, {
    provider: 'asaas',
    providerCustomerId: 'cus_1',
    plan: plano,
    status: 'active',
    currentPeriodEnd: Date.now() + 20 * 86_400_000,
  })
  return t
}

beforeAll(async () => {
  for (const k of CHAVES) salvo[k] = process.env[k]
  process.env.ASAAS_API_KEY = 'chave-de-teste'
  process.env.ASAAS_BASE_URL = 'https://asaas.teste/v3'
  process.env.CHECKOUT_ENABLED = '1'
  s = await subirApp({ modo: 'publico' })
  subs = (await s.load<any>('../../server/db/repositories/subscriptions')).subscriptionsRepo
  db = (await s.load<any>('../../server/db/db')).db
  tabelas = await s.load<any>('../../server/db/schema')
  await (await s.load<any>('../../server/lib/flags')).definirFlag('creditos_de_uso', { habilitada: true }, 'teste')
}, 60_000)
afterAll(async () => {
  await s.encerrar()
  for (const k of CHAVES) {
    if (salvo[k] === undefined) delete process.env[k]
    else process.env[k] = salvo[k]
  }
})
afterEach(() => vi.restoreAllMocks())

describe('comprar', () => {
  it('quem paga um plano: R$ 50 viram 600 créditos, contados no servidor e gravados no pedido', async () => {
    const t = await assinante('vl-premium', 'premium')
    const corpos = comAsaas()
    const r = await s.post('/api/billing/uso-creditos/comprar', { ...quem, reais: 50 }, t)
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ creditos: 600, valorCentavos: 5000 })
    expect(corpos.find((c) => c.caminho === '/payments')).toMatchObject({ value: 50, billingType: 'PIX' })
    const pedidos = await db.select().from(tabelas.usoCreditosPedidos)
    expect(pedidos).toHaveLength(1)
    expect(pedidos[0]).toMatchObject({ sku: 'livre-10', creditos: 600, valorCentavos: 5000, status: 'pendente' })
  })

  it.each([9, 201])('R$ %s: fora do intervalo, sem cobrança', async (reais) => {
    const t = await assinante('vl-fora', 'premium')
    const corpos = comAsaas()
    const r = await s.post('/api/billing/uso-creditos/comprar', { ...quem, reais }, t)
    expect(r.status).toBe(400)
    expect((await r.json()).code).toBe('valor_fora_do_intervalo')
    expect(corpos).toEqual([])
  })

  it('no Grátis adulto compra sem plano, e a tela recebe o Premium para comparar', async () => {
    const t = await s.tokenAdulto('vl-gratis')
    const corpos = comAsaas()
    const r = await s.post('/api/billing/uso-creditos/comprar', { ...quem, reais: 50 }, t)
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ creditos: 600, valorCentavos: 5000 })
    expect(corpos.find((c) => c.caminho === '/payments')).toMatchObject({ value: 50, billingType: 'PIX' })
    const tela = (await (await s.get('/api/billing/uso-creditos', t)).json()) as any
    expect(tela).toMatchObject({
      podeComprar: true,
      gratis: true,
      premium: { precoCentavos: 1990, minutosMes: 1200 },
    })
  })

  it('durante o teste do Premium não cobra: a compra abre quando ele terminar', async () => {
    const t = await s.tokenAdulto('vl-teste')
    const { testesPremiumRepo } = await s.load<any>('../../server/db/repositories/testesPremium')
    await testesPremiumRepo.iniciar('vl-teste', 'marca-vl', Date.now(), Date.now() + 2 * 86_400_000)
    const corpos = comAsaas()
    const r = await s.post('/api/billing/uso-creditos/comprar', { ...quem, reais: 50 }, t)
    expect(r.status).toBe(409)
    expect((await r.json()).code).toBe('creditos_depois_do_teste')
    expect(corpos).toEqual([])
  })
})
