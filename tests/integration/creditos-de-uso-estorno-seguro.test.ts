/**
 * O ESTORNO DOS CRÉDITOS DE USO SEM DESFAZER O DO PROVEDOR E SEM DECIDIR POR STATUS VELHO (revisão de segurança da onda A,
 * 29/11/2026, achados 3 e 4). Banco de verdade (PGlite).
 *
 * 1. A compensação do estorno pedido pela pessoa (`desfazerEstorno`) nunca desfaz o estorno/chargeback do PROVEDOR: as duas
 *    origens têm chaves próprias, e a marca do provedor trava a volta a `pago`.
 * 2. O serviço reconsulta o Asaas antes de compensar: REFUNDED (o dinheiro saiu) e CHARGEBACK não compensam.
 * 3. `devolverPedidoDoProvedor` e `confirmarPedido` decidem pelo status RELIDO na transação, não pelo lido antes dela.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { asUserId } from '../../server/lib/authContext'
import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'

const asaas = vi.hoisted(() => ({
  estornarCobranca: vi.fn(async (..._a: unknown[]) => {}),
  buscarPagamento: vi.fn(async (_id: string): Promise<any> => null),
}))
vi.mock('../../server/lib/asaas', async (original) => ({
  ...(await original<typeof import('../../server/lib/asaas')>()),
  asaasConfigurado: () => true,
  estornarCobranca: asaas.estornarCobranca,
  buscarPagamento: asaas.buscarPagamento,
}))

let h: EphemeralDb
let repo: any
let servico: any

async function pago(u: string, pay: string, creditos = 60) {
  await repo.criarPedido(asUserId(u), {
    sku: 'u60',
    creditos,
    valorCentavos: 690,
    forma: 'pix',
    providerPaymentId: pay,
  })
  const c = await repo.confirmarPedido(pay, 690)
  expect(c.estado).toBe('confirmado')
  return c.pedido.id as string
}
const status = async (u: string, id: string) => (await repo.pedidoDaConta(asUserId(u), id))?.status

beforeAll(async () => {
  h = await setupEphemeralDb()
  process.env.AUTH_REQUIRED = '1'
  ;({ usoCreditosRepo: repo } = await h.load<any>('../../server/db/repositories/usoCreditos'))
  servico = await h.load('../../server/lib/creditosDeUso')
})
afterAll(async () => {
  delete process.env.AUTH_REQUIRED
  await h.cleanup()
})
afterEach(() => {
  vi.restoreAllMocks()
  asaas.estornarCobranca.mockReset()
  asaas.buscarPagamento.mockReset()
})

describe('a compensação nunca desfaz o estorno do provedor', () => {
  it('estorno do provedor registrado: desfazerEstorno não restaura o pedido nem o saldo', async () => {
    const u = 'seg-prov-1'
    const id = await pago(u, 'pay_seg_prov_1')
    expect(await repo.devolverPedidoDoProvedor('pay_seg_prov_1')).toBe('aplicado')
    expect((await repo.saldo(asUserId(u))).total).toBe(0)
    await repo.desfazerEstorno(asUserId(u), id)
    expect(await status(u, id)).toBe('estornado')
    expect((await repo.saldo(asUserId(u))).total).toBe(0)
  })

  it('o provedor estornou DEPOIS da reserva da pessoa: a compensação não devolve o pedido a pago', async () => {
    const u = 'seg-prov-2'
    const id = await pago(u, 'pay_seg_prov_2')
    expect((await repo.reservarEstorno(asUserId(u), id)).ok).toBe(true)
    // O webhook do REFUNDED (ou um chargeback) chega enquanto a chamada ao Asaas ainda não respondeu.
    expect(await repo.devolverPedidoDoProvedor('pay_seg_prov_2')).toBe('aplicado')
    await repo.desfazerEstorno(asUserId(u), id)
    expect(await status(u, id)).toBe('estornado')
    expect((await repo.saldo(asUserId(u))).total).toBe(0)
    // A marca do provedor não aparece no extrato.
    expect((await repo.extrato(asUserId(u), 50)).map((e: any) => e.tipo)).toEqual(['estorno', 'compra'])
  })

  it('sem nada do provedor, a compensação da pessoa continua funcionando (e a nova tentativa também)', async () => {
    const u = 'seg-prov-3'
    const id = await pago(u, 'pay_seg_prov_3')
    expect((await repo.reservarEstorno(asUserId(u), id)).ok).toBe(true)
    await repo.desfazerEstorno(asUserId(u), id)
    expect(await status(u, id)).toBe('pago')
    expect((await repo.saldo(asUserId(u))).total).toBe(60)
    expect((await repo.reservarEstorno(asUserId(u), id)).ok).toBe(true)
  })
})

describe('o serviço reconsulta o Asaas antes de compensar', () => {
  it('a chamada de estorno falhou mas o Asaas diz REFUNDED: não compensa (o dinheiro saiu)', async () => {
    const u = 'seg-srv-1'
    const id = await pago(u, 'pay_seg_srv_1')
    asaas.estornarCobranca.mockRejectedValueOnce(new Error('timeout'))
    asaas.buscarPagamento.mockResolvedValueOnce({ id: 'pay_seg_srv_1', status: 'REFUNDED', value: 6.9 })
    const r = await servico.estornarNaoUsado(asUserId(u), id)
    expect(r).toMatchObject({ ok: true, creditos: 60 })
    expect(await status(u, id)).toBe('estornado')
    expect((await repo.saldo(asUserId(u))).total).toBe(0)
  })

  it('CHARGEBACK no Asaas: não compensa e fica em análise', async () => {
    const u = 'seg-srv-2'
    const id = await pago(u, 'pay_seg_srv_2')
    asaas.estornarCobranca.mockRejectedValueOnce(new Error('HTTP 400'))
    asaas.buscarPagamento.mockResolvedValueOnce({ id: 'pay_seg_srv_2', status: 'CHARGEBACK_REQUESTED', value: 6.9 })
    const r = await servico.estornarNaoUsado(asUserId(u), id)
    expect(r).toEqual({ ok: false, motivo: 'em_analise' })
    expect(await status(u, id)).toBe('estornado')
    expect((await repo.saldo(asUserId(u))).total).toBe(0)
  })

  it('a releitura falhou: não compensa (na dúvida o dinheiro não sai duas vezes)', async () => {
    const u = 'seg-srv-3'
    const id = await pago(u, 'pay_seg_srv_3')
    asaas.estornarCobranca.mockRejectedValueOnce(new Error('HTTP 500'))
    asaas.buscarPagamento.mockRejectedValueOnce(new Error('rede'))
    expect(await servico.estornarNaoUsado(asUserId(u), id)).toEqual({ ok: false, motivo: 'em_analise' })
    expect(await status(u, id)).toBe('estornado')
  })

  it('o Asaas confirma que o pagamento segue recebido e sem estorno: compensa', async () => {
    const u = 'seg-srv-4'
    const id = await pago(u, 'pay_seg_srv_4')
    asaas.estornarCobranca.mockRejectedValueOnce(new Error('HTTP 400: saldo insuficiente'))
    asaas.buscarPagamento.mockResolvedValueOnce({ id: 'pay_seg_srv_4', status: 'RECEIVED', value: 6.9 })
    expect(await servico.estornarNaoUsado(asUserId(u), id)).toEqual({ ok: false, motivo: 'provedor_recusou' })
    expect(await status(u, id)).toBe('pago')
    expect((await repo.saldo(asUserId(u))).total).toBe(60)
  })

  it('recebido mas com um estorno parcial listado: não compensa', async () => {
    const u = 'seg-srv-5'
    const id = await pago(u, 'pay_seg_srv_5')
    asaas.estornarCobranca.mockRejectedValueOnce(new Error('timeout'))
    asaas.buscarPagamento.mockResolvedValueOnce({
      id: 'pay_seg_srv_5',
      status: 'RECEIVED',
      value: 6.9,
      refunds: [{ status: 'DONE', value: 6.9 }],
    })
    expect((await servico.estornarNaoUsado(asUserId(u), id)).ok).toBe(true)
    expect(await status(u, id)).toBe('estornado')
  })
})

describe('a decisão lê o status dentro da transação', () => {
  it('devolverPedidoDoProvedor com leitura velha (pendente) e o pedido já pago: estorna o que foi creditado', async () => {
    const u = 'seg-toctou-1'
    await pago(u, 'pay_seg_toctou_1')
    const real = await repo.pedidoPorPagamento('pay_seg_toctou_1')
    vi.spyOn(repo, 'pedidoPorPagamento').mockResolvedValueOnce({ ...real, status: 'pendente', paidAt: null })
    await repo.devolverPedidoDoProvedor('pay_seg_toctou_1')
    expect(await status(u, real.id)).toBe('estornado')
    expect((await repo.saldo(asUserId(u))).total).toBe(0)
  })

  it('confirmarPedido com leitura velha (pendente) e o pedido já cancelado pelo provedor: não diz que confirmou', async () => {
    const u = 'seg-toctou-2'
    await repo.criarPedido(asUserId(u), {
      sku: 'u60',
      creditos: 60,
      valorCentavos: 690,
      forma: 'pix',
      providerPaymentId: 'pay_seg_toctou_2',
    })
    const velho = await repo.pedidoPorPagamento('pay_seg_toctou_2')
    expect(await repo.devolverPedidoDoProvedor('pay_seg_toctou_2')).toBe('aplicado')
    vi.spyOn(repo, 'pedidoPorPagamento').mockResolvedValueOnce(velho)
    const r = await repo.confirmarPedido('pay_seg_toctou_2', 690)
    expect(r.estado).toBe('nao-pendente')
    expect((await repo.saldo(asUserId(u))).total).toBe(0)
  })
})
