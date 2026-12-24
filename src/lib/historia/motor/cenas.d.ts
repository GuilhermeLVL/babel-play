import type { DefinicaoDeCena } from './boneco';

export const CENAS: Record<string, DefinicaoDeCena>;
/** Uma onda que vai e volta sem fim: segundos, período e adiantamento. */
export function sn(t: number, periodo: number, adiantamento?: number): number;
/** Sobe de 0 a 1, suave, enquanto `x` vai de `a` a `b`. */
export function su(a: number, b: number, x: number): number;
