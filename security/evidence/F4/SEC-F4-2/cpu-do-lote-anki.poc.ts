/**
 * SEC-F4-2 — CPU por requisição no lote do Anki: regex polinomial em `limparCampo` (`src/core/anki/campo.ts`).
 *
 * `/<[^>]+>/g`, `/<img[^>]*>/gi` e o da furigana `/([Han…])\[[^\]]*\]/gu` voltam a varrer o resto da string a
 * cada `<` (ou `漢[`) sem fechamento: custo O(n²) por campo. O servidor roda isso em frente (2.000), verso (4.000)
 * e exemplo (4.000) de até 500 notas por lote, ANTES de reservar o teto do import — e um lote cuja última nota
 * fica vazia depois da limpeza é recusado inteiro (400 `nota_invalida`) sem gastar teto nenhum, então o mesmo
 * import aceita o lote caro de novo, para sempre.
 *
 * O PoC mede SÓ: (1) o tempo do lote patológico × o de um lote normal com o mesmo número de notas; (2) que o
 * mesmo import aceita o lote caro de novo (o teto não é gasto). NÃO PROVA bloqueio de outras requisições: um
 * GET /api/health disparado durante o lote respondeu em poucos ms nesta medição (registrado, sem assert).
 *
 * Rodar: npx vitest run --config security/evidence/F4/vitest.f4.config.ts security/evidence/F4/SEC-F4-2
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, registrar, subirApp } from '../_comum'

let s: AppDeTeste
let token: string

beforeAll(async () => {
  s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
  token = await s.token('f4-cpu-anki')
}, 60_000)

afterAll(async () => {
  await s.encerrar()
})

async function abrirImport(): Promise<string> {
  const r = await s.chamar('POST', '/api/anki/imports', {
    token,
    body: {
      arquivo: 'f4.apkg',
      bytes: 1,
      formato: 'apkg',
      campos: ['Frente', 'Verso'],
      totalNoArquivo: 500,
      truncado: false,
      idiomaOrigem: 'en',
      idiomaAlvo: 'pt',
      amostra: [{ frente: 'house', verso: 'casa' }],
    },
  })
  expect(r.status).toBe(200)
  return ((await r.json()) as { importId: string }).importId
}

const nota = (frente: string, verso: string, exemplo?: string) => ({
  frente,
  verso,
  ...(exemplo ? { exemplo } : {}),
  campos: [],
  camposBrutos: {},
  tags: [],
})

/** `n` notas; a ÚLTIMA vira vazia depois da limpeza, para o lote ser recusado e nada ser gravado. */
function lote(n: number, f: () => ReturnType<typeof nota>) {
  const notas = Array.from({ length: n - 1 }, f)
  notas.push(nota('<b></b>', '<i></i>'))
  return { notas }
}

async function medir(importId: string, corpo: unknown): Promise<{ status: number; ms: number; bytes: number }> {
  const bruto = JSON.stringify(corpo)
  const t = performance.now()
  const r = await s.chamar('POST', `/api/anki/imports/${importId}/notas`, {
    token,
    raw: bruto,
    headers: { 'content-type': 'application/json' },
  })
  await r.arrayBuffer()
  return { status: r.status, ms: Math.round(performance.now() - t), bytes: bruto.length }
}

describe('SEC-F4-2 — o lote patológico custa segundos de CPU e pode ser repetido', () => {
  it('lote normal × lote patológico (mesmas 480 notas, ~5 MB)', async () => {
    const importId = await abrirImport()
    const normal = await medir(
      importId,
      lote(480, () => nota('house '.repeat(330), 'casa '.repeat(800), 'a casa é grande. '.repeat(235))),
    )
    const patologico = await medir(
      importId,
      lote(480, () => nota('<'.repeat(2000), '<'.repeat(4000), '<'.repeat(4000))),
    )

    /* Laço de eventos: um GET do health disparado logo depois do lote patológico começar. */
    const emVoo = medir(importId, lote(480, () => nota('<'.repeat(2000), '<'.repeat(4000), '<'.repeat(4000))))
    await new Promise((r) => setTimeout(r, 150))
    const t = performance.now()
    const h = await s.chamar('GET', '/api/health')
    await h.arrayBuffer()
    const healthMs = Math.round(performance.now() - t)
    const repetido = await emVoo

    registrar('lote normal', normal)
    registrar('lote patológico', patologico)
    registrar('lote patológico repetido no MESMO import (nada reservado)', repetido)
    registrar('GET /api/health durante o lote (informativo; bloqueio NÃO provado)', { status: h.status, ms: healthMs })

    expect(patologico.status, 'recusado sem gravar').toBe(400)
    expect(repetido.status, 'o mesmo import aceita o lote caro de novo').toBe(400)
    expect(patologico.ms, 'o lote patológico custa segundos de CPU').toBeGreaterThan(10 * normal.ms)
  })
})
