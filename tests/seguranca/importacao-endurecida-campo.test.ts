/**
 * IMPORTAÇÃO ENDURECIDA (openspec `importacao-endurecida`) — as partes puras: limpeza do campo do Anki em tempo linear
 * (SEC-F2-1 / SEC-F4-2) e o leitor de `.apkg` recusando coleção adulterada (SEC-F2-6).
 *
 * Antes: `limparCampo('漢['.repeat(50_000))` levava ~7 s, `'<img'` ~8 s, `'<'` ~0,9 s; `extrairMidia('<img'…)` ~9 s;
 * `extrairCloze('{{c1::'…)` ~1 s. O teto aqui (200 ms) é folgado para máquina lenta e ainda pega a volta do custo
 * quadrático com sobra.
 */
import { zipSync } from 'fflate'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { extrairCloze, extrairMidia, limparCampo } from '../../src/core/anki'
import { lerBaralhoNoNavegador, PRAZO_DA_LEITURA_MS } from '../../src/lib/anki/lerBaralho'
import { abrirSqlite, lerApkg } from '../harness/lerApkgNode'

const TETO_MS = 200

const PATOLOGICAS: Record<string, string> = {
  '<': '<'.repeat(50_000),
  '<a': '<a'.repeat(50_000),
  '<img': '<img'.repeat(50_000),
  '<img src=': '<img src='.repeat(20_000) + '>',
  '[sound:': '[sound:'.repeat(50_000),
  '漢[': '漢['.repeat(50_000),
  'か[': 'か['.repeat(50_000),
  '&lt;': '&lt;'.repeat(50_000),
  '{{c1::': '{{c1::'.repeat(50_000),
}

function medir(fn: () => unknown): number {
  const t0 = performance.now()
  fn()
  return performance.now() - t0
}

describe('limpeza do campo do Anki em tempo linear (SEC-F2-1)', () => {
  for (const [nome, entrada] of Object.entries(PATOLOGICAS)) {
    it(`"${nome}" repetido (${entrada.length} caracteres) limpa em menos de ${TETO_MS} ms`, () => {
      expect(medir(() => limparCampo(entrada))).toBeLessThan(TETO_MS)
      expect(medir(() => extrairMidia(entrada))).toBeLessThan(TETO_MS)
      expect(medir(() => extrairCloze(entrada))).toBeLessThan(TETO_MS)
    })
  }

  it('a saída dos casos normais não mudou', () => {
    expect(limparCampo('luz<br>claridade')).toBe('luz claridade')
    expect(limparCampo('<div><b>casa</b></div><div>lar</div>')).toBe('casa lar')
    expect(limparCampo('猫[sound:cat.mp3] gato<img src="a.jpg">')).toBe('猫 gato')
    expect(limparCampo('漢字[かんじ] to run [away]')).toBe('漢字 to run [away]')
    expect(limparCampo('&lt;div&gt; caf&eacute;')).toBe('<div> café')
    expect(limparCampo('a < b e c > d')).toBe('a d')
    expect(limparCampo('sem fim <b')).toBe('sem fim <b')
    expect(extrairMidia('[sound:a.mp3] <img src=\'b.png\'> <IMG alt="x" SRC=c.gif>')).toEqual({
      sons: ['a.mp3'],
      imagens: ['b.png', 'c.gif'],
    })
    expect(extrairCloze('{{c2::casa::lar}} e {{c1::sol}} e {{c3::aberto')).toEqual({
      texto: 'casa e sol e {{c3::aberto',
      lacunas: [
        { ordinal: 1, resposta: 'sol', dica: undefined },
        { ordinal: 2, resposta: 'casa', dica: 'lar' },
      ],
    })
  })
})

const MODELO = JSON.stringify({
  '1': {
    name: 'Basic',
    flds: [
      { name: 'Front', ord: 0 },
      { name: 'Back', ord: 1 },
    ],
  },
})

/** Um `.apkg` mínimo cuja coleção tem `col` e `cards` comuns e `notes` criada por `ddlDeNotas` (+ `extra`). */
async function apkg(ddlDeNotas: string, extra: string[] = []): Promise<Uint8Array> {
  const SQL = await abrirSqlite()
  const db = new SQL.Database()
  db.run(`CREATE TABLE col (id integer primary key, models text, decks text)`)
  db.run(`INSERT INTO col VALUES (1, ?, '{"1":{"name":"Hostil"}}')`, [MODELO])
  db.run(`CREATE TABLE cards (id integer primary key, nid integer, did integer, ord integer)`)
  db.run(ddlDeNotas)
  for (const sql of extra) db.run(sql)
  const bytes = db.export()
  db.close()
  return zipSync({ 'collection.anki2': bytes, media: new TextEncoder().encode('{}') }, { level: 9 })
}

const NOTAS_COMUNS = 'CREATE TABLE notes (id integer primary key, guid text, mid integer, flds text, tags text)'

