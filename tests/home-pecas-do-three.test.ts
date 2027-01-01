/**
 * A HOME PERDEU O DESENHO INTEIRO (01/01/2027): o motor passou a usar `THREE.CanvasTexture`, e a lista de peças do three
 * da home não a tinha. O erro só saía num `console.warn`. Aqui, toda peça que o código da home usa tem de estar na lista.
 */
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import * as doMotor from '../src/lib/historia/motor/tres'

const ler = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const usadas = (codigo: string) => new Set([...codigo.matchAll(/\bTHREE\.([A-Z]\w+)/g)].map((m) => m[1]))

describe('a home tem todas as peças do three que o motor usa', () => {
  const home = ler('src/site/inicio.js')
  const lista = home.slice(home.indexOf('const THREE = {'), home.indexOf('};', home.indexOf('const THREE = {')))
  const daHome = new Set([...Object.keys(doMotor), ...[...lista.matchAll(/^\s+([A-Z]\w+),$/gm)].map((m) => m[1])])

  it.each([
    'src/site/inicio.js',
    'src/lib/historia/motor/motor.js',
    'src/lib/historia/motor/boneco.js',
    'src/lib/sinal/palco/formas.js',
  ])('%s', (arquivo) => {
    const faltam = [...usadas(ler(arquivo))].filter((n) => !daHome.has(n))
    expect(faltam).toEqual([])
  })

  it('usa a lista do app, sem cópia', () => {
    expect(home).toContain("from '../lib/historia/motor/tres'")
    expect(lista).toContain('...doMotor')
  })
})
