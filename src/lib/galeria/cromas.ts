/**
 * A COR DE UMA PEÇA — a variação de matiz das faíscas (e de qualquer peça que hoje tenha uma cor só).
 *
 * É preferência, guardada só neste aparelho, e livre para todo mundo desde 27/12/2026 (antes cada cor se comprava).
 */
import { MATIZES } from './paletas';

const CHAVE = 'babel.croma_equipado';

const guardados = (): Record<string, string> => {
  try {
    return (JSON.parse(localStorage.getItem(CHAVE) || '{}') as Record<string, string>) ?? {};
  } catch {
    return {};
  }
};

export const cromaEquipado = (itemId: string): string | null => guardados()[itemId] ?? null;

export function equiparCroma(itemId: string, matiz: string | null): void {
  try {
    const m = guardados();
    if (matiz) m[itemId] = matiz;
    else delete m[itemId];
    localStorage.setItem(CHAVE, JSON.stringify(m));
  } catch {
    /* sem storage */
  }
}

/** Só o matiz muda, com saturação e luz fixas: uma cor não pode deixar a partícula invisível num dos temas. */
export const corDoMatiz = (h: number): string => `hsl(${h} 78% 62%)`;

/** A cor escolhida para a peça, ou `null` (vale o token do tema). */
export function corDoCromaEquipado(itemId: string): string | null {
  const m = MATIZES.find((x) => x.id === cromaEquipado(itemId));
  return m ? corDoMatiz(m.h) : null;
}
