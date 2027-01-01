/**
 * COTA da IA gerenciada — chamadas, segundos de áudio e tokens por plano e por mês. Só a chave do
 * DONO conta; BYOK e local nem chegam aqui.
 *
 * FALHA FECHADA (Fase 2 do lançamento — OWASP LLM10). Até aqui a cota degradava ABERTA: erro ao
 * resolver plano ou contador → libera, "nunca bloquear pagante por falha de contador". O efeito
 * colateral era que uma falha do banco desligava TODOS os tetos de uma vez, e o gasto com a chave do
 * dono ficava sem forma exatamente quando ninguém estava olhando. Agora a falha lança
 * `ContadorIndisponivel`; a rota responde 503 com o motivo e o cliente cai nos modelos locais. O
 * assinante perde qualidade por alguns minutos; o dono não perde dinheiro.
 *
 * O ESTORNO continua best-effort (só loga): ele devolve cota ao usuário, e falhar nele erra a favor
 * do dono, não contra.
 *
 * O USO JUSTO DO DIA (matriz v2, C4 da change `planos-v2`, ADR 0011): segundos de STT e tokens de LLM
 * têm, além do teto do MÊS, um teto por DIA LOCAL da pessoa (`sttSegundosDia`/`tokensDia` na
 * matriz). A reserva confere o mês e DEPOIS o dia; se o dia recusa, devolve o mês. A recusa diz QUAL
 * teto recusou (`recusa: 'mes' | 'dia'`), porque as respostas são outras: o mês é o 402
 * `quota_exceeded` de sempre; o dia é o 429 `uso_justo_do_dia`, que não vende nada.
 */
import { diaNoFuso } from '../../src/core/learning/economia'
import {
  definicaoDoPlano,
  FRANQUIA_DE_ALIVIO,
  FRANQUIA_DO_TESTE,
  type NivelDaNuvem,
  type PlanoEfetivo,
  quotasQueNaoMudam,
  type VersaoDaMatriz,
} from '../../src/core/planos'
import { usageCountersRepo } from '../db/repositories/usageCounters'
import type { UserId } from './authContext'
import { DIAS_DO_PERIODO_ANUAL, DIAS_DO_PERIODO_MENSAL } from './billingEventos'
import { segundosDeBonusDoAlivio } from './bonusDeNuvemDoPremiado'
import { JANELA_DOS_CREDITOS, METRIC_CREDITOS_TOKENS, tetoDeTokensDosCreditos } from './contadoresDosCreditos'
import { memoDoRequest } from './contextoDeConvidado'
import { contaDoPool, periodoPagoEmVigor, resolverPlano } from './entitlements'
import { tetoDoDiaDoMenorEmSegundos } from './familiaTeto'
import { fusoGravado } from './fusoDoUsuario'
import { log } from './logger'

export const METRIC_MANAGED = 'managed_calls'
/**
 * Segundos de áudio REAIS enviados ao STT de nuvem — a unidade em que o plano promete horas. NÃO é o
 * que o provedor fatura (esse tem mínimo de 10 s por requisição e vai para o orçamento global); ver
 * `server/lib/duracaoDeAudio.ts`.
 */
export const METRIC_STT_SEGUNDOS = 'stt_seconds'
/**
 * Segundos de fala na NUVEM AO VIVO (planos v3, `design.md` §4) — o contador do nível `aovivo`, ao
 * lado do de trechos e na MESMA tabela (`usage_counters.metric` é texto: métrica nova não pede
 * migração de esquema). As horas ao vivo se SOMAM às de trechos, então um contador nunca desconta do
 * outro. Só a janela do MÊS: o uso justo do dia é da nuvem por trechos.
 */
export const METRIC_STT_AO_VIVO_SEGUNDOS = 'stt_live_seconds'
/** Tokens (entrada + saída) gastos no LLM gerenciado. Reservados ANTES, acertados DEPOIS. */
export const METRIC_LLM_TOKENS = 'llm_tokens'

/**
 * DE QUE FRANQUIA sai a chamada: a do PLANO (o de sempre) ou a da NUVEM DE ALÍVIO do Grátis (A10,
 * `server/lib/nuvemDeAlivio.ts`). O alívio tem CONTADORES PRÓPRIOS de propósito: quem assina no meio
 * do mês não começa o plano com os segundos do alívio já descontados, e quem volta ao Grátis depois
 * de um plano pago não chega ao alívio com o contador do plano estourado. A porta da nuvem decide o
 * modo UMA vez por requisição; daqui para baixo ninguém pergunta o plano de novo.
 */
export type ModoDaCota = 'plano' | 'alivio' | 'creditos'
/* `creditos`: o Grátis que paga com créditos de uso (`creditosDeUso.ts`). Os segundos saem do razão dos créditos, as chamadas não têm
   cota (o dólar pago é o limite) e os tokens têm o teto do que já foi pago (`contadoresDosCreditos.ts`). */

/** Os contadores do alívio, em `usage_counters`, na mesma janela mensal dos do plano. */
export const METRIC_ALIVIO_CHAMADAS = 'alivio_calls'
export const METRIC_ALIVIO_STT_SEGUNDOS = 'alivio_stt_seconds'
export const METRIC_ALIVIO_TOKENS = 'alivio_llm_tokens'

const METRICA = {
  chamadas: { plano: METRIC_MANAGED, alivio: METRIC_ALIVIO_CHAMADAS },
  segundos: { plano: METRIC_STT_SEGUNDOS, alivio: METRIC_ALIVIO_STT_SEGUNDOS },
  tokens: { plano: METRIC_LLM_TOKENS, alivio: METRIC_ALIVIO_TOKENS, creditos: METRIC_CREDITOS_TOKENS },
} as const

/**
 * Os contadores do USO JUSTO DO DIA, na janela `AAAA-MM-DD` do dia local. Métricas PRÓPRIAS, e não
 * as do mês com outra janela: a poda (`usageCountersRepo.prune`) e quem lê o contador para
 * diagnóstico nunca misturam `AAAA-MM` com `AAAA-MM-DD` numa comparação de texto.
 */
