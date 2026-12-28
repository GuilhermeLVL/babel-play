import { expect, it, vi } from 'vitest'

import { palavraNoOriginal } from '../src/core/historia/relogio'
import { type EpisodioDaHistoria, type LinguaDaVoz, vozDoEpisodio } from '../src/core/historia/tipos'
import { criarTocador } from '../src/lib/historia/tocador'

const voz = (arquivo: string, n: number) => ({
  audio: [arquivo],
  tempos: [{ dura: 1, palavras: Array.from({ length: n }, (_, i) => i / n) }],
  volume: ['0z0'],
})
const episodio: EpisodioDaHistoria = {
  titulo: 'x',
  resumo: '',
  palavras: [],
  trechos: [{ cena: 'c0', en: 'She fell down the well.', pt: 'Ela caiu no poço.', clima: 0 }],
  vozes: { emma: voz('emma/1.mp3', 5), pt: voz('pt/1.mp3', 4) },
}

async function contar(lingua: LinguaDaVoz, e = episodio) {
  const noPalco: number[] = []
  const falar = vi.fn(async (f: { palavras: string[]; aoFalar: (n: number) => void; gravacao?: { url: string } }) => {
    f.palavras.forEach((_, i) => f.aoFalar(i))
    return 'fim' as const
  })
  await criarTocador({
    episodio: e,
    pasta: '/h/',
    palco: {
      mostrar: async () => undefined,
      preparar: () => undefined,
      palavra: (n: number) => void noPalco.push(n),
      ritmo: () => undefined,
    } as never,
    narrador: { falar, calar: () => undefined, adiantar: () => undefined } as never,
    comVoz: () => true,
    lingua: () => lingua,
    traducao: 'pt',
    interacao: () => 'nenhuma',
    aoMudar: () => undefined,
    aoAcabar: () => undefined,
    esperar: async () => undefined,
  }).tocar(0)
  return { url: falar.mock.calls[0][0].gravacao?.url, palavras: falar.mock.calls[0][0].palavras, noPalco }
}

it('no original, toca a gravação do original e a cena anda palavra por palavra', async () => {
  const r = await contar('original')
  expect(r.url).toBe('/h/emma/1.mp3')
  expect(r.noPalco).toEqual([0, 1, 2, 3, 4])
})

it('dublada, toca o português, e nenhuma palavra que move a cena fica de fora', async () => {
  const r = await contar('dublada')
  expect(r.url).toBe('/h/pt/1.mp3')
  expect(r.palavras).toEqual(['Ela', 'caiu', 'no', 'poço.'])
  expect(r.noPalco).toEqual([0, 1, 2, 3, 4])
})

it('sem dublagem pronta, quem pediu a dublada ouve o original, com o texto do original', async () => {
  const r = await contar('dublada', { ...episodio, vozes: { emma: episodio.vozes.emma } })
  expect(r.url).toBe('/h/emma/1.mp3')
  expect(r.palavras).toHaveLength(5)
})

it('a voz do original nunca é a dublagem, seja qual for a ordem no pacote', () => {
  const trocado = { ...episodio, vozes: { pt: episodio.vozes.pt, emma: episodio.vozes.emma } }
  expect(vozDoEpisodio(trocado, 'original', 'pt')?.audio).toEqual(['emma/1.mp3'])
})

it('a altura da frase leva a primeira à primeira e a última à última', () => {
  expect(palavraNoOriginal(-1, 4, 5)).toBe(-1)
  expect(palavraNoOriginal(0, 4, 5)).toBe(0)
  expect(palavraNoOriginal(3, 4, 5)).toBe(4)
  expect(palavraNoOriginal(8, 9, 3)).toBe(2)
})
