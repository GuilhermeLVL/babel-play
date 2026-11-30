/**
 * A IA DE ESTUDO NO SERVIDOR (planos v4, etapa 2) — QUEM PODE explicar uma frase ou resumir uma sessão, e de que
 * franquia sai: a do PLANO (`explicacoesMes`/`resumosMes` em `src/core/planos.ts`) ou a AMOSTRA do Grátis
 * (`AMOSTRA_DE_IA`: 5 explicações por dia, 1 resumo por semana).
 *
 * A AMOSTRA É FRANQUIA PRÓPRIA, como a nuvem de alívio (`nuvemDeAlivio.ts`): contadores À PARTE em `usage_counters`,
 * e o `free` da matriz continua sem `managedCloudLlm` e com `tokensMes: 0` — nada aqui abre tutor, Nuance ou
 * polimento para o Grátis. Quem assina no meio do dia não começa o plano com a amostra descontada, e vice-versa. A
 * amostra só conta CHAMADAS; o teto de tokens por chamada é o `maxTokens` da função (`funcoesDeIa.ts`), e a chamada
 * passa pela admissão (faixa `gratis`) e pelo orçamento global como qualquer outra (`explicarFrase.ts`).
 *
 * O POOL DIÁRIO GLOBAL da amostra (`AMOSTRA_DE_IA.poolChamadasDia`, dia UTC, somando todas as contas Grátis), no
 * molde do pool do alívio: é o teto de custo da amostra na base inteira. Esgotado, o mesmo `amostra_acabou` (o
 * cliente não precisa distinguir), e a franquia individual que tinha sido reservada volta.
 *
 * RESERVA ANTES, ESTORNO SÓ SE O PROVEDOR NÃO RESPONDEU — `reservarUsoDeEstudo` decide e conta na MESMA instrução
 * (`usageCountersRepo.reserve`); quem chama devolve com `estornarUsoDeEstudo` quando NENHUM provedor respondeu (falha
 * antes da chamada, ou todas as pernas falharam ou estouraram o tempo). A resposta malformada foi cobrada e CONSOME o
 * uso: senão um texto que manda o modelo quebrar o JSON daria chamadas sem fim.
 *
 * FALHA FECHADA: contador que não responde lança `ContadorIndisponivel` (o núcleo responde 503); o estorno é
 * best-effort (só loga), como os outros — falhar nele erra a favor do dono.
 *
 * QUEM NÃO TEM: o convidado (sem conta, sem aferição de idade) e qualquer plano com a cota zerada que não seja o
 * Grátis recebem `sem_plano`. O self-host (`null` na matriz) não conta nada.
 */
import { AMOSTRA_DE_IA, type PlanoEfetivo, quotasQueNaoMudam } from '../../src/core/planos'
import { usageCountersRepo } from '../db/repositories/usageCounters'
import { asUserId, type UserId } from './authContext'
import { contaDoPool } from './entitlements'
import { log } from './logger'
import {
  CHAVE_DO_POOL_DA_AMOSTRA,
  ContadorIndisponivel,
  janelaDaCota,
  janelaDaSemana,
  janelaDoDia,
  METRIC_AMOSTRA_EXPLICACOES_DIA,
  METRIC_AMOSTRA_POOL_DIA,
  METRIC_AMOSTRA_RESUMOS_SEMANA,
  METRIC_ESCRITAS_MES,
  METRIC_EXPLICACOES_MES,
  METRIC_RESUMOS_MES,
} from './usageQuota'

export {
  CHAVE_DO_POOL_DA_AMOSTRA,
  janelaDaSemana,
  METRIC_AMOSTRA_EXPLICACOES_DIA,
  METRIC_AMOSTRA_POOL_DIA,
  METRIC_AMOSTRA_RESUMOS_SEMANA,
  METRIC_ESCRITAS_MES,
  METRIC_EXPLICACOES_MES,
  METRIC_RESUMOS_MES,
}

/** O que se pede à IA de estudo. */
export type TipoDeEstudo = 'explicacao' | 'resumo'

