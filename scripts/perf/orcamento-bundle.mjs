#!/usr/bin/env node
/**
 * ORÇAMENTO DO BUNDLE — o JS que o navegador baixa ANTES de pintar qualquer tela (Fase 4).
 *
 *   npx vite build && node scripts/perf/orcamento-bundle.mjs [--dist=dist] [--json]
 *
 * O JS INICIAL é o que o `dist/index.html` manda baixar sem condição: o `<script type="module">`
 * de entrada e cada `<link rel="modulepreload">` (o Vite põe ali toda dependência ESTÁTICA da
 * entrada). O CSS inicial são os `<link rel="stylesheet">`. Tudo o que vem por `import()` (as telas
 * via `lazyComRecarga`, os workers, o wasm) fica fora — entra quando a tela abre.
 *
 * Mede cada arquivo em gzip nível 6 (o padrão do `compression` do servidor) e em brotli q11 (o
 * pré-comprimido do build, `scripts/vite/precomprimir.ts`), e COBRA os tetos de
 * `scripts/perf/suite/slo.json` → `frontend`:
 *   - JS inicial gzip ≤ `jsInicialGzipMaxKB` (o medido + 10%, ver docs/slo.md);
 *   - CSS inicial gzip ≤ `cssInicialGzipMaxKB`;
 *   - nenhum arquivo de `proibidosNoDist` no `dist` (protótipos e scripts de bancada que moram em
 *     `public/` para desenvolvimento e não podem ir para produção).
 *   - cada tela de `frontend.telas`: o JS que ela precisa para abrir (a entrada, a tela e tudo o que elas importam),
 *     em KB gzip e em NÚMERO DE ARQUIVOS, não passa do anotado + 20 %. É o alarme de "uma mudança deixou o Jogar pesado".
 * Sai 0 dentro do orçamento, 1 fora (dizendo o quê), 2 sem `dist`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'

import { carregarSlo } from './suite/slo.mjs'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const arg = (n, d) => process.argv.find((x) => x.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d

/** Os arquivos iniciais citados no `index.html`. Pura, para o teste. */
export function arquivosIniciais(html) {
  const js = new Set()
  const css = new Set()
  for (const m of html.matchAll(/<script[^>]*type="module"[^>]*src="([^"]+)"/g)) js.add(m[1])
  for (const m of html.matchAll(/<link[^>]*rel="modulepreload"[^>]*href="([^"]+)"/g)) js.add(m[1])
  for (const m of html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)) css.add(m[1])
  // Só o que o build gera: folha de outra origem (as fontes do Google, pedidas no index.html desde
  // 26/09/2026) não é bundle nem existe no `dist`.
  const doBuild = (u) => !/^(?:[a-z]+:)?\/\//i.test(u)
  return { js: [...js].filter(doBuild), css: [...css].filter(doBuild) }
}

/** `*` como curinga, casando o NOME do arquivo. Pura, para o teste. */
export function casaCuringa(padrao, nome) {
  const re = new RegExp(`^${padrao.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`)
  return re.test(nome)
}

/** Folga de cada tela sobre o anotado em `slo.json` → `frontend.telas`. */
export const FOLGA_DA_TELA = 1.2

/** Os chunks que `nome` importa sem condição, ele incluído. `lerChunk(nome)` devolve o texto do arquivo. Pura, para o teste. */
export function fechoEstatico(nome, lerChunk) {
  const vistos = new Set()
  const fila = [nome]
  while (fila.length) {
    const f = fila.pop()
    if (vistos.has(f)) continue
    vistos.add(f)
    for (const m of lerChunk(f).matchAll(/(?:from|import)\s*"\.\/([\w.-]+\.js)"/g)) fila.push(m[1])
  }
  return vistos
}

/** O veredito. Pura, para o teste. */
export function avaliarOrcamento({ jsGzipKB, cssGzipKB, proibidosEncontrados, telas = {} }, frontend) {
  const falhas = []
  for (const [tela, anotado] of Object.entries(frontend.telas ?? {})) {
    const m = telas[tela]
    if (!m) {
      falhas.push(`a tela ${tela} (frontend.telas) não tem chunk no dist: renomeou? atualize o slo.json`)
      continue
    }
    if (m.gzipKB > anotado.gzipKB * FOLGA_DA_TELA)
      falhas.push(`a tela ${tela} precisa de ${m.gzipKB} KB gzip para abrir; o anotado é ${anotado.gzipKB} KB (+20 %)`)
    if (m.arquivos > anotado.arquivos * FOLGA_DA_TELA)
      falhas.push(`a tela ${tela} abre com ${m.arquivos} arquivos de JS; o anotado é ${anotado.arquivos} (+20 %)`)
  }
  if (jsGzipKB > frontend.jsInicialGzipMaxKB)
    falhas.push(`JS inicial ${jsGzipKB} KB gzip > teto de ${frontend.jsInicialGzipMaxKB} KB`)
  if (cssGzipKB > frontend.cssInicialGzipMaxKB)
    falhas.push(`CSS inicial ${cssGzipKB} KB gzip > teto de ${frontend.cssInicialGzipMaxKB} KB`)
  if (proibidosEncontrados.length) falhas.push(`arquivos proibidos no dist: ${proibidosEncontrados.join(', ')}`)
  return falhas
}

