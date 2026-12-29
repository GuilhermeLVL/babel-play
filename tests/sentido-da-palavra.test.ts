/** O desenho só aparece quando a frase usa a palavra no sentido dele (openspec `desenhos-que-se-entendem`). */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import { COR_DO_DESENHO, corDeVerdade } from '../src/core/sinal/coresDasPalavras'
import { emOutroSentido } from '../src/core/sinal/sentidoDaPalavra'
import { desenhoDaPalavra, formasDaPalavra, lerLista } from '../src/lib/sinal/palavras'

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
    ['bill', 'So Bill’s got to come down the chimney'],
    ['bill', 'There goes Bill!'],
    ['cross', 'Your Majesty must cross-examine this witness.'],
    ['cross', 'They were all dripping wet, cross, and uncomfortable.'],
    ['poor', 'said poor Alice, and her eyes filled with tears again'],
    ['filled', 'said poor Alice, and her eyes filled with tears again'],
    ['poor', 'the poor little thing sat down and cried'],
    ['fan', 'the pair of white kid gloves and the fan'],
    ['spot', 'or I’ll have you executed on the spot'],
    ['fit', 'before she had this fit'],
    ['down', 'Please write down your name'],
    ['top', 'the Queen shouted at the top of her voice'],
    ['lost', 'There was not a moment to be lost'],
    ['short', 'the Queen was in a furious passion in a very short time'],
    ['cell', 'Where is my cell phone?'],
    ['May', 'May I come in?'],
    ['march', 'said the March Hare'],
    ['black', 'Many black people live here'],
    ['white', 'He works at the White House'],
    ['Brown', 'Good morning, Mrs. Brown'],
    ['blue', 'She was feeling blue'],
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
    ['bill', 'Can I have the bill, please?'],
    ['May', 'My birthday is in May'],
    ['march', 'We quarrelled last March'],
    ['black', 'a black cat'],
    ['white', 'the White Rabbit'],
    ['white', 'White is my favourite colour'],
    ['cross', 'Look both ways before you cross the street'],
    ['poor', 'The family was very poor'],
    ['fan', 'I am a big fan of this team'],
    ['fit', 'These shoes fit me'],
    ['down', 'Down, down, down.'],
    ['down', 'Alice had been all the way down one side'],
    ['top', 'the top of the house'],
    ['lost', 'It looked as if it had lost something'],
    ['short', 'He is short and she is tall'],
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

describe('as palavras mais usadas do inglês (openspec `desenhos-que-se-entendem`)', () => {
  it('têm desenho, e cada uma o seu', () => {
    const en = lista('en')
    const usadas =
      'week yesterday tomorrow same different against around down side near:0 work staff population customer season source shape pattern score square competition bill rent cheap poor weak thin thick loose tight wide short flat edge ground surface community region environment industry insurance port data download file identity approve reject:0 prevent replace remove reduce expand ignore fail fill attach deliver protest stay two three four five six seven eight nine ten twenty hundred thousand million percent'
    const numeros = new Map<number, string>()
    for (const item of usadas.split(' ')) {
      const [w, tem] = item.split(':')
      const n = de(en, w, 'en')
      if (tem === '0') {
        expect(n, w).toBeUndefined()
        continue
      }
      expect(n, w).toBeDefined()
      expect(existsSync(path.resolve(`public/sinal/desenhos/${n}.webp`)), w).toBe(true)
      expect(numeros.get(n!), `${w} divide o desenho com ${numeros.get(n!)}`).toBeUndefined()
      numeros.set(n!, w)
    }
  })

  it('nenhum desenho apontado falta, e o mesmo número vale para a mesma ideia', () => {
    const [en, pt, es, de_, zh] = ['en', 'pt', 'es', 'de', 'zh'].map(lista)
    for (const m of [en, pt, es, de_, zh])
      for (const n of new Set(m.values()))
        expect(existsSync(path.resolve(`public/sinal/desenhos/${n}.webp`)), `${n}`).toBe(true)
    for (const [a, b, c, d, e] of [
      ['same', 'mesmo', 'mismo', 'gleich', '一样'],
      ['cheap', 'barato', 'barato', 'billig', '便宜'],
      ['week', 'semana', 'semana', 'woche', '星期'],
      ['three', 'três', 'tres', 'drei', '三'],
      ['weak', 'fraco', 'débil', 'schwach', '弱'],
    ])
      expect([pt.get(b), es.get(c), de_.get(d), zh.get(e)], a).toEqual(Array(4).fill(en.get(a)))
  })
})

describe('cores e meses', () => {
  const CORES = 'red blue green yellow black white brown pink purple gray'.split(' ')

  it('cada cor tem o seu desenho, com a cor de verdade, e o mesmo nos outros idiomas', () => {
    const en = lista('en')
    const n = CORES.map((c) => en.get(c))
    expect(new Set(n).size).toBe(CORES.length)
    expect(n).toEqual(Object.keys(COR_DO_DESENHO).map(Number))
    expect(corDeVerdade(`palavra:${en.get('red')}`)).toMatch(/^#d/)
    expect(corDeVerdade(`palavra:${en.get('dog')}`)).toBeUndefined()
    for (const [l, w] of [
      ['pt', 'vermelho'],
      ['es', 'rojo'],
      ['fr', 'rouge'],
      ['it', 'rosso'],
      ['de', 'rot'],
      ['ja', '赤い'],
      ['ko', '빨간'],
      ['zh', '红色'],
      ['ru', 'красный'],
    ])
      expect(lista(l).get(w), l).toBe(en.get('red'))
  })

  it('os doze meses em ordem; "March" e "May" só com a maiúscula', () => {
    const en = lista('en')
    const meses = 'january february March april May june july august september october november december'
      .split(' ')
      .map((m) => en.get(m)!)
    expect(meses).toEqual(Array.from({ length: 12 }, (_, i) => meses[0] + i))
    expect(en.get('may')).toBeUndefined()
    expect(en.get('march')).not.toBe(meses[2])
  })

  it('a escrita exata vem antes da forma simples', async () => {
    const texto = readFileSync(path.resolve('public/sinal/palavras/en.txt'), 'utf8')
    vi.stubGlobal('fetch', async () => new Response(texto))
    const en = lista('en')
    expect(await desenhoDaPalavra('March,', 'en')).toBe(`palavra:${en.get('March')}`)
    expect(await desenhoDaPalavra('march', 'en')).toBe(`palavra:${en.get('march')}`)
    expect(await desenhoDaPalavra('Red', 'en')).toBe(`palavra:${en.get('red')}`)
    expect(await desenhoDaPalavra('may', 'en')).toBeNull()
    vi.unstubAllGlobals()
  })
})
