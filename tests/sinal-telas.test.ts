import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { palavrasQueValem } from '../src/hooks/usePalavrasDaCaptura'
import { lerGosto, materiaPara } from '../src/lib/sinal/gosto'
import { formasDaPalavra, lerLista } from '../src/lib/sinal/palavras'

const PASTA = join(__dirname, '..', 'public', 'sinal')

describe('desenhos das palavras (Sinal)', () => {
  it('toda palavra das listas aponta para um desenho que existe', () => {
    const arquivos = new Set(readdirSync(join(PASTA, 'desenhos')).map((f) => Number(f.replace('.webp', ''))))
    for (const lista of readdirSync(join(PASTA, 'palavras'))) {
      const m = lerLista(readFileSync(join(PASTA, 'palavras', lista), 'utf8'))
      expect(m.size, lista).toBeGreaterThan(200)
      for (const [palavra, n] of m)
        if (typeof n === 'number') expect(arquivos.has(n), `${lista}: ${palavra} → ${n}`).toBe(true)
    }
  })
  it('acha o plural e o verbo flexionado, e não inventa forma para o japonês', () => {
    expect(formasDaPalavra('Cherries', 'en')).toContain('cherry')
    expect(formasDaPalavra('running', 'en')).toContain('run')
    expect(formasDaPalavra('aviões', 'pt')).toContain('avião')
    expect(formasDaPalavra('木', 'ja')).toEqual(['木'])
  })
})

describe('do que as partículas são feitas', () => {
  it('guarda só valores dentro dos limites, e volta ao padrão com lixo', () => {
    const padrao = { pecas: {}, fluidez: 1, tamanho: 1 }
    expect(lerGosto('{"materia":99,"fluidez":-3,"tamanho":9}')).toEqual({ pecas: {}, fluidez: 0.2, tamanho: 1.8 })
    expect(lerGosto('não é json')).toEqual(padrao)
    expect(lerGosto(null)).toEqual(padrao)
  })
  it('o grão do tema vale até a pessoa escolher outro', () => {
    expect(materiaPara('fliperama', lerGosto(null)).mat).toBe(2)
    expect(materiaPara('fliperama', lerGosto('{"pecas":{"grao":"bolha"}}')).mat).toBe(4)
    expect(materiaPara('tema-que-nao-existe', lerGosto(null)).mat).toBe(0)
  })
  it('a matéria escolhida antes de existir "Monte o seu" continua escolhida', () => {
    expect(lerGosto('{"materia":4,"fluidez":1.4}')).toEqual({ pecas: { grao: 'bolha' }, fluidez: 1.4, tamanho: 1 })
    expect(lerGosto('{"materia":-1}').pecas).toEqual({})
  })
})

describe('as palavras que valem guardar durante a captura', () => {
  it('deixa de fora as do dia a dia, as conhecidas e os nomes próprios', () => {
    const vale = (conhecidas: string[] = []) =>
      palavrasQueValem('Then the captain walked to London with a dashboard.', 'en-US', new Set(conhecidas), true).map(
        (p) => p.palavra,
      )
    expect(vale()).toContain('captain')
    expect(vale()).toContain('dashboard')
    expect(vale()).not.toContain('the')
    expect(vale()).not.toContain('london')
    expect(vale(['captain'])).not.toContain('captain')
  })
})
