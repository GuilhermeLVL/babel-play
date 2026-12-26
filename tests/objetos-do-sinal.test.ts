/** OS OBJETOS DO PALCO (openspec `visual-sinal`): todo objeto que uma tela pode pedir tem a gravura dele em `public/sinal/objetos`. */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import sharp from 'sharp'
import { describe, expect, it } from 'vitest'

const PASTA = path.resolve('public/sinal/objetos')
const fonte = readFileSync(path.resolve('src/lib/sinal/cenas.ts'), 'utf8')
const tipo = fonte.slice(fonte.indexOf('export type ObjetoDoSinal'), fonte.indexOf('export type FormaDoSinal'))
const nomes = [...tipo.matchAll(/'([a-z]+)'/g)].map((m) => m[1])

describe('os objetos do palco', () => {
  it('cada objeto tem uma gravura, e nenhuma gravura sobra', () => {
    expect(nomes.length).toBeGreaterThan(15)
    expect(readdirSync(PASTA).sort()).toEqual(nomes.map((n) => `${n}.webp`).sort())
  })

  it.each(nomes)('%s: 560 px, fundo transparente, tinta preta e o laranja da casa', async (nome) => {
    const { data, info } = await sharp(path.join(PASTA, `${nome}.webp`))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    expect([info.width, info.height]).toEqual([560, 560])
    let vazio = 0
    let preto = 0
    let laranja = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 70) vazio++
      else if (data[i] > 140) laranja++
      else preto++
    }
    const total = 560 * 560
    expect(data[3]).toBe(0)
    expect(vazio / total).toBeGreaterThan(0.3)
    expect(preto / total).toBeGreaterThan(0.04)
    expect(laranja / total).toBeGreaterThan(0.0005)
  })
})
