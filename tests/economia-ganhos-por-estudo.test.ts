/**
 * OS GANHOS POR ESTUDO (openspec `economia-de-uso`, 2.7), a regra pura e a VARREDURA "nada lê duração":
 * meta +30, rodada com 80% ou mais +10 (até 4), cada 20 revisões certas +5 (até 4), teto de 60 por dia, idempotente por id.
 * Nenhum ganho, missão ou recompensa depende de duração, tempo de tela ou presença (Decreto 12.880/2026, art. 9º).
 */
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import {
  aplicarTetoDoDia,
  ganhosMerecidos,
  idDaMeta,
  idDaRodada,
  idDasRevisoes,
  PRECISAO_DA_RODADA,
  proximoGanho,
  RESPOSTAS_MINIMAS_DA_RODADA,
  rodadasBoasDoDia,
} from '../src/core/economia/ganhosPorEstudo'
import { feitosDoDia, type LinhaDeRodada, metaConcluida, missoesComProgresso, missoesDoDia } from '../src/core/missoes'
import { MINUTOS_AO_VIVO } from '../src/core/planos'

const FUSO = 'America/Sao_Paulo'
const DIA = '2026-11-28'
const meioDia = Date.UTC(2026, 10, 28, 15, 0)

/** Uma rodada de jogo com `certas` acertos e `erradas` erros, começando em `em`. */
function rodada(roundId: string, certas: number, erradas = 0, em = meioDia): LinhaDeRodada[] {
  return [
    ...Array.from({ length: certas }, (_, i) => ({ exerciseKind: 'blitz', roundId, correct: 1, createdAt: em + i })),
    ...Array.from({ length: erradas }, (_, i) => ({
      exerciseKind: 'blitz',
      roundId,
      correct: 0,
      createdAt: em + certas + i,
    })),
  ]
}

describe('rodadas com 80% ou mais', () => {
  it('conta a rodada com 80% de acerto e recusa a de 79%, a de poucas respostas e a de outro dia', () => {
    const linhas = [
      ...rodada('r80', 8, 2), // 80%
      ...rodada('r79', 79, 21), // 79%
      ...rodada('r-curta', RESPOSTAS_MINIMAS_DA_RODADA - 1), // 100%, mas só 2 respostas
      ...rodada('r-ontem', 10, 0, meioDia - 24 * 3_600_000),
    ]
    expect(PRECISAO_DA_RODADA).toBe(0.8)
    expect(rodadasBoasDoDia(DIA, FUSO, linhas)).toEqual(['r80'])
  })

  it('a rodada conta no dia em que COMEÇOU (a que cruza a meia-noite fica no dia do início)', () => {
    const inicio = Date.UTC(2026, 10, 29, 2, 59) // 23:59 de 28/11 em SP
    const linhas = [...rodada('r-virada', 10, 0, inicio)]
    expect(rodadasBoasDoDia('2026-11-28', FUSO, linhas)).toEqual(['r-virada'])
    expect(rodadasBoasDoDia('2026-11-29', FUSO, linhas)).toEqual([])
  })
})

describe('o que o dia merece e o teto de 60', () => {
  /** Todas as missões do dia fechadas, para a meta contar. */
  function fontesComMeta() {
    const missoes = missoesDoDia(DIA, { jogosJogados: [] })
    const revisoes = Array.from({ length: 30 }, (_, i) => meioDia + i)
    const palavrasSalvas = Array.from({ length: 6 }, (_, i) => meioDia + i)
    const rodadas = [...rodada('m-a', 10), ...rodada('m-b', 10).map((l) => ({ ...l, exerciseKind: 'termo' }))]
    expect(missoes).toHaveLength(3)
    return { revisoes, palavrasSalvas, rodadas }
  }

  it('meta (+30) + 4 rodadas (+40) + 40 revisões (+10) merecem 80, e o teto deixa 60', () => {
    const f = fontesComMeta()
    const extras = [1, 2, 3, 4].flatMap((i) => rodada(`x${i}`, 10))
    const { ganhos, progresso } = ganhosMerecidos({
      dia: DIA,
      fuso: FUSO,
      fontes: { ...f, rodadas: [...f.rodadas, ...extras] },
      revisoesCertasNoDia: 40,
    })
    expect(progresso.metaConcluida).toBe(true)
    expect(ganhos.map((g) => g.tipo)).toEqual(['meta', 'rodada', 'rodada', 'rodada', 'rodada', 'revisoes', 'revisoes'])
    expect(ganhos.reduce((s, g) => s + g.minutos, 0)).toBe(30 + 40 + 10)
    const { aCreditar, saldoMin } = aplicarTetoDoDia(ganhos, [])
    expect(saldoMin).toBe(MINUTOS_AO_VIVO.ganhoTetoDiaMin)
    expect(aCreditar.reduce((s, g) => s + g.minutos, 0)).toBe(60)
    // a meta e três rodadas cabem; a quarta rodada e as revisões ficam de fora
    expect(aCreditar.map((g) => g.ganhoId)).toEqual([
      idDaMeta(DIA),
      idDaRodada('m-a'),
      idDaRodada('m-b'),
      idDaRodada('x1'),
    ])
  })

  it('as revisões rendem +5 a cada 20 certas, no máximo 4 vezes', () => {
    const vazio = { revisoes: [], palavrasSalvas: [], rodadas: [] }
    const g = (n: number) =>
      ganhosMerecidos({ dia: DIA, fuso: FUSO, fontes: vazio, revisoesCertasNoDia: n }).ganhos.map((x) => x.ganhoId)
    expect(g(19)).toEqual([])
    expect(g(20)).toEqual([idDasRevisoes(DIA, 1)])
    expect(g(59)).toEqual([idDasRevisoes(DIA, 1), idDasRevisoes(DIA, 2)])
    expect(g(1000)).toHaveLength(MINUTOS_AO_VIVO.ganhos.revisoes20.vezesDia)
  })

  it('só 4 rodadas por dia', () => {
    const vazio = { revisoes: [], palavrasSalvas: [] }
    const rodadas = [1, 2, 3, 4, 5, 6].flatMap((i) => rodada(`q${i}`, 10, 0, meioDia + i * 60_000))
    const { ganhos } = ganhosMerecidos({ dia: DIA, fuso: FUSO, fontes: { ...vazio, rodadas }, revisoesCertasNoDia: 0 })
    expect(ganhos.filter((x) => x.tipo === 'rodada')).toHaveLength(4)
  })

  it('o reenvio não credita de novo: o que já está no razão sai da lista e conta para o teto', () => {
    const vazio = { revisoes: [], palavrasSalvas: [] }
    const rodadas = [1, 2, 3].flatMap((i) => rodada(`k${i}`, 10, 0, meioDia + i * 60_000))
    const { ganhos } = ganhosMerecidos({ dia: DIA, fuso: FUSO, fontes: { ...vazio, rodadas }, revisoesCertasNoDia: 0 })
    const primeiro = aplicarTetoDoDia(ganhos, [])
    expect(primeiro.aCreditar).toHaveLength(3)
    const segundo = aplicarTetoDoDia(ganhos, primeiro.aCreditar)
    expect(segundo.aCreditar).toEqual([])
    expect(segundo.saldoMin).toBe(30)
  })

  it('o que sobra do teto vira crédito parcial, nunca passa de 60', () => {
    const jaCreditados = [{ ganhoId: 'meta:x', minutos: 55 }]
    const r = aplicarTetoDoDia([{ ganhoId: 'rodada:z', tipo: 'rodada', minutos: 10 }], jaCreditados)
    expect(r.aCreditar).toEqual([{ ganhoId: 'rodada:z', tipo: 'rodada', minutos: 5 }])
    expect(r.saldoMin).toBe(60)
  })
})

