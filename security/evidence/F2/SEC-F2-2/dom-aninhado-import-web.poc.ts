/**
 * SEC-F2-2 — Página pequena com `<div>` aninhados prende o servidor por dezenas de segundos em `/api/import/web`.
 *
 * `extractArticle` (server/import/web.ts:120-125) passa o HTML buscado ao `linkedom` e ao `Readability` sem teto de
 * PROFUNDIDADE nem de tempo; o único teto é de BYTES (4 MB). Com o DOM do `linkedom`, o custo do `Readability` cresce
 * de forma super-linear com o aninhamento (medido fora da rota: 1.000 níveis ≈ 2,5 s; 2.000 ≈ 21 s; 5.000 ≈ 98 s até
 * estourar a pilha). 2.000 `<div>` são 10 KB.
 *
 * O "site do atacante" é um dublê: o `fetch` global é embrulhado e responde só para `https://203.0.113.10/` (IP
 * literal de documentação, que a guarda anti-SSRF aceita como público). NADA sai para a rede.
 *
 * Rodar (da raiz):  npx vitest run -c security/evidence/F2/vitest.config.ts SEC-F2-2
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../../../../tests/caracterizacao/_app'

const HOST_HOSTIL = 'https://203.0.113.10/'
const PROFUNDIDADE = Number(process.env.PROFUNDIDADE ?? 1500)

let s: AppDeTeste
let tk: string
const fetchOriginal = globalThis.fetch
let paginaHostil = ''

beforeAll(async () => {
  globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
    if (url.startsWith(HOST_HOSTIL)) {
      return new Response(paginaHostil, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } })
    }
    if (!url.startsWith('http://127.0.0.1:')) throw new Error(`PoC: rede externa proibida (${url})`)
    return fetchOriginal(entrada, init)
  }) as typeof fetch
  s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
  tk = await s.token('atacante-import-web')
}, 120_000)
afterAll(async () => {
  globalThis.fetch = fetchOriginal
  await s?.encerrar()
})

async function importar(html: string) {
  paginaHostil = html
  const t0 = performance.now()
  let fim = false
  const pedido = s.post('/api/import/web', { url: `${HOST_HOSTIL}artigo` }, tk).then(async (r) => {
    const corpo = await r.text()
    fim = true
    return { status: r.status, corpo }
  })
  let travou = 0
  while (!fim) {
    const antes = performance.now()
    await new Promise((r) => setTimeout(r, 50))
    travou = Math.max(travou, performance.now() - antes - 50)
  }
  return { ...(await pedido), ms: performance.now() - t0, travou }
}

describe('SEC-F2-2 — DOM aninhado no import de página', () => {
  it(`${PROFUNDIDADE} <div> aninhados (≈${((PROFUNDIDADE * 5) / 1024).toFixed(0)} KB) travam o event loop`, async () => {
    const texto = '<p>Um texto comum de artigo, com frases e palavras suficientes para o Readability aceitar.</p>'
    const controle = await importar(`<html><body><article>${texto.repeat(20)}</article></body></html>`)
    const ataque = await importar(`<html><body>${'<div>'.repeat(PROFUNDIDADE)}texto texto texto, texto.</body></html>`)
    console.log(
      `[SEC-F2-2] controle: HTTP ${controle.status} em ${controle.ms.toFixed(0)} ms | ` +
        `ataque (${PROFUNDIDADE} níveis, ${(paginaHostil.length / 1024).toFixed(1)} KB): HTTP ${ataque.status} em ` +
        `${ataque.ms.toFixed(0)} ms, event loop parado por ${ataque.travou.toFixed(0)} ms`,
    )
    expect(controle.status).toBe(200)
    expect(ataque.travou).toBeGreaterThan(3_000)
  })
})
