import { describe, expect, it } from 'vitest'

import {
  baralhosEmUso,
  chaveDoBaralho,
  ehBandeiraValida,
  MAX_NOME_DE_BARALHO,
  normalizarNomeDeBaralho,
} from '../src/core/palavras/baralhosPessoais'

describe('baralhos pessoais e bandeira', () => {
  it('limpa o nome e recusa vazio, longo ou com caractere de controle', () => {
    expect(normalizarNomeDeBaralho('  Viagem   2027 ')).toBe('Viagem 2027')
    expect(normalizarNomeDeBaralho('   ')).toBeNull()
    expect(normalizarNomeDeBaralho('x'.repeat(MAX_NOME_DE_BARALHO + 1))).toBeNull()
    expect(normalizarNomeDeBaralho('x'.repeat(MAX_NOME_DE_BARALHO))).not.toBeNull()
    expect(normalizarNomeDeBaralho('a\u0007b')).toBeNull()
  })
  it('compara sem caixa e sem acento', () => {
    expect(chaveDoBaralho('Música')).toBe(chaveDoBaralho('musica'))
  })
  it('conta os baralhos em uso, do maior para o menor', () => {
    const r = baralhosEmUso([
      { baralhoPessoal: 'Viagem' },
      { baralhoPessoal: 'viagem' },
      { baralhoPessoal: 'Música' },
      { baralhoPessoal: null },
      {},
    ])
    expect(r).toEqual([
      { nome: 'Viagem', cartoes: 2 },
      { nome: 'Música', cartoes: 1 },
    ])
  })
  it('só 1 a 7 é bandeira', () => {
    expect([0, 1, 7, 8, 2.5, '3', null].map(ehBandeiraValida)).toEqual([false, true, true, false, false, false, false])
  })
})
