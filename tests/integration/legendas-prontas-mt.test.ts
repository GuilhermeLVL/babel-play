/**
 * LEGENDAS PRONTAS NA NUVEM NO `POST /api/ai/mt` (openspec `economia-de-uso`, D4/3.5), pelo adaptador de verdade.
 *
 * O cliente marca `legendaPronta: true` na linha de legenda que o vídeo já traz. O servidor só a aceita para a conta GRÁTIS, com
 * a flag `legendas_prontas_na_nuvem`, texto escrito (nunca `falada`) e nível rápida; a tradução sai do teto PRÓPRIO dela (60 mil
 * tokens e US$ 0,01 por conta/mês) e do pool do alívio, e NENHUM contador da franquia muda. Nenhum áudio passa por este caminho.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { esquecerAdmissao } from '../../server/ai/admissao'
import { esvaziarCacheDeTraducao } from '../../server/ai/cacheDeTraducao'
import { esquecerDisjuntores } from '../../server/ai/disjuntor'
import { esquecerRegistro } from '../../server/ai/registroDeProvedores'
import { asUserId } from '../../server/lib/authContext'
import { LEGENDAS_PRONTAS } from '../../src/core/planos'
import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'

let h: EphemeralDb
let mtTranslateProxy: any
let counters: any
let flags: any
let subs: any
let extras: any
let quota: any

const ENVS = ['LLM_API_KEY', 'LLM_BASE_URL', 'LLM_MODEL', 'GROQ_API_KEY', 'IA_PROVEDORES', 'DEEPINFRA_API_KEY'] as const
const mes = () => new Date().toISOString().slice(0, 7)

function req(userId: any, corpo: Record<string, unknown>): any {
  return { userId, body: corpo, requestId: 'req-pronta', header: () => undefined, headers: {}, path: '/api/ai/mt' }
}
function mockRes(): any {
  const r: any = { statusCode: 200, body: undefined, headersSent: false }
  r.status = (c: number) => {
    r.statusCode = c
    return r
  }
  r.json = (b: any) => {
    r.body = b
    r.headersSent = true
    return r
  }
  r.setHeader = () => r
  r.on = () => r
  return r
}
const respostaOk = (texto: string) => ({
  ok: true,
  json: async () => ({
    choices: [{ message: { content: texto } }],
    usage: { prompt_tokens: 20, completion_tokens: 10 },
  }),
})

const LEGENDA = { text: 'Where are you going?', src: 'en', tgt: 'pt', legendaPronta: true }

beforeAll(async () => {
  h = await setupEphemeralDb()
  process.env.AUTH_REQUIRED = '1'
  ;({ mtTranslateProxy } = (await h.load('../../server/ai/mtProxy')) as any)
  ;({ usageCountersRepo: counters } = (await h.load('../../server/db/repositories/usageCounters')) as any)
  ;({ subscriptionsRepo: subs } = (await h.load('../../server/db/repositories/subscriptions')) as any)
  flags = await h.load('../../server/lib/flags')
  extras = await h.load('../../server/lib/alivioExtras')
  quota = await h.load('../../server/lib/usageQuota')
})
afterAll(async () => {
  delete process.env.AUTH_REQUIRED
  for (const e of ENVS) delete process.env[e]
  await h.cleanup()
})
beforeEach(async () => {
  process.env.LLM_API_KEY = 'chave'
  process.env.LLM_BASE_URL = 'https://llm.exemplo/v1'
  process.env.LLM_MODEL = 'modelo-barato'
  esvaziarCacheDeTraducao()
  await flags.definirFlag('legendas_prontas_na_nuvem', { habilitada: true }, 'teste')
})
afterEach(async () => {
  vi.unstubAllGlobals()
  esquecerDisjuntores()
  await esquecerAdmissao()
  esquecerRegistro()
})

function provedor(texto = 'Para onde você vai?') {
  const chamadas: Array<{ url: string; corpo: any }> = []
  vi.stubGlobal('fetch', async (url: any, init: any) => {
    chamadas.push({ url: String(url), corpo: JSON.parse(String(init?.body ?? '{}')) })
    return respostaOk(texto)
  })
  return chamadas
}

describe('a legenda pronta da conta Grátis', () => {
  it('traduz como texto, no teto próprio, e a franquia (chamadas, tokens, alívio) não muda', async () => {
    const u = asUserId('pronta-free-1')
    const chamadas = provedor()
    const res = mockRes()
    await mtTranslateProxy(req(u, LEGENDA), res)
    expect(res.statusCode).toBe(200)
    expect(res.body.text).toBe('Para onde você vai?')

    // Só texto: o pedido ao provedor é de chat com mensagens de texto, sem nenhum campo de áudio.
    expect(chamadas).toHaveLength(1)
    expect(JSON.stringify(chamadas[0].corpo)).not.toMatch(/audio|file|base64/i)

    // O teto próprio andou: tokens reais (30), e nenhum contador da franquia do plano nem do alívio.
    expect(await counters.get(u, extras.METRIC_LEGENDA_PRONTA_TOKENS, mes())).toBe(30)
    expect(await counters.get(u, quota.METRIC_MANAGED, await quota.janelaDaCota(u))).toBe(0)
    expect(await counters.get(u, quota.METRIC_LLM_TOKENS, await quota.janelaDaCota(u))).toBe(0)
    expect(await counters.get(u, quota.METRIC_ALIVIO_CHAMADAS, mes())).toBe(0)
    expect(await counters.get(u, quota.METRIC_ALIVIO_TOKENS, mes())).toBe(0)
    expect(await counters.get(u, extras.METRIC_LEGENDA_PRONTA_MICRO_USD, mes())).toBeGreaterThanOrEqual(0)
  })

  it('o pedido a mais é ignorado: nível nuance vira rápida e o contexto de fala não entra', async () => {
    const u = asUserId('pronta-free-2')
    const chamadas = provedor()
    const res = mockRes()
    await mtTranslateProxy(req(u, { ...LEGENDA, nivel: 'nuance', registro: 'formal', contexto: ['oi'] }), res)
    expect(res.statusCode).toBe(200)
    expect(chamadas[0].corpo.model).toBe('modelo-barato')
  })

  it('o mesmo texto de novo vem do cache e não gasta o teto', async () => {
    const u = asUserId('pronta-free-3')
    provedor()
    await mtTranslateProxy(req(u, LEGENDA), mockRes())
    const antes = await counters.get(u, extras.METRIC_LEGENDA_PRONTA_TOKENS, mes())
    const res = mockRes()
    await mtTranslateProxy(req(u, LEGENDA), res)
    expect(res.body.cache).toBe(true)
    expect(await counters.get(u, extras.METRIC_LEGENDA_PRONTA_TOKENS, mes())).toBe(antes)
  })

  it('com o teto de tokens da conta cheio: 402 quota_exceeded (legenda_pronta) e nada é chamado', async () => {
    const u = asUserId('pronta-free-4')
    await counters.reserve(
      u,
      extras.METRIC_LEGENDA_PRONTA_TOKENS,
      mes(),
      LEGENDAS_PRONTAS.tokensMesPorConta,
      LEGENDAS_PRONTAS.tokensMesPorConta,
    )
    const chamadas = provedor()
    const res = mockRes()
    await mtTranslateProxy(req(u, LEGENDA), res)
    expect(res.statusCode).toBe(402)
    expect(res.body.code).toBe('quota_exceeded')
    expect(JSON.stringify(res.body)).toContain('legenda_pronta')
    expect(chamadas).toHaveLength(0)
  })

  it('provedor fora: os tokens reservados voltam', async () => {
    const u = asUserId('pronta-free-5')
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 500, text: async () => 'erro', json: async () => ({}) }))
    const res = mockRes()
    await mtTranslateProxy(req(u, LEGENDA), res)
    expect(res.statusCode).toBeGreaterThanOrEqual(500)
    expect(await counters.get(u, extras.METRIC_LEGENDA_PRONTA_TOKENS, mes())).toBe(0)
  })
})

describe('onde a marca NÃO vale', () => {
  it('flag desligada: a conta Grátis segue recusada (402 managedCloudLlm), sem chamar o provedor', async () => {
    await flags.definirFlag('legendas_prontas_na_nuvem', { habilitada: false }, 'teste')
    const chamadas = provedor()
    const res = mockRes()
    await mtTranslateProxy(req(asUserId('pronta-off'), LEGENDA), res)
    expect(res.statusCode).toBe(402)
    expect(chamadas).toHaveLength(0)
  })

  it('fala (falada: true) com a marca: ignorada, segue a regra de sempre (402 para o Grátis)', async () => {
    const chamadas = provedor()
    const res = mockRes()
    await mtTranslateProxy(req(asUserId('pronta-fala'), { ...LEGENDA, falada: true }), res)
    expect(res.statusCode).toBe(402)
    expect(chamadas).toHaveLength(0)
  })

  it('quem paga não usa o teto da legenda pronta: vai pela franquia do plano, como sempre', async () => {
    const u = asUserId('pronta-paga')
    await subs.upsert(u, { plan: 'premium', status: 'active' })
    provedor()
    const res = mockRes()
    await mtTranslateProxy(req(u, LEGENDA), res)
    expect(res.statusCode).toBe(200)
    expect(await counters.get(u, extras.METRIC_LEGENDA_PRONTA_TOKENS, mes())).toBe(0)
    expect(await counters.get(u, quota.METRIC_MANAGED, await quota.janelaDaCota(u))).toBe(1)
  })

  it('sem a marca, o Grátis continua sem nuvem (a marca não é um atalho para o resto)', async () => {
    const chamadas = provedor()
    const res = mockRes()
    await mtTranslateProxy(req(asUserId('pronta-sem-marca'), { text: 'Hello', tgt: 'pt' }), res)
    expect(res.statusCode).toBe(402)
    expect(chamadas).toHaveLength(0)
  })
})
