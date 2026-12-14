/**
 * CRÉDITOS DE USO: AS REGRAS PURAS (openspec `economia-de-uso`, fase 3, tarefas 4.2 a 4.6; `design.md` D7). Sem rede, sem banco: o
 * servidor (`server/lib/creditosDeUso.ts`) lê o razão e aplica estas contas, e o cliente só mostra o que o servidor devolve.
 *
 *   - pacotes: R$ 6,90/60, R$ 14,90/150, R$ 29,90/330 (`CREDITOS_DE_USO` em `planos.ts`), pagamento único pelo Asaas;
 *   - débito: 1 crédito por minuto de nuvem rápida, 2 de nuance, 4 de polimento. Os segundos se ACUMULAM por nível e o crédito
 *     é cobrado pelo teto (`ceil`): nunca se cobra abaixo do custo, e uma fala de 6 s não custa um crédito inteiro;
 *   - o comprado sai antes da mesada (é o que tem estorno);
 *   - estorno do NÃO USADO em até 7 dias da compra (CDC, art. 49); depois disso o saldo continua e não vence;
 *   - mesada de 60 por mês no Plus, uma vez por mês no fuso gravado da conta.
 */
import type { NivelDaTraducao } from '../nivelDeTraducao';
import { CREDITOS_DE_USO } from '../planos';

export type SkuDeUso = (typeof CREDITOS_DE_USO.pacotes)[number]['sku'];

export interface PacoteDeUso {
  sku: SkuDeUso;
  creditos: number;
  precoCentavos: number;
}

export const PACOTES_DE_USO: readonly PacoteDeUso[] = CREDITOS_DE_USO.pacotes;

export function pacoteDeUso(sku: string): PacoteDeUso | undefined {
  return PACOTES_DE_USO.find((p) => p.sku === sku);
}

/** Origem do crédito no razão: o comprado tem estorno e sai primeiro; a mesada é a última a ser gasta. */
export type OrigemDoCredito = 'comprado' | 'mesada';

/**
 * QUANTOS CRÉDITOS DEVE o consumo acumulado de um nível, menos o que já foi cobrado nele. `ceil` no acumulado, não por pedido:
 * duas falas de 30 s de nuance somam 1 min = 2 créditos, e não 2 × ceil(0,5 min × 2).
 */
export function creditosDevidos(
  nivel: NivelDaTraducao,
  segundosJaConsumidos: number,
  segundosNovos: number,
  creditosJaCobrados: number,
): number {
  const porMinuto = CREDITOS_DE_USO.creditosPorMinuto[nivel];
  const total = Math.max(0, segundosJaConsumidos) + Math.max(0, segundosNovos);
  return Math.max(0, Math.ceil((total * porMinuto) / 60) - Math.max(0, creditosJaCobrados));
}

/** O comprado primeiro, a mesada depois. `null` se o saldo somado não cobre. */
export function dividirDebito(
  devido: number,
  saldoComprado: number,
  saldoMesada: number,
): { comprado: number; mesada: number } | null {
  if (devido <= 0) return { comprado: 0, mesada: 0 };
  const comprado = Math.min(devido, Math.max(0, saldoComprado));
  const resto = devido - comprado;
  if (resto > Math.max(0, saldoMesada)) return null;
  return { comprado, mesada: resto };
}

export interface PedidoPagoDeUso {
  id: string;
  creditos: number;
  valorCentavos: number;
  paidAt: number;
}

export type EstornoDeUso =
  | { ok: true; creditos: number; valorCentavos: number; total: boolean }
  | { ok: false; motivo: 'desconhecido' | 'fora_do_prazo' | 'nada_a_devolver' };

const DIA_MS = 86_400_000;

/**
 * O QUE VOLTA de um pedido pago: o não usado, em até 7 dias da confirmação. O consumo é lido como FIFO sobre o saldo comprado
 * atual: o que resta do pedido P é o saldo comprado menos os créditos dos pedidos pagos DEPOIS dele (que, mais novos, são os
 * últimos a ser gastos), limitado ao tamanho de P. O dinheiro devolvido é proporcional ao não usado, arredondado para baixo.
 * `pedidosPagos` são só os ainda não estornados.
 */
