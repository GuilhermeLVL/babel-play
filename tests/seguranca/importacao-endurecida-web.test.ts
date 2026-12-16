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

import {
  MAX_ELEMENTOS_DO_DOM,
  MAX_PESO_DO_DOM,
  MAX_PROFUNDIDADE_DO_DOM,
  MAX_PROFUNDIDADE_ESTIMADA_NO_HTML,
  MAX_TAGS_NO_HTML,
} from '../../server/import/web'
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
    const prof = 40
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

  it(`mais de ${MAX_TAGS_NO_HTML} tags no HTML cru: 400 sem montar o DOM`, async () => {
    const r = await importar('/largo', `<html><body>${'<span>a</span>'.repeat(MAX_TAGS_NO_HTML + 10)}</body></html>`)
    expect(r.status).toBe(400)
    expect(r.ms).toBeLessThan(1_000)
  })

  it(`mais de ${MAX_ELEMENTOS_DO_DOM} elementos no DOM (rasos, dentro do teto de tags): 400`, async () => {
    const r = await importar(
      '/largo-dom',
      `<html><body>${'<span>a</span>'.repeat(MAX_ELEMENTOS_DO_DOM + 10)}</body></html>`,
    )
    expect(r.status).toBe(400)
  })

  /**
   * Cadeias de `prof` níveis repetidas dentro de `<html><body>`: os `<div>` ficam nos níveis 3 a prof+2, então cada
   * cadeia pesa prof·(prof+5)/2 (soma das profundidades).
   */
  const cadeias = (prof: number, copias: number, texto = 'texto texto, texto.') =>
    `<html><body>${`${'<div>'.repeat(prof)}${texto}${'</div>'.repeat(prof)}`.repeat(copias)}</body></html>`
  const pesoDaCadeia = (prof: number) => (prof * (prof + 5)) / 2

  it(`peso (soma das profundidades) acima de ${MAX_PESO_DO_DOM}: 400`, async () => {
    const prof = 40
    const r = await importar('/pesado', cadeias(prof, Math.ceil(MAX_PESO_DO_DOM / pesoDaCadeia(prof)) + 5))
    expect(r.status).toBe(400)
    expect(r.ms).toBeLessThan(1_000)
  })

  /**
   * LINHA DE BASE no mesmo processo: um artigo de enciclopédia longo (seções com parágrafos cheios de links e notas,
   * listas, tabelas, referências, menus), ~11 mil elementos e 14 níveis. Ele PRECISA passar (os tetos não podem
   * recusar artigo real longo), e o tempo dele é a régua do pior caso hostil: comparar com ele, e não com um valor
   * absoluto, deixa o teste valer em máquina lenta e com cobertura (na CI tudo fica 3–10× mais lento por igual).
   */
  const frase = 'O exército avançou pela planície enquanto a população civil buscava abrigo nas cidades próximas. '
  const paragrafo = (i: number) =>
    `<p>${frase}<a href="/w/${i}">ligação ${i}</a> ${frase}<b>termo</b> <a href="/w/x">outra</a> ${frase}` +
    `<i>itálico</i> <a href="/w/y">mais</a>${frase}<sup class="ref"><a href="#c${i}">[${i}]</a></sup> <a href="/w/z">fim</a>.</p>`
  function artigoLongo(secoes: number, porSecao: number): string {
    let corpo = ''
    for (let s = 0; s < secoes; s++) {
      corpo += `<section><h2><span>Seção ${s}</span><span class="edit"><a href="#">editar</a></span></h2>`
      for (let p = 0; p < porSecao; p++) corpo += paragrafo(s * 100 + p)
      corpo += `<ul>${'<li><a href="/w/a">item</a> com texto explicativo da lista</li>'.repeat(6)}</ul>`
      corpo += `<table><tbody>${'<tr><td><a href="#">a</a></td><td>b</td><td>c</td></tr>'.repeat(5)}</tbody></table></section>`
    }
    const refs = `<ol>${'<li><span><a href="#">^</a></span> <cite>Autor, Livro, <a href="#">p. 1</a></cite></li>'.repeat(secoes * porSecao)}</ol>`
    const nav = `<nav><div><ul>${'<li><a href="#">menu</a></li>'.repeat(30)}</ul></div></nav>`.repeat(4)
    return (
      `<html><head><title>Artigo</title></head><body><div id="page"><header><div><a href="/">logo</a></div></header>` +
      `${nav}<div id="content"><main><div><div><article>${corpo}${refs}</article></div></div></main></div>` +
      `<footer>${nav}</footer></div></body></html>`
    )
  }

  let linhaDeBase = 0
  /** Mede o artigo longo uma vez (aquecido) e guarda o tempo; os testes abaixo não dependem da ordem de execução. */
  async function medirLinhaDeBase() {
    if (linhaDeBase) return linhaDeBase
    await importar('/aquecimento', artigoLongo(5, 5))
    const r = await importar('/artigo-longo', artigoLongo(60, 10))
    expect(r.status).toBe(200)
    expect(r.corpo.text).toContain('O exército avançou')
    linhaDeBase = r.ms
    return linhaDeBase
  }

  it('artigo de enciclopédia longo (~11 mil elementos, ~450 KB) passa: 200', async () => {
    expect(await medirLinhaDeBase()).toBeGreaterThan(0)
  }, 60_000)

  /* O pior caso hostil dentro dos tetos custa ~1,1–1,6× o artigo longo (medido: 260–330 ms contra ~240 ms pela rota
     no Mac de dev, e 530–660 ms contra ~410 ms com cobertura; antes do aperto dos tetos, ~1 s local e 9 s na CI). A
     folga de 4× (ou 1,5 s, o que for maior) é para o ruído. */
  const tetoRelativo = async () => Math.max(4 * (await medirLinhaDeBase()), 1_500)

  for (const prof of [4, 8, 16, 32, MAX_PROFUNDIDADE_DO_DOM - 2]) {
    it(`pior caso DENTRO dos tetos (cadeias de ${prof} níveis) fica perto do artigo longo`, async () => {
      const teto = await tetoRelativo()
      const copias = Math.min(
        Math.floor((MAX_PESO_DO_DOM - 10) / pesoDaCadeia(prof)),
        Math.floor((MAX_ELEMENTOS_DO_DOM - 10) / prof),
      )
      const r = await importar(`/pior-caso-${prof}`, cadeias(prof, copias))
      // 200: passou pelos tetos e o Readability rodou inteiro (é esse o custo que se mede aqui).
      expect(r.status).toBe(200)
      expect(r.ms).toBeLessThan(teto)
    }, 60_000)
  }

  it(`cadeia de ${MAX_TAGS_NO_HTML - 10} níveis (no teto de tags; o parse é o caro): 400 perto do artigo longo`, async () => {
    const teto = await tetoRelativo()
    const r = await importar('/parse-caro', `<html><body>${'<div>'.repeat(MAX_TAGS_NO_HTML - 10)}texto</body></html>`)
    expect(r.status).toBe(400)
    expect(r.ms).toBeLessThan(teto)
  }, 60_000)

  it(`cadeia de ${MAX_TAGS_NO_HTML - 10} níveis é recusada pela estimativa de profundidade, antes do parse: 400 rápido`, async () => {
    expect(MAX_TAGS_NO_HTML - 10).toBeGreaterThan(MAX_PROFUNDIDADE_ESTIMADA_NO_HTML)
    const r = await importar(
      '/cadeia-antes-do-parse',
      `<html><body>${'<div>'.repeat(MAX_TAGS_NO_HTML - 10)}texto</body></html>`,
    )
    expect(r.status).toBe(400)
    expect(r.ms).toBeLessThan(200)
  }, 60_000)
})
