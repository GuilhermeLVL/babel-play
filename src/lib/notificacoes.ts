/**
 * A CENTRAL DE NOTIFICAÇÕES — o sino do protótipo aprovado (`E.notifs` + `desenharNotifs`).
 *
 * SÓ EVENTO QUE ACONTECEU. Cada notificação nasce de um fato que o app já produz (ver
 * `lib/estado/useNotificacoes`): palavras vencidas, conquista/nível/baú entregues na fila de
 * recompensas, sessão salva, ofensiva em risco. Nada de "resumo da semana" ou "recibo" que o app
 * não gera.
 *
 * Store de módulo com pub/sub (o mesmo formato do `Toast`), persistido no `localStorage` deste
 * navegador. `chave` deduplica: o mesmo fato (a mesma conquista, as vencidas de um dia) vira UMA
 * notificação, atualizada em vez de repetida.
 *
 * ENXUTA (não entope o sino):
 *   · aviso de um dia (`revisao:`, `ofensiva:`, `missao:` + data) vence quando o dia vira;
 *   · lida some depois de {@link DIAS_DA_LIDA} dias; qualquer uma, depois de {@link DIAS_DE_TUDO};
 *   · no máximo {@link MAXIMO} visíveis (a mais antiga sai);
 *   · "Limpar" tira todas do sino;
 * O que sai do sino vira LÁPIDE (`apagada`): guarda a chave e o texto para o mesmo fato não voltar
 * (a temporada não reavisa, a revisão limpa não reaparece com o mesmo número). Lápides somem
 * depois de {@link DIAS_DA_LAPIDE} dias.
 */

import { t } from './i18n';

export type TomDaNotificacao = '' | 'good' | 'warn' | 'rare';
/**
 * O tipo do aviso nas preferências (Ajustes → Notificações, `lib/preferencias`): quem desliga
 * "revisão" no app deixa de ver esses avisos no sino. `sessao` não tem chave lá:
 * é o recibo de uma ação que a própria pessoa acabou de fazer.
 */
export type TipoDaNotificacao = 'revisao' | 'sessao';
export type IconeDaNotificacao = 'target' | 'library' | 'flame';

export interface Notificacao {
  id: string;
  /** Identidade do fato: a mesma chave atualiza a notificação em vez de criar outra. */
  chave: string;
  tipo: TipoDaNotificacao;
  icone: IconeDaNotificacao;
  tom: TomDaNotificacao;
  titulo: string;
  detalhe: string;
  /** Quando aconteceu (ms). */
  em: number;
  /** Para onde o clique leva (view do app) e com que dado. */
  ir: string;
  dado?: Record<string, string>;
  lida: boolean;
  /** Tirada do sino (limpa, vencida ou excedente): só guarda a chave para o fato não voltar. */
  apagada?: boolean;
}

const CHAVE = 'babel.notificacoes';
export const MAXIMO = 20;
export const DIAS_DA_LIDA = 7;
export const DIAS_DE_TUDO = 30;
export const DIAS_DA_LAPIDE = 120;
const MAXIMO_DE_LAPIDES = 200;
const DIA = 86_400_000;
/** Os avisos que valem por um dia: a chave termina na data local do fato. */
const DO_DIA = /^(?:revisao|ofensiva|missao):(\d{4}-\d{2}-\d{2})$/;

/** Os avisos de prêmio de antes de 27/12/2026 levavam a telas que saíram: não voltam ao sino. */
const DE_RECOMPENSA = /^(?:recompensa|temporada):/;

/** Dia local "2026-09-24". */
export function diaLocal(agora: Date = new Date()): string {
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
}

type Ouvinte = (lista: Notificacao[]) => void;
const ouvintes = new Set<Ouvinte>();

function ler(): Notificacao[] {
  try {
    const bruto = localStorage.getItem(CHAVE);
    const lista = bruto ? (JSON.parse(bruto) as unknown) : [];
    return Array.isArray(lista)
      ? (lista as Notificacao[]).filter((n) => n && typeof n.id === 'string' && !DE_RECOMPENSA.test(n.chave))
      : [];
  } catch {
    return [];
  }
}

/**
 * A faxina: vence o aviso de dia passado, a lida antiga, a muito antiga e o excedente (viram
 * lápide); apaga a lápide velha. Pura — `agora` entra para o teste.
 */
export function arrumar(l: Notificacao[], agora: number = Date.now()): Notificacao[] {
  const hoje = diaLocal(new Date(agora));
  const vivas: Notificacao[] = [];
  const lapides: Notificacao[] = [];
  for (const n of l) {
    if (n.apagada) {
      if (agora - n.em <= DIAS_DA_LAPIDE * DIA) lapides.push(n);
      continue;
    }
    const dia = DO_DIA.exec(n.chave)?.[1];
    const vencida =
      (dia !== undefined && dia < hoje) ||
      (n.lida && agora - n.em > DIAS_DA_LIDA * DIA) ||
      agora - n.em > DIAS_DE_TUDO * DIA ||
      vivas.length >= MAXIMO;
    if (vencida) lapides.push({ ...n, apagada: true, lida: true });
    else vivas.push(n);
  }
  return [...vivas, ...lapides.slice(0, MAXIMO_DE_LAPIDES)];
}

