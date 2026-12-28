// @vitest-environment jsdom
/**
 * O QUE ABRE POR CIMA NASCE E SAI (`src/lib/movimento/superficie.ts`): a peça que o React tirou volta só para sair, sem toque e
 * sem foco; abrir e fechar depressa continua de onde estava; trocar de painel na mesma vaga não reabre nada.
 */
import { act, cleanup, render } from '@testing-library/react'
import React, { StrictMode, useLayoutEffect, useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { abrirPeca, quadrosDaPeca, quantoAberta } from '../src/lib/movimento/superficie'

interface Chamada {
  el: Element
  quadros: Keyframe[]
  o: KeyframeAnimationOptions
  /** Quanto da animação já correu, com a curva. */
  progresso: number | null
  terminar: () => void
}
let chamadas: Chamada[] = []
const microtarefas = () => act(async () => void (await Promise.resolve()))

beforeEach(() => {
  chamadas = []
  Element.prototype.animate = function (this: Element, quadros: Keyframe[], o: KeyframeAnimationOptions) {
    let terminar: () => void = () => undefined
    const finished = new Promise<void>((r) => (terminar = r))
    const c: Chamada = { el: this, quadros, o, progresso: 0, terminar }
    chamadas.push(c)
    return { finished, effect: { getComputedTiming: () => ({ progress: c.progresso }) } } as unknown as Animation
  } as never
  document.body.className = 'animations-on'
})
afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  document.body.className = ''
  vi.useRealTimers()
})

function Peca({ nome, chave = 'vaga', veu = false }: { nome: string; chave?: string; veu?: boolean }) {
  const caixa = useRef<HTMLDivElement>(null)
  const fundo = useRef<HTMLDivElement>(null)
  useLayoutEffect(
    () => abrirPeca(caixa.current!, { jeito: veu ? 'gaveta' : 'menu', chave, veu: fundo.current }),
    [chave, veu],
  )
  const miolo = (
    <div ref={caixa} role="dialog" data-testid={nome} id={nome}>
      {nome}
    </div>
  )
  return veu ? <div ref={fundo}>{miolo}</div> : miolo
}
const naTela = (texto: string) =>
  [...document.querySelectorAll('[role="dialog"]')].filter((e) => e.textContent === texto)

describe('os quadros', () => {
  it('o menu parte de 0,94 e já está todo à vista com 45 % do caminho', () => {
    expect(quadrosDaPeca('menu', 0, 1)).toEqual([
      { opacity: 0, transform: 'scale(0.94)' },
      { opacity: 1, transform: 'scale(0.967)', offset: 0.45 },
      { opacity: 1, transform: 'scale(1)' },
    ])
  })
  it('a gaveta corre inteira e opaca, para o lado do fim da linha', () => {
    expect(quadrosDaPeca('gaveta', 0, 1)).toEqual([{ transform: 'translateX(100%)' }, { transform: 'translateX(0%)' }])
    expect(quadrosDaPeca('gaveta', 1, 0, true)[1]).toEqual({ transform: 'translateX(-100%)' })
  })
  it('o quanto está aberta segue a animação no ar, e depois dela é o destino', () => {
    const anim = (progress: number | null) => ({ effect: { getComputedTiming: () => ({ progress }) } }) as never
    expect(quantoAberta({ anim: anim(0.5), de: 0, para: 1 })).toBe(0.5)
    expect(quantoAberta({ anim: anim(0.25), de: 0.8, para: 0 })).toBeCloseTo(0.6)
    expect(quantoAberta({ anim: anim(null), de: 0, para: 1 })).toBe(1)
  })
})

