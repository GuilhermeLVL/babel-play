/** @vitest-environment jsdom */
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { palavrasDaFala } from '../src/core/sinal/palavrasDaFala'
import { type FalaDeAgora, useObjetoDaFala } from '../src/lib/sinal/useObjetoDaFala'

/* Só estas palavras têm desenho neste teste. */
const COM_DESENHO: Record<string, number> = { fox: 1, grapes: 2, tree: 3, lion: 4, mouse: 5, bird: 6 }
vi.mock('../src/lib/sinal/palavras', () => ({
  desenhosDaFala: async (l: { palavra: string; inicio: number }[]) =>
    l.map((p) => {
      const n = COM_DESENHO[p.palavra.toLowerCase()]
      return { ...p, nome: n ? `palavra:${n}` : null }
    }),
}))

describe('as palavras de uma fala que podem virar desenho', () => {
  it('na ordem em que são ditas, com o lugar delas, sem as funcionais', () => {
    const l = palavrasDaFala('The fox, and the grapes.', 'en')
    expect(l.map((p) => p.palavra)).toEqual(['fox', 'grapes'])
    expect(l[1].inicio).toBe('The fox, and the '.length)
  })
  it('corta o japonês, que não tem espaço', () => {
    expect(palavrasDaFala('猫が好きです', 'ja').map((p) => p.palavra)).toContain('猫')
  })
})

describe('o objeto que está sendo dito', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })
  const passar = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
  const usar = (fala: FalaDeAgora | null, o: Parameters<typeof useObjetoDaFala>[1] = {}) =>
    renderHook(({ f, op }) => useObjetoDaFala(f, op)?.palavra ?? null, { initialProps: { f: fala, op: o } })

  it('na legenda, cada palavra nova entra na fila e a onda volta no fim', async () => {
    const h = usar({ id: 'a', texto: 'A fox', lang: 'en' })
    await passar(10)
    expect(h.result.current).toBe('fox')
    h.rerender({ f: { id: 'a', texto: 'A fox saw the grapes', lang: 'en' }, op: {} })
    await passar(300)
    expect(h.result.current).toBe('fox')
    await passar(1900)
    expect(h.result.current).toBe('grapes')
    await passar(2500)
    expect(h.result.current).toBeNull()
  })

  it('a fala pronta não repete os objetos que a parcial já mostrou', async () => {
    const h = usar({ id: 'parcial', texto: 'The lion', lang: 'en' })
    await passar(2600)
    expect(h.result.current).toBeNull()
    h.rerender({ f: { id: 'pronta', texto: 'The lion.', lang: 'en' }, op: {} })
    await passar(200)
    expect(h.result.current).toBeNull()
  })

  it('na narração, o objeto sai quando a voz chega na palavra, e o dobro da velocidade chega na metade do tempo', async () => {
    const texto = `${'x'.repeat(58)} fox`
    const h = usar({ id: '1', texto, lang: 'en' }, { narrada: true })
    await passar(3500)
    expect(h.result.current).toBeNull()
    await passar(700)
    expect(h.result.current).toBe('fox')
    h.unmount()
    const r = usar({ id: '1', texto, lang: 'en' }, { narrada: true, velocidade: 2 })
    await passar(2200)
    expect(r.result.current).toBe('fox')
  })

  it('parou a narração: o que faltava não aparece mais', async () => {
    const h = usar({ id: '1', texto: `${'x'.repeat(40)} mouse`, lang: 'en' }, { narrada: true })
    await passar(500)
    h.rerender({ f: null, op: { narrada: true } })
    await passar(6000)
    expect(h.result.current).toBeNull()
  })

  it('com a mão no cartão, a palavra não troca', async () => {
    const h = usar({ id: 'a', texto: 'A bird in the tree', lang: 'en' })
    await passar(10)
    expect(h.result.current).toBe('bird')
    h.rerender({ f: { id: 'a', texto: 'A bird in the tree', lang: 'en' }, op: { segurar: true } })
    await passar(5000)
    expect(h.result.current).toBe('bird')
    h.rerender({ f: { id: 'a', texto: 'A bird in the tree', lang: 'en' }, op: {} })
    await passar(600)
    expect(h.result.current).toBe('tree')
  })
})
