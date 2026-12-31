/** O desenho só aparece quando a frase usa a palavra no sentido dele (openspec `desenhos-que-se-entendem`). */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import { corDeVerdade } from '../src/core/sinal/desenhosNaHora'
import { palavrasDaFala } from '../src/core/sinal/palavrasDaFala'
import { numeroEscrito } from '../src/core/sinal/palavrasNaHora'
import { emOutroSentido } from '../src/core/sinal/sentidoDaPalavra'
import { type Achado, desenhoDaPalavra, desenhosDaFala, formasDaPalavra, lerLista } from '../src/lib/sinal/palavras'
import { fileirasDeBolinhas } from '../src/lib/sinal/pintarNaHora'

const lista = (l: string) => lerLista(readFileSync(path.resolve('public/sinal/palavras', `${l}.txt`), 'utf8'))
const de = (m: Map<string, Achado>, w: string, l: string) =>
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
    const numeros = new Map<Achado, string>()
    for (const item of usadas.split(' ')) {
      const [w, tem] = item.split(':')
      const n = de(en, w, 'en')
      if (tem === '0') {
        expect(n, w).toBeUndefined()
        continue
      }
      expect(n, w).toBeDefined()
      if (typeof n === 'number') expect(existsSync(path.resolve(`public/sinal/desenhos/${n}.webp`)), w).toBe(true)
      expect(numeros.get(n!), `${w} divide o desenho com ${numeros.get(n!)}`).toBeUndefined()
      numeros.set(n!, w)
    }
  })

  it('nenhum desenho apontado falta, e o mesmo número vale para a mesma ideia', () => {
    const [en, pt, es, de_, zh] = ['en', 'pt', 'es', 'de', 'zh'].map(lista)
    for (const m of [en, pt, es, de_, zh])
      for (const n of new Set(m.values()))
        if (typeof n === 'number')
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

describe('números, meses e cores feitos na hora', () => {
  const comLista = async (l: string, faz: () => Promise<void>) => {
    const texto = readFileSync(path.resolve('public/sinal/palavras', `${l}.txt`), 'utf8')
    vi.stubGlobal('fetch', async () => new Response(texto))
    await faz()
    vi.unstubAllGlobals()
  }
  const daFala = async (texto: string, l: string) =>
    (await desenhosDaFala(palavrasDaFala(texto, l), l, texto)).filter((p) => p.nome).map((p) => [p.palavra, p.nome])

  it('a mesma cor em cada idioma, e a cor é a de verdade', () => {
    for (const [l, w] of [
      ['en', 'red'],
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
      expect(lista(l).get(w), l).toBe('cor:d9292b')
    expect(corDeVerdade('cor:d9292b')).toBe('#d9292b')
    expect(corDeVerdade('palavra:12')).toBeUndefined()
  })

  it('os doze meses em ordem, em cada idioma que os escreve; "March" e "May" só com a maiúscula', () => {
    for (const l of ['en', 'pt', 'es', 'fr', 'it', 'de', 'ja', 'ko', 'zh', 'ru'])
      expect(new Set([...lista(l).values()].filter((n) => `${n}`.startsWith('mes:'))).size, l).toBe(12)
    const en = lista('en')
    expect(en.get('March')).toBe('mes:3')
    expect(en.get('march')).not.toBe('mes:3')
    expect(en.get('may')).toBeUndefined()
  })

  it('todo número de 2 a 99 tem palavra em cada idioma, menos o que também é outra coisa', () => {
    const faltam = { fr: [9], it: [6], ko: [10] } as Record<string, number[]>
    for (const l of ['en', 'pt', 'es', 'fr', 'it', 'de', 'ja', 'ko', 'zh', 'ru']) {
      const tem = new Set(lista(l).values())
      const sem = Array.from({ length: 98 }, (_, i) => i + 2).filter((n) => !tem.has(`numero:${n}`))
      expect(sem, l).toEqual(faltam[l] ?? [])
    }
  })

  it('o que está em algarismos vale em qualquer idioma', async () => {
    for (const w of ['7', '37', '1995', '1,000', '10:30', '50%', '21st', '2.5'])
      expect(numeroEscrito(w), w).toBe(`numero:${w}`)
    for (const w of ['mp3', 'a1', '1234567890', '', '--']) expect(numeroEscrito(w), w).toBeNull()
    expect(await desenhoDaPalavra('(37),', 'ar')).toBe('numero:37')
  })

  it('no inglês: a escrita exata, o número por extenso inteiro e o tom da cor', () =>
    comLista('en', async () => {
      expect(await desenhoDaPalavra('March,', 'en')).toBe('mes:3')
      expect(await desenhoDaPalavra('march', 'en')).toBe(`palavra:${lista('en').get('march')}`)
      expect(await desenhoDaPalavra('Red', 'en')).toBe('cor:d9292b')
      expect(await desenhoDaPalavra('may', 'en')).toBeNull()
      expect(await desenhoDaPalavra('thirty seven', 'en')).toBe('numero:37')
      expect(await daFala('She is thirty-seven.', 'en')).toEqual([['thirty-seven', 'numero:37']])
      const [[palavra, azul]] = await daFala('A light blue one', 'en')
      expect(palavra).toBe('light blue')
      expect(azul).toBe('cor:92b1ec')
      expect(await desenhoDaPalavra('dark green', 'en')).toBe('cor:1a5725')
      /* luz vermelha não é vermelho claro, e a laranja sozinha é a fruta */
      expect((await daFala('a red light', 'en'))[0]).toEqual(['red', 'cor:d9292b'])
      expect(await desenhoDaPalavra('orange', 'en')).toMatch(/^palavra:/)
      expect(await desenhoDaPalavra('light orange', 'en')).toMatch(/^cor:/)
      expect(await daFala('In 1995 I had 1,000 books', 'en')).toContainEqual(['1995', 'numero:1995'])
      expect(await daFala('In 1995 I had 1,000 books', 'en')).toContainEqual(['1,000', 'numero:1,000'])
    }))

  it('nos outros idiomas: o "e" do meio, o tom depois da cor e o tom grudado', async () => {
    await comLista('pt', async () => {
      expect(await daFala('trinta e sete', 'pt')).toEqual([['trinta e sete', 'numero:37']])
      expect(await daFala('vinte e um', 'pt')).toEqual([['vinte e um', 'numero:21']])
      expect(await desenhoDaPalavra('azul-claro', 'pt')).toBe('cor:92b1ec')
      expect((await daFala('uma saia azul escura', 'pt')).at(-1)?.[0]).toBe('azul escura')
    })
    await comLista('fr', async () =>
      expect(await daFala('quatre-vingt-dix-neuf', 'fr')).toEqual([['quatre-vingt-dix-neuf', 'numero:99']]),
    )
    await comLista('de', async () => {
      expect(await desenhoDaPalavra('hellgrün', 'de')).toMatch(/^cor:/)
      expect(await desenhoDaPalavra('siebenunddreißig', 'de')).toBe('numero:37')
    })
    await comLista('zh', async () => expect(await desenhoDaPalavra('浅蓝', 'zh')).toBe('cor:92b1ec'))
  })

  it('até 20 há bolinhas para contar', () => {
    expect([1, 5, 7, 10, 13, 20, 21].map(fileirasDeBolinhas)).toEqual([[1], [5], [4, 3], [5, 5], [10, 3], [10, 10], []])
    for (let n = 1; n <= 20; n++) expect(fileirasDeBolinhas(n).reduce((a, b) => a + b)).toBe(n)
  })
})
