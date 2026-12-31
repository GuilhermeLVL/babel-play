/** O contrato do motor de partículas com o `palco.ts` (o corpo está em `motor.js`; ver LEIA-ME.md). */
export interface Camera {
  x?: number;
  y?: number;
  z?: number;
  [eixo: string]: number | undefined;
}
export interface Articulacao {
  t: number;
  rit: number;
  vai: number;
  nova: number;
  /** Quando cada desenho apareceu e quando começou a sumir (no relógio da cena). */
  mk?: (number | null)[];
  sk?: (number | undefined)[];
  zera(): void;
}
export interface MedidasDaCena {
  k: number;
  cx: number;
  cy: number;
  y: number;
  sw: number;
  sh: number;
}
export interface Cena {
  mp: MedidasDaCena;
  esp: number;
  rig: Articulacao;
  camera?: (t: number) => Camera;
  /** Os centros dos desenhos soltos, em pontos da imagem. */
  centros?: [number, number][];
}
export interface Caixa {
  w: number;
  h: number;
  y: number;
}
export interface TemaDoMotor {
  claro: boolean;
  /** [fundo, traço, destaque] em `#rrggbb`. */
  c: [string, string, string];
  hex(cor: string): number[];
  mat: number;
  esc: number;
  st: { flu: number };
  fis: Record<string, number>;
}
export interface Motor {
  readonly phone: boolean;
  VW: number;
  VH: number;
  cam: Record<string, number>;
  giro: { rx: number };
  zoom: number;
  viva: boolean;
  firme: boolean;
  rijo: number;
  forca: number;
  par: number;
  clima: number;
  level: number;
  /** O volume da voz agora (0 a 1). */
  vozT: number;
  /** Ninguém mexe há um tempo: desenha a metade dos quadros. */
  calma?: boolean;
  /** A velocidade do tempo do mundo (0 parado, 1 normal): as ondas e a poeira desaceleram na pausa. */
  fluxo: number;
  /** Parado de vez: o laço não pede mais quadros até `acorda()` (ou até o ponteiro mexer). */
  dorme?: boolean;
  acorda(): void;
  /** Quando o ponteiro mexeu pela última vez (`performance.now()`). */
  mexeu: number;
  /** O salto em curso (`null` = nenhum). */
  sl?: unknown;
  /** A pessoa pode bagunçar o desenho com o ponteiro. */
  solta1: boolean;
  solto: number;
  /** A troca de cena em curso (`null` = parada). */
  tw: unknown;
  fala(ligada: boolean): void;
  dim(v: number): void;
  off(x: number, y: number): void;
  passagem(tipo: number, forca: number, x: number, y: number): void;
  salto(x: number, y: number, o: Record<string, number | undefined>): void;
  estoura(): void;
  go(cena: Cena, ms: number, camera?: Camera, ordem?: number): void;
  proj(x: number, y: number, z: number): [number, number, number];
  wx(x: number): number;
  wy(y: number): number;
  size(): void;
  audio(ligado: boolean, faixas?: Float32Array): void;
  tinta(
    imagem: CanvasImageSource,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    o: Caixa & { pose?: number; larg?: number },
  ): Cena | null;
  run(aCadaQuadro: (t: number, dt: number) => void): void;
  encerra(): void;
}
export function criarMotor(
  three: typeof import('three'),
  canvas: HTMLCanvasElement,
  tema: TemaDoMotor,
  o?: { parado?: boolean; leve?: boolean },
): Motor | null;
