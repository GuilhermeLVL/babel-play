/**
 * O JOGO ESCOLHIDO VIRA A RODADA — o nome do jogo que a pessoa tocou não some e reaparece: viaja do lugar dele na lista até o
 * lugar dele na barra da mesa (e faz o caminho de volta na saída). As partículas já fazem o mesmo com o desenho.
 *
 * Duas telas que nunca estão montadas juntas: a que sai guarda onde o nome estava, a que chega o recebe. Se a nova demorar, o
 * nome já esfriou e ela só aparece.
 */
import { zoomDoCorpo } from '../zoomDoCorpo';
import { anima, polido, reduz } from './base';

/** Passado isto a pessoa já viu a tela vazia, e um nome voando do nada confunde. */
export const ESFRIA_MS = 1200;

interface Lembrado {
  texto: string;
  x: number;
  y: number;
  corpo: number;
  em: number;
}
let lembrado: Lembrado | null = null;

const dizer = (el: Element) => (el.textContent ?? '').trim();
const corpoDe = (el: Element) => parseFloat(getComputedStyle(el).fontSize) || 16;

export function guardarNome(el: Element | null | undefined): void {
  lembrado = null;
  if (!el || !polido() || reduz()) return;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return;
  lembrado = { texto: dizer(el), x: r.left, y: r.top, corpo: corpoDe(el), em: performance.now() };
}

/** Recebe o nome guardado, se for o mesmo e ainda estiver fresco. Diz se recebeu. */
export function receberNome(el: Element | null | undefined): boolean {
  const de = lembrado;
  lembrado = null;
  if (!el || !de || !polido() || reduz()) return false;
  if (de.texto !== dizer(el) || performance.now() - de.em > ESFRIA_MS) return false;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const escala = de.corpo / corpoDe(el);
  const z = zoomDoCorpo(); // px da janela → px do body (zoom do A±)
  const [dx, dy] = [(de.x - r.left) / z, (de.y - r.top) / z];
  if (Math.hypot(dx, dy) < 4) return false;
  /* O canto de onde se lê fica preso ao caminho: a letra cresce ou encolhe por igual, nunca estica. */
  const origem = '0 0';
  anima(
    el,
    [
      { transformOrigin: origem, transform: `translate(${dx}px, ${dy}px) scale(${escala})` },
      { transformOrigin: origem, transform: 'translate(0, 0) scale(1)' },
    ],
    { d: 420, e: 'cubic-bezier(0.32, 0.72, 0, 1)' },
  );
  return true;
}
