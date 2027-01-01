/**
 * A CONFERÊNCIA DIÁRIA DOS ESTORNOS: o que foi pedido e ainda não consta como devolvido é lido de novo e alertado. Só
 * lê: nunca pede o estorno outra vez.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'

let h: EphemeralDb
let conferir: any
let eventos: any
let m: any
let tabelas: any

const pedido = (id: string, extra: Record<string, unknown> = {}) =>
  eventos.marcarSeNovo(`arrependimento:${id}`, 'asaas', 'ESTORNO_ARREPENDIMENTO', 'u', id, {
    id: `arrependimento:${id}`,
    event: 'ESTORNO_ARREPENDIMENTO',
    payment: { id, value: 19.9, ...extra },
  })
const pagamento = (status: string | null, over: Record<string, unknown> = {}) => ({
  status: 'RECEIVED',
  value: 19.9,
  refunds: status ? [{ status, value: 19.9 }] : [],
  ...over,
})
const deps = (porId: Record<string, any>, parcelas: string[] = []) => ({
  buscar: vi.fn(async (id: string) => porId[id] ?? null),
  listarDoParcelamento: vi.fn(async () => parcelas.map((id) => ({ id }))),
})

beforeAll(async () => {
  h = await setupEphemeralDb()
  conferir = ((await h.load('../../server/lib/situacaoDoEstorno')) as any).conferirEstornos
  eventos = ((await h.load('../../server/db/repositories/billingEvents')) as any).billingEventsRepo
  m = await h.load('../../server/db/db')
  tabelas = await h.load('../../server/db/schema')
})
afterAll(() => h.cleanup())
beforeEach(async () => {
  await m.db.delete(tabelas.billingEvents)
})

describe('conferirEstornos', () => {
  it('conta cada situação, e o devolvido sai da próxima passada', async () => {
    for (const id of ['a', 'b', 'c', 'd']) await pedido(id)
    const d = deps({
      a: pagamento('DONE'),
      b: pagamento('AWAITING_CRITICAL_ACTION_AUTHORIZATION'),
      c: pagamento('PENDING'),
      d: pagamento('CANCELLED'),
    })
    expect(await conferir({ agora: Date.now(), deps: d })).toEqual({
      conferidos: 4,
      devolvidos: 1,
      aguardando: 1,
      emAndamento: 1,
      cancelados: 1,
      falhas: 0,
    })
    expect(await eventos.ler('arrependimento:d')).toMatchObject({ estado: 'nao-aplicado' })
    const segunda = deps({ b: pagamento('DONE'), c: pagamento('DONE') })
    expect(await conferir({ agora: Date.now(), deps: segunda })).toMatchObject({ conferidos: 2, devolvidos: 2 })
    expect(segunda.buscar).not.toHaveBeenCalledWith('a')
  })

  it('o que tem mais de 45 dias fica de fora; a leitura que falha conta como falha', async () => {
    await pedido('velho')
    const d = { ...deps({}), buscar: async () => Promise.reject(new Error('HTTP 503')) }
    expect(await conferir({ agora: Date.now() + 46 * 86_400_000, deps: d })).toMatchObject({ conferidos: 0, falhas: 0 })
    expect(await conferir({ agora: Date.now(), deps: d })).toMatchObject({ conferidos: 0, falhas: 1 })
    expect(await eventos.ler('arrependimento:velho')).toMatchObject({ estado: 'aplicado' })
  })

  it('12x: só é devolvido com TODAS as parcelas pagas devolvidas; a parcela em aberto não conta', async () => {
    await pedido('p1', { installment: 'ins_1' })
    const aberta = pagamento(null, { status: 'PENDING' })
    const meio = deps({ p1: pagamento('DONE'), p2: pagamento('PENDING'), p3: aberta }, ['p1', 'p2', 'p3'])
    expect(await conferir({ agora: Date.now(), deps: meio })).toMatchObject({ devolvidos: 0, emAndamento: 1 })
    const fim = deps({ p1: pagamento('DONE'), p2: pagamento(null, { status: 'REFUNDED' }), p3: aberta }, [
      'p1',
      'p2',
      'p3',
    ])
    expect(await conferir({ agora: Date.now(), deps: fim })).toMatchObject({ devolvidos: 1 })
  })
})