/** De que franquia saiu: o plano pago, ou a amostra do Grátis. */
export type OrigemDoEstudo = 'plano' | 'amostra'

/** Por que não: sem a capacidade (convidado), a amostra (da conta ou o pool do dia) acabou, ou a cota do mês do plano. */
export type MotivoSemEstudo = 'sem_plano' | 'amostra_acabou' | 'cota_do_mes'

/**
 * A reserva feita: a origem, o que sobra na amostra (`null` no plano: a tela não mostra contagem a quem paga) e
 * ONDE ela foi contada (`metrica`/`janela`, `null` quando nada foi contado — o self-host; `janelaDoPool`, o dia UTC
 * do pool global, só na amostra), para o estorno voltar para as mesmas janelas mesmo que o dia vire no meio do pedido.
 */
export interface ReservaDeEstudo {
  ok: true
  origem: OrigemDoEstudo
  restanteNaAmostra: number | null
  metrica: string | null
  janela: string | null
  janelaDoPool: string | null
  /** De QUEM é o contador do mês reservado: o responsável, para o menor que herda a Família (o pool); ausente = a própria conta. */
  conta?: UserId
}

export type ResultadoDaReservaDeEstudo = ReservaDeEstudo | { ok: false; motivo: MotivoSemEstudo }

/** A chave do pool global no lugar do `user_id` (como o pool do alívio). */
const POOL = asUserId(CHAVE_DO_POOL_DA_AMOSTRA)

const QUOTA_DO_TIPO = { explicacao: 'explicacoesMes', resumo: 'resumosMes' } as const
const METRICA_DO_MES = { explicacao: METRIC_EXPLICACOES_MES, resumo: METRIC_RESUMOS_MES } as const

/** O teto e a janela da amostra para o tipo: explicações no dia local, resumos na semana desse dia. */
async function janelaDaAmostra(
  userId: UserId,
  tipo: TipoDeEstudo,
): Promise<{ metrica: string; janela: string; teto: number }> {
  const dia = await janelaDoDia(userId)
  return tipo === 'explicacao'
    ? { metrica: METRIC_AMOSTRA_EXPLICACOES_DIA, janela: dia, teto: AMOSTRA_DE_IA.explicacoesDia }
    : { metrica: METRIC_AMOSTRA_RESUMOS_SEMANA, janela: janelaDaSemana(dia), teto: AMOSTRA_DE_IA.resumosSemana }
}

/** A janela do pool global: o dia UTC (como o pool do alívio). */
export const janelaDoPoolDaAmostra = (agora = Date.now()): string => new Date(agora).toISOString().slice(0, 10)

/** Reserva a franquia da conta e, depois, a vaga no pool do dia; sem vaga, devolve a da conta. */
async function reservarNaAmostra(userId: UserId, tipo: TipoDeEstudo): Promise<ResultadoDaReservaDeEstudo> {
  const { metrica, janela, teto } = await janelaDaAmostra(userId, tipo)
  if (!(await usageCountersRepo.reserve(userId, metrica, janela, teto, 1)))
    return { ok: false, motivo: 'amostra_acabou' }
  const janelaDoPool = janelaDoPoolDaAmostra()
  let noPool = false
  try {
    noPool = await usageCountersRepo.reserve(
      POOL,
      METRIC_AMOSTRA_POOL_DIA,
      janelaDoPool,
      AMOSTRA_DE_IA.poolChamadasDia,
      1,
    )
  } finally {
    if (!noPool) await usageCountersRepo.refund(userId, metrica, janela, 1)
  }
  if (!noPool) return { ok: false, motivo: 'amostra_acabou' }
  /* Só exibição (a decisão já foi a do `reserve`): quantas sobram na conta depois desta. */
  const usadas = await usageCountersRepo.get(userId, metrica, janela)
  return { ok: true, origem: 'amostra', restanteNaAmostra: Math.max(0, teto - usadas), metrica, janela, janelaDoPool }
}

