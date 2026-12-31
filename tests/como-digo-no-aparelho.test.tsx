// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useComoDigo } from '../src/components/views/captura/minhaVez/useComoDigo'
import { MotorAindaCarregando } from '../src/core/robustness'

const traduzir = vi.fn()
const aquecer = vi.fn()
const comoDigo = vi.fn()
vi.mock('../src/gateway', () => ({
  tradutorLocalDaPreTraducaoDeLegendas: () => ({ pronto: () => true, aquecer, traduzir }),
}))
vi.mock('../src/data/apiDoAssistente', () => ({ comoDigo }))

const pedido = { minhaFala: 'Posso entrar, eu trouxe o bolo.', lang: 'en', langDaPessoa: 'pt-BR', contexto: [] }

describe('outros jeitos de dizer, no aparelho', () => {
  it('espera o tradutor que ainda está abrindo, e não chama a nuvem', async () => {
    traduzir.mockRejectedValueOnce(new MotorAindaCarregando('opus-mt'))
    traduzir.mockImplementation((s: string) => Promise.resolve(`<${s}>`))
    const h = renderHook(() => useComoDigo('fala-1'))
    await act(() => h.result.current.pedirNoAparelho(pedido))
    await waitFor(() => expect(h.result.current.estado).toBe('ok'))
    expect(aquecer).toHaveBeenCalled()
    expect(h.result.current.jeitos.map((j) => j.jeito)).toEqual(['partes', 'formal'])
    expect(h.result.current.jeitos[0].texto).toBe('<Posso entrar.>\n<Eu trouxe o bolo.>')
    expect(comoDigo).not.toHaveBeenCalled()
  })

  it('a escolha fica quando a janela muda de forma e o painel nasce de novo', () => {
    const h = renderHook(() => useComoDigo('fala-1'))
    act(() => h.result.current.escolher('formal'))
    h.unmount()
    expect(renderHook(() => useComoDigo('fala-1')).result.current.escolhido).toBe('formal')
  })

  it('par sem tradutor no aparelho: diz isso', async () => {
    traduzir.mockRejectedValue(new Error('não suporta'))
    const h = renderHook(() => useComoDigo('fala-2'))
    await act(() => h.result.current.pedirNoAparelho(pedido))
    expect(h.result.current.estado).toEqual({ erro: 'sem_tradutor' })
  })
})
