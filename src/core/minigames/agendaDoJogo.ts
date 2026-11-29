/**
 * JOGO x MEMÓRIA (openspec `modelo-do-aluno-e-dados` 3.4; decisão D.2 assumida em 29/11/2026; flag `jogos_do_aluno_v2`).
 *
 * A pesquisa sustenta que só a RECORDAÇÃO SEM ALTERNATIVAS prova que a pessoa lembra: escolher entre opções, achar uma palavra
 * numa grade ou parear cartas é reconhecimento, e reconhecimento não deve mexer na agenda (inflaria o intervalo). Com a flag
 * ligada, só os jogos de `RECORDACAO_LIVRE` mandam nota ao agendador, e um único efeito por palavra por dia. Desligada, vale o
 * `writesSrs` de sempre (`MINIGAMES`).
 *
 * "Erro sob pressão de tempo não vira lapso": o único jogo cronometrado (Blitz) é reconhecimento, então com a flag ligada ele
 * nunca chega ao agendador e nenhum erro dele vira lapso. Se um dia um jogo de recordação ganhar relógio, `semLapsoPorTempo`
 * é a regra a aplicar.
 *
 * Puro: sem rede, sem DOM, sem relógio (o dia entra por argumento).
 */
import { type MinigameId, MINIGAMES } from './types';

/** Os jogos em que a pessoa ESCREVE a palavra a partir da tradução, sem alternativas: Termo, Tênis e Choseong. */
export const RECORDACAO_LIVRE: ReadonlySet<MinigameId> = new Set<MinigameId>(['termo', 'tenis', 'choseong']);

/** Os jogos de reconhecimento que, sem a flag, ainda gravam nota. */
export const reconhecimentoQueGravava = (): MinigameId[] =>
  (Object.keys(MINIGAMES) as MinigameId[]).filter((id) => MINIGAMES[id].writesSrs && !RECORDACAO_LIVRE.has(id));

/** Este jogo manda nota ao agendador? (Só a regra do jogo; o limite por dia é de `podeGravarHoje`.) */
export function jogoGravaNaAgenda(gameId: MinigameId, flagLigada: boolean): boolean {
  const def = MINIGAMES[gameId];
  if (!def?.writesSrs) return false;
  return flagLigada ? RECORDACAO_LIVRE.has(gameId) : true;
}

/** Erro de um jogo cronometrado não é lapso: a nota de erro sob relógio não vai ao agendador. */
export function semLapsoPorTempo(gameId: MinigameId, correto: boolean, cronometrado: boolean): boolean {
  return !correto && cronometrado && !RECORDACAO_LIVRE.has(gameId);
}

/** O que já gravou hoje: o dia (`AAAA-MM-DD`) e os ids dos cartões. */
export interface EfeitosDoDia {
  dia: string;
  ids: string[];
}

/** Um efeito por palavra por dia: o cartão já gravou hoje? */
export function podeGravarHoje(estado: EfeitosDoDia | null, dia: string, cardId: string): boolean {
  if (!estado || estado.dia !== dia) return true;
  return !estado.ids.includes(cardId);
}

/** Registra o efeito (vira o estado do dia se o dia mudou). Devolve um objeto novo. */
export function registrarEfeito(estado: EfeitosDoDia | null, dia: string, cardId: string): EfeitosDoDia {
  const base = estado && estado.dia === dia ? estado.ids : [];
  return { dia, ids: base.includes(cardId) ? base : [...base, cardId].slice(-2000) };
}

/** Lê o estado guardado com cuidado (dado de armazém é desconfiável). */
export function lerEfeitos(bruto: unknown): EfeitosDoDia | null {
  if (!bruto || typeof bruto !== 'object') return null;
  const { dia, ids } = bruto as Partial<EfeitosDoDia>;
  if (typeof dia !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dia) || !Array.isArray(ids)) return null;
  return { dia, ids: ids.filter((x): x is string => typeof x === 'string').slice(-2000) };
}
