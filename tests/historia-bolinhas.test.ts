import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

import { describe, expect, it } from 'vitest'

import type { PacoteDaHistoria } from '../src/core/historia/tipos'
import { DIRECAO } from '../src/lib/historia/bolinhas/direcao'
import { criarEfeitos } from '../src/lib/historia/bolinhas/efeitos'
import {
  CAMADAS,
  fundoDosDesenhos,
  juntarPontos,
  lerPontos,
  ordemDaViagem,
  paraViagem,
  PASSO,
  type Pontos,
  tamanhoDaViagem,
} from '../src/lib/historia/bolinhas/pontos'
import { CENAS } from '../src/lib/historia/motor/todasAsCenas'

/** Os capítulos que já têm as cenas em bolinhas. */
const CAPITULOS = Array.from({ length: 12 }, (_, i) => `alice-${i + 1}`)
const TAMANHOS = ['fina', 'grande'] as const
const pasta = (c: string) => `public/historias/${c}/`
const abrir = (c: string, nome: string) =>
  lerPontos(new Uint8Array(gunzipSync(readFileSync(`${pasta(c)}pontos/${nome}.pts`))))
const lugares = (p: Pontos) => new Float32Array(p.dados.buffer, p.dados.byteOffset, p.n * 9)

describe.each(CAPITULOS)('%s em bolinhas', (c) => {
  const pacote = JSON.parse(readFileSync(`${pasta(c)}pacote.json`, 'utf8')) as PacoteDaHistoria
  const trechos = [...pacote.episodios, pacote.resumo].flatMap((e) => e.trechos)
  const cenas = [...new Set(trechos.map((t) => t.cena))].filter((n) => n !== 'desenhos')

  it('o pacote pede o palco em bolinhas e todo trecho diz a luz e o tamanho', () => {
    expect(pacote.bolinhas).toBe(true)
    expect(trechos.filter((t) => !t.luz || !t.bola)).toEqual([])
    expect(new Set(trechos.map((t) => t.luz))).toEqual(new Set(['dia', 'noite']))
    expect(new Set(trechos.map((t) => t.bola))).toEqual(new Set(['fina', 'grande']))
  })

  it.each(cenas)('a cena %s tem direção e os dois tamanhos, com todas as camadas', (nome) => {
    const d = DIRECAO[nome]
    expect(d).toBeDefined()
    if (!/^c\d|porta/.test(nome)) expect(d.chega?.[0], `${nome} chega do seu jeito`).toBeOneOf([0, 1, 3, 4, 5, 6, 7])
    const camadas = d.camadas({ t: 3, tCena: 3, esq: null, pulo: 2.5, zoom: 1 })
    for (const bola of TAMANHOS) {
      const p = abrir(c, `${nome}-${bola}`)
      expect(p.faixas.length).toBeLessThanOrEqual(CAMADAS)
      for (const l of camadas)
        if (!l.outra) expect(p.faixas[l.l]?.[1], `${nome}-${bola}, camada ${l.l}`).toBeGreaterThan(0)
      const f = lugares(p)
      for (let i = 0; i < p.n; i++)
        if (!(Math.abs(f[i * 9]) < 2000 && Math.abs(f[i * 9 + 1]) < 1000)) throw new Error(`bolinha ${i} perdida`)
    }
  })

  it('a luz não pisca: cada uma fica ao menos seis segundos de voz', () => {
    for (const [n, e] of pacote.episodios.entries()) {
      const { tempos } = Object.values(e.vozes)[0]
      const faixas: { luz?: string; dura: number }[] = []
      e.trechos.forEach((t, i) => {
        if (faixas.at(-1)?.luz !== t.luz) faixas.push({ luz: t.luz, dura: 0 })
        faixas.at(-1)!.dura += tempos[i].dura + 0.9
      })
      /* a última pode ser um fecho curto: depois dela não há troca que canse */
      for (const x of faixas.slice(0, -1)) expect(x.dura, `episódio ${n + 1}`).toBeGreaterThan(6)
    }
  })

  it('as peças do corpo são as de agora: mudou o motor, asse de novo', () => {
    const pecas = JSON.parse(readFileSync(`scripts/historia/${c}.pecas.json`, 'utf8')) as Record<
      string,
      { pecas: string[] }
    >
    for (const nome of cenas.filter((n) => n !== 'porta'))
      expect(pecas[nome]?.pecas, nome).toEqual(CENAS[nome].ps.map((b) => b.n))
  })

  it('todo desenho solto existe nos dois tamanhos', () => {
    for (const bola of TAMANHOS) {
      const p = abrir(c, `desenhos-${bola}`)
      expect(p.faixas).toHaveLength(pacote.desenhos)
      expect(p.faixas.filter(([, n]) => n < 300)).toEqual([])
    }
  })

  it('nenhuma cena passa de meio mega: ela desce enquanto a de antes é contada', () => {
    for (const nome of cenas)
      for (const bola of TAMANHOS) {
        const arquivo = `${pasta(c)}pontos/${nome}-${bola}.pts`
        expect(existsSync(arquivo)).toBe(true)
        expect(readFileSync(arquivo).length, arquivo).toBeLessThan(512 * 1024)
      }
  })
})

