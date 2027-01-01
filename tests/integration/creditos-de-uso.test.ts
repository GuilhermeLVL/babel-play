/**
 * OS CRÉDITOS DE USO NO SERVIDOR (openspec `economia-de-uso`, fase 3, tarefas 4.2 a 4.7), contra o banco de verdade (PGlite):
 *
 *  - o webhook credita UMA vez, pelo id do pedido e conferindo o valor; R$ 14,90 de crédito nunca concede plano;
 *  - estorno/chargeback devolvem o que o pedido concedeu (evento inverso, idempotente);
 *  - o débito acumula segundos por nível, cobra pelo teto, gasta o comprado antes da mesada e nunca deixa o saldo negativo;
 *  - a mesada é uma por mês; o estorno do não usado respeita os 7 dias e o consumo (FIFO).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { asUserId } from '../../server/lib/authContext'
import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'

let h: EphemeralDb
let aplicarEvento: any
let repo: any
let ent: any

const DIA = 86_400_000

/** O pagamento como a API o devolve (`GET /payments/{id}`), por id. */
const api =
  (pagamentos: Record<string, Record<string, unknown>>) =>
  async (id: string): Promise<any> =>
    pagamentos[id] ?? null

async function pedido(u: string, sku: string, creditos: number, valorCentavos: number, pay: string) {
  return repo.criarPedido(asUserId(u), { sku, creditos, valorCentavos, forma: 'pix', providerPaymentId: pay })
}

const recebido = (u: string, pay: string, valor: number) => ({
  id: `evt_${pay}`,
  event: 'PAYMENT_RECEIVED',
  payment: { id: pay, externalReference: u, value: valor },
})

const verdade = (u: string, pay: string, valor: number, status = 'RECEIVED') =>
  api({ [pay]: { id: pay, status, value: valor, externalReference: u } })

beforeAll(async () => {
  h = await setupEphemeralDb()
  process.env.AUTH_REQUIRED = '1'
  process.env.ASAAS_API_KEY = ''
  ;({ aplicarEvento } = (await h.load('../../server/lib/billingEventos')) as any)
  ;({ usoCreditosRepo: repo } = (await h.load('../../server/db/repositories/usoCreditos')) as any)
  ent = (await h.load('../../server/lib/entitlements')) as any
})
afterAll(async () => {
  delete process.env.AUTH_REQUIRED
  await h.cleanup()
})

