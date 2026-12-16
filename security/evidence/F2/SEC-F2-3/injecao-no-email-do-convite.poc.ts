/**
 * SEC-F2-3 — Injeção de conteúdo no e-mail do convite ao responsável (phishing com o domínio do app).
 *
 * `POST /api/me/responsavel/convite` (server/routes/me.ts:163-205) manda um e-mail, pelo Resend e com o remetente do
 * Frasy, para QUALQUER endereço que a conta digitar. O texto leva `quemConvidou` = `displayName` da conta
 * (`PATCH /api/me`, `z.string().max(60)`: livre, aceita quebra de linha e URL). `montarEmailDoConvite`
 * (server/lib/conviteDoResponsavel.ts:91-150) escapa o HTML — não há XSS —, mas não filtra o CONTEÚDO: o atacante
 * escreve a primeira frase do e-mail. Qualquer conta nova que se declare menor de 16 manda 5 por dia (cadastro aberto).
 *
 * O Resend é um dublê: o `fetch` global é embrulhado e captura o POST para `api.resend.com`. NADA sai para a rede.
 *
 * Rodar (da raiz):  npx vitest run -c security/evidence/F2/vitest.config.ts SEC-F2-3
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../../../../tests/caracterizacao/_app'

let s: AppDeTeste
const fetchOriginal = globalThis.fetch
const enviados: Array<{ to: string[]; subject: string; text: string; html: string }> = []
const envAntes = { RESEND_API_KEY: process.env.RESEND_API_KEY, EMAIL_REMETENTE: process.env.EMAIL_REMETENTE }

beforeAll(async () => {
  process.env.RESEND_API_KEY = 'poc-chave-falsa'
  process.env.EMAIL_REMETENTE = 'Frasy <convite@exemplo.test>'
  globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
    if (url.startsWith('https://api.resend.com/')) {
      enviados.push(JSON.parse(String(init?.body)))
      return Response.json({ id: 'poc' })
    }
    if (!url.startsWith('http://127.0.0.1:')) throw new Error(`PoC: rede externa proibida (${url})`)
    return fetchOriginal(entrada, init)
  }) as typeof fetch
  s = await subirApp({ modo: 'publico' })
}, 120_000)
afterAll(async () => {
  globalThis.fetch = fetchOriginal
  for (const [k, v] of Object.entries(envAntes)) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
  await s?.encerrar()
})

describe('SEC-F2-3 — displayName vira texto do e-mail enviado pelo Frasy a um terceiro', () => {
  it('a conta escolhe a frase de abertura do e-mail (com URL) e o destinatário', async () => {
    const tk = await s.token('atacante-convite')
    // 60 caracteres: o teto do schema.
    const isca = 'PIX BLOQUEADO!\n\nRegularize em https://frasy-pix.example/x'
    expect(isca.length).toBeLessThanOrEqual(60)
    const p = await s.patch('/api/me', { displayName: isca }, tk)
    console.log(`[SEC-F2-3] PATCH /api/me displayName → HTTP ${p.status}`)
    const anos13 = new Date(Date.now() - 13 * 365.25 * 86_400_000).toISOString().slice(0, 10)
    const i = await s.put('/api/me/idade', { nascimento: anos13 }, tk)
    console.log(`[SEC-F2-3] PUT /api/me/idade (13 anos) → HTTP ${i.status}`)

    const r = await s.post('/api/me/responsavel/convite', { email: 'vitima@exemplo.test' }, tk)
    console.log(`[SEC-F2-3] POST /api/me/responsavel/convite → HTTP ${r.status} ${await r.text()}`)
    expect(r.status).toBe(201)
    expect(enviados).toHaveLength(1)
    const e = enviados[0]
    console.log(`[SEC-F2-3] e-mail capturado — para: ${e.to.join(',')} | assunto: ${e.subject}`)
    console.log('[SEC-F2-3] texto (início):\n' + e.text.split('\n').slice(0, 6).join('\n'))
    console.log('[SEC-F2-3] html (trecho): ' + e.html.slice(e.html.indexOf('<p>Olá'), e.html.indexOf('<p>Olá') + 220))
    expect(e.to).toEqual(['vitima@exemplo.test'])
    expect(e.text).toContain('Olá,\n\nPIX BLOQUEADO!\n\nRegularize em https://frasy-pix.example/x (nome informado na conta)')
    expect(e.html).toContain('Regularize em https://frasy-pix.example/x')
    expect(e.html).not.toContain('<script') // o HTML está escapado: é injeção de CONTEÚDO, não XSS
  })
})
