// @vitest-environment jsdom
/**
 * O CONTADOR DE AO VIVO NO APARELHO (openspec `economia-de-uso`, 2.5), com RELÓGIO FALSO:
 * - o dia é o do FUSO GRAVADO, e a virada é à meia-noite dele (a captura em curso nunca é cortada);
 * - o fuso gravado só troca a cada 24 h (`decidirFuso`);
 * - as personas de 40 e 90 min não veem aviso nenhum; só os 180 min (mais os ganhos do dia) levam ao modo leve;
 * - plano pago não tem teto, o perfil protegido não soma ganhos;
 * - com a flag `minutos_ao_vivo` desligada o hook não conta, não grava e não pergunta nada ao servidor.
 */
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  aplicarSaldoDoServidor,
  CONTADOR_VAZIO,
  type ContadorDoAoVivo,
  falaEmModoLeve,
  proximaMeiaNoite,
  rolarDoDia,
  saldoDoAoVivo,
  somarNoDia,
} from '../src/core/economia/minutosAoVivo'
import { MINUTOS_AO_VIVO } from '../src/core/planos'

const SP = 'America/Sao_Paulo'
const MIN = 60_000
/** 28/11/2026 às `h:m` no horário de São Paulo (UTC-3, sem horário de verão). */
const sp = (h: number, m = 0, dia = 28) => Date.UTC(2026, 10, dia, h + 3, m)

describe('o dia e o fuso gravado', () => {
  it('soma no dia do fuso gravado e zera na meia-noite DELE, não na do aparelho', () => {
    let c = rolarDoDia(CONTADOR_VAZIO, sp(22, 0), SP)
    expect(c.dia).toBe('2026-11-28')
    c = somarNoDia(c, 4 * MIN, sp(23, 59), SP)
    expect(c.usadoMs).toBe(4 * MIN)
    // 00:01 de 29/11 em SP: dia novo, uso zerado
    c = somarNoDia(c, 2 * MIN, sp(0, 1, 29), SP)
    expect(c.dia).toBe('2026-11-29')
    expect(c.usadoMs).toBe(2 * MIN)
  })

  it('o teto renova às 0h do fuso gravado: 180 min às 23h e volta às 0h05 com o saldo cheio', () => {
    let c: ContadorDoAoVivo = { ...rolarDoDia(CONTADOR_VAZIO, sp(20, 0), SP), usadoMs: 180 * MIN }
    expect(saldoDoAoVivo(c, { semTeto: false, protegido: false }).noTeto).toBe(true)
    c = rolarDoDia(c, sp(0, 5, 29), SP)
    const s = saldoDoAoVivo(c, { semTeto: false, protegido: false })
    expect(s.noTeto).toBe(false)
    expect(s.restanteMin).toBe(MINUTOS_AO_VIVO.tetoDiaGratisMin)
  })

  it('o fuso gravado só troca a cada 24 h', () => {
    const t0 = sp(10, 0)
    let c = rolarDoDia(CONTADOR_VAZIO, t0, SP)
    expect(c.fuso).toEqual({ fuso: SP, desde: t0 })
    // viajou para Tóquio, 1 h depois: ainda vale SP
    c = rolarDoDia(c, t0 + 60 * MIN, 'Asia/Tokyo')
    expect(c.fuso.fuso).toBe(SP)
    expect(c.dia).toBe('2026-11-28')
    // 23 h 59 min depois: ainda SP
    c = rolarDoDia(c, t0 + 24 * 60 * MIN - MIN, 'Asia/Tokyo')
    expect(c.fuso.fuso).toBe(SP)
    // 24 h depois: troca, e o dia passa a ser o de Tóquio
    c = rolarDoDia(c, t0 + 24 * 60 * MIN, 'Asia/Tokyo')
    expect(c.fuso.fuso).toBe('Asia/Tokyo')
    expect(c.dia).toBe('2026-11-29')
  })

  it('o fuso do servidor vale para a conta e o saldo de ganhos só vale no dia dele', () => {
    const c0 = rolarDoDia(CONTADOR_VAZIO, sp(10, 0), 'Asia/Tokyo')
    const c = aplicarSaldoDoServidor(c0, { dia: '2026-11-28', fuso: SP, ganhosMin: 30 }, sp(10, 0))
    expect(c.fuso.fuso).toBe(SP)
    expect(saldoDoAoVivo(c, { semTeto: false, protegido: false }).tetoMin).toBe(210)
    // o ganho é de OUTRO dia (o servidor ainda não virou): não soma
    const velho = aplicarSaldoDoServidor(c, { dia: '2026-11-27', fuso: SP, ganhosMin: 60 }, sp(10, 0))
    expect(saldoDoAoVivo(velho, { semTeto: false, protegido: false }).tetoMin).toBe(180)
  })

  it('a próxima meia-noite é a do fuso (e acerta em dia de 23 ou 25 h)', () => {
    expect(proximaMeiaNoite(sp(15, 30), SP)).toBe(sp(0, 0, 29))
    // Nova York, fim do horário de verão (01/11/2026): o dia tem 25 h, e a virada continua sendo à meia-noite local
    const antes = Date.UTC(2026, 10, 1, 12, 0)
    const virada = proximaMeiaNoite(antes, 'America/New_York')
    expect(virada).toBe(Date.UTC(2026, 10, 2, 5, 0))
  })

  it('um passo gigante (aba dormindo, relógio saltando) não vira uso', () => {
    const c = somarNoDia(rolarDoDia(CONTADOR_VAZIO, sp(10, 0), SP), 6 * 60 * MIN, sp(16, 0), SP)
    expect(c.usadoMs).toBeLessThanOrEqual(5 * MIN)
  })
})