export function estornoDoPedido(
  pedidosPagos: readonly PedidoPagoDeUso[],
  saldoComprado: number,
  pedidoId: string,
  agora: number,
): EstornoDeUso {
  const ordenados = [...pedidosPagos].sort((a, b) => a.paidAt - b.paidAt || a.id.localeCompare(b.id));
  const i = ordenados.findIndex((p) => p.id === pedidoId);
  if (i < 0) return { ok: false, motivo: 'desconhecido' };
  const pedido = ordenados[i];
  if (agora - pedido.paidAt > CREDITOS_DE_USO.diasParaEstorno * DIA_MS) return { ok: false, motivo: 'fora_do_prazo' };
  const posteriores = ordenados.slice(i + 1).reduce((s, p) => s + p.creditos, 0);
  const naoUsado = Math.min(pedido.creditos, Math.max(0, saldoComprado - posteriores));
  if (naoUsado <= 0) return { ok: false, motivo: 'nada_a_devolver' };
  const total = naoUsado === pedido.creditos;
  return {
    ok: true,
    creditos: naoUsado,
    valorCentavos: total ? pedido.valorCentavos : Math.floor((pedido.valorCentavos * naoUsado) / pedido.creditos),
    total,
  };
}

/**
 * LIMITE DO ASAAS: no máximo 2 estornos PARCIAIS por cobrança por dia (o 3º devolve 400 `invalid_action`, "só pode ser estornada
 * parcialmente no próximo dia"; verificado no sandbox em 14/12/2026). O app aceita UM por cobrança por dia, para sobrar folga ao
 * suporte. O dia desta regra é o de SÃO PAULO (o Asaas conta em horário de Brasília), não o fuso gravado da conta.
 */
export const ESTORNOS_POR_COBRANCA_POR_DIA = 1;

/** `AAAA-MM-DD` de `agora` em São Paulo. */
export function diaEmSaoPaulo(agora: number): string {
  // ast-grep-ignore: locale-cravado — locale de MÁQUINA: en-CA dá AAAA-MM-DD; ninguém lê este texto.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(agora));
}

/**
 * Já há estorno (não cancelado) criado HOJE (dia de São Paulo) nesta cobrança? `dateCreated` vem do Asaas como `AAAA-MM-DD` ou
 * `AAAA-MM-DD hh:mm:ss`: vale o prefixo de data.
 */
export function estornoDeHojeNaCobranca(
  refunds: ReadonlyArray<{ status?: string; dateCreated?: string }> | null | undefined,
  agora: number,
): boolean {
  const hoje = diaEmSaoPaulo(agora);
  const feitos = (refunds ?? []).filter(
    (r) => String(r?.status ?? '').toUpperCase() !== 'CANCELLED' && String(r?.dateCreated ?? '').slice(0, 10) === hoje,
  );
  return feitos.length >= ESTORNOS_POR_COBRANCA_POR_DIA;
}

/** `AAAA-MM` do mês de `agora` no fuso da conta (a chave da mesada; o fuso vazio ou inválido vale UTC). */
export function mesDaMesada(agora: number, fuso: string): string {
  try {
    // ast-grep-ignore: locale-cravado — locale de MÁQUINA: en-CA dá AAAA-MM-DD (chave do mês da mesada); ninguém lê este texto.
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: fuso || 'UTC',
      year: 'numeric',
      month: '2-digit',
    }).format(new Date(agora));
    return partes.slice(0, 7);
  } catch {
    return new Date(agora).toISOString().slice(0, 7);
  }
}

/** Só o Plus (pago, fora do teste) recebe a mesada; perfil protegido não tem crédito nenhum. */
export function recebeMesada(e: { plano: string; emTeste: boolean; adulto: boolean }): boolean {
  return e.adulto && !e.emTeste && e.plano === 'plus';
}
