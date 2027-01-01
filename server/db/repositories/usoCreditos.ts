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

import { and, asc, desc, eq, gte, inArray, isNull, ne, sql } from 'drizzle-orm'

import {
  bonusDoPedido,
  creditosDevidos,
  dividirDebito,
  type EstornoDeUso,
  estornoDoPedido,
  type OrigemDoCredito,
} from '../../../src/core/economia/creditosDeUso'
import type { NivelDaTraducao } from '../../../src/core/nivelDeTraducao'
import { CREDITOS_DE_USO } from '../../../src/core/planos'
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

/**
 * AS DUAS IDENTIDADES DO ESTORNO (revisão de segurança da onda A, 29/11/2026). O estorno/chargeback do PROVEDOR grava
 * `estorno:<pedido>`; o estorno PEDIDO PELA PESSOA (o não usado, até 7 dias) grava `estorno-da-pessoa:<pedido>`. Antes os dois
 * dividiam a chave, e a compensação da pessoa (`desfazerEstorno`, quando o Asaas recusa) apagava o estorno do provedor e
 * devolvia o pedido a `pago`: o dinheiro fora e o crédito de volta.
 */
export const chaveDoEstornoDoProvedor = (pedidoId: string): string => `estorno:${pedidoId}`
export const chaveDoEstornoDaPessoa = (pedidoId: string): string => `estorno-da-pessoa:${pedidoId}`
/** O provedor devolveu o dinheiro de um pedido que a pessoa já tinha estornado: a marca (0 crédito) que trava a compensação. */
export const TIPO_MARCA_DO_PROVEDOR = 'marca_do_provedor'

/** O pedido RELIDO dentro da transação, com a linha travada: toda decisão de cobrança lê o status aqui, nunca antes. */
async function pedidoTravado(ex: ExecutorDb, pedidoId: string): Promise<PedidoDeUso | null> {
  const rows = await ex
    .select()
    .from(usoCreditosPedidos)
    .where(eq(usoCreditosPedidos.id, pedidoId))
    .limit(1)
    .for('update')
  return rows[0] ?? null
}

