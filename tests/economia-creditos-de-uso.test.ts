/**
 * AS REGRAS PURAS DOS CRÉDITOS DE USO (openspec `economia-de-uso`, fase 3, tarefas 4.2, 4.4, 4.5 e 4.6): pacotes, débito pelo teto
 * ("nada abaixo do custo"), comprado antes da mesada, estorno do não usado em 7 dias e a chave da mesada no fuso da conta.
 */
import { describe, expect, it } from 'vitest'

import {
  creditosDevidos,
  diaEmSaoPaulo,
  dividirDebito,
  estornoDeHojeNaCobranca,
  estornoDoPedido,
  mesDaMesada,
  pacoteDeUso,
  PACOTES_DE_USO,
  recebeMesada,
} from '../src/core/economia/creditosDeUso'
import { CREDITOS_DE_USO } from '../src/core/planos'

const DIA = 86_400_000

describe('pacotes', () => {
  it('são os três da D7, em centavos, e 0 centavo se perde por crédito', () => {
    expect(PACOTES_DE_USO.map((p) => [p.sku, p.creditos, p.precoCentavos])).toEqual([
      ['u60', 60, 690],
      ['u150', 150, 1490],
      ['u330', 330, 2990],
    ])
    expect(pacoteDeUso('u150')?.creditos).toBe(150)
    // O catálogo de enfeite (c100...) não vende crédito de uso.
    expect(pacoteDeUso('c100')).toBeUndefined()
  })

  it('o preço por crédito de cada pacote cobre o custo medido pior caso (R$ 0,0054 a 0,0032) com folga', () => {
    for (const p of PACOTES_DE_USO) expect(p.precoCentavos / 100 / p.creditos).toBeGreaterThan(0.0054 * 10)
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