describe('webhook de créditos de uso', () => {
  it('credita uma vez só, mesmo com o evento repetido', async () => {
    const u = asUserId('cu-web')
    await pedido(u, 'u60', 60, 690, 'pay_cu_web')
    const ev = recebido(u, 'pay_cu_web', 6.9)
    const r1 = await aplicarEvento(ev, 'req', verdade(u, 'pay_cu_web', 6.9))
    expect(r1.estado).toBe('aplicado')
    expect((await repo.saldo(u)).total).toBe(60)
    const r2 = await aplicarEvento({ ...ev, id: 'evt_outro' }, 'req', verdade(u, 'pay_cu_web', 6.9))
    expect(r2.estado).toBe('aplicado')
    expect((await repo.saldo(u)).total).toBe(60)
  })

  it('valor diferente do pedido não credita e vai para a fila', async () => {
    const u = asUserId('cu-valor')
    await pedido(u, 'u60', 60, 690, 'pay_cu_valor')
    const r = await aplicarEvento(recebido(u, 'pay_cu_valor', 1), 'req', verdade(u, 'pay_cu_valor', 1))
    expect(r.estado).toBe('nao-aplicado')
    expect((await repo.saldo(u)).total).toBe(0)
  })

  it('R$ 14,90 de crédito não concede o plano que custa R$ 14,90: a identificação é pelo pedido', async () => {
    const u = asUserId('cu-plano')
    await pedido(u, 'u150', 150, 1490, 'pay_cu_plano')
    const r = await aplicarEvento(recebido(u, 'pay_cu_plano', 14.9), 'req', verdade(u, 'pay_cu_plano', 14.9))
    expect(r.estado).toBe('aplicado')
    expect((await repo.saldo(u)).total).toBe(150)
    expect(await ent.getPlanForUser(u)).toBe('free')
  })

  it('R$ 149 de crédito (o preço do Plus anual) credita com o bônus e não concede plano nenhum', async () => {
    const u = asUserId('cu-anual')
    await pedido(u, 'livre-10', 1937, 14_900, 'pay_cu_anual')
    const r = await aplicarEvento(recebido(u, 'pay_cu_anual', 149), 'req', verdade(u, 'pay_cu_anual', 149))
    expect(r.estado).toBe('aplicado')
    expect((await repo.saldo(u)).total).toBe(1937)
    expect(await ent.getPlanForUser(u)).toBe('free')
  })

  it('valor livre: o estorno devolve o pago que sobrou e tira o bônus junto; só o bônus não tem devolução', async () => {
    const u = asUserId('cu-livre')
    const p = await pedido(u, 'livre-10', 1300, 10_000, 'pay_cu_livre')
    await repo.confirmarPedido('pay_cu_livre', 10_000)
    await repo.debitarConsumo(u, { spendId: 'livre-1', nivel: 'rapida', segundos: 300 * 60 })
    expect(await repo.reservarEstorno(u, p.id)).toEqual({ ok: true, creditos: 1000, valorCentavos: 7000, total: false })
    expect((await repo.saldo(u)).total).toBe(0)

    const v = asUserId('cu-livre-2')
    const q = await pedido(v, 'livre-10', 1300, 10_000, 'pay_cu_livre_2')
    await repo.confirmarPedido('pay_cu_livre_2', 10_000)
    await repo.debitarConsumo(v, { spendId: 'livre-2', nivel: 'nuance', segundos: 500 * 60 })
    expect(await repo.reservarEstorno(v, q.id)).toEqual({ ok: false, motivo: 'nada_a_devolver' })
    expect((await repo.saldo(v)).total).toBe(300)
  })

  it('estorno do provedor devolve o que o pedido concedeu, uma vez, e o gasto não deixa o saldo negativo na tela', async () => {
    const u = asUserId('cu-estorno')
    await pedido(u, 'u60', 60, 690, 'pay_cu_est')
    await aplicarEvento(recebido(u, 'pay_cu_est', 6.9), 'req', verdade(u, 'pay_cu_est', 6.9))
    await repo.debitarConsumo(u, { spendId: 's1', nivel: 'rapida', segundos: 600 })
    const ev = { id: 'evt_est', event: 'PAYMENT_REFUNDED', payment: { id: 'pay_cu_est', externalReference: u } }
    const ref = verdade(u, 'pay_cu_est', 6.9, 'REFUNDED')
    expect((await aplicarEvento(ev, 'req', ref)).estado).toBe('aplicado')
    expect((await aplicarEvento({ ...ev, id: 'evt_est2' }, 'req', ref)).estado).toBe('aplicado')
    expect((await repo.saldo(u)).total).toBe(0)
    const extrato = await repo.extrato(u, 50)
    expect(extrato.filter((e: any) => e.tipo === 'estorno')).toHaveLength(1)
  })
})

