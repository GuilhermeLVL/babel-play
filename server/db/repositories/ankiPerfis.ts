/**
 * OS PERFIS DE MAPEAMENTO DO ANKI NA CONTA (migração PG 0072; openspec `motor-anki-mapeador` 3.3). Só `hash -> papéis`: nenhum
 * conteúdo de nota. Toda consulta é por `user_id` (posse), e o teto por conta derruba o perfil mais antigo.
 */
import { and, asc, desc, eq, sql } from 'drizzle-orm'

import type { UserId } from '../../lib/authContext'
import { db } from '../db'
import { ankiPerfisDeMapeamento } from '../schema'

export const MAXIMO_DE_PERFIS_NA_CONTA = 50

export interface PerfilNaConta {
  estruturaHash: string
  papeis: string[]
  atualizadoEm: number
}

function lerPapeis(texto: string): string[] | null {
  try {
    const v = JSON.parse(texto) as unknown
    return Array.isArray(v) && v.every((p) => typeof p === 'string') ? (v as string[]) : null
  } catch {
    return null
  }
}

export const ankiPerfisRepo = {
  async listar(userId: UserId): Promise<PerfilNaConta[]> {
    const linhas = await db
      .select()
      .from(ankiPerfisDeMapeamento)
      .where(eq(ankiPerfisDeMapeamento.userId, userId))
      .orderBy(desc(ankiPerfisDeMapeamento.atualizadoEm))
      .limit(MAXIMO_DE_PERFIS_NA_CONTA)
    const saida: PerfilNaConta[] = []
    for (const l of linhas) {
      const papeis = lerPapeis(l.papeis)
      if (papeis) saida.push({ estruturaHash: l.estruturaHash, papeis, atualizadoEm: Number(l.atualizadoEm) })
    }
    return saida
  },

  /** Grava (upsert) e, passando do teto, apaga o mais antigo. */
  async gravar(userId: UserId, estruturaHash: string, papeis: string[], agora = Date.now()): Promise<void> {
    await db
      .insert(ankiPerfisDeMapeamento)
      .values({ userId, estruturaHash, papeis: JSON.stringify(papeis), atualizadoEm: agora })
      .onConflictDoUpdate({
        target: [ankiPerfisDeMapeamento.userId, ankiPerfisDeMapeamento.estruturaHash],
        set: { papeis: JSON.stringify(papeis), atualizadoEm: agora },
      })
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(ankiPerfisDeMapeamento)
      .where(eq(ankiPerfisDeMapeamento.userId, userId))
    if (Number(n) > MAXIMO_DE_PERFIS_NA_CONTA) {
      const velhos = await db
        .select({ h: ankiPerfisDeMapeamento.estruturaHash })
        .from(ankiPerfisDeMapeamento)
        .where(eq(ankiPerfisDeMapeamento.userId, userId))
        .orderBy(asc(ankiPerfisDeMapeamento.atualizadoEm))
        .limit(Number(n) - MAXIMO_DE_PERFIS_NA_CONTA)
      for (const v of velhos)
        await db
          .delete(ankiPerfisDeMapeamento)
          .where(and(eq(ankiPerfisDeMapeamento.userId, userId), eq(ankiPerfisDeMapeamento.estruturaHash, v.h)))
    }
  },

  /** Idempotente: apagar o que não existe também dá certo. */
  async apagar(userId: UserId, estruturaHash: string): Promise<void> {
    await db
      .delete(ankiPerfisDeMapeamento)
      .where(and(eq(ankiPerfisDeMapeamento.userId, userId), eq(ankiPerfisDeMapeamento.estruturaHash, estruturaHash)))
  },
}
