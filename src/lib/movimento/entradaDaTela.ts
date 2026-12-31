/**
 * COMO UMA TELA DÁ LUGAR À OUTRA, no jeito do tema (`core/sinal/jeitoDoTema.ts`). A de antes já saiu (o React a tirou): quem se
 * mexe é a que chega, sobre o fundo, que é o mesmo. Quem decide a hora é `polimento/telas.ts`; daqui saem só os quadros.
 *
 * A página inteira anda em `transform` e `opacity`; o recorte (`clip-path`) é de uma camada só e acaba em meio segundo.
 */
import { type OpcaoDe, PASSOS } from '../../core/sinal/jeitoDoTema';
import { zoomDoCorpo } from '../zoomDoCorpo';
import { CURVA, TEMPO } from './tempos';

export type JeitoDaTela = OpcaoDe<'tela'>;
export interface Chegada {
  /** O passo curto de sempre, no sentido do menu (`passoDaTroca`). */
  passo: string;
  /** Para que lado do menu a pessoa foi; 0 = para uma tela que não está nele. */
  lado: -1 | 0 | 1;
  /** Onde ela tocou, e a peça que tocou (px da janela). */
  toque?: { x: number; y: number; caixa: DOMRect | null };
}

/** Quanto cada jeito leva, no passo da casa. Nenhum passa de meio segundo, em passo nenhum. */
const DURA: Record<JeitoDaTela, number> = { sobe: TEMPO.curto + 20, lado: 340, abre: 380, circulo: 400, faixa: 400 };
export const duracaoDaTela = (jeito: JeitoDaTela, passo: keyof typeof PASSOS): number =>
  Math.min(480, Math.round(DURA[jeito] * PASSOS[passo].vezes));

/** Quanto a tela anda quando desliza: o bastante para se ver que ela veio do lado, sem atravessar a janela. */
const DESLIZE = 22;

/** Os quadros da tela que chega. `tela`: a caixa dela na janela. */
export function quadrosDaTela(
  jeito: JeitoDaTela,
  c: Chegada,
  tela: { left: number; top: number; width: number; height: number },
  z = 1,
): Keyframe[] {
  const some = { opacity: 0 };
  const fica = { opacity: 1 };
  const px = (v: number) => `${Math.round(v / z)}px`;
  /* a tela pode ser mais alta que a janela: o recorte começa do que está à vista */
  const alto = Math.min(tela.height, (globalThis.innerHeight || tela.height) - tela.top);
  if (jeito === 'lado' && c.lado)
    return [
      { ...some, transform: `translateX(${c.lado * DESLIZE}%)` },
      { ...fica, opacity: 1, offset: 0.45 },
      { ...fica, transform: 'none' },
    ];
  if (jeito === 'circulo' && c.toque) {
    const [x, y] = [c.toque.x - tela.left, c.toque.y - tela.top];
    const raio = Math.hypot(Math.max(x, tela.width - x), Math.max(y, alto - y));
    const em = `at ${px(x)} ${px(y)}`;
    return [{ clipPath: `circle(0px ${em})` }, { clipPath: `circle(${px(raio)} ${em})` }];
  }
  if (jeito === 'abre' && c.toque?.caixa) {
    const b = c.toque.caixa;
    const entre = (v: number, max: number) => px(Math.min(Math.max(0, v), Math.max(0, max)));
    const [w, h] = [tela.width, tela.height];
    const inset = [
      entre(b.top - tela.top, alto - 8),
      entre(tela.left + w - b.right, w - 8),
      entre(tela.top + h - b.bottom, h - 8),
      entre(b.left - tela.left, w - 8),
    ].join(' ');
    return [
      { ...some, clipPath: `inset(${inset} round var(--s-rb, 10px))` },
      { ...fica, offset: 0.18 },
      { ...fica, clipPath: 'inset(0px 0px 0px 0px round 0px)' },
    ];
  }
  if (jeito === 'faixa') {
    const para = c.lado < 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)';
    return [{ clipPath: para }, { clipPath: 'inset(0 0 0 0)' }];
  }
  return [
    { ...some, transform: c.passo },
    { ...fica, transform: 'none' },
  ];
}

/** A largura da faixa, em % da tela. */
const FAIXA = 2.5;
/** A faixa de tinta que varre a tela e deixa a nova atrás dela. */
function passarFaixa(pai: HTMLElement, caixa: DOMRect, lado: number, o: KeyframeAnimationOptions): void {
  const z = zoomDoCorpo();
  const janela = document.createElement('div');
  janela.className = 'mv-faixa';
  janela.setAttribute('aria-hidden', 'true');
  Object.assign(janela.style, {
    left: `${caixa.left / z}px`,
    top: `${caixa.top / z}px`,
    width: `${caixa.width / z}px`,
    height: `${Math.min(caixa.height, innerHeight - caixa.top) / z}px`,
  });
  pai.append(janela);
  /* Fina, para não virar clarão. É um recorte, como o da tela nova, e não um `transform`: os dois têm de andar no mesmo relógio,
     ou aparece um vão entre a faixa e a tela que ela traz. */
  const de = `inset(0 100% 0 ${-FAIXA}%)`;
  const ate = `inset(0 ${-FAIXA}% 0 100%)`;
  const q = lado < 0 ? [ate, de] : [de, ate];
  janela.animate([{ clipPath: q[0] }, { clipPath: q[1] }], { ...o, fill: 'both' });
  window.setTimeout(() => janela.remove(), Number(o.duration) + 60);
}

/** A tela nova chega. */
export function chegarTela(tela: HTMLElement, jeito: JeitoDaTela, passo: keyof typeof PASSOS, c: Chegada): void {
  const caixa = tela.getBoundingClientRect();
  const o = {
    duration: duracaoDaTela(jeito, passo),
    /* o recorte já começa andando depressa demais com a curva de entrada; a de gaveta deixa ver de onde ele sai */
    easing: passo === 'firme' && jeito !== 'sobe' ? CURVA.gaveta : PASSOS[passo].curva,
    fill: 'backwards' as const,
  };
  tela.animate(quadrosDaTela(jeito, c, caixa, zoomDoCorpo()), o);
  if (jeito === 'faixa') passarFaixa(document.body, caixa, c.lado, o);
}
