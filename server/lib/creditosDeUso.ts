/**
 * CRÉDITOS DE USO: O SERVIÇO DO SERVIDOR (openspec `economia-de-uso`, fase 3; `design.md` D3 e D7). Une o razão
 * (`usoCreditosRepo`), as regras puras (`src/core/economia/creditosDeUso.ts`), o Asaas e a ordem de consumo da nuvem.
 *
 * DINHEIRO E AUTORIZAÇÃO NUNCA POR ESTADO GLOBAL: tudo aqui recebe o usuário e a flag POR PEDIDO. A flag `creditos_de_uso` só
 * abre o que é NOVO (comprar, gastar, mesada); um pedido que já existe e foi pago se fecha mesmo com a flag desligada (o
 * dinheiro entrou), e o webhook não depende dela.
 */
import { randomUUID } from 'node:crypto'

import type { Request } from 'express'

import { centavosParaReais } from '../../src/core/creditos'
import {
  type CompraDeCreditos,
  estornoDeHojeNaCobranca,
  mesDaMesada,
  recebeMesada,
} from '../../src/core/economia/creditosDeUso'
import { decidirConsumo } from '../../src/core/economia/ordemDeConsumo'
import { NIVEIS_DA_TRADUCAO, type NivelDaTraducao, rebaixarNivel } from '../../src/core/nivelDeTraducao'
import {
  CREDITOS_DE_USO,
  definicaoDoPlano,
  ehPlanoPago,
  FLAG_CREDITOS_DE_USO,
  type PlanoEfetivo,
} from '../../src/core/planos'
import { estadoDaContaRepo } from '../db/repositories/estadoDaConta'
import { subscriptionsRepo } from '../db/repositories/subscriptions'
import { usageCountersRepo } from '../db/repositories/usageCounters'
import { usoCreditosRepo } from '../db/repositories/usoCreditos'
import { asaasConfigurado, buscarPagamento, criarCliente, criarCobrancaAvulsa } from './asaas'
import type { UserId } from './authContext'
import { contaDoPool, getEntitlements, resolverPlano } from './entitlements'
import { flagLigada } from './flags'
import { ehAdultoDeclarado } from './idade'
import { log } from './logger'
import { pedirEstorno } from './pedidosDeEstorno'
import { situacaoDoEstorno } from './situacaoDoEstorno'
import { capSegundosParaPlano, fusoDaCota, janelaDaCota, METRIC_STT_SEGUNDOS } from './usageQuota'

export type FormaDePagamento = 'pix' | 'cartao' | 'indefinida'

const TIPO_DO_ASAAS: Record<FormaDePagamento, 'PIX' | 'CREDIT_CARD' | 'UNDEFINED'> = {
  pix: 'PIX',
  cartao: 'CREDIT_CARD',
  indefinida: 'UNDEFINED',
}

/** Quem CONTA como adulto para créditos: declarado 18+, ou self-host (sem idade). Perfil protegido nunca vê nem gasta crédito. */
export async function podeTerCreditos(userId: UserId): Promise<boolean> {
  return (await ehAdultoDeclarado(userId)).adulto
}

/* ─────────────── compra ─────────────── */

/**
 * QUEM PODE COMPRAR: quem tem um plano pago valendo, fora do teste. A nuvem só gasta crédito de quem tem plano com nuvem
 * (`abrirConsumoDeNuvem`), então vender para o Grátis seria vender o que não funciona. `precoCentavos` é o do plano, para o aviso
 * do Premium.
 */
export async function planoParaCreditos(
  userId: UserId,
): Promise<{ podeComprar: boolean; precoCentavos: number | null }> {
  const r = await resolverPlano(userId)
  const preco = r.teste === null && ehPlanoPago(r.plano) ? definicaoDoPlano(r.plano, r.matriz).precoMensalBrl : null
  return { podeComprar: preco !== null, precoCentavos: preco === null ? null : Math.round(preco * 100) }
}