export const METRIC_STT_SEGUNDOS_DIA = 'stt_seconds_dia'
export const METRIC_LLM_TOKENS_DIA = 'llm_tokens_dia'

/**
 * A VOZ NATURAL do modo intérprete (E4 da Fase E, `server/ai/ttsProxy.ts`): caracteres lidos em voz alta
 * pela nuvem — a unidade em que o provedor cobra. No mês e no dia local, como o STT e os tokens.
 */
export const METRIC_TTS_CARACTERES = 'tts_chars'
export const METRIC_TTS_CARACTERES_DIA = 'tts_chars_dia'

/**
 * A IA DE ESTUDO (planos v4, etapa 2; `server/lib/iaDeEstudo.ts`). No PLANO, explicações e resumos por mês (janela
 * `AAAA-MM`, como as outras cotas do mês). Na AMOSTRA do Grátis, contadores À PARTE: explicações por dia LOCAL
 * (`AAAA-MM-DD`) e resumos por semana — a janela da semana é a data da SEGUNDA-FEIRA do dia local (`janelaDaSemana`),
 * também `AAAA-MM-DD`, e por isso com poda própria (a do dia apagaria a semana corrente a partir da quarta).
 */
export const METRIC_EXPLICACOES_MES = 'explicacoes_mes'
export const METRIC_RESUMOS_MES = 'resumos_mes'
/** Os retornos da escrita da Leitura ativa por mês (janela da cota do plano), contra `escritasMes`. */
export const METRIC_ESCRITAS_MES = 'escritas_mes'
export const METRIC_AMOSTRA_EXPLICACOES_DIA = 'amostra_explicacoes_dia'
export const METRIC_AMOSTRA_RESUMOS_SEMANA = 'amostra_resumos_semana'
/**
 * O POOL DIÁRIO GLOBAL da amostra (`AMOSTRA_DE_IA.poolChamadasDia`): chamadas de TODAS as contas Grátis no dia UTC,
 * numa linha só de `usage_counters` (a chave `CHAVE_DO_POOL_DA_AMOSTRA` no lugar do `user_id`, como o pool do alívio).
 */
export const METRIC_AMOSTRA_POOL_DIA = 'amostra_pool_dia'
export const CHAVE_DO_POOL_DA_AMOSTRA = 'pool-amostra-estudo'
/**
 * O ASSISTENTE AO VIVO (`server/lib/assistenteAoVivo.ts`): chamadas por dia LOCAL (`AAAA-MM-DD`), contra
 * `assistenteDia` do plano.
 */
export const METRIC_ASSISTENTE_DIA = 'assistente_dia'
/** A subcota de tokens do assistente ao vivo por mês (janela `AAAA-MM`), contra `assistenteTokensMes` do plano. */
export const METRIC_ASSISTENTE_TOKENS_MES = 'assistente_tokens_mes'
/**
 * O PARCEIRO DE LEITURA (`server/lib/parceiroDeLeitura.ts`): pedidos por dia LOCAL contra `parceiroDia`, e a subcota de
 * tokens do mês contra `parceiroTokensMes`.
 */
export const METRIC_PARCEIRO_DIA = 'parceiro_dia'
export const METRIC_PARCEIRO_TOKENS_MES = 'parceiro_tokens_mes'
/**
 * A MARCA "JÁ RELATOU ESTE DIA" da medição de uso (openspec `economia-de-uso`, 1.1; `server/lib/medicaoDeUso.ts`): janela do dia
 * relatado (`AAAA-MM-DD`), teto 1. É a única linha por conta da medição, e sai na poda das janelas diárias.
 */
export const METRIC_MEDICAO_RELATO_DIA = 'medicao_relato_dia'

/* ─────────────────────── a poda das janelas diárias (C9, item 9.3) ─────────────────────── */

/**
 * As métricas com janela de DIA (`AAAA-MM-DD`): o uso justo do dia, a amostra de explicações, o pool da amostra (dia
 * UTC) e o teto do dia do assistente ao vivo.
 */
export const METRICAS_DO_DIA = [
  METRIC_STT_SEGUNDOS_DIA,
  METRIC_LLM_TOKENS_DIA,
  METRIC_TTS_CARACTERES_DIA,
  METRIC_AMOSTRA_EXPLICACOES_DIA,
  METRIC_AMOSTRA_POOL_DIA,
  METRIC_ASSISTENTE_DIA,
  METRIC_PARCEIRO_DIA,
  METRIC_MEDICAO_RELATO_DIA,
] as const

/** As métricas com janela de SEMANA (a segunda-feira, `AAAA-MM-DD`): a amostra de resumos do Grátis. */
export const METRICAS_DA_SEMANA = [METRIC_AMOSTRA_RESUMOS_SEMANA] as const

/**
 * A janela da SEMANA de um dia `AAAA-MM-DD`: a data da segunda-feira daquela semana. Pura (a conta é no calendário,
 * em UTC, sobre a data que já é a do dia local da pessoa).
 */
export function janelaDaSemana(dia: string): string {
  const d = new Date(`${dia}T00:00:00Z`)
  const desdeSegunda = (d.getUTCDay() + 6) % 7
  return new Date(d.getTime() - desdeSegunda * 86_400_000).toISOString().slice(0, 10)
}

/**
 * Quantos dias de janela diária ficam: hoje, ontem e anteontem no relógio UTC. A janela é o dia LOCAL
 * da pessoa (de −12 a +14 horas do UTC), e o estorno de uma reserva volta para o dia em que ela caiu
 * — que pode ter virado ontem durante a fala. Três dias cobrem os dois com folga.
 */
export const DIAS_DAS_JANELAS_DIARIAS = 3

const DIA_MS = 86_400_000

/**
 * Apaga as janelas diárias com mais de `DIAS_DAS_JANELAS_DIARIAS` dias. Sem isto, o uso justo ganha
 * uma linha por pessoa ativa, por métrica, a cada dia, para sempre — e nenhuma é lida depois que o dia
 * passa. As janelas do MÊS (`AAAA-MM`) e as outras métricas não são tocadas: a poda filtra pela métrica.
 */