describe('sair', () => {
  it('fechada pelo React, volta sem toque nem nome, sai e some de vez', async () => {
    const { rerender } = render(<Peca nome="conta" />)
    chamadas[0].progresso = null
    rerender(<></>)
    await microtarefas()
    const [fantasma] = naTela('conta')
    expect(fantasma.hasAttribute('inert')).toBe(true)
    expect(fantasma.getAttribute('aria-hidden')).toBe('true')
    expect(document.querySelector('[data-testid="conta"], #conta')).toBeNull()
    const saida = chamadas.at(-1)!
    expect(saida.quadros[0]).toMatchObject({ opacity: 1 })
    expect(saida.quadros.at(-1)).toMatchObject({ opacity: 0 })
    expect(Number(saida.o.duration)).toBeLessThan(Number(chamadas[0].o.duration))
    saida.terminar()
    await microtarefas()
    expect(naTela('conta')).toEqual([])
  })

  it('fechada no meio da entrada, parte de onde estava', async () => {
    const { rerender } = render(<Peca nome="conta" />)
    chamadas[0].progresso = 0.5
    rerender(<></>)
    await microtarefas()
    expect(chamadas.at(-1)!.quadros[0]).toEqual({ opacity: 1, transform: 'scale(0.97)' })
  })

  it('reaberta no meio da saída, continua dali, e a de antes já não está na tela', async () => {
    const { rerender } = render(<Peca nome="conta" />)
    chamadas[0].progresso = null
    rerender(<></>)
    await microtarefas()
    chamadas.at(-1)!.progresso = 0.5
    rerender(<Peca nome="conta" />)
    expect(naTela('conta')).toHaveLength(1)
    expect(chamadas.at(-1)!.quadros[0]).toEqual({ opacity: 1, transform: 'scale(0.97)' })
  })

  it('a peça nunca fica presa, mesmo com a animação congelada', async () => {
    vi.useFakeTimers()
    const { rerender } = render(<Peca nome="conta" />)
    rerender(<></>)
    await microtarefas()
    expect(naTela('conta')).toHaveLength(1)
    act(() => void vi.advanceTimersByTime(700))
    expect(naTela('conta')).toEqual([])
  })

  it('o véu esmaece pelo `::before` e volta junto com a gaveta', async () => {
    const { rerender } = render(<Peca nome="ficha" veu />)
    const veu = chamadas.find((c) => c.o.pseudoElement === '::before')!
    expect(veu.el).toBe(naTela('ficha')[0].parentElement)
    rerender(<></>)
    await microtarefas()
    expect(naTela('ficha')[0].parentElement?.hasAttribute('inert')).toBe(true)
  })
})

describe('trocar e montar', () => {
  it('outro painel na mesma vaga nasce aberto, e o de antes só se apaga por cima', async () => {
    const { rerender } = render(<Peca key="a" nome="conta" />)
    chamadas[0].progresso = null
    chamadas = []
    rerender(<Peca key="b" nome="avisos" />)
    expect(chamadas).toEqual([])
    await microtarefas()
    expect(chamadas).toHaveLength(1)
    expect(chamadas[0].el.textContent).toBe('conta')
    expect(chamadas[0].quadros).toEqual([{ opacity: 1 }, { opacity: 0 }])
  })

  it('o StrictMode, que monta duas vezes, abre uma só e não deixa fantasma', async () => {
    render(
      <StrictMode>
        <Peca nome="conta" />
      </StrictMode>,
    )
    await microtarefas()
    expect(chamadas).toHaveLength(1)
    expect(naTela('conta')).toHaveLength(1)
    expect(naTela('conta')[0].hasAttribute('inert')).toBe(false)
  })
})

describe('menos movimento', () => {
  it('com as animações desligadas, ou no Modo desempenho, abre e fecha na hora', async () => {
    for (const classe of ['animations-off', 'performance-mode']) {
      document.body.className = classe
      const { rerender } = render(<Peca nome="conta" />)
      rerender(<></>)
      await microtarefas()
      expect(chamadas).toEqual([])
      expect(naTela('conta')).toEqual([])
      cleanup()
    }
  })

  it('com o pedido do sistema, só opacidade, até 150 ms', async () => {
    document.body.className = ''
    const original = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q })) as never
    try {
      const { rerender } = render(<Peca nome="conta" />)
      rerender(<></>)
      await microtarefas()
      expect(chamadas).toHaveLength(2)
      for (const c of chamadas) {
        expect(c.o.duration).toBeLessThanOrEqual(150)
        expect(c.quadros.some((q) => 'transform' in q)).toBe(false)
      }
    } finally {
      window.matchMedia = original
    }
  })
})
