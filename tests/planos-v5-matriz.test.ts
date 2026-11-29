/**
 * A MATRIZ v5 (openspec `economia-de-uso`, D8; tarefas 2.1, 2.3 e 2.4). Decisão do dono de 28/11/2026: sem assinantes, sem garantia
 * de legado; com `venda_planos_v5` ligada os ids `essencial`, `plus` e `familia` passam à definição v5.
 */
import { readFileSync } from 'node:fs'

import { afterEach, describe, expect, it } from 'vitest'

import { fraseDoPlanoV5, itensDaVitrine } from '../src/core/oQueOPlanoTem'
import {
  definicaoDaV5,
  definirMatrizDaVitrine,
  FLAG_VENDA_FAMILIA,
  FLAG_VENDA_PLANOS_V4,
  FLAG_VENDA_PLANOS_V5,
  matrizDaVitrine,
  nuvemPorNivelConfere,
  PLAN_MATRIX,
  planoDeEntrada,
  planoDoTeste,
  planoPeloPagamento,
  PLANOS_DE_ASSINATURA,
  planosAVenda,
  planoSemAnuncios,
  planosEmBreve,
  valoresCobraveis,
} from '../src/core/planos'

afterEach(() => definirMatrizDaVitrine('atual'))

const TODAS = () => true
const HORA = 3600

describe('a tabela D8, campo a campo', () => {
  it('Essencial 11,90 / 99,90, 5 h só rápida, sem nuance nem voz', () => {
    const d = definicaoDaV5('essencial')
    expect(d).toMatchObject({ precoMensalBrl: 11.9, precoAnualBrl: 99.9 })
    expect(d.quotas.nuvemPorNivelSegundosMes).toEqual({ rapida: 18_000, nuance: 0, polimento: 0 })
    expect(d.quotas.sttSegundosMes).toBe(18_000)
    expect(d.quotas.vozCaracteresMes).toBe(0)
    expect(d.entitlements).toMatchObject({ semAnuncios: true, traducaoNuance: false, vozNatural: false })
  })

  it('Plus 19,90 / 189,00, 15 h + 5 h + 1 h, voz de 2 h (108 mil caracteres)', () => {
    const d = definicaoDaV5('plus')
    expect(d).toMatchObject({ precoMensalBrl: 19.9, precoAnualBrl: 189 })
    expect(d.quotas.nuvemPorNivelSegundosMes).toEqual({ rapida: 15 * HORA, nuance: 5 * HORA, polimento: 1 * HORA })
    expect(d.quotas.sttSegundosMes).toBe(75_600)
    expect(d.quotas.vozCaracteresMes).toBe(108_000)
    expect(d.entitlements).toMatchObject({ semAnuncios: true, traducaoNuance: true, vozNatural: true })
  })

  it('Família 29,90 / 279,00, 15 h + 4 h + 1 h em pool, voz de 2 h', () => {
    const d = definicaoDaV5('familia')
    expect(d).toMatchObject({ precoMensalBrl: 29.9, precoAnualBrl: 279 })
    expect(d.quotas.nuvemPorNivelSegundosMes).toEqual({ rapida: 15 * HORA, nuance: 4 * HORA, polimento: 1 * HORA })
    expect(d.quotas.sttSegundosMes).toBe(72_000)
    expect(d.quotas.vozCaracteresMes).toBe(108_000)
    expect(d.entitlements.semAnuncios).toBe(true)
  })

  it('a soma por nível é o teto total, em todo plano da v5', () => {
    for (const p of PLANOS_DE_ASSINATURA) expect(nuvemPorNivelConfere(definicaoDaV5(p).quotas), p).toBe(true)
  })

  it('o que a D8 não muda fica no valor de hoje de cada id', () => {
    for (const p of ['essencial', 'plus', 'familia'] as const) {
      const hoje = PLAN_MATRIX[p].quotas
      const v5 = definicaoDaV5(p).quotas
      for (const campo of [
        'chamadasMes',
        'tokensMes',
        'sttSegundosDia',
        'tokensDia',
        'explicacoesMes',
        'assistenteDia',
      ] as const)
        expect(v5[campo], `${p}.${campo}`).toBe(hoje[campo])
    }
  })
})

