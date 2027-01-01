/**
 * AS REGRAS PURAS DOS CRÉDITOS DE USO (openspec `economia-de-uso`, fase 3, tarefas 4.4, 4.5 e 4.6, e change `creditos-valor-livre`): compra, bônus, débito pelo teto
 * ("nada abaixo do custo"), comprado antes da mesada, estorno do não usado em 7 dias e a chave da mesada no fuso da conta.
 */
import { describe, expect, it } from 'vitest'

import { CAMBIO_BRL_POR_USD, margemDosCreditos } from '../scripts/ia/modeloDeCusto'
import {
  bonusDoPedido,
  compraDeCreditos,
  creditosDevidos,
  diaEmSaoPaulo,
  dividirDebito,
  estornoDeHojeNaCobranca,
  estornoDoPedido,
  mesDaMesada,
  type PedidoPagoDeUso,
  premiumCompensaMais,
  recebeMesada,
} from '../src/core/economia/creditosDeUso'
import { CREDITOS_DE_USO } from '../src/core/planos'

const DIA = 86_400_000

describe('a compra de valor livre', () => {
  it('R$ 1 = 10 créditos, com o bônus da faixa em que o valor cai', () => {
    const rende = (r: number) => {
      const c = compraDeCreditos(r)
      return c && [c.valorCentavos, c.creditos, c.bonus, c.bonusPct]
    }
    expect(rende(10)).toEqual([1000, 100, 0, 0])
    expect(rende(24)).toEqual([2400, 240, 0, 0])
    expect(rende(25)).toEqual([2500, 275, 25, 10])
    expect(rende(49)).toEqual([4900, 539, 49, 10])
    expect(rende(50)).toEqual([5000, 600, 100, 20])
    expect(rende(99)).toEqual([9900, 1188, 198, 20])
    expect(rende(100)).toEqual([10_000, 1300, 300, 30])
    expect(rende(200)).toEqual([20_000, 2600, 600, 30])
  })

  it.each([9, 201, 0, -10, 10.5, 19.9, NaN, Infinity])('recusa R$ %s', (r) => {
    expect(compraDeCreditos(r)).toBeNull()
  })

  it('pagar mais nunca rende menos, e todo crédito é inteiro', () => {
    let antes = 0
    for (let r = 10; r <= 200; r++) {
      const c = compraDeCreditos(r)!
      expect(Number.isInteger(c.creditos)).toBe(true)
      expect(c.creditos).toBeGreaterThan(antes)
      antes = c.creditos
    }
  })

  it('a margem no pior caso é positiva em todo valor, e o crédito cobre o teto em dólar que ele soma', () => {
    for (let r = 10; r <= 200; r++) {
      const m = margemDosCreditos(r)
      expect(m.margemBrl).toBeGreaterThan(0)
      expect(m.liquidoBrl).toBeGreaterThan(m.creditos * CREDITOS_DE_USO.tetoUsdPorCredito * CAMBIO_BRL_POR_USD)
      expect(CREDITOS_DE_USO.tetoUsdPorCredito * CAMBIO_BRL_POR_USD).toBeGreaterThanOrEqual(m.custoBrl / m.creditos)
    }
  })
})

describe('o bônus não vira dinheiro', () => {
  const agora = 1_800_000_000_000
  const compra = (reais: number, over: Partial<PedidoPagoDeUso> = {}): PedidoPagoDeUso => {
    const c = compraDeCreditos(reais)!
    return {
      id: 'x',
      creditos: c.creditos,
      valorCentavos: c.valorCentavos,
      bonus: bonusDoPedido(c),
      paidAt: agora,
      ...over,
    }
  }

  it('sem uso volta tudo; com uso, o pago que sobrou; só o bônus sobrando, nada', () => {
    const p = compra(100)
    expect(estornoDoPedido([p], 1300, 'x', agora)).toEqual({
      ok: true,
      creditos: 1300,
      valorCentavos: 10_000,
      total: true,
    })
    expect(estornoDoPedido([p], 1000, 'x', agora)).toEqual({
      ok: true,
      creditos: 1000,
      valorCentavos: 7000,
      total: false,
    })
    expect(estornoDoPedido([p], 301, 'x', agora)).toMatchObject({ valorCentavos: 10 })
    expect(estornoDoPedido([p], 300, 'x', agora)).toEqual({ ok: false, motivo: 'nada_a_devolver' })
  })

  it('o que fica com o Frasy paga cada crédito gasto pelo preço cheio, em qualquer valor e em qualquer uso', () => {
    for (const reais of [10, 24, 25, 50, 99, 100, 200]) {
      const p = compra(reais)
      for (let usado = 0; usado <= p.creditos; usado += 7) {
        const e = estornoDoPedido([p], p.creditos - usado, 'x', agora)
        const devolvido = e.ok ? e.valorCentavos : 0
        expect(devolvido).toBeLessThanOrEqual(p.valorCentavos)
        expect(p.valorCentavos - devolvido).toBeGreaterThanOrEqual(Math.min(p.valorCentavos, usado * 10))
      }
    }
  })

  it('o pacote antigo não tem bônus: o dinheiro continua dividido por todos os créditos', () => {
    expect(bonusDoPedido({ sku: 'u330', creditos: 330, valorCentavos: 2990 })).toBe(0)
    expect(bonusDoPedido({ sku: 'livre-10', creditos: 1300, valorCentavos: 10_000 })).toBe(300)
  })
})

