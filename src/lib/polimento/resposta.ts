/**
 * O ACERTO E O ERRO NA PRÓPRIA PEÇA (a opção, a carta, a frase), no jeito do tema (`core/sinal/jeitoDoTema.ts`).
 *
 * O que se desenha em volta (o anel, a tinta, o risco) mora numa camada à parte, presa no lugar da peça e inerte: o React não a
 * conhece, ninguém a toca, e ela sai sozinha. Nada aqui diz sozinho se a pessoa acertou: a cor da opção, o texto e o som já
 * dizem. Sem clarão: a tela inteira nunca muda.
 */
import type { OpcaoDe } from '../../core/sinal/jeitoDoTema';
import { CURVA } from '../movimento/tempos';
import { zoomDoCorpo } from '../zoomDoCorpo';
import { anima, EO, polido, reduz } from './base';

/**
 * O "NÃO" DO SINAL: três vaivéns que diminuem, em 340 ms, já fora do lugar no segundo quadro. Curto e pequeno de propósito:
 * diz que não era essa, sem susto e sem bronca. Pela WAAPI, e não por classe: o React reescreve a classe da peça que errou, e
 * o balanço morria antes do primeiro quadro. Um novo recomeça do zero em vez de empilhar.
 */
function balancarACabeca(el: HTMLElement): void {
  for (const a of el.getAnimations?.() ?? []) if (a.id === 'nao') a.cancel();
  const x = (px: number, offset?: number): Keyframe => ({
    transform: `translateX(${px}px)`,
    easing: 'ease-in-out',
    ...(offset === undefined ? {} : { offset }),
  });
  const a = anima(el, [x(0), x(-7, 0.12), x(5, 0.36), x(-3, 0.6), x(1, 0.82), x(0)], { d: 340, e: 'linear' });
  a.id = 'nao';
}

/**
 * O ACERTO ASSENTA: a peça cresce um nada, passa do ponto para baixo e para. O crescimento é em px (até 6 de cada lado), e não
 * em porcentagem: 4 % num botão é um toque, na frase inteira é um pulo.
 */
export function assentar(el: Element | null | undefined): void {
  if (!(el instanceof HTMLElement) || !polido() || reduz()) return;
  const cresce = Math.min(0.045, 12 / Math.max(1, el.offsetWidth));
  anima(
    el,
    [
      { transform: 'scale(1)', easing: EO },
      { transform: `scale(${(1 + cresce).toFixed(4)})`, offset: 0.36, easing: 'ease-in-out' },
      { transform: `scale(${(1 - cresce * 0.2).toFixed(4)})`, offset: 0.72, easing: 'ease-in-out' },
      { transform: 'scale(1)' },
    ],
    { d: 340, e: 'linear' },
  );
}

type JeitoDaResposta = OpcaoDe<'resposta'>;
const SVG = 'http://www.w3.org/2000/svg';
/** Quanto a camada fica no ar: o traço mais demorado e um respiro para ser lido. */
const VIDA_MS = 820;
/** Acima disto (px) a peça é o tabuleiro: ele não pula nem se inclina, só o que está em volta se mexe. */
const PECA_GRANDE = 420;

/** Uma camada do tamanho da peça, por cima dela. */
function camada(el: HTMLElement): HTMLElement {
  const r = el.getBoundingClientRect();
  const z = zoomDoCorpo();
  const c = document.createElement('div');
  c.className = 'mv-resposta';
  c.setAttribute('aria-hidden', 'true');
  Object.assign(c.style, {
    left: `${r.left / z}px`,
    top: `${r.top / z}px`,
    width: `${r.width / z}px`,
    height: `${r.height / z}px`,
    borderRadius: getComputedStyle(el).borderRadius,
  });
  document.body.append(c);
  window.setTimeout(() => c.remove(), VIDA_MS);
  return c;
}
const junta = (c: HTMLElement, classe: string) => {
  const e = document.createElement('i');
  e.className = classe;
  c.append(e);
  return e;
};

