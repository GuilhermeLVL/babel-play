/**
 * O RAZÃO DOS CRÉDITOS DE USO (migração 0070; openspec `economia-de-uso`, D7). Separado de `credits.ts` (a moeda de ENFEITE, `c100`...):
 * a unidade aqui é minuto de nuvem, e as duas nunca se somam.
 *
 * REGRAS QUE VALEM MAIS QUE O CÓDIGO:
 *   1. O saldo é DERIVADO dos eventos (`SUM(creditos)`), nunca um campo mutável. Estorno, devolução e mesada são eventos.
 *   2. Crédito só entra confirmado: o pedido nasce `pendente`; quem o passa a `pago` (e lança a compra) é o webhook, uma vez
 *      (`UPDATE ... WHERE status = 'pendente'` + chave `compra:<pedido>` única).
 *   3. Toda escrita de saldo roda sob `travarUsuario`, na mesma transação da leitura: dois gastos simultâneos não passam os dois.
 *   4. Toda chave é idempotente por conta (`uq_uso_creditos_eventos_user_chave`): reenvio de webhook, de gasto e de mesada é no-op.
 */
import { randomUUID } from 'node:crypto'

import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm'

import {
  creditosDevidos,
  dividirDebito,
  type EstornoDeUso,
  estornoDoPedido,
  type OrigemDoCredito,
} from '../../../src/core/economia/creditosDeUso'
import type { NivelDaTraducao } from '../../../src/core/nivelDeTraducao'
import type { UserId } from '../../lib/authContext'
import { db, emTransacao, type ExecutorDb, travarUsuario } from '../db'
import { usoCreditosEventos, usoCreditosPedidos } from '../schema'

export type PedidoDeUso = typeof usoCreditosPedidos.$inferSelect
export type EventoDeUso = typeof usoCreditosEventos.$inferSelect

export interface SaldoDeUso {
  /** O número que a tela mostra: comprado + mesada, com piso em zero. */
  total: number
  comprado: number
  mesada: number
}

const n = (v: unknown): number => Number(v ?? 0)

/** As chaves exatas das linhas de um gasto (uma por origem): nada de `LIKE`, que trataria `%` e `_` do id como curinga. */
const chavesDoGasto = (spendId: string): string[] => [`d:${spendId}:comprado`, `d:${spendId}:mesada`]

async function saldoNoExecutor(ex: ExecutorDb, userId: string): Promise<SaldoDeUso> {
  const rows = await ex
    .select({ origem: usoCreditosEventos.origem, soma: sql<number>`coalesce(sum(${usoCreditosEventos.creditos}), 0)` })
    .from(usoCreditosEventos)
    .where(and(eq(usoCreditosEventos.userId, userId), isNull(usoCreditosEventos.deletedAt)))
    .groupBy(usoCreditosEventos.origem)
  const por = (o: OrigemDoCredito) => Math.max(0, n(rows.find((r) => r.origem === o)?.soma))
  const comprado = por('comprado')
  const mesada = por('mesada')
  return { total: comprado + mesada, comprado, mesada }
}

/** Insere um evento; `true` só para quem inseriu (a chave já existente é no-op). */
async function inserirEvento(
  ex: ExecutorDb,
  userId: string,
  e: {
    tipo: string
    origem: OrigemDoCredito
    creditos: number
    chave: string
    pedidoId?: string | null
    nivel?: string | null
    segundos?: number | null
  },
  agora: number,
): Promise<boolean> {
  const rows = await ex
    .insert(usoCreditosEventos)
    .values({
      id: randomUUID(),
      createdAt: agora,
      updatedAt: agora,
      userId,
      deletedAt: null,
      tipo: e.tipo,
      origem: e.origem,
      creditos: e.creditos,
      chave: e.chave,
      pedidoId: e.pedidoId ?? null,
      nivel: e.nivel ?? null,
      segundos: e.segundos ?? null,
    })
    .onConflictDoNothing()
    .returning({ id: usoCreditosEventos.id })
  return rows.length > 0
}

export type ResultadoDaConfirmacao =
  | { estado: 'confirmado' | 'ja-confirmado'; pedido: PedidoDeUso }
  | { estado: 'valor-divergente' | 'nao-pendente'; pedido: PedidoDeUso }
  | { estado: 'desconhecido' }

export type ResultadoDoDebito =
  | { estado: 'ok' | 'ja-lancado'; creditos: number; comprado: number; mesada: number }
  | { estado: 'sem-saldo'; falta: number; saldo: number }

