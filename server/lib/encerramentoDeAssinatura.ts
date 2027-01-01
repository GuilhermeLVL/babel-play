/**
 * ENCERRAR A ASSINATURA — o único caminho, usado por "Cancelar" e por "Excluir a conta".
 *
 * Fase 3 do plano de lançamento. Antes, três promessas não batiam com o código: o app anunciava
 * reembolso em 7 dias e não existia função de estorno; cancelar cortava o acesso na hora com a tela
 * dizendo "até o fim do período"; e excluir a conta apagava os dados deixando o Asaas cobrando.
 *
 * AS DUAS SAÍDAS:
 *  - PRIMEIRO pagamento confirmado há 7 dias ou menos → ARREPENDIMENTO (CDC art. 49; Decreto
 *    7.962/2013 art. 5º): cancela no Asaas, estorna o valor integral de cada parcela paga, revoga o
 *    acesso agora (reembolsado = sem período pago) e devolve um protocolo para a tela confirmar na
 *    hora. O estorno de cartão pelo Asaas é o que avisa a administradora do cartão (§3º).
 *  - Depois disso → cancela a RENOVAÇÃO; o período pago vale até o próximo vencimento que o
 *    próprio Asaas informa (Decreto 11.034/2022: cancelar é fácil e não confisca o que foi pago).
 *
 * O ESTORNO QUE FALHA NÃO SOME: o Asaas recusa estorno de boleto e, logo após um Pix, pode faltar
 * saldo (400). O pedido fica em `billing_events` como `nao-aplicado`, entra na fila do admin
 * (`GET /api/admin/billing/pendentes`) e é reaplicável (`ESTORNO_ARREPENDIMENTO` em
 * `billingEventos.ts`). A tela diz que o reembolso será manual, com prazo.
 *
 * ACEITO NÃO É DEVOLVIDO (01/01/2027): depois do pedido, a situação é LIDA no pagamento (`situacaoDoEstorno.ts`). A
 * resposta leva `situacao`, a tela só diz que o dinheiro saiu quando o Asaas diz `DONE`, e o job diário acompanha o
 * resto (`conferirEstornos`). O acesso acaba na hora do mesmo jeito.
 *
 * IDEMPOTENTE: a marca é `arrependimento:<id do pagamento>`, gravada ANTES do estorno — repetir o
 * cancelamento nunca estorna duas vezes.
 *
 * O ANUAL E O 12x (C5, padrão recomendado que o dono aprovou — VALIDAR COM O JURÍDICO):
 *  - o ANUAL em uma vez é uma assinatura `YEARLY`: o caminho é o de sempre. Em 7 dias estorna os
 *    R$ 179; depois, para a renovação e o ano vale até o `nextDueDate` do Asaas — sem reembolso
 *    proporcional do que falta do ano;
 *  - o 12x é um PARCELAMENTO no cartão: em 7 dias estorna o parcelamento INTEIRO numa chamada só
 *    (marca `arrependimento:parcelamento:<id>`) e remove o que ainda estiver pendente; depois, não
 *    há renovação a parar (o 12x acaba na 12ª parcela) — cancelar só registra que a pessoa não quer
 *    mais, o ano pago vale até o fim e as parcelas seguem no cartão, sem reembolso proporcional;
 *  - o 12x que NUNCA FOI PAGO (checkout aberto e abandonado) tem a fatura removida no Asaas: sem
 *    isso ela continuava pagável depois do cancelamento — e depois da exclusão da conta.
 */
import { billingEventsRepo } from '../db/repositories/billingEvents'
import { type Subscription, subscriptionsRepo } from '../db/repositories/subscriptions'
import {
  buscarAssinatura,
  cancelarAssinatura,
  type CobrancaListadaAsaas,
  estornarParcelamento,
  listarCobrancasDaAssinatura,
  listarCobrancasDoParcelamento,
  removerParcelamento,
} from './asaas'
import type { UserId } from './authContext'
import { log } from './logger'
import { pedirEstorno } from './pedidosDeEstorno'
import { piorSituacao, registrarSituacao, type SituacaoDoEstorno, situacaoDoEstorno } from './situacaoDoEstorno'