export async function podarJanelasDiarias(agora = Date.now()): Promise<void> {
  const corte = new Date(agora - (DIAS_DAS_JANELAS_DIARIAS - 1) * DIA_MS).toISOString().slice(0, 10)
  for (const metrica of METRICAS_DO_DIA) await usageCountersRepo.prune(metrica, corte)
  /* A SEMANA: ficam a corrente e a anterior (o dia local vai de −12 a +14 h do UTC, e o estorno volta para a
     semana em que a reserva caiu); a segunda-feira de 8 dias atrás cobre as duas. */
  const corteDaSemana = janelaDaSemana(new Date(agora - 8 * DIA_MS).toISOString().slice(0, 10))
  for (const metrica of METRICAS_DA_SEMANA) await usageCountersRepo.prune(metrica, corteDaSemana)
}

/** Qual teto recusou: o do MÊS (402 `quota_exceeded`) ou o do DIA (429 `uso_justo_do_dia`). */
export type RecusaDaCota = 'mes' | 'dia'

/**
 * O resultado de uma reserva com o uso justo do dia. `dia` é a JANELA do dia em que a reserva caiu
 * (`null` = o plano não tem teto no dia, nada foi contado ali): o estorno e o acerto voltam para ELA,
 * mesmo que o provedor responda depois da meia-noite.
 */
export type ReservaDaCota = { cabe: true; dia: string | null } | { cabe: false; recusa: RecusaDaCota }

/**
 * A janela do DIA LOCAL da pessoa, `AAAA-MM-DD`: o fuso GRAVADO dela (o mesmo da ofensiva e das
 * missões, `fusoDoUsuario.ts`, que só muda uma vez a cada 24 h — trocar de fuso a cada pedido não
 * inventa um dia novo de nuvem), ou `America/Sao_Paulo` quando não há. Lido UMA vez por requisição.
 */
export async function fusoDaCota(userId: UserId): Promise<string> {
  return memoDoRequest(userId, 'fuso', () => fusoGravado(userId))
}

export async function janelaDoDia(userId: UserId): Promise<string> {
  return diaNoFuso(Date.now(), await fusoDaCota(userId))
}

/**
 * O contador de uso não respondeu. Quem chama devolve 503 com `code: 'contador_indisponivel'` — nunca
 * segue para o provedor, porque seguir seria gastar sem teto.
 */
export class ContadorIndisponivel extends Error {
  readonly code = 'contador_indisponivel'
  constructor(causa: unknown) {
    super(`contador de uso indisponível: ${String((causa as Error)?.message ?? causa).slice(0, 120)}`)
    this.name = 'ContadorIndisponivel'
  }
}

/** Loga e lança — a forma única de uma reserva falhar fechada. */
function falharFechado(evento: string, err: unknown): never {
  log('error', { event: evento, error: String((err as Error)?.message || err).slice(0, 120) })
  throw new ContadorIndisponivel(err)
}

/** Janela mensal 'YYYY-MM' (Date é permitido — módulo Node normal). */
export function currentWindow(): string {
  return new Date().toISOString().slice(0, 7)
}

/** Quantas cotas mensais um período ANUAL pago contém. */
const FATIAS_DO_ANUAL = 12

/**
 * A JANELA DE UM PERÍODO PAGO (change `cota-pelo-periodo-pago`), `pAAAA-MM-DD`: a data em que a fatia da cota começa.
 * `inicio` é a âncora gravada pelo pagamento (`periodoPagoDesde`: o vencimento da cobrança que concedeu o período).
 *  - Mensal: a fatia é o período inteiro e começa no vencimento. UM pagamento = UMA cota mensal, por mais viradas de
 *    mês que o período atravesse; só a próxima cobrança PAGA (âncora nova) abre a janela seguinte.
 *  - Anual (à vista ou 12x): `DIAS_DO_PERIODO_ANUAL` dias em `FATIAS_DO_ANUAL` fatias iguais (~30,8 dias): doze cotas
 *    mensais por ano pago, nem uma a mais. Depois da última, a última continua (nunca abre uma 13ª).
 * O prefixo `p` separa estas janelas das do calendário (`AAAA-MM`) e das do dia (`AAAA-MM-DD`). Pura.
 */
export function janelaDoPeriodoPago(inicio: number, ciclo: 'mensal' | 'anual', agora: number): string {
  const duracao = (ciclo === 'anual' ? DIAS_DO_PERIODO_ANUAL : DIAS_DO_PERIODO_MENSAL) * DIA_MS
  const fatias = ciclo === 'anual' ? FATIAS_DO_ANUAL : 1
  const tamanho = duracao / fatias
  const n = Math.min(fatias - 1, Math.max(0, Math.floor((agora - inicio) / tamanho)))
  return `p${new Date(inicio + n * tamanho).toISOString().slice(0, 10)}`
}

/**
 * A JANELA DA COTA DO PLANO desta pessoa: a fatia do PERÍODO PAGO para quem paga (`janelaDoPeriodoPago`, ancorada no
 * pagamento) e o mês do calendário UTC (`currentWindow`) para o resto — Grátis, convidado, self-host, o teste de 14
 * dias, o plano dado pelo admin e a linha paga antes da âncora existir, como sempre foi. Antes era o calendário para
 * todos, e o período mensal pago (vencimento + 35 dias) atravessava até DUAS viradas de mês: um pagamento comprava até
 * três cotas mensais (auditoria de 14/11/2026). Lida uma vez por requisição (a assinatura vem do mesmo
 * `memoDoRequest` de `resolverPlano`). Erro SOBE: a reserva falha fechada.
 */
export async function janelaDaCota(userId: UserId, agora = Date.now()): Promise<string> {
  return (await janelaERenovacaoDaCota(userId, agora)).janela
}

/** `ms` mais `meses` meses do calendário UTC, com o dia preso ao fim do mês (31/01 + 1 → 28 ou 29/02). Pura. */
function somarMesesUtc(ms: number, meses: number): number {
  const d = new Date(ms)
  const alvo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + meses, 1))
  const ultimoDia = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate()
  alvo.setUTCDate(Math.min(d.getUTCDate(), ultimoDia))
  return alvo.getTime() + (ms % DIA_MS)
}

