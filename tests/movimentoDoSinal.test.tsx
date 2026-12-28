// @vitest-environment jsdom
/**
 * O MOVIMENTO DA CASCA DO SINAL: os tempos são os do CSS, a tela anda para o lado do nome tocado, a marca do menu vai junto no
 * toque, a tinta do seletor é um recorte e a página de uma grade vira para o lado certo.
 */
import { readFileSync } from 'node:fs'

import { act, cleanup, render } from '@testing-library/react'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CURVA, daSaida, TEMPO } from '../src/lib/movimento/tempos'
import TextoQueTroca from '../src/lib/movimento/TextoQueTroca'
import { useEntradaDaPagina } from '../src/lib/movimento/useEntradaDaPagina'
import { passoDaTroca, recorte, trocarDeTela } from '../src/lib/polimento/telas'

interface Chamada {
  el: Element
  quadros: Keyframe[]
  o: KeyframeAnimationOptions
}
let chamadas: Chamada[] = []

beforeEach(() => {
  chamadas = []
  Element.prototype.animate = function (this: Element, quadros: Keyframe[], o: KeyframeAnimationOptions) {
    chamadas.push({ el: this, quadros, o })
    return { finished: new Promise(() => undefined), cancel: () => undefined } as unknown as Animation
  } as never
  Element.prototype.getAnimations = () => []
  ;(globalThis as { CSS?: unknown }).CSS ??= { escape: (s: string) => s, supports: () => true }
  document.documentElement.dataset.px = 'on'
  document.documentElement.dataset.visual = 'sinal'
  document.body.className = 'animations-on'
})
afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  delete document.documentElement.dataset.px
  delete document.documentElement.dataset.visual
  vi.useRealTimers()
})

describe('tempos', () => {
  it('o código e o CSS dizem os mesmos números', () => {
    const css = readFileSync('src/index.css', 'utf8')
    const vale = (nome: string) => new RegExp(`--mv-${nome}: *([^;]+);`).exec(css)?.[1].trim()
    for (const [nome, ms] of Object.entries(TEMPO)) expect(vale(nome)).toBe(`${ms}ms`)
    for (const [nome, curva] of Object.entries(CURVA)) expect(vale(nome)).toBe(curva)
  })
  it('sair leva dois terços de entrar', () => expect(daSaida(360)).toBe(240))
})

describe('a troca de tela', () => {
  const menu = () => {
    document.body.innerHTML = `
      <nav class="s-nav">
        <button data-px-rota="hub" aria-current="page"></button><button data-px-rota="capture"></button>
        <button data-px-rota="livros"></button>
      </nav>
      <main><div class="px-tela"><div class="st"></div></div></main>`
    for (const b of document.querySelectorAll('button'))
      Object.defineProperty(b, 'offsetWidth', { get: () => 60, configurable: true })
  }
  it('o lado é o do nome no menu; fora dele, sobe', () => {
    expect(passoDaTroca(0, 2, 10)).toBe('translateX(10px)')
    expect(passoDaTroca(2, 0, 10)).toBe('translateX(-10px)')
    expect(passoDaTroca(2, -1, 10)).toBe('translateY(10px)')
  })
  it('marca o destino no toque, antes de trocar, e a tela de antes sai para o outro lado', () => {
    menu()
    const trocar = vi.fn()
    trocarDeTela('livros', 'hub', trocar)
    expect(trocar).not.toHaveBeenCalled()
    expect(document.querySelector('[aria-current]')?.getAttribute('data-px-rota')).toBe('livros')
    expect(chamadas.find((c) => c.o.pseudoElement === '::after')?.el.getAttribute('data-px-rota')).toBe('livros')
    expect(chamadas.find((c) => c.el.classList.contains('px-tela'))?.quadros).toEqual([
      { opacity: 0, transform: 'translateX(-6px)' },
    ])
  })
  it('a troca acontece em até 60 ms, mesmo sem quadros (aba em segundo plano)', () => {
    vi.useFakeTimers()
    menu()
    vi.stubGlobal('requestAnimationFrame', () => 0)
    const trocar = vi.fn()
    trocarDeTela('interprete', 'hub', trocar)
    vi.advanceTimersByTime(60)
    expect(trocar).toHaveBeenCalledOnce()
    expect(document.querySelector('[aria-current]')?.getAttribute('data-px-rota')).toBe('capture')
    vi.unstubAllGlobals()
  })
})

describe('o seletor', () => {
  it('a tinta mostra só o pedaço da opção escolhida', () => {
    expect(recorte({ x: 53, y: 3, w: 80, h: 42 }, 200, 48)).toBe('inset(3px 67px 3px 53px round var(--s-r, 6px))')
  })
})

describe('a página de uma grade', () => {
  function Grade({ lista, pagina }: { lista: string; pagina: number }) {
    const ref = useEntradaDaPagina<HTMLUListElement>(() => undefined, lista, pagina, 3)
    return <ul ref={ref}>{[0, 1, 2, 3].map((i) => (<li key={`${pagina}-${i}`} />))}</ul> // prettier-ignore
  }
  it('não anima ao montar; a seguinte vem da direita, coluna a coluna, e a anterior da esquerda', () => {
    const { rerender } = render(<Grade lista="a" pagina={0} />)
    expect(chamadas).toEqual([])
    rerender(<Grade lista="a" pagina={1} />)
    expect(chamadas[0].quadros[0]).toEqual({ opacity: 0.3, transform: 'translateX(18px)' })
    expect(chamadas.map((c) => c.o.delay)).toEqual([0, 20, 40, 0])
    chamadas = []
    rerender(<Grade lista="a" pagina={0} />)
    expect(chamadas[0].quadros[0]).toEqual({ opacity: 0.3, transform: 'translateX(-18px)' })
    expect(chamadas.map((c) => c.o.delay)).toEqual([40, 20, 0, 40])
    chamadas = []
    rerender(<Grade lista="b" pagina={0} />)
    expect(chamadas[0].quadros[0]).toEqual({ opacity: 0.3, transform: 'translateY(8px)' })
  })
})

describe('o texto que troca no lugar', () => {
  it('o de antes sai só como desenho e some; sem movimento, troca direto', () => {
    vi.useFakeTimers()
    const { container, rerender } = render(<TextoQueTroca texto="Pronto para ouvir" />)
    expect(container.textContent).toBe('Pronto para ouvir')
    rerender(<TextoQueTroca texto="Uma partida leva 2 minutos" />)
    const velho = container.querySelector('.mv-troca-sai')!
    expect(velho.textContent).toBe('Pronto para ouvir')
    expect(velho.getAttribute('aria-hidden')).toBe('true')
    act(() => void vi.advanceTimersByTime(TEMPO.curto))
    expect(container.textContent).toBe('Uma partida leva 2 minutos')
    document.documentElement.dataset.px = 'off'
    rerender(<TextoQueTroca texto="Pronto para ouvir" />)
    expect(container.textContent).toBe('Pronto para ouvir')
  })
})
