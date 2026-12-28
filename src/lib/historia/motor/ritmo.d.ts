/** A resolução com que o palco abre: a da tela, até 2 (1,25 no Modo desempenho), e com um teto de pontos em tela de toque. */
export function nitidezInicial(o: {
  largura: number;
  altura: number;
  razao: number;
  toque: boolean;
  leve: boolean;
}): number;
export interface Ritmo {
  /** Desenhando um quadro sim, um não. */
  meio: boolean;
  /** Um quadro desenhado, com o tempo (ms) desde o anterior. Devolve a resolução nova, ou 0 quando ela não muda. */
  quadro(ms: number): number;
}
export function criarRitmo(o: { q: number; minimo: number }): Ritmo;
