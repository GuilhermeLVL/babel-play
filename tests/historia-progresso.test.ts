// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest'

import { capituloAtual, chaveDoCapitulo, gravarProgresso, lerProgresso } from '../src/lib/historia/progresso'

const LIVRO = 'um-livro'
const p = (trecho: number) => ({ ep: 0, trecho, vistos: {} })

beforeEach(() => localStorage.clear())

it('cada capítulo guarda o seu lugar, e o primeiro usa o id do livro', () => {
  gravarProgresso(chaveDoCapitulo(LIVRO, 0), p(4))
  gravarProgresso(chaveDoCapitulo(LIVRO, 1), p(7))
  expect(lerProgresso(LIVRO).trecho).toBe(4)
  expect(lerProgresso(chaveDoCapitulo(LIVRO, 1)).trecho).toBe(7)
})

it('abre no capítulo mais adiantado já começado, e no primeiro se nenhum foi', () => {
  expect(capituloAtual(LIVRO, 2)).toBe(0)
  gravarProgresso(LIVRO, p(1))
  expect(capituloAtual(LIVRO, 2)).toBe(0)
  gravarProgresso(chaveDoCapitulo(LIVRO, 1), p(0))
  expect(capituloAtual(LIVRO, 2)).toBe(1)
})

it('progresso corrompido não derruba: começa do zero', () => {
  localStorage.setItem('frasy.historias.progresso', '[1,')
  expect(lerProgresso(LIVRO).trecho).toBe(0)
  expect(capituloAtual(LIVRO, 2)).toBe(0)
})
