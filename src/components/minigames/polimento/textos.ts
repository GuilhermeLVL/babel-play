/**
 * OS TEXTOS E AS MINIATURAS DOS JOGOS, COMO NO PROTÓTIPO.
 *
 * `src/data/polimento/jogos-textos.json` foi EXTRAÍDO do protótipo rodando (um jogo por vez, lendo a
 * explicação e o palco da página), não redigitado: título, o que treina, os três passos, o texto de
 * cada nível, as ajudas com o preço, a instrução do palco e a marcação da miniatura
 * (`minis.js:11-30`, `jogos3.js`). Mexer num texto é mexer no desenho: confira com o protótipo.
 */
import type { MinigameId } from '@core';

import type { NivelDoJogo } from '../../../core/minigames/regras';
import dados from '../../../data/polimento/jogos-textos.json';
import { idiomaDaInterface, t } from '../../../lib/i18n';

export interface AjudaNoTexto {
  nome: string;
  /** " · 2 por rodada" no Médio, ou vazio quando a ajuda não tem limite. */
  resto: string;
  txt: string | null;
  custo: string;
}

export interface TextosDoJogo {
  titulo: string;
  /** A frase da primeira tela e do alto do palco (pode ter marcação simples do protótipo). */
  instr: string;
  treina: string;
  passos: string[];
  /** `[nível, o que muda]`; vazio nos jogos sem níveis (Cadavre, Karaokê). */
  niveis: Array<[NivelDoJogo, string]>;
  ajudas: AjudaNoTexto[];
  paragrafos: string[];
  /** A marcação da cena pequena (`.px-mini`). É do protótipo, não vem de quem usa o app. */
  mini: string;
  rodada: string;
}

const TEXTOS = dados as unknown as Record<MinigameId, TextosDoJogo>;

/**
 * Os textos para MOSTRAR: a chave do catálogo é o português do protótipo, então cada campo passa por `t()`.
 * `ajudas[].nome` e `.resto` ficam como vieram: `vezesDaAjuda` e o ícone da ajuda leem o português; quem
 * mostra o nome traduz na hora (`t(a.nome)`). Guardado por idioma: o catálogo é o mesmo até a próxima troca.
 */
const VISTOS = new Map<string, TextosDoJogo>();

function traduzido(jogo: MinigameId, base: TextosDoJogo): TextosDoJogo {
  const chave = `${idiomaDaInterface()}:${jogo}`;
  let v = VISTOS.get(chave);
  if (!v) {
    v = {
      ...base,
      titulo: t(base.titulo),
      instr: t(base.instr),
      treina: t(base.treina),
      passos: base.passos.map((x) => t(x)),
      niveis: base.niveis.map(([n, x]) => [n, t(x)]),
      ajudas: base.ajudas.map((a) => ({ ...a, txt: a.txt ? t(a.txt) : a.txt, custo: t(a.custo) })),
      paragrafos: base.paragrafos.map((x) => t(x)),
    };
    VISTOS.set(chave, v);
  }
  return v;
}

export function textosDoJogo(jogo: MinigameId): TextosDoJogo | null {
  const base = TEXTOS[jogo];
  return base ? traduzido(jogo, base) : null;
}

/** O jogo tem níveis no protótipo (`DIF`, `jogos4.js:30-46`): 16 dos 18. */
export function jogoTemNiveisNoDesenho(jogo: MinigameId): boolean {
  return (TEXTOS[jogo]?.niveis.length ?? 0) > 0;
}

/**
 * Quantas vezes a ajuda vale no nível (`ajudasDe`, `jogos4.js:69-78`): "+10 s" 3/2/1, "Ver resposta"
 * 2/1/1, as do próprio jogo uma a mais no Fácil e uma a menos no Difícil (nunca zero). `null`: sem limite.
 */
export function vezesDaAjuda(ajuda: AjudaNoTexto, nivel: NivelDoJogo): number | null {
  const noMedio = /(\d+) por rodada/.exec(ajuda.resto);
  if (!noMedio) return null;
  if (ajuda.nome === '+10 s') return { facil: 3, medio: 2, dificil: 1 }[nivel];
  if (ajuda.nome === 'Ver resposta') return { facil: 2, medio: 1, dificil: 1 }[nivel];
  return Math.max(1, Number(noMedio[1]) + { facil: 1, medio: 0, dificil: -1 }[nivel]);
}

