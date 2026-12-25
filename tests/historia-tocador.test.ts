import { describe, expect, it, vi } from 'vitest'

import { palavraNoTempo, temposDeLeitura, volumeNoTempo } from '../src/core/historia/relogio'
import type { EpisodioDaHistoria, TrechoDaHistoria } from '../src/core/historia/tipos'
import type { FalaDaHistoria, FimDaFala } from '../src/lib/historia/narrador'
import { criarTocador, type EstadoDoTocador } from '../src/lib/historia/tocador'

const trecho = (cena: string, en: string, resto: Partial<TrechoDaHistoria> = {}): TrechoDaHistoria => ({
  cena,
  en,
  pt: en,
  clima: 0.3,
  ...resto,
})

function montar(trechos: TrechoDaHistoria[], falar: (f: FalaDaHistoria) => FimDaFala = () => 'fim') {
  const episodio: EpisodioDaHistoria = {
    titulo: 'Teste',
    resumo: '',
    palavras: [],
    trechos,
    vozes: {
      emma: {
        audio: trechos.map((_, i) => `emma/${i}.mp3`),
        tempos: trechos.map((t) => ({ dura: 1, palavras: t.en.split(' ').map((_, i) => i / 10) })),
        volume: trechos.map(() => '0'),
      },
    },
  }
  const falas: FalaDaHistoria[] = []
  const estados: EstadoDoTocador[] = []
  const palco = { mostrar: vi.fn(async () => {}), preparar: vi.fn(), palavra: vi.fn(), ritmo: vi.fn() }
  const aoAcabar = vi.fn()
  let interacao: 'nenhuma' | 'esperando' | 'respondida' = 'nenhuma'
  const esperas: number[] = []
  const tocador = criarTocador({
    episodio,
    pasta: '/h/',
    palco,
    narrador: {
      adiantar: () => {},
      calar: () => {},
      falar: async (f) => {
        falas.push(f)
        f.palavras.forEach((_, i) => f.aoFalar(i))
        return falar(f)
      },
    },
    comVoz: () => true,
    interacao: () => interacao,
    aoMudar: (e) => estados.push(e),
    aoAcabar,
    esperar: async (ms) => void esperas.push(ms),
  })
  return { tocador, falas, estados, palco, aoAcabar, esperas, interagir: (i: typeof interacao) => (interacao = i) }
}

describe('o tocador', () => {
  it('conta os trechos em ordem, avisa cada palavra e acaba uma vez', async () => {
    const m = montar([trecho('c0', 'one two'), trecho('c0', 'three'), trecho('c1', 'four five')])
    await m.tocador.tocar(0)
    expect(m.falas.map((f) => f.gravacao?.url)).toEqual(['/h/emma/0.mp3', '/h/emma/1.mp3', '/h/emma/2.mp3'])
    expect(m.palco.palavra.mock.calls.map((c) => c[0 as never])).toEqual([0, 1, 0, 0, 1])
    expect(m.aoAcabar).toHaveBeenCalledTimes(1)
    expect(m.estados.at(-1)).toMatchObject({ trecho: 2, tocando: false })
  })

  it('não troca a cena entre trechos da mesma cena', async () => {
    const m = montar([trecho('c0', 'one'), trecho('c0', 'two'), trecho('c1', 'three')])
    await m.tocador.tocar(0)
    expect(m.palco.mostrar.mock.calls.map((c) => (c as unknown[])[1])).toEqual([
      { muda: true, primeira: true },
      { muda: false, primeira: false },
      { muda: true, primeira: true },
    ])
  })

  it('segue sem voz quando o áudio não abre, e avisa', async () => {
    const m = montar([trecho('c0', 'one two'), trecho('c0', 'three')], (f) => (f.gravacao ? 'sem-audio' : 'fim'))
    await m.tocador.tocar(0)
    expect(m.falas.map((f) => !!f.gravacao)).toEqual([true, false, false])
    expect(m.estados.at(-1)?.semAudio).toBe(true)
    expect(m.aoAcabar).toHaveBeenCalledTimes(1)
  })

  it('pausar no meio não deixa a volta antiga continuar', async () => {
    const m = montar([trecho('c0', 'one'), trecho('c0', 'two')], () => {
      m.tocador.pausar()
      return 'parou'
    })
    await m.tocador.tocar(0)
    expect(m.falas).toHaveLength(1)
    expect(m.aoAcabar).not.toHaveBeenCalled()
    expect(m.estados.at(-1)?.tocando).toBe(false)
  })

  it('a interação sem resposta espera no máximo 3 s e segue', async () => {
    const m = montar([trecho('c0', 'one'), trecho('c1', 'two')])
    m.interagir('esperando')
    await m.tocador.tocar(0)
    expect(m.esperas.filter((e) => e === 240)).toHaveLength(22)
    expect(m.aoAcabar).toHaveBeenCalledTimes(1)
  })
})

describe('o relógio', () => {
  it('acha a palavra do instante', () => {
    expect(palavraNoTempo([0.2, 0.5, 0.5, 1], 0.1)).toBe(-1)
    expect(palavraNoTempo([0.2, 0.5, 0.5, 1], 0.5)).toBe(2)
    expect(palavraNoTempo([0.2, 0.5, 0.5, 1], 9)).toBe(3)
  })

  it('lê o volume gravado entre 0 e 1 e silencia depois do fim', () => {
    expect(volumeNoTempo('0z', 0.04)).toBe(1)
    expect(volumeNoTempo('0z', 0.02)).toBeCloseTo(0.5)
    expect(volumeNoTempo('0z', 5)).toBe(0)
  })

  it('sem gravação, dá um tempo crescente a cada palavra', () => {
    const t = temposDeLeitura(['Oh', 'dear!', 'late'])
    expect(t.palavras).toHaveLength(3)
    expect(t.palavras[2] - t.palavras[1]).toBeGreaterThan(t.palavras[1] - t.palavras[0])
    expect(t.dura).toBeGreaterThan(t.palavras[2])
  })
})
