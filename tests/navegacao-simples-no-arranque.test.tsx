// @vitest-environment jsdom
/**
 * A CASCA NASCE NA NAVEGAÇÃO SIMPLES ENQUANTO AS FLAGS NÃO CHEGAM (auditoria de 14/12/2026: CLS 0,89 no `/app`
 * na primeira visita, porque o cabeçalho entrava depois das flags e empurrava o `<main>`). Só quando a página
 * veio com o esqueleto, que já desenha essa tela; sem ele, vale só a flag.
 */
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

async function carregar(comEsqueleto: boolean) {
  vi.resetModules()
  document.body.innerHTML = comEsqueleto ? '<div id="esqueleto"></div>' : ''
  const { useNavegacaoSimples } = await import('../src/lib/navegacaoSimples')
  const cache = await import('../src/lib/flagsCache')
  return { useNavegacaoSimples, cache }
}

const avisar = (cache: typeof import('../src/lib/flagsCache')) =>
  window.dispatchEvent(new Event(cache.EVENTO_DAS_FLAGS))

afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('useNavegacaoSimples', () => {
  it('com esqueleto e flags desconhecidas, assume a navegação simples', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )
    const { useNavegacaoSimples, cache } = await carregar(true)
    cache.definirEstadoDasFlags(null)
    const { result } = renderHook(() => useNavegacaoSimples())
    expect(result.current).toBe(true)
  })

  it('com esqueleto, depois que as flags chegam, vale a flag (desligada troca uma vez)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )
    const { useNavegacaoSimples, cache } = await carregar(true)
    cache.definirEstadoDasFlags(null)
    const { result } = renderHook(() => useNavegacaoSimples())
    expect(result.current).toBe(true)
    act(() => {
      cache.definirEstadoDasFlags({ navegacao_simples: { ligada: false } } as never)
      avisar(cache)
    })
    expect(result.current).toBe(false)
  })

  it('sem esqueleto (testes, edição estática), flags desconhecidas = desligada, como antes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )
    const { useNavegacaoSimples, cache } = await carregar(false)
    cache.definirEstadoDasFlags(null)
    const { result } = renderHook(() => useNavegacaoSimples())
    expect(result.current).toBe(false)
  })
})
