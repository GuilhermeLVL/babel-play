// @vitest-environment jsdom
/** A CENA VIVA (openspec `cena-viva-por-tema`): as contas, o contrato de cada tema e o que o silêncio garante. Sem tela e sem WebGL. */
import { describe, expect, it } from 'vitest'

import type { CenaDoSinal } from '../src/lib/sinal/cenas'
import { campoDeSilencio, momentoDe, nestePonto, viagem } from '../src/lib/sinal/cenaViva/contas'
import { aVivaCuida, cenaVivaDe, ligarCenaViva, TEMAS_COM_CENA_VIVA } from '../src/lib/sinal/cenaViva/daVez'
import { criarFolha, ECOS } from '../src/lib/sinal/cenaViva/folha'
import { POR_GRAO, reticular } from '../src/lib/sinal/cenaViva/gravura'
import { fileiras, medidaDoObjeto } from '../src/lib/sinal/cenaViva/motor'
import { NUMEROS, TETO } from '../src/lib/sinal/cenaViva/pincel'
import { MOMENTOS } from '../src/lib/sinal/cenaViva/tipos'

const TAMANHOS = [
  [1280, 760],
  [1352, 760],
  [1920, 1080],
  [375, 667],
] as const
function folha(w: number, h: number, som = 0) {
  const f = criarFolha()
  Object.assign(f, { w, h, u: Math.max(0.62, Math.min(1.35, h / 760)), t: 7.3, topo: 72, som })
  Object.assign(f.lugar, { x: w / 2, y: h * 0.33, w, h: h * 0.42 })
  f.chao = h * 0.48
  f.ecos.fill(som, 0, ECOS)
  f.comeca()
  return f
}

describe('o momento de cada cena', () => {
  it.each<[CenaDoSinal, string | null]>([
    [{ tipo: 'onda' }, 'som'],
    [{ tipo: 'objeto', nome: 'trofeu' }, 'emDia'],
    [{ tipo: 'objeto', nome: 'fone' }, 'ouvir'],
    [{ tipo: 'objeto', nome: 'fone', momento: 'vazio' }, 'vazio'],
    [{ tipo: 'objeto', nome: 'relogio' }, null],
    [{ tipo: 'texto', texto: 'fox' }, null],
    [{ tipo: 'duo', quem: 0, meu: -1 }, null],
    [{ tipo: 'medida', fracao: 0.5, texto: '5' }, null],
    [{ tipo: 'medida', fracao: 0.5, texto: '5', cedeAoLugar: true }, 'som'],
    [{ tipo: 'texto', texto: '12', cedeAoLugar: true }, 'som'],
  ])('%j → %s', (cena, momento) => expect(momentoDe(cena)).toBe(momento))

  it('só cuida da cena com a flag, no tema que tem lugar, e nunca dentro do leitor', () => {
    const lugar = document.createElement('div')
    const p = { cena: { tipo: 'onda' } as const, lugar }
    document.documentElement.dataset.theme = 'neve'
    expect(aVivaCuida(p)).toBe(false)
    ligarCenaViva(true)
    expect(aVivaCuida(p)).toBe(true)
    const leitor = document.createElement('div')
    leitor.className = 'leitor'
    leitor.append(lugar)
    expect(aVivaCuida(p)).toBe(false)
    lugar.remove()
    document.documentElement.dataset.theme = 'tema-sem-lugar'
    expect(aVivaCuida(p)).toBe(false)
    ligarCenaViva(false)
    delete document.documentElement.dataset.theme
  })
})

describe('o silêncio', () => {
  const campo = campoDeSilencio(1280, 760, [{ x: 200, y: 300, w: 400, h: 60 }])
  it('cala em cima do texto e volta aos poucos', () => {
    expect(nestePonto(campo, 1280, 400, 330)).toBe(0)
    const perto = nestePonto(campo, 1280, 400, 300 - 30)
    expect(perto).toBeGreaterThan(0)
    expect(perto).toBeLessThan(1)
    expect(nestePonto(campo, 1280, 400, 200)).toBe(1)
  })
  it('a folha não põe bolinha atrás do texto', () => {
    const f = folha(1280, 760)
    f.silencio = campo
    f.p(400, 330, 1)
    expect(f.quantas).toBe(0)
    f.p(400, 200, 1)
    expect(f.quantas).toBe(1)
  })
  it('nada aparece abaixo da queda do chão', () => {
    const f = folha(1280, 760)
    f.silencio = campoDeSilencio(1280, 760, [])
    f.p(900, f.chao + 70, 1)
    expect(f.quantas).toBe(0)
  })
})

it('a viagem do objeto começa em nada e termina inteira', () => {
  for (const y of [-0.5, 0, 0.5])
    for (const s of [0, 0.5, 1]) {
      expect(viagem(0, y, s)).toBe(0)
      expect(viagem(1, y, s)).toBe(1)
    }
})

it('a retícula acende a beira e apaga o miolo', () => {
  const L = 60
  const d = new Uint8ClampedArray(L * L * 4)
  for (let y = 10; y < 50; y++) for (let x = 10; x < 50; x++) d[(y * L + x) * 4 + 3] = 255
  const g = reticular(d, L, 10)
  const beiras = [...g.pontos].filter((_, i) => i % POR_GRAO === 4)
  expect(g.forma).toBe(1)
  expect(beiras).toContain(0)
  expect(beiras).toContain(1)
  expect(beiras[0]).toBe(1)
})

describe.each(TEMAS_COM_CENA_VIVA.map((t) => [t]))('o lugar de %s', (tema) => {
  it.each(TAMANHOS)('em %i x %i: enche a folha, cabe no teto e só usa números de verdade', async (w, h) => {
    const cena = (await cenaVivaDe(tema))!
    for (const som of [0, 1])
      for (const ocupado of [0, 1]) {
        const f = folha(w, h, som)
        f.ocupado = ocupado
        cena.chao(f)
        cena.lugar(f)
        expect(f.quantas).toBeGreaterThan(300)
        expect(f.quantas).toBeLessThan(TETO)
        expect(f.lista.subarray(0, f.quantas * NUMEROS).every(Number.isFinite)).toBe(true)
      }
  })
  it('o som muda o lugar', async () => {
    const cena = (await cenaVivaDe(tema))!
    const [mudo, alto] = [0, 0.8].map((som) => {
      const f = folha(1352, 760, som)
      cena.chao(f)
      cena.lugar(f)
      return [...f.lista.subarray(0, f.quantas * NUMEROS)].reduce((s, v) => s + v, 0)
    })
    expect(Math.abs(alto - mudo)).toBeGreaterThan(50)
  })
  it('tem um objeto para cada momento, e ele cabe entre o alto e o texto', async () => {
    const cena = (await cenaVivaDe(tema))!
    for (const m of MOMENTOS) {
      if (m === 'som') continue
      const f = folha(1352, 760)
      f.ocupado = 1
      expect(cena.objetos[m].gravura ?? cena.objetos[m].escrita).toBeTruthy()
      const { alto, cy } = medidaDoObjeto(f, cena, m, 1)
      expect(cy - alto / 2).toBeGreaterThanOrEqual(f.topo - 1)
      expect(cy + alto / 2).toBeLessThanOrEqual(f.chao + 60)
      expect(fileiras(alto)).toBeLessThanOrEqual(92)
    }
  })
})