/** O primeiro instante do mês UTC seguinte: quando a janela do calendário (`AAAA-MM`) vira. Pura. */
export function renovacaoDoCalendario(agora: number): number {
  const d = new Date(agora)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)
}

/**
 * QUANDO A COTA DE QUEM PAGA RENOVA (tarefa 3.2 de `cota-pelo-periodo-pago`), em ms: o menor entre o fim da fatia em
 * curso e o próximo vencimento (um mês ou um ano depois da âncora), porque a cobrança paga desse vencimento grava a
 * âncora nova e abre a janela seguinte. No mensal é o próximo vencimento; no anual, o fim da fatia de ~30,8 dias, e na
 * última fatia o vencimento do ano. Se o vencimento já passou (cobrança atrasada, ainda na folga), vale o fim da fatia.
 * Pura.
 */
export function renovacaoDoPeriodoPago(inicio: number, ciclo: 'mensal' | 'anual', agora: number): number {
  const duracao = (ciclo === 'anual' ? DIAS_DO_PERIODO_ANUAL : DIAS_DO_PERIODO_MENSAL) * DIA_MS
  const fatias = ciclo === 'anual' ? FATIAS_DO_ANUAL : 1
  const tamanho = duracao / fatias
  const n = Math.min(fatias - 1, Math.max(0, Math.floor((agora - inicio) / tamanho)))
  const fimDaFatia = inicio + (n + 1) * tamanho
  const proximoVencimento = somarMesesUtc(inicio, ciclo === 'anual' ? 12 : 1)
  const renova = Math.min(fimDaFatia, proximoVencimento)
  return renova > agora ? renova : fimDaFatia
}

/**
 * A janela da cota e QUANDO ELA RENOVA (`renovaEm`, ms), da mesma leitura do período pago: para quem paga, a fatia do
 * período e `renovacaoDoPeriodoPago`; para o resto (Grátis, convidado, teste, admin), o mês do calendário UTC e o
 * dia 1º do mês seguinte. É o que `GET /api/me/uso` devolve para a tela dizer a data certa.
 */
export async function janelaERenovacaoDaCota(
  userId: UserId,
  agora = Date.now(),
): Promise<{ janela: string; renovaEm: number }> {
  const periodo = await periodoPagoEmVigor(userId)
  if (!periodo) return { janela: new Date(agora).toISOString().slice(0, 7), renovaEm: renovacaoDoCalendario(agora) }
  return {
    janela: janelaDoPeriodoPago(periodo.inicio, periodo.ciclo, agora),
    renovaEm: renovacaoDoPeriodoPago(periodo.inicio, periodo.ciclo, agora),
  }
}

/**
 * A FRASE DE QUANDO A COTA VOLTA, para as recusas `cota_do_mes` do servidor: "em 3 de dezembro" (a data de
 * `janelaERenovacaoDaCota`, em UTC como a janela). Quem paga renova no vencimento, não no dia 1º; o Grátis segue no
 * dia 1º do calendário. Se a leitura falhar, a frase neutra "na renovação do seu plano" — a recusa não pode cair por
 * causa do texto.
 */
export async function quandoACotaVolta(userId: UserId, agora = Date.now()): Promise<string> {
  try {
    const { renovaEm } = await janelaERenovacaoDaCota(userId, agora)
    const data = new Date(renovaEm).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' })
    return `em ${data}`
  } catch {
    return 'na renovação do seu plano'
  }
}

/** Preenche `{quando}` de uma mensagem de recusa com `quandoACotaVolta`; sem `{quando}`, devolve a mensagem como veio. */
export async function comQuandoVolta(mensagem: string, userId: UserId): Promise<string> {
  return mensagem.includes('{quando}') ? mensagem.replace('{quando}', await quandoACotaVolta(userId)) : mensagem
}

/** A janela de um contador do mês: a do plano (`janelaDaCota`) ou, no alívio do Grátis, o mês do calendário. */
const janelaDoModo = (userId: UserId, modo: ModoDaCota): Promise<string> | string =>
  modo === 'plano' ? janelaDaCota(userId) : modo === 'creditos' ? JANELA_DOS_CREDITOS : currentWindow()

/**
 * Override numérico por env, com o default vindo da MATRIZ. `null` na matriz = sem teto
 * (Infinity). A semântica antiga não muda: env definida e válida vence o default.
 */
function tetoComEnv(padrao: number | null, envNome: string): number {
  const n = Number(process.env[envNome])
  if (Number.isFinite(n) && n > 0) return n
  return padrao === null ? Infinity : padrao
}

/**
 * O TESTE DE 3 DIAS limita a nuvem por USO (`FRANQUIA_DO_TESTE`): em teste, o teto é o MENOR entre o do plano (o Premium)
 * e o do teste. Fora do teste, é o do plano, como sempre.
 */
const doTeste = (capDoPlano: number, capDoTeste: number, emTeste: boolean): number =>
  emTeste ? Math.min(capDoPlano, capDoTeste) : capDoPlano

/**
 * DE QUEM É O CONTADOR MENSAL (o pool da Família, `entitlements.contaDoPool`): o do responsável para o menor do grupo que
 * herda o plano Família, o da própria conta para todo o resto. Só o MÊS do plano é do pool; o dia (o uso justo e o teto do
 * menor), o alívio e o ao vivo do Grátis seguem na conta de quem usa.
 */
const contaDoMesDe = (userId: UserId, modo: ModoDaCota): Promise<UserId> | UserId =>
  modo === 'plano' ? contaDoPool(userId) : userId

/** O plano, se a conta está no teste e a VERSÃO DA MATRIZ do plano concedido — UMA resolução (memorizada por requisição). */
async function planoETeste(userId: UserId): Promise<{ plano: PlanoEfetivo; emTeste: boolean; matriz: VersaoDaMatriz }> {
  const r = await resolverPlano(userId)
  return { plano: r.plano, emTeste: r.teste !== null, matriz: r.matriz }
}

