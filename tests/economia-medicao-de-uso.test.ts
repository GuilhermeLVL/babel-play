/**
 * A MEDIÇÃO DE USO, LADO PURO (openspec `economia-de-uso`, 1.1; `src/core/economia/medicaoDeUso.ts`): o relato só aceita números e
 * a data; a leitura só devolve números e datas de UM bloco fixo de 28 dias; grupos com menos de 5 pessoas são suprimidos, com
 * supressão complementar e arredondamento a 5; perfil protegido só na contagem total. Cada ataque da revisão de privacidade
 * (diferença entre janelas, margens entre dimensões, resumo com dia suprimido) tem um teste.
 */
import { describe, expect, it } from 'vitest'

import {
  agregadoPublicavel,
  arredondar,
  blocoDoDia,
  blocoFechado,
  celulasDoRelato,
  DIAS_DO_BLOCO,
  diasDoBloco,
  faixaDaFranquia,
  faixaDeMinutos,
  type LinhaContada,
  MINIMO_DO_GRUPO,
  percentilDasFaixas,
  publicarGrupo,
  ultimoBlocoFechado,
  validarRelatoDoDia,
} from '../src/core/economia/medicaoDeUso'

const HOJE = '2026-11-28'
const relato = { v: 1, dia: '2026-11-27', minutosAoVivo: 42, aparelhoSemIaLocal: false }

describe('o relato do dia', () => {
  it('aceita o contrato exato e arredonda os minutos', () => {
    expect(validarRelatoDoDia({ ...relato, minutosAoVivo: 41.6 }, HOJE)).toEqual({ ...relato, minutosAoVivo: 42 })
  })

  it('recusa qualquer campo a mais: nenhum texto entra por aqui', () => {
    for (const extra of [{ texto: 'oi' }, { idioma: 'en' }, { video: 'abc' }, { userId: 'u1' }]) {
      expect(validarRelatoDoDia({ ...relato, ...extra }, HOJE), JSON.stringify(extra)).toBeNull()
    }
  })

  it('recusa tipo errado, versão errada e dia fora da janela', () => {
    expect(validarRelatoDoDia({ ...relato, v: 2 }, HOJE)).toBeNull()
    expect(validarRelatoDoDia({ ...relato, minutosAoVivo: '42' }, HOJE)).toBeNull()
    expect(validarRelatoDoDia({ ...relato, minutosAoVivo: -1 }, HOJE)).toBeNull()
    expect(validarRelatoDoDia({ ...relato, aparelhoSemIaLocal: 'sim' }, HOJE)).toBeNull()
    expect(validarRelatoDoDia({ ...relato, dia: '2026-11-25' }, HOJE)).toBeNull()
    expect(validarRelatoDoDia({ ...relato, dia: '2026-11-30' }, HOJE)).toBeNull()
    expect(validarRelatoDoDia({ ...relato, dia: '2026-02-30' }, HOJE)).toBeNull()
    expect(validarRelatoDoDia([relato], HOJE)).toBeNull()
    expect(validarRelatoDoDia(null, HOJE)).toBeNull()
  })

  it('aceita de anteontem a amanhã (fuso de +14 h) e grampeia o relógio pulado em 24 h', () => {
    expect(validarRelatoDoDia({ ...relato, dia: '2026-11-26' }, HOJE)).not.toBeNull()
    expect(validarRelatoDoDia({ ...relato, dia: '2026-11-29' }, HOJE)).not.toBeNull()
    expect(validarRelatoDoDia({ ...relato, minutosAoVivo: 5_000 }, HOJE)?.minutosAoVivo).toBe(1_440)
  })
})