export async function abrirCompra(
  destino: UserId,
  dados: { compra: CompraDeCreditos; forma: FormaDePagamento; nome: string; cpfCnpj: string; email?: string },
): Promise<{ linkDePagamento: string | null; pedidoId: string; cobranca: string }> {
  const atual = await subscriptionsRepo.getActive(destino)
  const clienteId =
    atual?.providerCustomerId ?? (await criarCliente(destino, dados.nome, dados.cpfCnpj, dados.email)).id
  const cobranca = await criarCobrancaAvulsa(
    destino,
    clienteId,
    centavosParaReais(dados.compra.valorCentavos),
    `Frasy: ${dados.compra.creditos} créditos de uso`,
    TIPO_DO_ASAAS[dados.forma],
  )
  const pedido = await usoCreditosRepo.criarPedido(destino, {
    sku: dados.compra.sku,
    creditos: dados.compra.creditos,
    valorCentavos: dados.compra.valorCentavos,
    forma: dados.forma,
    providerPaymentId: cobranca.id,
  })
  return { linkDePagamento: cobranca.invoiceUrl ?? null, pedidoId: pedido.id, cobranca: cobranca.id }
}

/* ─────────────── mesada ─────────────── */

/**
 * A MESADA DE 60 do Plus, do mês da conta (no fuso gravado). Preguiçosa e idempotente (chave `mesada:<AAAA-MM>`): quem lê o saldo
 * ou gasta chama; o mês que já foi lançado não lança de novo. Só adulto pagante do Plus, fora do teste.
 */
export async function garantirMesada(userId: UserId, agora = Date.now()): Promise<boolean> {
  const r = await resolverPlano(userId)
  const adulto = (await ehAdultoDeclarado(userId)).adulto
  if (!recebeMesada({ plano: r.plano, emTeste: r.teste !== null, adulto })) return false
  const mes = mesDaMesada(agora, await fusoDaCota(userId))
  return usoCreditosRepo.lancarMesada(userId, mes, CREDITOS_DE_USO.mesadaPlus, agora)
}

/* ─────────────── estorno do não usado ─────────────── */

export type ResultadoDoEstorno =
  | {
      ok: true
      creditos: number
      valorCentavos: number
      /** Só `devolvido` quer dizer que o dinheiro saiu (`situacaoDoEstorno.ts`). */
      situacao: 'devolvido' | 'em_andamento'
    }
  | {
      ok: false
      motivo:
        | 'desconhecido'
        | 'fora_do_prazo'
        | 'nada_a_devolver'
        | 'nao_configurado'
        | 'provedor_recusou'
        | 'em_analise'
        | 'estorno_amanha'
    }

