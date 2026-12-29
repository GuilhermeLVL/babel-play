import { describe, expect, it } from 'vitest'

import { apareceComoPalavra, makeCloze } from '../src/core/learning/cloze'

/* A conta antiga, com uma expressão por palavra: a referência de que a busca direta não mudou nada. */
const L = '[\\p{L}\\p{N}\\p{M}]'
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function antiga(frase: string, palavra: string): { prompt: string; answer: string } | null {
  const s = frase.trim()
  const w = palavra.trim()
  if ([...s].length < 5 || !w) return null
  const m = new RegExp(`(?<!${L})(${esc(w)}(?:s|es|ed|ing|d|r|ly)?)(?!${L})`, 'iu').exec(s)
  if (!m) return null
  const prompt = s.slice(0, m.index) + '_____' + s.slice(m.index + m[1].length)
  return prompt.replace('_____', '').trim() ? { prompt, answer: m[1] } : null
}
const antigaInteira = (frase: string, palavra: string) =>
  !!frase.trim() && !!palavra.trim() && new RegExp(`(?<!${L})${esc(palavra.trim())}(?!${L})`, 'iu').test(frase.trim())

let semente = 7
const sorte = (n: number) => {
  semente = (semente * 1103515245 + 12345) % 2147483648
  return Math.floor((semente / 2147483648) * n)
}

describe('a lacuna sem compilar uma expressão por palavra', () => {
  it('dá o mesmo resultado que a expressão, em 40 mil pares sorteados', () => {
    const letras = [
      'a',
      'A',
      's',
      'S',
      'e',
      'd',
      'r',
      'é',
      'É',
      'ß',
      'ñ',
      'Ÿ',
      'ÿ',
      'ǆ',
      'ǅ',
      'İ',
      'ı',
      'ſ',
      'K',
      'σ',
      'ς',
      'Σ',
      'µ',
      'я',
      'Я',
      '́',
      '1',
      '²',
      ' ',
      ' ',
      ' ',
      '-',
      '’',
      '.',
      '_',
      '(',
      '😀',
    ]
    const texto = (n: number) => Array.from({ length: 1 + sorte(n) }, () => letras[sorte(letras.length)]).join('')
    for (let i = 0; i < 40_000; i++) {
      const palavra = texto(3)
      const frase = texto(6) + (sorte(2) ? palavra + ['', 's', 'ES', 'ed', 'ing', 'ly', 'r'][sorte(7)] : '') + texto(6)
      expect(makeCloze(frase, palavra), JSON.stringify([frase, palavra])).toEqual(antiga(frase, palavra))
      expect(apareceComoPalavra(frase, palavra), JSON.stringify([frase, palavra])).toBe(antigaInteira(frase, palavra))
    }
  })
})
