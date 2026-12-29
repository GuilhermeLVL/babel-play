/**
 * COMO O TEXTO ACOMPANHA A VOZ, no jeito do tema (`core/sinal/jeitoDoTema.ts`): a frase lida ganha um traço, e por cima dele a
 * palavra da vez, a bolinha, o risco que corre ou o resto da página que recua. O jeito `desenrola` é o de sempre: está no fim
 * deste arquivo e anda por `movimentoDoLeitor.ts`.
 *
 * A FRASE INTEIRA ESTÁ SEMPRE MARCADA. A palavra da vez é uma estimativa quando a voz não avisa onde está: ela ajuda a seguir, mas
 * quem a perde continua sabendo qual frase soa. Parada, ou com menos movimento, só o traço fica.
 *
 * O desenho é um SVG do app por cima do livro (o overlayer do foliate). Anda só `transform` e `opacity`.
 */
import type { OpcaoDe } from '../../core/sinal/jeitoDoTema';
import { movimentoReduzido } from '../movimento/reduzido';
import type { Linha } from './caminhoDoDestaque';
import { andarDestaque } from './movimentoDoLeitor';

export type JeitoDaNarracao = OpcaoDe<'narracao'>;
/** Uma palavra da frase: onde ela começa no texto, quanto mede e onde está na tela. */
export interface PalavraNaTela extends Linha {
  letra: number;
  tamanho: number;
}
interface Opcoes {
  jeito: Exclude<JeitoDaNarracao, 'desenrola'>;
  cor: string;
  /** A cor da página: é ela que cobre o que não está sendo lido, no jeito `foco`. */
  fundo: string;
  palavras: readonly PalavraNaTela[];
}
export interface VozDesenhada {
  g: SVGElement;
  /** A voz chegou à palavra `i`; `ms` é quanto ela deve durar. */
  palavra: (i: number, ms: number) => void;
  /** A voz começou a frase, que deve durar `ms`. */
  comecou: (ms: number) => void;
}

/** O quanto o resto da página recua. O texto coberto ainda passa de 4,5:1 em toda cor de página (`tests/jeito-do-tema`). */
export const VEU_DO_FOCO = 0.3;
/** Letras por segundo de uma narração na velocidade 1, para a voz que não diz quanto dura. */
const LETRAS_POR_SEGUNDO = 14.5;
export const duracaoDaFala = (letras: number, velocidade: number): number =>
  Math.max(400, (letras / LETRAS_POR_SEGUNDO / Math.max(0.25, velocidade)) * 1000);

const SVG = 'http://www.w3.org/2000/svg';
const no = (nome: string, atributos: Record<string, string | number>): SVGElement => {
  const e = document.createElementNS(SVG, nome) as SVGElement;
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, String(v));
  return e;
};
const anima = (e: SVGElement, q: Keyframe[], o: KeyframeAnimationOptions) =>
  void e.animate?.(q, { fill: 'both', ...o });

/** Longe o bastante para cobrir a página inteira, em qualquer coluna; o SVG corta o que sobra. */
const LONGE = 6000;

