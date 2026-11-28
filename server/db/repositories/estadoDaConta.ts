/**
 * O ESTADO DA CONTA QUE SÓ O SERVIDOR ESCREVE (migração 0037): o fuso gravado e o aviso do
 * reembolso. As duas escritas decidem DENTRO do comando (`ON CONFLICT … DO UPDATE … WHERE`), então
 * dois pedidos simultâneos não trocam o fuso duas vezes nem entregam o aviso duas vezes.
 */
import { eq, sql } from 'drizzle-orm'

import type { UserId } from '../../lib/authContext'
import { db, linhasAfetadas } from '../db'
import { estadoDaConta } from '../schema'

const afetadas = (r: unknown) => linhasAfetadas(r)

export const estadoDaContaRepo = {
  /** O fuso gravado (ou nada): `decidirFuso` decide o que vale. */
  async fusoGravado(userId: UserId): Promise<{ fuso: string | null; desde: number | null }> {
    const rows = await db
      .select({ fuso: estadoDaConta.fuso, desde: estadoDaConta.fusoDesde })
      .from(estadoDaConta)
      .where(eq(estadoDaConta.userId, userId))
      .limit(1)
    return { fuso: rows[0]?.fuso ?? null, desde: rows[0]?.desde ?? null }
  },

  /** Grava o fuso — só se não havia fuso ou se a carência já venceu. `true` se gravou. */
  async gravarFuso(userId: UserId, fuso: string, desde: number, carenciaMs: number): Promise<boolean> {
    const r = await db.execute(sql`
      INSERT INTO ${estadoDaConta} (user_id, fuso, fuso_desde, atualizado_em)
      VALUES (${userId}, ${fuso}, ${desde}, ${desde})
      ON CONFLICT (user_id) DO UPDATE SET fuso = excluded.fuso, fuso_desde = excluded.fuso_desde,
        atualizado_em = excluded.atualizado_em
      WHERE estado_da_conta.fuso IS NULL OR estado_da_conta.fuso_desde IS NULL
        OR estado_da_conta.fuso_desde <= ${desde - carenciaMs}
    `)
    return afetadas(r) > 0
  },

  /** A permissão de gastar créditos de uso (economia-de-uso, 2.8): `null` = nunca perguntada. */
  async permissaoDeCreditos(userId: UserId): Promise<boolean | null> {
    const rows = await db
      .select({ v: estadoDaConta.permiteCreditosDeUso })
      .from(estadoDaConta)
      .where(eq(estadoDaConta.userId, userId))
      .limit(1)
    const v = rows[0]?.v
    return v === null || v === undefined ? null : Number(v) === 1
  },

  /** Grava a resposta (sim ou não); a pessoa muda quando quiser, em Ajustes. */
  async gravarPermissaoDeCreditos(userId: UserId, permite: boolean, agora: number): Promise<void> {
    await db.execute(sql`
      INSERT INTO ${estadoDaConta} (user_id, permite_creditos_de_uso, atualizado_em)
      VALUES (${userId}, ${permite ? 1 : 0}, ${agora})
      ON CONFLICT (user_id) DO UPDATE SET permite_creditos_de_uso = excluded.permite_creditos_de_uso,
        atualizado_em = excluded.atualizado_em
    `)
  },

  /** Marca o aviso do reembolso como entregue — UMA vez por conta. `true` só para quem marcou. */
  async marcarAvisoDeReembolso(userId: UserId, agora: number): Promise<boolean> {
    const r = await db.execute(sql`
      INSERT INTO ${estadoDaConta} (user_id, aviso_reembolso_em, atualizado_em)
      VALUES (${userId}, ${agora}, ${agora})
      ON CONFLICT (user_id) DO UPDATE SET aviso_reembolso_em = excluded.aviso_reembolso_em,
        atualizado_em = excluded.atualizado_em
      WHERE estado_da_conta.aviso_reembolso_em IS NULL
    `)
    return afetadas(r) > 0
  },
}
