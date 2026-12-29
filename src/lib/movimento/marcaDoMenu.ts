import type { OpcaoDe } from '../../core/sinal/jeitoDoTema';
import { jeitoAgora } from '../sinal/gosto';
import { CURVA, TEMPO } from './tempos';

/**
 * A MARCA DO NOME DA TELA no cabeçalho do Sinal desliza de um nome ao outro, em vez de sumir aqui e aparecer lá.
 *
 * A marca é o `::after` do botão escolhido, e cada tema tem a sua (o traço, o ponto, o risco da caneta). Por isso não existe um
 * elemento à parte: a do nome novo já nasce no lugar dela, com o desenho do tema, e PARTE de onde estava a do nome antigo.
 * `translate` e `scale` são propriedades próprias e se somam ao `transform` do tema (o losango do Premium, o risco do Notion).
 *
 * COMO ela viaja é do jeito do tema (`core/sinal/jeitoDoTema.ts`): desliza, estica, salta ou vira uma onda.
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

type JeitoDaMarca = OpcaoDe<'marca'>;
/** Quanto cada viagem leva. O nome novo já está marcado no toque: isto é só o desenho chegando. */
const VIAGEM_MS: Record<JeitoDaMarca, number> = { desliza: TEMPO.medio, elastica: 380, salta: 440, onda: 460 };
/** A altura do pulo (px): cabe entre o nome e a borda do cabeçalho. */
const PULO = 20;

/** Os quadros da marca que está a `dx` px do destino, `razao` vezes a largura dele (`w`, em px). */
export function quadrosDaMarca(jeito: JeitoDaMarca, dx: number, razao: number, w: number): Keyframe[] {
  const de = { translate: `${dx}px`, scale: `${razao} 1` };
  const ate = { translate: '0px', scale: '1 1' };
  if (jeito === 'elastica') {
    /* estica até o destino com a ponta de trás presa, e então a solta */
    const a = Math.min(dx - (razao * w) / 2, -w / 2);
    const b = Math.max(dx + (razao * w) / 2, w / 2);
    return [
      { ...de, easing: 'cubic-bezier(.5, 0, .4, 1)' },
      {
        translate: `${((a + b) / 2).toFixed(1)}px`,
        scale: `${((b - a) / Math.max(1, w)).toFixed(3)} 1`,
        offset: 0.42,
        easing: 'cubic-bezier(.2, .9, .3, 1)',
      },
      ate,
    ];
  }
  if (jeito === 'salta') {
    const q: Keyframe[] = [];
    for (let i = 0; i <= 12; i++) {
      const p = i / 12;
      const ar = 4 * p * (1 - p);
      q.push({
        translate: `${(dx * (1 - p)).toFixed(1)}px ${(-PULO * ar).toFixed(1)}px`,
        scale: `${(razao + (1 - razao) * p).toFixed(3)} ${(1 + 0.18 * ar).toFixed(3)}`,
        offset: p * 0.72,
      });
    }
    /* amassa ao pousar e volta */
    return [...q, { translate: '0px 1px', scale: '1.3 0.6', offset: 0.84 }, ate];
  }
  return [de, ate];
}

/**
 * A ONDA: um trecho de senoide que viaja no lugar da marca, cresce no meio do caminho e se acalma no destino, quando a marca do
 * tema volta. Tudo é `transform`: a senoide é um desenho pronto que corre por trás de uma janela esfumada.
 */
function viajarComoOnda(novo: HTMLElement, dx: number, w: number): void {
  const css = getComputedStyle(novo, '::after');
  const janela = document.createElement('span');
  janela.className = 'mv-marca-onda';
  janela.setAttribute('aria-hidden', 'true');
  const larga = Math.max(w, 34);
  const base = (parseFloat(css.bottom) || 0) + (parseFloat(css.height) || 0) / 2 - 7;
  Object.assign(janela.style, { width: `${larga}px`, marginInlineStart: `${-larga / 2}px`, bottom: `${base}px` });
  janela.append(document.createElement('i'));
  novo.append(janela);
  const o = { duration: VIAGEM_MS.onda, fill: 'both' as const };
  janela.animate(
    [
      { translate: `${dx}px`, opacity: 1 },
      { translate: '0px', opacity: 1, offset: 0.86 },
      { translate: '0px', opacity: 0 },
    ],
    { ...o, easing: CURVA.move },
  );
  const anda = -Math.sign(dx || 1) * 48;
  janela.firstElementChild?.animate(
    [
      { transform: `translateX(${anda}px) scaleY(.12)` },
      { transform: `translateX(${anda * 0.4}px) scaleY(1)`, offset: 0.35 },
      { transform: 'translateX(0) scaleY(.12)' },
    ],
    { ...o, easing: 'ease-out' },
  );
  novo.animate([{ opacity: 0 }, { opacity: 0, offset: 0.72 }, { opacity: 1 }], { ...o, pseudoElement: '::after' });
  window.setTimeout(() => janela.remove(), VIAGEM_MS.onda + 40);
}

/**
 * Marca `novo` já no toque, antes de a tela trocar; o React confirma quando ela monta. Só é chamada quando a troca vai mesmo
 * acontecer (`trocarDeTela`).
 */
export function levarMarca(
  nav: HTMLElement,
  novo: HTMLElement,
  comMovimento: boolean,
  jeito: JeitoDaMarca = jeitoAgora().marca,
): void {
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
  if (jeito === 'onda') return viajarComoOnda(novo, dx, w);
  viagem = {
    dx,
    razao,
    anim: novo.animate(quadrosDaMarca(jeito, dx, razao, w), {
      ...o,
      duration: VIAGEM_MS[jeito],
      easing: jeito === 'desliza' ? CURVA.move : 'linear',
    }),
  };
}
