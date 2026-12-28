/**
 * O QUE ABRE POR CIMA DA TELA (menu, painel ao lado do botão, gaveta, folha de baixo): nasce de quem abriu e sai pelo mesmo
 * caminho.
 *
 * O React tira a peça do documento na hora em que ela fecha, e é bom que seja assim: o foco volta e o que está atrás já
 * responde. Para a saída existir, a peça que acabou de sair volta ao lugar sem toque, sem foco e sem nome (`inert`), só para
 * terminar o movimento, como os painéis de `polimento/folha.ts`.
 *
 * ABRIR E FECHAR DEPRESSA não pula: o quanto a peça está aberta (0 a 1) é lido da animação no ar, e a próxima parte desse
 * ponto. Reabrir no meio da saída continua de onde ela estava; trocar um painel por outro do mesmo botão (Conta e Avisos) não
 * reabre nada, o de antes só se apaga por cima do novo.
 */
import { reduz } from '../polimento/base';
import { CURVA, daSaida, TEMPO } from './tempos';

/** `menu` cresce a partir do botão; `gaveta` corre da borda do fim da linha; `folha` sobe da borda de baixo. */
export type Jeito = 'menu' | 'gaveta' | 'folha';

interface Opcoes {
  jeito: Jeito;
  /** Quem abriu. Duas peças com a mesma chave são a mesma vaga na tela. */
  chave: unknown;
  /** O botão de onde o `menu` cresce. */
  origem?: Element | null;
  /** O véu que envolve a peça: ele esmaece pelo `::before`, sem levar a peça junto. */
  veu?: HTMLElement | null;
}

interface Peca extends Opcoes {
  el: HTMLElement;
  /** O que volta ao documento na saída: o véu, ou a própria peça. */
  raiz: HTMLElement;
  pai: Node;
  anim: Animation | null;
  de: number;
  para: number;
  rolagem: number;
  aoRolar: () => void;
  /** Outra peça abriu na mesma vaga, na mesma troca do React. */
  trocada?: boolean;
}

const pecas = new WeakMap<HTMLElement, Peca>();
/** A última que saiu de cada vaga: ainda na mesma troca do React, ou já voltando só para sair. */
const saindo = new Map<unknown, Peca>();

const nenhum = (): boolean => {
  const c = document.body.classList;
  return c.contains('animations-off') || c.contains('performance-mode');
};

/** Quanto a peça está aberta agora, com a curva já aplicada. */
export function quantoAberta(p: { anim: Animation | null; de: number; para: number }): number {
  const progresso = p.anim?.effect?.getComputedTiming?.().progress;
  return typeof progresso === 'number' ? p.de + (p.para - p.de) * progresso : p.para;
}

/** O `menu` já está inteiro à vista com 45 % do caminho andado: texto sobre texto a meia opacidade não se lê. */
const CHEIO = 0.45;

function quadro(jeito: Jeito, a: number, rtl: boolean): Keyframe {
  if (jeito === 'gaveta') return { transform: `translateX(${(1 - a) * (rtl ? -100 : 100)}%)` };
  if (jeito === 'folha') return { transform: `translateY(${(1 - a) * 100}%)` };
  return { opacity: Math.min(1, a / CHEIO), transform: `scale(${0.94 + 0.06 * a})` };
}

/** Os quadros de `de` até `para`, com uma parada onde a opacidade do `menu` enche. */
export function quadrosDaPeca(jeito: Jeito, de: number, para: number, rtl = false): Keyframe[] {
  const q = [quadro(jeito, de, rtl)];
  const meio = (CHEIO - de) / (para - de);
  if (jeito === 'menu' && meio > 0 && meio < 1) q.push({ ...quadro(jeito, CHEIO, rtl), offset: meio });
  q.push(quadro(jeito, para, rtl));
  return q;
}

function animar(p: Peca, de: number, para: number): Animation {
  const abrindo = para > de;
  const suave = reduz();
  const cheio = p.jeito === 'menu' ? TEMPO.curto + 20 : TEMPO.longo;
  const ms = suave ? (abrindo ? 150 : 100) : abrindo ? cheio : daSaida(cheio);
  /* O que falta andar encurta o tempo, mas não abaixo da metade: voltar de perto do fim não vira um pulo. */
  const o: KeyframeAnimationOptions = {
    duration: ms * Math.max(0.5, Math.abs(para - de)),
    easing: suave ? 'ease' : p.jeito === 'menu' ? (abrindo ? CURVA.entra : CURVA.sai) : CURVA.gaveta,
    fill: abrindo ? 'none' : 'forwards',
  };
  p.de = de;
  p.para = para;
  if (p.veu)
    p.veu.animate([{ opacity: de }, { opacity: para }], { ...o, easing: 'ease-out', pseudoElement: '::before' });
  const rtl = p.jeito === 'gaveta' && getComputedStyle(p.el).direction === 'rtl';
  p.anim = p.el.animate(suave ? [{ opacity: de }, { opacity: para }] : quadrosDaPeca(p.jeito, de, para, rtl), o);
  p.anim.finished.catch(() => undefined);
  return p.anim;
}