describe('a chave: desligada é a de hoje, ligada é a v5 (a vitrine do navegador)', () => {
  it('desligada, PLAN_MATRIX tem os preços de hoje', () => {
    expect(matrizDaVitrine()).toBe('atual')
    expect(PLAN_MATRIX.essencial.precoMensalBrl).toBe(9.9)
    expect(PLAN_MATRIX.plus.precoMensalBrl).toBe(14.9)
    expect(PLAN_MATRIX.familia.precoMensalBrl).toBe(24.9)
  })

  it('ligada, PLAN_MATRIX responde pela v5, com as mesmas chaves', () => {
    const chaves = Object.keys(PLAN_MATRIX)
    definirMatrizDaVitrine('v5')
    expect(Object.keys(PLAN_MATRIX)).toEqual(chaves)
    expect(PLAN_MATRIX.essencial.precoMensalBrl).toBe(11.9)
    expect(PLAN_MATRIX.plus.quotas.sttSegundosMes).toBe(75_600)
    definirMatrizDaVitrine('atual')
    expect(PLAN_MATRIX.plus.precoMensalBrl).toBe(14.9)
  })

  it('planosAVenda: com a v5, só Essencial, Plus e Família (a Família pede a venda_familia); nenhum Premium, Ao Vivo ou Pro', () => {
    expect(planosAVenda((c) => c === FLAG_VENDA_PLANOS_V5)).toEqual(['essencial', 'plus'])
    expect(planosAVenda((c) => c === FLAG_VENDA_PLANOS_V5 || c === FLAG_VENDA_FAMILIA)).toEqual([
      'essencial',
      'plus',
      'familia',
    ])
    // Todas as chaves, inclusive as da v3 e da v4: a v5 manda.
    expect(planosAVenda(TODAS)).toEqual(['essencial', 'plus', 'familia'])
    expect(planosAVenda((c) => c !== FLAG_VENDA_PLANOS_V5 && c !== FLAG_VENDA_PLANOS_V4)).not.toContain('plus')
  })

  it('o Pro sai de planosEmBreve e a Família fica "em breve" até a venda_familia', () => {
    const aVenda = planosAVenda((c) => c === FLAG_VENDA_PLANOS_V5)
    expect(planosEmBreve(aVenda, 'v5')).toEqual(['familia'])
    expect(planosEmBreve(aVenda, 'v5')).not.toContain('pro4')
    expect(planosEmBreve(planosAVenda(TODAS), 'v5')).toEqual([])
  })

  it('o teste e a entrada apontam para o Plus', () => {
    expect(planoDoTeste((c) => c === FLAG_VENDA_PLANOS_V5)).toBe('plus')
    expect(planoDeEntrada((c) => c === FLAG_VENDA_PLANOS_V5)).toBe('plus')
    expect(planoSemAnuncios((c) => c === FLAG_VENDA_PLANOS_V5)).toBe('essencial')
  })
})

describe('um valor, um plano (2.3)', () => {
  const valores = () =>
    PLANOS_DE_ASSINATURA.flatMap((p) =>
      valoresCobraveis(p, 'v5').map((v) => ({ ...v, chave: `${v.parcelas}x ${v.valor.toFixed(2)}` })),
    )

  it('com a v5, nenhum valor cobrável pertence a dois planos', () => {
    const vistos = new Map<string, string>()
    for (const v of valores()) {
      const dono = vistos.get(v.chave)
      expect(dono === undefined || dono === v.plano, `${v.chave} (${v.plano}) já é de ${dono}`).toBe(true)
      vistos.set(v.chave, v.plano)
    }
  })

  it('os planos que a v5 encerra não têm valor cobrável', () => {
    for (const p of ['premium', 'aovivo', 'pro4'] as const) expect(valoresCobraveis(p, 'v5'), p).toEqual([])
    expect(valoresCobraveis('plus', 'v5').map((v) => v.valor)).toEqual([19.9, 189, 15.75, 15.75])
  })

  it('R$ 19,90 é o Plus, mesmo com a intenção do Premium; os demais valores v5 também', () => {
    expect(planoPeloPagamento(19.9, 'v5', { preferido: 'premium' })).toEqual({ plano: 'plus', ciclo: 'mensal' })
    expect(planoPeloPagamento(11.9, 'v5')).toEqual({ plano: 'essencial', ciclo: 'mensal' })
    expect(planoPeloPagamento(29.9, 'v5')).toEqual({ plano: 'familia', ciclo: 'mensal' })
    expect(planoPeloPagamento(99.9, 'v5')).toEqual({ plano: 'essencial', ciclo: 'anual' })
    expect(planoPeloPagamento(189, 'v5')).toEqual({ plano: 'plus', ciclo: 'anual' })
    expect(planoPeloPagamento(279, 'v5')).toEqual({ plano: 'familia', ciclo: 'anual' })
    expect(planoPeloPagamento(15.75, 'v5', { parcelas: 12 })).toEqual({ plano: 'plus', ciclo: 'anual' })
    expect(planoPeloPagamento(23.25, 'v5', { parcelas: 12 })).toEqual({ plano: 'familia', ciclo: 'anual' })
    // O valor de hoje do Plus (14,90) e do Essencial (9,90) já não paga nada.
    expect(planoPeloPagamento(14.9, 'v5')).toBeNull()
    expect(planoPeloPagamento(9.9, 'v5')).toBeNull()
  })

  it('desligada a v5, o R$ 19,90 é do Premium como hoje', () => {
    expect(planoPeloPagamento(19.9, 'atual')).toEqual({ plano: 'premium', ciclo: 'mensal' })
  })
})

