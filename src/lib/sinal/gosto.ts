import { useSyncExternalStore } from 'react';

/**
 * DO QUE AS PARTÍCULAS SÃO FEITAS (tela Estilo do protótipo "Frasy Sinal"): a matéria, a fluidez e o tamanho. Cada tema traz a
 * matéria e a física dele; o que a pessoa escolhe vale por cima. Fica neste aparelho: é gosto de tela, não dado de estudo.
 */
export const MATERIAS = ['Ponto', 'Traço', 'Pixel', 'Letra', 'Bolha', 'Tinta'] as const;
export interface Gosto {
  /** Índice em `MATERIAS`; -1 = a do tema. */
  materia: number;
  /** 0,2 (seco) a 2,4 (bem fluido). */
  fluidez: number;
  /** 0,7 a 1,8. */
  tamanho: number;
}
const PADRAO: Gosto = { materia: -1, fluidez: 1, tamanho: 1 };
const CHAVE = 'frasy.particulas';

const entre = (v: unknown, min: number, max: number, reserva: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : reserva;
export function lerGosto(bruto: string | null): Gosto {
  try {
    const g = JSON.parse(bruto ?? '{}') as Partial<Gosto>;
    return {
      materia: Math.round(entre(g.materia, -1, MATERIAS.length - 1, PADRAO.materia)),
      fluidez: entre(g.fluidez, 0.2, 2.4, PADRAO.fluidez),
      tamanho: entre(g.tamanho, 0.7, 1.8, PADRAO.tamanho),
    };
  } catch {
    return PADRAO;
  }
}

let atual: Gosto | null = null;
const ouvintes = new Set<() => void>();
export function gosto(): Gosto {
  if (atual) return atual;
  let bruto: string | null = null;
  try {
    bruto = localStorage.getItem(CHAVE);
  } catch {
    /* sem armazenamento: o padrão */
  }
  return (atual = lerGosto(bruto));
}
export function mudarGosto(parte: Partial<Gosto>): void {
  atual = { ...gosto(), ...parte };
  try {
    localStorage.setItem(CHAVE, JSON.stringify(atual));
  } catch {
    /* sem armazenamento: vale até fechar */
  }
  ouvintes.forEach((f) => f());
}
export function assinarGosto(f: () => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}
export const useGosto = (): Gosto => useSyncExternalStore(assinarGosto, gosto, () => PADRAO);

/** A matéria, a escala e a física de cada tema: [matéria, escala, física]. Quem não está aqui é ponto, como o Sinal. */
const DO_TEMA: Partial<Record<string, readonly [number, number, Record<string, number>]>> = {
  babel: [0, 1, { k: 46 }],
  linear: [1, 1, { k: 30, c: 6 }],
  vercel: [0, 0.86, { k: 64, c: 11, w: 0.08 }],
  mochi: [4, 1, { k: 22, c: 5 }],
  radio: [0, 1, { k: 52, g: 1 }],
  papel: [5, 1, { k: 15, c: 5, w: 0.3 }],
  jardim: [4, 1, { k: 22, c: 4.8, w: 0.5, u: 0.3 }],
  agua: [4, 1, { k: 14, c: 3, w: 0.4, f: 6 }],
  neon: [1, 1, { k: 26, c: 4, w: 0.55, f: 4.5 }],
  fliperama: [2, 1, { k: 80, c: 13, w: 0.02 }],
  observatorio: [0, 1, { k: 16, c: 4, w: 0.26, t: 1 }],
  custom: [3, 1, {}],
};
const FISICA = { k: 38, c: 7.2, w: 0.22, f: 3.2, g: 0, t: 0, u: 0 };
/** O que o motor recebe, com o tema em vigor e a escolha da pessoa. */
export function materiaPara(tema: string | undefined, g: Gosto) {
  const [mat, escala, fisica] = DO_TEMA[tema ?? ''] ?? [0, 1, {}];
  return {
    mat: g.materia < 0 ? mat : g.materia,
    esc: escala * g.tamanho,
    st: { flu: g.fluidez },
    fis: { ...FISICA, ...fisica },
  };
}
