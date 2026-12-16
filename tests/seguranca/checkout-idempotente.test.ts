/**
 * SEC-F4-4 (change `assinatura-idempotente`) — o checkout não cria cobrança nova no Asaas a cada chamada.
 *
 * Antes: 30 chamadas de `/assinar` da mesma conta = 30 assinaturas recorrentes (29 órfãs, cobrando todo mês); 10
 * simultâneas de uma conta nova = 10 clientes e 10 assinaturas para o mesmo CPF; `/comprar` abria uma cobrança e um
 * cliente por clique. Aqui o Asaas é FALSO, um `http.createServer` em 127.0.0.1 (`ASAAS_BASE_URL`) com estado e um
 * atraso por resposta (para as corridas acontecerem de verdade); nada sai da máquina.
 *
 * Com `BANCO_DE_TESTE=postgres` + `TESTE_POSTGRES_URL` roda contra um Postgres de verdade (a trava é uma linha no
 * banco; é lá que a corrida entre conexões aparece).
 */
import { createServer, type Server } from 'node:http'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { asUserId } from '../../server/lib/authContext'
import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'

/* ------------------------------------------------------------------ o Asaas falso */

interface Cliente {
  id: string
  externalReference: string
  deleted: boolean
}
interface Assinatura {
  id: string
  value: number
  cycle: string
  externalReference: string
  deleted: boolean
  status: string
}
interface Pagamento {
  id: string
  status: string
  value: number
  subscription?: string
  installment?: string
  externalReference: string
  dueDate: string
  invoiceUrl: string
  deleted: boolean
  paymentDate?: string
  confirmedDate?: string
}

const asaas = {
  clientes: new Map<string, Cliente>(),
  assinaturas: new Map<string, Assinatura>(),
  pagamentos: new Map<string, Pagamento>(),
  criados: { clientes: 0, assinaturas: 0, avulsas: 0, parcelamentos: 0 },
  removidas: [] as string[],
  /** Ids cujo DELETE responde 500 (o cancelamento que falha). */
  deleteFalha: new Set<string>(),
  n: 0,
}
const hoje = () => new Date().toISOString().slice(0, 10)

function novaAssinatura(externalReference: string, value: number, cycle = 'MONTHLY'): Assinatura {
  const a: Assinatura = { id: `sub_${++asaas.n}`, value, cycle, externalReference, deleted: false, status: 'ACTIVE' }
  asaas.assinaturas.set(a.id, a)
  const p: Pagamento = {
    id: `pay_${++asaas.n}`,
    status: 'PENDING',
    value,
    subscription: a.id,
    externalReference,
    dueDate: hoje(),
    invoiceUrl: `http://127.0.0.1/fatura/${asaas.n}`,
    deleted: false,
  }
  asaas.pagamentos.set(p.id, p)
  return a
}
const pagamentosDa = (sub: string) => [...asaas.pagamentos.values()].filter((p) => p.subscription === sub)
const parcelasDo = (ins: string) => [...asaas.pagamentos.values()].filter((p) => p.installment === ins)
const diasAtras = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10)

/** O 12x como o Asaas cria: 12 parcelas pendentes do mesmo parcelamento. Devolve a 1ª. */
function novoParcelamento(externalReference: string, total: number): Pagamento {
  const ins = `ins_${++asaas.n}`
  let primeira: Pagamento | undefined
  for (let i = 0; i < 12; i++) {
    const p: Pagamento = {
      id: `pay_${++asaas.n}`,
      status: 'PENDING',
      value: Math.round((total / 12) * 100) / 100,
      installment: ins,
      externalReference,
      dueDate: new Date(Date.now() + i * 30 * 86_400_000).toISOString().slice(0, 10),
      invoiceUrl: `http://127.0.0.1/fatura/${asaas.n}`,
      deleted: false,
    }
    asaas.pagamentos.set(p.id, p)
    primeira ??= p
  }
  return primeira as Pagamento
}

let servidor: Server

