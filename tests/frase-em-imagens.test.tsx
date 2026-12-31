// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/lib/sinal/palavras', () => ({
  desenhosDaFala: async (palavras: { palavra: string; inicio: number }[]) =>
    palavras.map((p) => ({ ...p, nome: { house: 'casa', home: 'casa', dog: 'cachorro', tree: 'arvore' }[p.palavra] })),
}))
import { FICA_MS, useFraseEmImagens } from '../src/lib/sinal/useFraseEmImagens'

const frase = { id: 'f1', texto: 'house dog home quickly tree', lang: 'en' }
const chegar = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)))
const passar = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

describe('a frase em imagens', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('mostra na ordem da fala, sem repetir desenho e sem a palavra que não tem', async () => {
    const { result } = renderHook(() => useFraseEmImagens(frase))
    await chegar()
    expect(result.current.passos?.map((p) => p.palavra)).toEqual(['house', 'dog', 'tree'])
    expect(result.current.passo).toBeUndefined()
  })

  it('tocar passa uma por uma e para na última', async () => {
    const { result } = renderHook(() => useFraseEmImagens(frase))
    await chegar()
    act(() => result.current.tocar())
    expect(result.current.passo?.palavra).toBe('house')
    await passar(FICA_MS)
    expect(result.current.passo?.palavra).toBe('dog')
    await passar(FICA_MS)
    await passar(FICA_MS)
    expect(result.current.passo?.palavra).toBe('tree')
    expect(result.current.tocando).toBe(false)
  })

  it('pedida antes de os desenhos chegarem, toca assim que chegam', async () => {
    const { result, rerender } = renderHook(({ f }) => useFraseEmImagens(f), {
      initialProps: { f: null as typeof frase | null },
    })
    act(() => result.current.tocar('f1'))
    rerender({ f: frase })
    await chegar()
    expect(result.current.tocando).toBe(true)
    expect(result.current.passo?.palavra).toBe('house')
  })

  it('escolher uma imagem para a sequência nela', async () => {
    const { result } = renderHook(() => useFraseEmImagens(frase))
    await chegar()
    act(() => result.current.tocar())
    act(() => result.current.ir(1))
    await passar(FICA_MS * 3)
    expect(result.current.passo?.palavra).toBe('dog')
  })
})
