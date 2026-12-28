import { describe, expect, it } from 'vitest'

import { crescimentoDaTela } from '../src/lib/dispositivo/crescimentoDaTela'

describe('a tela grande', () => {
  it.each([
    [390, 844, 1],
    [1352, 728, 1],
    [1920, 1080, 1.15],
    [2560, 1440, 1.35],
    /* janela larga e baixa: crescer tiraria a altura do texto */
    [2560, 700, 1],
    [2560, 1000, 1.15],
  ])('%i × %i cresce %f', (l, a, v) => expect(crescimentoDaTela(l, a)).toBe(v))
})
