/**
 * O CONTADOR DE AO VIVO NO APARELHO (openspec `economia-de-uso`, tarefas 2.5 e 2.6; `design.md` D1 e D2). Puro e isomórfico:
 * o relógio entra por parâmetro, e nada aqui toca em `localStorage`, rede ou DOM (o armazém é `src/lib/minutosAoVivo/`).
 *
 * O Grátis (com ou sem conta) tem `MINUTOS_AO_VIVO.tetoDiaGratisMin` por dia de Ao vivo no aparelho, mais o que ganhou
 * ESTUDANDO naquele dia (`ganhosMin`, que vem do SERVIDOR: `ganhosPorEstudo.ts`). O dia é o do FUSO GRAVADO
 * (`decidirFuso`: o fuso pedido vale no primeiro uso e só troca a cada 24 h), não o do relógio do aparelho. Plano pago não tem
 * teto. Perfil protegido não soma ganhos: o resultado de estudo dele rende Seeds, nunca mais tempo de tela.
 *
 * O contador mora no aparelho de propósito: burlar o teto local não custa nada a ninguém (custo zero, é regra de produto),
 * então não precisa de guarda no servidor. O que é dinheiro ou crédito vem do servidor.
 */
import { decidirFuso, diaNoFuso, type FusoGravado } from '../learning/economia';
import { MINUTOS_AO_VIVO } from '../planos';

export interface ContadorDoAoVivo {
  /** O fuso gravado neste aparelho para a conta (a régua é `decidirFuso`). */
  fuso: FusoGravado;
  /** O dia do contador no fuso gravado, `AAAA-MM-DD`; `null` = nunca contou. */
  dia: string | null;
  /** Ao vivo já usado no `dia`, em ms. */
  usadoMs: number;
  /** Os minutos ganhos estudando em `ganhosDia` (do servidor). */
  ganhosMin: number;
  ganhosDia: string | null;
  /**
   * Os minutos ganhos HOJE com o anúncio premiado `minutos-20` (do servidor, no mesmo `ganhosDia`). Somam ao teto POR FORA
   * dos 60 min de ganhos por estudo: são escolha da pessoa e têm o teto próprio de 3 por dia.
   */
  premiadoMin?: number;
}

export const CONTADOR_VAZIO: ContadorDoAoVivo = Object.freeze({
  fuso: { fuso: null, desde: null },
  dia: null,
  usadoMs: 0,
  ganhosMin: 0,
  ganhosDia: null,
  premiadoMin: 0,
});

const MIN_MS = 60_000;

/** Um passo de contagem maior que isto é salto de relógio ou aba dormindo, não uso: não soma além disto. */
export const PASSO_MAXIMO_MS = 5 * MIN_MS;

/** Leitura defensiva do que veio do armazém (campo faltando ou torto vira o padrão). */
export function contadorValido(bruto: unknown): ContadorDoAoVivo {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return CONTADOR_VAZIO;
  const b = bruto as Partial<Record<keyof ContadorDoAoVivo, unknown>>;
  const f = (b.fuso && typeof b.fuso === 'object' ? b.fuso : {}) as Partial<FusoGravado>;
  const dia = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  return {
    fuso: { fuso: typeof f.fuso === 'string' ? f.fuso : null, desde: typeof f.desde === 'number' ? f.desde : null },
    dia: dia(b.dia),
    usadoMs: num(b.usadoMs),
    ganhosMin: num(b.ganhosMin),
    ganhosDia: dia(b.ganhosDia),
    premiadoMin: num(b.premiadoMin),
  };
}

/**
 * Põe o contador no dia de `agora`. O fuso gravado é decidido pela régua do core; o dia mudou (meia-noite no fuso gravado),
 * o uso zera. O dia dos ganhos NÃO é tocado aqui: ganho de ontem simplesmente não vale hoje (`saldoDoAoVivo`).
 */
export function rolarDoDia(c: ContadorDoAoVivo, agora: number, fusoPedido: string | null): ContadorDoAoVivo {
  const { fuso, gravar } = decidirFuso(c.fuso, fusoPedido, agora);
  const gravado = gravar ?? c.fuso;
  const dia = diaNoFuso(agora, fuso);
  const mudou = dia !== c.dia;
  if (!mudou && !gravar) return c;
  return { ...c, fuso: { fuso: gravado.fuso, desde: gravado.desde }, dia, usadoMs: mudou ? 0 : c.usadoMs };
}

