/**
 * O GRÁTIS QUE PAGA COM CRÉDITOS (change `creditos-valor-livre`, design §2), por HTTP, no modo público, com provedores falsos:
 *  - sem flag, sem permissão, sem saldo, menor ou convidado: nada muda e nada vai ao provedor;
 *  - com tudo: a transcrição debita (1 por minuto na rápida, 2 na nuance) e a tradução daquela fala não cobra de novo;
 *  - a tradução só existe perto de uma fala paga, com teto de tokens e de dólar tirado do que foi pago;
 *  - o provedor falhou: o crédito volta; nada do Premium vem junto; quem caiu do Premium segue gastando o saldo.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { clienteSql } from '../harness/clienteSql'
import { type AppDeTeste, subirApp } from './_app'

const CHAVES = [
  'LLM_API_KEY',
  'LLM_BASE_URL',
  'LLM_MODEL',
  'GROQ_API_KEY',
  'GROQ_BASE_URL',
  'GROQ_LLM_MODEL',
  'GROQ_MODEL',
  'STT_API_KEY',
  'STT_BASE_URL',
  'STT_MODEL',
  'OPENROUTER_API_KEY',
  'LLM_RESERVA_API_KEY',
  'LLM_RESERVA_BASE_URL',
  'LLM_RESERVA_MODEL',
  'AI_BUDGET_USD_MONTH',
  'AI_BUDGET_USD_DAY',
  'ALIVIO_POOL_USD_DIA',
  'ALIVIO_TETO_USD_MES',
  'POOL_GRATUITO_PISO_USD_DIA',
  'IA_ADMISSAO_LLM_RPM',
] as const
const salvo: Record<string, string | undefined> = {}

let s: AppDeTeste
let flags: any
let counters: any
let quota: any
let contadores: any
let repo: any
let estado: any
let subs: any
let admissao: any
let cache: any
let gastoDeIa: any
let client: { execute: (q: string) => Promise<unknown> }
let pedidosAoProvedor: string[] = []
let provedorFora = false
let n = 0
const fetchOriginal = globalThis.fetch
const mes = () => new Date().toISOString().slice(0, 7)
const hoje = () => new Date().toISOString().slice(0, 10)
const frase = () => ({ text: `good evening number ${++n}`, tgt: 'pt', falada: true })

/** WAV PCM 16 kHz mono 16 bits com `segundos` de silêncio. */
function wav(segundos: number): Buffer {
  const taxa = 16_000
  const dados = Math.round(taxa * segundos) * 2
  const b = Buffer.alloc(44 + dados)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + dados, 4)
  b.write('WAVE', 8)
  b.write('fmt ', 12)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(taxa, 24)
  b.writeUInt32LE(taxa * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(dados, 40)
  return b
}

const stt = (token: string, segundos = 6, headers: Record<string, string> = {}) =>
  s.chamar('POST', '/api/ai/stt', { token, raw: wav(segundos), headers: { 'content-type': 'audio/wav', ...headers } })
const mt = (token: string, corpo: Record<string, unknown> = frase()) =>
  s.chamar('POST', '/api/ai/mt', { token, body: corpo })
const disponivel = async (token: string) => (await s.get('/api/ai/stt/available', token)).status
const saldo = async (u: string): Promise<number> => (await repo.saldo(u)).total
const gasto = (u: string): Promise<number> =>
  counters.get(u, contadores.METRIC_CREDITOS_GASTO_MICRO_USD, contadores.JANELA_DOS_CREDITOS)

/** Uma conta Grátis adulta com `creditos` comprados e a permissão dada. */
async function pagante(u: string, creditos = 100, permite: boolean | null = true): Promise<string> {
  const t = await s.tokenAdulto(u)
  if (creditos > 0) {
    await repo.criarPedido(u, {
      sku: 'livre-10',
      creditos,
      valorCentavos: creditos * 10,
      forma: 'pix',
      providerPaymentId: `pay_${u}`,
    })
    await repo.confirmarPedido(`pay_${u}`, creditos * 10)
  }
  if (permite !== null) await estado.gravarPermissaoDeCreditos(u, permite, Date.now())
  return t
}
const ligar = (habilitada: boolean) => flags.definirFlag('creditos_de_uso', { habilitada }, 'teste')

