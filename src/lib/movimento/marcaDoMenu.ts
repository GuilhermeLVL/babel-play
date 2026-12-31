import { CURVA, TEMPO } from './tempos';

/**
 * A MARCA DO NOME DA TELA no cabeçalho do Sinal desliza de um nome ao outro, em vez de sumir aqui e aparecer lá.
 *
 * A marca é o `::after` do botão escolhido, e cada tema tem a sua (o traço, o ponto, o risco da caneta). Por isso não existe um
 * elemento à parte: a do nome novo já nasce no lugar dela, com o desenho do tema, e PARTE de onde estava a do nome antigo.
 * `translate` e `scale` são propriedades próprias e se somam ao `transform` do tema (o losango do Premium, o risco do Notion).
 *
 * COMO ela viaja é do jeito do tema (`viagemDaMarca.ts`: estica, salta ou vira uma onda), que desce depois da primeira pintura.
 * Aqui fica só o que todo mundo precisa no primeiro toque: a marca no nome certo e o deslize da casa.
 */
interface Viagem {
  anim: Animation;
  /** Quanto falta andar no começo, em px do cabeçalho, e a razão das larguras. */
  dx: number;
  razao: number;
}
let viagem: Viagem | null = null;
/** Leva a marca com o jeito do tema; `null` quando quem viaja não é a própria marca (a onda). */
export type Viajar = (novo: HTMLElement, dx: number, razao: number, w: number) => Animation | null;

const centro = (b: HTMLElement) => b.offsetLeft + b.offsetWidth / 2;
const larguraDaMarca = (b: HTMLElement) => parseFloat(getComputedStyle(b, '::after').width) || 0;

/**
 * Marca `novo` já no toque, antes de a tela trocar; o React confirma quando ela monta. Só é chamada quando a troca vai mesmo
 * acontecer (`trocarDeTela`).
 */
export function levarMarca(nav: HTMLElement, novo: HTMLElement, comMovimento: boolean, viajar?: Viajar): void {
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
  nav.querySelector('.mv-marca-onda')?.remove();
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
  const anim = viajar
    ? viajar(novo, dx, razao, w)
    : novo.animate(
        [
          { translate: `${dx}px`, scale: `${razao} 1` },
          { translate: '0px', scale: '1 1' },
        ],
        o,
      );
  viagem = anim && { dx, razao, anim };
}
