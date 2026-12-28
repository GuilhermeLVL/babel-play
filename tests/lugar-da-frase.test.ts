/** A FRASE DO GUIA (`src/lib/sinal/palco/lugarDaFrase.ts`) encosta no botão sem cobrir o texto quando há espaço livre. */
import { describe, expect, it } from 'vitest'

import { lugarDaFrase } from '../src/lib/sinal/palco/lugarDaFrase'

const janela = { w: 1280, h: 720 }
const alvo = { left: 500, top: 300, right: 700, bottom: 348 }
const W = 240
const H = 40
const cobre = (p: { x: number; y: number }, c: typeof alvo) =>
  p.x < c.right && p.x + W > c.left && p.y < c.bottom && p.y + H > c.top

describe('onde a frase do guia fica', () => {
  it('com espaço livre, embaixo do botão', () => {
    const p = lugarDaFrase(alvo, W, H, janela, [])
    expect(p.y).toBe(364)
    expect(p.x).toBe(500)
  })

  it('texto embaixo: vai para cima; texto em cima também: vai para o lado', () => {
    const baixo = { left: 300, top: 356, right: 900, bottom: 420 }
    const cima = { left: 300, top: 230, right: 900, bottom: 292 }
    const p = lugarDaFrase(alvo, W, H, janela, [baixo])
    expect(p.y + H).toBeLessThanOrEqual(alvo.top)
    const q = lugarDaFrase(alvo, W, H, janela, [baixo, cima])
    expect(q.x).toBeGreaterThanOrEqual(alvo.right)
    expect(cobre(q, baixo) || cobre(q, cima)).toBe(false)
  })

  it('com texto colado dos quatro lados, afasta-se até a primeira linha livre (o Início)', () => {
    const botao = { left: 37, top: 525, right: 328, bottom: 632 }
    const titulo = { left: 37, top: 436, right: 592, bottom: 500 }
    const continuar = { left: 37, top: 655, right: 380, bottom: 682 }
    const vizinho = { left: 342, top: 525, right: 560, bottom: 632 }
    const p = lugarDaFrase(botao, 147, 38, janela, [titulo, continuar, vizinho])
    /* um roçar de 2 px na caixa da linha não toca nas letras */
    expect(p.y + 38).toBeLessThanOrEqual(titulo.top + 2)
    expect(p.y + 38).toBeGreaterThan(titulo.top - 14)
  })

  it('sem lugar livre, o que cobre menos, e sempre dentro da janela', () => {
    const tudo = [{ left: 0, top: 0, right: 1280, bottom: 330 }]
    expect(lugarDaFrase(alvo, W, H, janela, tudo).y).toBeGreaterThan(alvo.bottom)
    for (const a of [
      { left: 0, top: 0, right: 48, bottom: 48 },
      { left: 1232, top: 672, right: 1280, bottom: 720 },
    ]) {
      const p = lugarDaFrase(a, W, H, janela, [])
      expect(p.x).toBeGreaterThanOrEqual(10)
      expect(p.y).toBeGreaterThanOrEqual(10)
      expect(p.x + W).toBeLessThanOrEqual(1270)
      expect(p.y + H).toBeLessThanOrEqual(710)
    }
  })

  it('no celular, onde ao lado não cabe, escolhe entre cima e baixo', () => {
    const p = lugarDaFrase({ left: 20, top: 500, right: 370, bottom: 560 }, W, H, { w: 390, h: 844 }, [
      { left: 20, top: 566, right: 370, bottom: 640 },
    ])
    expect(p.y).toBe(444)
  })
})
