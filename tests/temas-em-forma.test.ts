// @vitest-environment jsdom
/** OS TEMAS EM FORMA (openspec `temas-em-forma`): o que cada cena vira, onde ela cabe, as nuvens e as pontas que um tema novo amarra. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { CATALOGO_DA_LOJA } from '../src/core/loja'
import type { CenaDoSinal } from '../src/lib/sinal/cenas'
import { type Alvo, alvoDe, medidaDoAlvo, momentoDe } from '../src/lib/sinal/forma/alvo'
import { PINTADAS, temCena } from '../src/lib/sinal/forma/cenas'
import { criarFolego, DEGRAUS, PARADA } from '../src/lib/sinal/forma/folego'
import { nuvemDaCena, nuvemDaEscrita, nuvemDaGravura, nuvemDoGrafico } from '../src/lib/sinal/forma/nuvem'
import { FORMAS, sombraDoPar, TOQUES } from '../src/lib/sinal/forma/sombra'
import { numeroDoRepouso, TEMAS_EM_FORMA } from '../src/lib/sinal/forma/temas'

const temas = CATALOGO_DA_LOJA.filter((i) => i.tipo === 'tema' && i.alvo !== 'custom').map((i) => i.alvo)
const folha = readFileSync('src/styles/temasEmForma.css', 'utf8')
/** Um sorteio que se repete. */
const sorteio =
  (s = 7) =>
  () =>
    (s = (s * 16807) % 2147483647) / 2147483647