beforeAll(async () => {
  for (const k of CHAVES) {
    salvo[k] = process.env[k]
    if (k === 'OPENROUTER_API_KEY' || k === 'LLM_RESERVA_API_KEY') process.env[k] = ''
    else delete process.env[k]
  }
  process.env.STT_API_KEY = 'chave-stt-falsa'
  process.env.STT_BASE_URL = 'http://203.0.113.20/v1'
  process.env.LLM_API_KEY = 'chave-llm-falsa'
  process.env.LLM_BASE_URL = 'http://203.0.113.21/v1'
  process.env.LLM_MODEL = 'openai/gpt-oss-120b'
  s = await subirApp({ modo: 'publico' })
  flags = await s.load('../../server/lib/flags')
  ;({ usageCountersRepo: counters } = await s.load('../../server/db/repositories/usageCounters'))
  ;({ usoCreditosRepo: repo } = await s.load('../../server/db/repositories/usoCreditos'))
  ;({ estadoDaContaRepo: estado } = await s.load('../../server/db/repositories/estadoDaConta'))
  ;({ subscriptionsRepo: subs } = await s.load('../../server/db/repositories/subscriptions'))
  ;({ gastoDeIaRepo: gastoDeIa } = await s.load('../../server/db/repositories/gastoDeIa'))
  client = clienteSql(await s.load('../../server/db/db'))
  quota = await s.load('../../server/lib/usageQuota')
  contadores = await s.load('../../server/lib/contadoresDosCreditos')
  admissao = await s.load('../../server/ai/admissao')
  cache = await s.load('../../server/ai/cacheDeTraducao')
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init?: any) => {
    const url = String(input?.url ?? input)
    if (url.startsWith(s.base)) return fetchOriginal(input, init)
    pedidosAoProvedor.push(url)
    const json = { 'content-type': 'application/json' }
    if (provedorFora) return new Response('{"error":"fora"}', { status: 500, headers: json })
    if (url.includes('/audio/transcriptions'))
      return new Response(JSON.stringify({ text: 'olá mundo', language: 'portuguese', duration: 1 }), { headers: json })
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'boa noite' } }],
        usage: { prompt_tokens: 300, completion_tokens: 60 },
      }),
      { headers: json },
    )
  })
})
afterAll(async () => {
  vi.restoreAllMocks()
  await s.encerrar()
  for (const k of CHAVES) {
    if (salvo[k] === undefined) delete process.env[k]
    else process.env[k] = salvo[k]
  }
})
beforeEach(async () => {
  pedidosAoProvedor = []
  provedorFora = false
  await admissao.esquecerAdmissao()
  await cache.esvaziarCacheDeTraducao()
  await (await s.load<any>('../../server/ai/disjuntor')).esquecerDisjuntores?.()
  await ligar(true)
})
afterEach(async () => {
  delete process.env.AI_BUDGET_USD_MONTH
  await client.execute(`DELETE FROM usage_counters WHERE user_id IN ('pool-alivio', 'pool-gratuito')`)
  await gastoDeIa.zerar(hoje())
  await gastoDeIa.zerar(mes())
})

describe('quem não pagou não ganha nada', () => {
  it.each([
    ['sem saldo', 0, true],
    ['sem responder a permissão', 100, null],
    ['com a permissão negada', 100, false],
  ] as const)('%s: 402 de sempre, nada vai ao provedor e nada é gasto', async (nome, creditos, permite) => {
    const u = `cg-${nome.replace(/\W/g, '-')}`
    const t = await pagante(u, creditos, permite)
    expect((await stt(t)).status).toBe(402)
    expect((await mt(t)).status).toBe(402)
    expect(await disponivel(t)).toBe(501)
    expect((await (await s.get('/api/me/entitlements', t)).json()).nuvemPorCreditos).toBe(false)
    expect(pedidosAoProvedor).toEqual([])
    expect(await saldo(u)).toBe(creditos)
  })

  it('flag desligada: o saldo fica parado e a nuvem fechada', async () => {
    const t = await pagante('cg-flag')
    await ligar(false)
    expect((await stt(t)).status).toBe(402)
    expect(await disponivel(t)).toBe(501)
    expect(pedidosAoProvedor).toEqual([])
    expect(await saldo('cg-flag')).toBe(100)
  })

  it('perfil protegido com saldo: nada abre e nada é gasto', async () => {
    await pagante('cg-menor')
    const t = await s.token('cg-menor')
    const d = new Date()
    d.setUTCFullYear(d.getUTCFullYear() - 14)
    await client.execute(
      `UPDATE idades_declaradas SET nascimento = '${d.toISOString().slice(0, 10)}' WHERE user_id = 'cg-menor'`,
    )
    expect((await stt(t)).ok).toBe(false)
    expect((await mt(t)).ok).toBe(false)
    expect(pedidosAoProvedor).toEqual([])
    expect(await saldo('cg-menor')).toBe(100)
  })

  it('o convidado não tem a porta, mesmo com a flag ligada', async () => {
    const { creditosAbremANuvem } = await s.load<any>('../../server/lib/creditosDeUso')
    const req = { userId: 'cg-convidado', convidado: true, header: () => undefined, headers: {} }
    expect(await creditosAbremANuvem(req, 'stt')).toBeNull()
  })
})