/** Env de quota por plano: `PREMIUM_MONTHLY_MANAGED_CALLS`, `FREE_STORAGE_MB`… (geradas da matriz, `config.ts`). */
const envDoPlano = (plan: PlanoEfetivo, sufixo: string): string => `${plan.toUpperCase()}_${sufixo}`

/**
 * Teto mensal de CHAMADAS gerenciadas. O default vem da matriz (`src/core/planos.ts`: 50.000 no
 * Premium, ∞ no selfhost, 0 no free — que já é barrado antes, pelo entitlement), e
 * `<PLANO>_MONTHLY_MANAGED_CALLS` sobrepõe.
 *
 * O DEFAULT ERA 1.000, E ISSO ENTREGAVA ~50 MINUTOS DE CONVERSA POR MÊS. Três rotas dividem este
 * mesmo contador — STT (`sttProxy.ts`), tradução (`mtProxy.ts`) e tutor (`server.ts`) — e cada fala
 * ao microfone consome DUAS: uma para transcrever, outra para traduzir. Mil chamadas eram, na
 * prática, quinhentas falas: pouco demais para sustentar uma assinatura.
 *
 * Os números atuais vêm da conta de custo por plano em `src/core/planos.ts` (Fase 2 do lançamento):
 * as horas do plano divididas por falas de ~6 s, vezes duas chamadas por fala, com folga para o tutor.
 *
 * Este teto é de FAIR-USE, não de dinheiro: uma chamada pode ser de um segundo ou de vinte e cinco
 * megabytes. O teto de gasto real é o de segundos, em `capSegundosParaPlano`.
 */
export function capForPlan(plan: PlanoEfetivo, emTeste = false): number {
  return doTeste(
    tetoComEnv(quotasQueNaoMudam(plan).chamadasMes, envDoPlano(plan, 'MONTHLY_MANAGED_CALLS')),
    FRANQUIA_DO_TESTE.chamadasMes,
    emTeste,
  )
}

/**
 * RESERVA uma chamada gerenciada — chame ANTES de falar com o provedor.
 *
 * Substitui o par `isWithinQuota()` + `recordManagedCall()`, que era um read-modify-write:
 * entre ler o contador e gravá-lo havia um `await fetch` ao provedor (dezenas a milhares de
 * ms), então N requisições simultâneas liam `used = 0` e TODAS passavam. Medido na auditoria:
 * 20 chamadas aceitas contra um teto de 5, todas cobradas (docs/audit/03-findings.md P0-1).
 *
 * Decidir e contabilizar agora são a MESMA instrução (`usageCountersRepo.reserve`), então o
 * teto vale sob concorrência. Se a chamada ao provedor falhar depois, use `refundManagedCall`.
 *
 * Erro → LANÇA `ContadorIndisponivel` (falha fechada; ver o topo do arquivo).
 */
export async function reserveManagedCall(userId: UserId, modo: ModoDaCota = 'plano'): Promise<boolean> {
  if (modo === 'creditos') return true
  try {
    let cap: number = FRANQUIA_DE_ALIVIO.chamadasMes
    if (modo !== 'alivio') {
      const { plano, emTeste } = await planoETeste(userId)
      cap = capForPlan(plano, emTeste)
    }
    const dono = await contaDoMesDe(userId, modo)
    return await usageCountersRepo.reserve(dono, METRICA.chamadas[modo], await janelaDoModo(dono, modo), cap)
  } catch (err) {
    falharFechado('quota_reserve_failed_closed', err)
  }
}

/**
 * ESTORNA uma reserva que não virou chamada (o provedor recusou ou caiu). Sem isto, uma
 * indisponibilidade do provedor consumiria a quota do usuário sem entregar nada.
 * Erro só loga — o estorno é best-effort e não deve afetar a resposta.
 */
export async function refundManagedCall(userId: UserId, modo: ModoDaCota = 'plano'): Promise<void> {
  if (modo === 'creditos') return
  try {
    const dono = await contaDoMesDe(userId, modo)
    await usageCountersRepo.refund(dono, METRICA.chamadas[modo], await janelaDoModo(dono, modo))
  } catch (err) {
    /*
     * F5-04: era `console.warn`, ou seja, texto solto que ninguém agrega. E este evento é de
     * DINHEIRO: estorno que falha deixa uma reserva consumida sem a chamada correspondente, e o
     * usuário paga por algo que não aconteceu. Pelo logger ele vira linha JSON com allowlist e
     * chega a qualquer sink externo registrado.
     */
    log('warn', { event: 'quota_refund_failed', error: String(err).slice(0, 120) })
  }
}

/**
 * Teto MENSAL DE SEGUNDOS de áudio no STT gerenciado. O default vem da matriz (`src/core/planos.ts`:
 * 18.000 s = 5 h no Essencial, 72.000 s = 20 h no Premium e no Ao Vivo, ∞ no selfhost, 0 no
 * free — barrado antes, pelo entitlement), e `<PLANO>_MONTHLY_STT_SECONDS` sobrepõe. Os segundos
 * contados são os REAIS da fala (`segundosDeAudioDoUsuario`): 20 h no plano são 20 h de áudio transcrito.
 *
 * POR QUE ESTE TETO EXISTE, ao lado do de chamadas. O de chamadas é fair-use; este é o de DINHEIRO.
 * A Groq cobra STT por hora de áudio, então o gasto de um usuário depende de quanto tempo ele fala,
 * não de quantas vezes. Sem um teto nesta unidade, alguém com a captura aberta 24 h/dia custa duas
 * ordens de grandeza mais que o assinante típico — e o contador de chamadas nem pisca.
 *
 * O CUSTO DO DONO é maior que o número da cota, e isso é deliberado: com falas de ~6 s o provedor
 * fatura ~10/6 dos segundos contados aqui (mínimo de 10 s por requisição); com o VAD de 800 ms a
 * bancada mediu 1,08× (`FATOR_FATURADO_DO_STT`), e é esse o número da conta da matriz. O teto
 * que protege a FATURA como um todo é o orçamento global (`orcamentoDeIa.ts`), que conta os
 * segundos faturados.
 */
