/**
 * AS TABELAS DO TITULAR NOVAS DESDE A MAIN (revisão de segurança da onda B, achado 8): os créditos de uso (`uso_creditos_pedidos`,
 * `uso_creditos_eventos`, migração PG 0070) e os perfis de mapeamento do Anki (`anki_perfis_de_mapeamento`, PG 0072). Cada uma entra na
 * EXPORTAÇÃO da conta e sai na EXCLUSÃO, e só as linhas do titular: a outra conta fica intacta.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { asUserId } from '../../server/lib/authContext'
import { type ClienteSql, clienteSql } from '../harness/clienteSql'
import { type EphemeralDb, setupEphemeralDb } from '../harness/ephemeralDb'

const TABELAS = [
  ['uso_creditos_pedidos', 'usoCreditosPedidos'],
  ['uso_creditos_eventos', 'usoCreditosEventos'],
  ['anki_perfis_de_mapeamento', 'ankiPerfisDeMapeamento'],
] as const

let h: EphemeralDb
let conta: any
let client: ClienteSql

async function semear(userId: string) {
  const agora = Date.now()
  await client.execute({
    sql: `INSERT INTO uso_creditos_pedidos (id, created_at, updated_at, user_id, sku, creditos, valor_centavos, provider_payment_id)
          VALUES (?, ?, ?, ?, 'pacote_100', 100, 990, ?)`,
    args: [`ped-${userId}`, agora, agora, userId, `pay-${userId}`],
  })
  await client.execute({
    sql: `INSERT INTO uso_creditos_eventos (id, created_at, updated_at, user_id, tipo, origem, creditos, chave, pedido_id)
          VALUES (?, ?, ?, ?, 'compra', 'comprado', 100, ?, ?)`,
    args: [`ev-${userId}`, agora, agora, userId, `compra:ped-${userId}`, `ped-${userId}`],
  })
  await client.execute({
    sql: `INSERT INTO anki_perfis_de_mapeamento (user_id, estrutura_hash, papeis, atualizado_em) VALUES (?, ?, ?, ?)`,
    args: [userId, '0123456789abcdef', '{"Front":"palavra"}', agora],
  })
}

async function contar(tabela: string, userId: string): Promise<number> {
  const r = await client.execute({ sql: `SELECT COUNT(*) AS n FROM ${tabela} WHERE user_id = ?`, args: [userId] })
  return Number(r.rows[0].n)
}

beforeAll(async () => {
  h = await setupEphemeralDb()
  ;({ contaRepo: conta } = await h.load<any>('../../server/db/repositories/conta'))
  client = clienteSql(await h.load<any>('../../server/db/db'))
})
afterAll(async () => {
  await h.cleanup()
})

describe('tabelas do titular novas: exportação e exclusão da conta', () => {
  it('a exportação traz as linhas de cada uma, só as do titular', async () => {
    const ANA = asUserId('novas-ana')
    await semear(ANA)
    await semear('novas-outra')
    const exportado = await conta.exportar(ANA)
    for (const [, chave] of TABELAS) {
      expect(exportado.dados[chave], chave).toHaveLength(1)
      expect(exportado.dados[chave][0].userId, chave).toBe(ANA)
    }
    expect(exportado.dados.usoCreditosPedidos[0]).toMatchObject({ providerPaymentId: `pay-${ANA}`, creditos: 100 })
    expect(exportado.dados.ankiPerfisDeMapeamento[0]).toMatchObject({ estruturaHash: '0123456789abcdef' })
  })

  it('a exclusão apaga cada uma e não toca na outra conta', async () => {
    const EVA = asUserId('novas-eva')
    await semear(EVA)
    await semear('novas-vizinha')
    const relatorio = await conta.excluir(EVA)
    for (const [tabela, chave] of TABELAS) {
      expect(relatorio.linhasPorTabela[chave], chave).toBe(1)
      expect(await contar(tabela, EVA), tabela).toBe(0)
      expect(await contar(tabela, 'novas-vizinha'), `${tabela} da vizinha`).toBe(1)
    }
  })
})
