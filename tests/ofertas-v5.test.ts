/**
 * A OFERTA ÚNICA DA v5 (openspec `economia-de-uso`, tarefa 2.11 e D11): uma por conta adulta, depois de sessão boa, 30 dias de
 * silêncio. O motor é puro, então cada regra se prova sozinha.
 */
import { describe, expect, it } from 'vitest'

import {
  capturaFoiBoa,
  gatilhoDaOfertaUnica,
  ID_OFERTA_UNICA,
  PALAVRAS_DA_SESSAO_BOA,
  rodadaFoiBoa,
  SILENCIO_DA_OFERTA_UNICA_DIAS,
} from '../src/core/ofertaUnica'
import {
  comExibicao,
  decidirOferta,
  type EntradaDoMotor,
  HISTORICO_VAZIO,
  INICIO_SEM_OFERTA_MS,
  normalizarHistorico,
} from '../src/lib/ofertas/motor'

const DIA = 24 * 60 * 60_000
const AGORA = 1_800_000_000_000

const entrada = (p: Partial<EntradaDoMotor> = {}): EntradaDoMotor => ({
  momento: 'fim_de_sessao',
  flagLigada: false, // a `oferta_planos` desligada: a oferta única tem a flag própria
  config: { gatilhos: [] },
  plano: 'free',
  historico: { ...HISTORICO_VAZIO },
  sessao: { inicio: AGORA - INICIO_SEM_OFERTA_MS - 60_000, promocionais: 0 },
  tela: { capturaAtiva: false, jogoAtivo: false, dialogoAberto: false },
  agora: AGORA,
  ofertaUnica: { ligada: true, sessaoBoa: true, comMinutosAoVivo: true },
  ...p,
})

describe('a oferta única da v5', () => {
  it('adulto com conta, v5 ligada e sessão boa: aparece, sem a flag oferta_planos', () => {
    const d = decidirOferta(entrada())
    expect(d).toMatchObject({ mostrar: true, planoSugerido: 'premium', variante: 'unica_v5', funcional: false })
    if (d.mostrar) expect(d.gatilho.id).toBe(ID_OFERTA_UNICA)
  })

  it('sem a v5 ligada, o motor é o de antes: nada aparece', () => {
    expect(
      decidirOferta(entrada({ ofertaUnica: { ligada: false, sessaoBoa: true, comMinutosAoVivo: true } })),
    ).toMatchObject({ mostrar: false, motivo: 'flag_desligada' })
    expect(decidirOferta(entrada({ ofertaUnica: undefined }))).toMatchObject({
      mostrar: false,
      motivo: 'flag_desligada',
    })
  })

  it('só depois de uma sessão boa', () => {
    const d = decidirOferta(entrada({ ofertaUnica: { ligada: true, sessaoBoa: false, comMinutosAoVivo: true } }))
    expect(d).toMatchObject({ mostrar: false, motivo: 'sessao_nao_foi_boa' })
  })

  it('o perfil protegido, o convidado e quem já paga nunca a recebem', () => {
    expect(decidirOferta(entrada({ protegido: true })).mostrar).toBe(false)
    expect(decidirOferta(entrada({ plano: 'convidado' })).mostrar).toBe(false)
    for (const plano of ['plus', 'essencial', 'familia', 'selfhost'] as const)
      expect(decidirOferta(entrada({ plano })).mostrar, plano).toBe(false)
  })

  it('o protegido recebe o motivo do perfil, não uma venda', () => {
    expect(decidirOferta(entrada({ protegido: true }))).toMatchObject({ mostrar: false, motivo: 'perfil_protegido' })
  })

  it('não aparece por cima de captura, rodada ou diálogo: espera a tela liberar', () => {
    for (const tela of [
      { capturaAtiva: true, jogoAtivo: false, dialogoAberto: false },
      { capturaAtiva: false, jogoAtivo: true, dialogoAberto: false },
      { capturaAtiva: false, jogoAtivo: false, dialogoAberto: true },
    ])
      expect(decidirOferta(entrada({ tela }))).toMatchObject({ mostrar: false, motivo: 'ocupado', adiar: true })
  })

  it('exibida, fica 30 dias em silêncio (mesmo a oferta sendo fechada, ignorada ou recusada)', () => {
    const vista = comExibicao({ ...HISTORICO_VAZIO }, ID_OFERTA_UNICA, AGORA - 10 * DIA)
    expect(vista.ofertaUnicaEm).toBe(AGORA - 10 * DIA)
    // O histórico das outras ofertas poda a 8 dias; o da oferta única guarda os 30.
    const d = decidirOferta(entrada({ historico: { ...vista, exibicoes: {}, ultimaExibicao: null } }))
    expect(d).toMatchObject({ mostrar: false, motivo: 'silencio_de_30_dias' })
    const depois = decidirOferta(
      entrada({
        agora: AGORA + (SILENCIO_DA_OFERTA_UNICA_DIAS - 10) * DIA,
        historico: { ...vista, exibicoes: {}, ultimaExibicao: null },
        sessao: { inicio: AGORA - 3 * INICIO_SEM_OFERTA_MS, promocionais: 0 },
      }),
    )
    expect(depois.mostrar).toBe(true)
  })

  it('aceita (foi ver os planos), o "não mostrar" a cala para sempre', () => {
    const h = { ...HISTORICO_VAZIO, naoMostrar: [ID_OFERTA_UNICA] }
    expect(decidirOferta(entrada({ agora: AGORA + 400 * DIA, historico: h }))).toMatchObject({
      mostrar: false,
      motivo: 'nao_mostrar',
    })
  })

  it('só uma por sessão de uso, e nenhuma nos primeiros minutos', () => {
    expect(decidirOferta(entrada({ sessao: { inicio: AGORA - 60_000, promocionais: 0 } }))).toMatchObject({
      mostrar: false,
      motivo: 'inicio_da_sessao',
    })
    expect(
      decidirOferta(entrada({ sessao: { inicio: AGORA - 10 * INICIO_SEM_OFERTA_MS, promocionais: 1 } })),
    ).toMatchObject({ mostrar: false, motivo: 'teto_da_sessao' })
  })

  it('outros momentos promocionais não ganham a oferta única', () => {
    expect(decidirOferta(entrada({ momento: 'conquista' })).mostrar).toBe(false)
    expect(decidirOferta(entrada({ momento: 'modelo_premium' })).mostrar).toBe(false)
  })

  it('o histórico antigo (sem o campo novo) continua legível', () => {
    expect(
      normalizarHistorico({ exibicoes: {}, dispensas: {}, naoMostrar: [], ultimaExibicao: null }).ofertaUnicaEm,
    ).toBeNull()
    expect(normalizarHistorico({ ofertaUnicaEm: 123 }).ofertaUnicaEm).toBe(123)
  })
})

