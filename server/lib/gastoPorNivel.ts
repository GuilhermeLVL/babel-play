/**
 * O GASTO DE IA POR NÍVEL E POR VOZ (openspec `economia-de-uso`, tarefa 1.2). O `gasto_de_ia` soma o custo do mês e do dia sem
 * dizer DE QUÊ; o portão da Fase 0 precisa do custo por minuto de rápida, nuance e polimento e por hora de voz. Aqui cada chamada
 * entregue soma também em `gasto_de_ia_por_nivel` (dia UTC × categoria), com as unidades em que o provedor cobra: tokens (níveis),
 * caracteres (voz) ou segundos faturados (STT).
 *
 * Conta do SERVIÇO, como o `gasto_de_ia`: nenhuma pessoa, nenhum texto. Só com a flag `medicao_de_uso` ligada; a chamada não tem
 * `req` (vem do fim do pedido de IA), então vale o interruptor mestre da flag (`habilitada`), sem as regras de público, e a lista
 * do dev local (`flagsLigadasNoDev`). Desligada, nada é gravado. Best-effort: falha aqui só loga, a chamada já foi paga.
 */
import type { CategoriaDoGasto } from '../../src/core/economia/medicaoDeUso'
import { FLAG_MEDICAO_DE_USO } from '../../src/core/planos'
import { medicaoDeUsoRepo } from '../db/repositories/medicaoDeUso'
import { definicoesDasFlags, flagsLigadasNoDev } from './flags'
import { log } from './logger'

/** A medição está ligada para o serviço? Flag ausente ou banco fora = desligada. */
export async function medicaoLigadaNoServico(): Promise<boolean> {
  try {
    if (flagsLigadasNoDev().has(FLAG_MEDICAO_DE_USO)) return true
    return (await definicoesDasFlags()).find((d) => d.chave === FLAG_MEDICAO_DE_USO)?.habilitada === true
  } catch {
    return false
  }
}

/** O que a chamada diz de si para o gasto por nível. */
export interface NivelDoGasto {
  categoria: CategoriaDoGasto
  /** Tokens (níveis da tradução), caracteres (voz) ou segundos faturados (STT). */
  unidades: number
}

/** Soma o custo de UMA chamada entregue na categoria do dia UTC. Nada com a flag desligada. */
export async function registrarGastoPorNivel(nivel: NivelDoGasto, custoUsd: number, agora = Date.now()): Promise<void> {
  if (!Number.isFinite(custoUsd) || custoUsd <= 0) return
  if (!(await medicaoLigadaNoServico())) return
  try {
    await medicaoDeUsoRepo.somarGasto(
      new Date(agora).toISOString().slice(0, 10),
      nivel.categoria,
      custoUsd * 1_000_000,
      nivel.unidades,
      agora,
    )
  } catch (err) {
    log('error', { event: 'ia_gasto_por_nivel_falhou', error: String((err as Error)?.message ?? err).slice(0, 120) })
  }
}
