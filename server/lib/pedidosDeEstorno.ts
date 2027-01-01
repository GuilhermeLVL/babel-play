/**
 * O PEDIDO DE ESTORNO, e a AUTORIZAÇÃO DO SAQUE que ele gera no Asaas.
 *
 * POR QUE EXISTE: o estorno de um Pix é um saque, e o Asaas o segura até alguém autorizar no painel. Com a "validação
 * de saque via webhook" ligada (docs.asaas.com/docs/mecanismo-para-validacao-de-saque-via-webhooks), ele pergunta ao
 * Frasy uns 5 s depois do pedido. A resposta é SIM só para o estorno que o próprio Frasy pediu; todo o resto é NÃO.
 *
 * A ORDEM: o pedido é gravado ANTES da chamada de estorno (`pedirEstorno` é a única porta), senão a pergunta chegaria
 * antes do registro. Estorno recusado pelo Asaas marca o pedido como `ignorado`: ele não autoriza nada.
 *
 * SEM O TITULAR: o pedido guarda só o id da cobrança e o valor, sem `user_id`. Excluir a conta apaga as linhas do
 * titular no mesmo instante em que pede o estorno; ligado a ele, o pedido sumiria antes da pergunta e o dinheiro não
 * voltaria. As linhas saem pelo job diário depois de 45 dias (`podarPedidos`).
 *
 * UMA VEZ: a aprovação consome o pedido com uma linha cuja chave é o id dele. Outro estorno que tente usar o mesmo
 * pedido perde a corrida; a repetição da MESMA consulta recebe a mesma resposta.
 */
import { randomUUID } from 'node:crypto'

import { and, eq, gte, inArray, lt } from 'drizzle-orm'

import { db } from '../db/db'
import { billingEventsRepo } from '../db/repositories/billingEvents'
import { billingEvents } from '../db/schema'
import { buscarPagamento, estornarCobranca, type PagamentoAsaas } from './asaas'
import { log } from './logger'

export const EVENTO_PEDIDO_DE_ESTORNO = 'PEDIDO_DE_ESTORNO'
const EVENTO_CONSUMO = 'ESTORNO_AUTORIZADO'
const EVENTO_APROVADO = 'SAQUE_APROVADO'
const EVENTO_RECUSADO = 'SAQUE_RECUSADO'
/** O Asaas pergunta em segundos; meia hora cobre fila e as três tentativas dele. Depois disso o pedido não autoriza. */
const VALIDADE_DO_PEDIDO_MS = 30 * 60_000
const DIAS_GUARDADOS = 45
const DIA = 86_400_000

const centavos = (v: number): number => Math.round(v * 100)

/**
 * Registra o pedido e estorna. `valor` é o total que volta (o da cobrança, no estorno integral); `parcial` manda o valor
 * ao Asaas. LANÇA como `estornarCobranca`.
 */
export async function pedirEstorno(
  pagamentoId: string,
  descricao: string,
  valor: number,
  opts: { parcial?: boolean } = {},
): Promise<void> {
  const id = `pedido-estorno:${pagamentoId}:${randomUUID()}`
  await billingEventsRepo.marcarSeNovo(id, 'asaas', EVENTO_PEDIDO_DE_ESTORNO, null, pagamentoId, {
    id,
    event: EVENTO_PEDIDO_DE_ESTORNO,
    payment: { id: pagamentoId, value: valor },
  })
  try {
    await estornarCobranca(pagamentoId, descricao, opts.parcial ? valor : undefined)
  } catch (err) {
    await billingEventsRepo.registrarResultado(id, 'ignorado', 'o Asaas não aceitou o pedido de estorno')
    throw err
  }
}

export type MotivoDaRecusa =
  | 'tipo_nao_permitido'
  | 'corpo_invalido'
  | 'sem_pedido'
  | 'valor_diferente'
  | 'pedido_antigo'
  | 'pedido_ja_usado'
  | 'cobranca_nao_confere'
  | 'erro_ao_conferir'

export type DecisaoDoSaque = { aprovado: true } | { aprovado: false; motivo: MotivoDaRecusa }

interface ConsultaDeSaque {
  type?: unknown
  [objeto: string]: unknown
}

const recusa = (motivo: MotivoDaRecusa): DecisaoDoSaque => ({ aprovado: false, motivo })
const comoObjeto = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
/** Só o que tem cara de id entra numa chave do banco ou numa URL. */
const comoId = (v: unknown): string | null => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(v) ? v : null)

/** A cobrança é mesmo um Pix pago, e este valor ainda cabe no que não foi devolvido? */
function cobrancaConfere(p: PagamentoAsaas | null, valor: number): boolean {
  if (!p || p.deleted || p.billingType !== 'PIX') return false
  if (!['RECEIVED', 'CONFIRMED', 'REFUND_REQUESTED', 'REFUND_IN_PROGRESS'].includes(p.status)) return false
  const devolvido = (p.refunds ?? [])
    .filter((r) => String(r?.status ?? '').toUpperCase() === 'DONE')
    .reduce((s, r) => s + Math.abs(r?.value ?? p.value), 0)
  return centavos(devolvido) + centavos(valor) <= centavos(p.value)
}

