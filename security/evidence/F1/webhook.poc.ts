/**
 * WEBHOOK ASAAS — gate de autenticação (coverage). A idempotência/assinatura/replay e a concessão
 * de plano POR VALOR (nunca por parâmetro do cliente) já têm cobertura própria do projeto
 * (tests/integration/billing-webhook*.test.ts). Aqui confirmamos, pelo caminho HTTP real, que:
 *   - sem segredo configurado → 501 (não processa nada vindo da internet);
 *   - token ausente ou errado → 401;
 *   - o segredo é comparado em tempo constante (timingSafeEqual, lido no código).
 *
 * E a defesa estrutural contra "plano por parâmetro do cliente": NENHUMA rota de cliente
 * (`/api/billing/assinar`, `/comprar`, `/trocar`) muda `subscriptions.plan` — só o webhook, pelo
 * valor pago. Confirmado por leitura (billing.ts) e pelos testes de venda do projeto.
 *
 * Rode:
 *   npx vitest run --config security/evidence/F1/vitest.poc.config.ts security/evidence/F1/webhook.poc.ts
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../../../tests/caracterizacao/_app'

const CAMINHO = '/api/billing/webhook/asaas'

describe('F1 · webhook Asaas — gate de autenticação', () => {
  let s: AppDeTeste
  const salvo = process.env.ASAAS_WEBHOOK_TOKEN

  beforeAll(async () => {
    s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
  }, 60_000)
  afterAll(async () => {
    if (salvo === undefined) delete process.env.ASAAS_WEBHOOK_TOKEN
    else process.env.ASAAS_WEBHOOK_TOKEN = salvo
    await s?.encerrar()
  })

  it('sem ASAAS_WEBHOOK_TOKEN configurado → 501 (não promove plano vindo da internet)', async () => {
    delete process.env.ASAAS_WEBHOOK_TOKEN
    const r = await s.chamar('POST', CAMINHO, { body: { event: 'PAYMENT_CONFIRMED', id: 'evt_1' } })
    expect(r.status).toBe(501)
  })

  it('token ausente → 401', async () => {
    process.env.ASAAS_WEBHOOK_TOKEN = 'segredo-de-teste-f1'
    const r = await s.chamar('POST', CAMINHO, { body: { event: 'PAYMENT_CONFIRMED', id: 'evt_2' } })
    expect(r.status).toBe(401)
  })

  it('token errado → 401 (não vira promoção de plano)', async () => {
    process.env.ASAAS_WEBHOOK_TOKEN = 'segredo-de-teste-f1'
    const r = await s.chamar('POST', CAMINHO, {
      body: { event: 'PAYMENT_CONFIRMED', id: 'evt_3', payment: { subscription: 'sub_x', value: 19.9 } },
      headers: { 'asaas-access-token': 'palpite-errado' },
    })
    expect(r.status).toBe(401)
  })
})