/**
 * RESERVA uma explicação (ou um resumo) ANTES de chamar o provedor. `plano` é o plano EFETIVO já resolvido (o do
 * teste de 3 dias conta como o plano dele). Falha de infra → `ContadorIndisponivel`.
 */
export async function reservarUsoDeEstudo(
  userId: UserId,
  plano: PlanoEfetivo,
  tipo: TipoDeEstudo,
): Promise<ResultadoDaReservaDeEstudo> {
  try {
    if (plano === 'free') return await reservarNaAmostra(userId, tipo)
    const teto = quotasQueNaoMudam(plano)[QUOTA_DO_TIPO[tipo]]
    if (teto === null)
      return { ok: true, origem: 'plano', restanteNaAmostra: null, metrica: null, janela: null, janelaDoPool: null }
    if (!(teto > 0)) return { ok: false, motivo: 'sem_plano' }
    const metrica = METRICA_DO_MES[tipo]
    const conta = await contaDoPool(userId)
    const janela = await janelaDaCota(conta)
    if (!(await usageCountersRepo.reserve(conta, metrica, janela, teto, 1))) return { ok: false, motivo: 'cota_do_mes' }
    return { ok: true, origem: 'plano', restanteNaAmostra: null, metrica, janela, janelaDoPool: null, conta }
  } catch (err) {
    log('error', { event: 'ia_de_estudo_contador_falhou', error: String((err as Error)?.message ?? err).slice(0, 120) })
    throw new ContadorIndisponivel(err)
  }
}

/**
 * RESERVA UM RETORNO DA ESCRITA da Leitura ativa (`escritasMes`), antes de chamar o provedor. Sem amostra: o Grátis, o
 * convidado e o teste de 3 dias (`emTeste`) recebem `sem_plano` e ficam com a conferência no aparelho. Esgotada, a
 * `cota_do_mes`. Self-host (`null`) não conta. Falha de infra → `ContadorIndisponivel`. Devolve-se com
 * `estornarUsoDeEstudo`, como as outras.
 */
export async function reservarEscrita(
  userId: UserId,
  plano: PlanoEfetivo,
  emTeste: boolean,
): Promise<ResultadoDaReservaDeEstudo> {
  const teto = quotasQueNaoMudam(plano).escritasMes
  if (plano === 'free' || emTeste || (teto !== null && !(teto > 0))) return { ok: false, motivo: 'sem_plano' }
  if (teto === null)
    return { ok: true, origem: 'plano', restanteNaAmostra: null, metrica: null, janela: null, janelaDoPool: null }
  try {
    const conta = await contaDoPool(userId)
    const janela = await janelaDaCota(conta)
    if (!(await usageCountersRepo.reserve(conta, METRIC_ESCRITAS_MES, janela, teto, 1)))
      return { ok: false, motivo: 'cota_do_mes' }
    return {
      ok: true,
      origem: 'plano',
      restanteNaAmostra: null,
      metrica: METRIC_ESCRITAS_MES,
      janela,
      janelaDoPool: null,
      conta,
    }
  } catch (err) {
    log('error', { event: 'escrita_contador_falhou', error: String((err as Error)?.message ?? err).slice(0, 120) })
    throw new ContadorIndisponivel(err)
  }
}

/**
 * DEVOLVE a reserva (e a vaga no pool da amostra). Só quando NENHUM provedor respondeu: resposta cobrada pelo
 * provedor, mesmo inválida, CONSOME o uso. Best-effort: só loga.
 */
export async function estornarUsoDeEstudo(userId: UserId, reserva: ReservaDeEstudo): Promise<void> {
  if (!reserva.metrica || !reserva.janela) return
  try {
    await usageCountersRepo.refund(reserva.conta ?? userId, reserva.metrica, reserva.janela, 1)
    if (reserva.janelaDoPool) await usageCountersRepo.refund(POOL, METRIC_AMOSTRA_POOL_DIA, reserva.janelaDoPool, 1)
  } catch (err) {
    log('warn', { event: 'ia_de_estudo_estorno_falhou', error: String((err as Error)?.message ?? err).slice(0, 120) })
  }
}