describe('células e faixas', () => {
  it('faixas de minutos e da franquia', () => {
    expect([0, 9, 10, 39, 40, 179, 180, 900].map(faixaDeMinutos)).toEqual([
      '0-10',
      '0-10',
      '10-20',
      '20-40',
      '40-60',
      '120-180',
      '180+',
      '180+',
    ])
    expect(faixaDaFranquia(10, null)).toBe('sem_franquia')
    expect(faixaDaFranquia(10, 0)).toBe('sem_franquia')
    expect(faixaDaFranquia(79, 100)).toBe('abaixo_de_80')
    expect(faixaDaFranquia(80, 100)).toBe('de_80_a_99')
    expect(faixaDaFranquia(100, 100)).toBe('esgotada')
  })

  it('perfil protegido soma SÓ na contagem total, nunca nas faixas', () => {
    expect(celulasDoRelato(relato as never, { segmento: 'protegido', franquia: 'esgotada' })).toEqual([
      { dimensao: 'total', valor: 'protegido' },
    ])
    expect(
      celulasDoRelato({ minutosAoVivo: 200, aparelhoSemIaLocal: true }, { segmento: 'adulto', franquia: 'esgotada' }),
    ).toEqual([
      { dimensao: 'total', valor: 'adulto' },
      { dimensao: 'minutos', valor: 'sem_ia_local:180+' },
      { dimensao: 'franquia', valor: 'sem_ia_local:esgotada' },
    ])
  })
})

/** Uma pessoa-dia adulta com a faixa de minutos e a da franquia, como `celulasDoRelato` grava. */
function pessoas(
  dia: string,
  n: number,
  aparelho: 'com_ia_local' | 'sem_ia_local',
  minutos: string,
  franquia = 'sem_franquia',
) {
  return [
    { dia, dimensao: 'total', valor: 'adulto', pessoas: n },
    { dia, dimensao: 'minutos', valor: `${aparelho}:${minutos}`, pessoas: n },
    { dia, dimensao: 'franquia', valor: `${aparelho}:${franquia}`, pessoas: n },
  ] satisfies LinhaContada[]
}

