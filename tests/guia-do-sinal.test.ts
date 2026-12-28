// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { atenderNarracao, pedirNarracao } from '../src/lib/leitor/pedidoDeNarracao'
import { guiaLigado, jaViu, ligarGuia, marcarVista, porApresentar, proximoPasso, trilho } from '../src/lib/sinal/guia'

const botao = (id: string, attrs: Record<string, string>, topo = 100) => {
  const b = document.createElement('button')
  b.setAttribute('data-guia', id)
  for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v)
  b.getBoundingClientRect = () =>
    ({ left: 10, top: topo, width: 100, height: 40, right: 110, bottom: topo + 40 }) as DOMRect
  document.body.append(b)
  return b
}

beforeEach(() => {
  document.body.innerHTML = ''
  localStorage.clear()
  ligarGuia(true)
  document.elementFromPoint = vi.fn(() => null)
})

describe('o guia da tela', () => {
  it('a tela se apresenta na ordem dos passos, e cada botão uma vez só', () => {
    botao('ver', { 'data-guia-passo': '3' })
    botao('ler', { 'data-guia-passo': '1' })
    expect(porApresentar().map((e) => e.dataset.guia)).toEqual(['ler', 'ver'])
    marcarVista('ler')
    expect(porApresentar().map((e) => e.dataset.guia)).toEqual(['ver'])
    expect(localStorage.getItem('frasy.guia.vistas')).toBe('ler')
  })

  it('o próximo passo é o de menor espera, entre os que dá para tocar', () => {
    botao('lento', { 'data-guia-espera': '20' })
    const cedo = botao('cedo', { 'data-guia-espera': '5' })
    expect(proximoPasso()?.dataset.guia).toBe('cedo')
    cedo.disabled = true
    expect(proximoPasso()?.dataset.guia).toBe('lento')
    document.body.innerHTML = ''
    botao('fora', { 'data-guia-espera': '5' }, 5000)
    expect(proximoPasso()).toBeUndefined()
  })

  it('não aponta para o que está coberto', () => {
    botao('coberto', { 'data-guia-espera': '5' })
    const porCima = document.createElement('div')
    document.elementFromPoint = vi.fn(() => porCima)
    expect(proximoPasso()).toBeUndefined()
  })

  it('desligar vale para sempre; religar traz as dicas de volta', () => {
    marcarVista('ler')
    ligarGuia(false)
    expect(guiaLigado()).toBe(false)
    ligarGuia(true)
    expect([guiaLigado(), jaViu('ler')]).toEqual([true, false])
  })

  it('as partículas andam pelo contorno do botão, com folga', () => {
    const r = { left: 100, top: 50, width: 182, height: 82 }
    expect(trilho(r, 0)).toEqual([91, 41])
    expect(trilho(r, 0.5)).toEqual([291, 141])
    expect(trilho(r, 1.5)).toEqual(trilho(r, 0.5))
  })
})

describe('"Ouvir" na estante', () => {
  it('vale para aquele livro, uma vez', () => {
    pedirNarracao('se-alice')
    expect(atenderNarracao('cat:outro')).toBe(false)
    pedirNarracao('se-alice')
    expect(atenderNarracao('cat:se-alice')).toBe(true)
    expect(atenderNarracao('cat:se-alice')).toBe(false)
  })
})
