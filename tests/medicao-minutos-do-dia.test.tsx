// @vitest-environment jsdom
/**
 * A MEDIÇÃO DO AO VIVO NO APARELHO (openspec `economia-de-uso`, 1.1; `src/lib/medicao/`). Com a flag `medicao_de_uso`
 * DESLIGADA nada roda: nada é contado no `localStorage` e nenhum relato sai. Ligada, soma o tempo do dia local e manda só os
 * dias que já acabaram, com só a data, os minutos e o aparelho.
 */
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  CHAVE_DOS_MINUTOS,
  diaLocal,
  esquecerDia,
  relatosPendentes,
  somarAoVivo,
} from '../src/lib/medicao/minutosDoDia'

const mundo = vi.hoisted(() => ({ flag: false, enviados: [] as unknown[] }))
vi.mock('../src/lib/flags', () => ({ useFlag: () => mundo.flag }))
vi.mock('../src/data/rotas/medicaoDeUso', () => ({
  enviarRelatoDoDia: async (r: unknown) => (mundo.enviados.push(r), 'enviado'),
}))

const { useMedicaoDoAoVivo, PASSO_MS } = await import('../src/lib/medicao/useMedicaoDoAoVivo')

const d = (s: string) => new Date(`${s}T12:00:00`)

beforeEach(() => {
  localStorage.clear()
  mundo.flag = false
  mundo.enviados = []
})
afterEach(() => {
  vi.useRealTimers()
})

describe('os minutos do dia no armazenamento', () => {
  it('soma por dia local e só o dia que acabou vira relato', () => {
    somarAoVivo(20 * 60_000, d('2026-11-27'), localStorage)
    somarAoVivo(25 * 60_000, d('2026-11-27'), localStorage)
    somarAoVivo(5 * 60_000, d('2026-11-28'), localStorage)
    const pend = relatosPendentes(d('2026-11-28'), localStorage, true)
    expect(pend).toEqual([{ v: 1, dia: '2026-11-27', minutosAoVivo: 45, aparelhoSemIaLocal: true }])
    esquecerDia('2026-11-27', localStorage)
    expect(relatosPendentes(d('2026-11-29'), localStorage, false)).toEqual([
      { v: 1, dia: '2026-11-28', minutosAoVivo: 5, aparelhoSemIaLocal: false },
    ])
  })

  it('esquece o que passou de 3 dias e ignora lixo no armazenamento', () => {
    somarAoVivo(60_000, d('2026-11-20'), localStorage)
    localStorage.setItem(
      CHAVE_DOS_MINUTOS,
      JSON.stringify({ ...JSON.parse(localStorage.getItem(CHAVE_DOS_MINUTOS)!), x: 'y' }),
    )
    expect(relatosPendentes(d('2026-11-28'), localStorage, false)).toEqual([])
    expect(diaLocal(d('2026-01-05'))).toBe('2026-01-05')
  })
})

describe('o hook na captura', () => {
  it('flag desligada: gravando não conta nada e não envia nada', async () => {
    somarAoVivo(30 * 60_000, new Date(Date.now() - 86_400_000), localStorage)
    const antes = localStorage.getItem(CHAVE_DOS_MINUTOS)
    vi.useFakeTimers()
    const { unmount } = renderHook(() => useMedicaoDoAoVivo(true))
    await act(async () => {
      vi.advanceTimersByTime(PASSO_MS * 4)
    })
    unmount()
    expect(localStorage.getItem(CHAVE_DOS_MINUTOS)).toBe(antes)
    expect(mundo.enviados).toEqual([])
  })

  it('flag ligada: soma enquanto grava e manda o dia anterior', async () => {
    mundo.flag = true
    somarAoVivo(30 * 60_000, new Date(Date.now() - 86_400_000), localStorage)
    vi.useFakeTimers({ now: Date.now() })
    const { unmount } = renderHook(() => useMedicaoDoAoVivo(true))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PASSO_MS * 2)
    })
    unmount()
    expect(mundo.enviados).toHaveLength(1)
    expect(Object.keys(mundo.enviados[0] as object).sort()).toEqual(['aparelhoSemIaLocal', 'dia', 'minutosAoVivo', 'v'])
    const guardado = JSON.parse(localStorage.getItem(CHAVE_DOS_MINUTOS) ?? '{}') as Record<string, number>
    expect(guardado[diaLocal(new Date())]).toBeGreaterThanOrEqual(PASSO_MS * 2)
  })
})
