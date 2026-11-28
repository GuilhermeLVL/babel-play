/**
 * A FAMÍLIA NO BANCO (tabelas `familia_membros` e `familia_atividade_dia`, migração PG 0067; openspec `economia-de-uso`,
 * tarefa 2.10). Só SQL: quem decide política e resposta é `server/lib/familia.ts` e `server/routes/responsavel.ts`.
 *
 * POSSE: toda leitura e escrita do responsável filtra por `user_id` = responsável (o grupo é dele); a leitura do menor
 * filtra por `membro_user_id` ou `user_id` = menor. Nada devolve linha de outra pessoa.
 *
 * O LIMITE DE PESSOAS é conferido DENTRO da transação com a trava do responsável (`travarUsuario`): duas inclusões ao
 * mesmo tempo não furam o teto de 5 (a sexta pessoa é recusada).
 */
import { randomUUID } from 'node:crypto'

import { and, eq, inArray, lt, sql } from 'drizzle-orm'

import { cabeMaisUmMenor } from '../../../src/core/familia/familia'
import type { UserId } from '../../lib/authContext'
import { db, emTransacao, travarUsuario } from '../db'
import { familiaAtividadeDia, familiaMembros } from '../schema'

export type MembroDaFamilia = typeof familiaMembros.$inferSelect
export type AtividadeGravada = typeof familiaAtividadeDia.$inferSelect

export type ResultadoDaInclusao = 'incluido' | 'ja_no_grupo' | 'em_outro_grupo' | 'grupo_cheio'

const DIA_MS = 86_400_000

export const familiaRepo = {
  /** Os menores do grupo do responsável, do mais antigo ao mais novo. */
  async membros(responsavel: UserId): Promise<MembroDaFamilia[]> {
    return db
      .select()
      .from(familiaMembros)
      .where(eq(familiaMembros.userId, responsavel))
      .orderBy(familiaMembros.createdAt, familiaMembros.id)
  },

  /** A linha do menor no grupo de QUALQUER responsável (ele está em um só), ou `null`. */
  async doMembro(menor: UserId): Promise<MembroDaFamilia | null> {
    const rows = await db.select().from(familiaMembros).where(eq(familiaMembros.membroUserId, menor)).limit(1)
    return rows[0] ?? null
  },

  /** O menor `menor` está no grupo de `responsavel`? A linha, ou `null`. */
  async doGrupo(responsavel: UserId, menor: UserId): Promise<MembroDaFamilia | null> {
    const rows = await db
      .select()
      .from(familiaMembros)
      .where(and(eq(familiaMembros.userId, responsavel), eq(familiaMembros.membroUserId, menor)))
      .limit(1)
    return rows[0] ?? null
  },

  /**
   * Põe o menor no grupo (uma instrução sob a trava do responsável). `incluido` só se coube: o menor já no MESMO grupo é
   * `ja_no_grupo` (nada muda), em OUTRO grupo é `em_outro_grupo`, e com `FAMILIA.maxPessoas` pessoas já no grupo é
   * `grupo_cheio`. O teto do menor entra com o valor dado.
   */
  async incluir(
    responsavel: UserId,
    menor: UserId,
    tetoNuvemMin: number,
    agora = Date.now(),
  ): Promise<ResultadoDaInclusao> {
    return emTransacao(async (tx) => {
      await travarUsuario(tx, responsavel)
      const existente = await tx.select().from(familiaMembros).where(eq(familiaMembros.membroUserId, menor)).limit(1)
      if (existente[0]) return existente[0].userId === responsavel ? 'ja_no_grupo' : 'em_outro_grupo'
      const [{ n }] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(familiaMembros)
        .where(eq(familiaMembros.userId, responsavel))
      if (!cabeMaisUmMenor(Number(n))) return 'grupo_cheio'
      await tx.insert(familiaMembros).values({
        id: randomUUID(),
        userId: responsavel,
        membroUserId: menor,
        tetoNuvemMin,
        createdAt: agora,
        updatedAt: agora,
      })
      return 'incluido'
    })
  },

  /** Muda o teto de nuvem do menor. `false` = o menor não está no grupo deste responsável. */
  async definirTeto(responsavel: UserId, menor: UserId, tetoNuvemMin: number, agora = Date.now()): Promise<boolean> {
    const r = await db
      .update(familiaMembros)
      .set({ tetoNuvemMin, updatedAt: agora })
      .where(and(eq(familiaMembros.userId, responsavel), eq(familiaMembros.membroUserId, menor)))
      .returning({ id: familiaMembros.id })
    return r.length > 0
  },

  /** Tira o menor do grupo e apaga as contagens dele (uma transação). `false` = não estava no grupo deste responsável. */
  async remover(responsavel: UserId, menor: UserId): Promise<boolean> {
    return emTransacao(async (tx) => {
      const r = await tx
        .delete(familiaMembros)
        .where(and(eq(familiaMembros.userId, responsavel), eq(familiaMembros.membroUserId, menor)))
        .returning({ id: familiaMembros.id })
      if (r.length === 0) return false
      await tx.delete(familiaAtividadeDia).where(eq(familiaAtividadeDia.userId, menor))
      return true
    })
  },

  /**
   * Grava as contagens do dia do menor (a mais recente vence) e apaga o que passou de `diasGuardados` dias. Só números.
   * O chamador já provou que o menor está num grupo.
   */
  async relatar(
    menor: UserId,
    a: { dia: string; aoVivoMin: number; revisoes: number; metas: number },
    diasGuardados: number,
    agora = Date.now(),
  ): Promise<void> {
    await emTransacao(async (tx) => {
      await tx
        .insert(familiaAtividadeDia)
        .values({
          userId: menor,
          dia: a.dia,
          aoVivoMin: a.aoVivoMin,
          revisoes: a.revisoes,
          metas: a.metas,
          atualizadoEm: agora,
        })
        .onConflictDoUpdate({
          target: [familiaAtividadeDia.userId, familiaAtividadeDia.dia],
          set: { aoVivoMin: a.aoVivoMin, revisoes: a.revisoes, metas: a.metas, atualizadoEm: agora },
        })
      const corte = new Date(agora - diasGuardados * DIA_MS).toISOString().slice(0, 10)
      await tx
        .delete(familiaAtividadeDia)
        .where(and(eq(familiaAtividadeDia.userId, menor), lt(familiaAtividadeDia.dia, corte)))
    })
  },

  /** As contagens dos menores `menores` entre `de` e `ate` (inclusive). Só números e datas. */
  async atividade(menores: readonly UserId[], de: string, ate: string): Promise<AtividadeGravada[]> {
    if (menores.length === 0) return []
    const rows = await db
      .select()
      .from(familiaAtividadeDia)
      .where(and(inArray(familiaAtividadeDia.userId, [...menores]), sql`${familiaAtividadeDia.dia} >= ${de}`))
    return rows.filter((r) => r.dia <= ate)
  },

  /** Apaga as contagens do menor (sem tirá-lo do grupo). */
  async apagarAtividade(menor: UserId): Promise<void> {
    await db.delete(familiaAtividadeDia).where(eq(familiaAtividadeDia.userId, menor))
  },
}
