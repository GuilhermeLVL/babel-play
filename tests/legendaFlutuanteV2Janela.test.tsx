// @vitest-environment jsdom
/**
 * A FLAG `legenda_flutuante_v2` NO `useJanelaFlutuante`: DESLIGADA, a janela é a de hoje (o mesmo pedido de tamanho, o mesmo
 * painel do protótipo, guardado em snapshot); LIGADA, a Document PiP abre no tamanho da v2 e, onde não há Document PiP
 * (celular, Quest, tela estreita, navegador sem PiP), o MESMO desenho da v2 vive dentro do app.
 */
import { act, cleanup, render, renderHook, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/data/api', () => ({
  fetchSettings: vi.fn(async () => null),
  patchUiSettings: vi.fn(async () => {}),
}))
vi.mock('../src/components/Toast', () => ({ toast: { info: vi.fn(), error: vi.fn(), ok: vi.fn(), warn: vi.fn() } }))

import { useJanelaFlutuante } from '../src/components/views/captura/legendas/useJanelaFlutuante'

const requestWindow = vi.fn(() => new Promise<Window>(() => {}))
const FALA = { id: '1', quem: 'Outros', original: 'Hello there.', traducao: 'Olá.', lado: 'eles' as const, lang: 'en' }
const base = { ativo: true, falas: [FALA], contexto: () => ({ interprete: false, cenario: 'media' as const }) }

function largura(estreita: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: estreita && /max-width/.test(q),
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as never
}

/** Monta o `elemento` do hook (o que a captura põe na tela) e devolve o resultado do hook. */
function montar(o: Parameters<typeof useJanelaFlutuante>[0]) {
  const ref: { atual: ReturnType<typeof useJanelaFlutuante> | null } = { atual: null }
  function Casca(): ReactNode {
    const r = useJanelaFlutuante(o)
    ref.atual = r
    return r.elemento
  }
  const v = render(<Casca />)
  return { ...v, hook: () => ref.atual! }
}

const original = window.matchMedia
beforeEach(() => {
  localStorage.clear()
  requestWindow.mockClear()
  largura(false)
  Object.defineProperty(window, 'documentPictureInPicture', { configurable: true, value: { requestWindow } })
})
afterEach(() => {
  cleanup()
  window.matchMedia = original
  delete (window as unknown as { documentPictureInPicture?: unknown }).documentPictureInPicture
})