const kb = (n) => Math.round((n / 1024) * 10) / 10
function medir(arquivo) {
  const b = readFileSync(arquivo)
  return {
    bruto: b.length,
    gzip: gzipSync(b, { level: 6 }).length,
    br: brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length,
  }
}
function listar(dir, base = dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n)
    return statSync(p).isDirectory() ? listar(p, base) : [path.relative(base, p).replace(/\\/g, '/')]
  })
}

function principal() {
  const dist = path.resolve(RAIZ, arg('dist', 'dist'))
  const indice = path.join(dist, 'index.html')
  if (!existsSync(indice)) {
    console.error(`sem ${indice}: rode npx vite build antes`)
    return 2
  }
  const { frontend } = carregarSlo()
  const { js, css } = arquivosIniciais(readFileSync(indice, 'utf8'))
  const soma = (lista) =>
    lista
      .map((u) => ({ u, ...medir(path.join(dist, u.replace(/^\//, ''))) }))
      .reduce(
        (a, x) => ({ bruto: a.bruto + x.bruto, gzip: a.gzip + x.gzip, br: a.br + x.br, itens: [...a.itens, x] }),
        {
          bruto: 0,
          gzip: 0,
          br: 0,
          itens: [],
        },
      )
  const j = soma(js)
  const c = soma(css)
  const todos = listar(dist)
  const proibidosEncontrados = todos.filter((f) =>
    frontend.proibidosNoDist.some((p) => casaCuringa(p, path.basename(f))),
  )
  const maiores = todos
    .filter((f) => /^assets\/.+\.(js|mjs)$/.test(f))
    .map((f) => ({ f, ...medir(path.join(dist, f)) }))
    .sort((a, b) => b.gzip - a.gzip)
    .slice(0, 12)
  const ativos = path.join(dist, 'assets')
  const nomes = todos.filter((f) => /^assets\/[^/]+\.js$/.test(f)).map((f) => f.slice('assets/'.length))
  const memoria = new Map()
  const texto = (n) => memoria.get(n) ?? memoria.set(n, readFileSync(path.join(ativos, n), 'utf8')).get(n)
  const daEntrada = js.map((u) => u.slice(u.lastIndexOf('/') + 1))
  const telas = {}
  for (const tela of Object.keys(frontend.telas ?? {})) {
    /* O hash do Rollup tem 8 caracteres e pode ter `-`: sem o tamanho, `Play` casaria com `Play-em-x-HASH`. */
    const chunk = nomes.find((n) => new RegExp(`^${tela}-[\\w-]{8}\\.js$`).test(n))
    if (!chunk) continue
    const lista = new Set([...daEntrada, ...fechoEstatico(chunk, texto)])
    const gz = [...lista].reduce((a, n) => a + gzipSync(texto(n), { level: 6 }).length, 0)
    telas[tela] = { gzipKB: kb(gz), arquivos: lista.size }
  }
  const resultado = {
    telas,
    jsInicial: {
      arquivos: j.itens.map((x) => ({ arquivo: x.u, brutoKB: kb(x.bruto), gzipKB: kb(x.gzip), brKB: kb(x.br) })),
      brutoKB: kb(j.bruto),
      gzipKB: kb(j.gzip),
      brKB: kb(j.br),
    },
    cssInicial: { brutoKB: kb(c.bruto), gzipKB: kb(c.gzip), brKB: kb(c.br) },
    maioresChunksSobDemanda: maiores.map((x) => ({ arquivo: x.f, brutoKB: kb(x.bruto), gzipKB: kb(x.gzip) })),
    proibidosEncontrados,
    tetos: { jsInicialGzipMaxKB: frontend.jsInicialGzipMaxKB, cssInicialGzipMaxKB: frontend.cssInicialGzipMaxKB },
  }
  const falhas = avaliarOrcamento(
    { jsGzipKB: kb(j.gzip), cssGzipKB: kb(c.gzip), proibidosEncontrados, telas },
    frontend,
  )
  if (process.argv.includes('--json')) console.log(JSON.stringify({ ...resultado, falhas }, null, 2))
  else {
    console.log(
      `JS inicial: ${kb(j.bruto)} KB bruto · ${kb(j.gzip)} KB gzip · ${kb(j.br)} KB brotli (teto ${frontend.jsInicialGzipMaxKB} KB gzip)`,
    )
    for (const x of j.itens) console.log(`  ${x.u}  ${kb(x.bruto)} KB · ${kb(x.gzip)} KB gzip · ${kb(x.br)} KB br`)
    console.log(
      `CSS inicial: ${kb(c.bruto)} KB bruto · ${kb(c.gzip)} KB gzip · ${kb(c.br)} KB brotli (teto ${frontend.cssInicialGzipMaxKB} KB gzip)`,
    )
    console.log('Para abrir cada tela (JS da entrada + o dela):')
    for (const [t, x] of Object.entries(telas)) console.log(`  ${t}  ${x.gzipKB} KB gzip · ${x.arquivos} arquivos`)
    console.log('Maiores chunks sob demanda (gzip):')
    for (const x of maiores) console.log(`  ${x.f}  ${kb(x.bruto)} KB · ${kb(x.gzip)} KB gzip`)
  }
  if (falhas.length) {
    console.error(`\nORÇAMENTO DO BUNDLE ESTOURADO:\n  ${falhas.join('\n  ')}`)
    console.error(
      'Se o aumento é de propósito, suba o teto em scripts/perf/suite/slo.json (frontend) e em docs/slo.md, com a justificativa.',
    )
    return 1
  }
  console.log('\norçamento do bundle ok')
  return 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(principal())
