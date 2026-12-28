// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'

import { corNoVisual, pontoDaRajada } from '../src/lib/effects'

const caixa = { left: 100, top: 40, width: 200, height: 60, right: 300, bottom: 100 } as DOMRect
const el = () => Object.assign(document.createElement('p'), { getBoundingClientRect: () => caixa })

describe('a comemoração no Sinal', () => {
  afterEach(() => {
    delete document.documentElement.dataset.visual
  })

  it('sai na cor de destaque e do pé do elemento, sem cobrir a palavra', () => {
    document.documentElement.dataset.visual = 'sinal'
    expect(corNoVisual('--good')).toBe('--accent')
    expect(corNoVisual('--warn')).toBe('--accent')
    expect(corNoVisual('--bad')).toBe('--bad')
    expect(pontoDaRajada(el())).toEqual({ x: 200, y: 100 })
  })

  it('fora dele nada muda', () => {
    expect(corNoVisual('--good')).toBe('--good')
    expect(pontoDaRajada(el())).toEqual({ x: 200, y: 70 })
  })
})
