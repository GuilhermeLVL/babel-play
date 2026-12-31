/** AS REGRAS DE FALA POR IDIOMA: o mesmo motor, um arquivo de dados por idioma. */
import { describe, expect, it } from 'vitest'

import { falaParaTraduzir, versoesDaFala } from '../src/core/legendas/outrosJeitos'

const jeito = (fala: string, lang: string, qual: string) =>
  versoesDaFala(fala, lang).find((v) => v.jeito === qual)?.frases

describe('a fala limpa, com o mesmo sentido', () => {
  it.each([
    ['es', 'eh, bueno, yo quería pedir un café porfa', 'Me gustaría pedir un café por favor.'],
    ['es', 'este, creo que el plazo no alcanza, ¿sabes?', 'Creo que el plazo no es suficiente.'],
    [
      'es',
      'no entendí bien lo que dijiste me puedes explicar otra vez',
      'No entendí bien lo que dijiste. ¿Me puedes explicar otra vez?',
    ],
    ['es', 'Este libro es mío.', 'Este libro es mío.'],
    ['en', "um, so, I'm gonna be late, my bad", "I'm going to be late, sorry."],
    [
      'en',
      "I didn't really get what you said can you explain it again",
      "I didn't really get what you said. Can you explain it again?",
    ],
    ['en', "You're coming, right?", "You're coming, right?"],
    ['pt', 'o prazo não dá, sabe?', 'O prazo não é suficiente.'],
    ['pt', 'Você sabe?', 'Você sabe?'],
    ['pt', 'Ele não sabe.', 'Ele não sabe.'],
    ['pt', 'O meu irmão mais velho sabe.', 'O meu irmão mais velho sabe.'],
    ['pt', 'queria remarcar a reunião', 'Eu gostaria de mudar a reunião.'],
    ['pt', 'pode deixar comigo', 'Eu cuido disso.'],
    ['fr', 'Euh, je ne sais pas.', 'Euh, je ne sais pas.'],
  ])('%s: %s', (lang, fala, limpa) => expect(falaParaTraduzir(fala, lang)).toBe(limpa))
})

/* Isto passa em toda legenda traduzida no aparelho. Em 31/12/2026 "bom dia a todos" ia ao tradutor como "dia a todos". */
describe('frase de verdade não perde palavra nem muda de sentido', () => {
  const nua = (s: string) => s.replace(/[.!?]+$/, '').toLowerCase()
  it.each([
    ['pt', 'bom dia a todos'],
    ['pt', 'bom trabalho, pessoal'],
    ['pt', 'assim que eu chegar te ligo'],
    ['pt', 'olha o carro!'],
    ['pt', 'gente boa demais'],
    ['pt', 'cara ou coroa?'],
    ['pt', 'valeu a pena'],
    ['pt', 'ele foi mal na prova'],
    ['pt', 'o que isso quer dizer?'],
    ['pt', 'isso não quer dizer nada'],
    ['pt', 'a primeira coisa é que eu preciso de água'],
    ['pt', 'ele queria comer'],
    ['pt', 'você queria sair?'],
    ['pt', 'que tipo o cachorro é?'],
    ['pt', 'o rádio está ligado'],
    ['pt', 'aí está ele'],
    ['pt', 'muito muito bom'],
    ['pt', 'tchau tchau'],
    ['en', 'well done'],
    ['en', 'so much fun'],
    ['en', 'look at this'],
    ['en', 'you know what I mean'],
    ['en', 'I mean it'],
    ['en', 'I kind of like it'],
    ['en', 'What a mess!'],
    ['en', 'he is like the wind'],
    ['en', 'it was my bad idea'],
    ['en', 'oh my god'],
    ['en', 'no no no'],
    ['es', 'mira el perro'],
    ['es', 'a ver la película'],
    ['es', 'quiero decir algo'],
    ['es', 'él quería comer'],
    ['es', 'no me da tiempo'],
  ])('%s: %s', (lang, fala) => expect(nua(falaParaTraduzir(fala, lang))).toBe(nua(fala)))
})

describe('as versões', () => {
  it('frases curtas não deixam um "e" pendurado', () => {
    expect(
      jeito(
        'o sea, el proyecto se retrasó porque el cliente cambió todo, y entonces no me da tiempo a terminar',
        'es',
        'partes',
      ),
    ).toEqual(['El proyecto se retrasó.', 'Porque el cliente cambió todo.', 'No tengo tiempo para terminar.'])
    expect(
      jeito('the client changed everything so we gotta redo it, but I think we can finish by Friday', 'en', 'partes'),
    ).toEqual(['The client changed everything.', 'We have to redo it.', 'But I think we can finish by Friday.'])
  })
  it('o formal não repete o "por favor" nem muda um convite em pergunta', () => {
    expect(jeito('Can you repeat that more slowly, please?', 'en', 'formal')).toEqual([
      'Could you please repeat that more slowly?',
    ])
    expect(jeito('Você pode repetir mais devagar, por favor?', 'pt', 'formal')).toEqual([
      'Você poderia, por favor, repetir mais devagar?',
    ])
    expect(jeito('Me puedes explicar otra vez', 'es', 'formal')).toEqual([
      'Podría usted, por favor, explicarme otra vez.',
    ])
    expect(jeito('Vamos deixar isso para depois.', 'pt', 'formal')).toBeUndefined()
    expect(jeito('Vamos comer alguma coisa?', 'pt', 'formal')).toEqual(['Você gostaria de comer alguma coisa?'])
    expect(jeito("Sorry I'm late.", 'en', 'formal')).toEqual(['I apologize for being late.'])
  })
})