/** Soma `ms` de Ao vivo ao dia de `agora` (com a virada da meia-noite e o teto do passo). */
export function somarNoDia(
  c: ContadorDoAoVivo,
  ms: number,
  agora: number,
  fusoPedido: string | null,
): ContadorDoAoVivo {
  const r = rolarDoDia(c, agora, fusoPedido);
  if (!Number.isFinite(ms) || ms <= 0) return r;
  return { ...r, usadoMs: r.usadoMs + Math.min(ms, PASSO_MAXIMO_MS) };
}

/**
 * O servidor é a autoridade do fuso da conta e do saldo de ganhos. `dia` é o dia que ELE calculou: se não é o do contador
 * (os dois fusos ainda divergem), o ganho não vale agora e o próximo pedido acerta.
 */
export function aplicarSaldoDoServidor(
  c: ContadorDoAoVivo,
  s: { dia: string; fuso: string; ganhosMin: number; premiadoMin?: number },
  agora: number,
): ContadorDoAoVivo {
  const fuso = c.fuso.fuso === s.fuso ? c.fuso : { fuso: s.fuso, desde: agora };
  const dia = diaNoFuso(agora, s.fuso);
  const mudou = dia !== c.dia;
  return {
    ...c,
    fuso,
    dia,
    usadoMs: mudou ? 0 : c.usadoMs,
    ganhosMin: Math.max(0, s.ganhosMin),
    ganhosDia: s.dia,
    premiadoMin: Math.max(0, s.premiadoMin ?? 0),
  };
}

export interface EntradaDoSaldo {
  /** Plano pago: sem teto no aparelho. */
  semTeto: boolean;
  /** Perfil protegido: não soma ganhos de minutos. */
  protegido: boolean;
}

export interface SaldoDoAoVivo {
  semTeto: boolean;
  tetoMin: number;
  usadoMin: number;
  restanteMin: number;
  /** O teto do dia foi atingido: o Ao vivo segue no modo leve até a meia-noite do fuso gravado. */
  noTeto: boolean;
}

/** Quanto resta de Ao vivo hoje. O contador precisa estar no dia de `agora` (`rolarDoDia`). */
export function saldoDoAoVivo(c: ContadorDoAoVivo, e: EntradaDoSaldo): SaldoDoAoVivo {
  const usadoMin = c.usadoMs / MIN_MS;
  if (e.semTeto)
    return {
      semTeto: true,
      tetoMin: Number.POSITIVE_INFINITY,
      usadoMin,
      restanteMin: Number.POSITIVE_INFINITY,
      noTeto: false,
    };
  const ganhos = !e.protegido && c.ganhosDia !== null && c.ganhosDia === c.dia ? c.ganhosMin : 0;
  const doPremiado =
    !e.protegido && c.ganhosDia !== null && c.ganhosDia === c.dia
      ? Math.min(c.premiadoMin ?? 0, MINUTOS_AO_VIVO.premiado.min * MINUTOS_AO_VIVO.premiado.vezesDia)
      : 0;
  const tetoMin = MINUTOS_AO_VIVO.tetoDiaGratisMin + Math.min(ganhos, MINUTOS_AO_VIVO.ganhoTetoDiaMin) + doPremiado;
  return {
    semTeto: false,
    tetoMin,
    usadoMin,
    restanteMin: Math.max(0, tetoMin - usadoMin),
    noTeto: usadoMin >= tetoMin,
  };
}

/** O instante (ms) em que o dia do fuso vira: a próxima meia-noite de `fuso` depois de `agora`. */
export function proximaMeiaNoite(agora: number, fuso: string): number {
  const hoje = diaNoFuso(agora, fuso);
  let a = agora;
  let b = agora + 26 * 3_600_000; // nenhum dia tem mais de 25 h (fuso com horário de verão)
  while (b - a > 1) {
    const meio = Math.floor((a + b) / 2);
    if (diaNoFuso(meio, fuso) === hoje) a = meio;
    else b = meio;
  }
  return b;
}

/**
 * A TROCA ENTRE FALAS, nunca no meio de uma: ao atingir o teto, as falas que já existiam (em curso ou prontas) continuam
 * traduzidas como estavam; só a fala que NASCE depois cai no modo leve. `congeladas` é a foto dos ids no instante do teto.
 */
export function falaEmModoLeve(modoLeve: boolean, congeladas: ReadonlySet<string> | null, segId: string): boolean {
  return modoLeve && !(congeladas?.has(segId) ?? false);
}
