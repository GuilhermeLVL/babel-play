/** O crédito pré-pago do OpenRouter: o vigia avisa antes de acabar, e o 402 do provedor vira erro uma vez por hora. */
import { describe, expect, it, vi } from 'vitest'

import { avaliarCredito, avisarCreditoEsgotado, checarCreditoDeIa, CREDITO_MINIMO_USD } from '../server/lib/creditoDeIa'

const ENV = { OPENROUTER_API_KEY: 'chave-de-teste', LLM_API_KEY: 'groq-de-teste' } as unknown as NodeJS.ProcessEnv
const resposta = (status: number, corpo: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(corpo), { status })) as unknown as typeof fetch

describe('avaliarCredito', () => {
  it.each([
    [200, CREDITO_MINIMO_USD, true],
    [200, CREDITO_MINIMO_USD - 0.01, false],
    [200, 0, false],
    [200, null, true],
    [401, null, false],
    [402, null, false],
    [500, null, true],
  ])('HTTP %s com %s restante: ok=%s', (status, restante, ok) => {
    expect(avaliarCredito(status, restante).ok).toBe(ok)
  })
})

describe('checarCreditoDeIa', () => {
  it('lê o limite que resta na chave, sem mostrar a chave', async () => {
    const buscar = resposta(200, { data: { limit_remaining: 1.5 } })
    const c = await checarCreditoDeIa(ENV, buscar)
    expect(c.ok).toBe(false)
    expect(c.detalhe).toContain('US$ 1.50')
    expect(JSON.stringify(c)).not.toContain('chave-de-teste')
    expect(buscar).toHaveBeenCalledWith('https://openrouter.ai/api/v1/key', expect.anything())
  })

  it('sem OpenRouter no registro não chama a rede; rede fora não é alarme falso', async () => {
    const buscar = resposta(200, {})
    expect((await checarCreditoDeIa({} as NodeJS.ProcessEnv, buscar)).ok).toBe(true)
    expect(buscar).not.toHaveBeenCalled()
    const cai = vi.fn(async () => Promise.reject(new Error('sem rede'))) as unknown as typeof fetch
    expect((await checarCreditoDeIa(ENV, cai)).ok).toBe(true)
  })
})

it('o 402 do provedor avisa uma vez por hora; outro status, nunca', () => {
  const t = 10 * 3_600_000
  expect(avisarCreditoEsgotado('llm-primario', 429, t)).toBe(false)
  expect(avisarCreditoEsgotado('llm-primario', 402, t)).toBe(true)
  expect(avisarCreditoEsgotado('llm-primario', 402, t + 60_000)).toBe(false)
  expect(avisarCreditoEsgotado('llm-primario', 402, t + 3_600_000)).toBe(true)
})