async function decidir(
  estornoId: string,
  estorno: Record<string, unknown>,
  agora: number,
  buscar: (id: string) => Promise<PagamentoAsaas | null>,
): Promise<DecisaoDoSaque> {
  const pagamentoId = comoId(estorno.payment)
  const valor = typeof estorno.value === 'number' && Number.isFinite(estorno.value) ? Math.abs(estorno.value) : 0
  if (!pagamentoId || !(valor > 0) || estorno.type !== 'CREDIT_REFUND') return recusa('corpo_invalido')

  const pedidos = await db
    .select({ id: billingEvents.id, em: billingEvents.createdAt, payload: billingEvents.payload })
    .from(billingEvents)
    .where(
      and(
        eq(billingEvents.event, EVENTO_PEDIDO_DE_ESTORNO),
        eq(billingEvents.estado, 'aplicado'),
        eq(billingEvents.providerRef, pagamentoId),
      ),
    )
    .orderBy(billingEvents.createdAt)
  if (!pedidos.length) return recusa('sem_pedido')
  const doValor = pedidos.filter((p) => {
    const pedido = (JSON.parse(p.payload ?? '{}') as { payment?: { value?: unknown } }).payment?.value
    return typeof pedido === 'number' && centavos(pedido) === centavos(valor)
  })
  if (!doValor.length) return recusa('valor_diferente')
  const recentes = doValor.filter((p) => agora - p.em <= VALIDADE_DO_PEDIDO_MS)
  if (!recentes.length) return recusa('pedido_antigo')
  if (!cobrancaConfere(await buscar(pagamentoId), valor)) return recusa('cobranca_nao_confere')

  for (const p of recentes) {
    const chave = `estorno-autorizado:${p.id}`
    if (await billingEventsRepo.marcarSeNovo(chave, 'asaas', EVENTO_CONSUMO, null, estornoId)) return { aprovado: true }
    if ((await billingEventsRepo.ler(chave))?.providerRef === estornoId) return { aprovado: true }
  }
  return recusa('pedido_ja_usado')
}

/**
 * Responde à pergunta do Asaas sobre um saque. Só `PIX_REFUND` pode ser aprovado; transferência, conta, QR Code, recarga,
 * split e qualquer tipo novo são recusados. Erro nosso também recusa: o dinheiro fica na conta e o alerta sai.
 */
export async function autorizarSaque(
  corpo: unknown,
  opts: { agora?: number; buscar?: (id: string) => Promise<PagamentoAsaas | null> } = {},
): Promise<DecisaoDoSaque> {
  const { agora = Date.now(), buscar = buscarPagamento } = opts
  const consulta = comoObjeto(corpo) as ConsultaDeSaque
  const estorno = comoObjeto(consulta.pixRefund)
  const estornoId = comoId(estorno.id)
  let decisao: DecisaoDoSaque
  if (consulta.type !== 'PIX_REFUND') decisao = recusa('tipo_nao_permitido')
  else if (!estornoId) decisao = recusa('corpo_invalido')
  else {
    try {
      const chave = `saque:${estornoId}`
      const anterior = await billingEventsRepo.ler(chave)
      if (anterior) return lerDecisao(anterior)
      decisao = await decidir(estornoId, estorno, agora, buscar)
      const nova = await billingEventsRepo.marcarSeNovo(
        chave,
        'asaas',
        decisao.aprovado ? EVENTO_APROVADO : EVENTO_RECUSADO,
        null,
        comoId(estorno.payment),
      )
      if (decisao.aprovado === false) {
        if (nova) await billingEventsRepo.registrarResultado(chave, 'ignorado', decisao.motivo)
      }
      /* Duas entregas da mesma consulta ao mesmo tempo: vale a que gravou primeiro. */
      if (!nova) {
        const gravada = await billingEventsRepo.ler(chave)
        if (gravada) return lerDecisao(gravada)
      }
    } catch {
      decisao = recusa('erro_ao_conferir')
    }
  }
  if (decisao.aprovado === false) {
    /* Um saque que o Frasy não pediu pode ser a chave da API na mão de outra pessoa: sempre chega ao dono. */
    log('error', {
      event: 'billing_saque_recusado',
      provider: 'asaas',
      error: `${decisao.motivo} (tipo ${comoId(consulta.type) ?? '?'})`,
    })
  } else log('info', { event: 'billing_saque_aprovado', provider: 'asaas' })
  return decisao
}

function lerDecisao(linha: { event: string; motivo: string | null }): DecisaoDoSaque {
  return linha.event === EVENTO_APROVADO
    ? { aprovado: true }
    : recusa((linha.motivo as MotivoDaRecusa | null) ?? 'erro_ao_conferir')
}

/** Apaga pedidos e decisões com mais de 45 dias. Nada aqui é registro fiscal: o do dinheiro está no Asaas. */
export async function podarPedidos(agora: number): Promise<void> {
  await db
    .delete(billingEvents)
    .where(
      and(
        inArray(billingEvents.event, [EVENTO_PEDIDO_DE_ESTORNO, EVENTO_CONSUMO, EVENTO_APROVADO, EVENTO_RECUSADO]),
        lt(billingEvents.createdAt, agora - DIAS_GUARDADOS * DIA),
      ),
    )
}

/** Os pedidos aceitos da janela, por cobrança: o que a conferência diária acompanha além dos arrependimentos. */
export async function pedidosAceitos(desde: number): Promise<Map<string, number>> {
  const linhas = await db
    .select({ ref: billingEvents.providerRef, payload: billingEvents.payload })
    .from(billingEvents)
    .where(
      and(
        eq(billingEvents.event, EVENTO_PEDIDO_DE_ESTORNO),
        eq(billingEvents.estado, 'aplicado'),
        gte(billingEvents.createdAt, desde),
      ),
    )
  const porCobranca = new Map<string, number>()
  for (const l of linhas) {
    const valor = (JSON.parse(l.payload ?? '{}') as { payment?: { value?: unknown } }).payment?.value
    if (l.ref && typeof valor === 'number') porCobranca.set(l.ref, (porCobranca.get(l.ref) ?? 0) + valor)
  }
  return porCobranca
}
