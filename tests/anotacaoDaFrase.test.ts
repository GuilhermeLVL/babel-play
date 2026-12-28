/** AS ANOTAÇÕES DAS GRAVAÇÕES guardadas pelo modo de leitura antigo: o app não cria novas, mas as lê (história da palavra e relatório). */
import { describe, expect, it } from 'vitest'

import { lerAnotacoes } from '../src/lib/leitura/anotacaoDaFrase'

describe('lerAnotacoes', () => {
  it('lê as antigas (por palavra) e as por frase da mesma chave', () => {
    const porPalavra = { id: 'a', type: 'highlight', textIndex: 2, wordIndex: 'w-3', wordText: 'roadmap', createdAt: 1 }
    const porFrase = { id: 'b', type: 'frase', textIndex: 1, tipo: 'vocab', createdAt: 3 }
    expect(lerAnotacoes(JSON.stringify([porPalavra, porFrase])).map((a) => a.id)).toEqual(['a', 'b'])
  })

  it('disco estranho vira lista vazia, sem quebrar a tela', () => {
    expect(lerAnotacoes('{"x":1}')).toEqual([])
    expect(lerAnotacoes('não é json')).toEqual([])
    expect(lerAnotacoes(JSON.stringify([null, { id: 3 }]))).toEqual([])
  })
})