const DIA = 86_400_000
/** O prazo do CDC art. 49, contado em dias corridos a partir do pagamento confirmado. */
export const DIAS_DE_ARREPENDIMENTO = 7
/** O prazo que a tela promete quando o estorno automático falha e vira manual. */
export const PRAZO_DO_REEMBOLSO_MANUAL_DIAS = 7

const PAGAS = new Set(['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'])

export interface Arrependimento {
  /** Soma do que foi (ou será) devolvido, em reais. */
  valor: number
  /** `true` = o Asaas aceitou todos os PEDIDOS de estorno; `false` = ao menos um ficou para o admin. */
  estornado: boolean
  /** Onde o dinheiro está: só `devolvido` quer dizer que saiu; `manual` = o estorno automático não passou. */
  situacao: 'devolvido' | 'em_andamento' | 'manual'
  /** Identifica o pedido para o titular (o id da marca em `billing_events`). */
  protocolo: string
  registradoEm: number
  /** Só quando `estornado === false`: em quantos dias o reembolso manual sai. */
  prazoManualDias?: number
}

export interface ResultadoDoEncerramento {
  /** Não havia assinatura no provedor — nada a cancelar. */
  semAssinatura: boolean
  /** Até quando o plano vale (epoch ms); `null` = acabou agora (arrependimento) ou não se sabe. */
  valeAte: number | null
  arrependimento: Arrependimento | null
}

/** A data em que o pagamento contou como feito: a confirmação do cartão, senão o pagamento. */
function dataDoPagamento(c: CobrancaListadaAsaas): number | null {
  const d = c.confirmedDate ?? c.paymentDate ?? c.clientPaymentDate
  if (!d) return null
  // Meia-noite de Brasília do dia do pagamento: é o calendário de quem pagou que conta.
  const t = Date.parse(`${d}T00:00:00-03:00`)
  return Number.isFinite(t) ? t : null
}

/**
 * Está dentro dos 7 dias? Do dia do pagamento até o fim do 7º dia seguinte (o prazo do CDC conta
 * da contratação; a tolerância do dia inteiro favorece o consumidor, como a lei manda interpretar).
 */
export function dentroDoArrependimento(dataPagamento: number, agora: number): boolean {
  return agora < dataPagamento + (DIAS_DE_ARREPENDIMENTO + 1) * DIA
}

/** Fim do dia do próximo vencimento, em Brasília. */
function fimDoDia(iso: string | undefined): number | null {
  if (!iso) return null
  const t = Date.parse(`${iso}T23:59:59-03:00`)
  return Number.isFinite(t) ? t : null
}

/** O que aconteceu com um pedido de estorno; `null` = o Asaas não o aceitou (ou o cancelou): fica para o admin. */
type Estorno = SituacaoDoEstorno | null

/** Lê a situação depois do pedido e a grava na marca. */
async function acompanhar(marca: string, pagamentoIds: string[], requestId?: string): Promise<Estorno> {
  const situacao = await situacaoDoEstorno(pagamentoIds)
  return (await registrarSituacao(marca, situacao, requestId)) ? situacao : null
}

/** O que a resposta diz: qualquer recusa é manual; tudo `DONE` é devolvido; o resto está em andamento. */
function situacaoParaATela(estornos: Estorno[]): Arrependimento['situacao'] {
  if (estornos.includes(null)) return 'manual'
  return piorSituacao(estornos as SituacaoDoEstorno[]) === 'devolvido' ? 'devolvido' : 'em_andamento'
}

