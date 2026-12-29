import type { DesenhoNaHora } from './desenhosNaHora';

/**
 * DA PALAVRA AO DESENHO FEITO NA HORA (`desenhosNaHora.ts`): o número em algarismos e o tom da cor. Mora num arquivo à parte porque só
 * quem procura palavra precisa disto; a tela Início, que só pinta, não carrega.
 */

/** O que está escrito em algarismos vale em qualquer idioma: "37", "1995", "1,000", "10:30", "50%", "21st". Até 9 algarismos. */
const ALGARISMOS = /^\d+(?:[.,:]\d+)*(?:%|st|nd|rd|th|º|ª|°)?$/;
export function numeroEscrito(palavra: string): DesenhoNaHora | null {
  const p = palavra.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%º°]+$/gu, '');
  return ALGARISMOS.test(p) && p.replace(/\D/g, '').length <= 9 ? `numero:${p}` : null;
}

/* Os tons, nos idiomas com lista. Só contam ao lado de uma cor, e do lado certo: "light blue" é um azul, "blue light" é uma luz. */
const ANTES = {
  claro: /^(?:light|pale|helle[mnrs]?|светл\p{L}+|бледно|薄い|淡い|연한|밝은)$/iu,
  escuro: /^(?:dark|deep|dunkle[mnrs]?|т[её]мн\p{L}+|濃い|暗い|진한|어두운)$/iu,
};
const DEPOIS = {
  claro: /^(?:clar[oa]s?|clairs?|claires?|pâles?|chiar[oaie])$/iu,
  escuro: /^(?:escur[oa]s?|oscur[oa]s?|foncée?s?|sombres?|scur[oaie])$/iu,
};
/** O tom que vem grudado na cor: "hellblau", "浅蓝", "연분홍". */
const GRUDADO = /^(hell|浅|淡|연)?(dunkel|深|진)?(.+)$/iu;

export type Tom = 'claro' | 'escuro';
/** A cor e o tom de duas palavras vizinhas, ou `null` se nenhuma é um tom no lugar dele. */
export function tomDoPar(primeira: string, segunda: string): { tom: Tom; cor: string } | null {
  for (const tom of ['claro', 'escuro'] as const) {
    if (ANTES[tom].test(primeira)) return { tom, cor: segunda };
    if (DEPOIS[tom].test(segunda)) return { tom, cor: primeira };
  }
  return null;
}
export function separarTom(palavra: string): { tom: Tom; cor: string } | null {
  const m = GRUDADO.exec(palavra);
  return m && (m[1] || m[2]) ? { tom: m[1] ? 'claro' : 'escuro', cor: m[3] } : null;
}

/** A cor no tom pedido: a clara mistura com o branco; a escura, com o preto. */
export function noTom(cor: DesenhoNaHora, tom: Tom): DesenhoNaHora {
  const [alvo, quanto] = tom === 'claro' ? [255, 0.5] : [0, 0.45];
  const canal = (i: number) => {
    const v = parseInt(cor.slice(4 + i, 6 + i), 16);
    return Math.round(v + (alvo - v) * quanto)
      .toString(16)
      .padStart(2, '0');
  };
  return `cor:${canal(0)}${canal(2)}${canal(4)}`;
}
