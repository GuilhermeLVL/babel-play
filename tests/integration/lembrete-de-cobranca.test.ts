/**
 * O LEMBRETE DA COBRANÇA pelo e-mail do Frasy, e os avisos do Asaas que ele substitui. Sem o Resend, nada muda.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { asUserId } from '../../server/lib/authContext'
import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'

let h: EphemeralDb
let lib: any
let asaas: any
let subs: any
let users: any
let m: any
let tabelas: any

const DIA = 86_400_000
const AGORA = Date.parse('2027-02-01T12:19:00Z')
const env = {
  RESEND_API_KEY: 'chave-de-teste',
  EMAIL_REMETENTE: 'Frasy <nao-responda@frasy.com.br>',
  APP_URL: 'https://frasy.com.br',
} as unknown as NodeJS.ProcessEnv
const cobranca = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  status: 'PENDING',
  value: 19.9,
  billingType: 'PIX',
  dueDate: '2027-02-03',
  invoiceUrl: `https://www.asaas.com/i/${id}`,
  ...over,
})
const correio = (status = 200) => vi.fn(async (_url: any, _init?: any) => new Response('{}', { status }))
const passar = (lista: unknown[], buscar = correio(), ambiente = env) =>
  lib.enviarLembretes({ agora: AGORA, env: ambiente, listar: async () => lista, buscar })

beforeAll(async () => {
  h = await setupEphemeralDb()
  lib = await h.load('../../server/lib/lembreteDeCobranca')
  asaas = await h.load('../../server/lib/asaas')
  subs = ((await h.load('../../server/db/repositories/subscriptions')) as any).subscriptionsRepo
  users = ((await h.load('../../server/db/repositories/users')) as any).usersRepo
  m = await h.load('../../server/db/db')
  tabelas = await h.load('../../server/db/schema')
})
afterAll(() => h.cleanup())
beforeEach(async () => {
  await m.db.delete(tabelas.billingEvents)
  await m.db.delete(tabelas.subscriptions)
  await users.ensure(asUserId('u-l'), 'pessoa@exemplo.com')
  await subs.upsert(asUserId('u-l'), {
    provider: 'asaas',
    providerSubscriptionId: 'sub_l',
    plan: 'premium',
    status: 'active',
    cancelAtPeriodEnd: 0,
    currentPeriodEnd: AGORA + 6 * DIA,
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('enviarLembretes', () => {
  it('manda valor, data, fatura e como cancelar; e uma vez só por cobrança', async () => {
    const buscar = correio()
    expect(await passar([cobranca('pay_1')], buscar)).toEqual({ assinantes: 1, enviados: 1, falhas: 0 })
    const corpo = JSON.parse(buscar.mock.calls[0][1].body)
    expect(corpo.to).toEqual(['pessoa@exemplo.com'])
    for (const parte of ['R$ 19,90', '03/02/2027', 'https://www.asaas.com/i/pay_1', '/app/plano/assinatura', 'Cancele'])
      expect(corpo.text).toContain(parte)
    expect(await passar([cobranca('pay_1')], buscar)).toMatchObject({ enviados: 0 })
    expect(buscar).toHaveBeenCalledTimes(1)
  })

  it('no cartão diz que a cobrança é automática', () => {
    const e = lib.montarLembrete({
      valor: 19.9,
      vencimento: '2027-02-03',
      link: 'https://www.asaas.com/i/x',
      noCartao: true,
      ondeCancelar: null,
    })
    expect(e.texto).toContain('será cobrado no cartão')
    expect(e.texto).not.toContain('para pagar')
  })

  it('não avisa de cobrança paga, removida, longe do vencimento, vencida ou com link de fora do Asaas', async () => {
    const r = await passar([
      cobranca('a', { status: 'RECEIVED' }),
      cobranca('b', { deleted: true }),
      cobranca('c', { dueDate: '2027-02-09' }),
      cobranca('d', { dueDate: '2027-01-31' }),
      cobranca('e', { invoiceUrl: 'https://asaas.com.golpe.example/i/e' }),
    ])
    expect(r).toMatchObject({ enviados: 0, falhas: 0 })
  })

  it.each([
    ['cancelada', { status: 'canceled', cancelAtPeriodEnd: 1 }],
    ['ativa com cancelamento marcado', { cancelAtPeriodEnd: 1 }],
    ['checkout não pago', { status: 'trialing' }],
  ])('assinatura %s não recebe', async (_n, over) => {
    await subs.upsert(asUserId('u-l'), over)
    expect(await passar([cobranca('pay_x')])).toMatchObject({ assinantes: 0, enviados: 0 })
  })

  it('o envio que falha é tentado de novo na passada seguinte', async () => {
    expect(await passar([cobranca('pay_2')], correio(500))).toMatchObject({ enviados: 0, falhas: 1 })
    expect(await passar([cobranca('pay_2')])).toMatchObject({ enviados: 1, falhas: 0 })
  })

  it('sem Resend não faz nada', async () => {
    expect(await passar([cobranca('pay_3')], correio(), {} as NodeJS.ProcessEnv)).toMatchObject({ assinantes: 0 })
  })
})

describe('criarCliente e os avisos pagos do Asaas', () => {
  const corpoEnviado = async () => {
    vi.stubEnv('ASAAS_API_KEY', 'chave-de-teste')
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ id: 'cus_1' })))
    await asaas.criarCliente(asUserId('u-l'), 'Nome', '00000000000', 'pessoa@exemplo.com')
    return JSON.parse(String(f.mock.calls[0][1]?.body))
  }

  it('com Resend, desliga; sem Resend, deixa como está', async () => {
    vi.stubEnv('RESEND_API_KEY', '')
    expect(await corpoEnviado()).not.toHaveProperty('notificationDisabled')
    vi.restoreAllMocks()
    vi.stubEnv('RESEND_API_KEY', 'chave-de-teste')
    vi.stubEnv('EMAIL_REMETENTE', 'Frasy <nao-responda@frasy.com.br>')
    expect(await corpoEnviado()).toMatchObject({ notificationDisabled: true })
  })
})