export const usoCreditosRepo = {
  /** Registra a INTENÇÃO de compra. Não concede nada. */
  async criarPedido(
    userId: UserId,
    input: { sku: string; creditos: number; valorCentavos: number; forma: string; providerPaymentId: string },
  ): Promise<PedidoDeUso> {
    const agora = Date.now()
    const linha = {
      id: randomUUID(),
      createdAt: agora,
      updatedAt: agora,
      userId,
      deletedAt: null,
      sku: input.sku,
      creditos: input.creditos,
      valorCentavos: input.valorCentavos,
      forma: input.forma,
      providerPaymentId: input.providerPaymentId,
      status: 'pendente',
      paidAt: null,
    }
    await db.insert(usoCreditosPedidos).values(linha)
    return linha
  },

  async pedidoPorPagamento(providerPaymentId: string): Promise<PedidoDeUso | null> {
    const rows = await db
      .select()
      .from(usoCreditosPedidos)
      .where(and(eq(usoCreditosPedidos.providerPaymentId, providerPaymentId), isNull(usoCreditosPedidos.deletedAt)))
      .limit(1)
    return rows[0] ?? null
  },

  async pedidoDaConta(userId: UserId, pedidoId: string): Promise<PedidoDeUso | null> {
    const rows = await db
      .select()
      .from(usoCreditosPedidos)
      .where(
        and(
          eq(usoCreditosPedidos.id, pedidoId),
          eq(usoCreditosPedidos.userId, userId),
          isNull(usoCreditosPedidos.deletedAt),
        ),
      )
      .limit(1)
    return rows[0] ?? null
  },

  async pedidosPagos(userId: UserId): Promise<PedidoDeUso[]> {
    return db
      .select()
      .from(usoCreditosPedidos)
      .where(
        and(
          eq(usoCreditosPedidos.userId, userId),
          eq(usoCreditosPedidos.status, 'pago'),
          isNull(usoCreditosPedidos.deletedAt),
        ),
      )
      .orderBy(asc(usoCreditosPedidos.paidAt), asc(usoCreditosPedidos.id))
  },

  /**
   * O WEBHOOK CONFIRMOU O PAGAMENTO. Confere o VALOR contra o pedido (nunca contra o plano) e só então lança a compra, uma vez.
   * `valorPagoCentavos` vem do Asaas (a leitura autoritativa que o webhook já faz), não do payload.
   */
  async confirmarPedido(providerPaymentId: string, valorPagoCentavos: number): Promise<ResultadoDaConfirmacao> {
    const achado = await this.pedidoPorPagamento(providerPaymentId)
    if (!achado) return { estado: 'desconhecido' }
    if (achado.status === 'pago') return { estado: 'ja-confirmado', pedido: achado }
    if (achado.status !== 'pendente') return { estado: 'nao-pendente', pedido: achado }
    if (Math.round(valorPagoCentavos) !== achado.valorCentavos) return { estado: 'valor-divergente', pedido: achado }
    const userId = achado.userId as string
    return emTransacao(async (tx) => {
      await travarUsuario(tx, userId)
      const agora = Date.now()
      const atualizadas = await tx
        .update(usoCreditosPedidos)
        .set({ status: 'pago', paidAt: agora, updatedAt: agora })
        .where(and(eq(usoCreditosPedidos.id, achado.id), eq(usoCreditosPedidos.status, 'pendente')))
        .returning()
      if (atualizadas.length === 0) {
        const atual = await tx.select().from(usoCreditosPedidos).where(eq(usoCreditosPedidos.id, achado.id)).limit(1)
        return { estado: 'ja-confirmado' as const, pedido: atual[0] ?? achado }
      }
      await inserirEvento(
        tx,
        userId,
        {
          tipo: 'compra',
          origem: 'comprado',
          creditos: achado.creditos,
          chave: `compra:${achado.id}`,
          pedidoId: achado.id,
        },
        agora,
      )
      return { estado: 'confirmado' as const, pedido: atualizadas[0] }
    })
  },

  /**
   * ESTORNO/CHARGEBACK/REMOÇÃO vindos do provedor: o pedido pago devolve TODO o que concedeu (evento inverso, nunca DELETE); o
   * pendente só é cancelado. Idempotente: a chave `estorno:<pedido>` é a mesma do estorno pedido pela pessoa, então os dois
   * caminhos nunca descontam em dobro. O saldo pode ficar abaixo do que já foi gasto: a tela mostra o piso em zero.
   */
  async devolverPedidoDoProvedor(providerPaymentId: string): Promise<'aplicado' | 'ja-aplicado' | 'desconhecido'> {
    const achado = await this.pedidoPorPagamento(providerPaymentId)
    if (!achado) return 'desconhecido'
    const userId = achado.userId as string
    return emTransacao(async (tx) => {
      await travarUsuario(tx, userId)
      const agora = Date.now()
      if (achado.status === 'pendente') {
        await tx
          .update(usoCreditosPedidos)
          .set({ status: 'cancelado', updatedAt: agora })
          .where(and(eq(usoCreditosPedidos.id, achado.id), eq(usoCreditosPedidos.status, 'pendente')))
        return 'aplicado' as const
      }
      if (achado.status !== 'pago') return 'ja-aplicado' as const
      await tx
        .update(usoCreditosPedidos)
        .set({ status: 'estornado', updatedAt: agora })
        .where(and(eq(usoCreditosPedidos.id, achado.id), eq(usoCreditosPedidos.status, 'pago')))
      const novo = await inserirEvento(
        tx,
        userId,
        {
          tipo: 'estorno',
          origem: 'comprado',
          creditos: -achado.creditos,
          chave: `estorno:${achado.id}`,
          pedidoId: achado.id,
        },
        agora,
      )
      return novo ? ('aplicado' as const) : ('ja-aplicado' as const)
    })
  },

  /** O saldo derivado: comprado + mesada. */
  async saldo(userId: UserId): Promise<SaldoDeUso> {
    return saldoNoExecutor(db, userId)
  },

  /** O extrato: os eventos mais novos primeiro. */
  async extrato(userId: UserId, limite = 30): Promise<EventoDeUso[]> {
    return db
      .select()
      .from(usoCreditosEventos)
      .where(and(eq(usoCreditosEventos.userId, userId), isNull(usoCreditosEventos.deletedAt)))
      .orderBy(desc(usoCreditosEventos.createdAt), desc(usoCreditosEventos.id))
      .limit(limite)
  },

  /** A MESADA do Plus: `mesada:<AAAA-MM>`, uma vez por mês. `true` só para quem lançou. */
  async lancarMesada(userId: UserId, mes: string, creditos: number, agora = Date.now()): Promise<boolean> {
    return emTransacao(async (tx) => {
      await travarUsuario(tx, userId)
      return inserirEvento(tx, userId, { tipo: 'mesada', origem: 'mesada', creditos, chave: `mesada:${mes}` }, agora)
    })
  },

  /**
   * DÉBITO DE CONSUMO DE NUVEM, idempotente por `spendId`. Os segundos se acumulam por nível e o crédito é cobrado pelo teto
   * (`creditosDevidos`), então uma fala curta soma sem custar um crédito inteiro. O comprado sai antes da mesada. Sob a trava
   * do usuário, na mesma transação da leitura do saldo: o saldo nunca fica negativo por corrida.
   */
  async debitarConsumo(
    userId: UserId,
    input: { spendId: string; nivel: NivelDaTraducao; segundos: number },
    agora = Date.now(),
  ): Promise<ResultadoDoDebito> {
    const segundos = Math.max(0, Math.round(input.segundos))
    return emTransacao(async (tx) => {
      await travarUsuario(tx, userId)
      const ja = await tx
        .select({ creditos: usoCreditosEventos.creditos, origem: usoCreditosEventos.origem })
        .from(usoCreditosEventos)
        .where(
          and(
            eq(usoCreditosEventos.userId, userId),
            isNull(usoCreditosEventos.deletedAt),
            inArray(usoCreditosEventos.chave, chavesDoGasto(input.spendId)),
          ),
        )
      if (ja.length > 0) {
        const c = ja.filter((r) => r.origem === 'comprado').reduce((s, r) => s - n(r.creditos), 0)
        const m = ja.filter((r) => r.origem === 'mesada').reduce((s, r) => s - n(r.creditos), 0)
        return { estado: 'ja-lancado' as const, creditos: c + m, comprado: c, mesada: m }
      }
      const acumulado = await tx
        .select({
          segundos: sql<number>`coalesce(sum(${usoCreditosEventos.segundos}), 0)`,
          creditos: sql<number>`coalesce(sum(${usoCreditosEventos.creditos}), 0)`,
        })
        .from(usoCreditosEventos)
        .where(
          and(
            eq(usoCreditosEventos.userId, userId),
            isNull(usoCreditosEventos.deletedAt),
            eq(usoCreditosEventos.nivel, input.nivel),
            sql`${usoCreditosEventos.tipo} in ('debito', 'devolucao')`,
          ),
        )
      const devido = creditosDevidos(input.nivel, n(acumulado[0]?.segundos), segundos, -n(acumulado[0]?.creditos))
      const saldo = await saldoNoExecutor(tx, userId)
      const divisao = dividirDebito(devido, saldo.comprado, saldo.mesada)
      if (!divisao) return { estado: 'sem-saldo' as const, falta: devido - saldo.total, saldo: saldo.total }
      /* Sempre ao menos uma linha: é ela que guarda os segundos (a base do acúmulo), mesmo com débito zero. */
      const linhas: Array<{ origem: OrigemDoCredito; creditos: number }> = []
      if (divisao.comprado > 0) linhas.push({ origem: 'comprado', creditos: divisao.comprado })
      if (divisao.mesada > 0) linhas.push({ origem: 'mesada', creditos: divisao.mesada })
      if (linhas.length === 0) linhas.push({ origem: 'comprado', creditos: 0 })
      for (const [i, l] of linhas.entries()) {
        await inserirEvento(
          tx,
          userId,
          {
            tipo: 'debito',
            origem: l.origem,
            creditos: -l.creditos,
            chave: `d:${input.spendId}:${l.origem}`,
            nivel: input.nivel,
            segundos: i === 0 ? segundos : 0,
          },
          agora,
        )
      }
      return { estado: 'ok' as const, creditos: devido, comprado: divisao.comprado, mesada: divisao.mesada }
    })
  },

  /** A nuvem NÃO respondeu: o débito deste `spendId` volta inteiro (evento inverso, idempotente). */
  async devolverConsumo(userId: UserId, spendId: string, agora = Date.now()): Promise<boolean> {
    return emTransacao(async (tx) => {
      await travarUsuario(tx, userId)
      const debitos = await tx
        .select()
        .from(usoCreditosEventos)
        .where(
          and(
            eq(usoCreditosEventos.userId, userId),
            isNull(usoCreditosEventos.deletedAt),
            eq(usoCreditosEventos.tipo, 'debito'),
            inArray(usoCreditosEventos.chave, chavesDoGasto(spendId)),
          ),
        )
      let devolveu = false
      for (const d of debitos) {
        const novo = await inserirEvento(
          tx,
          userId,
          {
            tipo: 'devolucao',
            origem: d.origem as OrigemDoCredito,
            creditos: -n(d.creditos),
            chave: `v:${spendId}:${d.origem}`,
            nivel: d.nivel,
            segundos: -n(d.segundos),
          },
          agora,
        )
        devolveu = devolveu || novo
      }
      return devolveu
    })
  },

  /**
   * O ESTORNO PEDIDO PELA PESSOA (o não usado, até 7 dias). O cálculo roda DENTRO da trava do usuário, sobre o saldo daquele
   * instante (um gasto simultâneo não deixa devolver crédito já usado), e grava o evento inverso e o status `estornado` ANTES de o
   * dinheiro sair. Se o provedor recusar, `desfazerEstorno` compensa. Devolve o que o core decidiu.
   */
  async reservarEstorno(userId: UserId, pedidoId: string, agora = Date.now()): Promise<EstornoDeUso> {
    return emTransacao(async (tx) => {
      await travarUsuario(tx, userId)
      const pagos = await tx
        .select()
        .from(usoCreditosPedidos)
        .where(
          and(
            eq(usoCreditosPedidos.userId, userId),
            eq(usoCreditosPedidos.status, 'pago'),
            isNull(usoCreditosPedidos.deletedAt),
          ),
        )
      const saldo = await saldoNoExecutor(tx, userId)
      const calculo = estornoDoPedido(
        pagos.map((p) => ({ id: p.id, creditos: p.creditos, valorCentavos: p.valorCentavos, paidAt: p.paidAt ?? 0 })),
        saldo.comprado,
        pedidoId,
        agora,
      )
      if (calculo.ok === false) return calculo
      await tx
        .update(usoCreditosPedidos)
        .set({ status: 'estornado', updatedAt: agora })
        .where(and(eq(usoCreditosPedidos.id, pedidoId), eq(usoCreditosPedidos.status, 'pago')))
      const gravou = await inserirEvento(
        tx,
        userId,
        { tipo: 'estorno', origem: 'comprado', creditos: -calculo.creditos, chave: `estorno:${pedidoId}`, pedidoId },
        agora,
      )
      /* A chave já existia (estorno do provedor no meio): desfaz tudo, nada foi devolvido por aqui. */
      if (!gravou) throw new Error('estorno já registrado para este pedido')
      return calculo
    })
  },

  /**
   * O provedor recusou o estorno: o pedido volta a `pago` e o evento, que nunca chegou a valer (o dinheiro não saiu), sai do
   * razão (`deleted_at`, que também libera a chave para uma nova tentativa). Só desfaz o estorno que ELE reservou.
   */
  async desfazerEstorno(userId: UserId, pedidoId: string, agora = Date.now()): Promise<void> {
    await emTransacao(async (tx) => {
      await travarUsuario(tx, userId)
      await tx
        .update(usoCreditosEventos)
        .set({ deletedAt: agora, updatedAt: agora })
        .where(
          and(
            eq(usoCreditosEventos.userId, userId),
            eq(usoCreditosEventos.chave, `estorno:${pedidoId}`),
            isNull(usoCreditosEventos.deletedAt),
          ),
        )
      await tx
        .update(usoCreditosPedidos)
        .set({ status: 'pago', updatedAt: agora })
        .where(
          and(
            eq(usoCreditosPedidos.id, pedidoId),
            eq(usoCreditosPedidos.userId, userId),
            eq(usoCreditosPedidos.status, 'estornado'),
          ),
        )
    })
  },
}
