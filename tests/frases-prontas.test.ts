/** O BANCO DE FRASES PRONTAS: completo nos seis idiomas, sem duas situações para a mesma fala, e só com a frase inteira. */
import { describe, expect, it } from 'vitest'

import { frasePronta } from '../src/core/legendas/fala/frasesProntas'
import banco from '../src/core/legendas/fala/frasesProntas.json'

const LINGUAS = ['pt', 'en', 'es', 'fr', 'de', 'it'] as const
type Uma = { natural: string; formal: string; fala?: string[] }
const todas = banco as unknown as ({ id: string } & Record<(typeof LINGUAS)[number], Uma>)[]

describe('o banco', () => {
  it('cada situação tem natural e formal, diferentes, nos seis idiomas, e pontuação no fim', () => {
    for (const s of todas)
      for (const l of LINGUAS) {
        expect(s[l], `${s.id} ${l}`).toBeTruthy()
        expect(s[l].natural, `${s.id} ${l}`).toMatch(/[.!?]$/)
        expect(s[l].formal, `${s.id} ${l}`).toMatch(/[.!?]$/)
        expect(s[l].natural, `${s.id} ${l}`).not.toBe(s[l].formal)
        if (l === 'es' && s[l].natural.endsWith('?')) expect(s[l].natural).toContain('¿')
      }
  })
  it('toda fala cadastrada acha a própria situação (nenhuma repetida em outra)', () => {
    for (const l of ['pt', 'en', 'es'] as const)
      for (const s of todas)
        for (const f of s[l].fala ?? [])
          expect(frasePronta(f, l, l === 'en' ? 'pt' : 'en')?.pensei.natural, `${l}: ${f}`).toBe(s[l].natural)
  })
})

describe('a busca', () => {
  it('ignora hesitação, gíria, acento, pontuação e "por favor"', () => {
    expect(frasePronta('Hum, então, me traz a conta, por favor?', 'pt-BR', 'en-US')?.dizer.natural).toBe(
      'Can we get the check?',
    )
    expect(frasePronta('Eh, no entendí', 'es', 'fr')?.dizer.formal).toBe("Excusez-moi, je n'ai pas bien compris.")
    expect(frasePronta('Foi mal o atraso!', 'pt', 'en')?.dizer.natural).toBe("Sorry I'm late!")
    expect(frasePronta('I’m lost', 'en', 'es')?.dizer.natural).toBe('Creo que me perdí.')
  })
  it('frase parecida não serve: trocaria o que a pessoa disse', () => {
    expect(frasePronta('Não entendi a segunda parte do contrato.', 'pt', 'en')).toBeNull()
    expect(frasePronta('A conta de luz chegou.', 'pt', 'en')).toBeNull()
    expect(frasePronta('Não estou com fome.', 'pt', 'en')).toBeNull()
    expect(frasePronta('Obrigado', 'pt', 'ja')).toBeNull()
    expect(frasePronta('Obrigado', 'pt', 'pt-BR')).toBeNull()
  })
})
