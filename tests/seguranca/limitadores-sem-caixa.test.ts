/**
 * SEC-F4-1 (P2) e SEC-F4-3 (P3) — change `limitadores-sem-caixa`.
 *
 * SEC-F4-1. O app Express é case-sensitive, mas os routers filhos casavam SEM caixa, e os limitadores
 * moram em sub-prefixos (`/api/me/exportar`, `/api/images/search`, `/api/anki/imports`...). Escrever
 * `/api/me/EXPORTAR` pulava o limitador (o app não casava) e ainda chegava à rota (o router casava).
 * A correção de raiz: todo router é `Router({ caseSensitive: true })`, e a variante vira 404.
 *
 * Os casos nascem da MATRIZ (`_matriz.ts`), então uma rota ou limitador futuro entra sozinho.
 *
 * SEC-F4-3. Todo 429 do app leva `Retry-After`.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import express from 'express'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { garantirRetryAfterNo429 } from '../../server/lib/retryAfter'
import { type AppDeTeste, subirApp } from '../caracterizacao/_app'
import { lerMatriz, type Matriz } from './_matriz'

const RAIZ = path.resolve(import.meta.dirname, '..', '..', 'server')

function arquivosTs(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? arquivosTs(path.join(dir, e.name)) : e.name.endsWith('.ts') ? [path.join(dir, e.name)] : [],
  )
}

describe('nenhum router casa sem caixa (fonte)', () => {
  it('todo `Router(` do servidor passa caseSensitive: true', () => {
    const ruins: string[] = []
    for (const f of arquivosTs(RAIZ)) {
      const src = readFileSync(f, 'utf8')
      for (const m of src.matchAll(/(?<![A-Za-z.])(?:express\.)?Router\(([^)]*)\)/g)) {
        if (!/caseSensitive:\s*true/.test(m[1])) ruins.push(`${path.relative(RAIZ, f)}: ${m[0]}`)
      }
    }
    expect(ruins, 'router sem `caseSensitive: true` volta a abrir a variante em maiúsculas (SEC-F4-1)').toEqual([])
  })
})

describe('variantes de caixa e de barra não escapam dos limitadores (gerado da matriz)', () => {
  let s: AppDeTeste
  let m: Matriz
  let token: string

  beforeAll(async () => {
    s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
    const { criarApp } = await s.load('../../server/http/app')
    m = lerMatriz(criarApp({}))
    token = await s.token('quem-varia-a-caixa')
  }, 60_000)
  afterAll(async () => {
    await s.encerrar()
  })

  /** O caminho com os parâmetros trocados por um valor, e UM segmento estático alterado por `variar`. */
  function variantes(caminho: string, variar: (seg: string) => string): string[] {
    const partes = caminho.split('/')
    const saida: string[] = []
    partes.forEach((seg, i) => {
      if (i < 3 || seg === '' || seg.startsWith(':')) return // `/api/<mount>` : o mount também varia abaixo
      const novo = variar(seg)
      if (novo === seg) return
      saida.push(partes.map((p, j) => (j === i ? novo : p.startsWith(':') ? 'x' : p)).join('/'))
    })
    return saida
  }

  /** A variante cai legitimamente em OUTRA rota com parâmetro (`DELETE /api/vocab/AUDIO` é `DELETE /api/vocab/:id`)? */
  function casaOutraRota(metodo: string, caminho: string): boolean {
    return m.rotas.some(
      (o) =>
        o.metodo === metodo &&
        o.caminho.includes(':') &&
        new RegExp(`^${o.caminho.replace(/:[A-Za-z]+/g, '[^/]+')}/?$`).test(caminho),
    )
  }

  it('a matriz não está vazia (sem isto o teste passaria por vacuidade)', () => {
    expect(m.rotas.filter((r) => r.caminho.startsWith('/api/')).length).toBeGreaterThan(50)
    expect(m.limitadores.length).toBeGreaterThan(3)
  })

  it('toda rota com um segmento em MAIÚSCULAS (inclusive o do mount) é 404 — nunca 2xx, 429 ou execução', async () => {
    const vistos = new Set<string>()
    const falhas: string[] = []
    for (const r of m.rotas) {
      if (!r.caminho.startsWith('/api/') || r.caminho.includes('*')) continue
      const partes = r.caminho.split('/')
      const todos = [
        ...variantes(r.caminho, (seg) => seg.toUpperCase()),
        // o mount (`/api/ME/...`) é o segmento de índice 2
        ...(partes[2] && partes[2] !== partes[2].toUpperCase()
          ? [partes.map((p, j) => (j === 2 ? p.toUpperCase() : p.startsWith(':') ? 'x' : p)).join('/')]
          : []),
      ]
      for (const caminho of todos) {
        const chave = `${r.metodo} ${caminho}`
        if (vistos.has(chave)) continue
        vistos.add(chave)
        if (casaOutraRota(r.metodo, caminho)) continue
        const res = await s.chamar(r.metodo, caminho, { token, body: r.metodo === 'GET' ? undefined : {} })
        await res.arrayBuffer()
        /* `/api/admin/**` passa antes pelo portão de segundo fator, que decide pela caixa BAIXA do caminho de
           propósito (mais restritivo): recusa (503/401/403) sem executar nada. Qualquer outra rota: 404. */
        const recusadaPeloPortaoDoAdmin = /^\/api\/admin/i.test(caminho) && [401, 403, 503].includes(res.status)
        if (res.status !== 404 && !recusadaPeloPortaoDoAdmin) falhas.push(`${chave} -> ${res.status}`)
      }
    }
    expect(vistos.size).toBeGreaterThan(100)
    expect(falhas).toEqual([])
  }, 120_000)

  it('barra dupla é colapsada (mesma resposta da canônica) e percent-encoding no segmento não casa (404)', async () => {
    const falhas: string[] = []
    let n = 0
    for (const r of m.rotas) {
      if (!r.caminho.startsWith('/api/') || r.caminho.includes('*') || r.metodo !== 'GET') continue
      const partes = r.caminho.split('/').map((p) => (p.startsWith(':') ? 'x' : p))
      /* Uma conta por rota: o teto de leitura é por usuário, e este laço faz centenas de GETs. */
      const token = await s.token(`quem-colapsa-${n++}`)
      const base = partes.join('/')
      const ultimo = partes.length - 1
      const dupla = [...partes.slice(0, ultimo), '', partes[ultimo]].join('/') // `/api/me//exportar`
      const codificado = partes
        .map((p, j) => (j === ultimo && /^[a-z]/.test(p) ? `%${p.charCodeAt(0).toString(16)}${p.slice(1)}` : p))
        .join('/')
      const canonica = await s.chamar('GET', base, { token })
      await canonica.arrayBuffer()
      const d = await s.chamar('GET', dupla, { token })
      await d.arrayBuffer()
      if (d.status !== canonica.status) falhas.push(`GET ${dupla} -> ${d.status} (canônica ${canonica.status})`)
      if (codificado !== base) {
        const c = await s.chamar('GET', codificado, { token })
        await c.arrayBuffer()
        if (c.status !== 404 && !(/^\/api\/admin/.test(base) && [401, 403, 503].includes(c.status)))
          falhas.push(`GET ${codificado} -> ${c.status}`)
      }
    }
    expect(falhas).toEqual([])
  }, 120_000)

  it('`/api/me//exportar` conta no balde da exportação (5/h), como `/api/me/exportar`', async () => {
    const t = await s.token('exporta-com-barra-dupla')
    const headers = { authorization: `Bearer ${t}` }
    const status: number[] = []
    for (let i = 0; i < 8; i++) {
      const r = await s.chamar('GET', i % 2 ? '/api/me//exportar' : '/api/me/exportar', { headers })
      await r.arrayBuffer()
      status.push(r.status)
    }
    expect(status.indexOf(429), `status: ${status.join(',')}`).toBeGreaterThan(0)
    expect(status.indexOf(429)).toBeLessThanOrEqual(5)
  }, 60_000)

  it('barra final continua no MESMO balde: `/api/me/exportar/` conta junto com `/api/me/exportar`', async () => {
    const t = await s.token('exporta-com-e-sem-barra')
    const headers = { authorization: `Bearer ${t}` }
    let em = 0
    for (let i = 0; i < 12 && !em; i++) {
      const r = await s.chamar('GET', i % 2 ? '/api/me/exportar/' : '/api/me/exportar', { headers })
      await r.arrayBuffer()
      if (r.status === 429) {
        em = i + 1
        expect(r.headers.get('retry-after'), '429 do limitador sem Retry-After').toMatch(/^\d+$/)
      }
    }
    expect(em, 'a variante com barra final escapou do teto').toBeGreaterThan(0)
    expect(em).toBeLessThanOrEqual(7) // teto de 5/h: o 6º já é 429
  }, 60_000)

  it('o 429 do feedback de IA (standardHeaders desligado) e o dos limitadores reais saem com Retry-After', async () => {
    {
      const t = await s.token('quem-avalia-demais')
      let r429: Response | undefined
      for (let i = 0; i < 40 && !r429; i++) {
        const r = await s.chamar('POST', '/api/ai/feedback', { token: t, body: {} })
        await r.arrayBuffer()
        if (r.status === 429) r429 = r
      }
      expect(r429, 'o teto do feedback nunca disparou').toBeDefined()
      expect(r429!.headers.get('retry-after')).toMatch(/^\d+$/)
    }
  }, 60_000)
})

