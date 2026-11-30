/**
 * A NUVEM DE ALÍVIO (A10 do plano "Grátis sem travar") — a REGRA, pura, e a FRANQUIA.
 *
 * O Grátis tem 45 min/mês (era 3 h até 28/11/2026 e 1 h até 29/11/2026) de nuvem para aparelho fraco, além do aparelho sem limite. Aqui se prende:
 *  - QUEM precisa do alívio (aparelho leve, travamento, sem GPU real) e quem não (o aparelho forte
 *    roda local de graça: oferecer nuvem ali só custaria dinheiro);
 *  - o perfil PROTEGIDO só com a autorização do responsável — a mesma régua da nuvem do resto do
 *    app (`rapidoDoMicPermitido`): vínculo aceito e conta não restrita;
 *  - a FRANQUIA: 2.700 s de STT, e o teto em DÓLAR por conta que garante o aceite (≤ US$ 0,045);
 *  - o que resta, o pool do dia (≤ 15% do orçamento diário, proporcional à franquia) e a reserva de 80% dos pagantes;
 *  - quando a oferta aparece no cliente.
 */
import { describe, expect, it } from 'vitest'

import {
  alivioAutorizadoPelaIdade,
  aparelhoPedeAlivio,
  deveOferecerAlivio,
  FRACAO_DO_ALIVIO_NO_ORCAMENTO,
  FRACAO_DO_POOL_DO_ALIVIO,
  gpuRealDaRota,
  poolDoAlivioUsd,
  reservaDosPagantesAtingida,
  segundosRestantesDoAlivio,
} from '../src/core/nuvemDeAlivio'
import { FATOR_FATURADO_DO_STT, FRANQUIA_DE_ALIVIO, PLAN_MATRIX } from '../src/core/planos'

describe('franquia de alívio', () => {
  it('45 min de STT por mês (2.700 s; era 3 h até 28/11/2026 e 1 h até 29/11/2026), e o free continua sem cota de nuvem na matriz', () => {
    expect(FRANQUIA_DE_ALIVIO.sttSegundosMes).toBe(2_700)
    expect(PLAN_MATRIX.free.quotas.sttSegundosMes).toBe(0)
    expect(PLAN_MATRIX.free.entitlements.managedCloudStt).toBe(false)
  })

  it('o teto em dólar por conta é o aceite do plano: no máximo US$ 0,045 por usuário grátis/mês (o de 1 h × 45/60)', () => {
    expect(FRANQUIA_DE_ALIVIO.tetoUsdMes).toBeLessThanOrEqual(0.045)
  })

  it('os 45 min de transcrição cabem no teto em dólar com o preço e o fator faturado do código', () => {
    // whisper-large-v3-turbo US$ 0,04/h (`server/lib/orcamentoDeIa.ts`), faturado 1,08× (bancada 2026-09).
    const custo = (FRANQUIA_DE_ALIVIO.sttSegundosMes * FATOR_FATURADO_DO_STT * 0.04) / 3600
    expect(custo).toBeLessThanOrEqual(FRANQUIA_DE_ALIVIO.tetoUsdMes)
  })

  it('tokens e chamadas são tetos de uso justo, com folga para as falas dos 45 min (proporcionais aos de 1 h)', () => {
    // 2.700 s ÷ 6 s por fala × 2 chamadas (transcrever + traduzir) = 900.
    expect(FRANQUIA_DE_ALIVIO.chamadasMes).toBeGreaterThanOrEqual(900)
    expect(FRANQUIA_DE_ALIVIO.chamadasMes).toBe(1_050)
    expect(FRANQUIA_DE_ALIVIO.tokensMes).toBe(135_000)
  })
})

describe('quem precisa do alívio', () => {
  it('aparelho leve, travamento ou sem GPU real pedem; o forte não', () => {
    expect(aparelhoPedeAlivio({ leve: true, travamento: false, gpuReal: true })).toBe(true)
    expect(aparelhoPedeAlivio({ leve: false, travamento: true, gpuReal: true })).toBe(true)
    expect(aparelhoPedeAlivio({ leve: false, travamento: false, gpuReal: false })).toBe(true)
    expect(aparelhoPedeAlivio({ leve: false, travamento: false, gpuReal: true })).toBe(false)
  })

  it('GPU real: sem adaptador ou adaptador de software não é; sonda real é; sem sonda, não se sabe', () => {
    expect(gpuRealDaRota(false, true)).toBe(false)
    expect(gpuRealDaRota(true, false)).toBe(false)
    expect(gpuRealDaRota(true, true)).toBe(true)
    expect(gpuRealDaRota(true, undefined)).toBeNull()
  })

  it('GPU desconhecida (sonda ainda não rodou) não conta como "sem GPU": na dúvida, não oferece', () => {
    expect(aparelhoPedeAlivio({ leve: false, travamento: false, gpuReal: null })).toBe(false)
  })
})

describe('perfil protegido', () => {
  const adulto = { protegido: false, restrita: false, vinculo: { estado: 'nenhum' as const } }

  it('adulto declarado: autorizado', () => {
    expect(alivioAutorizadoPelaIdade(adulto)).toBe(true)
  })

  it('menor com o vínculo do responsável aceito e a conta liberada: autorizado', () => {
    expect(alivioAutorizadoPelaIdade({ protegido: true, restrita: false, vinculo: { estado: 'aceito' } })).toBe(true)
  })

  it('menor sem responsável, com convite pendente, ou restrito (menor de 12 sem consentimento): recusado', () => {
    expect(alivioAutorizadoPelaIdade({ protegido: true, restrita: false, vinculo: { estado: 'nenhum' } })).toBe(false)
    expect(alivioAutorizadoPelaIdade({ protegido: true, restrita: true, vinculo: { estado: 'convidado' } })).toBe(false)
    expect(alivioAutorizadoPelaIdade({ protegido: true, restrita: true, vinculo: { estado: 'aceito' } })).toBe(false)
  })

  it('estado desconhecido é tratado como protegido sem autorização (a configuração mais protetiva)', () => {
    expect(alivioAutorizadoPelaIdade(null)).toBe(false)
  })
})

