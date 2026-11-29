/**
 * OS DOIS EXTRAS DO ALÍVIO DO APARELHO FRACO (openspec `economia-de-uso`, D4; tarefas 3.4 e 3.5), no servidor:
 *
 *  1. O SALDO DE GANHOS: cada META DO DIA fechada credita 2 min de nuvem (`segundosDeGanhoPorMeta`: até 20 min por mês, saldo
 *     de no máximo 60 min). É IDEMPOTENTE POR DIA (uma meta por dia local, reenvio não credita de novo) e derivado de dois
 *     contadores que só crescem (creditado e consumido), então o saldo nunca é um campo mutável e o consumo é uma reserva
 *     atômica contra o creditado. O resultado que o dispara (a meta) é conferido por quem chama no SERVIDOR; nada aqui lê
 *     tempo de uso.
 *  2. AS LEGENDAS PRONTAS NA NUVEM (flag `legendas_prontas_na_nuvem`): a legenda que o vídeo já traz, traduzida como TEXTO no
 *     nível `rapida`, FORA da franquia (nenhum contador da franquia muda), com teto por conta (60 mil tokens e US$ 0,01 por
 *     mês) e dentro do POOL DIÁRIO do alívio (≤ 20% do orçamento do dia): com o pool cheio, nada sai. Aqui só ficam as
 *     reservas e o registro de custo; nenhum áudio passa por este arquivo.
 *
 * Folha: só repositório e core. Leitura que falha LANÇA (falha fechada, como as cotas).
 */
import { segundosDeGanhoPorMeta } from '../../src/core/economia/ganhoDoAparelhoFraco'
import { LEGENDAS_PRONTAS, NUVEM_DO_APARELHO_FRACO } from '../../src/core/planos'
import { usageCountersRepo } from '../db/repositories/usageCounters'
import { asUserId, type UserId } from './authContext'
import { CHAVE_POOL_DO_ALIVIO, METRIC_GASTO_DO_POOL, poolDoAlivioDoDiaUsd } from './nuvemDeAlivio'

export const METRIC_GANHO_META_DIA = 'alivio_ganho_meta_dia'
export const METRIC_GANHO_CREDITADO_SEG = 'alivio_ganho_creditado_seg'
export const METRIC_GANHO_CONSUMIDO_SEG = 'alivio_ganho_consumido_seg'
export const METRIC_GANHO_DO_MES_SEG = 'alivio_ganho_mes_seg'
export const METRIC_LEGENDA_PRONTA_TOKENS = 'legenda_pronta_tokens'
export const METRIC_LEGENDA_PRONTA_MICRO_USD = 'legenda_pronta_micro_usd'
/** A janela do saldo: não vira com o mês (o ganho guardado acompanha a conta). */
const JANELA_DO_SALDO = 'saldo'

const mesDe = (agora: number): string => new Date(agora).toISOString().slice(0, 7)
const diaDe = (agora: number): string => new Date(agora).toISOString().slice(0, 10)
const micro = (usd: number): number => Math.max(0, Math.round(usd * 1_000_000))

/** O saldo de nuvem ganho (segundos): o que foi creditado menos o que já foi usado. */
export async function saldoDeGanhos(userId: UserId): Promise<number> {
  const [creditado, consumido] = await Promise.all([
    usageCountersRepo.get(userId, METRIC_GANHO_CREDITADO_SEG, JANELA_DO_SALDO),
    usageCountersRepo.get(userId, METRIC_GANHO_CONSUMIDO_SEG, JANELA_DO_SALDO),
  ])
  return Math.max(0, creditado - consumido)
}

/**
 * Credita a meta do `diaLocal` (`AAAA-MM-DD`, o dia da conta). Devolve os segundos creditados: 0 se a meta desse dia já foi
 * creditada (idempotente) ou se o mês/saldo estão cheios.
 */
export async function creditarGanhoDeMeta(userId: UserId, diaLocal: string, agora = Date.now()): Promise<number> {
  // A marca do dia vem PRIMEIRO: a mesma meta reenviada, ou duas abas ao mesmo tempo, creditam uma vez só.
  if (!(await usageCountersRepo.reserve(userId, METRIC_GANHO_META_DIA, diaLocal, 1, 1))) return 0
  const mes = mesDe(agora)
  const [ganhoDoMesSeg, saldoSeg] = await Promise.all([
    usageCountersRepo.get(userId, METRIC_GANHO_DO_MES_SEG, mes),
    saldoDeGanhos(userId),
  ])
  const seg = segundosDeGanhoPorMeta({ ganhoDoMesSeg, saldoSeg })
  if (seg <= 0) return 0
  /* O TETO DO MÊS é decidido na MESMA instrução que soma (revisão de segurança da onda A, 29/11/2026): metas de dias diferentes
     chegando juntas liam o mesmo `ganhoDoMesSeg` e creditavam todas, passando dos 20 min. Quem perde a corrida não credita. */
  const tetoDoMes = NUVEM_DO_APARELHO_FRACO.ganhoTetoMesMin * 60
  if (!(await usageCountersRepo.reserve(userId, METRIC_GANHO_DO_MES_SEG, mes, tetoDoMes, seg))) return 0
  await usageCountersRepo.increment(userId, METRIC_GANHO_CREDITADO_SEG, JANELA_DO_SALDO, seg)
  return seg
}

