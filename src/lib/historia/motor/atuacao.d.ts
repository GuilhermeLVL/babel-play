export function acaso(n: number, semente: number): number;
export function onda(t: number, T: number, f?: number): number;
export function folego(t: number, T: number, f?: number): number;
export function batida(t: number, T: number, f?: number): number;
export function rajada(t: number, f?: number): number;
export function acao(u: number): number;
export function gesto(t: number, T: number, semente?: number): number;
export function mergulho(t: number, T: number, semente?: number): number;
export interface Pulinho {
  alto: number;
  estica: number;
}
export function pulinho<R extends Pulinho>(u: number, r: R): R;
export interface Passada {
  y: number;
  inclina: number;
  estica: number;
  tras: number;
  frente: number;
}
export function passada<R extends Passada>(fase: number, r: R): R;
export function cochilo(t: number, T: number): number;
export interface PassoDaMola {
  xx: number;
  xv: number;
  vx: number;
  vv: number;
}
export function passoDaMola(f: number, z: number, dt: number, r: PassoDaMola): PassoDaMola;
export function andaMola(m: { [i: number]: number }, i: number, alvo: number, p: PassoDaMola): number;