/** O provedor já devolveu o dinheiro deste pedido (estorno ou chargeback registrado, valendo)? */
async function provedorDevolveu(ex: ExecutorDb, userId: string, pedidoId: string): Promise<boolean> {
  const rows = await ex
    .select({ id: usoCreditosEventos.id })
    .from(usoCreditosEventos)
    .where(
      and(
        eq(usoCreditosEventos.userId, userId),
        eq(usoCreditosEventos.chave, chaveDoEstornoDoProvedor(pedidoId)),
        isNull(usoCreditosEventos.deletedAt),
      ),
    )
    .limit(1)
  return rows.length > 0
}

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
    /* A leitura de fora só ACHA o pedido (e a conta, para a trava). O status é RELIDO dentro da transação, depois da trava do
       usuário e com a linha travada (revisão de segurança da onda A: o status lido fora decidia o ramo, e um estorno/remoção
       que chegasse entre a leitura e a transação era respondido como "já confirmado"). */
    const achado = await this.pedidoPorPagamento(providerPaymentId)
    if (!achado) return { estado: 'desconhecido' }
    const userId = achado.userId as string
    return emTransacao(async (tx) => {
      await travarUsuario(tx, userId)
      const atual = await pedidoTravado(tx, achado.id)
      if (!atual || atual.deletedAt != null) return { estado: 'desconhecido' as const }
      if (atual.status === 'pago') return { estado: 'ja-confirmado' as const, pedido: atual }
      if (atual.status !== 'pendente') return { estado: 'nao-pendente' as const, pedido: atual }
      if (Math.round(valorPagoCentavos) !== atual.valorCentavos)
        return { estado: 'valor-divergente' as const, pedido: atual }
      const agora = Date.now()
      const atualizadas = await tx
        .update(usoCreditosPedidos)
        .set({ status: 'pago', paidAt: agora, updatedAt: agora })
        .where(and(eq(usoCreditosPedidos.id, atual.id), eq(usoCreditosPedidos.status, 'pendente')))
        .returning()
      /* Com a linha travada não há corrida; se ainda assim o UPDATE não mudou nada, nada é creditado e o ramo é o do status real. */
      if (atualizadas.length === 0) {
        const depois = await pedidoTravado(tx, atual.id)
        return depois?.status === 'pago'
          ? { estado: 'ja-confirmado' as const, pedido: depois }
          : { estado: 'nao-pendente' as const, pedido: depois ?? atual }
      }
      await inserirEvento(
        tx,
        userId,
        {
          tipo: 'compra',
          origem: 'comprado',
          creditos: atual.creditos,
          chave: `compra:${atual.id}`,
          pedidoId: atual.id,
        },
        agora,
      )
      return { estado: 'confirmado' as const, pedido: atualizadas[0] }
    })
  },

  /**
   * ESTORNO/CHARGEBACK/REMOÇÃO vindos do provedor: o pedido pago devolve TODO o que concedeu (evento inverso `estorno:<pedido>`,
   * nunca DELETE); o pendente só é cancelado. O pedido que a PESSOA já estornou (status `estornado`) não desconta de novo, mas
   * ganha a marca do provedor (`estorno:<pedido>` com 0 crédito): é ela que impede `desfazerEstorno` de devolver o pedido a
   * `pago` depois de o dinheiro ter saído. Idempotente pela chave. O status é relido sob a trava, dentro da transação.
   */
  async devolverPedidoDoProvedor(providerPaymentId: string): Promise<'aplicado' | 'ja-aplicado' | 'desconhecido'> {
    const achado = await this.pedidoPorPagamento(providerPaymentId)
    if (!achado) return 'desconhecido'
    const userId = achado.userId as string
    return emTransacao(async (tx) => {
      await travarUsuario(tx, userId)
      const atual = await pedidoTravado(tx, achado.id)
      if (!atual) return 'desconhecido' as const
      const agora = Date.now()
      if (atual.status === 'pendente') {
        const mudou = await tx
          .update(usoCreditosPedidos)
          .set({ status: 'cancelado', updatedAt: agora })
          .where(and(eq(usoCreditosPedidos.id, atual.id), eq(usoCreditosPedidos.status, 'pendente')))
          .returning({ id: usoCreditosPedidos.id })
        return mudou.length > 0 ? ('aplicado' as const) : ('ja-aplicado' as const)
      }
      if (atual.status === 'estornado') {
        const marcou = await inserirEvento(
          tx,
          userId,
          {
            tipo: TIPO_MARCA_DO_PROVEDOR,
            origem: 'comprado',
            creditos: 0,
            chave: chaveDoEstornoDoProvedor(atual.id),
            pedidoId: atual.id,
          },
          agora,
        )
        return marcou ? ('aplicado' as const) : ('ja-aplicado' as const)
      }
      if (atual.status !== 'pago') return 'ja-aplicado' as const
      const mudou = await tx
        .update(usoCreditosPedidos)
        .set({ status: 'estornado', updatedAt: agora })
        .where(and(eq(usoCreditosPedidos.id, atual.id), eq(usoCreditosPedidos.status, 'pago')))
        .returning({ id: usoCreditosPedidos.id })
      if (mudou.length === 0) return 'ja-aplicado' as const
      const novo = await inserirEvento(
        tx,
        userId,
        {
          tipo: 'estorno',
          origem: 'comprado',
          creditos: -atual.creditos,
          chave: chaveDoEstornoDoProvedor(atual.id),
          pedidoId: atual.id,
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

  /** O que foi gasto na nuvem desde `desde` (o débito menos o devolvido): a folga que o crédito pago dá ao teto em dólar. */
  async gastosDesde(userId: UserId, desde: number): Promise<number> {
    const rows = await db
      .select({ soma: sql<number>`coalesce(sum(${usoCreditosEventos.creditos}), 0)` })
      .from(usoCreditosEventos)
      .where(
        and(
          eq(usoCreditosEventos.userId, userId),
          isNull(usoCreditosEventos.deletedAt),
          inArray(usoCreditosEventos.tipo, ['debito', 'devolucao']),
          gte(usoCreditosEventos.createdAt, desde),
        ),
      )
    return Math.max(0, -n(rows[0]?.soma))
  },

  /**
   * Os segundos de nuvem deste nível JÁ PAGOS e ainda não usados: o resto do último crédito. O crédito é cobrado no primeiro
   * segundo, então com saldo zero ainda pode haver quase um minuto a entregar.
   */
  async segundosJaPagos(userId: UserId, nivel: NivelDaTraducao): Promise<number> {
    const rows = await db
      .select({
        segundos: sql<number>`coalesce(sum(${usoCreditosEventos.segundos}), 0)`,
        creditos: sql<number>`coalesce(sum(${usoCreditosEventos.creditos}), 0)`,
      })
      .from(usoCreditosEventos)
      .where(
        and(
          eq(usoCreditosEventos.userId, userId),
          isNull(usoCreditosEventos.deletedAt),
          eq(usoCreditosEventos.nivel, nivel),
          inArray(usoCreditosEventos.tipo, ['debito', 'devolucao']),
        ),
      )
    const pagos = (-n(rows[0]?.creditos) * 60) / CREDITOS_DE_USO.creditosPorMinuto[nivel]
    return Math.max(0, Math.floor(pagos - n(rows[0]?.segundos)))
  },

  /** O nível do último minuto debitado desde `desde` e não devolvido; `null` se não houve. */
  async nivelDoUltimoDebito(userId: UserId, desde: number): Promise<NivelDaTraducao | null> {
    const rows = await db
      .select({ tipo: usoCreditosEventos.tipo, chave: usoCreditosEventos.chave, nivel: usoCreditosEventos.nivel })
      .from(usoCreditosEventos)
      .where(
        and(
          eq(usoCreditosEventos.userId, userId),
          isNull(usoCreditosEventos.deletedAt),
          inArray(usoCreditosEventos.tipo, ['debito', 'devolucao']),
          gte(usoCreditosEventos.createdAt, desde),
        ),
      )
      .orderBy(desc(usoCreditosEventos.createdAt))
      .limit(20)
    const devolvidos = new Set(rows.filter((r) => r.tipo === 'devolucao').map((r) => r.chave.slice(2)))
    const valendo = rows.find((r) => r.tipo === 'debito' && !devolvidos.has(r.chave.slice(2)))
    return (valendo?.nivel as NivelDaTraducao | undefined) ?? null
  },

  /** O extrato: os eventos mais novos primeiro. */
  async extrato(userId: UserId, limite = 30): Promise<EventoDeUso[]> {
    return db
      .select()
      .from(usoCreditosEventos)
      .where(
        and(
          eq(usoCreditosEventos.userId, userId),
          isNull(usoCreditosEventos.deletedAt),
          ne(usoCreditosEventos.tipo, TIPO_MARCA_DO_PROVEDOR),
        ),
      )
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
        pagos.map((p) => ({
          id: p.id,
          creditos: p.creditos,
          valorCentavos: p.valorCentavos,
          paidAt: p.paidAt ?? 0,
          bonus: bonusDoPedido(p),
        })),
        saldo.comprado,
        pedidoId,
        agora,
      )
      if (calculo.ok === false) return calculo
      const mudou = await tx
        .update(usoCreditosPedidos)
        .set({ status: 'estornado', updatedAt: agora })
        .where(
          and(
            eq(usoCreditosPedidos.id, pedidoId),
            eq(usoCreditosPedidos.userId, userId),
            eq(usoCreditosPedidos.status, 'pago'),
          ),
        )
        .returning({ id: usoCreditosPedidos.id })
      /* O pedido saiu de `pago` (o provedor estornou no meio): nada a devolver por aqui. */
      if (mudou.length === 0) return { ok: false as const, motivo: 'desconhecido' as const }
      const gravou = await inserirEvento(
        tx,
        userId,
        {
          tipo: 'estorno',
          origem: 'comprado',
          creditos: -calculo.creditos,
          chave: chaveDoEstornoDaPessoa(pedidoId),
          pedidoId,
        },
        agora,
      )
      /* A chave já existia: desfaz tudo (a transação inteira), nada foi devolvido por aqui. */
      if (!gravou) throw new Error('estorno já registrado para este pedido')
      return calculo
    })
  },

  /**
   * O provedor RECUSOU o estorno pedido pela pessoa (e a releitura no Asaas confirmou que o dinheiro não saiu): o evento
   * `estorno-da-pessoa:<pedido>`, que nunca chegou a valer, sai do razão (`deleted_at`, que também libera a chave para uma nova
   * tentativa) e o pedido volta a `pago`. NUNCA desfaz o estorno/chargeback do PROVEDOR: se a marca `estorno:<pedido>` existe, o
   * dinheiro saiu, e o pedido continua `estornado`. O status é relido sob a trava, dentro da transação.
   */
  async desfazerEstorno(
    userId: UserId,
    pedidoId: string,
    agora = Date.now(),
  ): Promise<'desfeito' | 'provedor-devolveu' | 'nada-a-desfazer'> {
    return emTransacao(async (tx) => {
      await travarUsuario(tx, userId)
      const atual = await pedidoTravado(tx, pedidoId)
      if (!atual || atual.userId !== userId || atual.status !== 'estornado') return 'nada-a-desfazer' as const
      if (await provedorDevolveu(tx, userId, pedidoId)) return 'provedor-devolveu' as const
      const apagados = await tx
        .update(usoCreditosEventos)
        .set({ deletedAt: agora, updatedAt: agora })
        .where(
          and(
            eq(usoCreditosEventos.userId, userId),
            eq(usoCreditosEventos.chave, chaveDoEstornoDaPessoa(pedidoId)),
            isNull(usoCreditosEventos.deletedAt),
          ),
        )
        .returning({ id: usoCreditosEventos.id })
      /* Sem o estorno da pessoa valendo, não há o que compensar: o pedido não volta a `pago`. */
      if (apagados.length === 0) return 'nada-a-desfazer' as const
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
      return 'desfeito' as const
    })
  },
}
