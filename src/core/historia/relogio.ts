import type { VozDoEpisodio } from './tipos';

/** A última palavra que já começou no segundo `t` (-1 antes da primeira). */
export function palavraNoTempo(palavras: readonly number[], t: number): number {
  let i = -1;
  while (i + 1 < palavras.length && palavras[i + 1] <= t) i++;
  return i;
}

/**
 * Na dublagem, a cena continua marcada pelas palavras do ORIGINAL: a palavra dita agora vira a que fica na mesma altura da frase.
 * A primeira cai na primeira e a última na última, para nenhum desenho deixar de aparecer.
 */
export function palavraNoOriginal(dita: number, ditas: number, originais: number): number {
  if (dita < 0 || ditas < 1 || originais < 1) return -1;
  if (dita >= ditas - 1) return originais - 1;
  return Math.min(originais - 1, Math.floor((dita * originais) / ditas));
}

/** O volume gravado da voz no segundo `t`, de 0 a 1. */
export function volumeNoTempo(volume: string, t: number): number {
  if (t < 0) return 0;
  const q = t * 25;
  const i = Math.floor(q);
  const g = (j: number) => (j < volume.length ? parseInt(volume[j], 36) / 35 : 0);
  return g(i) + (g(i + 1) - g(i)) * (q - i);
}

/** Sem gravação (voz desligada ou áudio que não abriu): o ritmo de quem lê em silêncio. */
export function temposDeLeitura(palavras: readonly string[]): VozDoEpisodio['tempos'][number] {
  let t = 0.15;
  const inicio = palavras.map((p) => {
    const agora = t;
    t += 0.17 + 0.034 * p.length + (/[.!?]["”’)]*$/.test(p) ? 0.42 : /[,;:—]["”’)]*$/.test(p) ? 0.22 : 0);
    return agora;
  });
  return { dura: t + 0.3, palavras: inicio };
}
