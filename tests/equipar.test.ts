// @vitest-environment jsdom
/** EQUIPAR NO ESTILO: tudo é livre (27/12/2026), e cada peça cai no módulo que manda nela. */
import { beforeEach, describe, expect, it } from 'vitest'

import { efeitosGuardados } from '../src/lib/comemoracao/efeitos'
import { equiparItem, estaEquipado } from '../src/lib/galeria/equipar'
import { CATALOGO_DA_LOJA } from '../src/lib/loja'
import { readParticulas } from '../src/lib/particulas'
import { readRastro } from '../src/lib/rastroDoMouse'

const item = (id: string) => CATALOGO_DA_LOJA.find((i) => i.id === id)!

describe('equiparItem', () => {
  beforeEach(() => localStorage.clear())

  it('cada tipo cai no dono dele, sem nível, saldo nem compra', () => {
    expect(equiparItem(item('part-pixel'))).toBe(true)
    expect(readParticulas()).toBe('pixel')
    expect(equiparItem(item('ras-faisca'))).toBe(true)
    expect(readRastro()).toBe('faisca')
    expect(equiparItem(item('acerto-raio'))).toBe(true)
    expect(efeitosGuardados().acerto).toBe('acerto-raio')
  })

  it('tudo o que a tela oferece se veste e aparece como em uso', () => {
    const tipos = ['particulas', 'rastro', 'legenda', 'efeito-acerto', 'efeito-combo']
    const oferecidos = CATALOGO_DA_LOJA.filter((i) => tipos.includes(i.tipo) && !i.origemMaestria)
    expect(oferecidos.length).toBeGreaterThan(25)
    for (const i of oferecidos) {
      expect(equiparItem(i), i.id).toBe(true)
      expect(estaEquipado(i), i.id).toBe(true)
    }
  })

  it('tema, letra e o que não é peça não passam por aqui', () => {
    expect(equiparItem(item('tema-linear'))).toBe(false)
    expect(equiparItem(item('gal-estilo-pastel'))).toBe(false)
  })
})