export function capSegundosParaPlano(plan: PlanoEfetivo, emTeste: boolean, matriz: VersaoDaMatriz): number {
  return doTeste(
    tetoComEnv(definicaoDoPlano(plan, matriz).quotas.sttSegundosMes, envDoPlano(plan, 'MONTHLY_STT_SECONDS')),
    FRANQUIA_DO_TESTE.sttSegundosMes,
    emTeste,
  )
}

/**
 * Teto MENSAL de segundos na nuvem AO VIVO. O default vem da matriz (`sttAoVivoSegundosMes`: 0 em quem
 * não tem o nível, ∞ no selfhost) e `<PLANO>_MONTHLY_STT_LIVE_SECONDS` sobrepõe.
 */
export function capSegundosAoVivoParaPlano(plan: PlanoEfetivo): number {
  return tetoComEnv(quotasQueNaoMudam(plan).sttAoVivoSegundosMes, envDoPlano(plan, 'MONTHLY_STT_LIVE_SECONDS'))
}

/** Teto DIÁRIO de segundos de STT (o uso justo). `<PLANO>_DAILY_STT_SECONDS` sobrepõe; ∞ = sem teto no dia. */
export function capSegundosDoDia(plan: PlanoEfetivo): number {
  return tetoComEnv(quotasQueNaoMudam(plan).sttSegundosDia, envDoPlano(plan, 'DAILY_STT_SECONDS'))
}

/** Teto DIÁRIO de tokens de LLM (o uso justo). `<PLANO>_DAILY_LLM_TOKENS` sobrepõe; ∞ = sem teto no dia. */
export function capTokensDoDia(plan: PlanoEfetivo): number {
  return tetoComEnv(quotasQueNaoMudam(plan).tokensDia, envDoPlano(plan, 'DAILY_LLM_TOKENS'))
}

/**
 * O MÊS, DEPOIS O DIA — a reserva de uma unidade de dinheiro (segundos ou tokens) nos dois tetos.
 *
 * A ORDEM É DE PROPÓSITO: o mês é o teto que já existia e o que mais recusa perto do fim do ciclo;
 * o dia só é tocado quando o mês coube. Se o DIA recusar, o mês reservado para a mesma fala é
 * DEVOLVIDO na hora — a fala não aconteceu, e ela não pode sair do mês de ninguém. Se o contador do
 * dia CAIR, o mês também é devolvido antes de a falha subir (fechada, como toda reserva).
 *
 * Plano sem teto no dia (`Infinity`: Grátis, self-host, convidado) nem lê o fuso: nada é contado ali.
 */
async function reservarNoMesENoDia(
  userId: UserId,
  metricaMes: string,
  capMes: number,
  metricaDia: string,
  capDia: number,
  quantidade: number,
  janelaDoMes?: string,
  /** De quem é o contador do MÊS (o pool da Família); o dia é sempre de `userId`. */
  contaDoMes: UserId = userId,
): Promise<ReservaDaCota> {
  const janela = janelaDoMes ?? (await janelaDaCota(contaDoMes))
  if (!(await usageCountersRepo.reserve(contaDoMes, metricaMes, janela, capMes, quantidade))) {
    return { cabe: false, recusa: 'mes' }
  }
  if (!Number.isFinite(capDia)) return { cabe: true, dia: null }
  const devolverOMes = () =>
    usageCountersRepo.refund(contaDoMes, metricaMes, janela, quantidade).catch((err: unknown) => {
      log('warn', { event: 'quota_mes_devolucao_falhou', error: String(err).slice(0, 120) })
    })
  let dia: string
  let cabeNoDia: boolean
  try {
    dia = await janelaDoDia(userId)
    cabeNoDia = await usageCountersRepo.reserve(userId, metricaDia, dia, capDia, quantidade)
  } catch (err) {
    await devolverOMes()
    throw err
  }
  if (!cabeNoDia) {
    await devolverOMes()
    return { cabe: false, recusa: 'dia' }
  }
  return { cabe: true, dia }
}

/**
 * RESERVA `segundos` de áudio ANTES de mandar ao provedor — mesma disciplina de
 * `reserveManagedCall`: decidir e contabilizar na MESMA instrução, senão o teto não vale sob
 * concorrência. No plano, o mês e depois o dia (`reservarNoMesENoDia`); no alívio, só a franquia
 * do mês dele (o alívio tem o pool do dia próprio, `nuvemDeAlivio.ts`).
 *
 * O NÍVEL (planos v3): `trechos` é o de sempre; `aovivo` reserva no contador próprio
 * (`METRIC_STT_AO_VIVO_SEGUNDOS`), só no mês, e nunca toca o de trechos nem o do dia — as horas dos
 * dois níveis se somam. O fluxo ao vivo reserva em blocos (30 s) e o servidor corta quando a reserva
 * recusa. A nuvem de alívio do Grátis não tem ao vivo: ali a reserva recusa sem contar.
 *
 * Falha FECHADA como as outras reservas: erro de infra lança `ContadorIndisponivel`.
 */
