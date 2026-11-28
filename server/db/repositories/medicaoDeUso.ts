/**
 * AS CONTAGENS DA MEDIÇÃO DE USO (migração PG 0061; openspec `economia-de-uso`, tarefas 1.1 e 1.2) — só aritmética atômica.
 * Sem `user_id` em nenhuma das duas tabelas: quem chama soma uma pessoa numa célula, ou um custo numa categoria, e nada mais.
 * A política (flag, supressão, faixas) mora em `server/lib/medicaoDeUso.ts` e em `src/core/economia/medicaoDeUso.ts`.
 */
import { and, gte, lte, sql } from 'drizzle-orm'

import type { CategoriaDoGasto, Celula, LinhaContada } from '../../../src/core/economia/medicaoDeUso'
import { db } from '../db'
import { gastoDeIaPorNivel, medicaoDeUsoDiaria } from '../schema'

export interface LinhaDeGasto {
  dia: string
  categoria: string
  microUsd: number
  chamadas: number
  unidades: number
}

export const medicaoDeUsoRepo = {
  /**
   * Soma UMA pessoa em cada célula do dia, numa instrução só (um `INSERT` de várias linhas com `ON CONFLICT`): ou todas as
   * células do relato somam, ou nenhuma. Sem horário: a tabela não guarda quando a pessoa relatou.
   */
  async somarPessoa(dia: string, celulas: readonly Celula[]): Promise<void> {
    if (celulas.length === 0) return
    await db
      .insert(medicaoDeUsoDiaria)
      .values(celulas.map((c) => ({ dia, dimensao: c.dimensao, valor: c.valor, pessoas: 1 })))
      .onConflictDoUpdate({
        target: [medicaoDeUsoDiaria.dia, medicaoDeUsoDiaria.dimensao, medicaoDeUsoDiaria.valor],
        set: { pessoas: sql`${medicaoDeUsoDiaria.pessoas} + 1` },
      })
  },

  /** As células da janela `[de, ate]` (dias `AAAA-MM-DD`, inclusive). */
  async celulas(de: string, ate: string): Promise<LinhaContada[]> {
    const rows = await db
      .select()
      .from(medicaoDeUsoDiaria)
      .where(and(gte(medicaoDeUsoDiaria.dia, de), lte(medicaoDeUsoDiaria.dia, ate)))
    return rows.map((r) => ({ dia: r.dia, dimensao: r.dimensao, valor: r.valor, pessoas: r.pessoas }))
  },

  /** Soma um custo (microdólares inteiros) e as unidades dele na categoria do dia UTC. */
  async somarGasto(
    dia: string,
    categoria: CategoriaDoGasto,
    microUsd: number,
    unidades: number,
    agora = Date.now(),
  ): Promise<void> {
    const valor = Math.max(0, Math.round(microUsd))
    const qtd = Math.max(0, Math.round(unidades))
    await db
      .insert(gastoDeIaPorNivel)
      .values({ dia, categoria, microUsd: valor, chamadas: 1, unidades: qtd, atualizadoEm: agora })
      .onConflictDoUpdate({
        target: [gastoDeIaPorNivel.dia, gastoDeIaPorNivel.categoria],
        set: {
          microUsd: sql`${gastoDeIaPorNivel.microUsd} + ${valor}`,
          chamadas: sql`${gastoDeIaPorNivel.chamadas} + 1`,
          unidades: sql`${gastoDeIaPorNivel.unidades} + ${qtd}`,
          atualizadoEm: agora,
        },
      })
  },

  /** O gasto por categoria na janela `[de, ate]`. */
  async gastos(de: string, ate: string): Promise<LinhaDeGasto[]> {
    const rows = await db
      .select()
      .from(gastoDeIaPorNivel)
      .where(and(gte(gastoDeIaPorNivel.dia, de), lte(gastoDeIaPorNivel.dia, ate)))
    return rows.map((r) => ({
      dia: r.dia,
      categoria: r.categoria,
      microUsd: r.microUsd,
      chamadas: r.chamadas,
      unidades: r.unidades,
    }))
  },
}
