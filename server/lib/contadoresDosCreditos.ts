/**
 * O QUE O CRÉDITO PAGOU NO GRÁTIS: os contadores da nuvem paga com créditos de uso por quem não tem plano (change
 * `creditos-valor-livre`, design §2). O razão dos créditos continua em `usoCreditosRepo`; aqui fica só o que limita o GASTO.
 *
 * TUDO SAI DO QUE FOI PAGO, sem mês: cada minuto debitado soma créditos-segundo (os segundos da fala vezes os créditos por minuto do
 * nível), e deles saem os dois tetos:
 *   - os TOKENS da tradução que acompanha a fala (`tokensPorCredito`), reservados na mesma instrução que decide;
 *   - o DÓLAR (`tetoUsdPorCredito`). Na transcrição conta também o saldo, que ainda vai ser debitado; na tradução só o que já foi
 *     debitado, porque ela não debita nada e, com o saldo na conta, quem nunca gasta traduziria de graça para sempre.
 *
 * FALHA FECHADA: a leitura que falha LANÇA, e quem chama responde 503. Folha: só repositório e core.
 */
import { CREDITOS_DE_USO } from '../../src/core/planos'
import { usageCountersRepo } from '../db/repositories/usageCounters'
import type { UserId } from './authContext'
import { log } from './logger'

export const METRIC_CREDITOS_SEGUNDOS = 'creditos_gratis_segundos'
export const METRIC_CREDITOS_TOKENS = 'creditos_gratis_llm_tokens'
export const METRIC_CREDITOS_GASTO_MICRO_USD = 'creditos_gratis_gasto_micro_usd'
/** A janela não vira com o mês: o crédito não vence, e o teto dele também não. */
export const JANELA_DOS_CREDITOS = 'saldo'

const micro = (usd: number): number => Math.max(0, Math.round(usd * 1_000_000))

/** Os créditos já debitados no Grátis, arredondados para cima (o crédito em curso conta inteiro). */
export async function creditosJaPagos(userId: UserId): Promise<number> {
  return Math.ceil((await usageCountersRepo.get(userId, METRIC_CREDITOS_SEGUNDOS, JANELA_DOS_CREDITOS)) / 60)
}

export async function somarCreditosPagos(userId: UserId, creditosSegundo: number): Promise<void> {
  await usageCountersRepo.increment(userId, METRIC_CREDITOS_SEGUNDOS, JANELA_DOS_CREDITOS, creditosSegundo)
}

export async function devolverCreditosPagos(userId: UserId, creditosSegundo: number): Promise<void> {
  await usageCountersRepo.refund(userId, METRIC_CREDITOS_SEGUNDOS, JANELA_DOS_CREDITOS, creditosSegundo)
}

/** O teto de tokens da tradução: o que os minutos já pagos cobrem. Sem minuto pago, zero. */
export async function tetoDeTokensDosCreditos(userId: UserId): Promise<number> {
  return (await creditosJaPagos(userId)) * CREDITOS_DE_USO.tokensPorCredito
}

/** O gasto em dólar ainda cabe no que foi pago? `saldo`: os créditos por gastar, só para a transcrição (ela os debita). */
export async function cabeNoTetoDosCreditos(userId: UserId, saldo = 0): Promise<boolean> {
  const [pagos, gasto] = await Promise.all([
    creditosJaPagos(userId),
    usageCountersRepo.get(userId, METRIC_CREDITOS_GASTO_MICRO_USD, JANELA_DOS_CREDITOS),
  ])
  const teto = micro((pagos + Math.max(0, saldo)) * CREDITOS_DE_USO.tetoUsdPorCredito)
  if (gasto < teto) return true
  if (teto > 0)
    log('warn', { event: 'creditos_teto_usd_atingido', gastoUsd: gasto / 1e6, tetoUsd: teto / 1e6, status: 402 })
  return false
}

/** Soma o custo de uma chamada ENTREGUE. Best-effort, como os outros registros: a chamada já foi feita. */
export async function registrarGastoDosCreditos(userId: UserId, usd: number): Promise<void> {
  if (!(usd > 0)) return
  try {
    await usageCountersRepo.increment(userId, METRIC_CREDITOS_GASTO_MICRO_USD, JANELA_DOS_CREDITOS, micro(usd))
  } catch (err) {
    log('error', {
      event: 'creditos_gasto_registro_falhou',
      error: String((err as Error)?.message ?? err).slice(0, 120),
    })
  }
}
