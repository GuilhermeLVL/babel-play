/**
 * A ORDEM DE CONSUMO DA NUVEM (openspec `economia-de-uso`, 2.8; `design.md` D3):
 *   franquia do nível pedido -> créditos (só com a permissão gravada) -> nível inferior -> aparelho.
 */
import { describe, expect, it } from 'vitest'

import { decidirConsumo, type EntradaDoConsumo, podeGastarCreditos } from '../src/core/economia/ordemDeConsumo'
import { CREDITOS_DE_USO } from '../src/core/planos'

const base: EntradaDoConsumo = {
  nivelPedido: 'nuance',
  restanteDaFranquia: { rapida: 3600, nuance: 0, polimento: 0 },
  creditosLigados: true,
  adulto: true,
  permissaoDeCreditos: null,
  saldoDeCreditos: 150,
}
const com = (o: Partial<EntradaDoConsumo>): EntradaDoConsumo => ({ ...base, ...o })

describe('a franquia do nível pedido vem primeiro', () => {
  it('com franquia de nuance, usa a nuance e nada mais acontece', () => {
    const d = decidirConsumo(
      com({ restanteDaFranquia: { rapida: 0, nuance: 60, polimento: 0 }, permissaoDeCreditos: true }),
    )
    expect(d).toEqual({ usar: { fonte: 'franquia', nivel: 'nuance' }, rebaixado: false, perguntarPermissao: false })
  })
})

describe('sem permissão, os créditos não entram na fila', () => {
  it('a franquia de nuance acaba: cai para a rápida, nenhum crédito é debitado e a pergunta é feita (uma vez)', () => {
    const d = decidirConsumo(base)
    expect(d.usar).toEqual({ fonte: 'franquia', nivel: 'rapida' })
    expect(d.rebaixado).toBe(true)
    expect(d.perguntarPermissao).toBe(true)
  })

  it('quem recusou não é perguntado de novo e segue para o nível inferior', () => {
    const d = decidirConsumo(com({ permissaoDeCreditos: false }))
    expect(d.usar).toEqual({ fonte: 'franquia', nivel: 'rapida' })
    expect(d.perguntarPermissao).toBe(false)
  })

  it('sem créditos para gastar não há o que perguntar', () => {
    expect(decidirConsumo(com({ saldoDeCreditos: 0 })).perguntarPermissao).toBe(false)
  })
})

describe('com permissão, os créditos vêm antes do nível inferior', () => {
  it('a nuance debita 2 créditos por minuto', () => {
    const d = decidirConsumo(com({ permissaoDeCreditos: true }))
    expect(d.usar).toEqual({
      fonte: 'creditos',
      nivel: 'nuance',
      creditosPorMinuto: CREDITOS_DE_USO.creditosPorMinuto.nuance,
    })
    expect(d.usar).toMatchObject({ creditosPorMinuto: 2 })
    expect(d.rebaixado).toBe(false)
  })

  it('o polimento debita 4, a rápida 1', () => {
    const polimento = decidirConsumo(
      com({
        nivelPedido: 'polimento',
        permissaoDeCreditos: true,
        restanteDaFranquia: { rapida: 0, nuance: 0, polimento: 0 },
      }),
    )
    expect(polimento.usar).toMatchObject({ fonte: 'creditos', creditosPorMinuto: 4 })
    const rapida = decidirConsumo(
      com({
        nivelPedido: 'rapida',
        permissaoDeCreditos: true,
        restanteDaFranquia: { rapida: 0, nuance: 0, polimento: 0 },
      }),
    )
    expect(rapida.usar).toMatchObject({ fonte: 'creditos', creditosPorMinuto: 1 })
  })

  it('saldo que não paga o minuto não debita: desce de nível', () => {
    const d = decidirConsumo(com({ permissaoDeCreditos: true, saldoDeCreditos: 1 }))
    expect(d.usar).toEqual({ fonte: 'franquia', nivel: 'rapida' })
  })
})

describe('a queda de nível reaproveita a escada (polimento -> nuance -> rápida)', () => {
  const nada = { rapida: 0, nuance: 0, polimento: 0 }
  it('o polimento cai na nuance se ela tem franquia', () => {
    const d = decidirConsumo(
      com({ nivelPedido: 'polimento', restanteDaFranquia: { ...nada, nuance: 10 }, permissaoDeCreditos: false }),
    )
    expect(d.usar).toEqual({ fonte: 'franquia', nivel: 'nuance' })
  })
  it('a rápida é só rápida: sem franquia e sem créditos, vai para o aparelho', () => {
    const d = decidirConsumo(com({ nivelPedido: 'rapida', restanteDaFranquia: nada, permissaoDeCreditos: false }))
    expect(d.usar).toEqual({ fonte: 'aparelho' })
  })
  it('tudo esgotado cai no aparelho, que sempre responde', () => {
    expect(decidirConsumo(com({ restanteDaFranquia: nada })).usar).toEqual({ fonte: 'aparelho' })
  })
})

describe('quem nunca entra na fila de créditos', () => {
  it('perfil protegido: sem crédito, sem pergunta, mesmo com permissão gravada e saldo', () => {
    const d = decidirConsumo(com({ adulto: false, permissaoDeCreditos: true }))
    expect(d.usar).toEqual({ fonte: 'franquia', nivel: 'rapida' })
    expect(d.perguntarPermissao).toBe(false)
    expect(podeGastarCreditos(com({ adulto: false, permissaoDeCreditos: true }))).toBe(false)
  })

  it('com `creditos_de_uso` desligada a fila é a de antes: nunca crédito, nunca pergunta', () => {
    const d = decidirConsumo(com({ creditosLigados: false, permissaoDeCreditos: true }))
    expect(d.usar).toEqual({ fonte: 'franquia', nivel: 'rapida' })
    expect(d.perguntarPermissao).toBe(false)
  })
})
