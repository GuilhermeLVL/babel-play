import { describe, expect, it } from 'vitest'

import {
  acao,
  andaMola,
  cochilo,
  gesto,
  mergulho,
  onda,
  passada,
  passoDaMola,
  pulinho,
} from '../src/lib/historia/motor/atuacao'
import type { DefinicaoDeCena, Peca } from '../src/lib/historia/motor/boneco'
import { criarEsqueleto, folga, LINHAS, PECAS, prepararPecas } from '../src/lib/historia/motor/esqueleto'
import { CENAS as TODAS } from '../src/lib/historia/motor/todasAsCenas'

const CENAS: Record<string, DefinicaoDeCena> = TODAS
const MEDIDAS = { k: 1, cx: 0, cy: 0, y: 0, sw: 800, sh: 538 }
const GRAU = 180 / Math.PI
const serie = (de: number, ate: number, passo: number) =>
  Array.from({ length: Math.round((ate - de) / passo) }, (_, i) => de + i * passo)
const maiorSalto = (v: number[]) => Math.max(...v.slice(1).map((x, i) => Math.abs(x - v[i])))

describe('os sinais da atuação', () => {
  it('a ação recua antes, passa um pouco depois e chega parada', () => {
    const v = serie(0, 1.001, 0.01).map(acao)
    expect(v[0]).toBe(0)
    expect(acao(1)).toBe(1)
    expect(Math.min(...v)).toBeCloseTo(-0.13, 2)
    expect(Math.max(...v)).toBeCloseTo(1.08, 2)
    expect(Math.abs(acao(0.01))).toBeLessThan(0.002)
    expect(Math.abs(1 - acao(0.99))).toBeLessThan(0.002)
  })

  it('a onda viva nunca anda para trás e nenhum ciclo dura igual ao outro', () => {
    const v = serie(0, 60, 0.01).map((t) => onda(t, 4))
    expect(v[0]).toBeCloseTo(0, 3)
    expect(v.slice(1).every((x, i) => x > v[i])).toBe(true)
    const voltas = Array.from({ length: 9 }, (_, n) => v.findIndex((x) => x >= (n + 1) * 2 * Math.PI) / 100)
    const duracoes = voltas.slice(1).map((x, i) => x - voltas[i])
    expect(Math.max(...duracoes) - Math.min(...duracoes)).toBeGreaterThan(0.2)
    for (const d of duracoes) expect(Math.abs(d / 4 - 1)).toBeLessThan(0.12)
  })

  it('o gesto vai de pose em pose: contido, sem salto, e parado tempo bastante para ser lido', () => {
    const v = serie(0, 60, 1 / 60).map((t) => gesto(t, 5, 1.3))
    expect(Math.max(...v.map(Math.abs))).toBeLessThan(1.35)
    expect(maiorSalto(v)).toBeLessThan(0.16)
    const parados = v.slice(1).filter((x, i) => Math.abs(x - v[i]) < 0.002).length
    expect(parados / v.length).toBeGreaterThan(0.5)
    const m = serie(0, 60, 1 / 60).map((t) => mergulho(t, 5, 1.3))
    expect(Math.min(...m)).toBe(0)
    expect(Math.max(...m)).toBeGreaterThan(0.95)
  })

  it('o pulo amassa no chão, estica no ar e fecha o ciclo sem tranco', () => {
    const r = { alto: 0, estica: 0 }
    const v = serie(0, 2, 0.005).map((u) => ({ ...pulinho(u, r) }))
    expect(Math.min(...v.map((p) => p.estica))).toBeCloseTo(-1, 1)
    expect(Math.min(...v.filter((p) => p.alto > 0).map((p) => p.estica))).toBeGreaterThanOrEqual(0)
    expect(maiorSalto(v.map((p) => p.alto))).toBeLessThan(0.05)
    expect(maiorSalto(v.map((p) => p.estica))).toBeLessThan(0.08)
  })

  it('a passada é um ciclo fechado e contínuo', () => {
    const r = { y: 0, inclina: 0, estica: 0, tras: 0, frente: 0 }
    const v = serie(0, 4 * Math.PI, 0.02).map((f) => ({ ...passada(f, r) }))
    for (const k of ['y', 'inclina', 'tras', 'frente'] as const)
      expect(maiorSalto(v.map((p) => p[k]))).toBeLessThan(0.8)
    expect({ ...passada(0.3, r) }.y).toBeCloseTo({ ...passada(0.3 + 2 * Math.PI, r) }.y, 6)
  })

  it('o cochilo cede devagar, acorda depressa e não salta', () => {
    const v = serie(0, 40, 1 / 60).map((t) => cochilo(t, 7.4))
    expect(Math.max(...v)).toBeGreaterThan(0.95)
    expect(Math.min(...v)).toBeLessThan(-0.2)
    expect(maiorSalto(v)).toBeLessThan(0.07)
  })
})

