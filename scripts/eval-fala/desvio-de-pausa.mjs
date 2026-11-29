/* global window, document, HTMLMediaElement */
/**
 * DESVIO DE PAUSA do "Frase por frase" em Chromium com áudio fake (openspec `repetir-e-pausar-por-frase` 1.2).
 * Régua em `docs/auditoria/2026-11-29-frase-por-frase-desvio-reguas.md`. Sem custo: tom sintético, sem IA.
 *
 * Uso: PORT=3311 npm run dev:local   (noutro terminal)
 *      BASE_URL=http://localhost:3311 node scripts/eval-fala/desvio-de-pausa.mjs [--rodadas 3]
 */
import { chromium } from '@playwright/test'

const BASE = process.env.BASE_URL || 'http://localhost:3311'
const RODADAS = Number(process.argv[process.argv.indexOf('--rodadas') + 1]) || 3
const FALAS = 10
const PASSO_S = 2

function wavComTom(segundos) {
  const taxa = 8000
  const amostras = Math.floor(taxa * segundos)
  const dados = amostras * 2
  const b = Buffer.alloc(44 + dados)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + dados, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(taxa, 24)
  b.writeUInt32LE(taxa * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(dados, 40)
  for (let i = 0; i < amostras; i++)
    b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / taxa) * 8000), 44 + i * 2)
  return b
}

const pct = (v, p) => {
  const o = [...v].sort((a, b) => a - b)
  return o[Math.min(o.length - 1, Math.ceil((p / 100) * o.length) - 1)]
}

async function criarSessao() {
  const falas = Array.from({ length: FALAS }, (_, idx) => ({
    idx,
    source: 'system',
    sourceLang: 'en',
    sourceText: `Sentence ${idx} about grammar.`,
    targetLang: 'pt-BR',
    translatedText: `Frase ${idx}.`,
    tStartMs: idx * PASSO_S * 1000,
    tEndMs: idx * PASSO_S * 1000 + 1800,
  }))
  const r = await fetch(`${BASE}/api/sessions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      title: 'Desvio de pausa',
      kind: 'live',
      sourceLang: 'en',
      targetLang: 'pt-BR',
      status: 'done',
      durationMs: FALAS * PASSO_S * 1000,
      utterances: falas,
    }),
  })
  const { id } = await r.json()
  const a = await fetch(`${BASE}/api/sessions/${id}/audio`, {
    method: 'POST',
    headers: { 'content-type': 'audio/wav' },
    body: wavComTom(FALAS * PASSO_S),
  })
  if (!a.ok) throw new Error(`áudio: ${a.status}`)
  return id
}

const navegador = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] })
const desvios = []
try {
  for (let rodada = 0; rodada < RODADAS; rodada++) {
    const id = await criarSessao()
    const pagina = await navegador.newPage({ viewport: { width: 1280, height: 800 } })
    await pagina.route('**/api/flags', (r) => r.fulfill({ json: { flags: { frase_por_frase: { ligada: true } } } }))
    await pagina.route(/huggingface\.co|hf\.co|cdn-lfs/, (r) => r.abort())
    await pagina.addInitScript(() => {
      window.__pausas = []
      const original = HTMLMediaElement.prototype.pause
      HTMLMediaElement.prototype.pause = function () {
        if (!this.paused) window.__pausas.push(this.currentTime)
        return original.call(this)
      }
    })
    await pagina.goto(`${BASE}/sessao/${id}`)
    await pagina.locator('.qs-fala').first().waitFor({ timeout: 30000 })
    await pagina.waitForTimeout(1500)
    const resgatar = pagina.getByRole('button', { name: 'Resgatar e continuar' })
    if (await resgatar.isVisible().catch(() => false)) await resgatar.click()
    await pagina.waitForTimeout(600)
    await pagina.waitForFunction(() => (document.querySelector('audio')?.duration ?? 0) > 10)
    await pagina.getByLabel('Frase por frase').check()
    await pagina.locator('.px-frase select').nth(1).selectOption('0.5')
    await pagina.evaluate(() => {
      window.__pausas.length = 0
    })
    await pagina.locator('[data-px="tocar"]').click()
    await pagina.waitForFunction((n) => window.__pausas.length >= n, FALAS - 1, {
      timeout: (FALAS * PASSO_S * 1.6 + 10) * 1000,
    })
    const pausas = await pagina.evaluate(() => window.__pausas)
    pausas.slice(0, FALAS - 1).forEach((t, i) => desvios.push(Math.round((t - (i + 1) * PASSO_S) * 1000)))
    await pagina.close()
  }
} finally {
  await navegador.close()
}
const resultado = {
  amostras: desvios.length,
  p50_ms: pct(desvios, 50),
  p95_ms: pct(desvios, 95),
  max_ms: Math.max(...desvios),
  min_ms: Math.min(...desvios),
  antesDoFim: desvios.filter((d) => d < -150).length,
  desvios,
}
console.log(JSON.stringify(resultado, null, 2))
