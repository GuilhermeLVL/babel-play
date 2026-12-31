import { describe, expect, it } from 'vitest'

import { encolhe, formaDaJanela, letrasQueCabem } from '../src/core/legendas/formaDaJanela'
import {
  comVozCerta,
  contextoDaFala,
  fimQueCabe,
  minhaFalaDaVez,
  paraDizer,
  separarVozes,
} from '../src/core/legendas/minhaVez'
import { falaParaTraduzir, versoesDaFala } from '../src/core/legendas/outrosJeitos'

const f = (id: string, lado: 'eles' | 'voce', original: string, lang = 'en', traducao = '') => ({
  id,
  lado,
  original,
  lang,
  traducao,
})

describe('a sua vez', () => {
  it('quem falou no próprio idioma lê grande a tradução; quem já falou no outro, a própria frase', () => {
    expect(paraDizer(f('1', 'voce', 'Estou atrasado', 'pt', 'I am late'), 'pt-BR', 'en')).toEqual({
      dizer: 'I am late',
      langDizer: 'en',
      pensei: 'Estou atrasado',
      jaFalou: false,
    })
    expect(paraDizer(f('1', 'voce', 'I am late', 'en', 'Estou atrasado'), 'pt-BR', 'en')).toMatchObject({
      dizer: 'I am late',
      pensei: 'Estou atrasado',
      jaFalou: true,
    })
  })

  it('enquanto a pessoa fala, não mostra tradução pela metade', () => {
    expect(paraDizer({ ...f('1', 'voce', 'Estou', 'pt', 'I am'), parcial: true }, 'pt-BR', 'en').dizer).toBe('')
  })

  it('separa as duas vozes', () => {
    const l = [f('1', 'eles', 'Hi'), f('2', 'voce', 'Oi', 'pt'), f('3', 'eles', 'Bye')]
    expect(separarVozes(l).deles.map((x) => x.id)).toEqual(['1', '3'])
    expect(separarVozes(l).minha?.id).toBe('2')
  })

  it('ler a frase em voz alta não apaga a frase que está sendo lida', () => {
    const l = [f('1', 'voce', 'Estou atrasado', 'pt', 'I am late'), f('2', 'voce', 'I am late', 'en')]
    expect(minhaFalaDaVez(l, 'pt-BR')?.id).toBe('1')
    expect(minhaFalaDaVez(l.slice(1), 'pt-BR')?.id).toBe('2')
    expect(minhaFalaDaVez([], 'pt-BR')).toBeNull()
  })

  it('só com o microfone, é da pessoa o que está no idioma dela', () => {
    const l = [f('1', 'voce', 'Hello'), f('2', 'voce', 'Olá', 'pt-BR')]
    expect(comVozCerta(l, false, 'pt').map((x) => x.lado)).toEqual(['eles', 'voce'])
    expect(comVozCerta(l, true, 'pt')).toBe(l)
  })

  it('o contexto são as linhas ditas antes, sem as que ainda chegam', () => {
    const l = [f('1', 'eles', 'A'), f('2', 'eles', 'B'), { ...f('3', 'eles', 'C'), parcial: true }, f('4', 'voce', 'D')]
    expect(contextoDaFala(l, '4')).toEqual(['A', 'B'])
  })

  it('corta o começo sem partir palavra', () => {
    expect(fimQueCabe('curta', 20)).toBe('curta')
    expect(fimQueCabe('We should leave before the rain starts', 17)).toBe('… the rain starts')
  })
})

describe('a forma da janela', () => {
  it('sai do tamanho', () => {
    expect(formaDaJanela({ largura: 640, altura: 110 })).toBe('tira')
    expect(formaDaJanela({ largura: 440, altura: 320 })).toBe('cartao')
    expect(formaDaJanela({ largura: 340, altura: 620 })).toBe('coluna')
    expect(formaDaJanela({ largura: 900, altura: 520 })).toBe('grande')
    expect(formaDaJanela(null)).toBe('cartao')
  })
  it('mais janela, mais letras; fala comprida encolhe', () => {
    expect(letrasQueCabem('tira', { largura: 900, altura: 110 })).toBeGreaterThan(
      letrasQueCabem('tira', { largura: 480, altura: 110 }),
    )
    expect(encolhe(40)).toBe(1)
    expect(encolhe(200)).toBeLessThan(encolhe(90))
  })
})

describe('outros jeitos de dizer, sem modelo de linguagem', () => {
  const versao = (fala: string, jeito: string) => versoesDaFala(fala, 'pt-BR').find((v) => v.jeito === jeito)?.frases

  it('tira a hesitação e a gíria antes de traduzir, sem mudar a ideia', () => {
    expect(
      falaParaTraduzir('é então o que eu queria dizer é que tipo a gente precisa testar antes sabe', 'pt-BR'),
    ).toBe('A gente precisa testar antes.')
    expect(falaParaTraduzir('Tô com fome, bora comer?', 'pt')).toBe('Estou com fome, vamos comer?')
    expect(falaParaTraduzir('Foi mal o atraso, o trânsito parou.', 'pt')).toBe(
      'Desculpe pelo atraso, o trânsito parou.',
    )
    expect(falaParaTraduzir('Esse prazo não dá.', 'pt')).toBe('Esse prazo não é suficiente.')
    expect(falaParaTraduzir('Hoje não dá pra sair.', 'pt')).toBe('Hoje não é possível sair.')
    expect(falaParaTraduzir('eu queria é remarcar', 'pt')).toBe('Eu gostaria de remarcar.')
  })

  it('não estraga o que não é hesitação', () => {
    for (const f of [
      'É caro demais.',
      'Você sabe onde fica o banco?',
      'Que tipo de carro é esse?',
      'Acho que você pode entrar.',
      'Pedi o prato, o suco e a conta.',
      'Então é isso.',
    ])
      expect(falaParaTraduzir(f, 'pt-BR'), f).toBe(f === 'Então é isso.' ? 'Então é isso.' : f)
  })

  it('separa a pergunta que a transcrição colou', () => {
    expect(falaParaTraduzir('acho que não entendi direito você pode explicar de novo', 'pt')).toBe(
      'Acho que não entendi direito. Você pode explicar de novo?',
    )
  })

  it('fala comprida vira frases curtas, com tudo o que ela disse', () => {
    expect(
      versao('O sistema caiu ontem, aí a equipe ficou até tarde e por isso eu queria pedir mais um dia.', 'partes'),
    ).toEqual(['O sistema caiu ontem.', 'A equipe ficou até tarde.', 'Eu gostaria de pedir mais um dia.'])
    expect(versao('Bom dia.', 'partes')).toBeUndefined()
  })

  it('o formal troca o registro', () => {
    expect(versao('Posso entrar?', 'formal')).toEqual(['Eu poderia entrar?'])
    expect(versao('Você pode repetir?', 'formal')).toEqual(['Você poderia, por favor, repetir?'])
  })

  it('em idioma sem regras a fala vai como veio, e as partes saem da pontuação', () => {
    expect(falaParaTraduzir('Euh, on y va', 'fr')).toBe('Euh, on y va')
    expect(versoesDaFala('Il est tard. On y va.', 'fr')).toEqual([
      { jeito: 'partes', frases: ['Il est tard.', 'On y va.'] },
    ])
  })
})
