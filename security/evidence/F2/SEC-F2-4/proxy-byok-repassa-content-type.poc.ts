/**
 * SEC-F2-4 — O proxy BYOK devolve, na origem do app, o corpo E o `Content-Type` escolhidos pelo provedor.
 *
 * `encaminharChat` (server/ai/proxy.ts:96-97) faz `res.setHeader('Content-Type', upstream.headers.get('content-type'))`
 * e repassa o corpo em stream. O provedor é a `baseUrl` da credencial que a própria conta cadastrou: qualquer host
 * público. Resultado: a rota de chat do BYOK serve `text/html` (ou `image/svg+xml`, `application/javascript`)
 * arbitrário sob o domínio do Frasy. Hoje o impacto é baixo — a rota é POST com `Authorization: Bearer` e
 * `x-credential-id`, que um navegador não manda numa navegação, e a CSP do helmet barra script inline —, por isso
 * P3 (defesa em profundidade).
 *
 * O provedor é um dublê: o `fetch` global responde só para `https://203.0.113.10/` e LANÇA para qualquer outro
 * destino que não seja o próprio app local. NADA sai para a rede, nenhuma chave de IA é usada (os testes ignoram o .env).
 *
 * Rodar (da raiz):  npx vitest run -c security/evidence/F2/vitest.config.ts SEC-F2-4
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../../../../tests/caracterizacao/_app'

const PROVEDOR = 'https://203.0.113.10'
const ROTA = ['/api/ai/llm', 'chat', 'completions'].join('/')
let s: AppDeTeste
const fetchOriginal = globalThis.fetch

beforeAll(async () => {
  globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
    if (url.startsWith(PROVEDOR)) {
      return new Response('<!doctype html><h1>Frasy</h1><script>alert(document.domain)</script>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })
    }
    if (!url.startsWith('http://127.0.0.1:')) throw new Error(`PoC: rede externa proibida (${url})`)
    return fetchOriginal(entrada, init)
  }) as typeof fetch
  s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
}, 120_000)
afterAll(async () => {
  globalThis.fetch = fetchOriginal
  await s?.encerrar()
})

describe('SEC-F2-4 — Content-Type do provedor repassado', () => {
  it('o servidor responde text/html escolhido pelo provedor, sob o domínio do app', async () => {
    const tk = await s.token('atacante-byok')
    const c = await s.post('/api/ai/credentials', { label: 'x', kind: 'openai', baseUrl: `${PROVEDOR}/v1`, secret: 'k' }, tk)
    expect(c.status).toBe(200)
    const { id } = (await c.json()) as { id: string }
    const r = await s.chamar('POST', ROTA, {
      token: tk,
      headers: { 'x-credential-id': id },
      body: { model: 'm', messages: [{ role: 'user', content: 'oi' }] },
    })
    const corpo = await r.text()
    console.log(`[SEC-F2-4] POST ${ROTA} → HTTP ${r.status} content-type=${r.headers.get('content-type')}`)
    console.log(`[SEC-F2-4] content-security-policy=${r.headers.get('content-security-policy')}`)
    console.log(`[SEC-F2-4] x-content-type-options=${r.headers.get('x-content-type-options')} corpo=${corpo}`)
    expect(r.headers.get('content-type')).toMatch(/^text\/html/)
    expect(corpo).toContain('<script>')
  })
})
