/**
 * O ESTORNO AUTORIZADO PELO FRASY: o Asaas pergunta antes de soltar um saque, e a resposta é SIM só para o estorno Pix
 * que o próprio Frasy acabou de pedir. Cada recusa tem o seu caso aqui, pelo app inteiro (a rota fica fora do login).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type AppDeTeste, subirApp } from '../caracterizacao/_app'

let s: AppDeTeste
let lib: any
let asaas: any
let db: any
let tabelas: any
const salvo: Record<string, string | undefined> = {}

const ROTA = '/api/billing/saque/asaas'
const SEGREDO = 'segredo-do-saque-com-mais-de-32-caracteres'
const consulta = (over: Record<string, unknown> = {}, raiz: Record<string, unknown> = {}) => ({
  type: 'PIX_REFUND',
  pixRefund: { id: 'est_1', value: 19.9, status: 'AWAITING_REQUEST', type: 'CREDIT_REFUND', payment: 'pay_1', ...over },
  ...raiz,
})
const perguntar = async (corpo: unknown, token = SEGREDO, ip = '198.51.100.7') => {
  const r = await s.chamar('POST', ROTA, {
    body: corpo as any,
    headers: { 'asaas-access-token': token, 'x-forwarded-for': ip },
  })
  return { status: r.status, corpo: (await r.json()) as any }
}
const pago = { id: 'pay_1', status: 'RECEIVED', value: 19.9, billingType: 'PIX', refunds: [] as unknown[] }

/** O Asaas por trás: o estorno é aceito, e `GET /payments/{id}` devolve `cobranca`. */
function comAsaas(cobranca: Record<string, unknown> | null = pago, estorno = 200) {
  const real = globalThis.fetch
  const pedidos: string[] = []
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url: any, init?: any) => {
    const u = String(url)
    if (!u.includes('/v3/')) return real(url, init)
    pedidos.push(`${init?.method ?? 'GET'} ${u.replace(/^.*\/v3/, '')}`)
    if (u.endsWith('/refund')) return new Response('{}', { status: estorno })
    return cobranca ? new Response(JSON.stringify(cobranca)) : new Response('{}', { status: 404 })
  })
  return pedidos
}
const linhas = () => db.select().from(tabelas.billingEvents)

beforeAll(async () => {
  for (const k of ['TRUST_PROXY', 'ASAAS_SAQUE_TOKEN', 'ASAAS_WEBHOOK_TOKEN', 'ASAAS_API_KEY', 'ASAAS_BASE_URL'])
    salvo[k] = process.env[k]
  process.env.TRUST_PROXY = '1'
  process.env.ASAAS_API_KEY = 'chave-de-teste'
  process.env.ASAAS_BASE_URL = 'https://asaas.teste/v3'
  process.env.ASAAS_SAQUE_TOKEN = SEGREDO
  s = await subirApp({ modo: 'publico' })
  lib = await s.load<any>('../../server/lib/pedidosDeEstorno')
  asaas = await s.load<any>('../../server/lib/situacaoDoEstorno')
  db = (await s.load<any>('../../server/db/db')).db
  tabelas = await s.load<any>('../../server/db/schema')
}, 60_000)
afterAll(async () => {
  await s.encerrar()
  for (const [k, v] of Object.entries(salvo)) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
})
beforeEach(async () => {
  await db.delete(tabelas.billingEvents)
  process.env.ASAAS_SAQUE_TOKEN = SEGREDO
})
afterEach(() => vi.restoreAllMocks())