export async function reservarSegundosDeStt(
  userId: UserId,
  segundos: number,
  modo: ModoDaCota = 'plano',
  nivel: NivelDaNuvem = 'trechos',
): Promise<ReservaDaCota> {
  /* Pagando com créditos não há franquia de segundos: quem chega aqui não debitou, e não passa. */
  if (modo === 'creditos') return { cabe: false, recusa: 'mes' }
  try {
    /* O TETO DO DIA DO MENOR DA FAMÍLIA (padrão 30 min; `familiaTeto.ts`) vale em TODO caminho de STT — trechos, ao vivo e
       alívio —, num contador do dia COMPARTILHADO pelos níveis (`METRIC_STT_SEGUNDOS_DIA`, o mesmo que o resumo do
       responsável lê em `nuvemHojeMin`). Teto 0 recusa sem tocar em contador nenhum. Quem não está num grupo recebe
       `Infinity` e nada muda. (Revisão de segurança de 28/11: o ramo ao vivo não aplicava o teto.) */
    const tetoDoMenor = await tetoDoDiaDoMenorEmSegundos(userId)
    if (tetoDoMenor <= 0) return { cabe: false, recusa: 'dia' }
    if (nivel === 'aovivo') {
      if (modo === 'alivio') return { cabe: false, recusa: 'mes' }
      const { plano } = await planoETeste(userId)
      const dono = await contaDoPool(userId)
      return await reservarNoMesENoDiaDoMenor(
        userId,
        METRIC_STT_AO_VIVO_SEGUNDOS,
        await janelaDaCota(dono),
        capSegundosAoVivoParaPlano(plano),
        tetoDoMenor,
        segundos,
        dono,
      )
    }
    if (modo === 'alivio') {
      /* A franquia do mês mais os 30 min de cada anúncio premiado `nuvem-30` concluído no mês. */
      return await reservarNoMesENoDiaDoMenor(
        userId,
        METRICA.segundos.alivio,
        currentWindow(),
        FRANQUIA_DE_ALIVIO.sttSegundosMes + (await segundosDeBonusDoAlivio(userId)),
        tetoDoMenor,
        segundos,
      )
    }
    const { plano, emTeste, matriz } = await planoETeste(userId)
    /* Nos trechos o dia já é contado (o uso justo do plano): vale o menor entre ele e o teto do menor. */
    const capDia = Math.min(capSegundosDoDia(plano), tetoDoMenor)
    return await reservarNoMesENoDia(
      userId,
      METRIC_STT_SEGUNDOS,
      capSegundosParaPlano(plano, emTeste, matriz),
      METRIC_STT_SEGUNDOS_DIA,
      capDia,
      segundos,
      undefined,
      await contaDoPool(userId),
    )
  } catch (err) {
    falharFechado('quota_seconds_failed_closed', err)
  }
}

/**
 * O MÊS DO NÍVEL (ao vivo, ou a franquia do alívio) e, SÓ PARA O MENOR DA FAMÍLIA, o dia compartilhado: a reserva do mês e
 * depois a do teto do dia do menor no `METRIC_STT_SEGUNDOS_DIA`. Fora da Família (`tetoDoMenor` infinito) o dia não é tocado,
 * como antes. Se o dia recusa ou cai, o mês volta (`reservarNoMesENoDia`).
 */
async function reservarNoMesENoDiaDoMenor(
  userId: UserId,
  metricaMes: string,
  janelaMes: string,
  capMes: number,
  tetoDoMenor: number,
  segundos: number,
  contaDoMes: UserId = userId,
): Promise<ReservaDaCota> {
  if (!Number.isFinite(tetoDoMenor)) {
    const cabe = await usageCountersRepo.reserve(contaDoMes, metricaMes, janelaMes, capMes, segundos)
    return cabe ? { cabe: true, dia: null } : { cabe: false, recusa: 'mes' }
  }
  return reservarNoMesENoDia(
    userId,
    metricaMes,
    capMes,
    METRIC_STT_SEGUNDOS_DIA,
    tetoDoMenor,
    segundos,
    janelaMes,
    contaDoMes,
  )
}

/**
 * Estorna segundos reservados que não viraram transcrição (o provedor recusou ou caiu) — do mês e,
 * quando a reserva caiu num dia (`dia` da `ReservaDaCota`), do dia também. O estorno volta para o
 * contador do MESMO nível da reserva: o do ao vivo devolve só ao ao vivo.
 */
export async function estornarSegundosDeStt(
  userId: UserId,
  segundos: number,
  modo: ModoDaCota = 'plano',
  dia: string | null = null,
  nivel: NivelDaNuvem = 'trechos',
): Promise<void> {
  if (modo === 'creditos') return
  try {
    if (nivel === 'aovivo') {
      if (modo === 'plano') {
        const dono = await contaDoPool(userId)
        await usageCountersRepo.refund(dono, METRIC_STT_AO_VIVO_SEGUNDOS, await janelaDaCota(dono), segundos)
        /* O dia compartilhado do menor da Família, quando a reserva caiu nele. */
        if (dia) await usageCountersRepo.refund(userId, METRIC_STT_SEGUNDOS_DIA, dia, segundos)
      }
      return
    }
    const dono = await contaDoMesDe(userId, modo)
    await usageCountersRepo.refund(dono, METRICA.segundos[modo], await janelaDoModo(dono, modo), segundos)
    /* O dia: o uso justo do plano, ou (no alívio) o dia compartilhado do menor da Família, quando a reserva caiu nele. */
    if (dia) await usageCountersRepo.refund(userId, METRIC_STT_SEGUNDOS_DIA, dia, segundos)
  } catch (err) {
    log('warn', { event: 'quota_seconds_refund_failed', error: String(err).slice(0, 120) })
  }
}

/**
 * Teto MENSAL DE TOKENS (entrada + saída) no LLM gerenciado. Até a Fase 2 do lançamento os tokens só
 * eram CONTADOS — e o teto de custo do LLM era o de chamadas, que não vê o tamanho de cada uma. Uma
 * chamada de tutor com 10 mil caracteres de material custa dez vezes uma legenda.
 *
 * Os números e a conta de custo por plano estão em `src/core/planos.ts`.
 */
export function capTokensParaPlano(plan: PlanoEfetivo, emTeste = false): number {
  return doTeste(
    tetoComEnv(quotasQueNaoMudam(plan).tokensMes, envDoPlano(plan, 'MONTHLY_LLM_TOKENS')),
    FRANQUIA_DO_TESTE.tokensMes,
    emTeste,
  )
}

/**
 * Estimativa CONSERVADORA de tokens de uma chamada, antes de ela acontecer: metade dos caracteres do
 * prompt inteiro (alfabeto latino fica perto de 1 token a cada 4 caracteres; CJK chega a 1 por
 * caractere — a metade cobre o meio-termo) mais o `max_tokens` inteiro, que é o pior caso da saída.
 * Superestimar só segura cota por alguns segundos: o acerto devolve a diferença.
 */
export function estimarTokens(caracteresDoPrompt: number, maxTokens: number): number {
  return Math.ceil(Math.max(0, caracteresDoPrompt) / 2) + Math.max(0, maxTokens)
}