describe('a viagem das bolinhas', () => {
  const pequeno = (n: number): Pontos => {
    const dados = new Uint8Array(n * PASSO)
    const f = new Float32Array(dados.buffer)
    for (let i = 0; i < n; i++) {
      f[i * 9] = (i * 37) % 800
      f[i * 9 + 1] = (i * 91) % 538
    }
    return { n, faixas: [[0, n]], dados }
  }

  it('ninguém fica para trás: toda bolinha da cena viaja', () => {
    const p = pequeno(900)
    const v = new Float32Array(paraViagem(p, ordemDaViagem(p), 2000).buffer)
    const f = lugares(p)
    const chegaram = new Set(Array.from({ length: 2000 }, (_, i) => `${v[i * 9]},${v[i * 9 + 1]}`))
    const todas = new Set(Array.from({ length: p.n }, (_, i) => `${f[i * 9]},${f[i * 9 + 1]}`))
    expect(chegaram).toEqual(todas)
  })

  it('vizinha vai para perto: a bolinha i das duas cenas está na mesma fatia da tela', () => {
    const [a, b] = [pequeno(900), pequeno(1500)]
    const va = new Float32Array(paraViagem(a, ordemDaViagem(a), 2000).buffer)
    const vb = new Float32Array(paraViagem(b, ordemDaViagem(b), 2000).buffer)
    for (let i = 0; i < 2000; i++) expect(Math.abs(va[i * 9] - vb[i * 9])).toBeLessThan(60)
  })

  it('o tamanho da viagem cabe a cena maior', () => {
    expect(tamanhoDaViagem(900, 25_000)).toBe(26_000)
    expect(tamanhoDaViagem(0, 85_882)).toBeGreaterThanOrEqual(85_882)
    expect(tamanhoDaViagem(200_000, 1)).toBe(200_000)
  })

  it('juntar desenhos dá uma camada para cada um', () => {
    const p = juntarPontos([
      { de: fundoDosDesenhos(13), faixa: 0 },
      { de: pequeno(40), faixa: 0 },
    ])
    expect(p.faixas).toHaveLength(2)
    expect(p.faixas[1][1]).toBe(40)
    expect(p.dados[(p.faixas[1][0] + 3) * PASSO + 13]).toBe(1)
  })

  it('arquivo cortado ou de outro tipo não abre', () => {
    const inteiro = new Uint8Array(gunzipSync(readFileSync('public/historias/alice-1/pontos/c5-grande.pts')))
    expect(() => lerPontos(inteiro.subarray(0, inteiro.length - 9))).toThrow('incompleto')
    expect(() => lerPontos(new Uint8Array(64))).toThrow('desconhecido')
  })
})

it('os efeitos de cada cena vivem um minuto sem estourar nem escrever número quebrado', () => {
  for (const cena of [...Object.keys(DIRECAO), 'desenhos']) {
    const e = criarEfeitos()
    for (let i = 0; i < 3600; i++)
      e.viver({
        cena,
        dt: 1 / 60,
        t: i / 60,
        noite: i % 2 > 0,
        andou: 3,
        fase: i / 9,
        corre: 1,
        luz: [400, 90, 200, 1],
      })
    for (const noite of [false, true])
      for (const atras of [false, true]) {
        const n = e.escrever(cena, 60, noite, atras)
        expect(n).toBeLessThanOrEqual(e.dados.length / 8)
        expect(e.dados.subarray(0, n * 8).every(Number.isFinite)).toBe(true)
      }
  }
})