describe('o que falta para o próximo ganho', () => {
  const p = { metaConcluida: false, missoesFechadas: 1, missoesTotal: 3, rodadasBoas: 0, revisoesCertas: 0 }
  it('a meta primeiro, depois a rodada, depois as revisões, e nada quando o dia fechou', () => {
    expect(proximoGanho(p, 0)).toEqual({ tipo: 'meta', faltam: 2 })
    expect(proximoGanho({ ...p, metaConcluida: true }, 30)).toEqual({ tipo: 'rodada', faltam: 1 })
    expect(proximoGanho({ ...p, metaConcluida: true, rodadasBoas: 4, revisoesCertas: 25 }, 40)).toEqual({
      tipo: 'revisoes',
      faltam: 15,
    })
    expect(proximoGanho(p, 60)).toBeNull()
  })
})

describe('VARREDURA: nada lê duração, tempo de tela nem presença', () => {
  /* Os nomes de campo e de função que medem tempo de uso. `createdAt` (o carimbo de QUANDO o resultado aconteceu, que decide só o
     dia) e `inicioDaRodada` (a hora de início) não são duração: decidem em que dia o resultado cai. */
  const PROIBIDO =
    /duracao|duration|durMs|tempoDeTela|tempoEmTela|screenTime|tStartMs|tEndMs|minutosAoVivo|usadoMs|presenca|presença|diasDePresenca|segundosDeAudio/i

  const semComentarios = (fonte: string) => fonte.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1')

  it.each([
    'src/core/economia/ganhosPorEstudo.ts',
    'server/lib/ganhosDeMinutos.ts',
    'server/db/repositories/ganhosDeMinutos.ts',
  ])('%s não lê nenhuma medida de tempo', (arquivo) => {
    const codigo = semComentarios(readFileSync(arquivo, 'utf8'))
    expect(PROIBIDO.exec(codigo)?.[0] ?? null, arquivo).toBeNull()
  })

  it('a tabela do razão não tem coluna de duração nem de presença', () => {
    const schema = readFileSync('server/db/schema.ts', 'utf8')
    const bloco = schema.slice(
      schema.indexOf('export const ganhosDeMinutos'),
      schema.indexOf('index(', schema.indexOf('export const ganhosDeMinutos')),
    )
    expect(PROIBIDO.exec(semComentarios(bloco))?.[0] ?? null).toBeNull()
    expect(bloco).toContain("minutos: bigint('minutos'")
  })

  it('as funções da meta e das missões que o ganho usa também não leem duração (o texto delas, compilado)', () => {
    for (const f of [feitosDoDia, missoesComProgresso, metaConcluida, missoesDoDia]) {
      expect(PROIBIDO.exec(semComentarios(String(f)))?.[0] ?? null, f.name).toBeNull()
    }
  })

  it('as regras de ganho de `MINUTOS_AO_VIVO` falam de resultado (meta, rodada, revisões), não de tempo', () => {
    expect(Object.keys(MINUTOS_AO_VIVO.ganhos).sort()).toEqual(['metaDoDia', 'revisoes20', 'rodada80'])
  })
})
