/**
 * A MATRIZ DE PLANOS SEGUE A FLAG `venda_planos_v5` NO SERVIDOR (openspec `economia-de-uso`, D9: a v5 substitui os planos de hoje).
 *
 * É uma chave GLOBAL do processo (`definirMatrizV5`, em `src/core/planos.ts`): vale a flag `habilitada`, sem olhar regra de
 * porcentagem, de plano ou de id. Atualizada (1) toda vez que `server/lib/flags.ts` lê as definições do banco e (2) antes de resolver
 * o plano e de casar um pagamento (`garantirMatrizDePlanos`, cache de 30 s). Mora aqui, e não em `flags.ts`, porque `flags.ts`
 * importa o plano do usuário (`entitlements.ts`) e `entitlements.ts` precisa chamar isto: um ciclo.
 *
 * Banco fora: a matriz fica como está (a de hoje, no estado de fábrica). O dev local acende a flag por `FLAGS_LIGADAS_NO_DEV`, com
 * as mesmas travas de `flagsLigadasNoDev` (fora de produção, sem login, fora do Worker).
 */
import { definirMatrizV5, FLAG_VENDA_PLANOS_V5 } from '../../src/core/planos'
import { flagsRepo } from '../db/repositories/flags'
import { authRequired } from './auth'
import { ehWorker } from './runtime'

const TTL_MS = 30_000
let valeAte = 0

function ligadaNoDev(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV === 'production' || authRequired(env) || ehWorker()) return false
  return (env.FLAGS_LIGADAS_NO_DEV ?? '').split(',').some((c) => c.trim() === FLAG_VENDA_PLANOS_V5)
}

/** Liga ou desliga a matriz v5 neste processo, pela flag como o banco a tem. */
export function aplicarMatrizDePlanos(habilitada: boolean): void {
  definirMatrizV5(habilitada || ligadaNoDev())
  valeAte = Date.now() + TTL_MS
}

/** Esquece o que sabe: a próxima chamada de `garantirMatrizDePlanos` vai ao banco. Chamado quando uma flag é escrita. */
export function esquecerMatrizDePlanos(): void {
  valeAte = 0
}

/** A matriz está de acordo com a flag (lida do banco no máximo a cada 30 s)? Nunca lança. */
export async function garantirMatrizDePlanos(): Promise<void> {
  if (Date.now() < valeAte) return
  try {
    aplicarMatrizDePlanos((await flagsRepo.ler(FLAG_VENDA_PLANOS_V5))?.habilitada === true)
  } catch {
    /* banco fora: a matriz fica como está */
  }
}
