import { expect, it } from 'vitest'

import { numerosDoTexto } from '../src/core/leitura/numerosPorExtenso'
import { prepararTextoParaVoz } from '../src/core/leitura/prepararTextoParaVoz'

it.each([
  ['es', 0, 'cero'],
  ['es', 21, 'veintiuno'],
  ['es', 45, 'cuarenta y cinco'],
  ['es', 100, 'cien'],
  ['es', 101, 'ciento uno'],
  ['es', 1987, 'mil novecientos ochenta y siete'],
  ['es', 21000, 'veintiún mil'],
  ['es', 31500, 'treinta y un mil quinientos'],
  ['fr', 21, 'vingt et un'],
  ['fr', 71, 'soixante et onze'],
  ['fr', 80, 'quatre-vingts'],
  ['fr', 81, 'quatre-vingt-un'],
  ['fr', 91, 'quatre-vingt-onze'],
  ['fr', 200, 'deux cents'],
  ['fr', 1987, 'mille neuf cent quatre-vingt-sept'],
  ['fr', 80000, 'quatre-vingt mille'],
  ['it', 3, 'tre'],
  ['it', 21, 'ventuno'],
  ['it', 23, 'ventitré'],
  ['it', 28, 'ventotto'],
  ['it', 1987, 'millenovecentoottantasette'],
  ['it', 2000, 'duemila'],
] as const)('%s: %i é "%s"', (idioma, n, extenso) => {
  expect(numerosDoTexto(`${n}`, idioma)).toBe(extenso)
})

it('só troca o inteiro solto, e o fim da frase não atrapalha', () => {
  expect(prepararTextoParaVoz('Nació en 1987.', 'es')).toBe('Nació en mil novecientos ochenta y siete.')
  for (const t of ['3,14', 'B12', '10:30', '1.500', '50%', '2024-12-28', '1234567'])
    expect(numerosDoTexto(t, 'es')).toBe(t)
  /* Os idiomas sem extenso seguem com o algarismo. */
  expect(prepararTextoParaVoz('Im Jahr 1987.', 'de')).toBe('Im Jahr 1987.')
})
