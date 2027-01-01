/**
 * CRÉDITOS DE USO: AS REGRAS PURAS (openspec `economia-de-uso`, fase 3, tarefas 4.2 a 4.6; `design.md` D7). Sem rede, sem banco: o
 * servidor (`server/lib/creditosDeUso.ts`) lê o razão e aplica estas contas, e o cliente só mostra o que o servidor devolve.
 *
 *   - compra de VALOR LIVRE: R$ 10 a R$ 200, R$ 1 = 10 créditos, bônus por faixa (`CREDITOS_DE_USO.valorLivre` em `planos.ts`),
 *     pagamento único pelo Asaas. O cliente manda só os reais; créditos e bônus são contados no servidor;
 *   - débito: 1 crédito por minuto de nuvem rápida, 2 de nuance, 4 de polimento. Os segundos se ACUMULAM por nível e o crédito
 *     é cobrado pelo teto (`ceil`): nunca se cobra abaixo do custo, e uma fala de 6 s não custa um crédito inteiro;
 *   - o comprado sai antes da mesada (é o que tem estorno);
 *   - estorno do NÃO USADO em até 7 dias da compra (CDC, art. 49); depois disso o saldo continua e não vence. O bônus é o último a
 *     ser gasto e não vale dinheiro: volta o que foi PAGO e não usado;
 *   - mesada de 60 por mês no Plus, uma vez por mês no fuso gravado da conta.
 */
import type { NivelDaTraducao } from '../nivelDeTraducao';
import { CREDITOS_DE_USO } from '../planos';

/** A tabela de uma compra de valor livre. É parâmetro das contas: outra venda (escola, revenda) traz a sua, com outro sku. */
export interface TabelaDeCreditos {
  sku: string;
  minReais: number;
  maxReais: number;
  creditosPorReal: number;
  faixas: ReadonlyArray<{ deReais: number; bonusPct: number }>;
}

export interface CompraDeCreditos {
  sku: string;
  valorCentavos: number;
  /** Os créditos pagos mais o bônus: o que entra no saldo. */
  creditos: number;
  bonus: number;
  bonusPct: number;
}

/** Quanto rende este valor. `null` fora do intervalo ou com centavos: a compra é em reais inteiros. */
export function compraDeCreditos(
  reais: number,
  tabela: TabelaDeCreditos = CREDITOS_DE_USO.valorLivre,
): CompraDeCreditos | null {
  if (!Number.isInteger(reais) || reais < tabela.minReais || reais > tabela.maxReais) return null;
  const pagos = reais * tabela.creditosPorReal;
  const bonusPct = tabela.faixas.reduce((pct, f) => (reais >= f.deReais ? Math.max(pct, f.bonusPct) : pct), 0);
  const bonus = Math.floor((pagos * bonusPct) / 100);
  return { sku: tabela.sku, valorCentavos: reais * 100, creditos: pagos + bonus, bonus, bonusPct };
}

/**
 * O BÔNUS de um pedido já gravado: o que ele tem além dos créditos pagos. Só a compra de valor livre tem; os pacotes antigos
 * (`u60`, `u150`, `u330`) eram preço fechado, e o dinheiro deles se divide por todos os créditos, como sempre.
 */
export function bonusDoPedido(
  p: { sku: string; creditos: number; valorCentavos: number },
  tabela: TabelaDeCreditos = CREDITOS_DE_USO.valorLivre,
): number {
  if (p.sku !== tabela.sku) return 0;
  return Math.max(0, p.creditos - Math.floor((p.valorCentavos * tabela.creditosPorReal) / 100));
}

/**
 * O AVISO DE QUE O PREMIUM COMPENSA MAIS: para quem não tem plano pago (o crédito só funciona com um), sempre; para quem tem um
 * plano mais barato que o Premium, quando a compra já custa a mensalidade dele. Quem está no Premium, ou num plano do mesmo preço
 * ou mais caro, não vê.
 */
export function premiumCompensaMais(e: {
  valorCentavos: number;
  precoDoPlanoCentavos: number | null;
  precoDoPremiumCentavos: number;
}): boolean {
  if (e.precoDoPlanoCentavos === null) return true;
  return e.precoDoPlanoCentavos < e.precoDoPremiumCentavos && e.valorCentavos >= e.precoDoPremiumCentavos;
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
  /** Quantos dos `creditos` são bônus (`bonusDoPedido`); ausente = nenhum. */
  bonus?: number;
}

export type EstornoDeUso =
  | { ok: true; creditos: number; valorCentavos: number; total: boolean }
  | { ok: false; motivo: 'desconhecido' | 'fora_do_prazo' | 'nada_a_devolver' };

const DIA_MS = 86_400_000;

/**
 * O QUE VOLTA de um pedido pago: o não usado, em até 7 dias da confirmação. O consumo é lido como FIFO sobre o saldo comprado
 * atual: o que resta do pedido P é o saldo comprado menos os créditos dos pedidos pagos DEPOIS dele (que, mais novos, são os
 * últimos a ser gastos), limitado ao tamanho de P.
 *
 * O DINHEIRO é proporcional aos créditos PAGOS que sobraram, arredondado para baixo. Dentro do pedido o bônus é o último a ser
 * gasto: enquanto só ele sobra, não há dinheiro a devolver (e o saldo fica com a pessoa). Sem isso, gastar os 1.000 créditos de
 * R$ 100 e devolver os 300 do bônus renderia R$ 23. Ao estornar, o bônus que restava sai junto.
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
  const bonus = Math.min(pedido.creditos, Math.max(0, pedido.bonus ?? 0));
  const pagosSemUso = naoUsado - bonus;
  if (pagosSemUso <= 0) return { ok: false, motivo: 'nada_a_devolver' };
  const total = naoUsado === pedido.creditos;
  return {
    ok: true,
    creditos: naoUsado,
    valorCentavos: total
      ? pedido.valorCentavos
      : Math.floor((pedido.valorCentavos * pagosSemUso) / (pedido.creditos - bonus)),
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
