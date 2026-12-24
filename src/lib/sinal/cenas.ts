import { useSyncExternalStore } from 'react';

/**
 * O QUE AS PARTÍCULAS MOSTRAM AGORA (openspec `visual-sinal`). Cada tela declara a sua cena e o lugar dela (`CenaSinal`);
 * quem desenha é um palco só, atrás do app (`PalcoSinal`), e por isso a troca de tela é uma transição, não um corte.
 */
export type ObjetoDoSinal =
  | 'controle'
  | 'livro'
  | 'baloes'
  | 'trofeu'
  | 'microfone'
  | 'fone'
  | 'notebook'
  | 'relogio'
  | 'calendario'
  | 'lupa'
  | 'documento'
  | 'lampada'
  | 'mala'
  | 'coracao'
  | 'bandeira'
  | 'ingresso'
  | 'equipe'
  | 'foguete'
  | 'sacola'
  | 'globo'
  | 'casa';
export type CenaDoSinal =
  | { tipo: 'onda' }
  | { tipo: 'som' }
  | { tipo: 'objeto'; nome: ObjetoDoSinal }
  | { tipo: 'texto'; texto: string; destaque?: boolean }
  | { tipo: 'medida'; fracao: number; texto: string }
  | { tipo: 'forma'; nome: 'anel' | 'helice' | 'galaxia' | 'cristal' | 'esfera' | 'nuvem' };

export interface Pedido {
  cena: CenaDoSinal;
  /** O elemento que marca o espaço da cena na tela. */
  lugar: HTMLElement;
  /** O volume do som agora (0 a 1), para as cenas que o acompanham. */
  nivel?: () => number;
}

const pilha = new Map<symbol, Pedido>();
const ouvintes = new Set<() => void>();
let atual: Pedido | null = null;

function avisar() {
  atual = [...pilha.values()].at(-1) ?? null;
  for (const f of ouvintes) f();
}
export function pedirCena(quem: symbol, pedido: Pedido): void {
  pilha.set(quem, pedido);
  avisar();
}
export function largarCena(quem: symbol): void {
  if (pilha.delete(quem)) avisar();
}
export const cenaPedida = (): Pedido | null => atual;
export function assinarCenas(f: () => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

/** As partículas estão de pé neste aparelho? Sem WebGL 2 a tela mostra só o texto (a cena nunca é a única informação). */
let palcoDePe = false;
export function marcarPalco(dePe: boolean): void {
  palcoDePe = dePe;
  for (const f of ouvintes) f();
}
export const usePalcoDePe = (): boolean =>
  useSyncExternalStore(
    assinarCenas,
    () => palcoDePe,
    () => false,
  );
