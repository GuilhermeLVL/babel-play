/**
 * AS DUAS FLAGS DO INTÉRPRETE (`interprete_voz_por_falante` e `interprete_ao_vivo`): nascem DESLIGADAS, sem regra de plano, por
 * semente idempotente nas duas cadeias (PG 0093/0094 e SQLite 0123/0124, faixa reservada da frente intérprete).
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { FLAG_INTERPRETE_AO_VIVO, FLAG_INTERPRETE_VOZ_POR_FALANTE } from '../src/core/planos'
import { type EphemeralDb, setupEphemeralDb } from './harness/ephemeralDb'

const FLAGS = [
  {
    chave: FLAG_INTERPRETE_VOZ_POR_FALANTE,
    pg: '0093_flag_interprete_voz_por_falante',
    sq: '0123_flag_interprete_voz_por_falante',
  },
  { chave: FLAG_INTERPRETE_AO_VIVO, pg: '0094_flag_interprete_ao_vivo', sq: '0124_flag_interprete_ao_vivo' },
]

const ler = (pasta: string, rel: string) => readFileSync(path.resolve('server/db', pasta, rel), 'utf8')

describe('migrações das flags do intérprete', () => {
  for (const f of FLAGS) {
    for (const [pasta, tag] of [
      ['migrations-pg', f.pg],
      ['migrations-sqlite', f.sq],
    ] as const) {
      it(`${f.chave} / ${pasta}: no journal, snapshot encadeado, semente desligada e idempotente`, () => {
        const journal = JSON.parse(ler(pasta, 'meta/_journal.json')) as { entries: { tag: string; when: number }[] }
        const i = journal.entries.findIndex((e) => e.tag === tag)
        expect(i).toBeGreaterThan(0)
        expect(journal.entries[i].when).toBeGreaterThan(journal.entries[i - 1].when)
        const snap = JSON.parse(ler(pasta, `meta/${tag.slice(0, 4)}_snapshot.json`))
        const anterior = JSON.parse(ler(pasta, `meta/${journal.entries[i - 1].tag.slice(0, 4)}_snapshot.json`))
        expect(snap.prevId).toBe(anterior.id)
        const m = ler(pasta, `${tag}.sql`)
        expect(m).toContain(`'${f.chave}',`)
        expect(m).toContain(pasta === 'migrations-pg' ? "false, '{}'" : "0, '{}'")
        expect(m).toMatch(
          pasta === 'migrations-pg' ? /ON CONFLICT \(chave\) DO NOTHING/ : /INSERT OR IGNORE INTO flags/,
        )
        expect(m).toMatch(/REVERS[ÃA]O/)
      })
    }
  }

  it('docs/flags.md e o painel citam as duas chaves', () => {
    const docs = readFileSync('docs/flags.md', 'utf8')
    const painel = readFileSync('src/components/views/admin/PainelFlags.tsx', 'utf8')
    for (const f of FLAGS) {
      expect(docs).toContain(`| \`${f.chave}\``)
      expect(painel).toContain(`'${f.chave}',`)
    }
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

  it('as duas nascem desligadas com regras {}; reaplicar não desliga a que o operador ligou', async () => {
    const { db, linhas } = await h.load<typeof import('../server/db/db')>('../../server/db/db')
    for (const f of FLAGS) {
      const consultar = async () =>
        linhas<{ habilitada: boolean; regras: string }>(
          await db.execute(sql.raw(`select habilitada, regras from flags where chave = '${f.chave}'`)),
        )
      expect(await consultar()).toEqual([{ habilitada: false, regras: '{}' }])
      await db.execute(sql.raw(`update flags set habilitada = true where chave = '${f.chave}'`))
      await db.execute(sql.raw(ler('migrations-pg', `${f.pg}.sql`)))
      expect((await consultar())[0].habilitada).toBe(true)
    }
  })
})
