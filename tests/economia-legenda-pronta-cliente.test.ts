/**
 * A MARCA DA LEGENDA PRONTA NO CLIENTE (openspec `economia-de-uso`, D4/3.5): o adaptador de tradução só manda
 * `legendaPronta: true` quando o chamador pede E o texto não é fala. Sem o pedido, o corpo é o de sempre.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/data/api', () => ({ apiFetch: vi.fn() }))

import { apiFetch } from '../src/data/api'
import { ServerLlmMt } from '../src/gateway/adapters/serverLlmMt'

const apiFetchMock = vi.mocked(apiFetch)

const ok = () =>
  new Response(JSON.stringify({ text: 'olá' }), { status: 200, headers: { 'content-type': 'application/json' } })
const corpoEnviado = (): Record<string, unknown> =>
  JSON.parse(String((apiFetchMock.mock.calls.at(-1)?.[1] as RequestInit).body))

beforeEach(() => {
  apiFetchMock.mockReset()
  apiFetchMock.mockResolvedValue(ok())
})

describe('legendaPronta no corpo do /api/ai/mt', () => {
  it('pedida em texto escrito: vai true', async () => {
    await new ServerLlmMt().translate('Hello', 'en', 'pt', { legendaPronta: true })
    expect(corpoEnviado().legendaPronta).toBe(true)
  })
  it('não pedida: o corpo não leva o campo', async () => {
    await new ServerLlmMt().translate('Hello', 'en', 'pt')
    expect('legendaPronta' in corpoEnviado()).toBe(false)
  })
  it('fala nunca é legenda pronta, mesmo se pedida', async () => {
    await new ServerLlmMt().translate('Hello', 'en', 'pt', { legendaPronta: true, falada: true })
    expect('legendaPronta' in corpoEnviado()).toBe(false)
  })
})
