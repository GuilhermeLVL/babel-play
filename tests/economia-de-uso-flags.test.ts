/**
 * AS SETE FLAGS DA ECONOMIA DE USO (openspec `economia-de-uso`, tarefa 0.2): nascem DESLIGADAS, sem regra de plano, por
 * semente idempotente nas duas cadeias (PG 0054 a 0060 e SQLite 0093 a 0099), na ordem de `FLAGS_DA_ECONOMIA_DE_USO`.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { FLAGS_DA_ECONOMIA_DE_USO } from '../src/core/planos'
import { type EphemeralDb, setupEphemeralDb } from './harness/ephemeralDb'

const numero = (base: number, i: number) => String(base + i).padStart(4, '0')
const MIGRACOES = FLAGS_DA_ECONOMIA_DE_USO.map((chave, i) => ({
  chave,
  pg: `${numero(54, i)}_flag_${chave}`,
  sqlite: `${numero(93, i)}_flag_${chave}`,
}))

const ler = (pasta: string, rel: string) => readFileSync(path.resolve('server/db', pasta, rel), 'utf8')

describe('migrações das flags da economia de uso', () => {
  it('são sete, com chaves únicas', () => {
    expect(new Set(FLAGS_DA_ECONOMIA_DE_USO).size).toBe(7)
  })

  for (const { chave, pg, sqlite } of MIGRACOES) {
    for (const [pasta, tag] of [
      ['migrations-pg', pg],
      ['migrations-sqlite', sqlite],
    ] as const) {
      it(`${pasta}/${tag}: no journal com when crescente e snapshot encadeado`, () => {
        const journal = JSON.parse(ler(pasta, 'meta/_journal.json')) as { entries: { tag: string; when: number }[] }
        const i = journal.entries.findIndex((e) => e.tag === tag)
        expect(i).toBeGreaterThan(0)
        expect(journal.entries[i].when).toBeGreaterThan(journal.entries[i - 1].when)
        const snap = JSON.parse(ler(pasta, `meta/${tag.slice(0, 4)}_snapshot.json`))
        const anterior = JSON.parse(ler(pasta, `meta/${journal.entries[i - 1].tag.slice(0, 4)}_snapshot.json`))
        expect(snap.prevId).toBe(anterior.id)
        expect(snap.id).not.toBe(anterior.id)
      })

      it(`${pasta}/${tag}: semeia ${chave} desligada, sem regra, sem sobrescrever`, () => {
        const m = ler(pasta, `${tag}.sql`)
        expect(m).toContain(`'${chave}',`)
        expect(m).toContain(pasta === 'migrations-pg' ? "false, '{}'" : "0, '{}'")
        expect(m).toMatch(
          pasta === 'migrations-pg' ? /ON CONFLICT \(chave\) DO NOTHING/ : /INSERT OR IGNORE INTO flags/,
        )
        expect(m).toMatch(/REVERS[ÃA]O/)
      })
    }

    it(`${chave}: docs/flags.md e o painel citam a chave`, () => {
      expect(readFileSync('docs/flags.md', 'utf8')).toMatch(new RegExp(`\\| \`${chave}\`\\s`))
      expect(readFileSync('src/components/views/admin/PainelFlags.tsx', 'utf8')).toMatch(new RegExp(`'${chave}',`))
    })
  }
})

describe('a cadeia PG aplicada (PGlite em memória)', () => {
  let h: EphemeralDb
  beforeAll(async () => {
    h = await setupEphemeralDb()
  })
  afterAll(async () => {
    await h.cleanup()
  })

  it('as sete nascem desligadas com regras {}; reaplicar não desliga a que o operador ligou', async () => {
    const { db, linhas } = await h.load<typeof import('../server/db/db')>('../../server/db/db')
    const consultar = async () =>
      linhas<{ chave: string; habilitada: boolean; regras: string }>(
        await db.execute(
          sql`select chave, habilitada, regras from flags where chave in (${sql.join(
            FLAGS_DA_ECONOMIA_DE_USO.map((c) => sql`${c}`),
            sql`, `,
          )}) order by chave`,
        ),
      )
    const todas = await consultar()
    expect(todas).toHaveLength(7)
    for (const f of todas) expect(f, f.chave).toMatchObject({ habilitada: false, regras: '{}' })

    await db.execute(sql`update flags set habilitada = true where chave = 'medicao_de_uso'`)
    await db.execute(sql.raw(ler('migrations-pg', `${MIGRACOES[0].pg}.sql`)))
    expect((await consultar()).find((f) => f.chave === 'medicao_de_uso')?.habilitada).toBe(true)
  })
})