describe('aprova só o que o Frasy pediu', () => {
  it('o estorno pedido agora passa, a repetição da mesma consulta também, e outro estorno não usa o mesmo pedido', async () => {
    const pedidos = comAsaas()
    await lib.pedirEstorno('pay_1', 'Arrependimento', 19.9)
    expect(pedidos).toEqual(['POST /payments/pay_1/refund'])
    expect(await perguntar(consulta())).toEqual({ status: 200, corpo: { status: 'APPROVED' } })
    expect((await perguntar(consulta())).corpo).toEqual({ status: 'APPROVED' })
    expect((await perguntar(consulta({ id: 'est_2' }))).corpo).toMatchObject({
      status: 'REFUSED',
      refuseReason: expect.stringContaining('pedido_ja_usado'),
    })
  })

  it('o pedido é gravado ANTES do estorno e não guarda o titular', async () => {
    let gravadoAntes = false
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      gravadoAntes = (await linhas()).some((l: any) => l.event === 'PEDIDO_DE_ESTORNO')
      return new Response('{}')
    })
    await lib.pedirEstorno('pay_1', 'Arrependimento', 19.9)
    expect(gravadoAntes).toBe(true)
    expect((await linhas())[0]).toMatchObject({ userId: null, providerRef: 'pay_1' })
  })

  it('duas consultas ao mesmo tempo, de estornos diferentes: uma só passa', async () => {
    comAsaas()
    await lib.pedirEstorno('pay_1', 'Arrependimento', 19.9)
    const r = await Promise.all([perguntar(consulta({ id: 'est_a' })), perguntar(consulta({ id: 'est_b' }))])
    expect(r.map((x) => x.corpo.status).sort()).toEqual(['APPROVED', 'REFUSED'])
  })

  it('o estorno parcial (créditos) passa com o valor exato dele', async () => {
    comAsaas()
    await lib.pedirEstorno('pay_1', 'Não usado', 5, { parcial: true })
    expect((await perguntar(consulta({ value: 5 }))).corpo.status).toBe('APPROVED')
  })
})

describe('recusa todo o resto, e avisa', () => {
  const recusado = async (corpo: unknown, motivo: string) => {
    const erros: string[] = []
    for (const m of ['error', 'log', 'warn'] as const)
      vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void erros.push(a.map(String).join(' ')))
    const r = await perguntar(corpo)
    expect(r.status).toBe(200)
    expect(r.corpo.status).toBe('REFUSED')
    expect(r.corpo.refuseReason).toContain(motivo)
    expect(erros.some((l) => l.includes('billing_saque_recusado') && l.includes(motivo))).toBe(true)
  }

  it.each(['TRANSFER', 'BILL', 'PIX_QR_CODE', 'MOBILE_PHONE_RECHARGE', 'PAYMENT_SPLIT', 'TIPO_NOVO', undefined])(
    'tipo %s, mesmo com um pedido de estorno válido',
    async (type) => {
      comAsaas()
      await lib.pedirEstorno('pay_1', 'Arrependimento', 19.9)
      await recusado(consulta({}, { type }), 'tipo_nao_permitido')
    },
  )

  it('estorno que o Frasy não pediu', async () => {
    comAsaas()
    await recusado(consulta(), 'sem_pedido')
  })

  it.each([19.91, 19.8, 1])('valor %s no lugar de 19,90', async (value) => {
    comAsaas()
    await lib.pedirEstorno('pay_1', 'Arrependimento', 19.9)
    await recusado(consulta({ value }), 'valor_diferente')
  })

  it.each([
    ['sem id', { id: undefined }],
    ['sem cobrança', { payment: null }],
    ['sem valor', { value: undefined }],
    ['outro tipo de estorno', { type: 'DEBIT_REFUND' }],
    ['id com barra', { payment: 'pay_1/../pay_2' }],
  ])('corpo inválido: %s', async (_n, over) => {
    comAsaas()
    await lib.pedirEstorno('pay_1', 'Arrependimento', 19.9)
    await recusado(consulta(over), 'corpo_invalido')
  })

  it('pedido de mais de 30 minutos', async () => {
    comAsaas()
    await lib.pedirEstorno('pay_1', 'Arrependimento', 19.9)
    await db.update(tabelas.billingEvents).set({ createdAt: Date.now() - 31 * 60_000 })
    await recusado(consulta(), 'pedido_antigo')
  })

  it('pedido que o próprio Asaas não aceitou não autoriza nada', async () => {
    comAsaas(pago, 400)
    await expect(lib.pedirEstorno('pay_1', 'Arrependimento', 19.9)).rejects.toThrow()
    await recusado(consulta(), 'sem_pedido')
  })

  it.each([
    ['inexistente', null],
    ['no cartão', { ...pago, billingType: 'CREDIT_CARD' }],
    ['não paga', { ...pago, status: 'PENDING' }],
    ['já devolvida', { ...pago, refunds: [{ status: 'DONE', value: 19.9 }] }],
    ['de valor menor', { ...pago, value: 10 }],
  ])('cobrança %s na API do Asaas', async (_n, cobranca) => {
    comAsaas(cobranca)
    await lib.pedirEstorno('pay_1', 'Arrependimento', 19.9)
    await recusado(consulta(), 'cobranca_nao_confere')
  })

  it('a API do Asaas fora do ar: na dúvida, não', async () => {
    comAsaas()
    await lib.pedirEstorno('pay_1', 'Arrependimento', 19.9)
    expect(await lib.autorizarSaque(consulta(), { buscar: async () => Promise.reject(new Error('HTTP 503')) })).toEqual(
      { aprovado: false, motivo: 'erro_ao_conferir' },
    )
  })
})