describe('a sessão boa é resultado, nunca tempo', () => {
  it('rodada: 80% de acerto em pelo menos 5 itens', () => {
    const itens = (certos: number, total: number) => Array.from({ length: total }, (_, i) => ({ correct: i < certos }))
    expect(rodadaFoiBoa(itens(4, 5))).toBe(true)
    expect(rodadaFoiBoa(itens(3, 5))).toBe(false)
    expect(rodadaFoiBoa(itens(2, 2))).toBe(false)
  })

  it('captura: volume de palavras', () => {
    expect(capturaFoiBoa(PALAVRAS_DA_SESSAO_BOA)).toBe(true)
    expect(capturaFoiBoa(PALAVRAS_DA_SESSAO_BOA - 1)).toBe(false)
    expect(capturaFoiBoa(Number.NaN)).toBe(false)
  })
})

describe('o texto da oferta (copy-br-etica)', () => {
  const PROIBIDAS = [
    'só hoje',
    'últim',
    'corra',
    'não perca',
    'expira',
    'vai perder',
    'agora ou nunca',
    'oferta limitada',
  ]

  it.each([true, false])('sem urgência, culpa nem medo de perder (com minutos ao vivo: %s)', (comMinutos) => {
    const g = gatilhoDaOfertaUnica(comMinutos)
    const todo = `${g.titulo} ${g.texto} ${g.cta}`.toLowerCase()
    for (const p of PROIBIDAS) expect(todo, p).not.toContain(p)
    expect(g.texto).toContain('Cancele quando quiser')
    expect(g.componente).toBe('banner')
  })

  it('sem os minutos ao vivo a frase não promete um "sem limite" que o Grátis já tem', () => {
    expect(gatilhoDaOfertaUnica(false).texto).not.toMatch(/sem limite|não tem limite/)
    expect(gatilhoDaOfertaUnica(true).texto).toMatch(/não tem limite/)
  })

  it('nada de duração, tempo de tela ou presença na regra', () => {
    const g = gatilhoDaOfertaUnica(true)
    expect(g.planos).toEqual(['free'])
  })
})
