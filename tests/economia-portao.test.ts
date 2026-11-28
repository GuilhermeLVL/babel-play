/**
 * O SIMULADOR PORTADO E O PORTÃO DA FASE 0 (openspec `economia-de-uso`, 1.3; `scripts/economia/`).
 *
 * 1. O `simular.mjs` dá, para a candidata H, EXATAMENTE a saída do `simular.py` do julgamento (fixture gerada pelo Python em
 *    28/11/2026): nenhum número mudou no porte.
 * 2. O portão lê agregados sintéticos (no formato de `GET /api/admin/medicao-de-uso`): um passa, outro reprova com as alavancas
 *    da D12; categoria sem medida reprova (o portão não abre no escuro). A CLI sai com 0, 1 ou 2.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import { ALAVANCAS_D12, avaliarPortao, medidasDoAgregado } from '../scripts/economia/portao.mjs'
import { pyRound, simular } from '../scripts/economia/simular.mjs'

const H = 'scripts/economia/candidatas/H.json'

describe('o simulador portado', () => {
  it('reproduz o simular.py para a candidata H, campo a campo', () => {
    const py = JSON.parse(readFileSync('tests/fixtures/economia/simulacao-H.py.json', 'utf8'))
    expect(simular(H)).toEqual(py)
  })

  it('os números de H do julgamento (ranking.md)', () => {
    const r = simular(H)
    expect(r.cenarios.pessimista.map((x: { lucro: number }) => x.lucro)).toEqual([-152, 54, 4074])
    expect(r.robustez.estresse_fraco_15pct_pess_10k).toBe(-305)
    expect(r.g3.passa).toBe(true)
    expect(r.g2.pct_dias_acima_do_teto_local).toBe(3.1)
  })

  it('a cópia em docs/auditoria é a mesma candidata', () => {
    expect(JSON.parse(readFileSync('docs/auditoria/2026-11-28-economia-de-uso/H.json', 'utf8'))).toEqual(
      JSON.parse(readFileSync(H, 'utf8')),
    )
  })

  it('round do Python: o meio vai para o par', () => {
    expect([0.5, 1.5, 2.5, -2.5, 3.4999].map((x) => pyRound(x))).toEqual([0, 2, 2, -2, 3])
    expect(pyRound(2.675, 2)).toBe(2.67) // 2.675 é 2.67499999… em binário, como no Python
    expect(pyRound(0.125, 2)).toBe(0.12)
  })
})

/** Um agregado no formato da rota admin. Custos em microdólares por unidade cobrada. */
function agregado(o: {
  dias?: number
  fraco: number | null
  porToken: { rapida: number; nuance: number; polimento: number }
  vozPorCaractere: number | null
}) {
  const de = '2026-12-01'
  const ate = new Date(Date.parse(`${de}T00:00:00Z`) + ((o.dias ?? 28) - 1) * 86_400_000).toISOString().slice(0, 10)
  const tokens = 1_000_000
  return {
    v: 1,
    de,
    ate,
    bloco: 0,
    minimoDoGrupo: 5,
    arredondamento: 5,
    resumo: {
      pessoasDiaAdultas: 4_000,
      pessoasDiaProtegidas: 900,
      minutosP50: 21,
      minutosP90: 88,
      fracaoAcimaDoTeto: 0.03,
      fracaoSemIaLocal: 0.2,
      fracaoSemIaLocalComFranquiaEsgotada: o.fraco,
      limitesSuperiores: [],
    },
    gastoPorCategoria: {
      // STT a US$ 0,012/h: 36.000 s por US$ 0,12.
      stt: { microUsd: 120_000, chamadas: 900, unidades: 36_000 },
      rapida: { microUsd: o.porToken.rapida * tokens, chamadas: 900, unidades: tokens },
      nuance: { microUsd: o.porToken.nuance * tokens, chamadas: 300, unidades: tokens },
      polimento: { microUsd: o.porToken.polimento * tokens, chamadas: 30, unidades: tokens },
      voz:
        o.vozPorCaractere === null
          ? { microUsd: 0, chamadas: 0, unidades: 0 }
          : { microUsd: o.vozPorCaractere * 100_000, chamadas: 50, unidades: 100_000 },
    },
  }
}