describe('débito de consumo', () => {
  async function comSaldo(u: string, comprado: number, pay: string) {
    await pedido(u, 'u60', comprado, 690, pay)
    await repo.confirmarPedido(pay, 690)
  }

  it('acumula os segundos por nível e cobra pelo teto, nunca abaixo do custo', async () => {
    const u = asUserId('cu-acum')
    await comSaldo(u, 60, 'pay_cu_acum')
    // 10 falas de 6 s de rápida = 60 s = 1 crédito (e não 10).
    for (let i = 0; i < 10; i++) await repo.debitarConsumo(u, { spendId: `r${i}`, nivel: 'rapida', segundos: 6 })
    expect((await repo.saldo(u)).total).toBe(59)
    // 30 s de nuance = 1 crédito (2 por minuto); mais 30 s = o segundo.
    await repo.debitarConsumo(u, { spendId: 'n1', nivel: 'nuance', segundos: 30 })
    expect((await repo.saldo(u)).total).toBe(58)
    await repo.debitarConsumo(u, { spendId: 'n2', nivel: 'nuance', segundos: 30 })
    expect((await repo.saldo(u)).total).toBe(57)
    // Polimento: 15 s = 1 crédito (4 por minuto).
    await repo.debitarConsumo(u, { spendId: 'p1', nivel: 'polimento', segundos: 15 })
    expect((await repo.saldo(u)).total).toBe(56)
  })

  it('é idempotente por spendId e a devolução volta tudo, uma vez', async () => {
    const u = asUserId('cu-idem')
    await comSaldo(u, 60, 'pay_cu_idem')
    const a = await repo.debitarConsumo(u, { spendId: 'x', nivel: 'nuance', segundos: 60 })
    const b = await repo.debitarConsumo(u, { spendId: 'x', nivel: 'nuance', segundos: 60 })
    expect(a.estado).toBe('ok')
    expect(b.estado).toBe('ja-lancado')
    expect((await repo.saldo(u)).total).toBe(58)
    expect(await repo.devolverConsumo(u, 'x')).toBe(true)
    expect(await repo.devolverConsumo(u, 'x')).toBe(false)
    expect((await repo.saldo(u)).total).toBe(60)
    // Depois da devolução os segundos também voltam: 60 s de nuance custam de novo 2.
    await repo.debitarConsumo(u, { spendId: 'y', nivel: 'nuance', segundos: 60 })
    expect((await repo.saldo(u)).total).toBe(58)
  })

  it('o comprado sai antes da mesada', async () => {
    const u = asUserId('cu-ordem')
    await comSaldo(u, 60, 'pay_cu_ordem')
    await repo.lancarMesada(u, '2026-11', 60)
    const r = await repo.debitarConsumo(u, { spendId: 'o1', nivel: 'polimento', segundos: 60 * 20 })
    expect(r).toMatchObject({ estado: 'ok', creditos: 80, comprado: 60, mesada: 20 })
    expect(await repo.saldo(u)).toMatchObject({ comprado: 0, mesada: 40, total: 40 })
  })

  it('recusa sem saldo, sem gravar nada, e dois gastos simultâneos não passam do saldo', async () => {
    const u = asUserId('cu-corrida')
    await comSaldo(u, 60, 'pay_cu_corrida')
    const rs = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        repo.debitarConsumo(u, { spendId: `c${i}`, nivel: 'polimento', segundos: 60 * 10 }),
      ),
    )
    // 40 créditos cada: só um cabe em 60.
    expect(rs.filter((r: any) => r.estado === 'ok')).toHaveLength(1)
    expect(rs.filter((r: any) => r.estado === 'sem-saldo')).toHaveLength(7)
    expect((await repo.saldo(u)).total).toBe(20)
  })
})

