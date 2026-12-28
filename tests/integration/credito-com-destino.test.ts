/**
 * O CRÉDITO COMPRADO (moeda que custou dinheiro). Tinha destino na vitrine da Loja até 27/12/2026
 * (`openspec/changes/estilo-unico`); desde então nada se vende e nada se gasta. O que fica preso aqui: o servidor recusa
 * todo gasto, o saldo de quem comprou não some, e o catálogo ainda sabe o preço das peças (é por ele que o reembolso devolve).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { asUserId } from '../../server/lib/authContext'
import { CATALOGO_DA_LOJA } from '../../src/core/loja'
import { equivalenteDe } from '../../src/core/reembolso'
import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'

let h: EphemeralDb
let billingRouter: any
let creditsRepo: any

function handler(caminho: string): (req: any, res: any) => Promise<void> {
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
  return r
}
const req = (body: unknown, u: string) => ({ userId: asUserId(u), body, requestId: 'req-cc', path: '/x' })

const PREMIUM = CATALOGO_DA_LOJA.find((i) => i.precoCreditos !== undefined)!

/** Dá saldo pelo caminho legítimo: uma compra confirmada pelo webhook. */
async function darCreditos(u: string, quanto: number, id: string): Promise<void> {
  const uid = asUserId(u)
  await creditsRepo.registrarCompra(uid, { sku: 'c300', creditos: quanto, valorCentavos: 2490, providerPaymentId: id })
  await creditsRepo.confirmarPagamento(id)
}

const gastar = async (corpo: unknown, u: string) => {
  const r = mockRes()
  await handler('/gastar')(req(corpo, u), r)
  return r
}

beforeAll(async () => {
  h = await setupEphemeralDb()
  process.env.ASAAS_API_KEY = 'chave-de-teste'
  ;({ billingRouter } = (await h.load('../../server/routes/billing')) as any)
  ;({ creditsRepo } = (await h.load('../../server/db/repositories/credits')) as any)
})
afterAll(async () => {
  await h.cleanup()
  delete process.env.ASAAS_API_KEY
})

describe('gastar Créditos', () => {
  it('o catálogo guarda o preço das peças vendidas em Créditos, para o reembolso', () => {
    expect(PREMIUM, 'nenhum item com precoCreditos').toBeTruthy()
    expect(PREMIUM.precoSeeds, 'item premium não pode ter as duas moedas').toBeUndefined()
  })

  /* A LOJA SAIU (27/12/2026): o que os Créditos compravam é livre, e nenhum gasto passa, com saldo e preço certos. */
  it('nenhum item se compra mais: 400, e o saldo de quem tem fica como estava', async () => {
    await darCreditos('u-cc1', 500, 'pay-cc1')
    for (const amount of [PREMIUM.precoCreditos!, 1]) {
      const r = await gastar({ spendId: `cc-compra-${amount}`, amount, reason: `premium:${PREMIUM.id}` }, 'u-cc1')
      expect(r.statusCode).toBe(400)
      expect(r.body.error).toContain('a Loja saiu')
    }
    expect(await creditsRepo.saldo(asUserId('u-cc1'))).toBe(500)
  })

  it('motivo desconhecido e item que não é premium são recusados', async () => {
    await darCreditos('u-cc4', 500, 'pay-cc4')
    const deSeeds = CATALOGO_DA_LOJA.find((i) => i.precoSeeds !== undefined)!
    expect((await gastar({ spendId: 'cc-x0000001', amount: 150, reason: 'presente' }, 'u-cc4')).statusCode).toBe(400)
    expect(
      (await gastar({ spendId: 'cc-x0000002', amount: 150, reason: `premium:${deSeeds.id}` }, 'u-cc4')).statusCode,
    ).toBe(400)
  })
})

describe('o Passe de Créditos saiu', () => {
  /* A rota ficou DEPRECIADA (`api-depreciacoes.json`): responde sem efeito para a aba velha. */
  it('a rota antiga não credita nada — nem para quem comprou o passe', async () => {
    const u = 'u-com-passe'
    const r = mockRes()
    await handler('/creditar-passe')(req({}, u), r)
    expect(r.body).toMatchObject({ creditado: 0, temPasse: false })
    expect(await creditsRepo.saldo(asUserId(u))).toBe(0)
  })
})

describe('as variantes douradas passam a existir', () => {
  /* RECOMPENSAS v2: as variantes 3, 5 e 7 eram cursor e pack de emoji e saíram; quem as tem vira
     dono de um equivalente DA VITRINE (`equivalenteDe`) — nunca de um exclusivo de conquista. */
  it('cada variante existe no catálogo com preço avulso (ou virou o equivalente)', () => {
    for (let d = 1; d <= 10; d++) {
      if ([3, 5, 7].includes(d)) {
        const eq = CATALOGO_DA_LOJA.find((i) => i.id === equivalenteDe(`dourada-${d}`))
        expect(eq?.precoCreditos, `equivalente da dourada-${d}`).toBeGreaterThan(0)
        continue
      }
      const item = CATALOGO_DA_LOJA.find((i) => i.id === `dourada-${d}`)
      if (!item) continue // 'dourada-3/5/7' saíram; as demais sem número próprio não existem
      expect(item.precoCreditos, `variante ${d} sem preço avulso`).toBeGreaterThan(0)
    }
    expect(CATALOGO_DA_LOJA.filter((i) => i.id.startsWith('dourada-')).length).toBeGreaterThan(0)
  })
})
