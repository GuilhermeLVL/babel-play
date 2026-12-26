import type { Caixa, Camera, Cena, Motor, TemaDoMotor } from '../../historia/motor/motor';

/** Um estado das partículas que o motor sabe alcançar. */
export type Estado = Cena & { py?: number; lim?: number; vai?: number; auto?: number; obj?: string };
type Lugar = Partial<Caixa> & { s?: number; r?: number };

/** O motor das histórias com as formas do app. As medidas são as do mundo das partículas (`VW` × `VH`). */
export interface MotorDoApp extends Omit<Motor, 'go'> {
  N: number;
  dorme: boolean;
  maos: boolean;
  agita: boolean;
  fundo: string;
  B: unknown;
  A: unknown;
  go(cena: Estado, ms?: number, camera?: Camera): void;
  push(x: number, y: number, z?: number): void;
  wave(o?: Record<string, number>): Estado;
  line(o?: { y?: number; amp?: number; th?: number; hot?: number; x0?: number; x1?: number }): Estado;
  text(
    texto: string,
    o?: { y?: number; w?: number; h?: number; hot?: number; lines?: [texto: string, destaque: number][][] },
  ): Estado;
  duo(quem: -1 | 0 | 1, o?: { y?: number; amp?: number; w?: number; meu?: -1 | 1 }): Estado;
  /** O lado `lado` (-1 ou 1) forma o desenho; o outro continua onda. */
  meio(
    lado: -1 | 1,
    imagem: CanvasImageSource & { width: number; height: number },
    o?: { y?: number; w?: number; meu?: -1 | 1; s?: number; id?: string },
  ): Estado | null;
  medida(fracao: number, texto: string, o?: Lugar): Estado;
  objeto(nome: string, o?: Lugar): Estado;
  volume(imagem: CanvasImageSource & { width: number; height: number }, o?: Lugar & { id?: string }): Estado | null;
  forma(nome: 'anel' | 'helice' | 'galaxia' | 'cristal' | 'esfera' | 'nuvem', o?: Lugar): Estado;
  dust(y?: number): Estado;
  mapa(pontos: [x: number, y: number, firmeza: number][], o?: { y?: number; h?: number; w?: number }): Estado;
  colunas(valores: number[], o?: { y?: number; h?: number; w?: number; sel?: number; meta?: number }): Estado;
  memoria(
    curva: { linha: [number, number][]; com: number[]; sem: number[]; salto: number },
    o?: { x0?: number; x1?: number; y?: number; h?: number },
  ): Estado;
  troca(e: Estado): void;
  borra(e: Estado, quanto: number): Estado;
  com(e: Estado, ...movimento: number[]): Estado;
}
export function acrescentarFormas(
  motor: Motor,
  three: typeof import('three'),
  tema: TemaDoMotor & { fonte: string },
): MotorDoApp;
