/**
 * A CORREÇÃO DETERMINÍSTICA DE NOMES E VOCABULÁRIO (openspec `rota-inteligente-valendo` 3.1, antiga Q.7): corrige só com certeza.
 * O que pesa aqui são os FALSOS POSITIVOS conhecidos: 30 ou mais frases em que a palavra parece um erro de um nome da conversa
 * e está certa, e nenhuma pode ser trocada.
 */
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { chaveDeNome, corrigirNomes, distanciaDeEdicao, nomesDoTexto } from '../src/core/fala/correcaoDeNomes'
import { criarCorretorDeNomes } from '../src/lib/captura/nomesDaSessao'

const NOMES = ['Marcelo', 'Fernanda', 'Gonçalo', 'Valentina', 'Kubernetes', 'Rodrigo']

describe('regra 1: variantes conhecidas', () => {
  const variantes = { marselo: 'Marcelo', cubernetes: 'Kubernetes' }
  it('troca a palavra inteira, sem caixa nem acento, e preserva a caixa de quem escreveu', () => {
    expect(corrigirNomes('Falei com Marselo ontem.', { variantes }).texto).toBe('Falei com Marcelo ontem.')
    expect(corrigirNomes('falei com marselo ontem', { variantes }).texto).toBe('falei com marcelo ontem')
    expect(corrigirNomes('FALEI COM MARSELO', { variantes }).texto).toBe('FALEI COM MARCELO')
    expect(corrigirNomes('Cubernetes é difícil', { variantes }).texto).toBe('Kubernetes é difícil')
  })
  it('não troca pedaço de palavra, nem dentro de endereço, e-mail ou hashtag', () => {
    expect(corrigirNomes('Marselos e marselinho', { variantes }).texto).toBe('Marselos e marselinho')
    expect(
      corrigirNomes('veja https://x.com/marselo e a@marselo.com e #marselo @marselo', { variantes }).trocas,
    ).toEqual([])
  })
  it('variante igual à certa ou vazia não é correção', () => {
    expect(corrigirNomes('Marcelo', { variantes: { marcelo: 'Marcelo', '': 'x' } }).trocas).toEqual([])
  })
  it('a lista de trocas diz o que mudou e por qual regra', () => {
    expect(corrigirNomes('Oi Marselo', { variantes }).trocas).toEqual([
      { de: 'Marselo', para: 'Marcelo', regra: 'variante' },
    ])
  })
})

describe('regra 2: nomes da própria conversa', () => {
  it('maiúscula no meio da frase, a UMA edição de um nome da conversa, vira o nome', () => {
    expect(corrigirNomes('Ontem vi o Marcello na praia', { nomes: NOMES }).texto).toBe('Ontem vi o Marcelo na praia')
    expect(corrigirNomes('Ontem vi a Fernada na praia', { nomes: NOMES }).texto).toBe('Ontem vi a Fernanda na praia') // faltou uma letra
    expect(corrigirNomes('Ontem vi o Goncalo na praia', { nomes: NOMES }).texto).toBe('Ontem vi o Gonçalo na praia') // sem cedilha
    expect(corrigirNomes('Ontem vi a Valentian na praia', { nomes: NOMES }).texto).toBe('Ontem vi a Valentina na praia') // letras trocadas
  })
  it('é determinística e não altera a entrada', () => {
    const entrada = 'Ontem vi o Marcello e o Rodriga'
    const a = corrigirNomes(entrada, { nomes: NOMES })
    const b = corrigirNomes(entrada, { nomes: NOMES })
    expect(a).toEqual(b)
    expect(a.texto).toBe('Ontem vi o Marcelo e o Rodrigo')
    expect(entrada).toBe('Ontem vi o Marcello e o Rodriga')
  })
  it('sem nada a corrigir devolve o MESMO texto', () => {
    const t = 'Nada a fazer aqui'
    expect(corrigirNomes(t, { nomes: NOMES }).texto).toBe(t)
    expect(corrigirNomes('', { nomes: NOMES }).texto).toBe('')
  })
})

