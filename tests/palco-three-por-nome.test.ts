/**
 * O PALCO SÓ USA DO `three` O QUE `motor/tres.ts` LISTA. O motor é JS e recebe a biblioteca por parâmetro: um nome fora da lista
 * chegaria `undefined` sem o typecheck reclamar.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { expect, it } from 'vitest'

import * as TRES from '../src/lib/historia/motor/tres'

const arquivos = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? arquivos(path.join(dir, d.name)) : /\.(js|ts)$/.test(d.name) ? [path.join(dir, d.name)] : [],
  )

it('todo `THREE.X` do palco está na lista', () => {
  const usados = new Set<string>()
  for (const f of [...arquivos('src/lib/historia'), ...arquivos('src/lib/sinal')])
    for (const m of readFileSync(f, 'utf8').matchAll(/\bTHREE\.([A-Z]\w+)/g)) usados.add(m[1])
  expect(usados.size).toBeGreaterThan(10)
  expect([...usados].filter((n) => !(n in TRES))).toEqual([])
})