function crescerDe(el: HTMLElement, origem: Element): void {
  const r = el.getBoundingClientRect();
  const g = origem.getBoundingClientRect();
  /* `offsetWidth` não conta o zoom do tamanho do texto, o retângulo conta: a razão desfaz os dois de uma vez. */
  const k = r.width ? el.offsetWidth / r.width : 1;
  el.style.transformOrigin = `${(g.left + g.width / 2 - r.left) * k}px ${(g.top + g.height / 2 - r.top) * k}px`;
}

/** Abre a peça que o React acabou de montar (num `useLayoutEffect`, já no lugar). Devolve como fechar: é a limpeza do efeito. */
export function abrirPeca(el: HTMLElement, opcoes: Opcoes): () => void {
  if (typeof el.animate !== 'function' || nenhum()) return () => undefined;
  const raiz = opcoes.veu ?? el;
  const antes = saindo.get(opcoes.chave);
  saindo.delete(opcoes.chave);
  let p = pecas.get(el);
  if (!p) {
    const nova: Peca = {
      ...opcoes,
      el,
      raiz,
      pai: raiz.parentNode ?? document.body,
      anim: null,
      de: 0,
      para: 1,
      rolagem: 0,
      /* A rolagem se perde quando a peça sai do documento: guardada, a saída não salta para o topo. */
      aoRolar: () => {
        if (raiz.isConnected) nova.rolagem = el.scrollTop;
      },
    };
    p = nova;
    pecas.set(el, nova);
    el.addEventListener('scroll', nova.aoRolar, { passive: true });
    /* A entrada do CSS é a reserva de quem não anima por código; aqui seriam duas. */
    el.style.animation = 'none';
    raiz.style.animation = 'none';
    if (opcoes.jeito === 'menu' && opcoes.origem) crescerDe(el, opcoes.origem);
    let de = 0;
    if (antes) {
      de = quantoAberta(antes);
      /* Fora do documento: saiu nesta mesma troca, é outro painel na mesma vaga. Dentro: estava terminando de sair. */
      if (antes.raiz.isConnected) antes.raiz.remove();
      else antes.trocada = true;
    }
    if (de < 1) animar(nova, de, 1);
  }
  const peca = p;
  return () => fecharPeca(peca);
}

/**
 * O que volta só para sair não se toca, não se lê e não se acha: nem o teclado, nem o leitor de tela, nem um teste. O `role`
 * fica, porque o desenho dos botões de dentro depende dele (`[role='dialog'] .q-ctl`); quem procura um diálogo ABERTO ignora o
 * que está `inert`.
 */
function calar(raiz: HTMLElement): void {
  raiz.setAttribute('inert', '');
  raiz.setAttribute('aria-hidden', 'true');
  raiz.dataset.mvSaindo = '';
  raiz.style.pointerEvents = 'none';
  for (const e of [raiz, ...raiz.querySelectorAll('[id], [data-testid], [data-cena-sinal]')])
    for (const nome of ['id', 'data-testid', 'data-cena-sinal']) e.removeAttribute(nome);
}

function fecharPeca(p: Peca): void {
  saindo.set(p.chave, p);
  /* Depois da troca do React e antes da pintura: só aqui se sabe se a peça saiu mesmo do documento. */
  queueMicrotask(() => {
    if (p.raiz.isConnected) {
      if (saindo.get(p.chave) === p) saindo.delete(p.chave);
      return;
    }
    pecas.delete(p.el);
    p.el.removeEventListener('scroll', p.aoRolar);
    const largar = () => {
      p.raiz.remove();
      if (saindo.get(p.chave) === p) saindo.delete(p.chave);
    };
    if (!p.pai.isConnected || nenhum()) return largar();
    const de = quantoAberta(p);
    calar(p.raiz);
    p.pai.appendChild(p.raiz);
    p.el.scrollTop = p.rolagem;
    (p.trocada ? apagarPorCima(p) : animar(p, de, 0)).finished.then(largar, largar);
    /* Aba escondida congela a animação: a peça nunca fica presa na tela. */
    window.setTimeout(largar, 700);
  });
}

/** Outra peça tomou a vaga: esta se apaga por cima dela, sem andar e sem um segundo véu. */
function apagarPorCima(p: Peca): Animation {
  if (p.veu) p.veu.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 700, pseudoElement: '::before' });
  return p.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TEMPO.toque, easing: 'ease', fill: 'forwards' });
}
