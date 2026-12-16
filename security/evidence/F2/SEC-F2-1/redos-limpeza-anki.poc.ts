/**
 * SEC-F2-1 — ReDoS na limpeza do campo do Anki (`limparCampo`), alcançável pelas rotas de lote e de remapear.
 *
 * `limparCampo` (src/core/anki/campo.ts:61) usa `/<[^>]+>/g`, `/<img[^>]*>/gi` e o regex de furigana
 * `/([Han…])\[[^\]]*\]/gu`. Num campo SEM o caractere de fechamento (`>`/`]`), cada abertura varre até o fim e
 * volta: custo QUADRÁTICO no tamanho do campo. O servidor reaplica a limpeza em tudo que o cliente manda
 * (o cliente não é confiável), então o atacante escolhe o pior caso dentro dos tetos do schema:
 *   - lote (`POST /api/anki/imports/:id/notas`): 500 notas × (frente 2.000 + verso 4.000 + exemplo 4.000) chars;
 *     balde próprio de 200 lotes/min por conta (o `writeLimiter` não conta lote);
 *   - remapear (`POST /api/anki/decks/:id/remapear`): limpa CADA campo bruto (até 50.000 chars) de CADA nota
 *     do baralho, numa requisição só (10/min por conta).
 *
 * Rodar (da raiz):  npx vitest run -c security/evidence/F2/vitest.config.ts SEC-F2-1
 * Só app local (criarApp + PGlite em memória), dados sintéticos.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../../../../tests/caracterizacao/_app'

let s: AppDeTeste
let tk: string

beforeAll(async () => {
  s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
  tk = await s.token('atacante-redos')
}, 120_000)
afterAll(async () => {
  await s?.encerrar()
})

const nota = (frente: string, verso: string, exemplo: string | undefined, brutos: Record<string, string>) => ({
  notetype: 'Basic',
  campos: Object.keys(brutos),
  camposBrutos: brutos,
  frente,
  verso,
  ...(exemplo ? { exemplo } : {}),
  tags: [],
})

async function abrirImport(nome: string): Promise<{ importId: string; deckId: string }> {
  const r = await s.post(
    '/api/anki/imports',
    {
      arquivo: `${nome}.apkg`,
      bytes: 1,
      formato: 'collection.anki2',
      nomeNoArquivo: null,
      campos: ['Front', 'Back'],
      totalNoArquivo: 1,
      truncado: false,
      idiomaOrigem: 'en',
      idiomaAlvo: 'pt',
      amostra: [{ frente: 'house', verso: 'casa' }],
    },
    tk,
  )
  expect(r.status).toBe(200)
  return (await r.json()) as { importId: string; deckId: string }
}

/**
 * Dispara `pedido` e mede o maior TRAVAMENTO do event loop enquanto ele roda: um timer de 50 ms é reagendado sem
 * parar, e o atraso dele é o tempo em que o processo não atendeu NINGUÉM (o servidor e este teste dividem o mesmo
 * processo, então uma sonda HTTP daqui também ficaria parada e não mediria nada). Ao fim, um GET público confirma
 * que o servidor segue de pé.
 */
async function medirComSonda(pedido: () => Promise<Response>) {
  const t0 = performance.now()
  let fim = false
  const principal = pedido().then(async (r) => {
    const corpo = await r.text()
    fim = true
    return { status: r.status, corpo, ms: performance.now() - t0 }
  })
  let travou = 0
  while (!fim) {
    const antes = performance.now()
    await new Promise((r) => setTimeout(r, 50))
    travou = Math.max(travou, performance.now() - antes - 50)
  }
  const p = await principal
  return { ...p, msSonda: travou, statusSonda: (await s.get('/api/health')).status }
}

describe('SEC-F2-1 — limpeza quadrática do campo do Anki bloqueia o servidor', () => {
  it('lote: 500 notas de "<" sem ">" — uma requisição prende o event loop por segundos', async () => {
    const { importId } = await abrirImport('redos-lote')
    // Controle: o mesmo volume de texto comum.
    const comum = Array.from({ length: 500 }, (_, i) =>
      nota(`w${i}` + 'a'.repeat(1990), 'b'.repeat(3990), 'c'.repeat(3990), { Front: 'a', Back: 'b' }),
    )
    const controle = await medirComSonda(() => s.post(`/api/anki/imports/${importId}/notas`, { notas: comum }, tk))

    const { importId: imp2 } = await abrirImport('redos-lote-2')
    const hostis = Array.from({ length: 500 }, (_, i) =>
      nota(`w${i}` + '<'.repeat(1990), 'v' + '<'.repeat(3990), 'e' + '<'.repeat(3990), { Front: 'a', Back: 'b' }),
    )
    const ataque = await medirComSonda(() => s.post(`/api/anki/imports/${imp2}/notas`, { notas: hostis }, tk))

    console.log(
      `[SEC-F2-1 lote] controle: ${controle.status} em ${controle.ms.toFixed(0)} ms (maior travamento do event loop ${controle.msSonda.toFixed(0)} ms) | ` +
        `ataque: ${ataque.status} em ${ataque.ms.toFixed(0)} ms (maior travamento do event loop ${ataque.msSonda.toFixed(0)} ms)`,
    )
    expect(ataque.status).toBe(200) // o servidor aceita: nada no schema recusa o padrão
    expect(ataque.ms).toBeGreaterThan(controle.ms * 3)
    expect(ataque.msSonda).toBeGreaterThan(2_000) // outra requisição, de outra pessoa, ficou presa atrás
  })

  it('remapear: 40 notas com um campo bruto de 50.000 "<" — uma requisição, dezenas de segundos de CPU', async () => {
    const { importId, deckId } = await abrirImport('redos-remapear')
    const notas = Array.from({ length: 40 }, (_, i) =>
      nota(`palavra${i}`, `traducao${i}`, undefined, { Front: '<'.repeat(50_000), Back: `traducao${i}` }),
    )
    expect((await s.post(`/api/anki/imports/${importId}/notas`, { notas }, tk)).status).toBe(200)
    expect((await s.post(`/api/anki/imports/${importId}/fechar`, {}, tk)).status).toBe(200)
    const est = (await (await s.get(`/api/anki/decks/${deckId}/estruturas`, tk)).json()) as {
      estruturas: Array<{ hash: string }>
    }
    const hash = est.estruturas[0].hash

    const r = await medirComSonda(() =>
      s.post(
        `/api/anki/decks/${deckId}/remapear`,
        { mapeamentos: [{ estruturaHash: hash, papeis: ['palavra', 'significado'] }], simular: true },
        tk,
      ),
    )
    console.log(
      `[SEC-F2-1 remapear] ${r.status} em ${r.ms.toFixed(0)} ms para 40 notas (≈${(r.ms / 40).toFixed(0)} ms/nota; ` +
        `o teto é 50.000 notas por import) | maior travamento do event loop ${r.msSonda.toFixed(0)} ms`,
    )
    expect(r.status).toBe(200)
    expect(r.msSonda).toBeGreaterThan(10_000)
  })
})