describe('o teto de 180 min', () => {
  const usando = (min: number): ContadorDoAoVivo => ({
    ...rolarDoDia(CONTADOR_VAZIO, sp(10, 0), SP),
    usadoMs: min * MIN,
  })

  it.each([40, 90, 179])('a persona de %i min não chega ao teto: nenhum modo leve', (min) => {
    const s = saldoDoAoVivo(usando(min), { semTeto: false, protegido: false })
    expect(s.noTeto).toBe(false)
    expect(s.restanteMin).toBe(180 - min)
  })

  it('180 min é o teto; os ganhos do dia o levantam; o perfil protegido não soma ganhos', () => {
    expect(saldoDoAoVivo(usando(180), { semTeto: false, protegido: false }).noTeto).toBe(true)
    const comGanho = aplicarSaldoDoServidor(usando(180), { dia: '2026-11-28', fuso: SP, ganhosMin: 30 }, sp(10, 0))
    expect(saldoDoAoVivo(comGanho, { semTeto: false, protegido: false })).toMatchObject({ noTeto: false, tetoMin: 210 })
    expect(saldoDoAoVivo(comGanho, { semTeto: false, protegido: true })).toMatchObject({ noTeto: true, tetoMin: 180 })
  })

  it('o teto dos ganhos é 60 min por dia, mesmo que o servidor mande mais', () => {
    const c = aplicarSaldoDoServidor(usando(0), { dia: '2026-11-28', fuso: SP, ganhosMin: 600 }, sp(10, 0))
    expect(saldoDoAoVivo(c, { semTeto: false, protegido: false }).tetoMin).toBe(240)
  })

  it('plano pago não tem teto', () => {
    const s = saldoDoAoVivo(usando(10_000), { semTeto: true, protegido: false })
    expect(s).toMatchObject({ semTeto: true, noTeto: false })
  })

  it('lixo no armazenamento cai no contador vazio', async () => {
    const { contadorValido } = await import('../src/core/economia/minutosAoVivo')
    expect(contadorValido('x')).toEqual(CONTADOR_VAZIO)
    expect(contadorValido({ dia: 5, usadoMs: -1, ganhosMin: 'a' })).toEqual(CONTADOR_VAZIO)
  })
})

describe('a troca é entre falas', () => {
  it('a fala que já existia no instante do teto continua traduzida; a nova cai no modo leve', () => {
    const congeladas = new Set(['a', 'b'])
    expect(falaEmModoLeve(true, congeladas, 'a')).toBe(false)
    expect(falaEmModoLeve(true, congeladas, 'c')).toBe(true)
    expect(falaEmModoLeve(false, congeladas, 'c')).toBe(false)
    expect(falaEmModoLeve(true, null, 'c')).toBe(true)
  })
})