/** Gasta `segundos` do saldo, numa reserva atômica contra o creditado. `false` = o saldo não cobre (nada é gasto). */
export async function consumirGanho(userId: UserId, segundos: number): Promise<boolean> {
  const creditado = await usageCountersRepo.get(userId, METRIC_GANHO_CREDITADO_SEG, JANELA_DO_SALDO)
  return usageCountersRepo.reserve(userId, METRIC_GANHO_CONSUMIDO_SEG, JANELA_DO_SALDO, creditado, segundos)
}

/** A reserva feita leva o MÊS em que foi contada: a devolução e o acerto voltam para ele, mesmo que o mês vire no meio. */
export type ReservaDaLegendaPronta = { cabe: true; mes: string } | { cabe: false; recusa: 'tokens' | 'usd' | 'pool' }

/** O pool diário do alívio já foi todo gasto? (O mesmo teto da franquia: legendas prontas, franquia e ganhos somam nele.) */
export async function poolDoAlivioEsgotado(agora = Date.now()): Promise<boolean> {
  const gasto = await usageCountersRepo.get(asUserId(CHAVE_POOL_DO_ALIVIO), METRIC_GASTO_DO_POOL, diaDe(agora))
  return gasto >= micro(poolDoAlivioDoDiaUsd())
}

/**
 * Reserva `tokens` de legenda pronta da conta no mês: recusa se o pool do dia acabou, se o dólar do mês da conta (US$ 0,01)
 * já foi gasto, ou se os tokens (60 mil) não cabem. NÃO toca nenhum contador da franquia do alívio.
 */
export async function reservarLegendaPronta(
  userId: UserId,
  tokens: number,
  agora = Date.now(),
): Promise<ReservaDaLegendaPronta> {
  if (await poolDoAlivioEsgotado(agora)) return { cabe: false, recusa: 'pool' }
  const mes = mesDe(agora)
  if (
    (await usageCountersRepo.get(userId, METRIC_LEGENDA_PRONTA_MICRO_USD, mes)) >=
    micro(LEGENDAS_PRONTAS.tetoUsdMesPorConta)
  ) {
    return { cabe: false, recusa: 'usd' }
  }
  if (
    !(await usageCountersRepo.reserve(
      userId,
      METRIC_LEGENDA_PRONTA_TOKENS,
      mes,
      LEGENDAS_PRONTAS.tokensMesPorConta,
      tokens,
    ))
  ) {
    return { cabe: false, recusa: 'tokens' }
  }
  return { cabe: true, mes }
}

/** Devolve os tokens de uma reserva que não virou tradução (o provedor falhou), no MÊS DA RESERVA (`reserva.mes`). */
export async function estornarLegendaPronta(userId: UserId, tokens: number, mes: string): Promise<void> {
  await usageCountersRepo.refund(userId, METRIC_LEGENDA_PRONTA_TOKENS, mes, tokens)
}

/** Acerta a reserva pelo número REAL de tokens do provedor: devolve o que sobrou ou soma o que passou. */
export async function acertarLegendaPronta(
  userId: UserId,
  reservados: number,
  reais: number,
  mes: string,
): Promise<void> {
  const diferenca = Math.round(reservados) - Math.round(Number.isFinite(reais) ? Math.max(0, reais) : 0)
  if (diferenca > 0) await usageCountersRepo.refund(userId, METRIC_LEGENDA_PRONTA_TOKENS, mes, diferenca)
  else if (diferenca < 0) await usageCountersRepo.increment(userId, METRIC_LEGENDA_PRONTA_TOKENS, mes, -diferenca)
}

/** Soma o custo ESTIMADO (US$) de uma legenda pronta entregue: na conta (teto do mês) e no pool do dia do alívio. */
export async function registrarCustoDaLegendaPronta(userId: UserId, usd: number, agora = Date.now()): Promise<void> {
  const valor = micro(usd)
  if (!(valor > 0)) return
  await usageCountersRepo.increment(userId, METRIC_LEGENDA_PRONTA_MICRO_USD, mesDe(agora), valor)
  await usageCountersRepo.increment(asUserId(CHAVE_POOL_DO_ALIVIO), METRIC_GASTO_DO_POOL, diaDe(agora), valor)
}