describe('a frase do plano segue as flags (2.4)', () => {
  const montar = (id: 'essencial' | 'plus' | 'familia', f: { vozNatural: boolean; creditosDeUso: boolean }) => {
    const { texto, valores = {} } = fraseDoPlanoV5(id, f)
    return texto.replace(/\{(\w+)\}/g, (_, k: string) => String(valores[k]))
  }

  it('o Plus não promete voz natural com a voz desligada, nem créditos com os créditos desligados', () => {
    const tudo = montar('plus', { vozNatural: true, creditosDeUso: true })
    expect(tudo).toBe(
      'Para quem usa muito: 15 h de tradução rápida, 5 h com nuance (gíria, tom, contexto), 1 h de polimento da sessão, 2 h de voz natural e 60 créditos por mês.',
    )
    expect(montar('plus', { vozNatural: false, creditosDeUso: true })).not.toMatch(/voz/i)
    expect(montar('plus', { vozNatural: true, creditosDeUso: false })).not.toMatch(/créditos/i)
    const nada = montar('plus', { vozNatural: false, creditosDeUso: false })
    expect(nada).not.toMatch(/voz|crédito/i)
    expect(nada).toContain('15 h de tradução rápida')
  })

  it('a Família não promete voz com a voz desligada, e nunca promete o que ainda não existe', () => {
    expect(montar('familia', { vozNatural: true, creditosDeUso: false })).toContain('2 h de voz natural')
    const sem = montar('familia', { vozNatural: false, creditosDeUso: true })
    expect(sem).not.toMatch(/voz|crédito/i)
    expect(sem).toContain('Até 4 pessoas da casa')
    // Teto por menor e resumo semanal são da tarefa 2.10 (ainda não existe): a frase não os promete.
    expect(montar('familia', { vozNatural: true, creditosDeUso: true })).not.toMatch(/teto|resumo/i)
  })

  it('o Essencial diz só a rápida', () => {
    expect(montar('essencial', { vozNatural: true, creditosDeUso: true })).toBe(
      'Sem anúncios, Ao vivo no aparelho sem limite e 5 h por mês de tradução rápida na nuvem.',
    )
  })

  it('a vitrine do Plus v5 só lista os créditos com a flag dos créditos', () => {
    definirMatrizDaVitrine('v5')
    const f = { iaDeEstudo: true, vozNatural: true, comAnuncios: true }
    expect(itensDaVitrine('plus', f).map((i) => i.tema)).not.toContain('creditos')
    expect(itensDaVitrine('plus', { ...f, creditosDeUso: true }).map((i) => i.tema)).toContain('creditos')
    const nuvem = itensDaVitrine('plus', f).find((i) => i.tema === 'nuvem')
    expect(nuvem?.texto.valores).toEqual({ horas: 15 })
  })
})

describe('os textos novos (2.12, copy-br-etica)', () => {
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
  const combinacoes = [
    { vozNatural: true, creditosDeUso: true },
    { vozNatural: true, creditosDeUso: false },
    { vozNatural: false, creditosDeUso: true },
    { vozNatural: false, creditosDeUso: false },
  ]
  const frases = (['essencial', 'plus', 'familia'] as const).flatMap((id) =>
    combinacoes.map((f) => fraseDoPlanoV5(id, f).texto),
  )

  it('nenhuma frase de plano tem urgência, pressão ou medo de perder', () => {
    for (const texto of frases)
      for (const p of PROIBIDAS) expect(texto.toLowerCase(), `${p} em "${texto}"`).not.toContain(p)
  })

  it('toda frase nova está nos catálogos en, es e ar, com os mesmos marcadores', () => {
    const marcadores = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const lingua of ['en', 'es', 'ar']) {
      const catalogo = JSON.parse(readFileSync(`public/i18n/${lingua}.json`, 'utf8')) as Record<string, string>
      for (const texto of new Set(frases)) {
        expect(catalogo[texto], `${lingua}: "${texto}"`).toBeTruthy()
        expect(marcadores(catalogo[texto]), `${lingua}: marcadores de "${texto}"`).toEqual(marcadores(texto))
      }
    }
  })
})