const B0 = diasDoBloco(0)
const dentro = (i: number) => new Date(Date.parse(`${B0.de}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)

describe('blocos fixos (ataque: diferença entre janelas)', () => {
  it('blocos de 28 dias alinhados, que não se sobrepõem', () => {
    expect(DIAS_DO_BLOCO).toBe(28)
    expect(B0).toEqual({ de: '2026-11-30', ate: '2026-12-27' })
    expect(diasDoBloco(1).de).toBe('2026-12-28')
    expect(blocoDoDia('2026-12-27')).toBe(0)
    expect(blocoDoDia('2026-12-28')).toBe(1)
  })

  it('só bloco fechado (e passado o prazo do relato atrasado) é publicável; o corrente nunca', () => {
    expect(blocoFechado(0, '2026-12-27')).toBe(false)
    expect(blocoFechado(0, '2026-12-30')).toBe(false)
    expect(blocoFechado(0, '2026-12-31')).toBe(true)
    expect(blocoFechado(-1, '2027-06-01')).toBe(false)
    expect(blocoFechado(1.5, '2027-06-01')).toBe(false)
    expect(ultimoBlocoFechado('2026-12-15')).toBeNull()
    expect(ultimoBlocoFechado('2027-01-20')).toBe(0)
    expect(ultimoBlocoFechado('2027-01-28')).toBe(1)
  })

  it('a leitura não tem detalhe por dia nem campo de janela livre', () => {
    const a = agregadoPublicavel({ bloco: 0, linhas: pessoas(dentro(3), 40, 'com_ia_local', '20-40'), gasto: [] })
    expect(Object.keys(a).sort()).toEqual(
      [
        'aparelho',
        'arredondamento',
        'ate',
        'bloco',
        'de',
        'franquiaSemIaLocal',
        'gastoPorCategoria',
        'minimoDoGrupo',
        'minutos',
        'resumo',
        'total',
        'v',
      ].sort(),
    )
    // linha fora do bloco não entra
    const fora = agregadoPublicavel({
      bloco: 0,
      linhas: pessoas(diasDoBloco(1).de, 40, 'com_ia_local', '20-40'),
      gasto: [],
    })
    expect(fora.total.adulto).toBe(0)
  })
})

describe('publicação de um grupo', () => {
  it('1 a 4 vira null, uma só suprimida leva a menor das outras, e o resto é arredondado a 5', () => {
    expect(publicarGrupo({ a: 0, b: 7, c: 9 })).toEqual({ a: 0, b: 5, c: 10 })
    expect(publicarGrupo({ a: 3, b: 7, c: 9 })).toEqual({ a: null, b: null, c: 10 })
    expect(publicarGrupo({ a: 3, b: 2, c: 9 })).toEqual({ a: null, b: null, c: 10 })
    expect([0, 2, 3, 7, 8, 12, 13].map(arredondar)).toEqual([0, 0, 5, 5, 10, 10, 15])
    expect(MINIMO_DO_GRUPO).toBe(5)
  })

  it('bloco com menos de 5 adultos: só os totais, e suprimidos', () => {
    const linhas = [
      ...pessoas(dentro(1), 4, 'com_ia_local', '20-40'),
      { dia: dentro(1), dimensao: 'total', valor: 'protegido', pessoas: 3 },
    ]
    const a = agregadoPublicavel({ bloco: 0, linhas, gasto: [] })
    expect(a.total).toEqual({ adulto: null, protegido: null })
    expect([a.minutos, a.aparelho, a.franquiaSemIaLocal]).toEqual([null, null, null])
    expect(a.resumo.minutosP50).toBeNull()
  })
})

describe('ataque: margens entre dimensões', () => {
  /*
   * O cenário da revisão: com_ia 0-10 = 10, com_ia 10-20 = 3, sem_ia 0-10 = 5, sem_ia 180+ = 1. Antes, a franquia por aparelho
   * (com = 13, sem = 6) publicava as margens dos minutos por aparelho, e 6 − 5 revelava a única pessoa sem IA local acima de 180.
   */
  const linhas = [
    ...pessoas(dentro(2), 10, 'com_ia_local', '0-10'),
    ...pessoas(dentro(2), 3, 'com_ia_local', '10-20'),
    ...pessoas(dentro(2), 5, 'sem_ia_local', '0-10', 'abaixo_de_80'),
    ...pessoas(dentro(2), 1, 'sem_ia_local', '180+', 'esgotada'),
  ]
  const a = agregadoPublicavel({ bloco: 0, linhas, gasto: [] })

  it('os minutos não são divididos por aparelho, e as células pequenas saem null', () => {
    expect(Object.keys(a.minutos ?? {})).not.toContain('sem_ia_local:180+')
    expect(a.minutos?.['180+']).toBeNull()
    expect(a.minutos?.['10-20']).toBeNull()
    expect(a.franquiaSemIaLocal?.esgotada).toBeNull()
  })

  it('nenhuma combinação das margens publicadas fixa a pessoa acima de 180 min', () => {
    // Todas as tabelas brutas compatíveis com o publicado: cada número n vem de [n − 2, n + 2], cada null de 1 a 4.
    const faixa = (n: number | null | undefined) =>
      n === null || n === undefined ? [1, 2, 3, 4] : [n - 2, n - 1, n, n + 1, n + 2].filter((x) => x >= 0)
    const possiveis = new Set<number>()
    const m = a.minutos!
    for (const x0 of faixa(m['0-10']))
      for (const x1 of faixa(m['10-20']))
        for (const x180 of faixa(m['180+'])) {
          const total = x0 + x1 + x180
          if (!faixa(a.total.adulto).includes(total)) continue
          for (const sem of faixa(a.aparelho!.sem_ia_local)) {
            if (!faixa(a.aparelho!.com_ia_local).includes(total - sem)) continue
            for (const esg of faixa(a.franquiaSemIaLocal!.esgotada))
              for (const abx of faixa(a.franquiaSemIaLocal!.abaixo_de_80)) if (esg + abx === sem) possiveis.add(x180)
          }
        }
    expect(possiveis.size).toBeGreaterThan(1)
  })
})

describe('ataque: resumo com dia suprimido', () => {
  it('o resumo é feito só com o publicado: os mesmos números, nenhum a mais', () => {
    const linhas = [
      ...pessoas(dentro(0), 50, 'com_ia_local', '10-20'),
      ...pessoas(dentro(1), 37, 'com_ia_local', '40-60'),
      ...pessoas(dentro(1), 7, 'sem_ia_local', '90-120', 'abaixo_de_80'),
      ...pessoas(dentro(2), 3, 'sem_ia_local', '180+', 'esgotada'),
      { dia: dentro(2), dimensao: 'total', valor: 'protegido', pessoas: 2 },
    ]
    const a = agregadoPublicavel({ bloco: 0, linhas, gasto: [] })
    const r = a.resumo
    expect(r.pessoasDiaAdultas).toBe(a.total.adulto)
    expect(r.pessoasDiaAdultas).toBe(95) // 97 arredondado
    expect(r.pessoasDiaProtegidas).toBeNull()
    expect(r.fracaoSemIaLocal).toBe(Math.round(((a.aparelho!.sem_ia_local as number) / 95) * 10_000) / 10_000)
    // 3 pessoas esgotaram: sai o limite superior 5/95, nunca o 3.
    expect(r.fracaoSemIaLocalComFranquiaEsgotada).toBe(Math.round((5 / 95) * 10_000) / 10_000)
    expect(r.limitesSuperiores).toEqual(
      expect.arrayContaining(['fracaoAcimaDoTeto', 'fracaoSemIaLocalComFranquiaEsgotada']),
    )
    expect(r.minutosP50).toBeGreaterThanOrEqual(10)
  })

  it('percentil das faixas interpola dentro da faixa', () => {
    expect(percentilDasFaixas({ '0-10': 10, '10-20': 10 }, 0.5)).toBe(10)
    expect(percentilDasFaixas({ '0-10': 0, '10-20': 10 }, 0.5)).toBe(15)
    expect(percentilDasFaixas({ '180+': 4 }, 0.9)).toBe(180)
    expect(percentilDasFaixas({}, 0.5)).toBeNull()
  })
})

/** Toda folha do objeto. */
function folhas(v: unknown, caminho = '$'): Array<[string, unknown]> {
  if (Array.isArray(v)) return v.flatMap((x, i) => folhas(x, `${caminho}[${i}]`))
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => folhas(x, `${caminho}.${k}`))
  return [[caminho, v]]
}

describe('o payload da leitura: só números e datas', () => {
  it('nenhum texto, idioma ou identificador sai, com dados e gasto', () => {
    const linhas = [
      ...pessoas(dentro(5), 50, 'com_ia_local', '10-20'),
      ...pessoas(dentro(6), 12, 'sem_ia_local', '180+', 'esgotada'),
      { dia: dentro(6), dimensao: 'total', valor: 'protegido', pessoas: 9 },
      // linha estranha (dimensão inventada) é ignorada, não vaza
      { dia: dentro(6), dimensao: 'texto', valor: 'oi mundo', pessoas: 99 },
    ]
    const gasto = [
      { dia: dentro(6), categoria: 'nuance', microUsd: 1234, chamadas: 3, unidades: 900 },
      { dia: dentro(6), categoria: 'inventada', microUsd: 1, chamadas: 1, unidades: 1 },
      { dia: diasDoBloco(1).de, categoria: 'nuance', microUsd: 5, chamadas: 1, unidades: 1 },
    ]
    const a = agregadoPublicavel({ bloco: 0, linhas, gasto })
    const DATA = /^\d{4}-\d{2}-\d{2}$/
    const CAMPOS_DO_RESUMO = new Set(Object.keys(a.resumo))
    for (const [caminho, x] of folhas(a)) {
      const ok =
        x === null ||
        typeof x === 'number' ||
        (typeof x === 'string' && (DATA.test(x) || (caminho.includes('limitesSuperiores') && CAMPOS_DO_RESUMO.has(x))))
      expect(ok, `${caminho} = ${JSON.stringify(x)}`).toBe(true)
    }
    expect(JSON.stringify(a)).not.toContain('oi mundo')
    expect(Object.keys(a.gastoPorCategoria)).toEqual(['rapida', 'nuance', 'polimento', 'voz', 'stt'])
    expect(a.gastoPorCategoria.nuance).toEqual({ microUsd: 1234, chamadas: 3, unidades: 900 })
    expect(a.total.protegido).toBe(10)
  })
})
