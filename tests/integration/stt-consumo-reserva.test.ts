/**
 * A ORDEM DE CONSUMO NO STT (`server/ai/nucleo/transcrever.ts`) NÃO DEVOLVE O QUE NÃO RESERVOU NEM ESCONDE O CUSTO
 * (revisão de segurança da onda A, 29/11/2026, achados 1 e 2). Banco de verdade, modo público.
 *
 * 1. A ordem de consumo RECUSOU (franquia do nível acabou, sem créditos): os segundos do mês nunca foram reservados, então o
 *    `finally` não pode "devolvê-los". Antes ele estornava a duração do áudio a cada recusa, e quem repetia o pedido baixava o
 *    contador do mês sem limite (cota infinita).
 * 2. O mesmo para a exceção no meio da reserva (contador fora do ar na ordem de consumo).
 * 3. Pago com CRÉDITOS: a chamada continua paga pelo app (chave do dono), então o custo entra no orçamento global e na franquia
 *    de quem abriu a porta. Antes `gerenciado` dependia dos segundos a devolver e o custo sumia do teto de gasto.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { esquecerAdmissao } from '../../server/ai/admissao'
import { esquecerDisjuntores } from '../../server/ai/disjuntor'
import { esquecerRegistro } from '../../server/ai/registroDeProvedores'
import { asUserId } from '../../server/lib/authContext'
import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'
import { wavPcm } from '../harness/wav'

let h: EphemeralDb
let nucleoStt: any
let quota: any
let contadores: any
let subs: any
let getEntitlements: any
let orcamento: any

function rastroFalso() {
  return { conteudoPermitido: false, anotar: vi.fn(), tentativa: vi.fn(), encerrar: vi.fn() }
}

function ctx(userId: string, extra: Record<string, unknown> = {}): any {
  return {
    userId: asUserId(userId),
    requestId: 'r-consumo',
    rastro: rastroFalso(),
    entitlements: getEntitlements('premium', 'atual'),
    emTeste: false,
    modo: 'plano',
    canal: 'app',
    perfilProtegido: null,
    ...extra,
  }
}

function provedorDeStt() {
  const chamadas: string[] = []
  vi.stubGlobal('fetch', async (u: unknown) => {
    chamadas.push(String(u))
    return { ok: true, status: 200, json: async () => ({ text: 'bom dia' }), text: async () => '' }
  })
  return chamadas
}

async function premium(id: string) {
  await subs.upsert(asUserId(id), { plan: 'premium', status: 'active' })
  return id
}

async function portaCom(userId: string, consumo: any, registrarCusto?: (usd: number) => Promise<void>) {
  const { rastro: _sem, ...semRastro } = ctx(userId, registrarCusto ? { registrarCusto } : {})
  const r = await nucleoStt.admitirTranscricao(semRastro)
  if (r.ok === false) throw new Error(`porta recusada: ${r.status}`)
  r.porta.consumo = consumo
  return r.porta
}

const usadoNoMes = async (u: string) =>
  contadores.get(asUserId(u), quota.METRIC_STT_SEGUNDOS, await quota.janelaDaCota(asUserId(u)))

beforeAll(async () => {
  h = await setupEphemeralDb()
  process.env.AUTH_REQUIRED = '1'
  nucleoStt = await h.load('../../server/ai/nucleo/transcrever')
  quota = await h.load('../../server/lib/usageQuota')
  orcamento = await h.load('../../server/lib/orcamentoDeIa')
  ;({ usageCountersRepo: contadores } = await h.load<any>('../../server/db/repositories/usageCounters'))
  ;({ subscriptionsRepo: subs } = await h.load<any>('../../server/db/repositories/subscriptions'))
  ;({ getEntitlements } = await h.load<any>('../../server/lib/entitlements'))
})
afterAll(async () => {
  delete process.env.AUTH_REQUIRED
  process.env.GROQ_API_KEY = ''
  await h.cleanup()
})
afterEach(async () => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  esquecerDisjuntores()
  await esquecerAdmissao()
  esquecerRegistro()
})

describe('a ordem de consumo no STT', () => {
  it('a recusa da ordem de consumo não devolve segundos que nunca foram reservados', async () => {
    process.env.IA_PROVEDORES = ''
    process.env.GROQ_API_KEY = 'chave-groq-falsa'
    const u = await premium('stt-consumo-recusa')
    const janela = await quota.janelaDaCota(asUserId(u))
    await contadores.increment(asUserId(u), quota.METRIC_STT_SEGUNDOS, janela, 600)
    const chamadas = provedorDeStt()
    const consumo = {
      reservar: vi.fn(async () => ({ tipo: 'recusa', perguntarPermissao: false })),
      cobrirRecusaDoMes: vi.fn(),
    }
    for (let i = 0; i < 3; i++) {
      const r = await nucleoStt.transcrever(ctx(u), await portaCom(u, consumo), { audio: wavPcm(5) })
      expect(r).toMatchObject({ ok: false, status: 402, code: 'quota_exceeded' })
    }
    expect(chamadas).toHaveLength(0)
    // O contador do mês continua onde estava: nada foi reservado, nada volta.
    expect(await usadoNoMes(u)).toBe(600)
  })

  it('a exceção na ordem de consumo também não devolve o que não foi reservado', async () => {
    process.env.IA_PROVEDORES = ''
    process.env.GROQ_API_KEY = 'chave-groq-falsa'
    const u = await premium('stt-consumo-excecao')
    const janela = await quota.janelaDaCota(asUserId(u))
    await contadores.increment(asUserId(u), quota.METRIC_STT_SEGUNDOS, janela, 300)
    provedorDeStt()
    const consumo = {
      reservar: vi.fn(async () => {
        throw new quota.ContadorIndisponivel('fora do ar')
      }),
      cobrirRecusaDoMes: vi.fn(),
    }
    const r = await nucleoStt.transcrever(ctx(u), await portaCom(u, consumo), { audio: wavPcm(5) })
    expect(r.ok).toBe(false)
    expect(await usadoNoMes(u)).toBe(300)
  })

  it('a reserva que coube e a transcrição falhou devolve só o que reservou', async () => {
    process.env.IA_PROVEDORES = ''
    process.env.GROQ_API_KEY = 'chave-groq-falsa'
    const u = await premium('stt-consumo-falha')
    const janela = await quota.janelaDaCota(asUserId(u))
    await contadores.increment(asUserId(u), quota.METRIC_STT_SEGUNDOS, janela, 100)
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 500, headers: new Headers(), text: async () => 'x' }))
    const r = await nucleoStt.transcrever(ctx(u), await portaCom(u, undefined), { audio: wavPcm(5) })
    expect(r.ok).toBe(false)
    expect(await usadoNoMes(u)).toBe(100)
  })

  it('pago com créditos: o custo da chamada paga pelo app entra no orçamento e na franquia de quem abriu a porta', async () => {
    process.env.IA_PROVEDORES = ''
    process.env.GROQ_API_KEY = 'chave-groq-falsa'
    const u = await premium('stt-consumo-creditos')
    const chamadas = provedorDeStt()
    const estornar = vi.fn(async () => {})
    const consumo = {
      reservar: vi.fn(async () => ({ tipo: 'creditos', nivel: 'rapida', estornar })),
      cobrirRecusaDoMes: vi.fn(),
    }
    const registrarCusto = vi.fn(async (_usd: number) => {})
    const gasto = vi.spyOn(orcamento, 'registrarGastoDeIa')
    const antes = (await orcamento.estadoDoOrcamento()).gastoUsd
    const r = await nucleoStt.transcrever(ctx(u), await portaCom(u, consumo, registrarCusto), { audio: wavPcm(5) })
    expect(r).toMatchObject({ ok: true, texto: 'bom dia' })
    expect(chamadas).toHaveLength(1)
    expect(estornar).not.toHaveBeenCalled()
    expect(registrarCusto).toHaveBeenCalledTimes(1)
    expect(registrarCusto.mock.calls[0][0]).toBeGreaterThan(0)
    const depois = (await orcamento.estadoDoOrcamento()).gastoUsd
    expect(depois).toBeGreaterThan(antes)
    gasto.mockRestore()
    // Pago com créditos, os segundos não saem da cota do plano.
    expect(await usadoNoMes(u)).toBe(0)
  })
})