function responder(metodo: string, url: URL, corpo: any): [number, unknown] {
  const caminho = url.pathname.replace(/^\/v3/, '')
  let m: RegExpExecArray | null
  if (metodo === 'POST' && caminho === '/customers') {
    asaas.criados.clientes++
    const c = { id: `cus_${++asaas.n}`, externalReference: corpo.externalReference, deleted: false }
    asaas.clientes.set(c.id, c)
    return [200, c]
  }
  if (metodo === 'GET' && caminho === '/customers') {
    const ref = url.searchParams.get('externalReference')
    return [200, { data: [...asaas.clientes.values()].filter((c) => c.externalReference === ref) }]
  }
  if (metodo === 'POST' && caminho === '/subscriptions') {
    asaas.criados.assinaturas++
    return [200, novaAssinatura(corpo.externalReference, corpo.value, corpo.cycle)]
  }
  if ((m = /^\/subscriptions\/([^/]+)\/payments$/.exec(caminho)) && metodo === 'GET') {
    return [200, { data: pagamentosDa(m[1]) }]
  }
  if ((m = /^\/subscriptions\/([^/]+)$/.exec(caminho))) {
    const a = asaas.assinaturas.get(m[1])
    if (!a) return [404, { errors: [{ code: 'not_found' }] }]
    if (metodo === 'GET') return [200, a]
    if (metodo === 'DELETE') {
      if (asaas.deleteFalha.has(a.id)) return [500, { erro: 'falha simulada' }]
      asaas.removidas.push(a.id)
      a.deleted = true
      for (const p of pagamentosDa(a.id)) if (p.status === 'PENDING') p.deleted = true
      return [200, { deleted: true, id: a.id }]
    }
  }
  if ((m = /^\/installments\/([^/]+)\/payments$/.exec(caminho)) && metodo === 'GET') {
    const parcelas = parcelasDo(m[1])
    return parcelas.length ? [200, { data: parcelas }] : [404, { errors: [{ code: 'not_found' }] }]
  }
  if ((m = /^\/installments\/([^/]+)$/.exec(caminho)) && metodo === 'DELETE') {
    asaas.removidas.push(m[1])
    for (const p of parcelasDo(m[1])) if (p.status === 'PENDING') p.deleted = true
    return [200, { deleted: true, id: m[1] }]
  }
  if (metodo === 'POST' && caminho === '/payments' && corpo.installmentCount) {
    asaas.criados.parcelamentos++
    return [200, novoParcelamento(corpo.externalReference, corpo.totalValue)]
  }
  if (metodo === 'POST' && caminho === '/payments') {
    asaas.criados.avulsas++
    const p: Pagamento = {
      id: `pay_${++asaas.n}`,
      status: 'PENDING',
      value: corpo.value,
      externalReference: corpo.externalReference,
      dueDate: hoje(),
      invoiceUrl: `http://127.0.0.1/fatura/${asaas.n}`,
      deleted: false,
    }
    asaas.pagamentos.set(p.id, p)
    return [200, p]
  }
  if ((m = /^\/payments\/([^/]+)$/.exec(caminho)) && metodo === 'GET') {
    const p = asaas.pagamentos.get(m[1])
    return p ? [200, p] : [404, { errors: [{ code: 'not_found' }] }]
  }
  return [404, { erro: `rota não simulada: ${metodo} ${caminho}` }]
}

/* ------------------------------------------------------------------ o app */

let h: EphemeralDb
let billingRouter: any
let subs: any
let idades: any
let ent: any
let aplicarEvento: any
let checkout: any
let asaasLib: any
let dbMod: any
const salvo: Record<string, string | undefined> = {}

function rota(caminho: string): (req: any, res: any) => Promise<void> {
  const camada = billingRouter.stack.find((l: any) => l.route?.path === caminho && l.route?.methods?.post)
  return camada.route.stack[0].handle
}
function mockRes(): any {
  const r: any = { statusCode: 200, body: undefined }
  r.status = (c: number) => {
    r.statusCode = c
    return r
  }
  r.json = (b: any) => {
    r.body = b
    return r
  }
  r.setHeader = () => r
  return r
}
async function chamar(caminho: '/assinar' | '/comprar', userId: string, body: unknown) {
  const res = mockRes()
  const req = { userId: asUserId(userId), requestId: 'req-f4-4', path: caminho, body, header: () => undefined }
  await rota(caminho)(req, res)
  return res
}
const pedido = { plano: 'premium', nome: 'Pessoa Sintética', cpfCnpj: '24971563792' }

