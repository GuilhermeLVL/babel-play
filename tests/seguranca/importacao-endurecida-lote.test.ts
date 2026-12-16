/**
 * IMPORTAÇÃO ENDURECIDA (openspec `importacao-endurecida`) — SEC-F2-1 / SEC-F4-2 pela rota HTTP real.
 *
 * O servidor reaplica `limparCampo` a tudo que o cliente manda (o cliente não é confiável). Com a limpeza quadrática,
 * um lote de 500 notas de `'<'` sem `>` prendia o processo ~7,5 s, e um "remapear" de 40 notas com um campo bruto de
 * 50.000 `'<'`, ~71 s. Os tetos abaixo são folgados para CI lenta e ainda ficam muito abaixo do que era.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../caracterizacao/_app'

let s: AppDeTeste
let tk: string

beforeAll(async () => {
  s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
  tk = await s.token('importacao-endurecida-lote')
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

async function cronometrar(pedido: () => Promise<Response>) {
  const t0 = performance.now()
  const r = await pedido()
  await r.text()
  return { status: r.status, ms: performance.now() - t0 }
}

describe('limpeza do Anki no servidor não prende o processo (SEC-F2-1)', () => {
  it('lote de 500 notas de "<" sem ">" (≈5 MB) responde em menos de 2,5 s', async () => {
    const { importId } = await abrirImport('lote-hostil')
    const hostis = Array.from({ length: 500 }, (_, i) =>
      nota(`w${i}` + '<'.repeat(1990), 'v' + '<'.repeat(3990), 'e' + '<'.repeat(3990), { Front: 'a', Back: 'b' }),
    )
    const r = await cronometrar(() => s.post(`/api/anki/imports/${importId}/notas`, { notas: hostis }, tk))
    expect(r.status).toBe(200)
    expect(r.ms).toBeLessThan(2_500) // antes: ~7.500 ms
  }, 60_000)

  it('lote com furigana e mídia sem fechamento ("漢[", "[sound:", "<img") responde em menos de 2,5 s', async () => {
    const { importId } = await abrirImport('lote-hostil-2')
    // 200 notas: com o "漢" (3 bytes) 500 delas passariam do teto de corpo.
    const hostis = Array.from({ length: 200 }, (_, i) =>
      nota(`w${i}` + '漢['.repeat(995), 'v' + '[sound:'.repeat(570), 'e' + '<img'.repeat(997), {
        Front: 'a',
        Back: 'b',
      }),
    )
    const r = await cronometrar(() => s.post(`/api/anki/imports/${importId}/notas`, { notas: hostis }, tk))
    expect(r.status).toBe(200)
    expect(r.ms).toBeLessThan(2_500)
  }, 60_000)

  it('remapear 40 notas com campo bruto de 50.000 "<" responde em menos de 3 s', async () => {
    const { importId, deckId } = await abrirImport('remapear-hostil')
    const notas = Array.from({ length: 40 }, (_, i) =>
      nota(`palavra${i}`, `traducao${i}`, undefined, { Front: '<'.repeat(50_000), Back: `traducao${i}` }),
    )
    expect((await s.post(`/api/anki/imports/${importId}/notas`, { notas }, tk)).status).toBe(200)
    expect((await s.post(`/api/anki/imports/${importId}/fechar`, {}, tk)).status).toBe(200)
    const est = (await (await s.get(`/api/anki/decks/${deckId}/estruturas`, tk)).json()) as {
      estruturas: Array<{ hash: string }>
    }
    const r = await cronometrar(() =>
      s.post(
        `/api/anki/decks/${deckId}/remapear`,
        { mapeamentos: [{ estruturaHash: est.estruturas[0].hash, papeis: ['palavra', 'significado'] }], simular: true },
        tk,
      ),
    )
    expect(r.status).toBe(200)
    expect(r.ms).toBeLessThan(3_000) // antes: ~71.000 ms
  }, 120_000)
})
