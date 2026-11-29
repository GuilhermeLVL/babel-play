/**
 * OS TEXTOS DOS JOGOS NOS TRÊS CATÁLOGOS (tarefa 8.4 de `polimento-movimento`).
 *
 * `src/data/polimento/jogos-textos.json` traz a explicação em três telas e a miniatura de cada jogo, em
 * português, como o protótipo as escreve. O app as traduz no ponto de uso (`textosDoJogo`), então uma
 * frase nova no JSON sem tradução volta ao português em silêncio. Este teste é o que acusa.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import {
  contagemDoPlacar,
  nomeCurtoDoJogo,
  sobrancelhaNoDesenho,
  textosDoJogo,
} from '../src/components/minigames/polimento/textos'
import dados from '../src/data/polimento/jogos-textos.json'
import { registrarCatalogo, usarIdioma } from '../src/lib/i18n'

const lerCatalogo = (lang: string): Record<string, string> =>
  JSON.parse(readFileSync(join(__dirname, '..', 'public', 'i18n', `${lang}.json`), 'utf8'))

/** Todas as frases em português da tabela que passam por `t()` na tela. */
function frasesDaTabela(): string[] {
  const fora = new Set<string>()
  for (const v of Object.values(dados as unknown as Record<string, any>)) {
    for (const f of ['titulo', 'instr', 'treina', 'rodada']) fora.add(v[f])
    for (const p of [...v.passos, ...v.paragrafos]) fora.add(p)
    for (const [, x] of v.niveis) fora.add(x)
    for (const a of v.ajudas) {
      fora.add(a.nome)
      fora.add(a.custo)
      if (a.txt) fora.add(a.txt)
    }
  }
  return [...fora]
}

afterEach(async () => {
  await usarIdioma('pt')
})

describe('os textos dos jogos, nos catálogos', () => {
  for (const lang of ['en', 'es', 'ar']) {
    it(`${lang}: toda frase da explicação em três telas tem tradução`, () => {
      const cat = lerCatalogo(lang)
      const sem = frasesDaTabela().filter((f) => !cat[f])
      expect(sem).toEqual([])
    })

    it(`${lang}: a tradução guarda a marcação e os números da frase original`, () => {
      const cat = lerCatalogo(lang)
      const marcas = (s: string) => (s.match(/<\/?\w+[^>]*>/g) ?? []).join('')
      for (const f of frasesDaTabela()) {
        expect(marcas(cat[f]), f).toBe(marcas(f))
      }
      /* "Rodada · 8 bolas": quem troca o número é `sobrancelhaNoDesenho`, que pega o primeiro. */
      for (const f of frasesDaTabela().filter((x) => /^Rodada · \d/.test(x))) {
        expect(cat[f].match(/\d+/)?.[0], f).toBe(f.match(/\d+/)?.[0])
      }
    })
  }
})

describe('textosDoJogo traduz para mostrar e guarda o português para a lógica', () => {
  it('em português nada muda', () => {
    expect(textosDoJogo('memory')?.titulo).toBe('Memória: palavra e tradução')
  })

  it('em inglês: título, passos, níveis e ajudas vêm do catálogo; o nome da ajuda segue o original', async () => {
    registrarCatalogo('en', lerCatalogo('en'))
    await usarIdioma('en')
    const m = textosDoJogo('memory')
    expect(m?.titulo).toBe('Memory: word and translation')
    expect(m?.passos[0]).toBe('Tap two cards to flip them.')
    expect(m?.niveis.map(([n]) => n)).toEqual(['facil', 'medio', 'dificil'])
    expect(m?.niveis[1][1]).toBe("The game's normal rule")
    /* A lógica (`vezesDaAjuda`, o ícone) lê o português: `nome` e `resto` não são traduzidos aqui. */
    expect(m?.ajudas[0].nome).toBe('Espiar')
    expect(m?.ajudas[0].custo).toBe('resets the combo')
  })

  it('o idioma que troca refaz a vista, sem ficar presa à anterior', async () => {
    registrarCatalogo('en', lerCatalogo('en'))
    registrarCatalogo('es', lerCatalogo('es'))
    await usarIdioma('en')
    expect(textosDoJogo('blitz')?.titulo).toBe('Lightning duel (against the clock)')
    await usarIdioma('es')
    expect(textosDoJogo('blitz')?.titulo).toBe('Duelo relámpago (contra el reloj)')
    await usarIdioma('pt')
    expect(textosDoJogo('blitz')?.titulo).toBe('Duelo relâmpago (contra o tempo)')
  })

  it('nome do jogo, contagem do placar e sobrancelha seguem o idioma', async () => {
    registrarCatalogo('en', lerCatalogo('en'))
    await usarIdioma('en')
    expect(nomeCurtoDoJogo('tenis')).toBe('Rally')
    expect(contagemDoPlacar(3, 8, 'bolas')).toBe('3 of 8 balls')
    expect(sobrancelhaNoDesenho('tenis', 10, 'x')).toBe('Round · 10 balls')
    await usarIdioma('pt')
    expect(contagemDoPlacar(3, 8, 'bolas')).toBe('3 de 8 bolas')
    expect(sobrancelhaNoDesenho('tenis', 10, 'x')).toBe('Rodada · 10 bolas')
  })
})
