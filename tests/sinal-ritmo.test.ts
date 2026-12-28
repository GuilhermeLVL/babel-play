/** O RITMO DO PALCO DE PARTÍCULAS: corta nitidez só quando isso acelera a animação. */
import { describe, expect, it } from 'vitest'

import { criarRitmo, nitidezInicial } from '../src/lib/historia/motor/ritmo'

/** Roda `n` quadros; `custo(q, meio)` diz quanto cada um leva nesta resolução. Devolve as mudanças de resolução. */
function rodar(custo: (q: number) => number, n = 900) {
  const ritmo = criarRitmo({ q: 2, minimo: 0.75 })
  let q = 2
  const mudou: number[] = []
  for (let i = 0; i < n; i++) {
    const nova = ritmo.quadro(custo(q) * (ritmo.meio ? 2 : 1))
    if (nova) mudou.push((q = +nova.toFixed(3)))
  }
  return { q, mudou, meio: ritmo.meio }
}

describe('o ritmo do palco', () => {
  it('tela de 60 ou de 120 Hz sem engasgo: não mexe em nada', () => {
    expect(rodar(() => 16.7)).toEqual({ q: 2, mudou: [], meio: false })
    expect(rodar(() => 8.3)).toEqual({ q: 2, mudou: [], meio: false })
  })
  it('placa fraca: baixa a resolução até ficar fluido, e para', () => {
    const r = rodar((q) => Math.max(16.7, 20 * q))
    expect(r.q).toBeLessThan(1.4)
    expect(r.q).toBeGreaterThanOrEqual(0.75)
    expect(r.meio).toBe(false)
  })
  it('navegador preso em 30 quadros (pouca energia): a nitidez volta e não cai para 15', () => {
    const r = rodar(() => 33.3)
    expect(r.q).toBe(2)
    expect(r.meio).toBe(false)
    expect(r.mudou).toEqual([1.4, 2])
  })
  it('aparelho muito fraco: no mínimo, um quadro sim, um não', () => {
    const r = rodar((q) => 70 * q)
    expect(r.q).toBe(0.75)
    expect(r.meio).toBe(true)
  })
  it('a aba que volta (uma pausa longa) não conta como engasgo', () => {
    const ritmo = criarRitmo({ q: 2, minimo: 0.75 })
    for (let i = 0; i < 300; i++) expect(ritmo.quadro(i % 10 ? 16.7 : 4000)).toBe(0)
  })
})

describe('a nitidez com que o palco abre', () => {
  const abrir = (largura: number, altura: number, razao: number, toque: boolean, leve = false) =>
    +nitidezInicial({ largura, altura, razao, toque, leve }).toFixed(2)

  it('computador e celular: a da tela, até 2', () => {
    expect(abrir(1440, 900, 2, false)).toBe(2)
    expect(abrir(1440, 900, 1, false)).toBe(1)
    expect(abrir(390, 844, 3, true)).toBe(2)
  })
  it('tablet: dentro do teto de pontos, nunca abaixo de 1', () => {
    expect(abrir(820, 1180, 2, true)).toBe(1.76)
    expect(abrir(1366, 1024, 2, true)).toBe(1.46)
    expect(abrir(2560, 1600, 2, true)).toBe(1)
  })
  it('Modo desempenho: no máximo 1,25', () => {
    expect(abrir(390, 844, 3, true, true)).toBe(1.25)
  })
})
