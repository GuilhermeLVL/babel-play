// @vitest-environment jsdom
/**
 * OS AVISOS DE 80% E 100% DA FRANQUIA (openspec `economia-de-uso`, 2.9; `design.md` D3 e D11):
 * um por limiar e por franquia por mês, nunca entre 22h e 8h, sem preço, plano nem crédito, igual para o perfil protegido.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { avisoDevido, emSilencio } from '../src/core/economia/avisoDeFranquia'

const hora = (h: number) => new Date(2026, 10, 15, h, 0, 0)

describe('a regra: SE e QUAL aviso sai', () => {
  const ja = (...l: Array<80 | 100>) => new Set(l)
  const e = { teto: 100, horaLocal: 10, jaAvisados: ja() }

  it('80% sai uma vez; 100% sai uma vez; nada abaixo de 80%', () => {
    expect(avisoDevido({ ...e, usado: 79 })).toBeNull()
    expect(avisoDevido({ ...e, usado: 80 })).toEqual({ limiar: 80, marcar: [80] })
    expect(avisoDevido({ ...e, usado: 85, jaAvisados: ja(80) })).toBeNull()
    expect(avisoDevido({ ...e, usado: 100, jaAvisados: ja(80) })).toEqual({ limiar: 100, marcar: [80, 100] })
    expect(avisoDevido({ ...e, usado: 120, jaAvisados: ja(80, 100) })).toBeNull()
  })

  it('quem pulou de 70% para 100% recebe só o de 100% (os dois ficam marcados)', () => {
    expect(avisoDevido({ ...e, usado: 100 })).toEqual({ limiar: 100, marcar: [80, 100] })
  })

  it('sem teto (plano sem franquia, self-host) nunca avisa', () => {
    expect(avisoDevido({ ...e, teto: null, usado: 1e9 })).toBeNull()
    expect(avisoDevido({ ...e, teto: 0, usado: 5 })).toBeNull()
  })

  it.each([22, 23, 0, 3, 7])('às %ih nenhum aviso sai (silêncio das 22h às 8h)', (h) => {
    expect(emSilencio(h)).toBe(true)
    expect(avisoDevido({ ...e, usado: 100, horaLocal: h })).toBeNull()
  })

  it.each([8, 12, 21])('às %ih o aviso pode sair', (h) => {
    expect(emSilencio(h)).toBe(false)
    expect(avisoDevido({ ...e, usado: 100, horaLocal: h })).not.toBeNull()
  })
})

/* ───────────────────────── o componente e o horário ───────────────────────── */

const mundo = vi.hoisted(() => ({
  flag: true,
  uso: null as unknown,
}))
vi.mock('../src/lib/flags', () => ({ useFlag: () => mundo.flag }))
vi.mock('../src/lib/uso', async (orig) => ({
  ...(await orig<typeof import('../src/lib/uso')>()),
  carregarUso: async () => mundo.uso,
}))

const { default: AvisoDaFranquia } = await import('../src/components/views/captura/AvisoDaFranquia')
const { _esquecerAvisosDaFranquia } = await import('../src/lib/avisoDaFranquia')

const uso = (nuvem: [number, number], ia: [number, number] = [0, 1000]) => ({
  plano: 'plus',
  janela: '2026-11',
  renovaEm: new Date(2026, 11, 1).getTime(),
  chamadas: { usado: 0, teto: 100 },
  segundosDeAudio: { usado: nuvem[0], teto: nuvem[1] },
  tokensDeLlm: { usado: ia[0], teto: ia[1] },
})

