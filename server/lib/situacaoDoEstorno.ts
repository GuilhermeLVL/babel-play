/**
 * O DINHEIRO VOLTOU MESMO? — a leitura da situação de um estorno pedido ao Asaas.
 *
 * POR QUE EXISTE (prova real de 01/01/2027): `POST /payments/{id}/refund` respondeu 200 e a tela disse "já foi
 * enviado", mas o estorno do Pix ficou no painel como "Aguardando autorização crítica": só sai da conta depois de o
 * dono confirmar com um código. Aceitar o pedido não é devolver. Quem diz é `refunds[].status` do pagamento
 * (docs.asaas.com/docs/estornos): `DONE` = concluído; `PENDING` = em processamento; `CANCELLED` = não foi devolvido;
 * `AWAITING_CRITICAL_ACTION_AUTHORIZATION` = parado até a autorização no painel.
 *
 * NA DÚVIDA, EM ANDAMENTO: leitura que falha, lista vazia ou status desconhecido nunca viram "devolvido".
 */
import { and, eq, gte, isNull, ne, or } from 'drizzle-orm'

import { db } from '../db/db'
import { billingEventsRepo } from '../db/repositories/billingEvents'
import { billingEvents } from '../db/schema'
import { asaasConfigurado, buscarPagamento, listarCobrancasDoParcelamento, type PagamentoAsaas } from './asaas'
import { tokenDoSaque } from './config'
import { log } from './logger'
import { pedidosAceitos, podarPedidos } from './pedidosDeEstorno'

export type SituacaoDoEstorno = 'devolvido' | 'em_andamento' | 'aguarda_autorizacao' | 'cancelado'

/** O motivo gravado no evento quando a devolução foi confirmada: a conferência diária não o lê mais. */
export const MOTIVO_DEVOLVIDO = 'devolvido'
const JANELA_DOS_ESTORNOS_DIAS = 45
/** Teto de estornos lidos por passada (cada um é uma chamada ao Asaas). */
const LIMITE_POR_PASSADA = 100
const DIA = 86_400_000

/** A situação a partir do pagamento como a API o devolve (`null` = não encontrado). */
export function lerSituacaoDoEstorno(
  p: Pick<PagamentoAsaas, 'refunds' | 'value'> | null,
  /** Quanto tinha de voltar: o valor da cobrança, ou o pedido num estorno parcial. */
  esperado = p?.value ?? 0,
): SituacaoDoEstorno {
  const lista = p?.refunds ?? []
  const status = lista.map((r) => String(r?.status ?? '').toUpperCase())
  if (status.includes('AWAITING_CRITICAL_ACTION_AUTHORIZATION')) return 'aguarda_autorizacao'
  if (!status.length || status.some((s) => s !== 'DONE' && s !== 'CANCELLED')) return 'em_andamento'
  if (status.every((s) => s === 'CANCELLED')) return 'cancelado'
  /* Só o que está DONE soma; um estorno PARCIAL concluído não é o reembolso integral. */
  const devolvido = lista.reduce((s, r, i) => s + (status[i] === 'DONE' ? Math.abs(r?.value ?? p?.value ?? 0) : 0), 0)
  return devolvido + 0.005 >= esperado ? 'devolvido' : 'em_andamento'
}

/** A pior situação do conjunto: só é "devolvido" quando TODAS as cobranças foram devolvidas. */
export function piorSituacao(todas: SituacaoDoEstorno[]): SituacaoDoEstorno {
  for (const s of ['cancelado', 'aguarda_autorizacao', 'em_andamento'] as const) if (todas.includes(s)) return s
  return todas.length ? 'devolvido' : 'em_andamento'
}

/** Lê no Asaas a situação do estorno destas cobranças. Nunca lança: falha de leitura é `em_andamento`. */
export async function situacaoDoEstorno(pagamentoIds: string[], esperado?: number): Promise<SituacaoDoEstorno> {
  const lidas = await Promise.all(
    pagamentoIds.map(async (id) => {
      try {
        return lerSituacaoDoEstorno(await buscarPagamento(id), esperado)
      } catch {
        return 'em_andamento' as const
      }
    }),
  )
  return piorSituacao(lidas)
}

/**
 * Grava o que a leitura disse e avisa o dono quando há o que ELE precisa fazer. `false` = o estorno foi cancelado no
 * Asaas: o evento volta à fila do admin (`nao-aplicado`, reaplicável), como o estorno recusado.
 */
export async function registrarSituacao(
  marca: string,
  situacao: SituacaoDoEstorno,
  requestId?: string,
): Promise<boolean> {
  if (situacao === 'cancelado') {
    const motivo = 'o estorno foi cancelado no Asaas: o dinheiro não voltou'
    await billingEventsRepo.registrarResultado(marca, 'nao-aplicado', motivo)
    log('error', { event: 'billing_estorno_falhou', error: motivo, requestId })
    return false
  }
  await billingEventsRepo.registrarResultado(marca, 'aplicado', situacao === 'devolvido' ? MOTIVO_DEVOLVIDO : situacao)
  if (situacao === 'aguarda_autorizacao') avisarAutorizacao(requestId)
  return true
}

function avisarAutorizacao(requestId?: string): void {
  /* Com a validação de saque ligada, o Asaas pergunta ao Frasy uns 5 s DEPOIS do pedido: nesta leitura, logo em seguida,
     esperar é o normal. Quem ficar parado é pego pela conferência diária (sem `requestId`). */
  if (requestId && tokenDoSaque()) return
  log('error', {
    event: 'billing_estorno_aguarda_autorizacao',
    provider: 'asaas',
    error: 'há estorno parado no Asaas: autorize no painel (faixa "evento crítico pendente") com o código de segurança',
    requestId,
  })
}

