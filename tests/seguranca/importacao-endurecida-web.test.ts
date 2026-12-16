/**
 * IMPORTAÇÃO ENDURECIDA (openspec `importacao-endurecida`) — SEC-F2-2 pela rota HTTP real (`POST /api/import/web`).
 *
 * Uma página de 7,4 KB com 1.500 `<div>` aninhados prendia o processo ~20 s (linkedom + Readability, sem teto de
 * profundidade nem de elementos). Agora estourar os tetos de DOM responde 400 rápido, e um artigo comum segue 200.
 *
 * O "site" é um servidor HTTP em loopback; como em `tests/integration/import-web-charset.test.ts`, a guarda anti-SSRF é
 * neutralizada só aqui (ela tem os próprios testes em `ssrf-rebinding`/`ssrf-vetores`). Nada sai para a rede.
 */
import { createServer, type Server } from 'node:http'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('../../server/ai/ssrf', async (original) => {
  const real = await original<typeof import('../../server/ai/ssrf')>()
  return {
    ...real,
    assertPublicUrl: vi.fn(async () => {}),
    fetchSeguro: vi.fn((url: string, init: RequestInit) =>
      fetch(url, { ...init, dispatcher: undefined } as RequestInit),
    ),
  }
})

import { MAX_ELEMENTOS_DO_DOM, MAX_PESO_DO_DOM, MAX_PROFUNDIDADE_DO_DOM } from '../../server/import/web'
import { type AppDeTeste, subirApp } from '../caracterizacao/_app'

let s: AppDeTeste
let tk: string
let alvo: Server
let base = ''
const paginas = new Map<string, string>()

beforeAll(async () => {
  alvo = createServer((req, res) => {
    const corpo = paginas.get(req.url ?? '')
    if (corpo === undefined) {
      res.statusCode = 404
      res.end()
      return
    }
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.end(corpo)
  })
  await new Promise<void>((ok) => alvo.listen(0, '127.0.0.1', () => ok()))
  const e = alvo.address()
  base = `http://127.0.0.1:${typeof e === 'object' && e ? e.port : 0}`
  s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
  tk = await s.token('importacao-endurecida-web')
}, 120_000)

afterAll(async () => {
  await s?.encerrar()
  await new Promise<void>((ok) => alvo.close(() => ok()))
})

async function importar(caminho: string, html: string) {
  paginas.set(caminho, html)
  const t0 = performance.now()
  const r = await s.post('/api/import/web', { url: `${base}${caminho}` }, tk)
  const corpo = (await r.json()) as { error?: string; text?: string }
  return { status: r.status, corpo, ms: performance.now() - t0 }
}

const TEXTO = '<p>Um texto comum de artigo, com frases e palavras suficientes para o Readability aceitar.</p>'

describe('import web com tetos de DOM (SEC-F2-2)', () => {
  it('artigo comum continua 200', async () => {
    const r = await importar('/comum', `<html><body><article>${TEXTO.repeat(20)}</article></body></html>`)
    expect(r.status).toBe(200)
    expect(r.corpo.text).toContain('texto comum de artigo')
  })

  it('1.500 <div> aninhados (≈7 KB): 400 em menos de 1 s', async () => {
    const r = await importar('/aninhado', `<html><body>${'<div>'.repeat(1_500)}texto texto texto, texto.</body></html>`)
    expect(r.status).toBe(400)
    expect(r.ms).toBeLessThan(1_000) // antes: ~20.000 ms
  }, 60_000)

  it('elemento de topo IRMÃO do <html>: o aninhamento dele também conta (400 em menos de 1 s)', async () => {
    // O linkedom deixa a cadeia de `<div>` depois do `</html>` como irmã do `documentElement`, no topo do documento,
    // e o Readability a lê (antes: ~7 s com 1.500 níveis, fora da conta que só descia do `documentElement`).
    const r = await importar('/irmao-do-html', `<html><body>oi</body></html>${'<div>'.repeat(1_500)}${TEXTO.repeat(5)}`)
    expect(r.status).toBe(400)
    expect(r.ms).toBeLessThan(1_000)
  }, 60_000)

  it('fragmento sem <html> (o `<p>` vira o documentElement): a cadeia ao lado também conta', async () => {
    const r = await importar('/fragmento', `<p>a</p>${'<div>'.repeat(1_500)}${TEXTO.repeat(5)}`)
    expect(r.status).toBe(400)
    expect(r.ms).toBeLessThan(1_000)
  }, 60_000)

  it('o peso soma todos os elementos do topo do documento, não só o <html>', async () => {
    const prof = 100
    const cadeia = `${'<div>'.repeat(prof)}texto texto, texto.${'</div>'.repeat(prof)}`
    const copias = Math.ceil(MAX_PESO_DO_DOM / ((prof * (prof + 1)) / 2)) + 5
    const r = await importar('/fragmento-pesado', `<html><body>oi</body></html>${cadeia.repeat(copias)}${TEXTO}`)
    expect(r.status).toBe(400)
  }, 60_000)

  it(`aninhamento logo acima do teto (${MAX_PROFUNDIDADE_DO_DOM + 5} níveis): 400`, async () => {
    const r = await importar(
      '/no-limite',
      `<html><body>${'<div>'.repeat(MAX_PROFUNDIDADE_DO_DOM + 5)}texto texto texto, texto.</body></html>`,
    )
    expect(r.status).toBe(400)
  })

  it(`mais de ${MAX_ELEMENTOS_DO_DOM} elementos: 400 sem montar o DOM`, async () => {
    const r = await importar(
      '/largo',
      `<html><body>${'<span>a</span>'.repeat(MAX_ELEMENTOS_DO_DOM + 10)}</body></html>`,
    )
    expect(r.status).toBe(400)
    expect(r.ms).toBeLessThan(1_000)
  })

  /** Cadeias de `prof` níveis repetidas: cada uma pesa prof·(prof+1)/2 (soma das profundidades). */
  const cadeias = (prof: number, copias: number, texto = 'texto texto, texto.') =>
    `<html><body>${`${'<div>'.repeat(prof)}${texto}${'</div>'.repeat(prof)}`.repeat(copias)}</body></html>`
  const pesoDaCadeia = (prof: number) => (prof * (prof + 1)) / 2

  it(`peso (soma das profundidades) acima de ${MAX_PESO_DO_DOM}: 400`, async () => {
    const prof = 100
    const r = await importar('/pesado', cadeias(prof, Math.ceil(MAX_PESO_DO_DOM / pesoDaCadeia(prof)) + 5))
    expect(r.status).toBe(400)
    expect(r.ms).toBeLessThan(1_000)
  })

  for (const prof of [8, 32, MAX_PROFUNDIDADE_DO_DOM - 4]) {
    it(`pior caso DENTRO dos tetos (cadeias de ${prof} níveis) responde em menos de 3 s`, async () => {
      const copias = Math.min(
        Math.floor((MAX_PESO_DO_DOM * 0.95) / pesoDaCadeia(prof)),
        Math.floor((MAX_ELEMENTOS_DO_DOM - 10) / prof),
      )
      const r = await importar(`/pior-caso-${prof}`, cadeias(prof, copias))
      expect(r.status).toBeLessThan(500)
      expect(r.ms).toBeLessThan(3_000)
    }, 60_000)
  }
})