describe('o componente', () => {
  beforeEach(() => {
    localStorage.clear()
    _esquecerAvisosDaFranquia()
    mundo.flag = true
    vi.useFakeTimers({ toFake: ['Date'] })
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('a 80% da nuvem, às 10h: mostra o uso, a data de renovação e o que continua, sem preço, plano nem crédito', async () => {
    vi.setSystemTime(hora(10))
    mundo.uso = uso([4 * 3600, 5 * 3600])
    render(<AvisoDaFranquia />)
    const aviso = await screen.findByTestId('aviso-da-franquia')
    expect(aviso.textContent).toMatch(/4 h/)
    expect(aviso.textContent).toMatch(/5 h/)
    expect(aviso.textContent).toMatch(/Renova em/)
    expect(aviso.textContent).toMatch(/a legenda continua no aparelho/i)
    expect(aviso.textContent).not.toMatch(/R\$|plano|crédito|assin|preço|upgrade|oferta/i)
    expect(aviso.querySelectorAll('a, button').length).toBe(1) // só o "dispensar"
  })

  it('a 100% da nuvem: diz que acabou e que dá para tocar na frase', async () => {
    vi.setSystemTime(hora(15))
    mundo.uso = uso([5 * 3600, 5 * 3600])
    render(<AvisoDaFranquia />)
    const aviso = await screen.findByTestId('aviso-da-franquia')
    expect(aviso.textContent).toMatch(/acabou/)
    expect(aviso.textContent).toMatch(/tocar numa frase/)
  })

  it('às 23h o aviso NÃO sai, e continua devido: sai quando a janela abrir (às 9h)', async () => {
    vi.setSystemTime(hora(23))
    mundo.uso = uso([5 * 3600, 5 * 3600])
    const { unmount } = render(<AvisoDaFranquia />)
    await vi.waitFor(() => expect(localStorage.getItem('babel.aviso-franquia')).not.toBeNull())
    expect(screen.queryByTestId('aviso-da-franquia')).toBeNull()
    unmount()

    vi.setSystemTime(new Date(2026, 10, 16, 9, 0, 0)) // 10 min depois já vale; aqui, 10 h depois
    render(<AvisoDaFranquia />)
    expect(await screen.findByTestId('aviso-da-franquia')).toBeTruthy()
  })

  it('um aviso só por limiar e por mês: reabrir a tela não repete; mês novo (janela nova) volta a avisar', async () => {
    vi.setSystemTime(hora(10))
    mundo.uso = uso([4 * 3600, 5 * 3600])
    const a = render(<AvisoDaFranquia />)
    expect(await screen.findByTestId('aviso-da-franquia')).toBeTruthy()
    a.unmount()

    vi.setSystemTime(hora(11)) // passou do espaço entre checagens
    _esquecerAvisosDaFranquia()
    localStorage.setItem(
      'babel.aviso-franquia',
      JSON.stringify({ janela: '2026-11', checadoEm: 0, ja: { nuvem: [80], ia: [] } }),
    )
    const b = render(<AvisoDaFranquia />)
    await waitFor(() => expect(JSON.parse(localStorage.getItem('babel.aviso-franquia')!).checadoEm).toBeGreaterThan(0))
    expect(screen.queryByTestId('aviso-da-franquia')).toBeNull()
    b.unmount()

    // mês novo: a janela da cota mudou, os avisos do mês passado ficam para trás
    vi.setSystemTime(new Date(2026, 11, 20, 10, 0, 0))
    mundo.uso = { ...uso([4 * 3600, 5 * 3600]), janela: '2026-12' }
    localStorage.setItem(
      'babel.aviso-franquia',
      JSON.stringify({ janela: '2026-11', checadoEm: 0, ja: { nuvem: [80, 100], ia: [] } }),
    )
    render(<AvisoDaFranquia />)
    expect(await screen.findByTestId('aviso-da-franquia')).toBeTruthy()
  })

  it('a franquia de IA também avisa, sem preço', async () => {
    vi.setSystemTime(hora(10))
    mundo.uso = uso([0, 5 * 3600], [900, 1000])
    render(<AvisoDaFranquia />)
    const aviso = await screen.findByTestId('aviso-da-franquia')
    expect(aviso.textContent).toMatch(/limite de IA/)
    expect(aviso.textContent).not.toMatch(/R\$|plano|crédito|preço/i)
  })

  it('flag desligada: nada na tela e nenhuma pergunta ao servidor', async () => {
    mundo.flag = false
    vi.setSystemTime(hora(10))
    mundo.uso = uso([5 * 3600, 5 * 3600])
    render(<AvisoDaFranquia />)
    await vi.advanceTimersByTimeAsync(50)
    expect(screen.queryByTestId('aviso-da-franquia')).toBeNull()
    expect(localStorage.getItem('babel.aviso-franquia')).toBeNull()
  })
})
