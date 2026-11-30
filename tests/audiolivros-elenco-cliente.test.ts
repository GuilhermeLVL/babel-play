// @vitest-environment jsdom
/**
 * O CLIENTE E A FLAG `audiolivros_elenco`: com a flag desligada nem se pergunta pela versão com elenco (`<voz>-elenco`);
 * ligada, ela vem antes do narrador único, e sem ela (404, manifesto sem `elenco: true`) o narrador único toca.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const estado = vi.hoisted(() => ({
  flags: new Set<string>(),
  manifestos: {} as Record<string, unknown>,
  pedidos: [] as string[],
}))

vi.mock('../src/lib/flagsCache', () => ({ flagLigada: (k: string) => estado.flags.has(k) }))
vi.mock('../src/lib/leitor/audiolivro/manifesto', () => ({
  urlDoAudio: () => 'https://audio.exemplo.dev',
  carregarManifesto: async (_id: string, voz: string) => {
    estado.pedidos.push(voz)
    const m = estado.manifestos[voz]
    return m ? { manifesto: m, versao: 1 } : null
  },
  carregarTempos: async () => null,
}))
vi.mock('../src/lib/leitor/audiolivro/faixa', () => ({ escolherFaixa: () => ({ ext: 'opus' }) }))
vi.mock('../src/lib/leitor/audiolivro/reprodutor', () => ({
  criarReprodutor: () => ({ carregar: async () => undefined, destruir: () => undefined }),
}))
vi.mock('../src/lib/leitor/audiolivro/capituloOffline', () => ({ urlParaTocar: async (u: string) => u }))

import { FLAG_AUDIOLIVROS, FLAG_AUDIOLIVROS_ELENCO } from '../src/core/planos'
import { abrirAudiolivro } from '../src/lib/leitor/audiolivro/doLivro'

const audio = { voz: 'F1' } as Parameters<typeof abrirAudiolivro>[1]
const manifesto = (voz: string, elenco?: boolean) => ({
  livroId: 'pg-1',
  voz,
  capitulos: [],
  ...(elenco === undefined ? {} : { elenco }),
})

describe('abrirAudiolivro e a flag audiolivros_elenco', () => {
  beforeEach(() => {
    estado.flags = new Set([FLAG_AUDIOLIVROS])
    estado.pedidos = []
    estado.manifestos = { F1: manifesto('F1'), 'F1-elenco': manifesto('F1-elenco', true) }
  })

  it('desligada: só o narrador único, e a versão com elenco nem é consultada', async () => {
    const a = await abrirAudiolivro('pg-1', audio)
    expect(a?.manifesto.voz).toBe('F1')
    expect(estado.pedidos).toEqual(['F1'])
  })

  it('ligada: a versão com elenco toca no lugar do narrador único', async () => {
    estado.flags.add(FLAG_AUDIOLIVROS_ELENCO)
    const a = await abrirAudiolivro('pg-1', audio)
    expect(a?.manifesto.voz).toBe('F1-elenco')
    expect(estado.pedidos).toEqual(['F1-elenco'])
  })

  it('ligada, mas o livro não tem a versão com elenco: o narrador único toca', async () => {
    estado.flags.add(FLAG_AUDIOLIVROS_ELENCO)
    delete estado.manifestos['F1-elenco']
    const a = await abrirAudiolivro('pg-1', audio)
    expect(a?.manifesto.voz).toBe('F1')
    expect(estado.pedidos).toEqual(['F1-elenco', 'F1'])
  })

  it('ligada, mas o manifesto "-elenco" não declara elenco: não vale', async () => {
    estado.flags.add(FLAG_AUDIOLIVROS_ELENCO)
    estado.manifestos['F1-elenco'] = manifesto('F1-elenco', false)
    const a = await abrirAudiolivro('pg-1', audio)
    expect(a?.manifesto.voz).toBe('F1')
  })
})