export async function estornarNaoUsado(
  userId: UserId,
  pedidoId: string,
  agora = Date.now(),
): Promise<ResultadoDoEstorno> {
  const pedido = await usoCreditosRepo.pedidoDaConta(userId, pedidoId)
  if (!pedido || pedido.status !== 'pago') return { ok: false, motivo: 'desconhecido' }
  if (!asaasConfigurado()) return { ok: false, motivo: 'nao_configurado' }
  /* O Asaas aceita poucos estornos parciais por cobrança por dia (o 3º volta 400). O app aceita UM: se a cobrança já tem estorno
     de hoje, nem chama o Asaas nem toca o razão. A leitura é só um atalho: se falhar, o 400 do Asaas (abaixo) é a rede de segurança. */
  try {
    const real = await buscarPagamento(pedido.providerPaymentId)
    if (real && estornoDeHojeNaCobranca(real.refunds, agora)) return { ok: false, motivo: 'estorno_amanha' }
  } catch {
    /* segue: o 400 `invalid_action` do estorno cobre o caso */
  }
  /* Primeiro o razão (calculado sob a trava do usuário), depois o dinheiro: se o provedor recusar, o evento é desfeito. O
     contrário (dinheiro fora e crédito ainda no saldo) é o erro que não se conserta sozinho. */
  const calculo = await usoCreditosRepo.reservarEstorno(userId, pedidoId, agora)
  if (calculo.ok === false) return calculo
  const emAndamento = {
    ok: true as const,
    creditos: calculo.creditos,
    valorCentavos: calculo.valorCentavos,
    situacao: 'em_andamento' as const,
  }
  try {
    await pedirEstorno(
      pedido.providerPaymentId,
      'Estorno de créditos de uso não usados (até 7 dias)',
      calculo.valorCentavos / 100,
      { parcial: !calculo.total },
    )
  } catch (err) {
    log('warn', {
      event: 'creditos_de_uso_estorno_recusado',
      error: String((err as Error)?.message ?? err).slice(0, 160),
    })
    /* 400 `invalid_action` de "próximo dia": o Asaas recusou DE FATO (nenhum dinheiro saiu), então o razão é desfeito já. */
    if (recusaPorLimiteDoDia(err)) {
      await usoCreditosRepo.desfazerEstorno(userId, pedidoId, agora)
      return { ok: false, motivo: 'estorno_amanha' }
    }
    /* A exceção não prova que o dinheiro ficou (timeout com o estorno feito, chargeback no meio). Antes de compensar, a verdade
       do Asaas: só o pagamento confirmado como RECEBIDO e sem estorno volta a valer; o resto não compensa. */
    const situacao = await situacaoNoAsaas(pedido.providerPaymentId)
    if (situacao === 'estornado') return emAndamento
    if (situacao === 'recebido') {
      const desfeito = await usoCreditosRepo.desfazerEstorno(userId, pedidoId, agora)
      if (desfeito === 'desfeito') return { ok: false, motivo: 'provedor_recusou' }
    }
    log('warn', { event: 'creditos_de_uso_estorno_em_analise', status: 409 })
    return { ok: false, motivo: 'em_analise' }
  }
  /* Aceito não é devolvido: a mesma régua do cancelamento. O que não concluiu segue na conferência diária. */
  const agoraNoAsaas = await situacaoDoEstorno([pedido.providerPaymentId], calculo.valorCentavos / 100)
  return { ...emAndamento, situacao: agoraNoAsaas === 'devolvido' ? 'devolvido' : 'em_andamento' }
}

/** O 400 `invalid_action` do Asaas para "só pode ser estornada parcialmente no próximo dia". */
export function recusaPorLimiteDoDia(err: unknown): boolean {
  const msg = String((err as Error)?.message ?? err)
  return /HTTP 400/.test(msg) && /invalid_action/.test(msg) && /pr[óo]ximo dia/i.test(msg)
}

/** Status do Asaas em que o dinheiro do pagamento ainda está conosco (nenhum estorno nem disputa). */
const RECEBIDO_NO_ASAAS: ReadonlySet<string> = new Set(['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'])
/** Status do Asaas em que o estorno saiu ou está saindo. */
const ESTORNADO_NO_ASAAS: ReadonlySet<string> = new Set(['REFUNDED', 'REFUND_REQUESTED', 'REFUND_IN_PROGRESS'])

/**
 * O que o ASAAS diz do pagamento depois de uma chamada de estorno que falhou. `recebido` só com o status de recebido E nenhum
 * estorno listado que não tenha sido cancelado; `estornado` com o status de estorno ou um estorno listado; `incerto` para
 * chargeback, pagamento sumido, status desconhecido ou a própria leitura falhando (na dúvida, não se compensa).
 */
async function situacaoNoAsaas(paymentId: string): Promise<'recebido' | 'estornado' | 'incerto'> {
  let real: Awaited<ReturnType<typeof buscarPagamento>>
  try {
    real = await buscarPagamento(paymentId)
  } catch {
    return 'incerto'
  }
  if (!real || real.deleted) return 'incerto'
  const estornoListado = (real.refunds ?? []).some((r) => String(r?.status ?? '').toUpperCase() !== 'CANCELLED')
  if (ESTORNADO_NO_ASAAS.has(real.status) || estornoListado) return 'estornado'
  if (RECEBIDO_NO_ASAAS.has(real.status)) return 'recebido'
  return 'incerto'
}