describe('leitor de .apkg recusa coleção adulterada (SEC-F2-6)', () => {
  it('`notes` como VIEW recursiva: recusada antes de consultar, em menos de 1 s', async () => {
    const arquivo = await apkg(
      `CREATE VIEW notes AS WITH RECURSIVE r(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM r LIMIT 200)
       SELECT x AS id, 'g' || x AS guid, 1 AS mid, 'casa' || char(31) || 'house' AS flds, '' AS tags FROM r`,
    )
    expect(arquivo.length).toBeLessThan(10_000)
    const t0 = performance.now()
    await expect(lerApkg(arquivo)).rejects.toThrow(/não é um baralho do Anki válido/)
    expect(performance.now() - t0).toBeLessThan(1_000)
  })

  it('nome em maiúsculas (`NOTES`) também é a tabela `notes` para o SQLite: recusada', async () => {
    const arquivo = await apkg(`CREATE VIEW NOTES AS SELECT 1 AS id, 'g' AS guid, 1 AS mid, 'a' AS flds, '' AS tags`)
    await expect(lerApkg(arquivo)).rejects.toThrow(/não é um baralho do Anki válido/)
  })

  it('`notes` com coluna GERADA (calculada na leitura): recusada', async () => {
    const arquivo = await apkg(
      `CREATE TABLE notes (id integer primary key, guid text, mid integer, tags text,
         flds text GENERATED ALWAYS AS (printf('%.*c', 2000000, 'a') || char(31) || 'v') VIRTUAL)`,
      [`INSERT INTO notes (id, guid, mid, tags) VALUES (1, 'g1', 1, '')`],
    )
    await expect(lerApkg(arquivo)).rejects.toThrow(/não é um baralho do Anki válido/)
  })

  it('`cards` como VIEW: recusada', async () => {
    const SQL = await abrirSqlite()
    const db = new SQL.Database()
    db.run(`CREATE TABLE col (id integer primary key, models text, decks text)`)
    db.run(`INSERT INTO col VALUES (1, ?, '{}')`, [MODELO])
    db.run(NOTAS_COMUNS)
    db.run(`CREATE VIEW cards AS SELECT 1 AS nid, 1 AS did, 0 AS ord`)
    const bytes = db.export()
    db.close()
    const arquivo = zipSync({ 'collection.anki2': bytes, media: new TextEncoder().encode('{}') })
    await expect(lerApkg(arquivo)).rejects.toThrow(/não é um baralho do Anki válido/)
  })

  it('`sqlite_master` adulterado (writable_schema): linha diz "table", o SQLite monta VIEW — recusada', async () => {
    const SQL = await abrirSqlite()
    const db = new SQL.Database()
    db.run(`CREATE TABLE col (id integer primary key, models text, decks text)`)
    db.run(`INSERT INTO col VALUES (1, ?, '{}')`, [MODELO])
    db.run(`CREATE TABLE cards (id integer primary key, nid integer, did integer, ord integer)`)
    db.run(NOTAS_COMUNS)
    db.run('PRAGMA writable_schema = ON')
    // A linha continua `type = 'table'`; o `sql` vira uma view recursiva (`rootpage = 0`, senão o SQLite recusa o schema).
    db.run(`UPDATE sqlite_master SET sql = ?, rootpage = 0 WHERE name = 'notes'`, [
      `CREATE VIEW notes AS WITH RECURSIVE r(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM r LIMIT 200)
         SELECT x AS id, 'g' || x AS guid, 1 AS mid, 'casa' || char(31) || 'house' AS flds, '' AS tags FROM r`,
    ])
    db.run('PRAGMA writable_schema = OFF')
    const bytes = db.export()
    db.close()
    const arquivo = zipSync({ 'collection.anki2': bytes, media: new TextEncoder().encode('{}') })
    /* Com o SQLite do `sql.js` do projeto (3.54) a linha incoerente já faz o schema ser recusado ("malformed"); se
       uma versão a aceitasse, `pragma_table_list` diria "view". Nos dois casos a leitura recusa com a mensagem clara
       (antes, o erro cru do SQLite vazava da primeira consulta). */
    await expect(lerApkg(arquivo)).rejects.toThrow(/não é um baralho do Anki válido/)
  })

  it('coleção comum continua sendo lida', async () => {
    const arquivo = await apkg(NOTAS_COMUNS, [
      `INSERT INTO notes VALUES (1, 'g1', 1, 'house' || char(31) || 'casa', '')`,
      `INSERT INTO cards VALUES (1, 1, 1, 0)`,
    ])
    const leitura = await lerApkg(arquivo)
    expect(leitura.notas).toHaveLength(1)
    expect(leitura.notas[0]).toMatchObject({ frente: 'house', verso: 'casa' })
  })
})

describe('prazo da leitura no worker (SEC-F2-6)', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('worker que não responde é encerrado no prazo, com mensagem clara', async () => {
    vi.useFakeTimers()
    const encerrados: unknown[] = []
    class WorkerQueNuncaResponde {
      onmessage: unknown = null
      onmessageerror: unknown = null
      onerror: unknown = null
      postMessage() {}
      terminate() {
        encerrados.push(this)
      }
    }
    vi.stubGlobal('Worker', WorkerQueNuncaResponde)
    const leitura = lerBaralhoNoNavegador(new File([new Uint8Array(4)], 'hostil.apkg'))
    const resultado = expect(leitura).rejects.toThrow(/demorou demais/)
    await vi.advanceTimersByTimeAsync(PRAZO_DA_LEITURA_MS)
    await resultado
    expect(encerrados).toHaveLength(1)
  })
})
