import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { assuntoDoLivro } from '../src/core/livros/assuntoDoLivro'
import type { Catalogo } from '../src/core/livros/tipos'
import { ASSUNTOS, assuntoDoTitulo } from '../src/core/sinal/assuntos'

const PASTA = path.resolve('public/sinal/assuntos')
const catalogo = JSON.parse(readFileSync('public/catalogo/livros.json', 'utf8')) as Catalogo
const livro = (inicio: string, idioma = 'en') =>
  catalogo.livros.find((l) => l.titulo.startsWith(inicio) && l.idioma === idioma)!

describe('os assuntos do Sinal', () => {
  it('cada assunto tem o seu arquivo, e nenhum arquivo sobra', () => {
    for (const a of ASSUNTOS) expect(existsSync(path.join(PASTA, `${a}.webp`)), a).toBe(true)
    expect(readdirSync(PASTA)).toHaveLength(ASSUNTOS.length)
  })
  it('todo livro do catálogo tem um desenho que existe', () => {
    for (const l of catalogo.livros) expect(ASSUNTOS, l.titulo).toContain(assuntoDoLivro(l))
  })
  it('o desenho é do que o livro conta, e igual em outro idioma', () => {
    expect(assuntoDoLivro(livro('Alice'))).toBe('coelho')
    expect(assuntoDoLivro(livro('Moby Dick'))).toBe('baleia')
    expect(assuntoDoLivro(livro('Dom Casmurro', 'pt'))).toBe('olho')
    expect(assuntoDoLivro(livro('Treasure Island'))).toBe(assuntoDoLivro(livro('La isla del tesoro', 'es')))
  })
  it('a gravação sai do título; palavra parecida não conta', () => {
    expect(assuntoDoTitulo('Reunião de produto')).toBe('reuniao')
    expect(assuntoDoTitulo('Trip to Lisbon')).toBe('aviao')
    expect(assuntoDoTitulo('Março em casa')).toBe('casa')
    expect(assuntoDoTitulo('Sessão 12/12')).toBeNull()
    expect(assuntoDoTitulo('')).toBeNull()
  })
})
