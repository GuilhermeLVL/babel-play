import { describe, expect, it } from 'vitest'

import {
  jogoGravaNaAgenda,
  lerEfeitos,
  podeGravarHoje,
  reconhecimentoQueGravava,
  RECORDACAO_LIVRE,
  registrarEfeito,
  semLapsoPorTempo,
} from '../src/core/minigames/agendaDoJogo'
import { ALVO_ADAPTATIVO, faixaAuto } from '../src/core/minigames/autoDificuldade'
import type { FaixaDificuldade } from '../src/core/minigames/composicao'

describe('jogo x memória (flag jogos_do_aluno_v2)', () => {
  it('com a flag desligada nada muda: todo jogo que gravava segue gravando', () => {
    for (const id of ['memory', 'wordsearch', 'blitz', 'termo'] as const)
      expect(jogoGravaNaAgenda(id, false)).toBe(true)
    for (const id of ['scramble', 'karaoke', 'escuta', 'ditado'] as const)
      expect(jogoGravaNaAgenda(id, false)).toBe(false)
  })
  it('ligada, reconhecer não grava e recordar grava', () => {
    expect(jogoGravaNaAgenda('termo', true)).toBe(true)
    for (const id of ['memory', 'wordsearch', 'blitz'] as const) expect(jogoGravaNaAgenda(id, true)).toBe(false)
    expect(reconhecimentoQueGravava().sort()).toEqual([
      'bao',
      'blitz',
      'corredor',
      'karuta',
      'koffer',
      'memory',
      'shiritori',
      'taboo',
      'vitendawili',
      'wordsearch',
    ])
    expect([...RECORDACAO_LIVRE].sort()).toEqual(['choseong', 'tenis', 'termo'])
  })
  it('erro sob relógio num jogo de reconhecimento não vira lapso', () => {
    expect(semLapsoPorTempo('blitz', false, true)).toBe(true)
    expect(semLapsoPorTempo('blitz', true, true)).toBe(false)
    expect(semLapsoPorTempo('termo', false, true)).toBe(false)
  })
  it('um efeito por palavra por dia', () => {
    let e = lerEfeitos(null)
    expect(podeGravarHoje(e, '2026-11-29', 'c1')).toBe(true)
    e = registrarEfeito(e, '2026-11-29', 'c1')
    expect(podeGravarHoje(e, '2026-11-29', 'c1')).toBe(false)
    expect(podeGravarHoje(e, '2026-11-29', 'c2')).toBe(true)
    expect(podeGravarHoje(e, '2026-11-30', 'c1')).toBe(true) // outro dia zera
    expect(registrarEfeito(e, '2026-11-30', 'c1').ids).toEqual(['c1'])
  })
  it('lê dado estragado como vazio', () => {
    expect(lerEfeitos({ dia: 'ontem', ids: [] })).toBeNull()
    expect(lerEfeitos({ dia: '2026-11-29', ids: [1, 'a'] })).toEqual({ dia: '2026-11-29', ids: ['a'] })
  })
})

describe('dificuldade adaptativa (alvo 85%)', () => {
  it('sem alvo explícito é a régua de sempre (70 a 90)', () => {
    expect(faixaAuto({ ultimasPrecisoes: [78, 78, 78], faixaAtual: 'medio' }).faixa).toBe('medio')
  })
  it('com o alvo adaptativo, 78% já desce e 92% sobe', () => {
    expect(faixaAuto({ ultimasPrecisoes: [78, 78, 78], faixaAtual: 'medio', alvo: ALVO_ADAPTATIVO }).faixa).toBe(
      'facil',
    )
    expect(faixaAuto({ ultimasPrecisoes: [92, 92, 92], faixaAtual: 'medio', alvo: ALVO_ADAPTATIVO }).faixa).toBe(
      'dificil',
    )
  })
  it('um aluno sintético fica perto do alvo depois de se acomodar', () => {
    // acerto esperado por faixa para um aluno de habilidade fixa: fácil 97, médio 86, difícil 64
    const acerto: Record<FaixaDificuldade, number> = { facil: 97, medio: 86, dificil: 64 }
    let faixa: FaixaDificuldade = 'facil'
    const hist: number[] = []
    const vistos: number[] = []
    for (let r = 0; r < 30; r++) {
      hist.push(acerto[faixa])
      faixa = faixaAuto({ ultimasPrecisoes: hist, faixaAtual: faixa, alvo: ALVO_ADAPTATIVO }).faixa
      if (r >= 8) vistos.push(acerto[faixa])
    }
    const media = vistos.reduce((a, b) => a + b, 0) / vistos.length
    expect(media).toBeGreaterThanOrEqual(80)
    expect(media).toBeLessThanOrEqual(90)
  })
})
