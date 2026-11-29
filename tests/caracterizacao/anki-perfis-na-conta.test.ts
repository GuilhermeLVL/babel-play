/**
 * CARACTERIZAÇÃO — `/api/anki/perfis` (openspec `motor-anki-mapeador` 3.3; flag `anki_mapeador`):
 *
 * 1. com a flag desligada a rota não existe (404) e nada é gravado;
 * 2. ligada: grava, lista e apaga o perfil DA CONTA; outra conta não vê nem apaga o perfil alheio;
 * 3. hash inválido ou papel desconhecido: 400; sem token: 401;
 * 4. o perfil entra na exportação da conta e sai com a exclusão (LGPD).
 */
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from './_app'

const HASH = 'a1b2c3d4e5f60718'
const OUTRO = '0011223344556677'

describe('/api/anki/perfis', () => {
  let s: AppDeTeste
  let ana: string
  let bia: string

  const ligar = async (ligada: boolean) => {
    const { db } = await s.load<typeof import('../../server/db/db')>('../../server/db/db')
    const { invalidarCacheDeFlags } = await s.load<typeof import('../../server/lib/flags')>('../../server/lib/flags')
    await db.execute(sql`update flags set habilitada = ${ligada} where chave = 'anki_mapeador'`)
    invalidarCacheDeFlags()
  }

  beforeAll(async () => {
    s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
    ana = await s.token('perfis-ana')
    bia = await s.token('perfis-bia')
  })
  afterAll(async () => {
    await s.encerrar()
  })

  it('flag desligada: 404 nos três verbos', async () => {
    expect((await s.get('/api/anki/perfis', ana)).status).toBe(404)
    expect((await s.put(`/api/anki/perfis/${HASH}`, { papeis: ['palavra', 'significado'] }, ana)).status).toBe(404)
    expect((await s.del(`/api/anki/perfis/${HASH}`, ana)).status).toBe(404)
  })

  it('sem token: 401', async () => {
    expect((await s.get('/api/anki/perfis')).status).toBe(401)
  })

  it('ligada: grava, lista e apaga só o da conta', async () => {
    await ligar(true)
    const papeis = ['palavra', 'significado', 'nenhum']
    expect((await s.put(`/api/anki/perfis/${HASH}`, { papeis }, ana)).status).toBe(200)
    const lista = (await (await s.get('/api/anki/perfis', ana)).json()) as {
      perfis: { estruturaHash: string; papeis: string[] }[]
    }
    expect(lista.perfis.map((p) => [p.estruturaHash, p.papeis])).toEqual([[HASH, papeis]])
    // a outra conta não vê, e apagar o hash dela não toca no da Ana
    expect(((await (await s.get('/api/anki/perfis', bia)).json()) as { perfis: unknown[] }).perfis).toEqual([])
    expect((await s.del(`/api/anki/perfis/${HASH}`, bia)).status).toBe(204)
    expect(((await (await s.get('/api/anki/perfis', ana)).json()) as { perfis: unknown[] }).perfis).toHaveLength(1)
    // regravar o mesmo hash troca os papéis (upsert), não duplica
    await s.put(`/api/anki/perfis/${HASH}`, { papeis: ['frase', 'significado'] }, ana)
    const de = (await (await s.get('/api/anki/perfis', ana)).json()) as { perfis: { papeis: string[] }[] }
    expect(de.perfis).toHaveLength(1)
    expect(de.perfis[0].papeis).toEqual(['frase', 'significado'])
  })

  it('entrada inválida: 400', async () => {
    expect((await s.put('/api/anki/perfis/ZZ', { papeis: ['palavra', 'significado'] }, ana)).status).toBe(400)
    expect((await s.put(`/api/anki/perfis/${OUTRO}`, { papeis: ['palavra', 'segredo'] }, ana)).status).toBe(400)
    expect((await s.put(`/api/anki/perfis/${OUTRO}`, { papeis: ['palavra'] }, ana)).status).toBe(400)
  })

  it('entra na exportação e sai com a exclusão da conta', async () => {
    const exp = await (await s.get('/api/me/exportar', ana)).json()
    expect(exp.dados.ankiPerfisDeMapeamento).toHaveLength(1)
    await s.put(`/api/anki/perfis/${OUTRO}`, { papeis: ['palavra', 'significado'] }, bia)
    const apagar = await s.chamar('DELETE', '/api/me', { token: ana, body: { confirmar: true } })
    const relatorio = await apagar.json()
    expect(relatorio.linhasPorTabela.ankiPerfisDeMapeamento).toBe(1)
    const { clienteSql } = await s.load<typeof import('../harness/clienteSql')>('../harness/clienteSql')
    const c = clienteSql(await s.load('../../server/db/db'))
    const n = async (u: string) =>
      Number((await c.execute(`SELECT COUNT(*) AS n FROM anki_perfis_de_mapeamento WHERE user_id = '${u}'`)).rows[0].n)
    expect(await n('perfis-ana')).toBe(0)
    expect(await n('perfis-bia')).toBe(1)
  })
})
