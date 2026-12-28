import type { Peca } from './boneco';
import type { Articulacao, MedidasDaCena } from './motor';

export const PECAS: number;
export const LINHAS: number;
/** `[oscilações por segundo, amortecimento, quanto o tranco puxa]`; `null` = a peça vai firme com o corpo. */
export function folga(peca: Peca): [number, number, number] | null;
export function prepararPecas(ps: Peca[]): Record<string, Peca>;
export interface Esqueleto extends Articulacao {
  g: number;
  v: number;
  dist: number;
  fase: number;
  ritA: number;
  /** 6 linhas por peça: junta e giro, onda, deslocamento e escala, esteira, ondulação, resto. */
  o: Float32Array;
  q: Float32Array;
  mq: number[];
  passo(dt: number): void;
}
export function criarEsqueleto(
  ps: Peca[],
  medidas: MedidasDaCena,
  o?: {
    cena?: (r: Esqueleto, d: number) => void;
    z0?: number;
    nev?: number;
    parado?: boolean;
    clima?: () => number;
    voz?: () => number;
    malha?: [number, number];
  },
): Esqueleto;