describe('o aviso do Premium', () => {
  const ver = (valorCentavos: number, precoDoPlanoCentavos: number | null) =>
    premiumCompensaMais({ valorCentavos, precoDoPlanoCentavos, precoDoPremiumCentavos: 1990 })
  it('sempre para quem não tem plano; para o plano mais barato, quando a compra já custa a mensalidade', () => {
    expect(ver(1000, null)).toBe(true)
    expect(ver(1000, 990)).toBe(false)
    expect(ver(2000, 990)).toBe(true)
  })
  it('nunca para quem está no Premium ou acima', () => {
    expect(ver(20_000, 1990)).toBe(false)
    expect(ver(20_000, 3990)).toBe(false)
  })
})

describe('débito', () => {
  it('o teto do acumulado: 6 s não custam um crédito inteiro, e 60 s de rápida custam um', () => {
    expect(creditosDevidos('rapida', 0, 6, 0)).toBe(1) // o primeiro trecho abre o crédito
    expect(creditosDevidos('rapida', 6, 6, 1)).toBe(0) // o seguinte cabe no mesmo
    expect(creditosDevidos('rapida', 54, 6, 1)).toBe(0)
    expect(creditosDevidos('rapida', 60, 6, 1)).toBe(1) // passou de 1 min: o segundo
  })

  it('nuance e polimento custam o dobro e o quádruplo por minuto', () => {
    expect(creditosDevidos('nuance', 0, 60, 0)).toBe(2)
    expect(creditosDevidos('polimento', 0, 60, 0)).toBe(4)
    expect(CREDITOS_DE_USO.creditosPorMinuto).toEqual({ rapida: 1, nuance: 2, polimento: 4 })
  })

  it('nunca cobra abaixo do custo: o crédito cobrado cobre o consumo acumulado', () => {
    for (const nivel of ['rapida', 'nuance', 'polimento'] as const) {
      let seg = 0
      let cobrado = 0
      for (let i = 0; i < 200; i++) {
        cobrado += creditosDevidos(nivel, seg, 7, cobrado)
        seg += 7
        expect(cobrado * (60 / CREDITOS_DE_USO.creditosPorMinuto[nivel])).toBeGreaterThanOrEqual(seg)
      }
    }
  })

  it('o comprado sai antes da mesada; sem saldo somado, recusa', () => {
    expect(dividirDebito(10, 30, 60)).toEqual({ comprado: 10, mesada: 0 })
    expect(dividirDebito(40, 30, 60)).toEqual({ comprado: 30, mesada: 10 })
    expect(dividirDebito(91, 30, 60)).toBeNull()
    expect(dividirDebito(0, 0, 0)).toEqual({ comprado: 0, mesada: 0 })
  })
})

