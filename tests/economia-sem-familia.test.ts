/**
 * A ECONOMIA DO LANÇAMENTO SEM O PLANO FAMÍLIA (decisão assumida em 29/11/2026, `docs/backlog/decisoes-assumidas-2026-11-29.md`,
 * frente `bk/seguranca-b`, E1): sem a Família, a candidata H reprovava o G3 (lucro pessimista com 10 mil MAU de -R$ 51/mês). A menor
 * alavanca que o traz para ≥ 0 sem tocar em quem tem aparelho capaz é a franquia do aparelho fraco: 1 h para 45 min por mês.
 *
 * Aqui se prende: a candidata do lançamento (`scripts/economia/candidatas/H-sem-familia.json`) passa no G2 e no G3; a mesma
 * candidata com 1 h reprova (o motivo da mudança); o código (`FRANQUIA_DE_ALIVIO`) e o modelo dizem a mesma franquia; e o Grátis
 * com aparelho capaz (180 min/dia no aparelho, ganhos por estudo) e os planos pagos não mudaram.
 */
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { carregar, simular, simularCandidata } from '../scripts/economia/simular.mjs'
import { FRANQUIA_DE_ALIVIO, MINUTOS_AO_VIVO } from '../src/core/planos'

const SEM_FAMILIA = 'scripts/economia/candidatas/H-sem-familia.json'
const H = 'scripts/economia/candidatas/H.json'

describe('a economia sem o plano Família', () => {
  it('passa no G3 (lucro pessimista com 10 mil MAU ≥ 0, nenhum item abaixo do custo) e no G2', () => {
    const r = simular(SEM_FAMILIA)
    expect(r.g3.passa).toBe(true)
    expect(r.g3.lucro_pessimista_10k).toBeGreaterThanOrEqual(0)
    expect(r.g3.itens_abaixo_do_custo).toEqual([])
    expect(r.g2.passa).toBe(true)
    expect(r.cenarios.pessimista.map((x: { lucro: number }) => x.lucro)).toEqual([-157, 10, 3626])
    expect(r.cenarios.base.map((x: { lucro: number }) => x.lucro)).toEqual([174, 2957, 32285])
  })

  it('a mesma candidata com 1 h de aparelho fraco reprova o G3 (-R$ 51): é o motivo da mudança', () => {
    const { c, n } = carregar(SEM_FAMILIA)
    const umaHora = { ...c, gratis: { ...c.gratis, nuvem_aparelho_fraco_h_mes: 1 } }
    const r = simularCandidata({ c: umaHora, n })
    expect(r.g3.passa).toBe(false)
    expect(r.g3.lucro_pessimista_10k).toBe(-51)
  })

  it('o código e o modelo dizem a mesma franquia do aparelho fraco (45 min = 2.700 s)', () => {
    const { c } = carregar(SEM_FAMILIA)
    expect(c.gratis.nuvem_aparelho_fraco_h_mes * 3600).toBe(FRANQUIA_DE_ALIVIO.sttSegundosMes)
    expect(FRANQUIA_DE_ALIVIO.sttSegundosMes).toBe(2_700)
  })

  it('quem tem aparelho capaz não perde nada: Ao vivo no aparelho, ganhos por estudo e planos pagos iguais aos da H', () => {
    const { c } = carregar(SEM_FAMILIA)
    const h = JSON.parse(readFileSync(H, 'utf8'))
    expect(c.gratis.local_min_dia).toBe(MINUTOS_AO_VIVO.tetoDiaGratisMin)
    expect(c.gratis.local_min_dia).toBe(h.gratis.local_min_dia)
    expect(c.gratis.ganho_estudo_max_dia).toBe(h.gratis.ganho_estudo_max_dia)
    expect(c.ganhos_por_estudo).toEqual(h.ganhos_por_estudo)
    const semFamilia = h.planos.filter((p: { nome: string }) => p.nome !== 'Família')
    expect(c.planos).toEqual(semFamilia)
    const r = simular(SEM_FAMILIA)
    expect(r.g2.cobre_40 && r.g2.cobre_90).toBe(true)
    expect(r.g2.acoes_gratis_persona_tipica_pico_90).toBe(0)
  })
})
