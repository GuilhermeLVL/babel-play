/**
 * QUAL PALAVRA USA QUAL DESENHO (`public/sinal/palavras`, revista à mão em 26/12/2026). As listas nasceram das anotações do CLDR,
 * que são de busca de emoji: juntavam "john" ao vaso sanitário e "cancer" ao lembrete no dedo. O app atende menores.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { type Achado, formasDaPalavra, lerLista } from '../src/lib/sinal/palavras'

/** O que o app pinta na hora: um número, um dos doze meses ou uma cor. */
const NA_HORA = /^(?:numero:\d+|mes:(?:[1-9]|1[0-2])|cor:[\da-f]{6})$/
const PASTA = path.resolve('public/sinal/palavras')
const lista = (l: string) => lerLista(readFileSync(path.join(PASTA, `${l}.txt`), 'utf8'))
const IDIOMAS = readdirSync(PASTA).map((f) => f.replace('.txt', ''))
const de = (m: Map<string, Achado>, w: string, l: string) =>
  formasDaPalavra(w, l)
    .map((f) => m.get(f))
    .find((n) => n !== undefined)

describe('palavras e desenhos', () => {
  it.each(IDIOMAS)('%s: todo número tem o seu desenho, e nenhuma palavra aparece em dois', (l) => {
    const vistas = new Set<string>()
    for (const linha of readFileSync(path.join(PASTA, `${l}.txt`), 'utf8')
      .split('\n')
      .filter(Boolean)) {
      const [n, ...palavras] = linha.split(' ')
      if (/^\d+$/.test(n)) expect(existsSync(path.resolve(`public/sinal/desenhos/${n}.webp`)), `${l} ${n}`).toBe(true)
      else expect(n, l).toMatch(NA_HORA)
      for (const p of palavras) {
        expect(vistas.has(p), `${l}: "${p}" repetida`).toBe(false)
        vistas.add(p)
      }
    }
  })

  it('o que não cabe num app com menores não vira desenho', () => {
    const fora: Record<string, string[]> = {
      en: ['whorehouse', 'nude', 'boner', 'opium', 'geisha', 'gun', 'cigarette', 'cancer', 'john'],
      pt: ['bordel', 'tetas', 'sensual', 'retardado', 'ópio', 'câncer', 'gay', 'cigarro'],
      es: ['zorra', 'cáncer'],
      fr: ['bordel', 'putain', 'cancer'],
    }
    for (const [l, palavras] of Object.entries(fora))
      for (const p of palavras) expect(lista(l).has(p), `${l} ${p}`).toBe(false)
  })

  it('em cada idioma, a mesma coisa leva ao mesmo desenho', () => {
    const [en, pt, es, fr, it_, d] = ['en', 'pt', 'es', 'fr', 'it', 'de'].map(lista)
    for (const [a, b, c, e, f, g] of [
      ['dogs', 'cachorro', 'perro', 'chien', 'cane', 'hund'],
      ['house', 'casa', 'casa', 'maison', 'casa', 'haus'],
      ['water', 'água', 'agua', 'eau', 'acqua', 'wasser'],
      ['bread', 'pão', 'pan', 'pain', 'pane', 'brot'],
    ]) {
      const n = de(en, a, 'en')
      expect(n).toBeDefined()
      expect([de(pt, b, 'pt'), de(es, c, 'es'), de(fr, e, 'fr'), de(it_, f, 'it'), de(d, g, 'de')], a).toEqual([
        n,
        n,
        n,
        n,
        n,
      ])
    }
  })

  it('o verbo dito desenha o que ele diz', () => {
    const en = lista('en')
    expect(de(en, 'said', 'en')).toBe(de(en, 'talking', 'en'))
    expect(de(en, 'shouting', 'en')).toBe(de(en, 'yell', 'en'))
    expect(de(en, 'soldiers', 'en')).toBe(de(en, 'army', 'en'))
  })
})
