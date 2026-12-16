/**
 * COBERTURA F2 (deu limpo) — leitor de `.apkg` do navegador rodando em Node: 10.000 entradas de mídia, nomes de zip
 * slip, mídia SVG com script e HTML/JS nos campos. Rodar: npx vitest run -c security/evidence/F2/vitest.config.ts cobertura
 */
import { zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import { abrirSqlite, lerApkg } from '../../../tests/harness/lerApkgNode'

const MODELO = JSON.stringify({ '1': { name: 'Basic', flds: [{ name: 'Front', ord: 0 }, { name: 'Back', ord: 1 }] } })

async function colecao(flds: string): Promise<Uint8Array> {
  const SQL = await abrirSqlite()
  const db = new SQL.Database()
  db.run(`CREATE TABLE col (id integer primary key, models text, decks text)`)
  db.run(`INSERT INTO col VALUES (1, ?, '{"1":{"name":"D"}}')`, [MODELO])
  db.run(`CREATE TABLE cards (id integer primary key, nid integer, did integer, ord integer)`)
  db.run(`CREATE TABLE notes (id integer primary key, guid text, mid integer, flds text, tags text)`)
  db.run(`INSERT INTO notes VALUES (1, 'g1', 1, ?, '')`, [flds])
  const b = db.export()
  db.close()
  return b
}

describe('cobertura F2 — .apkg', () => {
  it('10.000 entradas + zip slip + SVG com script: nada é extraído, leitura rápida', async () => {
    const arquivos: Record<string, Uint8Array> = { 'collection.anki2': await colecao('casa\x1fhouse') }
    for (let i = 0; i < 10_000; i++) arquivos[String(i)] = new Uint8Array([i & 255])
    arquivos['../../../../tmp/f2-zip-slip.txt'] = new TextEncoder().encode('slip')
    arquivos['0.svg'] = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')
    arquivos.media = new TextEncoder().encode('{"0":"x.svg"}')
    const apkg = zipSync(arquivos)
    const t0 = performance.now()
    const l = await lerApkg(apkg)
    const ms = performance.now() - t0
    console.log(`[cobertura] ${Object.keys(arquivos).length} entradas, ${apkg.length} bytes → ${ms.toFixed(0)} ms, notas=${l.notas.length}, temMidia=${l.temMidia}`)
    expect(l.notas).toHaveLength(1)
    expect(ms).toBeLessThan(5_000)
  })

  it('HTML/JS no campo: tags somem, mas entidades viram texto com "<" (inerte no React; ver F2-findings)', async () => {
    const l = await lerApkg(
      zipSync({
        'collection.anki2': await colecao('<img src=x onerror=alert(1)>casa&lt;script&gt;alert(1)&lt;/script&gt;\x1fhouse<script>x</script>'),
      }),
    )
    console.log(`[cobertura] frente=${JSON.stringify(l.notas[0].frente)} verso=${JSON.stringify(l.notas[0].verso)}`)
    expect(l.notas[0].frente).toBe('casa<script>alert(1)</script>')
    expect(l.notas[0].verso).toBe('housex')
  })
})