describe('com saldo e permissão', () => {
  it('a fala debita uma vez e a tradução dela não cobra de novo; os contadores do plano e o pool grátis não mudam', async () => {
    const t = await pagante('cg-ok')
    expect(await disponivel(t)).toBe(200)
    expect(await (await s.get('/api/me/entitlements', t)).json()).toMatchObject({
      plan: 'free',
      managedCloudStt: false,
      managedCloudLlm: false,
      nuvemPorCreditos: true,
    })
    expect((await stt(t, 30)).status).toBe(200)
    expect(await saldo('cg-ok')).toBe(99)
    expect((await mt(t)).status).toBe(200)
    expect((await mt(t)).status).toBe(200)
    expect(await saldo('cg-ok')).toBe(99)
    /* Os 30 s que faltam do mesmo minuto já estão pagos. */
    expect((await stt(t, 30)).status).toBe(200)
    expect(await saldo('cg-ok')).toBe(99)
    expect((await stt(t, 1)).status).toBe(200)
    expect(await saldo('cg-ok')).toBe(98)

    expect(await counters.get('cg-ok', quota.METRIC_MANAGED, mes())).toBe(0)
    expect(await counters.get('cg-ok', quota.METRIC_STT_SEGUNDOS, mes())).toBe(0)
    expect(await counters.get('cg-ok', quota.METRIC_LLM_TOKENS, mes())).toBe(0)
    expect(await counters.get('pool-gratuito', 'gasto_micro_usd', hoje())).toBe(0)
    expect(await gasto('cg-ok')).toBeGreaterThan(0)
    expect((await gastoDeIa.ler(mes())).microUsd).toBeGreaterThan(0)
  })

  it('a nuance custa 2 por minuto; sem saldo para ela, cai na rápida', async () => {
    const t = await pagante('cg-nuance', 3)
    const nuance = { 'x-nivel-traducao': 'nuance' }
    expect((await stt(t, 60, nuance)).status).toBe(200)
    expect(await saldo('cg-nuance')).toBe(1)
    expect((await stt(t, 60, nuance)).status).toBe(200)
    expect(await saldo('cg-nuance')).toBe(0)
    const debitos = (await repo.extrato('cg-nuance')).filter((e: any) => e.tipo === 'debito')
    expect(debitos.map((e: any) => [e.nivel, e.creditos]).sort()).toEqual([
      ['nuance', -2],
      ['rapida', -1],
    ])
  })

  it('o último crédito entrega o minuto inteiro e depois a nuvem fecha com `creditos_esgotados`', async () => {
    const t = await pagante('cg-ultimo', 1)
    expect((await stt(t, 20)).status).toBe(200)
    expect(await saldo('cg-ultimo')).toBe(0)
    expect(await disponivel(t)).toBe(200)
    const longa = await stt(t, 50)
    expect(longa.status).toBe(402)
    expect((await longa.json()).code).toBe('creditos_esgotados')
    expect((await stt(t, 40)).status).toBe(200)
    expect(await disponivel(t)).toBe(501)
  })

  it('o provedor falhou: o crédito volta, e a tradução não abre com a fala devolvida', async () => {
    const t = await pagante('cg-falha')
    provedorFora = true
    expect((await stt(t)).ok).toBe(false)
    /* A resposta sai antes da devolução, que roda no `finally`. */
    await vi.waitFor(async () => {
      expect(await saldo('cg-falha')).toBe(100)
      expect(await contadores.creditosJaPagos('cg-falha')).toBe(0)
    })
    provedorFora = false
    expect((await mt(t)).status).toBe(402)
  })

  it('pedidos simultâneos com um crédito só: nunca passa do que foi pago', async () => {
    const t = await pagante('cg-corrida', 1)
    const r = await Promise.all([stt(t, 60), stt(t, 60), stt(t, 60)])
    expect(r.filter((x) => x.status === 200).length).toBeLessThanOrEqual(1)
    expect(await saldo('cg-corrida')).toBe(0)
  })
})

