// @vitest-environment jsdom
/** A NUVEM PAGA COM CRÉDITOS NO CLIENTE: só abre quando o servidor diz, e a tradução só perto de uma fala paga. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const direitos = vi.hoisted(() => ({ atual: {} as Record<string, unknown>, carregar: vi.fn(async () => ({})) }))
vi.mock('../src/lib/entitlements', () => ({
  getEntitlements: () => direitos.atual,
  carregarEntitlements: direitos.carregar,
}))

const dono = vi.hoisted(() => ({ atual: 'ana' }))
vi.mock('../src/lib/identidade', async (original) => ({
  ...(await original<object>()),
  donoDaIdentidade: () => dono.atual,
}))

import {
  _esquecerFalaPaga,
  cabecalhoDoNivelPago,
  creditosAbremANuvem,
  creditosAbremATraducao,
  escolherNivelDosCreditos,
  marcarFalaPaga,
  registrarCreditosEsgotados,
} from '../src/lib/nuvemPorCreditos'

beforeEach(() => {
  localStorage.clear()
  _esquecerFalaPaga()
  direitos.carregar.mockClear()
  direitos.atual = { plan: 'free', nuvemPorCreditos: true }
})

describe('nuvemPorCreditos', () => {
  it('sem o sim do servidor, nada abre e nenhum cabeçalho sai', () => {
    direitos.atual = { plan: 'free' }
    marcarFalaPaga()
    expect(creditosAbremANuvem()).toBe(false)
    expect(creditosAbremATraducao()).toBe(false)
    expect(cabecalhoDoNivelPago()).toEqual({})
  })

  it('a tradução abre por 10 minutos depois de uma fala paga', () => {
    expect(creditosAbremATraducao(1_000_000)).toBe(false)
    marcarFalaPaga(1_000_000)
    expect(creditosAbremATraducao(1_000_000 + 599_000)).toBe(true)
    expect(creditosAbremATraducao(1_000_000 + 600_000)).toBe(false)
  })

  it('o nível é a rápida até a pessoa escolher a nuance', () => {
    expect(cabecalhoDoNivelPago()).toEqual({ 'x-nivel-traducao': 'rapida' })
    escolherNivelDosCreditos('nuance')
    expect(cabecalhoDoNivelPago()).toEqual({ 'x-nivel-traducao': 'nuance' })
  })

  it('a nuance escolhida por uma conta não vale para outra no mesmo navegador', () => {
    escolherNivelDosCreditos('nuance')
    dono.atual = 'bia'
    expect(cabecalhoDoNivelPago()).toEqual({ 'x-nivel-traducao': 'rapida' })
    dono.atual = 'ana'
  })

  it('créditos esgotados relê os direitos; outra recusa não', () => {
    expect(registrarCreditosEsgotados(402, { code: 'quota_exceeded' })).toBe(false)
    expect(direitos.carregar).not.toHaveBeenCalled()
    expect(registrarCreditosEsgotados(402, { code: 'creditos_esgotados' })).toBe(true)
    expect(direitos.carregar).toHaveBeenCalledOnce()
  })
})