/**
 * RESERVA a estimativa de tokens ANTES de chamar o provedor — a mesma disciplina das outras
 * reservas: decidir e contabilizar na MESMA instrução. No plano, o mês e depois o dia; a recusa diz
 * qual. Falha de infra → `ContadorIndisponivel`.
 */
export async function reservarTokensDeLlm(
  userId: UserId,
  estimativa: number,
  modo: ModoDaCota = 'plano',
): Promise<ReservaDaCota> {
  const quantidade = Math.max(1, Math.round(estimativa))
  try {
    if (modo === 'creditos') {
      const teto = await tetoDeTokensDosCreditos(userId)
      const cabe = await usageCountersRepo.reserve(
        userId,
        METRIC_CREDITOS_TOKENS,
        JANELA_DOS_CREDITOS,
        teto,
        quantidade,
      )
      return cabe ? { cabe: true, dia: null } : { cabe: false, recusa: 'mes' }
    }
    if (modo === 'alivio') {
      const cabe = await usageCountersRepo.reserve(
        userId,
        METRICA.tokens.alivio,
        currentWindow(),
        FRANQUIA_DE_ALIVIO.tokensMes,
        quantidade,
      )
      return cabe ? { cabe: true, dia: null } : { cabe: false, recusa: 'mes' }
    }
    const { plano, emTeste } = await planoETeste(userId)
    return await reservarNoMesENoDia(
      userId,
      METRIC_LLM_TOKENS,
      capTokensParaPlano(plano, emTeste),
      METRIC_LLM_TOKENS_DIA,
      capTokensDoDia(plano),
      quantidade,
      undefined,
      await contaDoPool(userId),
    )
  } catch (err) {
    falharFechado('quota_tokens_failed_closed', err)
  }
}

/**
 * ACERTA a reserva pelo número REAL do provedor (`usage`): devolve o que sobrou ou, se o provedor
 * gastou mais do que a estimativa (raro — o `max_tokens` limita a saída), soma a diferença. Com
 * `reais = 0` é o estorno total de uma chamada que não aconteceu. O acerto vale para o mês e, quando
 * a reserva caiu num dia, para o MESMO dia. Best-effort: só loga.
 */
export async function acertarTokensDeLlm(
  userId: UserId,
  reservados: number,
  reais: number,
  modo: ModoDaCota = 'plano',
  dia: string | null = null,
): Promise<void> {
  const diferenca = Math.round(reservados) - Math.round(Number.isFinite(reais) ? Math.max(0, reais) : 0)
  if (diferenca === 0) return
  try {
    const dono = await contaDoMesDe(userId, modo)
    /* O mês é do pool (a conta do responsável, para o menor da Família); o dia é de quem usou. */
    const janelas: Array<[UserId, string, string]> = [[dono, METRICA.tokens[modo], await janelaDoModo(dono, modo)]]
    if (dia && modo === 'plano') janelas.push([userId, METRIC_LLM_TOKENS_DIA, dia])
    for (const [conta, metrica, janela] of janelas) {
      if (diferenca > 0) await usageCountersRepo.refund(conta, metrica, janela, diferenca)
      else await usageCountersRepo.increment(conta, metrica, janela, -diferenca)
    }
  } catch (err) {
    log('warn', { event: 'llm_tokens_acerto_falhou', error: String(err).slice(0, 120) })
  }
}

/** Teto MENSAL de caracteres da voz natural. `<PLANO>_MONTHLY_TTS_CHARS` sobrepõe; ∞ = sem teto. */
export function capCaracteresDeVozParaPlano(plan: PlanoEfetivo, emTeste: boolean, matriz: VersaoDaMatriz): number {
  return doTeste(
    tetoComEnv(definicaoDoPlano(plan, matriz).quotas.vozCaracteresMes, envDoPlano(plan, 'MONTHLY_TTS_CHARS')),
    FRANQUIA_DO_TESTE.vozCaracteresMes,
    emTeste,
  )
}

/** Teto DIÁRIO (o uso justo) de caracteres da voz natural. `<PLANO>_DAILY_TTS_CHARS` sobrepõe; ∞ = sem teto no dia. */
export function capCaracteresDeVozDoDia(plan: PlanoEfetivo): number {
  return tetoComEnv(quotasQueNaoMudam(plan).vozCaracteresDia, envDoPlano(plan, 'DAILY_TTS_CHARS'))
}

/**
 * RESERVA os caracteres de UMA fala lida pela voz natural ANTES de chamar o provedor — o mês e depois o
 * dia, como os segundos do STT (`reservarNoMesENoDia`). A recusa diz qual: o mês é o 402
 * `quota_exceeded`; o dia, o 429 `uso_justo_do_dia`. Falha de infra → `ContadorIndisponivel`.
 */
export async function reservarCaracteresDeVoz(userId: UserId, caracteres: number): Promise<ReservaDaCota> {
  const quantidade = Math.max(1, Math.round(caracteres))
  try {
    const { plano, emTeste, matriz } = await planoETeste(userId)
    return await reservarNoMesENoDia(
      userId,
      METRIC_TTS_CARACTERES,
      capCaracteresDeVozParaPlano(plano, emTeste, matriz),
      METRIC_TTS_CARACTERES_DIA,
      capCaracteresDeVozDoDia(plano),
      quantidade,
      undefined,
      await contaDoPool(userId),
    )
  } catch (err) {
    falharFechado('quota_tts_failed_closed', err)
  }
}

/** Estorna caracteres reservados que não viraram voz (o provedor recusou ou caiu) — do mês e do dia da reserva. */
export async function estornarCaracteresDeVoz(userId: UserId, caracteres: number, dia: string | null): Promise<void> {
  const quantidade = Math.max(1, Math.round(caracteres))
  try {
    const dono = await contaDoPool(userId)
    await usageCountersRepo.refund(dono, METRIC_TTS_CARACTERES, await janelaDaCota(dono), quantidade)
    if (dia) await usageCountersRepo.refund(userId, METRIC_TTS_CARACTERES_DIA, dia, quantidade)
  } catch (err) {
    log('warn', { event: 'quota_tts_refund_failed', error: String(err).slice(0, 120) })
  }
}
