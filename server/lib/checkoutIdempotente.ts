/**
 * CHECKOUT IDEMPOTENTE (SEC-F4-4, change `assinatura-idempotente`).
 *
 * `POST /api/billing/assinar` criava uma assinatura NOVA no Asaas a cada chamada: 30 cliques = 30 assinaturas
 * recorrentes órfãs (cada uma cobrando todo mês), e 10 pedidos simultâneos de uma conta nova = 10 clientes para o
 * mesmo CPF. Este módulo dá as três peças que fecham isso:
 *
 *  1. A TRAVA DO CHECKOUT POR CONTA (`comTravaDeCheckout`): uma LEASE na tabela `travas` (linha `g:checkout:<conta>`),
 *     o mesmo mecanismo dos jobs (`server/jobs/executar.ts`). Não é transação com `FOR UPDATE`: o checkout conversa com
 *     o Asaas (até 15 s por chamada) e segurar uma transação aberta por isso prenderia uma conexão do Hyperdrive (e,
 *     no PGlite, o banco inteiro); trava consultiva o Hyperdrive não suporta. Quem chega com a lease tomada ESPERA
 *     (até `ESPERA_MAXIMA_MS`) e, quando entra, já enxerga a tentativa que o outro criou — e a reaproveita.
 *  2. A SITUAÇÃO DA TENTATIVA ANTERIOR (`situacaoDaTentativa`): a cobrança registrada na linha ainda está viva no
 *     Asaas e sem pagamento? Então é a MESMA tentativa (devolve o link dela) ou uma tentativa de outro plano/ciclo
 *     (é cancelada antes de criar a nova). Já tem pagamento confirmado? Então o webhook está a caminho e nada novo
 *     é criado. Quem responde é o Asaas, não a nossa linha: ela não sabe se o link foi pago.
 *  3. ADOÇÃO NO WEBHOOK (`adotarTentativaPaga`): se ainda assim chegar o pagamento de uma tentativa que não é a
 *     registrada (corrida, ou órfã de antes desta mudança), quem foi PAGA passa a ser a registrada — senão o
 *     cancelamento pelo app nunca a alcançaria — e a tentativa não paga que estava registrada é cancelada.
 */
import { sql } from 'drizzle-orm'

import {
  type CicloDeCobranca,
  lerVersaoDaMatriz,
  type MeioDeCobranca,
  normalizarPlano,
  type PlanoPago,
  type VersaoDaMatriz,
} from '../../src/core/planos'
import { db, linhas } from '../db/db'
import type { Subscription } from '../db/repositories/subscriptions'
import {
  cancelarAssinatura,
  type CobrancaListadaAsaas,
  conferirAssinatura,
  listarCobrancasDaAssinatura,
  listarCobrancasDoParcelamento,
  removerParcelamento,
} from './asaas'
import { log } from './logger'

/* ------------------------------------------------------------------ a trava (lease) por conta */

/**
 * Prazo da lease: depois disso, um checkout que não soltou a linha é dado como morto. Folga sobre o pior caso, para a
 * lease nunca vencer com o dono ainda trabalhando: cada chamada ao Asaas tem teto de 15 s (`asaas.ts`), o `/assinar`
 * faz no máximo 8 (conferir, listar, cancelar — a remoção do 12x repete uma vez —, buscar e criar o cliente, criar a
 * cobrança, ler a 1ª fatura = 120 s) e o `/comprar`, no máximo 5 (`COMPRAS_PENDENTES_CONFERIDAS` + 3 = 75 s).
 */
export const PRAZO_DA_TRAVA_MS = 300_000
/** Quantas compras pendentes do mesmo pacote `/comprar` confere no Asaas (cada uma é uma chamada). */
export const COMPRAS_PENDENTES_CONFERIDAS = 2
/** Quanto quem chega com a lease tomada espera por ela antes de responder 409 `checkout_em_andamento`. */
export const ESPERA_MAXIMA_MS = 25_000
const PASSO_DA_ESPERA_MS = 100

/** A lease não veio no tempo de espera: outro checkout desta conta ainda está rodando. */
export class CheckoutEmAndamento extends Error {
  constructor() {
    super('outro checkout desta conta está em andamento')
    this.name = 'CheckoutEmAndamento'
  }
}