/** A ordem dos jogos (`ORDEM_JOGOS`, `jogos.js:116`): é ela que decide o "Próximo jogo" da tela de fim. */
export const ORDEM_DOS_JOGOS: readonly MinigameId[] = [
  'memory',
  'wordsearch',
  'termo',
  'scramble',
  'blitz',
  'karuta',
  'choseong',
  'tenis',
  'koffer',
  'bao',
  'vitendawili',
  'shiritori',
  'cadavre',
  'taboo',
  'corredor',
  'karaoke',
  'escuta',
  'ditado',
  'conectores',
  'retraducao',
  'ditadoDeFrase',
  'paresMinimos',
];

/** O nome curto de cada jogo (`curto` em cada `JOGOS[id]`; `jogos.js:309` para a Memória). */
const CURTO: Record<MinigameId, string> = {
  memory: 'Memória',
  wordsearch: 'Caça-palavras',
  termo: 'Termo',
  scramble: 'Frase embaralhada',
  blitz: 'Duelo relâmpago',
  karuta: 'Karuta',
  choseong: 'Choseong',
  tenis: 'Rali',
  koffer: 'Mala',
  bao: 'Bao',
  vitendawili: 'Vitendawili',
  shiritori: 'Shiritori',
  cadavre: 'Cadavre exquis',
  taboo: 'Tabu',
  corredor: 'Corredor',
  karaoke: 'Karaokê',
  escuta: 'Qual foi a fala?',
  ditado: 'Ditado',
  conectores: 'Caça-conectores',
  retraducao: 'Retradução',
  ditadoDeFrase: 'Ditado de frase',
  paresMinimos: 'Pares de sons',
};

export const nomeCurtoDoJogo = (jogo: MinigameId): string => (CURTO[jogo] ? t(CURTO[jogo]) : jogo);

/**
 * Os jogos que vêm depois deste, na ordem do protótipo e dando a volta (`jogos.js:308`). A tela de fim
 * oferece o primeiro que a pessoa pode jogar agora: no app um jogo pode estar sem material.
 */
export function jogosSeguintes(jogo: MinigameId): MinigameId[] {
  const i = ORDEM_DOS_JOGOS.indexOf(jogo);
  return ORDEM_DOS_JOGOS.map((_, k) => ORDEM_DOS_JOGOS[(i + 1 + k) % ORDEM_DOS_JOGOS.length]).filter((j) => j !== jogo);
}

/** O que o placar conta em cada jogo (`unidade` em cada `JOGOS[id]`): "3 de 8 bolas", "2 de 6 pares". */
const UNIDADE: Record<MinigameId, string> = {
  memory: 'pares',
  wordsearch: 'palavras',
  termo: 'palavras',
  scramble: 'frases',
  blitz: 'palavras',
  karuta: 'cartas',
  choseong: 'palavras',
  tenis: 'bolas',
  koffer: 'níveis',
  bao: 'palavras',
  vitendawili: 'enigmas',
  shiritori: 'elos',
  cadavre: 'palavras',
  taboo: 'cartas',
  corredor: 'portas',
  karaoke: 'falas',
  escuta: 'falas',
  ditado: 'falas',
  conectores: 'frases',
  retraducao: 'frases',
  ditadoDeFrase: 'frases',
  paresMinimos: 'pares',
};

/** A unidade em português, que é a chave do catálogo; quem mostra passa por `contagemDoPlacar` ou `t()`. */
export const unidadeDoPlacar = (jogo: MinigameId): string => UNIDADE[jogo] ?? 'palavras';

/** "3 de 8 palavras": o rótulo do placar, com a unidade traduzida. `unidade` é uma das de `UNIDADE`. */
export const contagemDoPlacar = (feitos: number, total: number, unidade: string): string =>
  t('{feitos} de {total} {unidade}', { feitos, total, unidade: t(unidade) });

/**
 * A sobrancelha da partida como o protótipo a escreve: "Rodada · 8 bolas", "Escada · 3 palavras",
 * "Rodada · pares de palavra e tradução" (sem número). O número é o da rodada de verdade (`quantos`).
 */
export function sobrancelhaNoDesenho(jogo: MinigameId, quantos: number, reserva: string): string {
  const molde = TEXTOS[jogo]?.rodada;
  /* O molde traduzido guarda o mesmo número do original: é ele que `quantos` troca. */
  return molde ? t(molde).replace(/\d+/, String(quantos)) : reserva;
}