beforeAll(async () => {
  servidor = createServer((req, res) => {
    let bruto = ''
    req.on('data', (c) => (bruto += c))
    req.on('end', () => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      const [status, corpo] = responder(req.method ?? 'GET', url, bruto ? JSON.parse(bruto) : undefined)
      // Um atraso por resposta: é o que abre a janela da corrida entre pedidos simultâneos.
      setTimeout(() => {
        res.statusCode = status
        res.setHeader('content-type', 'application/json')
        res.end(JSON.stringify(corpo))
      }, 15)
    })
  })
  await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', () => r()))
  const addr = servidor.address()
  for (const k of ['ASAAS_API_KEY', 'ASAAS_BASE_URL', 'APP_URL', 'AUTH_REQUIRED', 'ANUAL_ENABLED'])
    salvo[k] = process.env[k]
  process.env.ASAAS_API_KEY = 'chave-falsa-local'
  process.env.ASAAS_BASE_URL = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}/v3`
  delete process.env.APP_URL
  process.env.AUTH_REQUIRED = '1'
  process.env.ANUAL_ENABLED = '1'
  h = await setupEphemeralDb()
  ;({ billingRouter } = (await h.load('../../server/routes/billing')) as any)
  ;({ subscriptionsRepo: subs } = (await h.load('../../server/db/repositories/subscriptions')) as any)
  ;({ idadesRepo: idades } = (await h.load('../../server/db/repositories/idades')) as any)
  ;({ aplicarEvento } = (await h.load('../../server/lib/billingEventos')) as any)
  ent = await h.load('../../server/lib/entitlements')
  checkout = await h.load('../../server/lib/checkoutIdempotente')
  asaasLib = await h.load('../../server/lib/asaas')
  dbMod = await h.load('../../server/db/db')
}, 60_000)

afterAll(async () => {
  await h.cleanup()
  await new Promise<void>((r) => servidor.close(() => r()))
  for (const [k, v] of Object.entries(salvo)) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
})

beforeEach(() => {
  asaas.criados = { clientes: 0, assinaturas: 0, avulsas: 0, parcelamentos: 0 }
  asaas.removidas = []
  asaas.deleteFalha.clear()
})

const adulto = (u: string) => idades.declarar(asUserId(u), '1990-01-01')

/* ------------------------------------------------------------------ os casos */

describe('SEC-F4-4 — /assinar é idempotente por conta', () => {
  it('30 chamadas em série da mesma conta = 1 cliente e 1 assinatura, sempre o mesmo link', async () => {
    await adulto('f44-serie')
    const links = new Set<string>()
    for (let i = 0; i < 30; i++) {
      const r = await chamar('/assinar', 'f44-serie', pedido)
      expect(r.statusCode, JSON.stringify(r.body)).toBe(200)
      links.add(r.body.linkDePagamento)
    }
    expect(asaas.criados.assinaturas).toBe(1)
    expect(asaas.criados.clientes).toBe(1)
    expect(asaas.removidas).toEqual([])
    expect(links.size).toBe(1)
  }, 60_000)

  it('10 chamadas simultâneas de uma conta NOVA = 1 cliente e 1 assinatura', async () => {
    await adulto('f44-paralelo')
    const rs = await Promise.all(Array.from({ length: 10 }, () => chamar('/assinar', 'f44-paralelo', pedido)))
    expect(rs.map((r) => r.statusCode)).toEqual(Array(10).fill(200))
    expect(asaas.criados.clientes).toBe(1)
    expect(asaas.criados.assinaturas).toBe(1)
    expect(new Set(rs.map((r) => r.body.linkDePagamento)).size).toBe(1)
    const sub = await subs.getActive(asUserId('f44-paralelo'))
    expect(sub.status, 'iniciar continua não concedendo (GAP-001)').toBe('trialing')
  }, 60_000)

  it('trocar o ciclo antes de pagar CANCELA a tentativa pendente no Asaas antes de criar a nova', async () => {
    await adulto('f44-troca')
    const mensal = await chamar('/assinar', 'f44-troca', pedido)
    expect(mensal.statusCode).toBe(200)
    const anual = await chamar('/assinar', 'f44-troca', { ...pedido, ciclo: 'anual' })
    expect(anual.statusCode).toBe(200)
    expect(anual.body.assinatura).not.toBe(mensal.body.assinatura)
    expect(asaas.removidas).toEqual([mensal.body.assinatura])
    expect(asaas.assinaturas.get(mensal.body.assinatura)?.deleted).toBe(true)
    expect(asaas.criados.assinaturas).toBe(2)
    expect(asaas.criados.clientes, 'o cliente da primeira tentativa é reaproveitado').toBe(1)
    const sub = await subs.getActive(asUserId('f44-troca'))
    expect(sub).toMatchObject({ providerSubscriptionId: anual.body.assinatura, cicloDaCobranca: 'anual' })
    // E o anual pedido de novo é o MESMO.
    const deNovo = await chamar('/assinar', 'f44-troca', { ...pedido, ciclo: 'anual' })
    expect(deNovo.body).toMatchObject({ assinatura: anual.body.assinatura, reaproveitada: true })
    expect(asaas.criados.assinaturas).toBe(2)
  })

  it('tentativa já PAGA (webhook a caminho) não deixa abrir outra; o webhook dela concede e ela fica registrada', async () => {
    await adulto('f44-paga')
    const r1 = await chamar('/assinar', 'f44-paga', pedido)
    const pagamento = pagamentosDa(r1.body.assinatura)[0]
    pagamento.status = 'CONFIRMED'
    const r2 = await chamar('/assinar', 'f44-paga', { ...pedido, ciclo: 'anual' })
    expect(r2.statusCode).toBe(409)
    expect(r2.body.code).toBe('pagamento_em_confirmacao')
    expect(asaas.criados.assinaturas).toBe(1)
    expect(asaas.removidas, 'a paga nunca é cancelada pelo checkout').toEqual([])

    const ev = {
      id: 'evt_f44_paga',
      event: 'PAYMENT_CONFIRMED',
      payment: { id: pagamento.id, subscription: r1.body.assinatura, value: 19.9, externalReference: 'f44-paga' },
    }
    const r = await aplicarEvento(ev, 'req-f44')
    expect(r.estado).toBe('aplicado')
    expect(await ent.getPlanForUser(asUserId('f44-paga'))).toBe('premium')
    expect((await subs.getActive(asUserId('f44-paga'))).providerSubscriptionId).toBe(r1.body.assinatura)
  })
})

describe('SEC-F4-4 — o webhook de uma tentativa antiga da mesma conta não vira "pagamento sem plano"', () => {
  it('órfã paga: concede o plano, passa a ser a registrada e a tentativa não paga é cancelada', async () => {
    const u = asUserId('f44-orfa')
    await adulto('f44-orfa')
    // O estado que o código antigo deixava: a linha aponta a ÚLTIMA tentativa (R), e uma anterior (S) ficou viva.
    const orfa = novaAssinatura('f44-orfa', 19.9)
    const registrada = novaAssinatura('f44-orfa', 19.9)
    await subs.upsert(u, {
      provider: 'asaas',
      providerCustomerId: 'cus_orfa',
      providerSubscriptionId: registrada.id,
      meio: 'assinatura',
      plan: 'premium',
      status: 'trialing',
      planoDaCobranca: 'premium',
      cicloDaCobranca: 'mensal',
      matrizDaCobranca: 'atual',
    })
    const pagamento = pagamentosDa(orfa.id)[0]
    pagamento.status = 'RECEIVED'
    const ev = {
      id: 'evt_f44_orfa',
      event: 'PAYMENT_RECEIVED',
      payment: { id: pagamento.id, subscription: orfa.id, value: 19.9, externalReference: 'f44-orfa' },
    }
    const r = await aplicarEvento(ev, 'req-f44')
    expect(r.estado).toBe('aplicado')
    expect(r.motivo).toContain('tentativa-adotada')
    expect(await ent.getPlanForUser(u)).toBe('premium')
    const sub = await subs.getActive(u)
    expect(sub.providerSubscriptionId, 'o "Cancelar" do app tem de alcançar a que cobra').toBe(orfa.id)
    expect(asaas.removidas).toEqual([registrada.id])
    expect(asaas.assinaturas.get(orfa.id)?.deleted).toBe(false)
  })
})

describe('SEC-F4-4 — /comprar reaproveita a cobrança pendente e o cliente da conta', () => {
  it('5 compras em série do mesmo pacote = 1 cobrança e 1 cliente; a assinatura depois usa o MESMO cliente', async () => {
    await adulto('f44-compra')
    const ids = new Set<string>()
    for (let i = 0; i < 5; i++) {
      const r = await chamar('/comprar', 'f44-compra', {
        sku: 'c100',
        nome: 'Pessoa Sintética',
        cpfCnpj: '24971563792',
      })
      expect(r.statusCode, JSON.stringify(r.body)).toBe(200)
      ids.add(r.body.cobranca)
    }
    expect(ids.size).toBe(1)
    expect(asaas.criados.avulsas).toBe(1)
    expect(asaas.criados.clientes).toBe(1)
    const a = await chamar('/assinar', 'f44-compra', pedido)
    expect(a.statusCode).toBe(200)
    expect(asaas.criados.clientes, 'um cliente por conta, achado pelo externalReference').toBe(1)
  })

  it('10 compras simultâneas de uma conta nova = 1 cobrança e 1 cliente', async () => {
    await adulto('f44-compra-par')
    const corpo = { sku: 'c100', nome: 'Pessoa Sintética', cpfCnpj: '24971563792' }
    const rs = await Promise.all(Array.from({ length: 10 }, () => chamar('/comprar', 'f44-compra-par', corpo)))
    expect(rs.map((r) => r.statusCode)).toEqual(Array(10).fill(200))
    expect(asaas.criados.avulsas).toBe(1)
    expect(asaas.criados.clientes).toBe(1)
  }, 60_000)
})

/* ------------------------------------------------------------------ revisão do PR #274 */

/** A linha que o código antigo deixava: tentativa registrada `trialing`, com o plano da cobrança gravado. */
async function linhaTrialing(u: string, ids: { assinatura?: string; parcelamento?: string }, extra: object = {}) {
  await subs.upsert(asUserId(u), {
    provider: 'asaas',
    providerCustomerId: `cus_${u}`,
    providerSubscriptionId: ids.assinatura ?? null,
    providerInstallmentId: ids.parcelamento ?? null,
    meio: ids.parcelamento ? 'parcelamento' : 'assinatura',
    plan: 'premium',
    status: 'trialing',
    planoDaCobranca: 'premium',
    cicloDaCobranca: ids.parcelamento ? 'anual' : 'mensal',
    matrizDaCobranca: 'atual',
    ...extra,
  })
}
const evPago = (id: string, p: Pagamento) => ({
  id,
  event: 'PAYMENT_RECEIVED',
  payment: { id: p.id, subscription: p.subscription, value: p.value, externalReference: p.externalReference },
})

describe('revisão — linha cancelada (estorno/chargeback) não trava a conta', () => {
  it('assinatura viva com mensalidades RECEBIDAS antigas: /assinar cancela a velha e cria a nova (não 409)', async () => {
    const u = 'f44-estornada'
    await adulto(u)
    const velha = novaAssinatura(u, 19.9)
    for (const p of pagamentosDa(velha.id)) Object.assign(p, { status: 'RECEIVED', paymentDate: diasAtras(60) })
    await linhaTrialing(u, { assinatura: velha.id }, { status: 'canceled', cancelAtPeriodEnd: 0 })
    const r = await chamar('/assinar', u, pedido)
    expect(r.statusCode, JSON.stringify(r.body)).toBe(200)
    expect(asaas.removidas, 'a viva da linha cancelada não pode seguir gerando fatura').toEqual([velha.id])
    expect(asaas.criados.assinaturas).toBe(1)
    // E a nova, pedida de novo, é reaproveitada (a linha segue `canceled` até o webhook).
    const deNovo = await chamar('/assinar', u, pedido)
    expect(deNovo.body).toMatchObject({ assinatura: r.body.assinatura, reaproveitada: true })
  })

  it('mas pagamento RECENTE numa linha cancelada ainda é "em confirmação" (409)', async () => {
    const u = 'f44-cancelada-recente'
    await adulto(u)
    const a = novaAssinatura(u, 19.9)
    for (const p of pagamentosDa(a.id)) Object.assign(p, { status: 'CONFIRMED', confirmedDate: hoje() })
    await linhaTrialing(u, { assinatura: a.id }, { status: 'canceled' })
    const r = await chamar('/assinar', u, pedido)
    expect(r.statusCode).toBe(409)
    expect(r.body.code).toBe('pagamento_em_confirmacao')
    expect(asaas.removidas).toEqual([])
  })
})

describe('revisão — o 12x em situacaoDaTentativa', () => {
  const anual12x = { ...pedido, ciclo: 'anual', meio: 'parcelamento' }

  it('12x repetido = 1 parcelamento; trocar para o anual à vista remove o 12x pendente', async () => {
    const u = 'f44-12x'
    await adulto(u)
    const r1 = await chamar('/assinar', u, anual12x)
    const r2 = await chamar('/assinar', u, anual12x)
    expect(r1.statusCode).toBe(200)
    expect(r2.body).toMatchObject({ parcelamento: r1.body.parcelamento, reaproveitada: true })
    expect(asaas.criados.parcelamentos).toBe(1)
    const avista = await chamar('/assinar', u, { ...pedido, ciclo: 'anual' })
    expect(avista.statusCode).toBe(200)
    expect(asaas.removidas).toEqual([r1.body.parcelamento])
    expect(parcelasDo(r1.body.parcelamento).every((p) => p.deleted)).toBe(true)
  })

  it('12x com a 1ª parcela paga numa linha trialing: 409 em confirmação, nada removido', async () => {
    const u = 'f44-12x-pago'
    await adulto(u)
    const r1 = await chamar('/assinar', u, anual12x)
    parcelasDo(r1.body.parcelamento)[0].status = 'CONFIRMED'
    const r2 = await chamar('/assinar', u, pedido)
    expect(r2.statusCode).toBe(409)
    expect(asaas.removidas).toEqual([])
  })
})

describe('revisão — adoção no webhook', () => {
  it('DUAS tentativas pagas: nada é adotado nem concedido, evento nao-aplicado (fila do admin)', async () => {
    const u = 'f44-duas-pagas'
    await adulto(u)
    const s = novaAssinatura(u, 19.9)
    const r = novaAssinatura(u, 19.9)
    pagamentosDa(r.id)[0].status = 'CONFIRMED'
    const pagoS = pagamentosDa(s.id)[0]
    pagoS.status = 'RECEIVED'
    await linhaTrialing(u, { assinatura: r.id })
    const res = await aplicarEvento(evPago('evt_f44_duas', pagoS), 'req-f44')
    expect(res.estado).toBe('nao-aplicado')
    expect(res.motivo).toContain('duas-cobrancas-pagas')
    expect((await subs.getActive(asUserId(u))).providerSubscriptionId).toBe(r.id)
    expect(await ent.getPlanForUser(asUserId(u))).toBe('free')
    expect(asaas.removidas).toEqual([])
  })

  it('registrada com renovação ATRASADA (ativa, período vencido, já paga antes): nao-aplicado, não adota', async () => {
    const u = 'f44-renovacao-atrasada'
    await adulto(u)
    const r = novaAssinatura(u, 19.9)
    Object.assign(pagamentosDa(r.id)[0], { status: 'RECEIVED', paymentDate: diasAtras(40) })
    const s = novaAssinatura(u, 19.9)
    const pagoS = pagamentosDa(s.id)[0]
    pagoS.status = 'RECEIVED'
    await linhaTrialing(u, { assinatura: r.id }, { status: 'active', currentPeriodEnd: Date.now() - 86_400_000 })
    const res = await aplicarEvento(evPago('evt_f44_atrasada', pagoS), 'req-f44')
    expect(res.estado).toBe('nao-aplicado')
    expect((await subs.getActive(asUserId(u))).providerSubscriptionId).toBe(r.id)
    expect(asaas.removidas).toEqual([])
  })

  it('viva=false (a paga já foi removida no Asaas): concede pelo valor, mas não adota nem cancela nada', async () => {
    const u = 'f44-paga-removida'
    await adulto(u)
    const s = novaAssinatura(u, 19.9)
    const pagoS = pagamentosDa(s.id)[0]
    pagoS.status = 'RECEIVED'
    s.deleted = true
    const r = novaAssinatura(u, 19.9)
    await linhaTrialing(u, { assinatura: r.id })
    const res = await aplicarEvento(evPago('evt_f44_removida', pagoS), 'req-f44')
    expect(res.estado).toBe('aplicado')
    expect(res.motivo ?? '').not.toContain('tentativa-adotada')
    expect(await ent.getPlanForUser(asUserId(u))).toBe('premium')
    expect((await subs.getActive(asUserId(u))).providerSubscriptionId).toBe(r.id)
    expect(asaas.removidas).toEqual([])
  })

  it('registrada era um 12x pendente: a assinatura paga é adotada e o parcelamento removido', async () => {
    const u = 'f44-adota-sobre-12x'
    await adulto(u)
    const ins = novoParcelamento(u, 149.9).installment as string
    const s = novaAssinatura(u, 19.9)
    const pagoS = pagamentosDa(s.id)[0]
    pagoS.status = 'RECEIVED'
    await linhaTrialing(u, { parcelamento: ins })
    const res = await aplicarEvento(evPago('evt_f44_sobre_12x', pagoS), 'req-f44')
    expect(res.estado).toBe('aplicado')
    expect(res.motivo).toContain('tentativa-adotada')
    const sub = await subs.getActive(asUserId(u))
    expect(sub).toMatchObject({ providerSubscriptionId: s.id, providerInstallmentId: null, meio: 'assinatura' })
    expect(asaas.removidas).toEqual([ins])
  })

  it('encerrarDeslocada que devolve "paga" ou "falhou" fica no motivo, sem deixar de conceder', async () => {
    for (const resultado of ['paga', 'falhou'] as const) {
      const u = `f44-deslocada-${resultado}`
      await adulto(u)
      const s = novaAssinatura(u, 19.9)
      const pagoS = pagamentosDa(s.id)[0]
      pagoS.status = 'RECEIVED'
      const r = novaAssinatura(u, 19.9)
      await linhaTrialing(u, { assinatura: r.id })
      const adocao = { ...checkout.adocaoPeloAsaas, encerrarDeslocada: async () => resultado }
      const res = await aplicarEvento(
        evPago(`evt_f44_desl_${resultado}`, pagoS),
        'req-f44',
        asaasLib.buscarPagamento,
        false,
        asaasLib.conferirAssinatura,
        adocao,
      )
      expect(res.estado).toBe('aplicado')
      expect(res.motivo).toContain(`tentativa-deslocada-nao-cancelada (${resultado})`)
      expect(await ent.getPlanForUser(asUserId(u))).toBe('premium')
      expect((await subs.getActive(asUserId(u))).providerSubscriptionId).toBe(s.id)
    }
  })

  it('adocaoPeloAsaas.encerrarDeslocada de verdade: "paga" com pagamento, "falhou" com o DELETE em 500', async () => {
    const paga = novaAssinatura('f44-enc', 19.9)
    pagamentosDa(paga.id)[0].status = 'CONFIRMED'
    expect(await checkout.adocaoPeloAsaas.encerrarDeslocada({ assinatura: paga.id })).toBe('paga')
    const falha = novaAssinatura('f44-enc', 19.9)
    asaas.deleteFalha.add(falha.id)
    expect(await checkout.adocaoPeloAsaas.encerrarDeslocada({ assinatura: falha.id })).toBe('falhou')
    const ok = novaAssinatura('f44-enc', 19.9)
    expect(await checkout.adocaoPeloAsaas.encerrarDeslocada({ assinatura: ok.id })).toBe('cancelada')
    expect(asaas.removidas).toEqual([ok.id])
  })
})

describe('revisão — a trava', () => {
  it('é solta quando fn lança: o próximo checkout da conta entra na hora', async () => {
    await expect(
      checkout.comTravaDeCheckout('f44-trava', async () => {
        throw new Error('falha no meio')
      }),
    ).rejects.toThrow('falha no meio')
    const { sql } = await import('drizzle-orm')
    const sobrou = dbMod.linhas(
      await dbMod.db.execute(sql`SELECT chave FROM travas WHERE chave = 'g:checkout:f44-trava'`),
    )
    expect(sobrou).toEqual([])
    const t0 = Date.now()
    expect(await checkout.comTravaDeCheckout('f44-trava', async () => 'ok')).toBe('ok')
    expect(Date.now() - t0).toBeLessThan(1_000)
  })

  it('o prazo cobre o pior caso: 8 chamadas de 15 s com folga', () => {
    expect(checkout.PRAZO_DA_TRAVA_MS).toBeGreaterThanOrEqual(8 * 15_000 * 2)
  })
})