let lista: Notificacao[] = arrumar(ler());
let visiveis: Notificacao[] = lista.filter((n) => !n.apagada);

function gravar(nova: Notificacao[]) {
  lista = arrumar(nova);
  visiveis = lista.filter((n) => !n.apagada);
  try {
    localStorage.setItem(CHAVE, JSON.stringify(lista));
  } catch {
    /* sem storage (aba privada): a central funciona só nesta sessão */
  }
  ouvintes.forEach((o) => o(visiveis));
}

/** As notificações do sino (sem as lápides). */
export function notificacoes(): Notificacao[] {
  return visiveis;
}

/** Roda a faxina agora (o dia pode ter virado com o app aberto). Só grava se algo mudou. */
export function arrumarNotificacoes(agora: number = Date.now()): void {
  const nova = arrumar(lista, agora);
  if (nova.length !== lista.length || nova.some((n, i) => n !== lista[i])) gravar(nova);
}

export function naoLidas(l: Pick<Notificacao, 'lida'>[] = visiveis): number {
  return l.filter((n) => !n.lida).length;
}

export function ouvirNotificacoes(o: Ouvinte): () => void {
  ouvintes.add(o);
  return () => ouvintes.delete(o);
}

export interface NovaNotificacao {
  chave: string;
  tipo: TipoDaNotificacao;
  icone: IconeDaNotificacao;
  tom?: TomDaNotificacao;
  titulo: string;
  detalhe: string;
  ir: string;
  dado?: Record<string, string>;
  em?: number;
  /**
   * Atualiza o texto SEM reabrir: a que já foi lida continua lida e no lugar, e a que foi limpa
   * não volta. Para o fato que diminuiu (menos palavras vencidas depois de uma revisão).
   */
  silenciosa?: boolean;
}

/**
 * Registra um fato. Se a chave já existe: com o MESMO texto, nada muda (o efeito que chama isto
 * roda a cada render de métrica, e a limpa não volta); com texto novo (ex.: mais palavras vencidas
 * no mesmo dia), atualiza e volta a ficar não lida, no topo — a não ser que seja `silenciosa`.
 */
export function notificar(n: NovaNotificacao): void {
  const existente = lista.find((x) => x.chave === n.chave);
  if (existente && existente.titulo === n.titulo && existente.detalhe === n.detalhe) return;
  if (existente && n.silenciosa) {
    if (existente.apagada) return;
    gravar(lista.map((x) => (x === existente ? { ...x, titulo: n.titulo, detalhe: n.detalhe } : x)));
    return;
  }
  const nova: Notificacao = {
    id: existente?.id ?? `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    chave: n.chave,
    tipo: n.tipo,
    icone: n.icone,
    tom: n.tom ?? '',
    titulo: n.titulo,
    detalhe: n.detalhe,
    em: n.em ?? Date.now(),
    ir: n.ir,
    dado: n.dado,
    lida: false,
  };
  gravar([nova, ...lista.filter((x) => x.chave !== n.chave)]);
}

/** Já existe (ou existiu e foi limpa) uma notificação para este fato? Para não recriar. */
export function jaNotificado(chave: string): boolean {
  return lista.some((x) => x.chave === chave);
}

/** O fato deixou de valer (ex.: nenhuma palavra vencida): sai do sino sem lápide. */
export function retirar(chave: string): void {
  if (lista.some((x) => x.chave === chave)) gravar(lista.filter((x) => x.chave !== chave));
}

/** Marca uma como lida. */
export function marcarLida(id: string): void {
  if (!visiveis.some((n) => n.id === id && !n.lida)) return;
  gravar(lista.map((n) => (n.id === id ? { ...n, lida: true } : n)));
}

export function marcarTodasLidas(): void {
  if (!naoLidas()) return;
  gravar(lista.map((n) => ({ ...n, lida: true })));
}

/** "Limpar": tira tudo do sino (vira lápide, para os mesmos fatos não voltarem). */
export function limparNotificacoes(): void {
  if (!visiveis.length) return;
  gravar(lista.map((n) => (n.apagada ? n : { ...n, apagada: true, lida: true })));
}

/** "agora", "há 5 min", "hoje", "ontem" ou a data — o `q` do protótipo. */
export function quando(em: number, agora = Date.now()): string {
  const dif = agora - em;
  if (dif < 60_000) return t('agora');
  if (dif < 3_600_000) return t('há {n} min', { n: Math.floor(dif / 60_000) });
  const d = new Date(em),
    h = new Date(agora);
  const mesmoDia = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (mesmoDia(d, h)) return t('hoje');
  const ontem = new Date(h);
  ontem.setDate(h.getDate() - 1);
  if (mesmoDia(d, ontem)) return t('ontem');
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Só para testes: zera a central. */
export function _zerarNotificacoes(): void {
  gravar([]);
}