/* ───────────────────────── o hook, com a flag, o relógio e o servidor falsos ───────────────────────── */

const mundo = vi.hoisted(() => ({
  flag: false,
  identidade: 'anonimo' as 'anonimo' | 'conta',
  plano: 'free',
  protegido: false,
  buscas: 0,
  conferencias: 0,
  saldoDoServidor: null as unknown,
}))
vi.mock('../src/lib/flags', () => ({ useFlag: () => mundo.flag }))
vi.mock('../src/lib/identidade', () => ({ estadoDeIdentidade: () => mundo.identidade }))
vi.mock('../src/lib/entitlements', () => ({ getEntitlements: () => ({ plan: mundo.plano }) }))
vi.mock('../src/lib/protecaoDoMenor', () => ({ perfilProtegido: () => mundo.protegido }))
vi.mock('../src/data/rotas/minutosAoVivo', () => ({
  buscarSaldoDeMinutos: async () => {
    mundo.buscas += 1
    return mundo.saldoDoServidor
  },
  conferirGanhosDeMinutos: async () => {
    mundo.conferencias += 1
    return mundo.saldoDoServidor
  },
}))

const { useMinutosAoVivo, PASSO_DO_CONTADOR_MS } = await import('../src/lib/minutosAoVivo/useMinutosAoVivo')
const { CHAVE_DO_CONTADOR } = await import('../src/lib/minutosAoVivo/contador')

const avancar = async (min: number) => {
  /* em passos de 1 min, para o contador somar como no navegador */
  for (let i = 0; i < min; i++) await act(async () => void (await vi.advanceTimersByTimeAsync(MIN)))
}