// Microdólares por token: a tradução esperada do julgamento (rápida 0,0159 e nuance 0,038 US$/h em 150 mil tokens).
const BOM = agregado({
  fraco: 0.05,
  porToken: { rapida: 0.106, nuance: 0.2533, polimento: 0.2533 },
  vozPorCaractere: 0.74,
})
const RUIM = agregado({ fraco: 0.15, porToken: { rapida: 0.2, nuance: 0.6, polimento: 0.6 }, vozPorCaractere: 6 })

describe('o portão da Fase 0', () => {
  it('passa com custos dentro do pessimista e pouco aparelho fraco esgotando a franquia', () => {
    const r = avaliarPortao(BOM)
    expect(r.checagens.filter((c) => !c.passa)).toEqual([])
    expect(r.passa).toBe(true)
    expect(r.alavancas).toEqual([])
    expect(r.premissas).toMatchObject({
      custo_nuance: 'medido',
      voz: 'medido',
      aparelho_fraco: 'medido',
      dau: 'premissa',
    })
    expect(r.simulacao.pessimista_10k.lucro).toBeGreaterThanOrEqual(54) // mais barato que a premissa: lucro maior
    const m = medidasDoAgregado(BOM)
    expect(m.nuancePorMinutoRs).toBeCloseTo((0.0002 + 0.2533e-6 * 2500) * 5.6, 6)
    expect(m.vozPorHoraUsd).toBeCloseTo(0.04, 3)
  })

  it('reprova com aparelho fraco demais, nuance e voz caras, e lista as alavancas da D12', () => {
    const r = avaliarPortao(RUIM)
    expect(r.passa).toBe(false)
    const reprovadas = r.checagens.filter((c) => !c.passa).map((c) => c.nome)
    expect(reprovadas).toEqual(
      expect.arrayContaining([
        'aparelho_fraco_esgota_franquia',
        'nuance_rs_por_minuto',
        'voz_usd_por_hora',
        'lucro_pessimista_10k',
      ]),
    )
    expect(r.simulacao.pessimista_10k.lucro).toBeLessThan(0)
    expect(r.alavancas).toEqual(ALAVANCAS_D12)
  })

  it('sem medida não abre: voz sem chamada e janela curta reprovam', () => {
    const r = avaliarPortao(
      agregado({
        dias: 10,
        fraco: 0.05,
        porToken: { rapida: 0.106, nuance: 0.2533, polimento: 0.2533 },
        vozPorCaractere: null,
      }),
    )
    expect(r.passa).toBe(false)
    expect(r.premissas.voz).toBe('premissa')
    const porNome = Object.fromEntries(r.checagens.map((c) => [c.nome, c.passa]))
    expect(porNome).toMatchObject({ amostra: false, voz_usd_por_hora: false })
    // com 200 usuários ativos informados, a janela curta basta
    expect(avaliarPortao(BOM, { mau: 250 }).passa).toBe(true)
  })

  it('agregado fora do contrato lança', () => {
    expect(() => avaliarPortao({ qualquer: 1 })).toThrow(/fora do contrato/)
  })
})

describe('a CLI do portão', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'portao-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const rodar = (arquivo: string) => {
    try {
      execFileSync(process.execPath, ['scripts/economia/portao.mjs', '--agregado', arquivo], { stdio: 'pipe' })
      return 0
    } catch (err) {
      return (err as { status: number }).status
    }
  }

  it('sai com 0 quando passa, 1 quando reprova e 2 com agregado ilegível', () => {
    const bom = path.join(dir, 'bom.json')
    const ruim = path.join(dir, 'ruim.json')
    const lixo = path.join(dir, 'lixo.json')
    writeFileSync(bom, JSON.stringify(BOM))
    writeFileSync(ruim, JSON.stringify(RUIM))
    writeFileSync(lixo, '{ não é json')
    expect(rodar(bom)).toBe(0)
    expect(rodar(ruim)).toBe(1)
    expect(rodar(lixo)).toBe(2)
  })
})
