/**
 * SEC-F4-4 — `POST /api/billing/assinar` cria uma assinatura NOVA no Asaas a cada chamada.
 *
 * `server/routes/billing.ts` (bloco `criarAssinatura`, ~l. 540): só recusa quem JÁ PAGA (`jaPagaNoAsaas`). Uma
 * tentativa anterior não paga não é reaproveitada nem cancelada — a linha só troca o id — e o único teto é o
 * `writeLimiter` (120/min por conta). E na PRIMEIRA chamada de uma conta, pedidos simultâneos leem `atual = null` e
 * criam um cliente Asaas cada.
 *
 * O Asaas aqui é FALSO, num `http.createServer` em 127.0.0.1 (`ASAAS_BASE_URL`); nada sai da máquina.
 *
 * Rodar: npx vitest run --config security/evidence/F4/vitest.f4.config.ts security/evidence/F4/SEC-F4-4
 */
import { createServer, type Server } from 'node:http'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, noComecoDeUmMinuto, registrar, subirApp } from '../_comum'

let s: AppDeTeste
let asaas: Server
const contagem = { customers: 0, subscriptions: 0, outras: 0 }
const salvo: Record<string, string | undefined> = {}

beforeAll(async () => {
  let n = 0
  asaas = createServer((req, res) => {
    const url = req.url ?? ''
    res.setHeader('content-type', 'application/json')
    req.resume()
    if (req.method === 'POST' && url.endsWith('/customers')) {
      contagem.customers++
      return res.end(JSON.stringify({ id: `cus_${++n}` }))
    }
    if (req.method === 'POST' && url.endsWith('/subscriptions')) {
      contagem.subscriptions++
      return res.end(JSON.stringify({ id: `sub_${++n}`, cycle: 'MONTHLY' }))
    }
    if (req.method === 'GET' && /\/subscriptions\/[^/]+\/payments/.test(url))
      return res.end(JSON.stringify({ data: [{ id: `pay_${++n}`, invoiceUrl: 'http://127.0.0.1/fatura' }] }))
    contagem.outras++
    res.statusCode = 404
    res.end('{}')
  })
  await new Promise<void>((r) => asaas.listen(0, '127.0.0.1', () => r()))
  const addr = asaas.address()
  for (const k of ['ASAAS_API_KEY', 'ASAAS_BASE_URL', 'APP_URL']) salvo[k] = process.env[k]
  process.env.ASAAS_API_KEY = 'chave-falsa-local'
  process.env.ASAAS_BASE_URL = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`
  delete process.env.APP_URL
  s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
  const flags = await s.load('../../server/lib/flags')
  const { FLAG_VENDA_PLANOS_V4 } = await s.load('../../src/core/planos')
  await flags.definirFlag(FLAG_VENDA_PLANOS_V4, { habilitada: true }, 'poc-f4')
}, 60_000)

afterAll(async () => {
  await s.encerrar()
  await new Promise<void>((r) => asaas.close(() => r()))
  for (const [k, v] of Object.entries(salvo)) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
})

const pedido = { plano: 'plus', nome: 'Pessoa Sintética', cpfCnpj: '24971563792' }

describe('SEC-F4-4 — cada /assinar abre uma cobrança nova no Asaas', () => {
  it('30 chamadas em série da mesma conta = 30 assinaturas criadas no Asaas', async () => {
    await noComecoDeUmMinuto()
    const token = await s.token('f4-assina-serie')
    const antes = { ...contagem }
    const st: number[] = []
    for (let i = 0; i < 30; i++) {
      const r = await s.chamar('POST', '/api/billing/assinar', { token, body: pedido })
      await r.arrayBuffer()
      st.push(r.status)
    }
    const criadas = contagem.subscriptions - antes.subscriptions
    registrar('assinar em série', { status200: st.filter((x) => x === 200).length, assinaturasCriadas: criadas, clientesCriados: contagem.customers - antes.customers, cancelamentosOuOutras: contagem.outras - antes.outras })
    expect(st.every((x) => x === 200)).toBe(true)
    expect(criadas).toBe(30)
    expect(contagem.outras - antes.outras, 'nenhuma tentativa anterior é cancelada no Asaas').toBe(0)
  })

  it('10 chamadas simultâneas de uma conta NOVA: quantos clientes Asaas nascem', async () => {
    const token = await s.token('f4-assina-paralelo')
    const antes = { ...contagem }
    const rs = await Promise.all(Array.from({ length: 10 }, () => s.chamar('POST', '/api/billing/assinar', { token, body: pedido })))
    await Promise.all(rs.map((r) => r.arrayBuffer()))
    const clientes = contagem.customers - antes.customers
    registrar('assinar em paralelo (conta nova)', { status: rs.map((r) => r.status), clientesCriados: clientes, assinaturasCriadas: contagem.subscriptions - antes.subscriptions })
    expect(clientes, 'um CPF, vários clientes no Asaas').toBeGreaterThan(1)
  })
})
