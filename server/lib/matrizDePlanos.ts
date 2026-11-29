/**
 * A VERSÃO DA MATRIZ DE PLANOS NO SERVIDOR (openspec `economia-de-uso`; revisão de segurança de 28/11/2026).
 *
 * NÃO HÁ ESTADO GLOBAL. A versão antiga deste módulo ligava a matriz v5 para o PROCESSO inteiro pela coluna `habilitada` da flag,
 * ignorando as regras (`ids`, `percentual`, `planos`): ligar `venda_planos_v5` para uma conta mudava preço, cota e o mapeamento do
 * webhook de TODAS. Agora cada decisão leva a sua versão:
 *  - CHECKOUT, TROCA E TESTE: `versaoDaMatrizDoPedido(req)`, a flag avaliada PARA O PEDIDO. Se a flag não puder ser lida, LANÇA
 *    `MatrizIndisponivel` (falha fechada: nada é vendido nem cobrado; a rota responde 503).
 *  - WEBHOOK: a versão GRAVADA no checkout (`subscriptions.matriz_da_cobranca`), lida com `lerVersaoDaMatriz` (core). Nunca a flag de agora.
 *  - COTAS: a versão do plano CONCEDIDO (`subscriptions.matriz_do_plano`; `testes_premium.matriz`), em `resolverPlano`.
 */
import type { Request } from 'express'

import { FLAG_VENDA_PLANOS_V5, lerVersaoDaMatriz, type VersaoDaMatriz, versaoPelaFlag } from '../../src/core/planos'
import { flagLigadaOuFalha, flagLigadaParaContaOuFalha } from './flags'

/** A flag `venda_planos_v5` não pôde ser lida: quem vende ou cobra para (503), em vez de adivinhar a matriz. */
export class MatrizIndisponivel extends Error {
  constructor(causa: unknown) {
    super(`a matriz de planos não pôde ser decidida: ${String(causa).slice(0, 120)}`)
    this.name = 'MatrizIndisponivel'
  }
}

/** A versão da matriz PARA ESTE PEDIDO (a flag com as regras dela). Leitura que falha LANÇA `MatrizIndisponivel`. */
export async function versaoDaMatrizDoPedido(req: Request): Promise<VersaoDaMatriz> {
  try {
    return versaoPelaFlag(await flagLigadaOuFalha(req, FLAG_VENDA_PLANOS_V5))
  } catch (err) {
    throw new MatrizIndisponivel(err)
  }
}

/**
 * A versão da matriz de uma CONCESSÃO MANUAL do operador (`PATCH /api/admin/users/:id/plan`, `conta plano`): a flag avaliada para a
 * CONTA que recebe (modo estrito, sem cabeçalho de cliente), nunca a do operador. É gravada em `matriz_do_plano` para que as cotas
 * da concessão não mudem quando a flag mudar. A leitura que falha LANÇA `MatrizIndisponivel`: o operador tenta de novo, ou diz a
 * versão (`matriz`), e nada é concedido às cegas.
 */
export async function versaoDaMatrizDaConta(userId: string): Promise<VersaoDaMatriz> {
  try {
    return versaoPelaFlag(await flagLigadaParaContaOuFalha(userId, FLAG_VENDA_PLANOS_V5))
  } catch (err) {
    throw new MatrizIndisponivel(err)
  }
}

/**
 * A versão GRAVADA numa coluna (`matriz_da_cobranca`, `matriz_do_plano`, `testes_premium.matriz`). Nula = linha de antes da coluna,
 * quando só existia a `atual`. Texto desconhecido = `null`: o chamador falha fechado (o webhook não concede).
 */
export const versaoGravada = (v: string | null | undefined): VersaoDaMatriz | null => lerVersaoDaMatriz(v)
