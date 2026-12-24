import type { Articulacao, Caixa, Camera, Cena, Motor } from './motor';

export interface ContextoDoBoneco {
  S: Motor;
  THREE: typeof import('three');
  parado: boolean;
  imagem(nome: 'cenas' | 'porta' | 'desenhos'): Promise<HTMLImageElement>;
}
export interface Peca {
  n: string;
  p: number[] | number[][];
  v?: [number, number];
  sr?: number;
  z?: number | ((x: number, y: number) => number);
  bl?: number;
  m?: (t: number, r: Articulacao, g: number) => Record<string, number>;
  [resto: string]: unknown;
}
export interface DefinicaoDeCena {
  ps: Peca[];
  cam: (t: number) => Camera;
  [resto: string]: unknown;
}
export function boneco(
  ctx: ContextoDoBoneco,
  cena: Cena,
  pecas: Peca[],
  o?: Partial<Omit<DefinicaoDeCena, 'ps'>>,
): Cena;
export function montaCena(ctx: ContextoDoBoneco, nome: string, caixa: Caixa): Promise<Cena | null>;