/* `g:` é o espaço das travas globais; a poda da limpeza diária só mexe em `u:` (ela leria `checkout:x` como usuário). */
const chaveDaTrava = (conta: string) => `g:checkout:${conta}`

async function tomarTrava(conta: string): Promise<number | null> {
  const carimbo = Date.now()
  const r = await db.execute(sql`INSERT INTO travas (chave, criado_em) VALUES (${chaveDaTrava(conta)}, ${carimbo})
    ON CONFLICT (chave) DO UPDATE SET criado_em = EXCLUDED.criado_em
    WHERE travas.criado_em < ${carimbo - PRAZO_DA_TRAVA_MS}
    RETURNING chave`)
  return linhas(r).length > 0 ? carimbo : null
}

async function soltarTrava(conta: string, carimbo: number): Promise<void> {
  try {
    // Só a NOSSA: se o prazo venceu e outro checkout a tomou, não a soltamos por ele.
    await db.execute(sql`DELETE FROM travas WHERE chave = ${chaveDaTrava(conta)} AND criado_em = ${carimbo}`)
  } catch (err) {
    // Sem soltar, a lease vence sozinha no prazo; o próximo checkout desta conta só espera mais.
    log('warn', { event: 'billing_trava_de_checkout_nao_solta', error: String(err).slice(0, 160) })
  }
}

/**
 * Roda `fn` com o checkout da conta `conta` SERIALIZADO: um por vez, entre processos, isolates e réplicas (a linha
 * vive no banco). Lança `CheckoutEmAndamento` se a lease não vier em `ESPERA_MAXIMA_MS`.
 */
export async function comTravaDeCheckout<T>(conta: string, fn: () => Promise<T>): Promise<T> {
  const limite = Date.now() + ESPERA_MAXIMA_MS
  let carimbo = await tomarTrava(conta)
  while (carimbo === null) {
    if (Date.now() >= limite) throw new CheckoutEmAndamento()
    await new Promise((r) => setTimeout(r, PASSO_DA_ESPERA_MS))
    carimbo = await tomarTrava(conta)
  }
  try {
    return await fn()
  } finally {
    await soltarTrava(conta, carimbo)
  }
}

/* ------------------------------------------------------------------ a tentativa anterior */

/** Status de cobrança que querem dizer "o dinheiro entrou" (o webhook concede por eles). */
const STATUS_PAGO = new Set(['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'])
const paga = (c: CobrancaListadaAsaas) => STATUS_PAGO.has(c.status)

/**
 * Quanto tempo um pagamento confirmado conta como "o webhook ainda vem" numa linha CANCELADA. Nela, a assinatura viva
 * pode ter mensalidades pagas de MESES atrás (estorno ou chargeback revogam a linha sem remover a assinatura no
 * Asaas): contá-las travaria a conta em 409 para sempre. O webhook chega em minutos; três dias é folga larga.
 */
export const JANELA_DE_CONFIRMACAO_MS = 3 * 86_400_000

/** O pagamento entrou nos últimos `JANELA_DE_CONFIRMACAO_MS`? Sem data legível, conta como recente (o lado seguro). */
function pagaHaPouco(c: CobrancaListadaAsaas, agora: number): boolean {
  if (!paga(c)) return false
  const data = c.confirmedDate ?? c.paymentDate ?? c.clientPaymentDate
  const ms = data ? Date.parse(`${data.slice(0, 10)}T00:00:00Z`) : NaN
  return !Number.isFinite(ms) || ms >= agora - JANELA_DE_CONFIRMACAO_MS
}

/** Uma tentativa de cobrança registrada na linha: a assinatura recorrente OU o parcelamento do 12x. */
export type Tentativa = { assinatura: string } | { parcelamento: string }

export type SituacaoDaTentativa =
  /** Nada vivo a considerar: sem linha, sem id, cobrança já removida no Asaas, ou linha que não é de checkout. */
  | { tipo: 'nenhuma' }
  /** A tentativa registrada já tem pagamento confirmado: o webhook vai conceder. Não se cria outra. */
  | { tipo: 'em_confirmacao' }
  /**
   * Viva e sem pagamento. `mesma` = cobra o MESMO plano, ciclo, meio e preço do pedido e tem fatura pendente com
   * link: devolve-se o link dela. Senão (outro plano, outro preço, fatura vencida), ela é cancelada antes da nova.
   */
  | { tipo: 'pendente'; tentativa: Tentativa; link: string | null; mesma: boolean }

