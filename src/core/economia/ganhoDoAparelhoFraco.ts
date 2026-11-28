/**
 * O GANHO DE NUVEM DO APARELHO FRACO (openspec `economia-de-uso`, D4/3.4) — a regra pura.
 *
 * Só a META DO DIA rende nuvem (2 min por meta, o resultado do estudo e nunca o tempo de uso: Decreto 12.880/2026, art. 9º),
 * até 20 min por mês, e o ganho fica GUARDADO como saldo de no máximo 60 min: acima disso não acumula. O custo acumulado
 * por conta fica em ≤ R$ 0,33. O que entra no saldo é medido em SEGUNDOS, a unidade do contador de STT do alívio.
 */
import { NUVEM_DO_APARELHO_FRACO } from '../planos';

/**
 * Quantos segundos a meta de hoje credita: o ganho de uma meta, limitado pelo que ainda cabe no mês (20 min) e no saldo
 * (60 min). Nunca negativo; 0 quando já está cheio.
 */
export function segundosDeGanhoPorMeta(estado: { ganhoDoMesSeg: number; saldoSeg: number }): number {
  const porMeta = NUVEM_DO_APARELHO_FRACO.ganhoPorMetaMin * 60;
  const cabeNoMes = NUVEM_DO_APARELHO_FRACO.ganhoTetoMesMin * 60 - Math.max(0, estado.ganhoDoMesSeg);
  const cabeNoSaldo = NUVEM_DO_APARELHO_FRACO.saldoGanhoMaxMin * 60 - Math.max(0, estado.saldoSeg);
  return Math.max(0, Math.min(porMeta, cabeNoMes, cabeNoSaldo));
}