export function desenharVoz(linhas: readonly Linha[], o: Opcoes): VozDesenhada {
  const g = no('g', { 'data-narracao': '', 'data-jeito': o.jeito });
  const parado = movimentoReduzido();
  const { cor, palavras } = o;
  if (o.jeito === 'foco' && linhas.length) {
    const [x, y] = [linhas[0].x - LONGE, linhas[0].y - LONGE];
    const furos = linhas.map((l) => `M${l.x - 3} ${l.y - 2}h${l.w + 6}v${l.h + 4}h${-l.w - 6}z`).join('');
    const veu = no('path', {
      d: `M${x} ${y}h${LONGE * 2}v${LONGE * 2}h${-LONGE * 2}z${furos}`,
      'fill-rule': 'evenodd',
      fill: o.fundo,
      'fill-opacity': VEU_DO_FOCO,
    });
    g.append(veu);
    if (!parado) anima(veu, [{ opacity: 0.45 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
  }
  /* o traço da frase inteira: fraco quando há outra coisa correndo por cima dele */
  const corre = o.jeito === 'risco' && !parado;
  const base = no('g', {
    fill: cor,
    opacity: corre ? 0.32 : o.jeito === 'palavra' || o.jeito === 'bolinha' ? 0.55 : 1,
  });
  for (const l of linhas) base.append(no('rect', { x: l.x, y: l.y + l.h - 2, width: l.w, height: 2, rx: 1 }));
  g.append(base);
  if (!parado) anima(base, [{ opacity: 0 }, {}], { duration: 160, easing: 'ease-out' });

  let marca: SVGElement | null = null;
  let bola: SVGElement | null = null;
  let onde: { x: number; y: number } | null = null;
  const palavra = (i: number, ms: number) => {
    const p = palavras[i];
    if (!p || parado) return;
    if (o.jeito === 'palavra') {
      const antes = marca;
      if (antes) {
        anima(antes, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out' });
        setTimeout(() => antes.remove(), 260);
      }
      marca = no('rect', { x: p.x - 2, y: p.y, width: p.w + 4, height: p.h, rx: 4, fill: cor, 'fill-opacity': 0.26 });
      marca.style.transformBox = 'fill-box';
      marca.style.transformOrigin = '50% 100%';
      g.append(marca);
      anima(
        marca,
        [
          { opacity: 0, transform: 'scale(.86, .7)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 140, easing: 'ease-out' },
      );
    } else if (o.jeito === 'bolinha') {
      if (!bola) g.append((bola = no('circle', { cx: 0, cy: 0, r: 4.5, fill: cor })));
      const ate = { x: p.x + p.w / 2, y: p.y - 3 };
      const de = onde ?? { x: ate.x, y: ate.y - 20 };
      /* o pulo acompanha a palavra: curta, baixo; numa linha nova, só o bastante para passar por cima do texto */
      const alto = Math.min(18, 7 + Math.abs(ate.x - de.x) * 0.1);
      const q = Array.from({ length: 9 }, (_, k) => {
        const t = k / 8;
        const [x, y] = [de.x + (ate.x - de.x) * t, de.y + (ate.y - de.y) * t - (onde ? alto * 4 * t * (1 - t) : 0)];
        return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` };
      });
      anima(bola, q, { duration: Math.max(120, Math.min(320, ms * 0.7)), easing: 'linear' });
      onde = ate;
    }
  };
  const comecou = (ms: number) => {
    if (!corre) return;
    for (const velho of g.querySelectorAll('[data-corre]')) velho.remove(); /* a frase repetida começa de novo */
    const inteira = linhas.reduce((s, l) => s + l.w, 0) || 1;
    let andou = 0;
    for (const l of linhas) {
      const r = no('rect', { x: l.x, y: l.y + l.h - 3, width: l.w, height: 3, rx: 1.5, fill: cor, 'data-corre': '' });
      r.style.transformBox = 'fill-box';
      r.style.transformOrigin = '0 0';
      g.append(r);
      anima(r, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
        duration: (ms * l.w) / inteira,
        delay: (ms * andou) / inteira,
        easing: 'linear',
      });
      andou += l.w;
    }
  };
  return { g, palavra, comecou };
}

/** As palavras de um trecho, com o lugar de cada uma na tela. A que quebra de linha fica onde começa. */
export function palavrasDoTrecho(range: Range): PalavraNaTela[] {
  const doc = range.startContainer.ownerDocument;
  if (!doc) return [];
  const saida: PalavraNaTela[] = [];
  const andar = doc.createTreeWalker(range.commonAncestorContainer, 4 /* SHOW_TEXT */);
  let no: Node | null = range.commonAncestorContainer.nodeType === 3 ? range.commonAncestorContainer : andar.nextNode();
  let letra = 0;
  const pedaco = doc.createRange();
  for (; no; no = andar.nextNode()) {
    if (!range.intersectsNode(no)) continue;
    const texto = no.textContent ?? '';
    const de = no === range.startContainer ? range.startOffset : 0;
    const ate = no === range.endContainer ? range.endOffset : texto.length;
    for (const m of texto.slice(de, ate).matchAll(/\S+/g)) {
      pedaco.setStart(no, de + m.index);
      pedaco.setEnd(no, de + m.index + m[0].length);
      const r = pedaco.getClientRects()[0];
      if (r?.width)
        saida.push({ letra: letra + m.index, tamanho: m[0].length, x: r.left, y: r.top, w: r.width, h: r.height });
    }
    letra += Math.max(0, ate - de);
  }
  return saida;
}

/**
 * QUEM CONTA AS PALAVRAS. Sem aviso da voz, reparte a duração da frase pelo tamanho de cada uma; ao primeiro aviso (`naLetra`) o
 * relógio para e quem manda é a voz.
 */
export function contarPalavras(
  palavras: readonly { letra: number; tamanho: number }[],
  aoMudar: (i: number, ms: number) => void,
): { comecou: (ms: number) => void; naLetra: (letra: number) => void; parar: () => void } {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  let atual = -1;
  const total = palavras.reduce((s, p) => s + p.tamanho + 1, 0) || 1;
  const ir = (i: number, ms: number) => {
    if (i === atual || !palavras[i]) return;
    atual = i;
    aoMudar(i, ms);
  };
  const parar = () => clearTimeout(relogio);
  return {
    parar,
    comecou(ms) {
      parar();
      const passo = (i: number) => {
        const p = palavras[i];
        if (!p) return;
        const dela = (ms * (p.tamanho + 1)) / total;
        ir(i, dela);
        relogio = setTimeout(() => passo(i + 1), dela);
      };
      passo(0);
    },
    naLetra(letra) {
      parar();
      let i = 0;
      while (i + 1 < palavras.length && palavras[i + 1].letra <= letra) i++;
      ir(i, 260);
    },
  };
}

/* ── o marca-texto, o jeito de sempre ── */

/** O que está desenhado agora. */
export interface FraseDesenhada {
  g: SVGElement;
  linhas: Linha[];
  voz?: VozDesenhada;
}
export interface OpcoesDaFrase {
  cor: string;
  opacidade: number;
  /** As linhas da frase anterior (vazio = nenhuma): só na primeira vez que esta é desenhada. */
  antes?: Linha[];
  aoDesenhar: (f: FraseDesenhada) => void;
}

/**
 * O DESENHO DA FRASE NARRADA: um fundo suave na cor de destaque do tema e um traço embaixo (não depende só da
 * cor). Sai de onde estava a frase anterior (`andarDestaque`), uma vez só: quando a página se refaz (outra largura, outra
 * letra), o foliate manda desenhar de novo no lugar novo, e aí o destaque já nasce pronto.
 */
export function desenharFraseNarrada(rects: DOMRectList | DOMRect[], o: OpcoesDaFrase) {
  const g = document.createElementNS(SVG, 'g');
  g.setAttribute('data-narracao', '');
  const linhas: Linha[] = [];
  const grupos: SVGElement[] = [];
  for (const { left, top, height, width } of Array.from(rects)) {
    if (!width || !height) continue;
    const fundo = document.createElementNS(SVG, 'rect');
    fundo.setAttribute('x', String(left - 1));
    fundo.setAttribute('y', String(top));
    fundo.setAttribute('width', String(width + 2));
    fundo.setAttribute('height', String(height));
    fundo.setAttribute('rx', '3');
    fundo.setAttribute('fill', o.cor);
    fundo.setAttribute('fill-opacity', String(o.opacidade));
    const traco = document.createElementNS(SVG, 'rect');
    traco.setAttribute('x', String(left));
    traco.setAttribute('y', String(top + height - 2));
    traco.setAttribute('width', String(width));
    traco.setAttribute('height', '2');
    traco.setAttribute('fill', o.cor);
    const linha = document.createElementNS(SVG, 'g');
    linha.append(fundo, traco);
    g.append(linha);
    linhas.push({ x: left, y: top, w: width, h: height });
    grupos.push(linha);
  }
  const antes = o.antes;
  o.antes = undefined;
  o.aoDesenhar({ g, linhas });
  /* O foliate põe o grupo na página logo depois desta função: a animação começa na mesma tarefa, antes de pintar. */
  if (antes) queueMicrotask(() => andarDestaque(g, grupos, antes, linhas));
  return g;
}