describe('todo tema está inteiro', () => {
  it.each(temas)('%s: forma, objetos do acervo, repouso, letra e cantos', (t) => {
    expect(FORMAS).toContain(t)
    const { objetos } = TEMAS_EM_FORMA[t]
    for (const nome of Object.values(objetos)) {
      const [tipo, id] = nome.split(':')
      expect(existsSync(`public/sinal/${tipo === 'palavra' ? 'desenhos' : 'objetos'}/${id}.webp`), nome).toBe(true)
    }
    expect(new Set(Object.values(objetos)).size).toBe(5)
    expect(numeroDoRepouso(t)).toBeGreaterThanOrEqual(0)
    expect(folha).toContain(`html[data-em-forma][data-theme='${t}'],`)
  })
  it('não sobra forma nem tabela sem tema', () => {
    expect([...FORMAS].sort()).toEqual([...temas].sort())
    expect([...TOQUES].sort()).toEqual([...temas].sort())
    expect(Object.keys(TEMAS_EM_FORMA).sort()).toEqual([...temas].sort())
  })
  it('cada cena pintada tem a versão do escuro e a do papel, leves, e nenhuma sobra', () => {
    const arquivos = [...PINTADAS].flatMap((t) => [`${t}-claro.webp`, `${t}-escuro.webp`]).sort()
    expect(readdirSync('public/sinal/cenas').sort()).toEqual(arquivos)
    for (const a of arquivos) expect(statSync(`public/sinal/cenas/${a}`).size, a).toBeLessThan(240_000)
    for (const t of PINTADAS) expect(temas).toContain(t)
    expect(temCena('neve')).toBe(false)
  })
  it('a letra do tema cede à da pessoa (fica na camada base) e nada vale sem o motor novo', () => {
    expect(folha).toMatch(/@layer base\s*\{/)
    for (const s of folha.matchAll(/^\s*(?:html|\[data)[^{]*\{/gm)) expect(s[0]).toContain('[data-em-forma]')
  })
})

describe('o que cada cena vira', () => {
  it.each<[CenaDoSinal, Partial<Alvo>]>([
    [{ tipo: 'onda' }, { tipo: 'forma', tema: 'neve' }],
    [{ tipo: 'medida', fracao: 0.5, texto: '5' }, { tipo: 'grafico' }],
    [
      { tipo: 'objeto', nome: 'trofeu' },
      { tipo: 'gravura', nome: TEMAS_EM_FORMA.neve.objetos.emDia },
    ],
    [{ tipo: 'objeto', nome: 'fone', momento: 'vazio' }, { nome: TEMAS_EM_FORMA.neve.objetos.vazio } as Partial<Alvo>],
    [
      { tipo: 'objeto', nome: 'relogio' },
      { tipo: 'gravura', nome: 'objeto:relogio' },
    ],
    [
      { tipo: 'duo', quem: 1, meu: -1 },
      { tipo: 'forma', lado: 1 },
    ],
    [
      { tipo: 'duo', quem: 1, meu: -1, objeto: { nome: 'palavra:3', lado: -1 } },
      { nome: 'palavra:3', lado: -1 } as Partial<Alvo>,
    ],
    [
      { tipo: 'texto', texto: 'Do meu jeito', duasCores: true },
      { linhas: ['Do meu', 'jeito'], destaque: [false, true] } as Partial<Alvo>,
    ],
    [{ tipo: 'texto', texto: 'fox', borrao: 0.4 }, { linhas: ['fox'], borrao: 0.4 } as Partial<Alvo>],
  ])('%j', (cena, alvo) => expect(alvoDe(cena, 'neve')).toMatchObject(alvo))
  it('a palavra comum não é momento do tema', () => expect(momentoDe({ tipo: 'texto', texto: 'fox' })).toBeNull())
})

describe('onde ela cabe', () => {
  const r = { left: 100, top: 80, width: 800, height: 300 }
  it('a forma e o desenho nunca passam da altura do lugar', () => {
    for (const [w, h] of [
      [1280, 320],
      [375, 260],
      [600, 90],
    ]) {
      const c = { ...r, width: w, height: h }
      expect(medidaDoAlvo({ tipo: 'forma', tema: 'neve', lado: 0 }, c, null).escala * 0.73).toBeLessThanOrEqual(h / 2)
      const g = medidaDoAlvo({ tipo: 'gravura', nome: 'palavra:3', lado: 0 }, c, { mx: 0.6, my: 1 })
      expect(g.escala).toBeLessThanOrEqual(h / 2)
      expect(g.escala * 0.6).toBeLessThanOrEqual(w / 2)
    }
  })
  it('ao lado da legenda e da conversa a cena é um selo, perto do texto', () => {
    const c = { left: 0, top: 0, width: 1300, height: 420 }
    for (const [a, n] of [
      [{ tipo: 'forma', tema: 'noite', lado: 0 }, null],
      [
        { tipo: 'gravura', nome: 'palavra:3', lado: 0 },
        { mx: 1, my: 1 },
      ],
    ] as [Alvo, { mx: number; my: number } | null][]) {
      const m = medidaDoAlvo(a, c, n, true)
      const alta = m.escala * (n ? 1 : 0.73)
      expect(alta * 2).toBeLessThan(160)
      expect(m.y + alta).toBeLessThanOrEqual(420)
      expect(m.y + alta).toBeGreaterThan(395)
    }
  })
  it('na conversa, cada um tem a sua metade', () => {
    const lado = (l: number) => medidaDoAlvo({ tipo: 'forma', tema: 'neve', lado: l }, r, null).x
    expect([lado(-1), lado(0), lado(1)]).toEqual([300, 500, 700])
  })
})

describe('as nuvens', () => {
  it('a gravura enche o lugar, com a segunda tinta no destaque', () => {
    const L = 40
    const d = new Uint8ClampedArray(L * L * 4)
    for (let y = 10; y < 30; y++) for (let x = 5; x < 15; x++) d.set([x < 10 ? 20 : 230, 20, 20, 255], (y * L + x) * 4)
    const n = nuvemDaGravura(d, L, 2000, sorteio())
    expect([n.mx, n.my]).toEqual([0.5, 1])
    const cores = Array.from({ length: 2000 }, (_, i) => n.pontos[i * 4 + 2])
    expect(new Set(cores)).toEqual(new Set([0, 1]))
  })
  it('as colunas seguem os valores, e só a escolhida leva o destaque', () => {
    const { pontos } = nuvemDoGrafico({ tipo: 'colunas', valores: [0, 10, 5], meta: 10, sel: 2 }, 3, 6000, sorteio())
    let [alta, meia] = [-1, -1]
    for (let i = 0; i < 6000; i++) {
      const [x, y, cor, br] = pontos.subarray(i * 4, i * 4 + 4)
      if (br === 0.5 || br === 0) continue
      if (Math.abs(x) < 1) alta = Math.max(alta, y)
      else {
        expect(x).toBeGreaterThan(1)
        expect(cor).toBe(1)
        meia = Math.max(meia, y)
      }
    }
    expect(alta).toBeGreaterThan(0.95)
    expect(meia).toBeGreaterThan(-0.05)
    expect(meia).toBeLessThanOrEqual(0.01)
  })
  it('a cena pintada vira grão onde há tinta, com a cor e o movimento de cada lugar', () => {
    /* 40 × 20: só a metade direita tem desenho; embaixo, os mapas de meio tamanho (cor | movimento) */
    const [w, h] = [40, 20]
    const d = new Uint8ClampedArray(w * h * 1.5 * 4)
    const ponto = (x: number, y: number, v: number) => d.set([v, v, v, 255], (y * w + x) * 4)
    for (let y = 0; y < h; y++) for (let x = w / 2; x < w; x++) ponto(x, y, 255)
    for (let y = 0; y < h / 2; y++)
      for (let x = 0; x < w / 2; x++) {
        ponto(x, h + y, 127)
        ponto(w / 2 + x, h + y, 255)
      }
    const { pontos, my } = nuvemDaCena(d, w, h, 3000, sorteio())
    expect(my).toBeCloseTo(0.73)
    for (let i = 0; i < 3000; i++) {
      const [x, y, z] = pontos.subarray(i * 4, i * 4 + 4)
      expect(x).toBeGreaterThan(-0.05)
      expect(Math.abs(y)).toBeLessThan(0.78)
      expect(z % 4).toBe(1)
      expect(Math.floor(z / 4)).toBe(63)
    }
  })
  it('sem dado nenhum, nada quebra', () => {
    for (const c of [
      { tipo: 'colunas', valores: [], meta: 0, sel: -1 },
      { tipo: 'mapa', pontos: [] },
      { tipo: 'memoria', linha: [], com: [], sem: [], salto: 0 },
    ] as const)
      expect(nuvemDoGrafico(c as never, 2, 200, sorteio()).pontos.every(Number.isFinite)).toBe(true)
  })
})

it('o programa junta a forma de saída e a de chegada, e não repete a conta quando são a mesma', () => {
  const a = { chave: 'neve', corpo: { forma: 'return vec4(a);', toque: 'p.x+=1.;' } }
  expect(sombraDoPar(a, a)).toContain('#define fB fA')
  const m = sombraDoPar(a, { chave: '1', corpo: null })
  expect(m).toContain('return materia(w1,F.y);')
  expect(m.startsWith('#version 300 es')).toBe(true)
})

describe('o fôlego do aparelho', () => {
  const correr = (f: ReturnType<typeof criarFolego>, ms: (graos: number) => number, quadros = 1200) => {
    for (let i = 0; i < quadros; i++) f.contar(ms(f.agora.graos))
  }
  it('aparelho rápido fica com tudo, mesmo com engasgos soltos', () => {
    const f = criarFolego()
    let i = 0
    correr(f, () => (i++ % 9 ? 8.3 : 60))
    expect(f.agora).toBe(DEGRAUS[0])
  })
  it('aparelho fraco desce até ficar liso, e para ali', () => {
    const f = criarFolego()
    correr(f, (g) => Math.max(16.7, 45 * g))
    expect(f.agora).toBe(DEGRAUS[2])
  })
  it('se menos grãos não adianta (tela de 30 quadros), devolve tudo', () => {
    const f = criarFolego()
    correr(f, () => 33.3)
    expect(f.agora).toBe(DEGRAUS[0])
  })
  it('sem fôlego nem para o menor degrau, a cena para e não volta a gastar', () => {
    const f = criarFolego()
    correr(f, () => 55)
    expect(f.agora).toBe(DEGRAUS[PARADA])
  })
  it('página presa na abertura não congela a cena; presa para sempre, congela', () => {
    const f = criarFolego()
    for (let i = 0; i < 25; i++) f.contar(300, true)
    correr(f, () => 8.3)
    expect(f.agora).toBe(DEGRAUS[0])
    for (let i = 0; i < 200; i++) f.contar(300, true)
    expect(f.agora).toBe(DEGRAUS[PARADA])
  })
  it('parada, ganha uma nova chance no menor degrau que se mexe, e volta a parar se não andar', () => {
    const f = criarFolego()
    correr(f, () => 300)
    expect(f.tentarDeNovo()).toBe(true)
    expect(f.agora).toBe(DEGRAUS[PARADA - 1])
    expect(f.tentarDeNovo()).toBe(false)
    correr(f, () => 300)
    expect(f.agora).toBe(DEGRAUS[PARADA])
  })
  it('travado de vez (menos de 12 quadros por segundo), tenta o menor degrau e para em poucos segundos', () => {
    const f = criarFolego()
    let passou = 0
    while (!f.agora.parada && passou < 60_000) {
      f.contar(300)
      passou += 300
    }
    expect(passou).toBeLessThanOrEqual(6600)
  })
  it('uma pausa não é lentidão, e o começo guardado é respeitado', () => {
    const f = criarFolego(2)
    correr(f, () => 4000)
    expect(f.agora).toBe(DEGRAUS[2])
    expect(criarFolego(-1).agora).toBe(DEGRAUS[0])
  })
})

describe('a palavra que está saindo da memória', () => {
  it('continua legível: a maioria dos grãos fica na letra, mesmo no máximo', () => {
    /* uma palavra comprida de mentira: uma faixa de 600 por 40 */
    const [w, h] = [640, 80]
    const d = new Uint8ClampedArray(w * h * 4)
    for (let y = 20; y < 60; y++) for (let x = 20; x < 620; x++) d[(y * w + x) * 4 + 3] = 255
    const n = nuvemDaEscrita({ linhas: ['x'], destaque: [null], borrao: 1 }, { d, w, h }, 4000, sorteio())
    let dentro = 0
    for (let i = 0; i < 4000; i++) if (Math.abs(n.pontos[i * 4 + 1]) < n.my * 1.12) dentro++
    expect(dentro / 4000).toBeGreaterThan(0.75)
  })
})
