/**
 * ASSAR AS BOLINHAS: pega os pontos espalhados por `pontilha.c` e escreve o arquivo que o app lê
 * (`public/historias/<pacote>/pontos/<cena>-<fina|grande>.pts`), já com as peças do corpo de cada bolinha.
 *
 *   node scripts/historia/assar.mjs <pasta dos .bin> <pacote>
 *
 * O formato está em `src/lib/historia/bolinhas/pontos.ts`. Precisa do Chromium do Playwright (a conta das peças usa canvas).
 */
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import zlib from 'node:zlib'
import { chromium } from 'playwright'

const RAIZ = path.resolve(import.meta.dirname, '../..')
const [pasta, pacote, so] = process.argv.slice(2)
if (!pasta || !pacote) throw new Error('uso: node scripts/historia/assar.mjs <pasta dos .bin> <pacote>')
const FICHA = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, `${pacote}.json`), 'utf8'))
const DESTINO = path.join(RAIZ, 'public/historias', pacote, 'pontos')
fs.mkdirSync(DESTINO, { recursive: true })

const servidor = http
  .createServer((q, r) => {
    const u = q.url.split('?')[0]
    const f = u.startsWith('/motor/')
      ? path.join(RAIZ, 'src/lib/historia/motor', path.basename(u))
      : path.join(import.meta.dirname, 'vestir.js')
    if (u === '/') {
      r.setHeader('content-type', 'text/html')
      r.end('<script type="module" src="/vestir.js"></script>')
      return
    }
    const arquivo = fs.existsSync(f) ? f : `${f}.js`
    r.setHeader('content-type', 'text/javascript')
    r.end(fs.readFileSync(arquivo))
  })
  .listen(0)
const navegador = await chromium.launch()
const pagina = await navegador.newPage()
pagina.on('pageerror', (e) => console.error('erro na página:', e.message))
await pagina.goto(`http://localhost:${servidor.address().port}/`)
await pagina.waitForFunction(() => globalThis.pronto)

const manifesto = {}
for (const [nome, ficha] of Object.entries(FICHA.cenas))
  for (const bola of ['fina', 'grande']) {
    const origem = path.join(pasta, `${nome}-${bola}.bin`)
    if (!fs.existsSync(origem) || (so && so !== nome)) continue
    const b = fs.readFileSync(origem)
    const n = b.readUInt32LE(0)
    const P = Array.from({ length: n }, (_, i) => {
      const o = 4 + i * 12
      return { x: b.readInt16LE(o), y: b.readInt16LE(o + 2), o: o + 4, k: b[o + 9] }
    })
    /* Vizinhas ficam vizinhas no arquivo: a diferença de uma para a outra é pequena e comprime bem. */
    const faixa = (p) => Math.floor(p.y / 96)
    P.sort((p, q) => p.k - q.k || faixa(p) - faixa(q) || (faixa(p) % 2 ? q.x - p.x : p.x - q.x))
    const quantas = []
    for (const p of P) quantas[p.k] = (quantas[p.k] ?? 0) + 1
    const camadas = Array.from({ length: quantas.length }, (_, i) => quantas[i] ?? 0)

    let pesos = null
    if (ficha.ossos) {
      const v = await pagina.evaluate(
        ([nm, medida, pts, ks, ossos]) => {
          const r = globalThis.vestir(nm, medida, pts, ks, ossos)
          return { pesos: [...r.pesos], fundo: [...r.fundo], pecas: r.pecas }
        },
        [nome, ficha.medida ?? [800, 538], P.flatMap((p) => [p.x / 16, p.y / 16]), P.map((p) => p.k), ficha.ossos],
      )
      pesos = v
      ;(manifesto[nome] ??= {}).pecas = v.pecas
    }
    const cab = Buffer.alloc(16 + camadas.length * 4)
    cab.write('FRB1', 0, 'latin1')
    cab.writeUInt32LE(n, 4)
    cab.writeUInt32LE(pesos ? 1 : 0, 8)
    cab.writeUInt32LE(camadas.length, 12)
    camadas.forEach((q, i) => cab.writeUInt32LE(q, 16 + i * 4))
    const planos = []
    const plano16 = (f) => {
      const baixo = Buffer.alloc(n)
      const alto = Buffer.alloc(n)
      for (let i = 0; i < n; i++) {
        const v = f(i) & 0xffff
        baixo[i] = v & 255
        alto[i] = v >> 8
      }
      planos.push(baixo, alto)
    }
    plano16((i) => P[i].x - (i ? P[i - 1].x : 0))
    plano16((i) => P[i].y - (i ? P[i - 1].y : 0))
    /* vermelho, verde, azul, raio, tipo, lado x e lado y (o byte 5 é a camada, que já está no cabeçalho) */
    for (const c of [0, 1, 2, 3, 4, 6, 7]) planos.push(Buffer.from(P.map((p) => b[p.o + c])))
    if (pesos) {
      for (let c = 0; c < 4; c++) {
        const peca = Buffer.alloc(n)
        const quanto = Buffer.alloc(n)
        for (let i = 0; i < n; i++) {
          const v = pesos.pesos[i * 4 + c]
          peca[i] = Math.floor(v)
          quanto[i] = v >= 1 ? Math.max(1, Math.round((v % 1) * 255)) : 0
        }
        planos.push(peca, quanto)
      }
      planos.push(Buffer.from(pesos.fundo.map((v) => Math.max(-127, Math.min(127, Math.round(v * 20))) & 255)))
    }
    const pronto = zlib.gzipSync(Buffer.concat([cab, ...planos]), { level: 9 })
    fs.writeFileSync(path.join(DESTINO, `${nome}-${bola}.pts`), pronto)
    console.log(`${nome}-${bola}: ${n} bolinhas, ${(pronto.length / 1024).toFixed(0)} kB`)
  }
await navegador.close()
servidor.close()
const ondeManifesto = path.join(import.meta.dirname, `${pacote}.pecas.json`)
const antes = fs.existsSync(ondeManifesto) ? JSON.parse(fs.readFileSync(ondeManifesto, 'utf8')) : {}
fs.writeFileSync(ondeManifesto, `${JSON.stringify({ ...antes, ...manifesto }, null, 2)}\n`)
