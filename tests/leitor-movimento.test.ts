// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { caminhoDoDestaque, type Linha } from '../src/lib/leitor/caminhoDoDestaque'
import { saidaComo, sairDeCena } from '../src/lib/leitor/movimentoDoLeitor'

const l = (x: number, y: number, w: number, h = 20): Linha => ({ x, y, w, h })

describe('por onde o destaque da narração anda', () => {
  it('a frase seguinte, no fim da mesma linha: a primeira linha sai do fim da anterior e a segunda se desenrola', () => {
    const c = caminhoDoDestaque([l(0, 0, 300), l(0, 30, 120)], [l(130, 30, 170), l(0, 60, 200)])!
    expect(c[0]).toMatchObject({ tipo: 'desliza', dx: -130, dy: 0 })
    expect((c[0] as { sx: number }).sx).toBeCloseTo(120 / 170)
    expect(c[1]).toEqual({ tipo: 'desenrola', atraso: 45, lado: 'esquerda' })
  })

  it('voltar uma frase faz o caminho inverso, da direita e de baixo para cima', () => {
    const c = caminhoDoDestaque([l(130, 60, 100)], [l(0, 30, 300), l(0, 60, 120)])!
    expect(c[1]).toMatchObject({ tipo: 'desliza', dx: 130, dy: 0 })
    expect(c[0]).toEqual({ tipo: 'desenrola', atraso: 45, lado: 'direita' })
  })

  it('a frase curta no fim da linha e a seguinte no começo de baixo ainda são vizinhas', () => {
    expect(caminhoDoDestaque([l(0, 0, 300), l(220, 0, 80)], [l(0, 30, 100)])).not.toBeNull()
  })

  it('outra coluna, um salto no texto ou a primeira frase: sem caminho, só esmaece', () => {
    expect(caminhoDoDestaque([l(0, 500, 300)], [l(400, 0, 300)])).toBeNull()
    expect(caminhoDoDestaque([l(0, 0, 300)], [l(0, 300, 300)])).toBeNull()
    expect(caminhoDoDestaque([l(0, 0, 100)], [l(600, 0, 100)])).toBeNull()
    expect(caminhoDoDestaque([], [l(0, 0, 100)])).toBeNull()
  })

  it('uma frase de muitas linhas não atrasa a leitura', () => {
    const muitas = Array.from({ length: 12 }, (_, i) => l(0, 30 + i * 30, 300))
    const c = caminhoDoDestaque([l(0, 0, 300)], muitas)!
    expect(Math.max(...c.map((p) => (p.tipo === 'desenrola' ? p.atraso : 0)))).toBe(180)
  })
})

describe('a saída de cena', () => {
  let leitor: HTMLElement
  const abrir = () => {
    const el = document.createElement('div')
    el.className = 'cartao-palavra'
    el.id = 'x'
    el.dataset.testid = 'folha-da-palavra'
    el.innerHTML = '<p data-testid="dentro">fox</p><div data-cena-sinal data-desenho="1"></div>'
    el.getBoundingClientRect = () => ({ left: 10, top: 20, width: 200, height: 100 }) as DOMRect
    leitor.append(el)
    return el
  }
  const fantasmas = () => document.querySelectorAll('.leitor-fantasma')

  beforeEach(() => {
    vi.useFakeTimers()
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as never
    vi.stubGlobal('CSS', { escape: (s: string) => s })
    /* o jsdom não anima: um dublê que nunca acaba sozinho mostra que o prazo também limpa */
    Element.prototype.animate = vi.fn(() => ({})) as never
    leitor = document.createElement('div')
    leitor.className = 'leitor'
    document.body.append(leitor)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.body.className = ''
    document.body.replaceChildren()
    delete (Element.prototype as { animate?: unknown }).animate
  })

  it('deixa uma cópia inerte, que ninguém encontra, e a tira no fim do prazo', async () => {
    const el = abrir()
    sairDeCena(el, 'balao')
    el.remove()
    await Promise.resolve()
    expect(fantasmas()).toHaveLength(1)
    const f = fantasmas()[0] as HTMLElement
    expect(f.getAttribute('aria-hidden')).toBe('true')
    expect(f.textContent).toBe('fox')
    expect(document.querySelectorAll('[data-testid], [data-cena-sinal], #x')).toHaveLength(0)
    vi.advanceTimersByTime(600)
    expect(fantasmas()).toHaveLength(0)
  })

  it('não faz nada se o elemento ficou na página, se outro entrou no lugar ou com menos movimento', async () => {
    const fica = abrir()
    saidaComo('gaveta')(fica)?.()
    await Promise.resolve()
    expect(fantasmas()).toHaveLength(0)

    sairDeCena(fica, 'balao')
    fica.remove()
    const outro = abrir()
    await Promise.resolve()
    expect(fantasmas()).toHaveLength(0)

    document.body.classList.add('animations-off')
    sairDeCena(outro, 'balao')
    outro.remove()
    await Promise.resolve()
    expect(fantasmas()).toHaveLength(0)
  })
})