describe('todo 429 leva Retry-After (SEC-F4-3)', () => {
  function appCom(rotas: (a: express.Express) => void) {
    const a = express()
    a.use(garantirRetryAfterNo429())
    rotas(a)
    return a
  }
  async function pedir(a: express.Express, caminho: string) {
    const srv = a.listen(0)
    try {
      const { port } = srv.address() as { port: number }
      return await fetch(`http://127.0.0.1:${port}${caminho}`)
    } finally {
      srv.close()
    }
  }

  it('um 429 escrito à mão, sem cabeçalho, ganha o padrão de 60 s', async () => {
    const r = await pedir(
      appCom((a) => a.get('/x', (_q, res) => void res.status(429).json({ error: 'x' }))),
      '/x',
    )
    expect(r.status).toBe(429)
    expect(r.headers.get('retry-after')).toBe('60')
  })

  it('o cabeçalho que a rota já escreveu prevalece, e outros status não ganham nada', async () => {
    const a = appCom((app) => {
      app.get('/p', (_q, res) => {
        res.setHeader('Retry-After', '3600')
        res.status(429).end()
      })
      app.get('/w', (_q, res) => {
        res.writeHead(429, { 'retry-after': '7' })
        res.end()
      })
      app.get('/ok', (_q, res) => void res.json({}))
    })
    expect((await pedir(a, '/p')).headers.get('retry-after')).toBe('3600')
    expect((await pedir(a, '/w')).headers.get('retry-after')).toBe('7')
    expect((await pedir(a, '/ok')).headers.get('retry-after')).toBeNull()
  })
})