/** 34 frases em que NADA pode mudar: a palavra parece um erro de um nome da conversa, ou é o nome certo. */
const FALSOS_POSITIVOS: { frase: string; nomes?: string[] }[] = [
  // Já é o nome (qualquer posição, qualquer caixa de frase).
  { frase: 'Ontem vi o Marcelo na praia' },
  { frase: 'Ontem vi a Fernanda na praia' },
  { frase: 'O Kubernetes reiniciou o serviço' },
  // Começo de frase: a maiúscula não diz nada, são palavras de verdade.
  { frase: 'Marcela chegou cedo' },
  { frase: 'Fernando chegou cedo' },
  { frase: 'Rodrigues chegou cedo' },
  { frase: 'Casa de Marcelo. Marcelos são raros.' },
  { frase: 'Ele saiu. Marcello não ficou' },
  { frase: 'Perguntei! Valentino respondeu' },
  { frase: 'Quem foi?\nFernandes chegou' },
  // Nome curto na conversa: ambíguo demais.
  { frase: 'Hoje vi o Ani na praia', nomes: ['Ana', 'Ivo'] },
  { frase: 'Hoje vi o Ana na praia', nomes: ['Anna'] },
  // Palavra minúscula: não é nome.
  { frase: 'ontem vi o marcello na praia' },
  { frase: 'a fernada foi forte' },
  { frase: 'o rodrigo falou' },
  // Dois candidatos à mesma distância: ambíguo, não adivinha.
  { frase: 'Ontem vi o Maurício na praia', nomes: ['Maurício', 'Mauricio'] },
  { frase: 'Ontem vi o Marcela na praia', nomes: ['Marcelo', 'Marcelu'] },
  // Inicial diferente: o erro do reconhecimento raramente troca a primeira letra.
  { frase: 'Ontem vi o Barcelo na praia' },
  { frase: 'Ontem vi a Hernanda na praia' },
  // Duas edições ou mais: outra palavra.
  { frase: 'Ontem vi o Marcial na praia' },
  { frase: 'Ontem vi a Fernandinha na praia' },
  { frase: 'Ontem vi o Rodolfo na praia' },
  // Sigla, número, endereço.
  { frase: 'A ONU e a NASA falaram' },
  { frase: 'Veja https://exemplo.com/Marcello agora' },
  { frase: 'Escreva para Marcello@exemplo.com hoje' },
  { frase: 'O #Marcello e o @Fernada viralizaram' },
  { frase: 'Chegou às 10:30 com 3.500 pessoas' },
  // Palavras comuns do idioma (a lista vem de fora).
  { frase: 'Vi uma Gonçalo-Mar na costa' },
  { frase: 'Eles disseram Kubernete ontem' },
  // Frases que parecem texto de legenda.
  { frase: 'Obrigado, Marcelo, por vir' },
  { frase: 'Ei, Fernanda, olha isso' },
  { frase: 'Então o Rodrigo disse: não' },
  { frase: '"Marcelo" é o nome dele' },
]

describe('FALSOS POSITIVOS conhecidos: nenhum é corrigido', () => {
  it('há pelo menos 30 casos', () => {
    expect(FALSOS_POSITIVOS.length).toBeGreaterThanOrEqual(30)
  })
  for (const { frase, nomes } of FALSOS_POSITIVOS) {
    it(JSON.stringify(frase), () => {
      const r = corrigirNomes(frase, {
        nomes: nomes ?? NOMES,
        ehComum: (p) => ['kubernete', 'goncalo-mar'].includes(p),
      })
      expect(r.texto).toBe(frase)
      expect(r.trocas).toEqual([])
    })
  }

  it('palavra comum e palavra preservada nunca são corrigidas, nem por variante', () => {
    const r = corrigirNomes('Vi o Marcello e o Marselo', {
      nomes: NOMES,
      variantes: { marselo: 'Marcelo' },
      ehComum: (p) => p === 'marcello',
      preservar: ['Marselo'],
    })
    expect(r.texto).toBe('Vi o Marcello e o Marselo')
  })
})

describe('nomesDoTexto', () => {
  it('só os de maiúscula no meio da frase, 5 letras ou mais, repetidos; o mais frequente primeiro', () => {
    const falas = [
      'Hoje falei com o Marcelo.',
      'Marcelo chegou cedo. Depois o Marcelo saiu com a Fernanda',
      'Vi a Fernanda de novo',
    ]
    expect(nomesDoTexto(falas)).toEqual(['Marcelo', 'Fernanda'])
  })
  it('um erro que aparece uma vez só não vira o nome', () => {
    expect(nomesDoTexto(['Vi o Marcelo', 'Vi o Marcello'])).toEqual([])
  })
})

describe('o corretor da captura (memória da conversa)', () => {
  it('depois de duas ocorrências do nome, a grafia torta da fala seguinte é acertada', () => {
    const c = criarCorretorDeNomes()
    expect(c.corrigir('Ontem vi o Marcelo na praia')).toBe('Ontem vi o Marcelo na praia')
    expect(c.corrigir('Hoje falei com o Marcelo no mercado')).toBe('Hoje falei com o Marcelo no mercado')
    expect(c.corrigir('Amanhã encontro o Marcello de novo')).toBe('Amanhã encontro o Marcelo de novo')
  })
  it('sem nome repetido, não mexe em nada', () => {
    const c = criarCorretorDeNomes()
    expect(c.corrigir('Ontem vi o Marcello na praia')).toBe('Ontem vi o Marcello na praia')
    expect(c.corrigir('Hoje vi o Marcelo na praia')).toBe('Hoje vi o Marcelo na praia')
  })
})

describe('as peças', () => {
  it('distância de edição: troca de vizinhas custa 1, e corta no teto', () => {
    expect(distanciaDeEdicao('valentina', 'valentian')).toBe(1)
    expect(distanciaDeEdicao('marcelo', 'marcello')).toBe(1)
    expect(distanciaDeEdicao('marcelo', 'rodrigo', 1)).toBeGreaterThan(1)
    expect(chaveDeNome('Gonçalo')).toBe('goncalo')
  })
  it('o núcleo não importa React, rede nem DOM (fronteira do core)', () => {
    const fonte = readFileSync('src/core/fala/correcaoDeNomes.ts', 'utf8')
    expect(fonte).not.toMatch(/from ['"](react|\.\.\/\.\.\/(lib|gateway|components))/)
    expect(fonte).not.toMatch(/\b(fetch|document|window|navigator)\b/)
  })
})
