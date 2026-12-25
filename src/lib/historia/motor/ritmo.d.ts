export interface Ritmo {
  /** Desenhando um quadro sim, um não. */
  meio: boolean;
  /** Um quadro desenhado, com o tempo (ms) desde o anterior. Devolve a resolução nova, ou 0 quando ela não muda. */
  quadro(ms: number): number;
}
export function criarRitmo(o: { q: number; minimo: number }): Ritmo;