describe('o hook na tela de captura', () => {
  beforeEach(() => {
    localStorage.clear()
    Object.assign(mundo, {
      flag: false,
      identidade: 'anonimo',
      plano: 'free',
      protegido: false,
      buscas: 0,
      conferencias: 0,
      saldoDoServidor: null,
    })
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(sp(10, 0))
    /* o fuso do aparelho: o de SP, fixo, para a virada ser a da meia-noite de SP */
    localStorage.setItem(
      CHAVE_DO_CONTADOR,
      JSON.stringify({
        fuso: { fuso: SP, desde: sp(9, 0) },
        dia: '2026-11-28',
        usadoMs: 0,
        ganhosMin: 0,
        ganhosDia: null,
      }),
    )
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('flag desligada: não conta, não grava, não pergunta ao servidor e apaga o que sobrou', async () => {
    mundo.identidade = 'conta'
    const { result } = renderHook(() => useMinutosAoVivo(true))
    await avancar(30)
    expect(result.current).toMatchObject({ ligada: false, modoLeve: false })
    expect(localStorage.getItem(CHAVE_DO_CONTADOR)).toBeNull()
    expect(mundo.buscas + mundo.conferencias).toBe(0)
  })

  it('ligada: 40 e 90 min não mostram nada; 180 min levam ao modo leve, uma vez, sem parar a captura', async () => {
    mundo.flag = true
    const aoAtingir = vi.fn()
    const { result } = renderHook(() => useMinutosAoVivo(true, { aoAtingirOTeto: aoAtingir }))
    await avancar(40)
    expect(result.current.modoLeve).toBe(false)
    expect(Math.round(result.current.saldo!.usadoMin)).toBe(40)
    await avancar(50)
    expect(result.current.modoLeve).toBe(false)
    expect(aoAtingir).not.toHaveBeenCalled()
    await avancar(90)
    expect(result.current.modoLeve).toBe(true)
    expect(aoAtingir).toHaveBeenCalledTimes(1)
    await avancar(10)
    expect(aoAtingir).toHaveBeenCalledTimes(1)
    // continua contando (a captura nunca foi cortada)
    expect(result.current.saldo!.usadoMin).toBeGreaterThan(180)
    expect(JSON.parse(localStorage.getItem(CHAVE_DO_CONTADOR)!).usadoMs).toBeGreaterThan(180 * MIN)
  })

  it('parada ou em pausa não conta', async () => {
    mundo.flag = true
    const { result } = renderHook(() => useMinutosAoVivo(false))
    await avancar(60)
    expect(result.current.saldo!.usadoMin).toBe(0)
  })

  it('a virada da meia-noite com a captura aberta tira o modo leve sozinha', async () => {
    mundo.flag = true
    vi.setSystemTime(sp(23, 50))
    localStorage.setItem(
      CHAVE_DO_CONTADOR,
      JSON.stringify({
        fuso: { fuso: SP, desde: sp(9, 0) },
        dia: '2026-11-28',
        usadoMs: 181 * MIN,
        ganhosMin: 0,
        ganhosDia: null,
      }),
    )
    const { result } = renderHook(() => useMinutosAoVivo(true))
    expect(result.current.modoLeve).toBe(true)
    await avancar(8)
    expect(result.current.modoLeve).toBe(true)
    await avancar(5) // 00:03 de 29/11
    expect(result.current.modoLeve).toBe(false)
    expect(result.current.saldo!.usadoMin).toBeLessThan(10)
  })

  it('a virada da meia-noite com a captura PARADA também tira o modo leve', async () => {
    mundo.flag = true
    vi.setSystemTime(sp(23, 58))
    localStorage.setItem(
      CHAVE_DO_CONTADOR,
      JSON.stringify({
        fuso: { fuso: SP, desde: sp(9, 0) },
        dia: '2026-11-28',
        usadoMs: 200 * MIN,
        ganhosMin: 0,
        ganhosDia: null,
      }),
    )
    const { result } = renderHook(() => useMinutosAoVivo(false))
    expect(result.current.modoLeve).toBe(true)
    await avancar(4)
    expect(result.current.modoLeve).toBe(false)
  })

  it('o plano pago nunca entra no modo leve (o servidor diz `semTeto`)', async () => {
    mundo.flag = true
    mundo.identidade = 'conta'
    mundo.saldoDoServidor = {
      dia: '2026-11-28',
      fuso: SP,
      ganhosMin: 0,
      semTeto: true,
      protegido: false,
      ganhosAtivos: false,
      proximo: null,
    }
    localStorage.setItem(
      CHAVE_DO_CONTADOR,
      JSON.stringify({
        fuso: { fuso: SP, desde: sp(9, 0) },
        dia: '2026-11-28',
        usadoMs: 500 * MIN,
        ganhosMin: 0,
        ganhosDia: null,
      }),
    )
    const { result } = renderHook(() => useMinutosAoVivo(true))
    await act(async () => void (await vi.advanceTimersByTimeAsync(PASSO_DO_CONTADOR_MS)))
    expect(result.current.modoLeve).toBe(false)
    expect(result.current.saldo!.semTeto).toBe(true)
  })

  it('com conta e ganhos ativos: pede a conferência do dia e o ganho levanta o teto', async () => {
    mundo.flag = true
    mundo.identidade = 'conta'
    mundo.saldoDoServidor = {
      dia: '2026-11-28',
      fuso: SP,
      ganhosMin: 40,
      semTeto: false,
      protegido: false,
      ganhosAtivos: true,
      proximo: { tipo: 'rodada', faltam: 1 },
    }
    localStorage.setItem(
      CHAVE_DO_CONTADOR,
      JSON.stringify({
        fuso: { fuso: SP, desde: sp(9, 0) },
        dia: '2026-11-28',
        usadoMs: 190 * MIN,
        ganhosMin: 0,
        ganhosDia: null,
      }),
    )
    const { result } = renderHook(() => useMinutosAoVivo(false))
    await act(async () => void (await vi.advanceTimersByTimeAsync(10)))
    expect(mundo.conferencias).toBeGreaterThan(0)
    expect(result.current.modoLeve).toBe(false)
    expect(result.current.saldo!.tetoMin).toBe(220)
    expect(result.current.proximo).toEqual({ tipo: 'rodada', faltam: 1 })
  })

  it('sem conta o app não pergunta nada ao servidor', async () => {
    mundo.flag = true
    mundo.identidade = 'anonimo'
    renderHook(() => useMinutosAoVivo(true))
    await avancar(1)
    expect(mundo.buscas + mundo.conferencias).toBe(0)
  })
})