describe('o que resta da franquia', () => {
  const porSegundo = (0.04 * FATOR_FATURADO_DO_STT) / 3600

  it('sem uso: os 45 min inteiros', () => {
    expect(segundosRestantesDoAlivio({ sttUsados: 0, gastoUsd: 0, custoPorSegundoUsd: porSegundo })).toBe(2_700)
  })

  it('os segundos usados descontam', () => {
    expect(segundosRestantesDoAlivio({ sttUsados: 1_200, gastoUsd: 0, custoPorSegundoUsd: porSegundo })).toBe(1_500)
  })

  it('o dólar gasto em TRADUÇÃO também encurta o tempo: o teto em dólar é um só', () => {
    const r = segundosRestantesDoAlivio({ sttUsados: 0, gastoUsd: 0.02, custoPorSegundoUsd: porSegundo })
    expect(r).toBeLessThan(2_700)
    expect(r).toBeGreaterThan(1_000)
  })

  it('nunca negativo, e zero com o teto em dólar atingido', () => {
    expect(segundosRestantesDoAlivio({ sttUsados: 20_000, gastoUsd: 0, custoPorSegundoUsd: porSegundo })).toBe(0)
    expect(segundosRestantesDoAlivio({ sttUsados: 0, gastoUsd: 0.2, custoPorSegundoUsd: porSegundo })).toBe(0)
  })
})

describe('pool do dia e reserva dos pagantes', () => {
  it('o pool do alívio nunca passa de 15% do orçamento diário (20% × 45/60: proporcional à franquia); a reserva segue em 80%', () => {
    expect(FRACAO_DO_ALIVIO_NO_ORCAMENTO).toBe(0.2)
    expect(FRACAO_DO_POOL_DO_ALIVIO).toBeCloseTo(0.15)
    expect(poolDoAlivioUsd({ tetoDiaUsd: 4, tetoMesUsd: 40, poolConfiguradoUsd: null })).toBeCloseTo(0.6)
  })

  it('sem teto diário, a referência é o mensal ÷ 30', () => {
    expect(poolDoAlivioUsd({ tetoDiaUsd: Infinity, tetoMesUsd: 30, poolConfiguradoUsd: null })).toBeCloseTo(0.15)
  })

  it('o pool configurado vale só para BAIXO: nunca passa dos 15%', () => {
    expect(poolDoAlivioUsd({ tetoDiaUsd: 4, tetoMesUsd: 40, poolConfiguradoUsd: 0.3 })).toBeCloseTo(0.3)
    expect(poolDoAlivioUsd({ tetoDiaUsd: 4, tetoMesUsd: 40, poolConfiguradoUsd: 5 })).toBeCloseTo(0.6)
  })

  it('com o gasto do dia ou do mês a 80% do teto, o alívio fecha: o resto é de quem paga', () => {
    const base = { gastoDiaUsd: 0, tetoDiaUsd: 10, gastoMesUsd: 0, tetoMesUsd: 100 }
    expect(reservaDosPagantesAtingida(base)).toBe(false)
    expect(reservaDosPagantesAtingida({ ...base, gastoDiaUsd: 7.99 })).toBe(false)
    expect(reservaDosPagantesAtingida({ ...base, gastoDiaUsd: 8 })).toBe(true)
    expect(reservaDosPagantesAtingida({ ...base, gastoMesUsd: 80 })).toBe(true)
    expect(reservaDosPagantesAtingida({ ...base, tetoDiaUsd: Infinity, gastoDiaUsd: 1e9 })).toBe(false)
  })
})

describe('a oferta no cliente', () => {
  const pede = { leve: true, travamento: false, gpuReal: false }
  const base = {
    servidor: { disponivel: true, restanteSegundos: 9_000 },
    aparelho: pede,
    aceito: false,
    dispensado: false,
    perfilPrivado: false,
    edicaoEstatica: false,
  }

  it('aparelho fraco, servidor disponível e franquia sobrando: oferece', () => {
    expect(deveOferecerAlivio(base)).toBe(true)
  })

  it('aparelho forte: não oferece (roda local de graça)', () => {
    expect(deveOferecerAlivio({ ...base, aparelho: { leve: false, travamento: false, gpuReal: true } })).toBe(false)
  })

  it('servidor indisponível (flag, protegido, pool) ou franquia no fim: não oferece', () => {
    expect(deveOferecerAlivio({ ...base, servidor: null })).toBe(false)
    expect(deveOferecerAlivio({ ...base, servidor: { disponivel: false, restanteSegundos: 9_000 } })).toBe(false)
    expect(deveOferecerAlivio({ ...base, servidor: { disponivel: true, restanteSegundos: 30 } })).toBe(false)
  })

  it('já aceito, "Agora não" nesta sessão, perfil Privado ou edição estática: não oferece de novo', () => {
    expect(deveOferecerAlivio({ ...base, aceito: true })).toBe(false)
    expect(deveOferecerAlivio({ ...base, dispensado: true })).toBe(false)
    expect(deveOferecerAlivio({ ...base, perfilPrivado: true })).toBe(false)
    expect(deveOferecerAlivio({ ...base, edicaoEstatica: true })).toBe(false)
  })
})
