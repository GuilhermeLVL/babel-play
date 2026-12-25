import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { errosDoPacote } from '../src/core/historia/conferir'
import { montarRodadas, partirNaPalavra } from '../src/core/historia/jogo'
import { minutosDoEpisodio, type PacoteDaHistoria } from '../src/core/historia/tipos'
import { capitulosDaHistoria } from '../src/lib/historia/pacotes'

const RAIZ = path.resolve('public/historias')
const pacotes = readdirSync(RAIZ).map((nome) => ({
  nome,
  pasta: path.join(RAIZ, nome),
  pacote: JSON.parse(readFileSync(path.join(RAIZ, nome, 'pacote.json'), 'utf8')) as PacoteDaHistoria,
}))
const catalogo = JSON.parse(readFileSync(path.resolve('public/catalogo/livros.json'), 'utf8')) as {
  livros: { id: string }[]
}

describe.each(pacotes)('o pacote $nome', ({ nome, pasta, pacote }) => {
  it('tem texto, tempos, desenhos e alvos que combinam', () => {
    expect(errosDoPacote(pacote)).toEqual([])
  })

  it('tem todos os arquivos que promete', () => {
    const arquivos = [...pacote.episodios, pacote.resumo].flatMap((e) => Object.values(e.vozes).flatMap((v) => v.audio))
    const faltam = [
      'cenas.webp',
      'desenhos.webp',
      ...(pacote.capitulo === 1 ? ['porta.webp'] : []),
      ...arquivos,
    ].filter((a) => !existsSync(path.join(pasta, a)))
    expect(faltam).toEqual([])
  })

  it('é de um livro do catálogo, e só para quem lê a tradução dele', () => {
    expect(catalogo.livros.some((l) => l.id === pacote.livro)).toBe(true)
    const capitulos = capitulosDaHistoria(pacote.livro, `${pacote.traducao}-BR`)
    expect(capitulos?.[pacote.capitulo - 1]).toBe(`/historias/${nome}/`)
    expect(capitulosDaHistoria(pacote.livro, 'ja')).toBeNull()
  })

  it('tem episódios curtos, cada um com jogo completo', () => {
    for (const e of pacote.episodios) {
      expect(minutosDoEpisodio(e)).toBeLessThanOrEqual(5)
      /* Todo sorteio serve: palavras com o mesmo desenho nunca caem na mesma rodada. */
      for (let i = 0; i < 200; i++)
        for (const r of montarRodadas(e)) expect(new Set(r.opcoes.map((o) => o.d)).size).toBe(3)
      const rodadas = montarRodadas(e)
      expect(rodadas.map((r) => r.tipo)).toEqual(['desenho', 'frase', 'desenho', 'frase', 'desenho'])
      expect(new Set(rodadas.map((r) => r.certa.en)).size).toBe(5)
      for (const r of rodadas) {
        expect(r.opcoes).toContain(r.certa)
        expect(new Set(r.opcoes.map((o) => o.d)).size).toBe(3)
        if (r.tipo === 'frase') expect(partirNaPalavra(e.trechos[r.trecho!].en, r.certa.en)).not.toBeNull()
      }
    }
  })
})

it('livro sem história não oferece história', () => {
  expect(capitulosDaHistoria('pg-1513', 'pt-BR')).toBeNull()
  expect(capitulosDaHistoria('toString', 'pt-BR')).toBeNull()
})

it('partir na palavra não confunde pedaço de palavra', () => {
  expect(partirNaPalavra('A caterpillar and a cat.', 'cat')).toEqual(['A caterpillar and a ', 'cat', '.'])
  expect(partirNaPalavra('A caterpillar.', 'cat')).toBeNull()
})
