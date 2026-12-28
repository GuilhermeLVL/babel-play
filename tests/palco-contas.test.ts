/** AS CONTAS DO MOVIMENTO DO PALCO (`src/lib/sinal/palco/contas.ts`): curvas, mola, voz e o casamento dos pontos. */
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import {
  alturaDaVoz,
  aproxima,
  BATIDAS,
  caminho,
  correrAVoz,
  envelope,
  FAIXAS,
  mola,
  naOrdem,
  ordemDosPontos,
  recuo,
  vagar,
} from '../src/lib/sinal/palco/contas'

const passos = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n)

describe('a curva da viagem', () => {
  it('vai de 0 a 1 sem nunca voltar, e para sem degrau', () => {
    const c = passos(200).map(caminho)
    expect(c[0]).toBe(0)
    expect(c.at(-1)).toBe(1)
    for (let i = 1; i < c.length; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1])
    const velocidade = c.slice(1).map((v, i) => (v - c[i]) * 200)
    expect(velocidade[0]).toBeLessThan(0.1)
    expect(velocidade.at(-1)).toBeLessThan(0.1)
    /* freia mais do que arranca: o pico vem antes da metade */
    expect(velocidade.indexOf(Math.max(...velocidade))).toBeLessThan(100)
  })

  it('o recuo é curto, começa e acaba em zero e se move desde o primeiro quadro', () => {
    expect(recuo(0)).toBe(0)
    expect(recuo(0.02)).toBeGreaterThan(0)
    expect(recuo(BATIDAS.RECUO_ATE)).toBeCloseTo(0)
    expect(recuo(1)).toBeCloseTo(0)
    expect(BATIDAS.RECUO).toBeLessThanOrEqual(0.3)
  })
})

describe('igual em qualquer taxa de quadros', () => {
  const rodar = <T>(fps: number, s: number, de: T, passo: (x: T, dt: number) => T) => {
    let x = de
    for (let i = 0; i < Math.round(fps * s); i++) x = passo(x, 1 / fps)
    return x
  }

  it('a aproximação exponencial', () => {
    const f = (fps: number) => rodar(fps, 0.5, 0, (x, dt) => aproxima(x, 1, 0.2, dt))
    expect(f(30)).toBeCloseTo(f(120), 10)
    expect(f(90)).toBeCloseTo(f(60), 10)
  })

  it('a mola: mesma posição e mesma velocidade a 30, 60 e 120', () => {
    const f = (fps: number) => rodar<[number, number]>(fps, 0.3, [0, 3], ([x, v], dt) => mola(x, v, 1, 9.7, 0.7, dt))
    for (const fps of [30, 90, 120]) {
      expect(f(fps)[0]).toBeCloseTo(f(60)[0], 8)
      expect(f(fps)[1]).toBeCloseTo(f(60)[1], 8)
    }
  })

  it('a mola assenta com um quadro de meio segundo, em vez de explodir, e passa menos de 5 % do ponto', () => {
    const [x, v] = mola(0, 0, 1, 9.7, 0.7, 0.5)
    expect(Math.abs(x - 1)).toBeLessThan(0.1)
    expect(Math.abs(v)).toBeLessThan(1)
    let maior = 0
    rodar<[number, number]>(120, 2, [0, 0], ([p, q], dt) => {
      const r = mola(p, q, 1, 9.7, 0.7, dt)
      maior = Math.max(maior, r[0])
      return r
    })
    expect(maior).toBeGreaterThan(1)
    expect(maior).toBeLessThan(1.05)
  })
})

describe('a voz', () => {
  it('sobe depressa, desce devagar', () => {
    const sobe = envelope(0, 1, 0.05)
    const desce = 1 - envelope(1, 0, 0.05)
    expect(sobe).toBeGreaterThan(0.7)
    expect(desce).toBeLessThan(0.25)
  })

  it('nasce no meio e chega depois à ponta; calada, tudo volta a zero', () => {
    const correndo = new Float32Array(FAIXAS)
    const saida = new Float32Array(FAIXAS)
    for (let i = 0; i < 3; i++) correrAVoz(correndo, saida, 1, 0, 1 / 60)
    expect(correndo[0]).toBeGreaterThan(0.9)
    expect(correndo[FAIXAS - 1]).toBeLessThan(0.01)
    for (let i = 0; i < 90; i++) correrAVoz(correndo, saida, 1, 0, 1 / 60)
    expect(correndo[FAIXAS - 1]).toBeGreaterThan(0.95)
    for (let i = 0; i < 240; i++) correrAVoz(correndo, saida, 0, 0, 1 / 60)
    expect(Math.max(...saida)).toBeLessThan(1e-3)
  })

  it('o volume alto cresce cada vez menos, e o passeio fica entre -1 e 1', () => {
    expect(alturaDaVoz(0)).toBe(0)
    expect(alturaDaVoz(1) - alturaDaVoz(0.9)).toBeLessThan(alturaDaVoz(0.1))
    for (const t of passos(500)) expect(Math.abs(vagar(t * 90, 2))).toBeLessThanOrEqual(1)
  })
})

describe('o casamento dos pontos', () => {
  const N = 16_384
  let s = 7
  const acaso = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  const nuvem = (f: () => [number, number]) => {
    const p = new Float32Array(N * 4)
    for (let i = 0; i < N; i++) p.set(f(), i * 4)
    return p
  }
  const quadrado = nuvem(() => [acaso() * 2 - 1, acaso() * 2 - 1])
  const anel = nuvem(() => {
    const a = acaso() * 6.2832
    return [Math.cos(a), Math.sin(a)]
  })
  const andar = (a: Float32Array, b: Float32Array) => {
    let t = 0
    for (let i = 0; i < N; i++) t += Math.hypot(a[i * 4] - b[i * 4], a[i * 4 + 1] - b[i * 4 + 1])
    return t / N
  }
  const casado = (p: Float32Array) => naOrdem(p, ordemDosPontos(p, 4), 4)

  it('é uma troca de lugar: ninguém some, ninguém se repete', () => {
    const o = ordemDosPontos(quadrado, 4)
    expect(new Set(o).size).toBe(N)
    expect(naOrdem(Float32Array.from(o), new Uint32Array([2, 0]), 1).slice(0, 2)).toEqual(
      Float32Array.from([o[2], o[0]]),
    )
  })

  it('encurta a viagem para menos da metade', () => {
    expect(andar(casado(quadrado), casado(anel))).toBeLessThan(andar(quadrado, anel) * 0.45)
  })

  it('a mesma forma sorteada de novo quase não se mexe', () => {
    const outro = nuvem(() => [acaso() * 2 - 1, acaso() * 2 - 1])
    expect(andar(casado(quadrado), casado(outro))).toBeLessThan(0.09)
  })

  it('aguenta pontos todos no mesmo lugar', () => {
    const o = ordemDosPontos(new Float32Array(400), 4)
    expect(new Set(o).size).toBe(100)
  })
})

it('o laço do motor não cria nada por quadro', () => {
  const f = readFileSync('src/lib/sinal/palco/motor.js', 'utf8')
  const quadro = f.slice(f.indexOf('S.tick = '), f.indexOf('/* ---------- o laço'))
  expect(quadro.length).toBeGreaterThan(2000)
  expect(quadro).not.toMatch(/\bnew \w|\.map\(|\.slice\(|\.clone\(|\{ \.\.\./)
})
