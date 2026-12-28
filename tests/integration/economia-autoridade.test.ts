/**
 * O SERVIDOR É A AUTORIDADE SOBRE O VALOR (mudança servidor-e-autoridade).
 *
 * Este arquivo existe por causa de três ataques que a auditoria de 01/09 encontrou em
 * `POST /api/metrics/seeds/gastar` e que a suíte antiga não pegava — ela protegia CONTABILIDADE
 * (idempotência, unicidade por usuário, valor negativo) e nunca AUTORIZAÇÃO:
 *
 *   1. `{amount: 1, reason: 'loja:tema-custom'}` comprava o lendário de 600 Seeds por 1 — e como a
 *      posse é derivada do razão (`reason LIKE 'loja:%'`), o servidor passava a ATESTAR a posse.
 *   2. `reason: 'loja:tema-aurora'` entregava um item EXCLUSIVO de conquista, que a Loja não vende.
 *   3. Não havia conferência de saldo: dava para gastar o que não se tinha, porque o único guarda
 *      era o botão desabilitado na tela — e um cliente adulterado não tem botão.
 *
 * O contrato preso aqui: motivo tem de autorizar, preço tem de ser o do catálogo, saldo tem de
 * pagar — e a idempotência continua valendo mesmo depois de o saldo acabar.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { asUserId } from '../../server/lib/authContext'
import { CATALOGO_DA_LOJA } from '../../src/core/loja'
import { cumprirColecionadorNoExpress } from '../harness/colecionador'
import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'

let h: EphemeralDb
let metricsRouter: any

function handler(caminho: string): (req: any, res: any) => Promise<void> {
  const camada = metricsRouter.stack.find((l: any) => l.route?.path === caminho && l.route?.methods?.post)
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
const req = (body: unknown, u: string) => ({ userId: asUserId(u), body, requestId: 'req-aut', path: '/x' })

/** Dá saldo ao usuário pelo caminho legítimo: `colecionador` vale 100 Seeds pela regra (e a
    rodada que cumpre os pré-requisitos dele, conferidos desde 27/09, rende mais 20). */
async function darSaldo(u: string): Promise<void> {
  await cumprirColecionadorNoExpress(h, u)
  await handler('/seeds/creditar')(req({ creditoId: 'conquista-colecionador' }, u), mockRes())
}

const gastar = async (corpo: unknown, u: string) => {
  const r = mockRes()
  await handler('/seeds/gastar')(req(corpo, u), r)
  return r
}

/* Escolhidos do catálogo REAL: se um preço mudar, o teste continua correto porque lê de lá. */
const BARATO = [...CATALOGO_DA_LOJA]
  .filter((i) => i.precoSeeds !== undefined && !i.exclusivoDe)
  .sort((a, b) => a.precoSeeds! - b.precoSeeds!)[0]
const CARO = [...CATALOGO_DA_LOJA]
  .filter((i) => i.precoSeeds !== undefined && !i.exclusivoDe)
  .sort((a, b) => b.precoSeeds! - a.precoSeeds!)[0]
const EXCLUSIVO = CATALOGO_DA_LOJA.find((i) => i.exclusivoDe)!

beforeAll(async () => {
  h = await setupEphemeralDb()
  ;({ metricsRouter } = (await h.load('../../server/routes/metrics')) as any)
})
afterAll(async () => {
  await h.cleanup()
})

describe('o motivo precisa autorizar', () => {
  it('item inexistente é recusado', async () => {
    const r = await gastar({ spendId: 'sp-inex-01', amount: 10, reason: 'loja:nao-existe' }, 'u-a1')
    expect(r.statusCode).toBe(400)
  })

  it('EXCLUSIVO de conquista não se compra, nem pelo preço certo', async () => {
    await darSaldo('u-a2')
    const r = await gastar({ spendId: 'sp-excl-01', amount: 1, reason: `loja:${EXCLUSIVO.id}` }, 'u-a2')
    expect(r.statusCode, `${EXCLUSIVO.id} não pode ser comprável`).toBe(400)
  })

  it('motivo em formato livre é recusado — o razão deixou de ser texto solto', async () => {
    for (const reason of ['presente', 'LOJA:x', 'loja', '']) {
      const r = await gastar({ spendId: `sp-livre-${reason.length}x`, amount: 1, reason: reason || 'z' }, 'u-a3')
      expect(r.statusCode).toBe(400)
    }
  })
})

describe('a Loja saiu (27/12/2026)', () => {
  it('item do catálogo, com saldo e com o preço certo, é recusado; o saldo não muda', async () => {
    await darSaldo('u-a4')
    for (const item of [BARATO, CARO]) {
      const r = await gastar(
        { spendId: `sp-loja-${item.id}`, amount: item.precoSeeds!, reason: `loja:${item.id}` },
        'u-a4',
      )
      expect(r.statusCode).toBe(400)
      expect(r.body.error).toContain('a Loja saiu')
    }
  })
})

describe('o saldo precisa pagar', () => {
  it('sem saldo nenhum, o gasto é recusado com 402 e o quanto falta', async () => {
    const r = await gastar({ spendId: 'sp-sem-saldo1', amount: 40, reason: 'pular-rodada' }, 'u-a5')
    expect(r.statusCode).toBe(402)
    expect(r.body.code).toBe('saldo_insuficiente')
    expect(r.body.detalhes?.falta).toBe(40)
  })

  it('preço diferente do fixo é recusado, e a resposta diz o preço certo', async () => {
    await darSaldo('u-a9')
    const r = await gastar({ spendId: 'sp-barato-01', amount: 1, reason: 'pular-rodada' }, 'u-a9')
    expect(r.statusCode).toBe(400)
    /* O PREÇO CERTO CHEGA À TELA por um lugar só: `detalhes` no envelope `{ error, code?, detalhes? }` (achado A30). */
    expect(r.body.code).toBe('preco_divergente')
    expect(r.body.detalhes).toMatchObject({ preco: 40 })
  })

  it('o reenvio continua idempotente mesmo quando o saldo não pagaria outro gasto', async () => {
    const u = 'u-a6'
    await darSaldo(u) // 120 Seeds: três gastos de 40 esvaziam
    const corpo = (n: number) => ({ spendId: `sp-ok-00000${n}`, amount: 40, reason: 'pular-rodada' })
    for (const n of [1, 2, 3]) expect((await gastar(corpo(n), u)).statusCode).toBe(200)
    /* O REENVIO. Sem a guarda de "já foi cobrado", esta chamada viraria 402. Idempotência que só funciona com saldo
       sobrando não é idempotência. */
    const r2 = await gastar(corpo(3), u)
    expect(r2.statusCode).toBe(200)
    expect(r2.body.jaExistia).toBe(true)
  })
})

describe('os outros motivos do formato fechado', () => {
  it('pular rodada cobra o preço fixo', async () => {
    await darSaldo('u-a7')
    const r = await gastar({ spendId: 'sp-pular-0001', amount: 40, reason: 'pular-rodada' }, 'u-a7')
    expect(r.statusCode).toBe(200)
  })

  it('aprimoramento fora da escada é recusado', async () => {
    await darSaldo('u-a8')
    const r = await gastar({ spendId: 'sp-apr-00001', amount: 50, reason: 'aprimoramento:particulas:9' }, 'u-a8')
    expect(r.statusCode).toBe(400)
  })
})
