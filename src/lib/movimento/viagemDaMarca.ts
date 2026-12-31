import type { OpcaoDe } from '../../core/sinal/jeitoDoTema';
import { CURVA, TEMPO } from './tempos';

/** AS VIAGENS DA MARCA DO MENU que são do jeito do tema (`core/sinal/jeitoDoTema.ts`). Quem marca o nome é `marcaDoMenu.ts`. */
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

/** Põe a marca a caminho; `null` quando é a onda que viaja no lugar dela. */
export function viajarMarca(
  jeito: JeitoDaMarca,
  novo: HTMLElement,
  dx: number,
  razao: number,
  w: number,
): Animation | null {
  if (jeito === 'onda') {
    viajarComoOnda(novo, dx, w);
    return null;
  }
  return novo.animate(quadrosDaMarca(jeito, dx, razao, w), {
    duration: VIAGEM_MS[jeito],
    easing: jeito === 'desliza' ? CURVA.move : 'linear',
    pseudoElement: '::after',
  });
}
