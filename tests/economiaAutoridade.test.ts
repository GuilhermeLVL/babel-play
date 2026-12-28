/**
 * A AUTORIDADE DO SERVIDOR SOBRE O VALOR (mudança servidor-e-autoridade).
 *
 * Estes testes existem por causa de dois ataques que a auditoria de 01/09 encontrou e que a suíte
 * antiga não pegava — ela protegia CONTABILIDADE (idempotência, unicidade por usuário, valor
 * negativo) e nunca AUTORIZAÇÃO:
 *
 *   1. `{amount: 1, reason: 'loja:tema-custom'}` comprava um lendário de 600 Seeds por 1, e o
 *      servidor passava a atestar a posse (ela é derivada de `reason LIKE 'loja:%'`).
 *   2. `{creditoId: 'qualquer-coisa', amount: 10000, xp: 10000}` cunhava Seeds e XP sem limite.
 *
 * O que se prova aqui é a decisão pura: dado um motivo, o que ele autoriza e por quanto. A rota
 * que consome isto é testada em `tests/integration/economia-autoridade.test.ts`.
 */
import { describe, expect, it } from 'vitest'

import {
  autorizarGasto,
  CATALOGO_DA_LOJA,
  conquistaDoCreditoId,
  CONQUISTAS,
  CUSTO_PULAR_RODADA,
  ehRecusa,
} from '../src/core'

describe('autorizarGasto — o preço vem do catálogo, não do cliente', () => {
  /* A LOJA SAIU (27/12/2026): nenhum item do catálogo, nem recolorir um, se paga mais. */
  it('nenhum item do catálogo se compra, nem o croma dele', () => {
    for (const item of CATALOGO_DA_LOJA) {
      expect(ehRecusa(autorizarGasto(`loja:${item.id}`)), item.id).toBe(true)
      expect(ehRecusa(autorizarGasto(`croma:${item.id}:ambar`)), item.id).toBe(true)
    }
    expect(ehRecusa(autorizarGasto('loja:nao-existe-este-item'))).toBe(true)
  })

  /* Recompensas v2 (27/09): os aprimoramentos saíram; quem comprou recebe o reembolso. */
  it('aprimoramento não se vende mais — qualquer degrau é recusado', () => {
    for (const r of ['aprimoramento:particulas:1', 'aprimoramento:sorte:3', 'aprimoramento:particulas:4']) {
      expect(ehRecusa(autorizarGasto(r)), r).toBe(true)
    }
  })

  it('pular rodada tem preço fixo', () => {
    expect(autorizarGasto('pular-rodada')).toMatchObject({ preco: CUSTO_PULAR_RODADA })
  })

  it('motivo em formato desconhecido é recusado — o razão deixa de ser texto livre', () => {
    for (const r of ['', 'qualquer coisa', 'LOJA:tema-custom', 'loja', 'presente-gratis']) {
      expect(ehRecusa(autorizarGasto(r)), `"${r}" não pode autorizar nada`).toBe(true)
    }
  })
})

describe('conquistaDoCreditoId — o crédito vem da regra, não do corpo', () => {
  it('resolve o id que o cliente usa hoje (`conquista-<id>`)', () => {
    const c = CONQUISTAS[0]
    const achada = conquistaDoCreditoId(`conquista-${c.id}`)
    expect(achada?.id).toBe(c.id)
    expect(achada?.recompensa.seeds).toBe(c.recompensa.seeds)
  })

  it('id inventado não resolve — era por aqui que se cunhava moeda', () => {
    expect(conquistaDoCreditoId('conquista-dinheiro-infinito')).toBeNull()
    expect(conquistaDoCreditoId('qualquer-coisa-com-8-chars')).toBeNull()
  })

  it('toda conquista do catálogo tem recompensa que cabe no teto de sanidade', () => {
    // Se uma conquista passar de 10.000, o teto do Zod passaria a recusar um crédito legítimo.
    for (const c of CONQUISTAS) {
      expect(c.recompensa.seeds, c.id).toBeLessThanOrEqual(10_000)
      expect(c.recompensa.xp, c.id).toBeLessThanOrEqual(10_000)
    }
  })
})