describe('estorno do não usado', () => {
  const agora = 1_800_000_000_000
  const p1 = { id: 'a', creditos: 60, valorCentavos: 690, paidAt: agora - 3 * DIA }
  const p2 = { id: 'b', creditos: 150, valorCentavos: 1490, paidAt: agora - 1 * DIA }

  it('sem uso: devolve o pedido inteiro, com o dinheiro todo', () => {
    expect(estornoDoPedido([p1], 60, 'a', agora)).toEqual({ ok: true, creditos: 60, valorCentavos: 690, total: true })
  })

  it('usou parte: devolve só o que sobra, com o dinheiro proporcional (para baixo)', () => {
    expect(estornoDoPedido([p1], 45, 'a', agora)).toEqual({ ok: true, creditos: 45, valorCentavos: 517, total: false })
  })

  it('o consumo é lido como FIFO: o pedido mais novo é o último a ser gasto', () => {
    // Saldo comprado 160 = o pedido novo (150) intacto + 10 do antigo.
    expect(estornoDoPedido([p1, p2], 160, 'a', agora)).toMatchObject({ ok: true, creditos: 10 })
    expect(estornoDoPedido([p1, p2], 160, 'b', agora)).toMatchObject({ ok: true, creditos: 150, total: true })
    // Saldo 100: o antigo já se foi todo e o novo perdeu 50.
    expect(estornoDoPedido([p1, p2], 100, 'a', agora)).toEqual({ ok: false, motivo: 'nada_a_devolver' })
    expect(estornoDoPedido([p1, p2], 100, 'b', agora)).toMatchObject({ ok: true, creditos: 100, total: false })
  })

  it('depois de 7 dias da compra o saldo continua e o estorno é recusado; no dia 7 ainda vale', () => {
    expect(estornoDoPedido([{ ...p1, paidAt: agora - 7 * DIA }], 60, 'a', agora).ok).toBe(true)
    expect(estornoDoPedido([{ ...p1, paidAt: agora - 7 * DIA - 1 }], 60, 'a', agora)).toEqual({
      ok: false,
      motivo: 'fora_do_prazo',
    })
  })

  it('pedido desconhecido ou todo gasto', () => {
    expect(estornoDoPedido([p1], 60, 'zzz', agora)).toEqual({ ok: false, motivo: 'desconhecido' })
    expect(estornoDoPedido([p1], 0, 'a', agora)).toEqual({ ok: false, motivo: 'nada_a_devolver' })
  })
})

describe('mesada', () => {
  it('o mês é o do fuso GRAVADO da conta, não o do servidor (virada de mês em UTC)', () => {
    // 1º/12 02:00 UTC ainda é 30/11 em São Paulo.
    const t = Date.UTC(2026, 11, 1, 2, 0, 0)
    expect(mesDaMesada(t, 'America/Sao_Paulo')).toBe('2026-11')
    expect(mesDaMesada(t, 'UTC')).toBe('2026-12')
    expect(mesDaMesada(t, 'fuso/invalido')).toBe('2026-12')
  })

  it('só o Plus adulto pagante recebe', () => {
    expect(recebeMesada({ plano: 'plus', emTeste: false, adulto: true })).toBe(true)
    expect(recebeMesada({ plano: 'plus', emTeste: true, adulto: true })).toBe(false)
    expect(recebeMesada({ plano: 'plus', emTeste: false, adulto: false })).toBe(false)
    expect(recebeMesada({ plano: 'essencial', emTeste: false, adulto: true })).toBe(false)
    expect(recebeMesada({ plano: 'familia', emTeste: false, adulto: true })).toBe(false)
    expect(CREDITOS_DE_USO.mesadaPlus).toBe(60)
  })
})

describe('limite de estornos por cobrança por dia (Asaas)', () => {
  // 2026-12-14 02:30 UTC = 23:30 de 13/12 em São Paulo
  const agora = Date.UTC(2026, 11, 14, 2, 30)
  it('o dia é o de São Paulo, não o UTC', () => {
    expect(diaEmSaoPaulo(agora)).toBe('2026-12-13')
  })
  it('conta só estorno não cancelado criado no dia', () => {
    expect(estornoDeHojeNaCobranca([{ status: 'PENDING', dateCreated: '2026-12-13 20:00:00' }], agora)).toBe(true)
    expect(estornoDeHojeNaCobranca([{ status: 'DONE', dateCreated: '2026-12-13' }], agora)).toBe(true)
    expect(estornoDeHojeNaCobranca([{ status: 'CANCELLED', dateCreated: '2026-12-13' }], agora)).toBe(false)
    expect(estornoDeHojeNaCobranca([{ status: 'DONE', dateCreated: '2026-12-12 23:59:59' }], agora)).toBe(false)
    expect(estornoDeHojeNaCobranca(null, agora)).toBe(false)
    expect(estornoDeHojeNaCobranca([], agora)).toBe(false)
  })
})