async function estornarUma(userId: UserId, c: CobrancaListadaAsaas, requestId?: string): Promise<Estorno> {
  const marca = `arrependimento:${c.id}`
  const payload = {
    id: marca,
    event: 'ESTORNO_ARREPENDIMENTO',
    payment: { id: c.id, externalReference: String(userId), value: c.value },
  }
  const novo = await billingEventsRepo.marcarSeNovo(marca, 'asaas', 'ESTORNO_ARREPENDIMENTO', userId, c.id, payload)
  if (!novo) {
    // Já pedido antes: vale o que ficou registrado (aplicado, ou pendente na fila do admin).
    const linha = await billingEventsRepo.ler(marca)
    return linha?.estado === 'aplicado' ? acompanhar(marca, [c.id], requestId) : null
  }
  try {
    await pedirEstorno(c.id, 'Arrependimento em 7 dias (CDC art. 49)', c.value)
  } catch (err) {
    const motivo = `estorno do arrependimento falhou no Asaas: ${String(err).slice(0, 220)}`
    await billingEventsRepo.registrarResultado(marca, 'nao-aplicado', motivo)
    log('error', { event: 'billing_estorno_falhou', error: motivo, requestId })
    return null
  }
  return acompanhar(marca, [c.id], requestId)
}

/** As cobranças pagas, da mais antiga para a mais nova, com a data em que contaram como feitas. */
function pagasEmOrdem(cobrancas: CobrancaListadaAsaas[]): Array<{ c: CobrancaListadaAsaas; em: number }> {
  return cobrancas
    .filter((c) => PAGAS.has(c.status))
    .map((c) => ({ c, em: dataDoPagamento(c) }))
    .filter((x): x is { c: CobrancaListadaAsaas; em: number } => x.em !== null)
    .sort((a, b) => a.em - b.em)
}

/** O fim do dia do vencimento mais próximo entre as cobranças em aberto (não removidas); `null` sem nenhuma. */
function primeiroVencimentoEmAberto(cobrancas: CobrancaListadaAsaas[]): number | null {
  const fins = cobrancas
    .filter((c) => !c.deleted && (c.status === 'PENDING' || c.status === 'OVERDUE'))
    .map((c) => fimDoDia(c.dueDate))
    .filter((t): t is number => t !== null)
  return fins.length ? Math.min(...fins) : null
}

const somaEmReais = (xs: Array<{ c: CobrancaListadaAsaas }>): number =>
  Math.round(xs.reduce((s, { c }) => s + c.value, 0) * 100) / 100

/**
 * O estorno do PARCELAMENTO inteiro, com a mesma disciplina de `estornarUma`: a marca vem antes, e
 * a falha vira pendência reaplicável na fila do admin (`ESTORNO_ARREPENDIMENTO` com `installment`).
 */
async function estornarParcelamentoInteiro(
  userId: UserId,
  parcelamentoId: string,
  pagas: CobrancaListadaAsaas[],
  valor: number,
  requestId?: string,
): Promise<{ estorno: Estorno; protocolo: string }> {
  const marca = `arrependimento:parcelamento:${parcelamentoId}`
  const payload = {
    id: marca,
    event: 'ESTORNO_ARREPENDIMENTO',
    payment: { id: pagas[0].id, installment: parcelamentoId, externalReference: String(userId), value: valor },
  }
  const novo = await billingEventsRepo.marcarSeNovo(
    marca,
    'asaas',
    'ESTORNO_ARREPENDIMENTO',
    userId,
    parcelamentoId,
    payload,
  )
  const ids = pagas.map((c) => c.id)
  if (!novo) {
    const aceito = (await billingEventsRepo.ler(marca))?.estado === 'aplicado'
    return { estorno: aceito ? await acompanhar(marca, ids, requestId) : null, protocolo: marca }
  }
  try {
    await estornarParcelamento(parcelamentoId, 'Arrependimento em 7 dias (CDC art. 49)')
  } catch (err) {
    const motivo = `estorno do parcelamento no arrependimento falhou no Asaas: ${String(err).slice(0, 200)}`
    await billingEventsRepo.registrarResultado(marca, 'nao-aplicado', motivo)
    log('error', { event: 'billing_estorno_falhou', error: motivo, requestId })
    return { estorno: null, protocolo: marca }
  }
  return { estorno: await acompanhar(marca, ids, requestId), protocolo: marca }
}