export interface PedidoDeCheckout {
  plano: PlanoPago
  ciclo: CicloDeCobranca
  meio: MeioDeCobranca
  versao: VersaoDaMatriz
  /** O preço do pedido no ciclo (R$): a assinatura viva com outro valor não é a mesma cobrança. */
  preco: number
}

/** As parcelas de um parcelamento; 404 (o parcelamento não existe mais no Asaas) = nenhuma. Erro real sobe. */
async function parcelasOuNada(parcelamento: string): Promise<CobrancaListadaAsaas[]> {
  try {
    return await listarCobrancasDoParcelamento(parcelamento, 24)
  } catch (err) {
    if (String(err).includes('HTTP 404')) return []
    throw err
  }
}

/** A fatura pendente que se paga primeiro: a de vencimento mais cedo. */
function primeiraPendente(cobrancas: CobrancaListadaAsaas[]): CobrancaListadaAsaas | undefined {
  return cobrancas
    .filter((c) => c.status === 'PENDING')
    .sort((a, b) => String(a.dueDate ?? '').localeCompare(String(b.dueDate ?? '')))[0]
}

/**
 * O QUE A LINHA REGISTRA É UMA TENTATIVA DE CHECKOUT VIVA? Só olha linhas em `trialing` (checkout iniciado, nunca
 * pago) ou `canceled` (quem cancelou e está assinando de novo): é nelas que `/assinar` grava os ids sem que haja
 * período pago. Quem já paga é recusado antes (`jaPagaNoAsaas`); a concedida pelo admin não tem cobrança.
 *
 * Lança quando o Asaas não responde (rede/5xx): sem saber se a anterior foi paga, nada novo é criado.
 */
export async function situacaoDaTentativa(
  atual: Subscription | null,
  pedido: PedidoDeCheckout,
): Promise<SituacaoDaTentativa> {
  if (!atual || atual.provider !== 'asaas') return { tipo: 'nenhuma' }
  if (atual.status !== 'trialing' && atual.status !== 'canceled') return { tipo: 'nenhuma' }
  const mesmaCobranca =
    normalizarPlano(atual.planoDaCobranca ?? atual.plan) === pedido.plano &&
    (atual.cicloDaCobranca ?? atual.ciclo) === pedido.ciclo &&
    (atual.meio ?? 'assinatura') === pedido.meio &&
    lerVersaoDaMatriz(atual.matrizDaCobranca) === pedido.versao

  if (atual.providerSubscriptionId) {
    const id = atual.providerSubscriptionId
    const assinatura = await conferirAssinatura(id)
    /* Removida (o cancelamento do app remove no Asaas) ou inativa: não cobra mais nada, nem precisa ser cancelada. */
    if (!assinatura || assinatura.deleted || (assinatura.status && assinatura.status !== 'ACTIVE')) {
      return { tipo: 'nenhuma' }
    }
    const cobrancas = (await listarCobrancasDaAssinatura(id, 10)).filter((c) => !c.deleted)
    /* Viva E com dinheiro entrando: o webhook vem aí, e criar outra seria cobrar duas vezes. Na `trialing` (nunca
       paga) qualquer pagamento é esse; na `canceled`, só o RECENTE — os antigos são de antes do estorno/chargeback
       que a cancelou, e contá-los travaria a conta em 409 para sempre. */
    const agora = Date.now()
    const emConfirmacao =
      atual.status === 'trialing' ? cobrancas.some(paga) : cobrancas.some((c) => pagaHaPouco(c, agora))
    if (emConfirmacao) return { tipo: 'em_confirmacao' }
    const pendente = primeiraPendente(cobrancas)
    const valorConfere = typeof assinatura.value !== 'number' || Math.abs(assinatura.value - pedido.preco) < 0.005
    const link = pendente?.invoiceUrl ?? null
    /* Viva sem fatura pendente (só as pagas antigas da cancelada, ou vencidas) também é `pendente` com `mesma: false`:
       é cancelada antes da nova — uma assinatura viva numa linha cancelada geraria a fatura do mês que vem. */
    return { tipo: 'pendente', tentativa: { assinatura: id }, link, mesma: mesmaCobranca && valorConfere && !!link }
  }

  if (atual.providerInstallmentId) {
    const id = atual.providerInstallmentId
    const parcelas = (await parcelasOuNada(id)).filter((c) => !c.deleted)
    if (parcelas.length === 0) return { tipo: 'nenhuma' }
    /* Parcela paga: na linha `trialing` é o 12x que acabou de ser pago (o webhook vem aí); na `canceled` é o 12x
       ANTIGO, cujas parcelas pendentes o cancelamento já removeu — não é tentativa viva, e não se mexe nele. */
    if (parcelas.some(paga)) return atual.status === 'trialing' ? { tipo: 'em_confirmacao' } : { tipo: 'nenhuma' }
    const link = primeiraPendente(parcelas)?.invoiceUrl ?? null
    return { tipo: 'pendente', tentativa: { parcelamento: id }, link, mesma: mesmaCobranca && !!link }
  }

  return { tipo: 'nenhuma' }
}