describe('as molas', () => {
  const seguir = (fps: number, z: number) => {
    const m = [0, 0]
    const p = { xx: 1, xv: 0, vx: 0, vv: 1 }
    const v: number[] = []
    for (let i = 1; i <= fps * 2; i++) {
      andaMola(m, 0, 10, passoDaMola(2, z, 1 / fps, p))
      if (i % (fps / 10) === 0) v.push(m[0])
    }
    return v
  }

  it.each([0.35, 1])('dão o mesmo caminho a 30 e a 240 quadros por segundo (amortecimento %f)', (z) => {
    const a = seguir(30, z)
    seguir(240, z).forEach((x, i) => expect(x).toBeCloseTo(a[i], 5))
  })

  it('não estouram depois de um quadro de cinco segundos, e a crítica chega sem passar', () => {
    const m = [0, 40]
    andaMola(m, 0, 10, passoDaMola(3, 0.3, 5, { xx: 1, xv: 0, vx: 0, vv: 1 }))
    expect(m[0]).toBeCloseTo(10, 3)
    expect(Math.max(...seguir(60, 1))).toBeLessThanOrEqual(10)
  })
})

describe('o esqueleto', () => {
  const boneco = (): Peca[] => [
    { n: 'corpo', p: [0, 0, 100, 0, 100, 200, 0, 200], v: [50, 200], m: (t) => ({ X: t > 0.5 ? 40 : 0 }) },
    { n: 'orelha', pai: 'corpo', p: [40, -80, 60, -80, 60, 0, 40, 0], v: [50, 0], d: [0, -1], L: 80 },
    { n: 'chapeu', pai: 'corpo', p: [40, -10, 60, -10, 60, 0, 40, 0], v: [50, 0], d: [0, -1], L: 10 },
  ]
  const giro = (r: { o: Float32Array }, i: number) => -r.o[(i + 1) * 4 + 2] * GRAU

  it('a orelha fica para trás quando o corpo sai, passa do ponto e se acomoda; o chapéu vai firme', () => {
    const ps = boneco()
    prepararPecas(ps)
    expect(folga(ps[1])).not.toBeNull()
    expect(folga(ps[2])).toBeNull()
    const r = criarEsqueleto(ps, MEDIDAS, { clima: () => 0.35 })
    const v: number[] = []
    for (let i = 0; i < 60 * 6; i++) {
      r.passo(1 / 60)
      v.push(giro(r, 1))
      expect(giro(r, 2)).toBeCloseTo(0, 6)
    }
    /* o corpo foi para a direita: a ponta de cima atrasa para a esquerda (negativo) e depois passa para a direita */
    expect(Math.min(...v)).toBeLessThan(-3)
    expect(Math.min(...v)).toBeGreaterThan(-13.1)
    expect(Math.max(...v)).toBeGreaterThan(0.8)
    expect(v.indexOf(Math.min(...v))).toBeLessThan(v.indexOf(Math.max(...v)))
    expect(Math.abs(v[v.length - 1])).toBeLessThan(0.05)
  })

  it('pausar freia o tempo da cena e retomar continua dali', () => {
    const ps = boneco()
    prepararPecas(ps)
    const r = criarEsqueleto(ps, MEDIDAS)
    for (let i = 0; i < 120; i++) r.passo(1 / 60)
    r.vai = 0
    const antes = r.t
    r.passo(1 / 60)
    expect(r.t - antes).toBeGreaterThan(0.01)
    for (let i = 0; i < 300; i++) r.passo(1 / 60)
    const parada = r.t
    r.passo(1 / 60)
    expect(r.t - parada).toBeLessThan(1e-6)
    r.vai = 1
    r.passo(1 / 60)
    expect(r.t - parada).toBeLessThan(0.002)
  })

  const NOMES = Object.keys(CENAS).filter((k) => /^[c-n][0-8]$/.test(k))
  it.each(NOMES)('%s: doze segundos sem buraco e sem tranco', (nome) => {
    const cena = CENAS[nome]
    prepararPecas(cena.ps)
    const r = criarEsqueleto(cena.ps, MEDIDAS, { cena: cena.cena as never, clima: () => 0.9, voz: () => 0.6 })
    r.rit = 1
    const antes = new Float32Array(PECAS)
    for (let i = 0; i < 12 * 60; i++) {
      r.passo(1 / 60)
      if (!(i % 20)) expect(r.o.every(Number.isFinite)).toBe(true)
      cena.ps.forEach((p, j) => {
        const g = giro(r, j)
        if (i) expect(Math.abs(g - antes[j]), `${nome}, ${p.n}: giro de um quadro para o outro`).toBeLessThan(5.5)
        antes[j] = g
      })
    }
    expect(r.o).toHaveLength(PECAS * LINHAS)
  })

  it('o campo passa para trás de quem corre para a direita', () => {
    const ps = CENAS.c1.ps
    prepararPecas(ps)
    const r = criarEsqueleto(ps, MEDIDAS, { cena: CENAS.c1.cena as never })
    for (let i = 0; i < 60; i++) r.passo(1 / 60)
    const campo = ps.findIndex((p) => p.n === 'campoM') + 1
    const esteira = () => r.o[(3 * PECAS + campo) * 4 + 1]
    const antes = esteira()
    r.passo(1 / 60)
    expect(esteira()).toBeLessThan(antes)
  })
})