/** O 12x: arrependimento estorna o parcelamento inteiro; depois dele, o ano pago vale até o fim. */
async function encerrarParcelamento(
  userId: UserId,
  sub: Subscription,
  parcelamentoId: string,
  agora: number,
  requestId?: string,
): Promise<ResultadoDoEncerramento> {
  const parcelas = await listarCobrancasDoParcelamento(parcelamentoId)
  const pagas = pagasEmOrdem(parcelas)
  const primeira = pagas[0]

  if (primeira && dentroDoArrependimento(primeira.em, agora)) {
    const valor = somaEmReais(pagas)
    const r = await estornarParcelamentoInteiro(
      userId,
      parcelamentoId,
      pagas.map(({ c }) => c),
      valor,
      requestId,
    )
    const estornado = r.estorno !== null
    /* No cartão as 12 parcelas confirmam juntas e o estorno leva todas; se alguma ainda estiver em
       aberto (não deveria), ela é removida para não ser cobrada depois do arrependimento. Falha aqui
       não desfaz o arrependimento — fica no log para o admin. */
    if (parcelas.some((c) => c.status === 'PENDING' || c.status === 'OVERDUE')) {
      try {
        await removerParcelamento(parcelamentoId)
      } catch (err) {
        log('error', { event: 'billing_parcelas_pendentes_nao_removidas', error: String(err).slice(0, 160), requestId })
      }
    }
    await subscriptionsRepo.upsert(userId, { status: 'canceled', cancelAtPeriodEnd: 0, currentPeriodEnd: agora })
    log('info', {
      event: estornado ? 'billing_arrependimento_estornado' : 'billing_arrependimento_manual',
      requestId,
    })
    return {
      semAssinatura: false,
      valeAte: null,
      arrependimento: {
        valor,
        estornado,
        situacao: situacaoParaATela([r.estorno]),
        protocolo: r.protocolo,
        registradoEm: agora,
        ...(estornado ? {} : { prazoManualDias: PRAZO_DO_REEMBOLSO_MANUAL_DIAS }),
      },
    }
  }

  /* NADA PAGO e fatura ainda em aberto: é o checkout do 12x que a pessoa abriu e não concluiu. A
     fatura é REMOVIDA — senão ela continua pagável no Asaas depois de a pessoa cancelar (ou apagar a
     conta), e o pagamento cairia numa conta que já disse que não quer, ou que nem existe mais.
     Diferente da limpeza do arrependimento acima, aqui a falha SOBE: é o único efeito deste caminho
     no provedor, e quem chama (Cancelar, Excluir a conta) não pode confirmar o que não aconteceu. */
  if (!primeira && parcelas.some((c) => c.status === 'PENDING' || c.status === 'OVERDUE')) {
    await removerParcelamento(parcelamentoId)
  }

  /* Depois dos 7 dias: nada a cancelar no Asaas — o parcelamento não renova, e as parcelas são do
     cartão (o compromisso do ano, sem reembolso proporcional). A linha registra o cancelamento e o
     acesso fica até o fim do ano que o webhook concedeu. */
  const valeAte = sub.currentPeriodEnd ?? null
  await subscriptionsRepo.upsert(userId, { status: 'canceled', cancelAtPeriodEnd: 1, currentPeriodEnd: valeAte })
  return { semAssinatura: false, valeAte, arrependimento: null }
}

/**
 * Encerra a assinatura do usuário. LANÇA se o Asaas não confirmar o cancelamento (ou não listar
 * as cobranças): quem chama responde 502 e — na exclusão de conta — NÃO apaga nada.
 */
