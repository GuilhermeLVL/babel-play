/**
 * OS DESENHOS FEITOS NA HORA (openspec `desenhos-que-se-entendem`): número, mês e cor têm regra, então não são arquivo. O nome já
 * diz tudo (`numero:37`, `mes:10`, `cor:d9292b`) e quem pinta é `lib/sinal/pintarNaHora.ts`. As palavras de cada idioma que levam a
 * eles ficam na mesma lista das outras (`public/sinal/palavras`).
 *
 * A gravura tem duas tintas, e a segunda segue o destaque do tema: serve para tudo, menos para ensinar "red". Na `cor:` ela é a cor
 * que a palavra diz, em qualquer tema; o contorno continua na tinta do texto, então o branco aparece no claro e o preto no escuro.
 */
export type DesenhoNaHora = `numero:${string}` | `mes:${number}` | `cor:${string}`;

export const ehNaHora = (nome: string): nome is DesenhoNaHora => /^(?:numero|mes|cor):/.test(nome);

/** A cor que o desenho ensina, ou `undefined` se ele segue o tema. */
export const corDeVerdade = (nome: string): string | undefined =>
  nome.startsWith('cor:') ? `#${nome.slice(4)}` : undefined;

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
