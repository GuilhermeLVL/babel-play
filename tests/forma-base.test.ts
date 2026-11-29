import { describe, expect, it } from 'vitest'

import { agruparPorFormaBase, contarPorFormaBase, formaBaseDe } from '../src/core/vocabulario/formaBase'

describe('palavras conhecidas por forma base (6.3)', () => {
  it('run, runs e running contam uma, pelas regras, quando a base está entre as palavras', () => {
    expect(contarPorFormaBase(['run', 'runs', 'running'], 'en')).toBe(1)
    expect(contarPorFormaBase(['Run', 'runs,', 'RUNNING', 'jump'], 'en')).toBe(2)
  })
  it('nunca inventa uma base que a pessoa não tem', () => {
    // `news` → `new` é só um palpite da regra; sem `new` entre as palavras, `news` fica sozinha
    expect(contarPorFormaBase(['news', 'house'], 'en')).toBe(2)
    expect(formaBaseDe('news', 'en', new Set(['news', 'house']))).toBe('news')
  })
  it('o mapa do pacote manda quando existe (formas irregulares)', () => {
    const formas = { fui: 'ir', vou: 'ir', iremos: 'ir' }
    expect(contarPorFormaBase(['fui', 'vou', 'iremos', 'casa'], 'pt', formas)).toBe(2)
    const g = agruparPorFormaBase(['fui', 'vou', 'casa'], 'pt', formas)
    expect(g.get('ir')).toEqual(['fui', 'vou'])
    expect(g.get('casa')).toEqual(['casa'])
  })
  it('lista vazia e palavra só de pontuação contam zero', () => {
    expect(contarPorFormaBase([], 'en')).toBe(0)
    expect(contarPorFormaBase(['...', ' '], 'en')).toBe(0)
  })
  it('idioma sem regra e sem mapa: cada forma conta uma', () => {
    expect(contarPorFormaBase(['走る', '走った'], 'ja')).toBe(2)
  })
})
