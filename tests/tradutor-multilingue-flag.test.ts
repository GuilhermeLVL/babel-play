/** A FLAG `tradutor_multilingue`: nasce DESLIGADA, sem regra de plano, por semente idempotente nas duas cadeias (PG 0082 e SQLite 0111). */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { FLAG_TRADUTOR_MULTILINGUE as CHAVE } from '../src/core/planos'
import { type EphemeralDb, setupEphemeralDb } from './harness/ephemeralDb'

const ler = (pasta: string, rel: string) => readFileSync(path.resolve('server/db', pasta, rel), 'utf8')
const PG = '0082_flag_tradutor_multilingue'

describe('migrações da flag', () => {
  it.each([
    ['migrations-pg', PG, "false, '{}'", /ON CONFLICT \(chave\) DO NOTHING/],
    ['migrations-sqlite', '0111_flag_tradutor_multilingue', "0, '{}'", /INSERT OR IGNORE INTO flags/],
  ])('%s: no journal, semente desligada, idempotente e com reversão', (pasta, tag, desligada, idempotente) => {
    const { entries } = JSON.parse(ler(pasta, 'meta/_journal.json')) as { entries: { tag: string; when: number }[] }
    const i = entries.findIndex((e) => e.tag === tag)
    expect(i).toBeGreaterThan(0)
    expect(entries[i].when).toBeGreaterThan(entries[i - 1].when)
    const m = ler(pasta, `${tag}.sql`)
    expect(m).toContain(`'${CHAVE}',`)
    expect(m).toContain(desligada)
    expect(m).toMatch(idempotente)
    expect(m).toMatch(/REVERSÃO/)
  })

  it('o snapshot do Postgres segue o anterior', () => {
    const snap = JSON.parse(ler('migrations-pg', 'meta/0082_snapshot.json'))
    expect(snap.prevId).toBe(JSON.parse(ler('migrations-pg', 'meta/0081_snapshot.json')).id)
  })

  it('docs/flags.md e o painel citam a chave', () => {
    expect(readFileSync('docs/flags.md', 'utf8')).toContain(`| \`${CHAVE}\``)
    expect(readFileSync('src/components/views/admin/PainelFlags.tsx', 'utf8')).toContain(`'${CHAVE}',`)
  })
})

describe('a cadeia PG aplicada (PGlite em memória)', () => {
  let h: EphemeralDb
  beforeAll(async () => {
    h = await setupEphemeralDb()
  })
  afterAll(async () => {
    await h.cleanup()
  })

  it('nasce desligada; reaplicar não desliga a que o operador ligou', async () => {
    const { db, linhas } = await h.load<typeof import('../server/db/db')>('../../server/db/db')
    const consultar = async () =>
      linhas<{ habilitada: boolean; regras: string }>(
        await db.execute(sql.raw(`select habilitada, regras from flags where chave = '${CHAVE}'`)),
      )
    expect(await consultar()).toEqual([{ habilitada: false, regras: '{}' }])
    await db.execute(sql.raw(`update flags set habilitada = true where chave = '${CHAVE}'`))
    await db.execute(sql.raw(ler('migrations-pg', `${PG}.sql`)))
    expect((await consultar())[0].habilitada).toBe(true)
  })
})
