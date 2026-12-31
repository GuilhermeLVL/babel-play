/** O TRADUTOR MULTILÍNGUE: um modelo no lugar de um por direção, só nos pares medidos, só com a flag, e com o opus-mt de reserva. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { FLAG_TRADUTOR_MULTILINGUE } from '../src/core/planos'
import {
  coberturaNoAparelho,
  MB_DO_MULTILINGUE,
  modelosDoParNoAparelho,
} from '../src/core/traducao/coberturaNoAparelho'
import { MODELO_MULTILINGUE, parMultilingue } from '../src/core/traducao/multilingue'
import { REVISOES_DOS_MODELOS } from '../src/gateway/revisoesDosModelos'

const ligada = vi.hoisted(() => ({ valor: true }))
vi.mock('../src/lib/flagsCache', async (original) => ({
  ...(await original<typeof import('../src/lib/flagsCache')>()),
  flagLigada: (f: string) => f === FLAG_TRADUTOR_MULTILINGUE && ligada.valor,
}))

type Msg = { type: string; id?: string; text?: string; src?: string; tgt?: string; multilingue?: boolean }
class WorkerFalso {
  static ultimo: WorkerFalso | null = null
  onmessage: ((e: MessageEvent) => void) | null = null
  recebidas: Msg[] = []
  constructor() {
    WorkerFalso.ultimo = this
  }
  postMessage(m: Msg) {
    this.recebidas.push(m)
    if (m.type === 'translate') queueMicrotask(() => this.avisar({ type: 'result', id: m.id, text: `[${m.text}]` }))
  }
  avisar(data: object) {
    this.onmessage?.({ data } as MessageEvent)
  }
  terminate() {}
}

const novo = async () => new (await import('../src/gateway/adapters/opusMtLocal')).OpusMtLocal()

beforeEach(() => {
  ligada.valor = true
  WorkerFalso.ultimo = null
  vi.stubGlobal('Worker', WorkerFalso)
})

describe('quem ele atende', () => {
  it('os pares do português, menos pt→en (o Bergamot ganhou ali)', () => {
    for (const x of ['es', 'fr', 'de', 'it']) {
      expect(parMultilingue('pt-BR', x)).toBe(true)
      expect(parMultilingue(x, 'pt')).toBe(true)
    }
    expect(parMultilingue('en-US', 'pt-BR')).toBe(true)
    expect(parMultilingue('pt', 'en')).toBe(false)
    expect(parMultilingue('pt', 'ja')).toBe(false)
    expect(parMultilingue('pt', 'pt-PT')).toBe(false)
  })
  it('com a revisão fixada, e uma rota direta de um download só', () => {
    expect(REVISOES_DOS_MODELOS[MODELO_MULTILINGUE]).toMatch(/^[0-9a-f]{40}$/)
    expect(modelosDoParNoAparelho('es', 'pt', { multilingue: true })).toEqual([MODELO_MULTILINGUE])
    expect(modelosDoParNoAparelho('es', 'pt', {})).toHaveLength(2)
    expect(
      coberturaNoAparelho('es', 'pt', {
        nativo: false,
        nuvemAutorizada: true,
        bergamotNoCdn: false,
        multilingue: true,
      }),
    ).toEqual({
      rota: 'direta',
      modelos: [MODELO_MULTILINGUE],
      mb: MB_DO_MULTILINGUE,
    })
  })
})

describe('no adaptador', () => {
  it('es→pt e pt→es usam o mesmo modelo, sem inglês no meio', async () => {
    const t = await novo()
    t.preload('es', 'pt')
    const w = WorkerFalso.ultimo!
    expect(w.recebidas).toEqual([expect.objectContaining({ type: 'preload', src: 'es', tgt: 'pt', multilingue: true })])
    w.avisar({ type: 'ready', model: MODELO_MULTILINGUE })
    expect(await t.translate('hola', 'es', 'pt')).toMatchObject({ text: '[hola]', engine: 'versormt-local' })
    expect(await t.translate('oi', 'pt', 'es')).toMatchObject({ text: '[oi]', engine: 'versormt-local' })
    expect(w.recebidas.filter((m) => m.type === 'preload')).toHaveLength(1)
  })
  it('não abriu: o opus-mt assume o par na hora, sem avisar falha', async () => {
    const t = await novo()
    const falhou = vi.fn()
    t.aoFalharCarga(falhou)
    t.preload('es', 'pt')
    const w = WorkerFalso.ultimo!
    w.avisar({ type: 'loadError', model: MODELO_MULTILINGUE })
    expect(falhou).not.toHaveBeenCalled()
    expect(w.recebidas.slice(1).map((m) => [m.src, m.tgt, m.multilingue])).toEqual([
      ['es', 'en', false],
      ['en', 'pt', false],
    ])
  })
  it('com a flag desligada, tudo como antes', async () => {
    ligada.valor = false
    const t = await novo()
    t.preload('en', 'pt')
    expect(WorkerFalso.ultimo!.recebidas[0].multilingue).toBe(false)
    expect(t.multilingue('en', 'pt')).toBe(false)
  })
})