/* ─────────────── a ordem de consumo ligada às rotas de IA ─────────────── */

/** O pedido de nuvem não pôde ser atendido por nenhuma fonte: o app segue no aparelho. */
export interface RecusaDeConsumo {
  tipo: 'recusa'
  /** A franquia acabou, a pessoa pode decidir e nunca foi perguntada: o app mostra a pergunta UMA vez. */
  perguntarPermissao: boolean
}

export interface ReservaDeConsumo {
  tipo: 'franquia' | 'creditos'
  nivel: NivelDaTraducao
  /** A nuvem NÃO respondeu: devolve o que foi tirado (contador por nível ou créditos). Idempotente. */
  estornar: () => Promise<void>
}

export interface ConsumoDeNuvem {
  /**
   * Decide DE ONDE sai este áudio (franquia do nível -> créditos com permissão -> nível inferior -> aparelho) e reserva. Roda
   * ANTES da cota total do plano. `null` = nada a controlar aqui (a cota total decide, como sempre).
   */
  reservar: (segundos: number) => Promise<ReservaDeConsumo | RecusaDeConsumo | null>
  /** A cota total do mês recusou: tenta cobrir com créditos (só com permissão e saldo). */
  cobrirRecusaDoMes: (segundos: number) => Promise<ReservaDeConsumo | RecusaDeConsumo>
}

const METRICA_DO_NIVEL: Record<NivelDaTraducao, string> = {
  rapida: 'nuvem_nivel_rapida',
  nuance: 'nuvem_nivel_nuance',
  polimento: 'nuvem_nivel_polimento',
}

export const CABECALHO_DO_NIVEL = 'x-nivel-traducao'

/**
 * Abre o consumo da requisição, ou `undefined` quando não vale (flag desligada, perfil protegido, convidado, alívio, BYOK). Só
 * a flag é lida aqui; o resto (idade, permissão, saldo, contadores) é lido sob demanda, só quando a franquia do nível acaba.
 */