describe('o gasto é limitado pelo que foi pago', () => {
  it('tradução sem fala paga, ou muito depois dela: fechada, com o saldo cheio', async () => {
    const t = await pagante('cg-so-texto')
    expect((await mt(t)).status).toBe(402)
    expect((await stt(t)).status).toBe(200)
    expect((await mt(t)).status).toBe(200)
    await client.execute(
      `UPDATE uso_creditos_eventos SET created_at = created_at - 660000 WHERE user_id = 'cg-so-texto'`,
    )
    expect((await mt(t)).status).toBe(402)
  })

  it('o teto de tokens dos minutos pagos fecha a tradução', async () => {
    const t = await pagante('cg-tokens')
    expect((await stt(t)).status).toBe(200)
    await counters.increment('cg-tokens', contadores.METRIC_CREDITOS_TOKENS, contadores.JANELA_DOS_CREDITOS, 4_999)
    const r = await mt(t)
    expect(r.status).toBe(402)
    expect((await r.json()).code).toBe('creditos_esgotados')
    expect(await saldo('cg-tokens')).toBe(99)
  })

  it('o teto em dólar fecha a tradução e a fala, e não debita', async () => {
    const t = await pagante('cg-dolar', 10)
    expect((await stt(t)).status).toBe(200)
    /* 10 créditos pagos = US$ 0,02 no total. */
    await counters.increment(
      'cg-dolar',
      contadores.METRIC_CREDITOS_GASTO_MICRO_USD,
      contadores.JANELA_DOS_CREDITOS,
      20_000,
    )
    pedidosAoProvedor = []
    expect((await mt(t)).status).toBe(402)
    expect((await stt(t)).status).toBe(402)
    expect(pedidosAoProvedor).toEqual([])
    expect(await saldo('cg-dolar')).toBe(9)
  })

  it('o contador não responde: 503, sem provedor e sem débito', async () => {
    const t = await pagante('cg-contador')
    const original = counters.increment
    counters.increment = async (u: string, m: string, ...resto: unknown[]) => {
      if (m === contadores.METRIC_CREDITOS_SEGUNDOS) throw new Error('banco fora')
      return original.call(counters, u, m, ...resto)
    }
    try {
      expect((await stt(t)).status).toBe(503)
    } finally {
      counters.increment = original
    }
    expect(pedidosAoProvedor).toEqual([])
    expect(await saldo('cg-contador')).toBe(100)
  })

  it('o orçamento global esgotado vale para quem paga com créditos, e não debita', async () => {
    const t = await pagante('cg-orcamento')
    process.env.AI_BUDGET_USD_MONTH = '1'
    await gastoDeIa.somar(mes(), 1_000_000)
    expect((await stt(t)).status).toBe(503)
    expect(await saldo('cg-orcamento')).toBe(100)
  })

  it('nada do Premium vem junto: tutor e polimento seguem fechados', async () => {
    const t = await pagante('cg-resto')
    expect((await stt(t)).status).toBe(200)
    pedidosAoProvedor = []
    await s.post('/api/tutor/chat', { message: 'hi', messages: [{ role: 'user', content: 'hi' }] }, t)
    await s.post('/api/ai/polir', { itens: [{ id: '1', texto: 'hi' }], tgt: 'pt' }, t)
    await s.post('/api/ai/tts', { text: 'hi', lang: 'en' }, t)
    expect(pedidosAoProvedor).toEqual([])
  })
})

it('quem cai do Premium para o Grátis continua usando o saldo', async () => {
  const t = await pagante('cg-ex-premium')
  const assinatura = { plan: 'premium', status: 'active', provider: 'asaas' }
  await subs.upsert('cg-ex-premium', { ...assinatura, currentPeriodEnd: Date.now() + 86_400_000 })
  expect(await (await s.get('/api/me/entitlements', t)).json()).toMatchObject({
    plan: 'premium',
    nuvemPorCreditos: false,
  })
  /* Com a franquia do plano, nenhum crédito sai. */
  expect((await stt(t)).status).toBe(200)
  expect(await saldo('cg-ex-premium')).toBe(100)
  await subs.upsert('cg-ex-premium', { ...assinatura, currentPeriodEnd: Date.now() - 90 * 86_400_000 })
  expect(await (await s.get('/api/me/entitlements', t)).json()).toMatchObject({ plan: 'free', nuvemPorCreditos: true })
  expect((await stt(t)).status).toBe(200)
  expect(await saldo('cg-ex-premium')).toBe(99)
})