describe('a porta', () => {
  it.each([
    ['ausente', ''],
    ['curto', 'curto'],
    ['igual ao do webhook de cobrança', 'o-mesmo-segredo-nos-dois-webhooks-do-asaas'],
  ])('segredo %s: fechada, nem com o token certo', async (_n, token) => {
    process.env.ASAAS_SAQUE_TOKEN = token
    process.env.ASAAS_WEBHOOK_TOKEN = 'o-mesmo-segredo-nos-dois-webhooks-do-asaas'
    const r = await perguntar(consulta(), token || SEGREDO, '198.51.100.8')
    expect(r.status).toBe(501)
    expect(r.corpo.status).toBeUndefined()
  })

  it('token errado: 401 sem decisão, e o mesmo IP acaba barrado', async () => {
    let ultimo = 0
    for (let i = 0; i < 35 && ultimo !== 429; i++) {
      const r = await perguntar(consulta(), `palpite-${i}`, '198.51.100.9')
      expect([401, 429]).toContain(r.status)
      expect(r.corpo.status).toBeUndefined()
      ultimo = r.status
    }
    expect(ultimo).toBe(429)
  }, 60_000)
})

describe('a conferência diária alcança o pedido sem arrependimento na conta', () => {
  it('estorno cancelado pelo Asaas (três falhas na validação) vira alerta; o parcial concluído conta como devolvido', async () => {
    comAsaas()
    await lib.pedirEstorno('pay_1', 'Arrependimento', 19.9)
    await lib.pedirEstorno('pay_2', 'Não usado', 5, { parcial: true })
    const deps = {
      buscar: async (id: string) =>
        id === 'pay_1'
          ? { ...pago, refunds: [{ status: 'CANCELLED', value: 19.9 }] }
          : { ...pago, id, refunds: [{ status: 'DONE', value: 5 }] },
      listarDoParcelamento: async () => [],
    }
    const ditos: string[] = []
    for (const m of ['error', 'log'] as const)
      vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void ditos.push(a.map(String).join(' ')))
    expect(await asaas.conferirEstornos({ agora: Date.now(), deps })).toMatchObject({ cancelados: 1, devolvidos: 1 })
    expect(ditos.some((l) => l.includes('billing_estorno_falhou'))).toBe(true)
  })

  it('pedidos e decisões saem depois de 45 dias', async () => {
    comAsaas()
    await lib.pedirEstorno('pay_1', 'Arrependimento', 19.9)
    await perguntar(consulta())
    await lib.podarPedidos(Date.now() + 46 * 86_400_000)
    expect(await linhas()).toEqual([])
  })
})
