import type { criarMotor, TemaDoMotor } from '../../historia/motor/motor';

/** Uma forma que os pontos sabem fazer. */
export interface Estado {
  /** x, y, z e quanto o ponto ondula, por ponto. */
  p: Float32Array;
  /** 0 = tinta, 1 = destaque. */
  c: Float32Array;
  n?: Float32Array;
  /** A coreografia da tela Estilo. */
  m?: number[];
  py?: number;
  lim?: number;
  vai?: number;
  auto?: number;
  obj?: string;
  /** Formas da mesma família trocam sem viagem: cada ponto mantém o papel que tem. */
  familia?: string;
}
/** O motor do Sinal (o corpo está em `motor.js`; os tempos e as curvas, em `contas.ts`). */
export interface MotorDoSinal {
  readonly N: number;
  readonly phone: boolean;
  VW: number;
  VH: number;
  forca: number;
  level: number;
  par: number;
  firme: boolean;
  viva: boolean;
  /** O tamanho dos grãos com desenho (folha, estrela, bolha): 1 num objeto, menor sobre letra. */
  fino: number;
  /** O volume da voz agora (0 a 1). */
  vozT: number;
  agita: boolean;
  maos: boolean;
  /** Ninguém mexe há um tempo: desenha a metade dos quadros. */
  calma: boolean;
  /** Ninguém mexe há MUITO tempo: a cena vai parando e o palco dorme. */
  repousa: boolean;
  /** Dormindo não há laço: acordar é escrever `false`. */
  dorme: boolean;
  /** O que o toque não alcança (seletor). */
  fundo: string;
  B: Estado | null;
  mk(): Estado;
  set(s: Estado, i: number, x: number, y: number, z: number, w?: number, c?: number): void;
  /**
   * `off`: o lugar da forma na tela (sem ele, fica onde a de antes estava). `de`: de onde os pontos nascem na primeira vez.
   * `modo`: o jeito da viagem, pela ordem de `OPCOES_DO_JEITO.transformacao`.
   */
  go(
    forma: Estado,
    ms?: number,
    o?: { rx?: number; off?: readonly [x: number, y: number]; de?: Estado; modo?: number },
  ): void;
  troca(forma: Estado): void;
  dim(v: number): void;
  off(x: number, y: number): void;
  push(x: number, y: number, z?: number): void;
  pulse(x: number, y: number, forca?: number): void;
  audio(ligado: boolean): void;
  size(): void;
  run(aCadaQuadro: (dt: number) => void): void;
  encerra(): void;
}
export function criarMotorDoSinal(
  three: Parameters<typeof criarMotor>[0],
  canvas: HTMLCanvasElement,
  tema: TemaDoMotor,
  o?: { parado?: boolean; leve?: boolean },
): MotorDoSinal | null;