describe('legenda_flutuante_v2 desligada: a janela de hoje', () => {
  it('a Document PiP é pedida no tamanho do formato, como hoje', () => {
    const { result } = renderHook(() => useJanelaFlutuante(base))
    act(() => result.current.abrir())
    expect(requestWindow).toHaveBeenCalledWith({ width: 600, height: 170, preferInitialWindowPlacement: true })
  })

  it('na tela estreita o caminho segue o do navegador (sem botão novo nem painel novo)', () => {
    largura(true)
    const { result } = renderHook(() => useJanelaFlutuante(base))
    expect(result.current.caminho).toBe('documento')
  })

  it('o painel dentro da página é o do protótipo, idêntico ao de hoje (snapshot)', () => {
    const { hook } = montar({ ...base, celular: true })
    act(() => hook().abrir({ silencioso: true }))
    const painel = document.getElementById('leg-flut')!
    expect(painel.classList.contains('leg-flut')).toBe(true)
    expect(screen.queryByTestId('legenda-estudo-no-app')).toBeNull()
    /* Os ícones saem do retrato: a versão do lucide muda o desenho, não a janela. */
    expect(painel.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>')).toMatchSnapshot()
  })
})

describe('legenda_flutuante_v2 ligada', () => {
  it('a Document PiP abre no tamanho da v2 (M, 480×270) e mostra a lista', () => {
    const { result } = renderHook(() => useJanelaFlutuante({ ...base, v2: true }))
    act(() => result.current.abrir())
    expect(requestWindow).toHaveBeenCalledWith({ width: 480, height: 270, preferInitialWindowPlacement: true })
  })

  it('o último tamanho que a pessoa deixou vale na próxima abertura', () => {
    localStorage.setItem('babel.legendasFlutuantes.tamanhos', JSON.stringify({ estudo: { largura: 640, altura: 360 } }))
    const { result } = renderHook(() => useJanelaFlutuante({ ...base, v2: true }))
    act(() => result.current.abrir())
    expect(requestWindow).toHaveBeenCalledWith({ width: 640, height: 360, preferInitialWindowPlacement: true })
  })

  it.each([
    ['celular', { celular: true }, false],
    ['Quest', { quest: true }, false],
    ['tela estreita (tablet < 720 px)', {}, true],
  ])('no %s, o MESMO desenho dentro do app, sem pedir janela', async (_nome, extra, estreita) => {
    largura(estreita)
    const { hook } = montar({ ...base, v2: true, ...extra })
    expect(hook().caminho).toBe('painel')
    act(() => hook().abrir({ silencioso: true }))
    expect(requestWindow).not.toHaveBeenCalled()
    const caixa = await screen.findByTestId('legenda-estudo-no-app')
    expect(caixa.querySelector('.le-raiz')?.getAttribute('data-encaixe')).toBe('celular')
    expect(caixa.querySelector('.leg-barra')).toBeNull()
  })

  it('aberta na Document PiP, estreitar a janela do app não troca o caminho (a PiP não some sem aviso)', () => {
    const ouvintes: Array<() => void> = []
    let estreita = false
    window.matchMedia = ((q: string) => ({
      get matches() {
        return estreita && /max-width/.test(q)
      },
      media: q,
      addEventListener: (_: string, f: () => void) => ouvintes.push(f),
      removeEventListener() {},
    })) as never
    const { result } = renderHook(() => useJanelaFlutuante({ ...base, v2: true }))
    act(() => result.current.abrir())
    expect(result.current.ativo).toBe('documento')
    act(() => {
      estreita = true
      for (const f of ouvintes) f()
    })
    expect(result.current.caminho).toBe('documento')
    act(() => result.current.fechar())
    expect(result.current.caminho).toBe('painel')
  })

  it('no computador sem Document PiP (nem PiP de vídeo), a caixa no canto, com o mesmo desenho', async () => {
    delete (window as unknown as { documentPictureInPicture?: unknown }).documentPictureInPicture
    const { hook } = montar({ ...base, v2: true })
    expect(hook().caminho).toBe('painel')
    act(() => hook().abrir({ silencioso: true }))
    const caixa = await screen.findByTestId('legenda-estudo-no-app')
    expect(caixa.classList.contains('no-celular')).toBe(false)
    expect(caixa.querySelector('.le-raiz')?.getAttribute('data-encaixe')).toBe('painel')
  })
})

describe('histórico da sessão no useJanelaFlutuante (v2)', () => {
  it('é desta captura: a sessão RETOMADA não traz as falas de antes; parar apaga', async () => {
    const { lerHistorico, _reiniciarHistoricoParaTestes } = await import('../src/lib/legendas/historicoDaSessao')
    _reiniciarHistoricoParaTestes()
    const velha = { ...FALA, id: 'velha', original: 'From the last session.' }
    const nova = { ...FALA, id: 'nova', original: 'From this one.' }
    const o = { ...base, v2: true, falas: [velha], gravando: false }
    const { rerender } = renderHook((p: typeof o) => useJanelaFlutuante(p), { initialProps: o })
    rerender({ ...o, gravando: true })
    rerender({ ...o, gravando: true, falas: [velha, nova] })
    expect(lerHistorico().map((f) => f.id)).toEqual(['nova'])
    rerender({ ...o, gravando: false, falas: [velha, nova] })
    expect(lerHistorico()).toEqual([])
  })
})
