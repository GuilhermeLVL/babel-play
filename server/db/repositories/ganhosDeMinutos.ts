/**
 * O RAZÃO DOS GANHOS DE AO VIVO POR ESTUDO (migração 0064; openspec `economia-de-uso`, 2.7). Um evento por ganho,
 * idempotente por (user_id, ganho_id): o mesmo `INSERT ... ON CONFLICT DO NOTHING` do `economiaRepo.creditar`. O saldo do dia é
 * a soma dos eventos do dia, nunca um campo mutável. Só guarda RESULTADO e o minuto creditado, nunca duração nem presença.
 */
import { randomUUID } from 'node:crypto'

import { and, eq, isNull, sql } from 'drizzle-orm'

import type { UserId } from '../../lib/authContext'
import { db, linhasAfetadas } from '../db'
import { ganhosDeMinutos, reviewLogs } from '../schema'

export interface GanhoCreditado {
  ganhoId: string
  minutos: number
}

export const ganhosDeMinutosRepo = {
  /** Os ganhos já lançados no `dia` (no fuso gravado da conta). */
  async doDia(userId: UserId, dia: string): Promise<GanhoCreditado[]> {
    const rows = await db
      .select({ ganhoId: ganhosDeMinutos.ganhoId, minutos: ganhosDeMinutos.minutos })
      .from(ganhosDeMinutos)
      .where(and(eq(ganhosDeMinutos.userId, userId), eq(ganhosDeMinutos.dia, dia), isNull(ganhosDeMinutos.deletedAt)))
    return rows.map((r) => ({ ganhoId: r.ganhoId, minutos: Number(r.minutos) }))
  },

  /** Lança um ganho — UMA vez por `ganhoId`. `true` só para quem lançou de fato. */
  async creditar(
    userId: UserId,
    g: { ganhoId: string; dia: string; tipo: string; minutos: number },
    agora = Date.now(),
  ): Promise<boolean> {
    const minutos = Math.max(0, Math.round(g.minutos))
    if (minutos === 0) return false
    const r = await db.execute(sql`
      INSERT INTO ${ganhosDeMinutos} (id, created_at, updated_at, user_id, ganho_id, dia, tipo, minutos)
      VALUES (${randomUUID()}, ${agora}, ${agora}, ${userId}, ${g.ganhoId}, ${g.dia}, ${g.tipo}, ${minutos})
      ON CONFLICT (user_id, ganho_id) WHERE deleted_at IS NULL DO NOTHING
    `)
    return linhasAfetadas(r) > 0
  },

  /** Os carimbos das revisões com nota de acerto (grade ≥ 3) desde `desde`: o dia de cada uma é decidido por quem chama, no fuso. */
  async carimbosDeRevisoesCertas(userId: UserId, desde: number): Promise<number[]> {
    const rows = await db
      .select({ em: sql<number>`coalesce(${reviewLogs.reviewedAt}, ${reviewLogs.createdAt})` })
      .from(reviewLogs)
      .where(
        and(
          eq(reviewLogs.userId, userId),
          isNull(reviewLogs.deletedAt),
          sql`${reviewLogs.grade} >= 3`,
          sql`coalesce(${reviewLogs.reviewedAt}, ${reviewLogs.createdAt}) >= ${desde}`,
        ),
      )
    return rows.map((r) => Number(r.em))
  },
}
