import { CURVA, TEMPO } from './tempos';

/**
 * A MARCA DO NOME DA TELA no cabeçalho do Sinal desliza de um nome ao outro, em vez de sumir aqui e aparecer lá.
 *
 * A marca é o `::after` do botão escolhido, e cada tema tem a sua (o traço, o ponto, o risco da caneta). Por isso não existe um
 * elemento à parte: a do nome novo já nasce no lugar dela, com o desenho do tema, e PARTE de onde estava a do nome antigo.
 * `translate` e `scale` são propriedades próprias e se somam ao `transform` do tema (o losango do Premium, o risco do Notion).
 */
interface Viagem {
  anim: Animation;
  /** Quanto falta andar no começo, em px do cabeçalho, e a razão das larguras. */
  dx: number;
  razao: number;
}
let viagem: Viagem | null = null;

const centro = (b: HTMLElement) => b.offsetLeft + b.offsetWidth / 2;
const larguraDaMarca = (b: HTMLElement) => parseFloat(getComputedStyle(b, '::after').width) || 0;

/**
 * Marca `novo` já no toque, antes de a tela trocar; o React confirma quando ela monta. Só é chamada quando a troca vai mesmo
 * acontecer (`trocarDeTela`).
 */
export function levarMarca(nav: HTMLElement, novo: HTMLElement, comMovimento: boolean): void {
  const antigo = nav.querySelector<HTMLElement>('[aria-current]');
  if (antigo === novo) return;
  /* No meio de outra viagem, parte de onde a marca está agora. */
  const p = viagem?.anim.effect?.getComputedTiming?.().progress;
  const falta =
    viagem && typeof p === 'number' ? { dx: viagem.dx * (1 - p), r: viagem.razao + (1 - viagem.razao) * p } : null;
  const de = antigo?.offsetWidth
    ? { c: centro(antigo) + (falta?.dx ?? 0), w: larguraDaMarca(antigo) * (falta?.r ?? 1) }
    : null;
  antigo?.removeAttribute('aria-current');
  novo.setAttribute('aria-current', 'page');
  viagem = null;
  if (!comMovimento || !novo.offsetWidth || typeof novo.animate !== 'function') return;
  const o = { duration: TEMPO.medio, easing: CURVA.move, pseudoElement: '::after' };
  if (!de) {
    /* Vindo de uma tela sem nome no menu (Ajustes): aparece no lugar, sem atravessar a fileira. */
    novo.animate(
      [
        { opacity: 0, scale: '0.4 1' },
        { opacity: 1, scale: '1 1' },
      ],
      o,
    );
    return;
  }
  const dx = de.c - centro(novo);
  const w = larguraDaMarca(novo);
  const razao = w && de.w ? de.w / w : 1;
  viagem = {
    dx,
    razao,
    anim: novo.animate(
      [
        { translate: `${dx}px`, scale: `${razao} 1` },
        { translate: '0px', scale: '1 1' },
      ],
      o,
    ),
  };
}