/** Cancela no Asaas uma tentativa NÃO paga (para de gerar cobranças; as pendentes saem). Erro sobe. */
export async function cancelarTentativa(t: Tentativa): Promise<void> {
  if ('assinatura' in t) await cancelarAssinatura(t.assinatura)
  else await removerParcelamento(t.parcelamento)
}

/* ------------------------------------------------------------------ a adoção no webhook */

/**
 * O que o webhook precisa para ADOTAR a assinatura paga que não é a registrada (`aplicarEvento`). Injetável como
 * os conferidores: os testes passam o seu; sem `ASAAS_API_KEY`, nada é adotado (comportamento anterior).
 */
export interface AdocaoDeTentativa {
  /**
   * A tentativa REGISTRADA também tem pagamento? Então são duas cobranças pagas da mesma conta (renovação atrasada da
   * registrada, ou duas tentativas pagas antes do 1º webhook): nada é adotado nem concedido, o evento fica
   * `nao-aplicado` e vai para a fila do admin (estornar uma delas). Erro sobe (500, reentrega).
   */
  registradaPaga: (t: Tentativa) => Promise<boolean>
  /** A assinatura paga continua viva no Asaas (vai renovar)? Só então ela vira a registrada. Erro sobe (500, reentrega). */
  viva: (assinatura: string) => Promise<boolean>
  /**
   * Cancela a tentativa que ESTAVA registrada, se ela não tiver pagamento. Nunca lança: devolve o que aconteceu,
   * para o motivo do evento registrar (a concessão não depende disto).
   */
  encerrarDeslocada: (t: Tentativa) => Promise<'cancelada' | 'paga' | 'falhou'>
}

/** As cobranças (não removidas) de uma tentativa; o parcelamento que não existe mais no Asaas (404) não tem nenhuma. */
async function cobrancasDa(t: Tentativa): Promise<CobrancaListadaAsaas[]> {
  const todas =
    'assinatura' in t ? await listarCobrancasDaAssinatura(t.assinatura, 10) : await parcelasOuNada(t.parcelamento)
  return todas.filter((c) => !c.deleted)
}

export const adocaoPeloAsaas: AdocaoDeTentativa = {
  async registradaPaga(t) {
    try {
      return (await cobrancasDa(t)).some(paga)
    } catch (err) {
      // A assinatura registrada que não existe mais no Asaas não tem pagamento a disputar.
      if (String(err).includes('HTTP 404')) return false
      throw err
    }
  },
  async viva(assinatura) {
    const a = await conferirAssinatura(assinatura)
    return Boolean(a && !a.deleted && (!a.status || a.status === 'ACTIVE'))
  },
  async encerrarDeslocada(t) {
    try {
      if ((await cobrancasDa(t)).some(paga)) return 'paga'
      await cancelarTentativa(t)
      return 'cancelada'
    } catch (err) {
      log('warn', { event: 'billing_tentativa_deslocada_nao_cancelada', error: String(err).slice(0, 160) })
      return 'falhou'
    }
  },
}