interface DependenciasDaConferencia {
  buscar: (id: string) => Promise<PagamentoAsaas | null>
  listarDoParcelamento: (id: string) => Promise<Array<{ id: string }>>
}

interface ResumoDosEstornos {
  conferidos: number
  devolvidos: number
  aguardando: number
  emAndamento: number
  cancelados: number
  falhas: number
}

/** O parcelamento (12x) do evento, se for dele: está no payload reduzido. */
function parcelamentoDoPayload(payload: string | null): string | null {
  try {
    const p = JSON.parse(payload ?? '{}') as { payment?: { installment?: unknown } }
    return typeof p.payment?.installment === 'string' ? p.payment.installment : null
  } catch {
    return null
  }
}

/**
 * A CONFERÊNCIA DIÁRIA: os estornos de arrependimento pedidos nos últimos 45 dias que ainda não constam como
 * devolvidos. SÓ LÊ o Asaas: nunca pede o estorno outra vez. O que não estiver concluído vira alerta todo dia, até
 * concluir; o cancelado volta à fila do admin.
 */
export async function conferirEstornos(opts: {
  agora: number
  deps?: DependenciasDaConferencia
}): Promise<ResumoDosEstornos> {
  const r: ResumoDosEstornos = { conferidos: 0, devolvidos: 0, aguardando: 0, emAndamento: 0, cancelados: 0, falhas: 0 }
  if (!opts.deps && !asaasConfigurado()) return r
  const { buscar, listarDoParcelamento } = opts.deps ?? {
    buscar: buscarPagamento,
    listarDoParcelamento: (id: string) => listarCobrancasDoParcelamento(id),
  }
  const linhas = await db
    .select({ id: billingEvents.id, ref: billingEvents.providerRef, payload: billingEvents.payload })
    .from(billingEvents)
    .where(
      and(
        eq(billingEvents.event, 'ESTORNO_ARREPENDIMENTO'),
        eq(billingEvents.estado, 'aplicado'),
        gte(billingEvents.createdAt, opts.agora - JANELA_DOS_ESTORNOS_DIAS * DIA),
        or(isNull(billingEvents.motivo), ne(billingEvents.motivo, MOTIVO_DEVOLVIDO)),
      ),
    )
    .orderBy(billingEvents.createdAt)
    .limit(LIMITE_POR_PASSADA)

  for (const l of linhas) {
    try {
      const parcelamento = parcelamentoDoPayload(l.payload)
      const ids = parcelamento ? (await listarDoParcelamento(parcelamento)).map((c) => c.id) : l.ref ? [l.ref] : []
      const pagamentos = await Promise.all(ids.map((id) => buscar(id)))
      /* O parcelamento também lista parcela removida ou nunca paga, que não tem o que devolver. E o pagamento já
         `REFUNDED` sem a lista de estornos é o status FINAL do próprio Asaas: conta como concluído aqui. */
      const comDinheiro = pagamentos.filter(
        (p) => !p || (!p.deleted && p.status !== 'PENDING' && p.status !== 'OVERDUE'),
      )
      const situacao = piorSituacao(
        comDinheiro.map((p) =>
          p?.status === 'REFUNDED' && !p.refunds?.length ? 'devolvido' : lerSituacaoDoEstorno(p),
        ),
      )
      r.conferidos++
      await registrarSituacao(l.id, situacao)
      if (situacao === 'devolvido') r.devolvidos++
      else if (situacao === 'cancelado') r.cancelados++
      else if (situacao === 'aguarda_autorizacao') r.aguardando++
      else r.emAndamento++
    } catch {
      r.falhas++
    }
  }
  /* Os pedidos SEM arrependimento na conta: o estorno de créditos, e o de quem excluiu a conta logo depois (as linhas do
     titular se foram). Aqui não há fila do admin: o que o Asaas cancelou vira alerta todo dia até a janela acabar. */
  const desde = opts.agora - JANELA_DOS_ESTORNOS_DIAS * DIA
  const comArrependimento = new Set(
    (
      await db
        .select({ ref: billingEvents.providerRef })
        .from(billingEvents)
        .where(and(eq(billingEvents.event, 'ESTORNO_ARREPENDIMENTO'), gte(billingEvents.createdAt, desde)))
    ).map((l) => l.ref),
  )
  const avulsos = [...(await pedidosAceitos(desde))].filter(([ref]) => !comArrependimento.has(ref))
  for (const [ref, valor] of avulsos.slice(0, LIMITE_POR_PASSADA)) {
    try {
      const p = await buscar(ref)
      const situacao = p?.status === 'REFUNDED' ? 'devolvido' : lerSituacaoDoEstorno(p, valor)
      r.conferidos++
      if (situacao === 'devolvido') r.devolvidos++
      else if (situacao === 'cancelado') {
        r.cancelados++
        log('error', {
          event: 'billing_estorno_falhou',
          provider: 'asaas',
          error: `o estorno da cobrança ${ref} foi cancelado no Asaas: refaça pelo painel`,
        })
      } else if (situacao === 'aguarda_autorizacao') {
        r.aguardando++
        avisarAutorizacao()
      } else r.emAndamento++
    } catch {
      r.falhas++
    }
  }
  await podarPedidos(opts.agora)
  if (r.emAndamento + r.falhas > 0) {
    log('error', {
      event: 'billing_estorno_nao_concluido',
      provider: 'asaas',
      total: r.emAndamento + r.falhas,
      error: 'há estorno pedido que o Asaas ainda não dá como concluído: confira no painel',
    })
  }
  return r
}