export async function encerrarAssinatura(
  userId: UserId,
  opts: { requestId?: string; agora?: number } = {},
): Promise<ResultadoDoEncerramento> {
  const agora = opts.agora ?? Date.now()
  const sub = await subscriptionsRepo.getActive(userId)
  if (sub?.meio === 'parcelamento' && sub.providerInstallmentId) {
    return encerrarParcelamento(userId, sub, sub.providerInstallmentId, agora, opts.requestId)
  }
  if (!sub?.providerSubscriptionId) return { semAssinatura: true, valeAte: null, arrependimento: null }
  const assinaturaId = sub.providerSubscriptionId

  const cobrancas = await listarCobrancasDaAssinatura(assinaturaId)
  const pagas = pagasEmOrdem(cobrancas)
  const primeira = pagas[0]

  if (primeira && dentroDoArrependimento(primeira.em, agora)) {
    await cancelarAssinatura(assinaturaId)
    const estornos: Estorno[] = []
    for (const { c } of pagas) estornos.push(await estornarUma(userId, c, opts.requestId))
    const todos = !estornos.includes(null)
    await subscriptionsRepo.upsert(userId, { status: 'canceled', cancelAtPeriodEnd: 0, currentPeriodEnd: agora })
    log('info', {
      event: todos ? 'billing_arrependimento_estornado' : 'billing_arrependimento_manual',
      requestId: opts.requestId,
    })
    return {
      semAssinatura: false,
      valeAte: null,
      arrependimento: {
        valor: somaEmReais(pagas),
        estornado: todos,
        situacao: situacaoParaATela(estornos),
        protocolo: `arrependimento:${primeira.c.id}`,
        registradoEm: agora,
        ...(todos ? {} : { prazoManualDias: PRAZO_DO_REEMBOLSO_MANUAL_DIAS }),
      },
    }
  }

  /* NADA PAGO nesta assinatura (o checkout que a pessoa abriu e não concluiu): cancelar NÃO cria período. O `nextDueDate`
     do Asaas já nasce um ciclo à frente, com a 1ª cobrança ainda em aberto; usá-lo como fim dava um mês de Premium a quem
     só abriu e cancelou (achado em 31/12/2026: assinatura em produção com R$ 0,00 recebido valendo até 15/01/2027). Vale
     só o período que a linha JÁ tinha (o de uma assinatura anterior, paga). */
  if (!primeira) {
    await cancelarAssinatura(assinaturaId)
    const jaTinha = sub.currentPeriodEnd ?? null
    await subscriptionsRepo.upsert(userId, { status: 'canceled', cancelAtPeriodEnd: 1, currentPeriodEnd: jaTinha })
    log('info', { event: 'billing_checkout_nao_pago_cancelado', requestId: opts.requestId })
    return { semAssinatura: false, valeAte: jaTinha, arrependimento: null }
  }

  /* Fora dos 7 dias: o fim do período vem do Asaas ANTES de cancelar (depois a assinatura some). É o vencimento da
     primeira cobrança em aberto; o `nextDueDate` só serve sem nenhuma, porque o Asaas gera a cobrança do mês seguinte com
     antecedência e ele passa a apontar para o mês depois dela. */
  let fim: number | null = primeiroVencimentoEmAberto(cobrancas)
  if (fim === null) {
    try {
      fim = fimDoDia((await buscarAssinatura(assinaturaId)).nextDueDate)
    } catch (err) {
      log('warn', {
        event: 'billing_fim_do_periodo_indisponivel',
        error: String(err).slice(0, 160),
        requestId: opts.requestId,
      })
    }
  }
  await cancelarAssinatura(assinaturaId)
  /* Cancelar nunca ESTENDE o que o webhook concedeu (repetir o pedido também não). */
  const concedido = sub.currentPeriodEnd ?? null
  const valeAte = fim !== null && concedido !== null ? Math.min(fim, concedido) : (fim ?? concedido)
  await subscriptionsRepo.upsert(userId, { status: 'canceled', cancelAtPeriodEnd: 1, currentPeriodEnd: valeAte })
  return { semAssinatura: false, valeAte, arrependimento: null }
}