/** O sinal que se escreve ao lado da peça: o certo ou o xis. */
function escrever(c: HTMLElement, certo: boolean): void {
  const svg = document.createElementNS(SVG, 'svg');
  const p = document.createElementNS(SVG, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  p.setAttribute('d', certo ? 'M5 13l5 5 9-11' : 'M6 6l12 12M18 6L6 18');
  p.setAttribute('pathLength', '1');
  svg.append(p);
  c.append(svg);
  /* o xis são dois traços: cada um é metade do caminho */
  const t = certo ? 1 : 0.5;
  anima(p, [{ strokeDashoffset: t }, { strokeDashoffset: 0 }], { d: certo ? 300 : 260, atraso: 110, e: CURVA.move });
  p.style.strokeDasharray = String(t);
  anima(
    svg,
    [
      { opacity: 0, transform: 'scale(.4)' },
      { opacity: 1, transform: 'none' },
    ],
    { d: 180, atraso: 60 },
  );
}

function anel(el: HTMLElement, certo: boolean): void {
  const c = camada(el);
  c.classList.toggle('nao', !certo);
  const a = junta(c, 'mv-anel');
  /* cresce em px, e não em proporção: numa frase larga o mesmo tanto varreria a tela */
  const [w, h] = [Math.max(1, el.offsetWidth), Math.max(1, el.offsetHeight)];
  const fora = (px: number) => `scale(${(1 + px / w).toFixed(3)}, ${(1 + px / h).toFixed(3)})`;
  /* abre para fora no acerto; no erro, fecha-se sobre a peça e some */
  anima(
    a,
    certo
      ? [
          { transform: 'scale(.96)', opacity: 1 },
          { transform: fora(34), opacity: 0 },
        ]
      : [
          { transform: fora(26), opacity: 0 },
          { transform: 'scale(1)', opacity: 1, offset: 0.6 },
          { transform: 'scale(.98)', opacity: 0 },
        ],
    { d: certo ? 560 : 480, e: CURVA.entra, fill: 'both' },
  );
  escrever(c, certo);
  if (certo) assentar(el);
}

function tinta(el: HTMLElement, certo: boolean): void {
  const c = camada(el);
  c.classList.toggle('nao', !certo);
  c.style.overflow = 'hidden';
  const de = document.documentElement.dir === 'rtl' ? '100% 0' : '0 0';
  const t = junta(c, 'mv-tinta');
  t.style.transformOrigin = de;
  anima(
    t,
    certo
      ? [
          { transform: 'scaleX(0)', opacity: 1 },
          { transform: 'scaleX(1)', opacity: 1, offset: 0.6 },
          { transform: 'scaleX(1)', opacity: 0 },
        ]
      : [{ transform: 'scaleX(0)' }, { transform: 'scaleX(.4)', offset: 0.36 }, { transform: 'scaleX(0)' }],
    { d: certo ? 640 : 520, e: certo ? CURVA.move : 'ease-in-out', fill: 'both' },
  );
}

function carimbo(el: HTMLElement, certo: boolean): void {
  const grande = el.offsetWidth > PECA_GRANDE;
  if (!certo) {
    if (grande) return balancarACabeca(el);
    /* pende por um canto, como um quadro que perdeu um prego, e volta */
    const q = (graus: number, offset?: number): Keyframe => ({
      transform: `rotate(${graus}deg)`,
      transformOrigin: '0 100%',
      easing: 'ease-in-out',
      ...(offset === undefined ? {} : { offset }),
    });
    const g = Math.min(7, 900 / Math.max(1, el.offsetWidth));
    anima(el, [q(0), q(g, 0.3), q(g * 0.55, 0.52), q(0)], { d: 460, e: 'linear' }).id = 'nao';
    return;
  }
  const cresce = Math.min(0.24, 46 / Math.max(1, el.offsetWidth));
  if (!grande)
    anima(
      el,
      [
        { transform: `scale(${(1 + cresce).toFixed(3)}) rotate(-3deg)`, easing: 'cubic-bezier(.5, 0, 1, .6)' },
        { transform: 'scale(.965) rotate(-.6deg)', offset: 0.42, easing: 'ease-out' },
        { transform: 'scale(1) rotate(0)' },
      ],
      { d: 340, e: 'linear' },
    );
  const r = junta(camada(el), 'mv-risco');
  r.style.transformOrigin = document.documentElement.dir === 'rtl' ? '100% 0' : '0 0';
  anima(
    r,
    [
      { transform: 'scaleX(0)', opacity: 1 },
      { transform: 'scaleX(1)', opacity: 1, offset: 0.5 },
      { transform: 'scaleX(1)', opacity: 0 },
    ],
    { d: 640, atraso: grande ? 0 : 130, e: CURVA.move, fill: 'both' },
  );
}

/** A peça respondida se mexe no jeito do tema. As gotas do Respingo são da comemoração (`lib/comemoracao`), que já sai do pé dela. */
export function responderNaPeca(el: Element | null | undefined, certo: boolean, jeito: JeitoDaResposta): void {
  if (!(el instanceof HTMLElement) || !polido() || reduz()) return;
  if (jeito === 'anel') {
    if (!certo) balancarACabeca(el);
    return anel(el, certo);
  }
  if (jeito === 'tinta') return tinta(el, certo);
  if (jeito === 'carimbo') return carimbo(el, certo);
  if (certo) assentar(el);
  else balancarACabeca(el);
}
