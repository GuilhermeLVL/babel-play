/**
 * A MEDIÇÃO DE USO, LADO PURO (openspec `economia-de-uso`, 1.1; `src/core/economia/medicaoDeUso.ts`): o relato só aceita números e
 * a data; a leitura só devolve números e datas; grupos com menos de 5 pessoas são suprimidos; perfil protegido só na contagem total.
 */
import { describe, expect, it } from 'vitest'

import {
  agregadoPublicavel,
  celulasDoRelato,
  faixaDaFranquia,
  faixaDeMinutos,
  type LinhaContada,
  MINIMO_DO_GRUPO,
  percentilDasFaixas,
  type ResumoDaJanela,
  suprimir,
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

/** N pessoas adultas no dia, com a faixa de minutos e a da franquia dadas. */
function adultos(dia: string, n: number, minutos: string, franquia = 'com_ia_local:sem_franquia'): LinhaContada[] {
  return [
    { dia, dimensao: 'total', valor: 'adulto', pessoas: n },
    { dia, dimensao: 'minutos', valor: minutos, pessoas: n },
    { dia, dimensao: 'franquia', valor: franquia, pessoas: n },
  ]
}

describe('supressão de grupos com menos de 5', () => {
  it('célula de 1 a 4 vira null, zero fica zero; uma só suprimida leva a menor das outras junto', () => {
    expect(suprimir({ a: 0, b: 7, c: 9 })).toEqual({ a: 0, b: 7, c: 9 })
    expect(suprimir({ a: 3, b: 7, c: 9 })).toEqual({ a: null, b: null, c: 9 })
    expect(suprimir({ a: 3, b: 2, c: 9 })).toEqual({ a: null, b: null, c: 9 })
    expect(MINIMO_DO_GRUPO).toBe(5)
  })

  it('dia com menos de 5 adultos sai inteiro suprimido; protegido pequeno também', () => {
    const linhas = [
      ...adultos('2026-11-27', 4, 'com_ia_local:20-40'),
      { dia: '2026-11-27', dimensao: 'total', valor: 'protegido', pessoas: 3 },
    ]
    const a = agregadoPublicavel({ de: '2026-11-01', ate: '2026-11-28', linhas, gasto: [] })
    expect(a.dias).toEqual([
      { dia: '2026-11-27', total: { adulto: null, protegido: null }, minutos: null, franquia: null },
    ])
    expect(a.resumo.pessoasDiaAdultas).toBeNull()
    expect(a.resumo.minutosP50).toBeNull()
  })

  it('dia com adultos suficientes: a faixa pequena e a complementar saem null, o resto aparece', () => {
    const linhas = [
      ...adultos('2026-11-27', 20, 'com_ia_local:20-40'),
      ...adultos('2026-11-27', 8, 'com_ia_local:40-60'),
      ...adultos('2026-11-27', 2, 'sem_ia_local:180+', 'sem_ia_local:esgotada'),
    ]
    const d = agregadoPublicavel({ de: '2026-11-27', ate: '2026-11-27', linhas, gasto: [] }).dias[0]
    expect(d.total.adulto).toBe(30)
    expect(d.minutos?.['com_ia_local:20-40']).toBe(20)
    expect(d.minutos?.['sem_ia_local:180+']).toBeNull()
    expect(d.minutos?.['com_ia_local:40-60']).toBeNull() // complementar: senão 30 − 20 − 8 revelaria os 2
    expect(d.minutos?.['com_ia_local:0-10']).toBe(0)
  })

  it('o resumo da janela: percentis do grupo e fração pequena como limite superior', () => {
    const linhas = [
      ...adultos('2026-11-26', 50, 'com_ia_local:10-20'),
      ...adultos('2026-11-27', 40, 'com_ia_local:40-60'),
      ...adultos('2026-11-27', 7, 'sem_ia_local:90-120', 'sem_ia_local:abaixo_de_80'),
      ...adultos('2026-11-27', 3, 'sem_ia_local:180+', 'sem_ia_local:esgotada'),
    ]
    const r: ResumoDaJanela = agregadoPublicavel({ de: '2026-11-01', ate: '2026-11-28', linhas, gasto: [] }).resumo
    expect(r.pessoasDiaAdultas).toBe(100)
    expect(r.minutosP50).toBe(20)
    expect(r.minutosP90).toBeGreaterThanOrEqual(40)
    expect(r.fracaoSemIaLocal).toBe(0.1)
    // 3 pessoas esgotaram: sai o limite superior 5/100, nunca o 3.
    expect(r.fracaoSemIaLocalComFranquiaEsgotada).toBe(0.05)
    expect(r.fracaoAcimaDoTeto).toBe(0.05)
    expect(r.limitesSuperiores).toEqual(['fracaoAcimaDoTeto', 'fracaoSemIaLocalComFranquiaEsgotada'])
  })

  it('percentil das faixas interpola dentro da faixa', () => {
    expect(percentilDasFaixas({ '0-10': 10, '10-20': 10 }, 0.5)).toBe(10)
    expect(percentilDasFaixas({ '0-10': 0, '10-20': 10 }, 0.5)).toBe(15)
    expect(percentilDasFaixas({ '180+': 4 }, 0.9)).toBe(180)
    expect(percentilDasFaixas({}, 0.5)).toBeNull()
  })
})

/** Toda folha do objeto: só número, null ou data; as únicas strings fora disso são nomes de campo do próprio resumo. */
function folhas(v: unknown, caminho = '$'): Array<[string, unknown]> {
  if (Array.isArray(v)) return v.flatMap((x, i) => folhas(x, `${caminho}[${i}]`))
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => folhas(x, `${caminho}.${k}`))
  return [[caminho, v]]
}

describe('o payload da leitura: só números e datas', () => {
  it('nenhum texto, idioma ou identificador sai, com dados e gasto', () => {
    const linhas = [
      ...adultos('2026-11-26', 50, 'com_ia_local:10-20'),
      ...adultos('2026-11-27', 12, 'sem_ia_local:180+', 'sem_ia_local:esgotada'),
      { dia: '2026-11-27', dimensao: 'total', valor: 'protegido', pessoas: 9 },
      // linha estranha (dimensão inventada) é ignorada, não vaza
      { dia: '2026-11-27', dimensao: 'texto', valor: 'oi mundo', pessoas: 99 },
    ]
    const gasto = [
      { categoria: 'nuance', microUsd: 1234, chamadas: 3, unidades: 900 },
      { categoria: 'inventada', microUsd: 1, chamadas: 1, unidades: 1 },
    ]
    const a = agregadoPublicavel({ de: '2026-11-01', ate: '2026-11-28', linhas, gasto })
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
    expect(a.dias.find((d) => d.dia === '2026-11-27')?.total.protegido).toBe(9)
  })
})
