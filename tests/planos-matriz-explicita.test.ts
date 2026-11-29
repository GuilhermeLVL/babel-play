/**
 * AS DUAS VERSÕES DA MATRIZ CONCORDAM NO QUE NÃO É VERSIONADO (revisão de segurança da economia de uso, 28/11/2026). O servidor lê
 * sem a versão só o que é igual nas duas — `rotuloDoPlano`, `ehPlanoPago` e `quotasQueNaoMudam` —; se a v5 um dia mudar um desses
 * campos, este teste falha e o campo passa a exigir a versão (`definicaoDoPlano(plano, versao)`).
 */
import { describe, expect, it } from 'vitest'

import {
  CAMPOS_QUE_MUDAM_COM_A_VERSAO,
  definicaoDoPlano,
  ehPlanoPago,
  lerVersaoDaMatriz,
  matrizDe,
  planoPeloPagamento,
  PLANOS_DE_ASSINATURA,
  quotasQueNaoMudam,
  rotuloDoPlano,
  valoresCobraveis,
} from '../src/core/planos'

describe('o que não muda com a versão da matriz', () => {
  it('o rótulo e quem tem preço são os mesmos nas duas versões', () => {
    for (const p of PLANOS_DE_ASSINATURA) {
      expect(matrizDe('v5')[p].rotulo, p).toBe(rotuloDoPlano(p))
      expect(matrizDe('atual')[p].rotulo, p).toBe(rotuloDoPlano(p))
      expect(matrizDe('v5')[p].precoMensalBrl !== null, p).toBe(ehPlanoPago(p))
    }
  })

  it('fora dos três campos versionados, as cotas são iguais nas duas versões', () => {
    for (const p of PLANOS_DE_ASSINATURA) {
      const tirar = (q: object) =>
        Object.fromEntries(
          Object.entries(q).filter(([k]) => !(CAMPOS_QUE_MUDAM_COM_A_VERSAO as readonly string[]).includes(k)),
        )
      expect(tirar(matrizDe('v5')[p].quotas), p).toEqual(tirar(matrizDe('atual')[p].quotas))
      expect(quotasQueNaoMudam(p), p).toEqual(matrizDe('atual')[p].quotas)
    }
    expect(quotasQueNaoMudam('convidado')).toEqual(definicaoDoPlano('convidado', 'v5').quotas)
  })

  it('a versão lida de uma coluna: nula é a atual; texto desconhecido é null (quem lê falha fechado)', () => {
    expect(lerVersaoDaMatriz(null)).toBe('atual')
    expect(lerVersaoDaMatriz(undefined)).toBe('atual')
    expect(lerVersaoDaMatriz('v5')).toBe('v5')
    expect(lerVersaoDaMatriz('v9')).toBeNull()
  })

  it('o mesmo valor paga planos diferentes conforme a versão: por isso a versão é um parâmetro', () => {
    expect(planoPeloPagamento(19.9, 'atual')).toEqual({ plano: 'premium', ciclo: 'mensal' })
    expect(planoPeloPagamento(19.9, 'v5')).toEqual({ plano: 'plus', ciclo: 'mensal' })
    expect(valoresCobraveis('premium', 'v5')).toEqual([])
    expect(valoresCobraveis('premium', 'atual').length).toBeGreaterThan(0)
  })
})