export async function abrirConsumoDeNuvem(
  req: Request,
  userId: UserId,
  pedido: { plano: PlanoEfetivo; emTeste: boolean; matriz: Parameters<typeof definicaoDoPlano>[1] },
): Promise<ConsumoDeNuvem | undefined> {
  if (pedido.plano === 'convidado' || pedido.plano === 'free') return undefined
  if (!(await flagLigada(req, FLAG_CREDITOS_DE_USO))) return undefined
  const cru = req.header(CABECALHO_DO_NIVEL)
  const nivelPedido = rebaixarNivel(
    (NIVEIS_DA_TRADUCAO as readonly string[]).includes(cru ?? '') ? (cru as NivelDaTraducao) : undefined,
    getEntitlements(pedido.plano, pedido.matriz),
  )
  /* NUNCA o `x-request-id` (o cliente escolhe): repetir o mesmo id faria o gasto cair em "já lançado" e sair de graça. */
  const spendBase = randomUUID()
  let sequencia = 0

  /* A franquia POR NÍVEL só vale quando o cliente diz o nível (`x-nivel-traducao`). Cliente que não manda o cabeçalho (todos, até a
     captura passar a enviá-lo) cai no pool único do mês: medir tudo como "rápida" esgotaria a franquia da rápida com a da nuance
     intacta. */
  const nivelDeclarado = (NIVEIS_DA_TRADUCAO as readonly string[]).includes(cru ?? '')
  const franquiaPorNivel = nivelDeclarado
    ? definicaoDoPlano(pedido.plano, pedido.matriz).quotas.nuvemPorNivelSegundosMes
    : null

  /** De QUEM é o mês da franquia: o responsável, para o menor que herda a Família (o pool); lido uma vez, sob demanda. */
  let contaDoMes: Promise<UserId> | null = null
  const conta = (): Promise<UserId> => (contaDoMes ??= contaDoPool(userId))

  /** O que RESTA de franquia por nível, no mês do plano. Sem franquia por nível, um pool só (a cota total do STT) vale para todos. */
  async function restante(): Promise<Record<NivelDaTraducao, number>> {
    const dono = await conta()
    const janela = await janelaDaCota(dono)
    if (franquiaPorNivel) {
      const usos = await usageCountersRepo.contagens(
        dono,
        NIVEIS_DA_TRADUCAO.map((n) => ({ metric: METRICA_DO_NIVEL[n], window: janela })),
      )
      return {
        rapida: Math.max(0, franquiaPorNivel.rapida - (usos[0] ?? 0)),
        nuance: Math.max(0, franquiaPorNivel.nuance - (usos[1] ?? 0)),
        polimento: Math.max(0, franquiaPorNivel.polimento - (usos[2] ?? 0)),
      }
    }
    const uso = await usageCountersRepo.get(dono, METRIC_STT_SEGUNDOS, janela)
    const resto = Math.max(0, capSegundosParaPlano(pedido.plano, pedido.emTeste, pedido.matriz) - uso)
    return { rapida: resto, nuance: resto, polimento: resto }
  }

  async function decidir(segundos: number, soSeAcabou: boolean): Promise<ReservaDeConsumo | RecusaDeConsumo | null> {
    const rest = await restante()
    /* A mesada só se confere quando a franquia do nível pedido acabou: é quando o saldo importa. */
    if (soSeAcabou || rest[nivelPedido] <= 0) await garantirMesada(userId).catch(() => false)
    const [adulto, permissao, saldo] = await Promise.all([
      podeTerCreditos(userId),
      estadoDaContaRepo.permissaoDeCreditos(userId),
      usoCreditosRepo.saldo(userId),
    ])
    const d = decidirConsumo({
      nivelPedido,
      restanteDaFranquia: soSeAcabou ? { rapida: 0, nuance: 0, polimento: 0 } : rest,
      creditosLigados: true,
      adulto,
      permissaoDeCreditos: permissao,
      saldoDeCreditos: saldo.total,
    })
    if (d.usar.fonte === 'creditos') {
      const spendId = `${spendBase}:${sequencia++}`
      const r = await usoCreditosRepo.debitarConsumo(userId, { spendId, nivel: d.usar.nivel, segundos })
      if (r.estado === 'sem-saldo') return { tipo: 'recusa', perguntarPermissao: false }
      return {
        tipo: 'creditos',
        nivel: d.usar.nivel,
        estornar: async () => {
          await usoCreditosRepo.devolverConsumo(userId, spendId)
        },
      }
    }
    if (d.usar.fonte === 'franquia') {
      const nivel = d.usar.nivel
      if (!franquiaPorNivel || soSeAcabou)
        return franquiaPorNivel ? { tipo: 'recusa', perguntarPermissao: d.perguntarPermissao } : null
      const dono = await conta()
      const janela = await janelaDaCota(dono)
      const cabe = await usageCountersRepo.reserve(
        dono,
        METRICA_DO_NIVEL[nivel],
        janela,
        franquiaPorNivel[nivel],
        segundos,
      )
      if (!cabe) return { tipo: 'recusa', perguntarPermissao: d.perguntarPermissao }
      return {
        tipo: 'franquia',
        nivel,
        estornar: () => usageCountersRepo.refund(dono, METRICA_DO_NIVEL[nivel], janela, segundos),
      }
    }
    return { tipo: 'recusa', perguntarPermissao: d.perguntarPermissao }
  }

  return {
    async reservar(segundos) {
      return decidir(segundos, false)
    },
    async cobrirRecusaDoMes(segundos) {
      const r = await decidir(segundos, true)
      return r ?? { tipo: 'recusa', perguntarPermissao: false }
    },
  }
}
