/** O desenho só aparece quando a frase usa a palavra no sentido dele (openspec `desenhos-que-se-entendem`). */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { emOutroSentido } from '../src/core/sinal/sentidoDaPalavra'
import { formasDaPalavra, lerLista } from '../src/lib/sinal/palavras'

const lista = (l: string) => lerLista(readFileSync(path.resolve('public/sinal/palavras', `${l}.txt`), 'utf8'))
const de = (m: Map<string, number>, w: string, l: string) =>
  formasDaPalavra(w, l)
    .map((f) => m.get(f))
    .find((n) => n !== undefined)

describe('o sentido pela frase', () => {
  it.each([
    ['bank', 'Alice was beginning to get very tired of sitting by her sister on the bank.'],
    ['went', '“And what are they made of?” he went on, turning to Alice.'],
    ['going', 'wonder what was going to happen next'],
    ['turn', 'It’s my turn now.'],
    ['turn', 'She never knew whether it was her turn or not.'],
    ['turn', 'If you’re going to turn into a pig, my dear'],
    ['low', 'she began, in a low, timid voice'],
    ['kind', 'I fancied that kind of thing never happened'],
    ['past', 'Half-past one, time for dinner!'],
    ['stand', 'This, of course, Alice could not stand.'],
    ['found', 'she found herself in a long, low hall'],
    ['put', 'she had put on one of the gloves'],
    ['poker', 'We play poker on Fridays'],
    ['match', 'Did you watch the match last night?'],
    ['order', 'The soldiers followed the order'],
    ['left', 'There is nothing left'],
    ['right', 'Turn right at the corner'],
  ])('"%s" não é a do desenho em: %s', (palavra, frase) => {
    expect(emOutroSentido(palavra, frase, 'en')).toBe(true)
  })

  it.each([
    ['bank', 'I need to go to the bank to get some money'],
    ['bank', 'The Bank of America is closed'],
    ['bank', 'bank'],
    ['go', 'Let’s go on a trip'],
    ['going', 'I am going to school'],
    ['low', 'she found herself in a long, low hall'],
    ['kind', 'I must be kind to them'],
    ['kind', 'That is very kind of you'],
    ['stand', 'Stand up, please'],
    ['found', 'I found my keys'],
    ['put', 'Put it on the table'],
    ['poker', 'a red-hot poker will burn you if you hold it too long'],
    ['match', 'He lit a match'],
    ['order', 'Are you ready to order dinner?'],
    ['right', 'That is the right answer'],
    ['left', 'He left the house early'],
  ])('"%s" é a do desenho em: %s', (palavra, frase) => {
    expect(emOutroSentido(palavra, frase, 'en')).toBe(false)
  })

  it('sem frase, ou em idioma sem regra, vale o desenho', () => {
    expect(emOutroSentido('bank', undefined, 'en')).toBe(false)
    expect(emOutroSentido('banco', 'sentada no banco da praça', 'pt')).toBe(false)
  })
})

describe('as listas depois do teste cego', () => {
  it('a mesma ideia usa o mesmo desenho novo em cada idioma, e o arquivo existe', () => {
    const [en, pt, es, fr] = ['en', 'pt', 'es', 'fr'].map(lista)
    for (const [a, b, c, d] of [
      ['found', 'encontrar', '', 'trouvé'],
      ['want', 'querer', 'quiero', ''],
      ['know', 'saber', 'conocer', 'savoir'],
      ['curious', 'curioso', 'curioso', 'curiosité'],
      ['interesting', 'interessante', 'interesante', 'intéressant'],
    ]) {
      const n = de(en, a, 'en')
      expect(n, a).toBeGreaterThanOrEqual(1300)
      expect(existsSync(path.resolve(`public/sinal/desenhos/${n}.webp`)), a).toBe(true)
      for (const [m, w, l] of [
        [pt, b, 'pt'],
        [es, c, 'es'],
        [fr, d, 'fr'],
      ] as const)
        if (w && m.has(w)) expect(m.get(w), `${l} ${w}`).toBe(n)
    }
  })

  it('ofensa, e palavra que não se desenha, ficam sem figura', () => {
    const en = lista('en')
    for (const w of [
      'stupid',
      'idiot',
      'imbecile',
      'fool',
      'never',
      'why',
      'use',
      'used',
      'keep',
      'kept',
      'ninja',
      'soon',
      'africa',
    ])
      expect(de(en, w, 'en'), w).toBeUndefined()
    const pt = lista('pt')
    for (const w of ['estúpido', 'mentira', 'nunca', 'usar', 'antes']) expect(de(pt, w, 'pt'), w).toBeUndefined()
  })
})