describe('mesada e estorno do não usado', () => {
  it('a mesada é uma por mês', async () => {
    const u = asUserId('cu-mesada')
    expect(await repo.lancarMesada(u, '2026-11', 60)).toBe(true)
    expect(await repo.lancarMesada(u, '2026-11', 60)).toBe(false)
    expect(await repo.lancarMesada(u, '2026-12', 60)).toBe(true)
    expect(await repo.saldo(u)).toMatchObject({ mesada: 120, comprado: 0 })
  })

  it('o estorno é calculado sob a trava, sobre o saldo daquele instante: só o não usado volta', async () => {
    const u = asUserId('cu-reg')
    await pedido(u, 'u60', 60, 690, 'pay_cu_reg')
    const c = await repo.confirmarPedido('pay_cu_reg', 690)
    expect(c.estado).toBe('confirmado')
    // 600 s de rápida = 10 créditos usados: devolve 50, e o dinheiro é proporcional.
    await repo.debitarConsumo(u, { spendId: 'reg1', nivel: 'rapida', segundos: 600 })
    const e = await repo.reservarEstorno(u, c.pedido.id)
    expect(e).toEqual({ ok: true, creditos: 50, valorCentavos: 575, total: false })
    expect((await repo.saldo(u)).total).toBe(0)
    expect((await repo.pedidosPagos(u)).map((p: any) => p.id)).toEqual([])
    // Não dá para pedir de novo.
    expect(await repo.reservarEstorno(u, c.pedido.id)).toEqual({ ok: false, motivo: 'desconhecido' })
  })

  it('o provedor recusou: a compensação devolve o saldo, o pedido volta a pago e uma nova tentativa funciona', async () => {
    const u = asUserId('cu-comp')
    await pedido(u, 'u60', 60, 690, 'pay_cu_comp')
    const c = await repo.confirmarPedido('pay_cu_comp', 690)
    expect((await repo.reservarEstorno(u, c.pedido.id)).ok).toBe(true)
    expect((await repo.saldo(u)).total).toBe(0)
    await repo.desfazerEstorno(u, c.pedido.id)
    expect((await repo.saldo(u)).total).toBe(60)
    expect((await repo.pedidosPagos(u)).map((p: any) => p.id)).toEqual([c.pedido.id])
    const outra = await repo.reservarEstorno(u, c.pedido.id)
    expect(outra).toMatchObject({ ok: true, creditos: 60, total: true })
    expect((await repo.saldo(u)).total).toBe(0)
  })

  it('dois estornos simultâneos do mesmo pedido: só um vale', async () => {
    const u = asUserId('cu-dupla')
    await pedido(u, 'u60', 60, 690, 'pay_cu_dupla')
    const c = await repo.confirmarPedido('pay_cu_dupla', 690)
    const rs = await Promise.allSettled([repo.reservarEstorno(u, c.pedido.id), repo.reservarEstorno(u, c.pedido.id)])
    const validos = rs.filter((r) => r.status === 'fulfilled' && (r.value as any).ok === true)
    expect(validos).toHaveLength(1)
    expect((await repo.saldo(u)).total).toBe(0)
  })

  it('o id do gasto com curinga de LIKE não casa com o gasto de outro id', async () => {
    const u = asUserId('cu-curinga')
    await pedido(u, 'u60', 60, 690, 'pay_cu_curinga')
    await repo.confirmarPedido('pay_cu_curinga', 690)
    await repo.debitarConsumo(u, { spendId: 'abc', nivel: 'rapida', segundos: 60 })
    const r = await repo.debitarConsumo(u, { spendId: '%', nivel: 'rapida', segundos: 60 })
    expect(r.estado).toBe('ok')
    expect((await repo.saldo(u)).total).toBe(58)
  })

  it('o pedido de outra conta não é achado (posse por user_id)', async () => {
    const dono = asUserId('cu-dono')
    const p = await pedido(dono, 'u60', 60, 690, 'pay_cu_dono')
    expect(await repo.pedidoDaConta(asUserId('cu-outro'), p.id)).toBeNull()
    expect((await repo.pedidoDaConta(dono, p.id))?.id).toBe(p.id)
  })

  it('o prazo de 7 dias vale para a compra confirmada (relógio do core)', async () => {
    const { estornoDoPedido } = await import('../../src/core/economia/creditosDeUso')
    const agora = Date.now()
    const pagos = [{ id: 'a', creditos: 60, valorCentavos: 690, paidAt: agora - 8 * DIA }]
    expect(estornoDoPedido(pagos, 60, 'a', agora)).toEqual({ ok: false, motivo: 'fora_do_prazo' })
  })
})
