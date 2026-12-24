/** O VISUAL SINAL (flag `visual_sinal`, openspec `visual-sinal`): a flag nasce desligada, e o tema só aparece nas listas com ela. */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { TEMA_SINAL } from '../src/core/catalogoV2'
import { FLAG_VISUAL_SINAL as CHAVE } from '../src/core/planos'
import { type EphemeralDb, setupEphemeralDb } from './harness/ephemeralDb'

const ligada = vi.hoisted(() => ({ valor: false }))
vi.mock('../src/lib/flags', async (original) => ({
  ...(await original<typeof import('../src/lib/flags')>()),
  flagLigada: () => ligada.valor,
}))

const ler = (pasta: string, rel: string) => readFileSync(path.resolve('server/db', pasta, rel), 'utf8')

describe('o tema Sinal', () => {
  it('é de graça e só aparece nas listas com a flag', async () => {
    const { CATALOGO_DA_LOJA, itemVisivel } = await import('../src/lib/loja')
    expect(TEMA_SINAL).toMatchObject({ nivel: 1, alvo: 'sinal' })
    expect(TEMA_SINAL.precoSeeds).toBeUndefined()
    const escondidos = () => CATALOGO_DA_LOJA.filter((i) => !itemVisivel(i)).map((i) => i.id)
    expect(escondidos()).toEqual(['tema-sinal'])
    ligada.valor = true
    expect(escondidos()).toEqual([])
  })
})

describe('o tema de quem nunca escolheu', () => {
  it('é o Sinal com a flag, e a escolha da pessoa vence', async () => {
    const guardado = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => guardado.get(k) ?? null,
      setItem: (k: string, v: string) => void guardado.set(k, v),
    })
    vi.resetModules()
    vi.doMock('../src/lib/flagsCache', async (original) => ({
      ...(await original<typeof import('../src/lib/flagsCache')>()),
      flagLigada: () => ligada.valor,
    }))
    const { readTheme } = await import('../src/lib/theme')
    ligada.valor = false
    expect(readTheme()).toBe('babel')
    ligada.valor = true
    expect(readTheme()).toBe('sinal')
    guardado.set('app_theme', 'mochi')
    expect(readTheme()).toBe('mochi')
    vi.unstubAllGlobals()
  })
})

describe('as cenas pedidas pelas telas', () => {
  it('vale a última; ao sair, volta a anterior; sem nenhuma, o palco descansa', async () => {
    const { cenaPedida, largarCena, pedirCena } = await import('../src/lib/sinal/cenas')
    const lugar = {} as HTMLElement
    const [a, b] = [Symbol('a'), Symbol('b')]
    pedirCena(a, { cena: { tipo: 'onda' }, lugar })
    pedirCena(b, { cena: { tipo: 'som' }, lugar })
    expect(cenaPedida()?.cena.tipo).toBe('som')
    largarCena(b)
    expect(cenaPedida()?.cena.tipo).toBe('onda')
    largarCena(a)
    expect(cenaPedida()).toBeNull()
  })
})

describe('a flag', () => {
  it.each([
    ['migrations-pg', '0080_flag_visual_sinal', "false, '{}'", /ON CONFLICT \(chave\) DO NOTHING/],
    ['migrations-sqlite', '0109_flag_visual_sinal', "0, '{}'", /INSERT OR IGNORE INTO flags/],
  ])('%s: no journal, semente desligada, idempotente e com reversão', (pasta, tag, desligada, idempotente) => {
    const { entries } = JSON.parse(ler(pasta, 'meta/_journal.json')) as { entries: { tag: string; when: number }[] }
    const i = entries.findIndex((e) => e.tag === tag)
    expect(entries[i].when).toBeGreaterThan(entries[i - 1].when)
    const m = ler(pasta, `${tag}.sql`)
    expect(m).toContain(`'${CHAVE}',`)
    expect(m).toContain(desligada)
    expect(m).toMatch(idempotente)
    expect(m).toMatch(/REVERSÃO/)
  })

  it('docs/flags.md e o painel citam a chave', () => {
    expect(readFileSync('docs/flags.md', 'utf8')).toContain(`| \`${CHAVE}\``)
    expect(readFileSync('src/components/views/admin/PainelFlags.tsx', 'utf8')).toContain(`'${CHAVE}',`)
  })

  let h: EphemeralDb
  beforeAll(async () => {
    h = await setupEphemeralDb()
  })
  afterAll(async () => {
    await h.cleanup()
  })
  it('nasce desligada no Postgres', async () => {
    const { db, linhas } = await h.load<typeof import('../server/db/db')>('../../server/db/db')
    expect(linhas(await db.execute(sql.raw(`select habilitada, regras from flags where chave = '${CHAVE}'`)))).toEqual([
      { habilitada: false, regras: '{}' },
    ])
  })
})
