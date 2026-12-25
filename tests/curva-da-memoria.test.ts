/** A CURVA DA MEMÓRIA (Progresso, `src/core/learning/curvaDaMemoria.ts`): a simulação é a conta do agendador, sem gravar nada. */
import { describe, expect, it } from 'vitest'

import {
  diaDoLugar,
  HORIZONTE_DIAS,
  lugarDoDia,
  melhorRitmo,
  REVISOES_NO_MAXIMO,
  simularMemoria,
} from '../src/core/learning/curvaDaMemoria'
import { chanceDeLembrar } from '../src/core/learning/estadoDoCartao'
import { retrievability } from '../src/core/learning/scheduler'

const DIA = 86_400_000
const agora = 1_800_000_000_000
const palavra = { stability: 3, difficulty: 5, lastReview: agora - 2 * DIA }

describe('a chance de lembrar', () => {
  it('é a do FSRS, e sem revisão não há número', () => {
    expect(chanceDeLembrar(palavra, agora)).toBeCloseTo(retrievability(2, 3))
    expect(chanceDeLembrar({ stability: null, lastReview: null }, agora)).toBeNull()
  })
})

describe('a simulação', () => {
  it('sem revisões, as duas curvas são a mesma e começam na chance de agora', () => {
    const c = simularMemoria(palavra, [], agora)
    expect(c.com).toEqual(c.sem)
    expect(c.com[0]).toBeCloseTo(chanceDeLembrar(palavra, agora)!)
    expect(c.noFim).toBeCloseTo(retrievability(HORIZONTE_DIAS + 2, 3))
    expect(c.noFim).toBe(c.semRevisar)
  })
  it('cada revisão leva a linha a 100% no dia dela e nunca piora o fim', () => {
    const c = simularMemoria(palavra, [4, 12], agora)
    for (const d of [4, 12]) expect(c.linha.some(([x, r]) => Math.abs(x - lugarDoDia(d)) < 1e-9 && r === 1)).toBe(true)
    expect(c.noFim).toBeGreaterThan(c.semRevisar)
    expect(simularMemoria(palavra, [12, 4], agora)).toEqual(c)
  })
  it('a metade é mesmo a metade', () => {
    const c = simularMemoria(palavra, [], agora)
    expect(retrievability(c.diasAteMetade, 3)).toBeCloseTo(0.5)
  })
  it('a palavra nunca revisada supõe a primeira revisão hoje', () => {
    expect(simularMemoria({}, [], agora).com[0]).toBe(1)
  })
})

describe('o melhor ritmo', () => {
  it('fica dentro do horizonte, em ordem, e segura a palavra', () => {
    for (const m of [palavra, {}, { ...palavra, lastReview: agora - 90 * DIA }]) {
      const r = melhorRitmo(m, agora)
      expect(r.length).toBeGreaterThan(0)
      expect(r.length).toBeLessThanOrEqual(REVISOES_NO_MAXIMO)
      expect([...r].sort((a, b) => a - b)).toEqual(r)
      expect(r.at(-1)).toBeLessThan(HORIZONTE_DIAS)
      expect(simularMemoria(m, r, agora).noFim).toBeGreaterThan(0.8)
    }
  })
})

it('o eixo em raiz vai e volta', () => {
  for (const d of [0, 1, 7, 30]) expect(diaDoLugar(lugarDoDia(d))).toBeCloseTo(d)
})
