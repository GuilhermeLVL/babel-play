/**
 * O GASTO DE IA POR NÍVEL E POR VOZ (openspec `economia-de-uso`, 1.2; `server/lib/gastoPorNivel.ts`).
 *
 * 1. Com a flag `medicao_de_uso` DESLIGADA, uma tradução entregue soma no `gasto_de_ia` como sempre e NADA em
 *    `gasto_de_ia_por_nivel`.
 * 2. Ligada, cada chamada entregue grava a categoria dela: a tradução o nível (tokens), o STT os segundos faturados.
 * 3. Os quatro pontos que pagam por nível ou voz (tradução, polimento, voz natural, STT) passam a categoria ao
 *    `registrarGastoDeIa` — varredura do código, para um ponto novo não ficar de fora calado.
 */
import { readFileSync } from 'node:fs'

import { sql } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { esvaziarCacheDeTraducao } from '../../server/ai/cacheDeTraducao'
import { esquecerDisjuntores } from '../../server/ai/disjuntor'
import { asUserId } from '../../server/lib/authContext'
import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'
import { wavPcm } from '../harness/wav'

let h: EphemeralDb
let mtTranslateProxy: any
let sttTranscribeProxy: any
let subs: any
let flags: any
let db: any
let linhas: any
let gastoPorNivel: any

function mockRes(): any {
  const r: any = { statusCode: 200, body: undefined, headersSent: false }
  r.status = (c: number) => ((r.statusCode = c), r)
  r.json = (b: any) => ((r.body = b), (r.headersSent = true), r)
  r.setHeader = () => r
  return r
}
const respostaOk = (texto: string, entrada = 1000, saida = 500) => ({
  ok: true,
  json: async () => ({
    choices: [{ message: { content: texto } }],
    usage: { prompt_tokens: entrada, completion_tokens: saida },
  }),
})

const porCategoria = async () =>
  linhas(
    await db.execute(
      sql`select categoria, chamadas::int as chamadas, unidades::int as unidades from gasto_de_ia_por_nivel`,
    ),
  ) as Array<{ categoria: string; chamadas: number; unidades: number }>

async function ligar(habilitada: boolean) {
  await db.execute(sql`update flags set habilitada = ${habilitada} where chave = 'medicao_de_uso'`)
  flags.invalidarCacheDeFlags()
}

beforeAll(async () => {
  h = await setupEphemeralDb()
  process.env.AUTH_REQUIRED = '1'
  ;({ mtTranslateProxy } = (await h.load('../../server/ai/mtProxy')) as any)
  ;({ sttTranscribeProxy } = (await h.load('../../server/ai/sttProxy')) as any)
  ;({ subscriptionsRepo: subs } = (await h.load('../../server/db/repositories/subscriptions')) as any)
  flags = await h.load('../../server/lib/flags')
  gastoPorNivel = await h.load('../../server/lib/gastoPorNivel')
  ;({ db, linhas } = (await h.load('../../server/db/db')) as any)
})
afterAll(async () => {
  delete process.env.AUTH_REQUIRED
  delete process.env.GROQ_API_KEY
  await h.cleanup()
})
afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  esquecerDisjuntores()
  esvaziarCacheDeTraducao()
  await db.execute(sql`delete from gasto_de_ia_por_nivel`)
  await ligar(false)
})

async function premium(id: string) {
  const u = asUserId(id)
  await subs.upsert(u, { plan: 'premium', status: 'active' })
  return u
}

describe('gasto por nível', () => {
  it('flag desligada: a tradução entregue não grava nada por nível', async () => {
    process.env.GROQ_API_KEY = 'chave'
    const u = await premium('nivel-desligada')
    vi.stubGlobal('fetch', async () => respostaOk('olá'))
    const res = mockRes()
    await mtTranslateProxy({ userId: u, body: { text: 'hello', tgt: 'pt' }, requestId: 'r' }, res)
    expect(res.statusCode).toBe(200)
    expect(await gastoPorNivel.medicaoLigadaNoServico()).toBe(false)
    expect(await porCategoria()).toEqual([])
  })

  it('flag ligada: a tradução grava o nível com os tokens, e o STT os segundos faturados', async () => {
    process.env.GROQ_API_KEY = 'chave'
    await ligar(true)
    expect(await gastoPorNivel.medicaoLigadaNoServico()).toBe(true)
    const u = await premium('nivel-ligada')
    vi.stubGlobal('fetch', async () => respostaOk('olá', 1000, 500))
    const mt = mockRes()
    await mtTranslateProxy({ userId: u, body: { text: 'hello there', tgt: 'pt' }, requestId: 'r' }, mt)
    expect(mt.statusCode).toBe(200)
    const traducao = (await porCategoria()).filter((l) => ['rapida', 'nuance', 'polimento'].includes(l.categoria))
    expect(traducao).toHaveLength(1)
    expect(traducao[0]).toMatchObject({ chamadas: 1, unidades: 1500 })

    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ text: 'oi' }) }))
    const stt = mockRes()
    await sttTranscribeProxy({ userId: u, body: wavPcm(3), header: () => undefined, requestId: 'r' }, stt)
    expect(stt.statusCode).toBe(200)
    const doStt = (await porCategoria()).find((l) => l.categoria === 'stt')
    expect(doStt?.chamadas).toBe(1)
    expect(doStt?.unidades).toBeGreaterThanOrEqual(3)
  })

  it('custo zero ou inválido não grava', async () => {
    await ligar(true)
    await gastoPorNivel.registrarGastoPorNivel({ categoria: 'voz', unidades: 100 }, 0)
    await gastoPorNivel.registrarGastoPorNivel({ categoria: 'voz', unidades: 100 }, Number.NaN)
    expect(await porCategoria()).toEqual([])
    await gastoPorNivel.registrarGastoPorNivel({ categoria: 'voz', unidades: 1200 }, 0.0048)
    expect(await porCategoria()).toEqual([{ categoria: 'voz', chamadas: 1, unidades: 1200 }])
  })
})

describe('cada chamada que paga por nível ou voz passa a categoria', () => {
  const PONTOS: Record<string, string> = {
    'server/ai/nucleo/traduzirNoNivel.ts': 'categoria: p.nivel',
    'server/ai/nucleo/polirLote.ts': "categoria: 'polimento'",
    'server/ai/nucleo/sintetizarVoz.ts': "categoria: 'voz'",
    'server/ai/nucleo/transcrever.ts': "categoria: 'stt'",
  }
  for (const [arquivo, trecho] of Object.entries(PONTOS)) {
    it(arquivo, () => {
      const fonte = readFileSync(arquivo, 'utf8')
      const chamadas = fonte.match(/registrarGastoDeIa\([\s\S]*?\)\n/g) ?? []
      expect(chamadas.length, 'chamadas de registrarGastoDeIa').toBeGreaterThan(0)
      for (const c of chamadas) expect(c, c).toContain(trecho)
    })
  }
})
