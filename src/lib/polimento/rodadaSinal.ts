/**
 * A REVISÃO NO SINAL É UM MOVIMENTO SÓ: mostrar, dar a nota, próxima.
 *
 * Quem revisa cinquenta cartões não pode esperar, então nada aqui segura a tela: a saída começa no toque da nota, enquanto ela
 * ainda está sendo gravada, e a carta seguinte entra assim que chega, de onde a outra estiver. Tudo pela WAAPI, em cima de
 * elementos que já estão no lugar final: cancelar é sempre chegar.
 */
import type { OpcaoDe } from '../../core/sinal/jeitoDoTema';
import { projetar, velocidadeDoGesto } from '../movimento/mola';
import { CURVA } from '../movimento/tempos';
import { jeitoAgora } from '../sinal/gosto';
import { zoomDoCorpo } from '../zoomDoCorpo';
import { anima, limpar, polido, reduz } from './base';
import { molaFisica } from './captura';
import { assentar, responderNaPeca } from './resposta';
import { vibrar } from './sentidos';

const { entra: ENTRA, sai: SAI } = CURVA;
const REVELA_MS = 240;
const CHEGA_MS = 240;
const SAIDA_DA_NOTA_MS = 150;
/** A nota que não gravou em até isto devolve a carta à vista. */
export const VOLTA_SE_NAO_TROCAR_MS = 1500;

const mexe = () => polido() && !reduz();
const varios = (r: ParentNode, s: string) => [...r.querySelectorAll<HTMLElement>(s)];
/** O que é da carta (anda com ela); as notas e os atalhos ficam. */
const DA_CARTA = '.st-da-frente, .st-frase, .st-trad, .st-explica';

/** As duas metades da carta: o palco com a palavra, em cima, e o pé com a frase e as notas. */
interface Carta {
  toque: HTMLElement;
  pe: HTMLElement;
}
const pedacos = (c: Carta): HTMLElement[] => [c.toque, ...varios(c.pe, DA_CARTA)];
const escrita = (c: Carta) => varios(c.toque, '.st-escrita');
const temPalco = () => document.documentElement.dataset.palco !== undefined;

/** Quanto o elemento está deslocado agora, em px do body. */
function deslocado(el: HTMLElement): number {
  const t = getComputedStyle(el).transform;
  if (!t || t === 'none' || typeof DOMMatrixReadOnly === 'undefined') return 0;
  return new DOMMatrixReadOnly(t).m41;
}

/** Onde e quão apagado o texto está no meio da saída: é daí que o retrato continua. */
const doTexto = (c: Carta): { andou: number; opaco: number } => {
  const t = c.pe.querySelector<HTMLElement>(DA_CARTA);
  return t ? { andou: deslocado(t), opaco: Number(getComputedStyle(t).opacity) || 0 } : { andou: 0, opaco: 1 };
};

/** Larga a carta no lugar dela, sem animação nenhuma pendurada. */
export function assentarCarta(c: Carta): void {
  for (const x of [...pedacos(c), ...escrita(c), ...varios(c.pe, '.st-notas .st-b')]) {
    limpar(x);
    x.style.transform = '';
    delete x.dataset.mira;
  }
}

/**
 * MOSTRAR: a resposta desce da palavra e as notas se abrem a partir do botão que a pessoa tocou, que ficava no meio delas. A
 * frase não se mexe: é a mesma dos dois lados.
 */
export function revelarResposta(c: Carta): void {
  if (!mexe()) return;
  const cai = (el: HTMLElement, y: number, atraso = 0) =>
    anima(
      el,
      [
        { opacity: 0, transform: `translateY(${y}px)` },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { d: REVELA_MS, atraso, e: ENTRA },
    );
  if (!temPalco()) escrita(c).forEach((x) => cai(x, 8));
  varios(c.pe, '.st-da-frente').forEach((x) => cai(x, -14));
  varios(c.pe, '.st-trad, .st-explica').forEach((x) => cai(x, -8, 40));
  const fileira = c.pe.querySelector<HTMLElement>('.st-notas');
  if (!fileira) return;
  const botoes = varios(fileira, '.st-b');
  const larga = fileira.getBoundingClientRect();
  const centro = larga.left + larga.width / 2;
  const z = zoomDoCorpo();
  /* as medidas todas antes, para a escrita de um não refazer o layout do seguinte */
  const longe = botoes.map((b) => {
    const r = b.getBoundingClientRect();
    return (centro - (r.left + r.width / 2)) / z;
  });
  botoes.forEach((b, i) =>
    anima(
      b,
      [
        { opacity: 0, transform: `translateX(${longe[i] * 0.45}px) scale(0.94)` },
        { opacity: 1, transform: 'translateX(0) scale(1)' },
      ],
      { d: REVELA_MS, e: ENTRA },
    ),
  );
}

/* ---- A carta que sai termina de sair ------------------------------------------------------------- */

/** O retrato da carta que recebeu a nota, tirado antes de o React escrever a próxima no lugar dela. */
interface Retrato {
  lado: 1 | -1;
  em: number;
  textos: { copia: HTMLElement; x: number; y: number; w: number }[];
}
const retratos = new WeakMap<HTMLElement, Retrato>();
/** Quanto cada saída leva para desocupar o lugar do texto, e a hora em que ele fica livre: a próxima carta espera por ela. */
const LIVRE_MS: Record<JeitoDaCarta, number> = { direcao: 0, guarda: 170, ladrilho: 130, conta: 240 };
const livreEm = new WeakMap<HTMLElement, number>();
/** Depois disto a carta já ficou esmaecida à vista, esperando a rede: não há saída a terminar. */
const RETRATO_VALE_MS = 260;

function retratar(c: Carta, lado: 1 | -1): void {
  const z = zoomDoCorpo();
  const base = c.pe.getBoundingClientRect();
  const nos = temPalco() ? varios(c.pe, DA_CARTA) : [...escrita(c), ...varios(c.pe, DA_CARTA)];
  retratos.set(c.pe, {
    lado,
    em: performance.now(),
    textos: nos
      .filter((x) => x.textContent)
      .map((x) => {
        const r = x.getBoundingClientRect();
        const copia = x.cloneNode(true) as HTMLElement;
        copia.removeAttribute('data-testid');
        /* `offsetWidth` não muda com o deslocamento do dedo; o lugar, sim, e é dele que ela continua */
        return { copia, x: (r.left - base.left) / z - 1, y: (r.top - base.top) / z, w: x.offsetWidth + 2 };
      }),
  });
}

/** A folha com o retrato, no lugar da carta e por cima dela. */
function folhaDoRetrato(c: Carta, f: Retrato): HTMLElement {
  const folha = document.createElement('div');
  /* a mesma classe do pé: é ela que dá letra e cor aos textos */
  folha.className = 'st-pe-centro mj-saindo';
  folha.setAttribute('aria-hidden', 'true');
  folha.style.width = `${c.pe.offsetWidth}px`;
  folha.style.left = `${c.pe.offsetLeft}px`;
  folha.style.top = `${c.pe.offsetTop}px`;
  for (const t of f.textos) {
    Object.assign(t.copia.style, {
      position: 'absolute',
      left: `${t.x}px`,
      top: `${t.y}px`,
      width: `${t.w}px`,
      maxWidth: 'none',
      margin: '0',
      transform: '',
    });
    folha.append(t.copia);
  }
  c.pe.after(folha);
  return folha;
}

type JeitoDaCarta = OpcaoDe<'carta'>;
/** Os pedacinhos em que a carta se quebra: colunas e linhas. Uma conta por quadro num desenho só, e não um elemento cada. */
const PEDACOS = [22, 6] as const;
const PO_MS = 480;

/** A carta vira pó: ladrilhos que sobem e somem, desenhados num canvas do tamanho dela. */
function virarPo(alvo: HTMLElement, caixa: { x: number; y: number; w: number; h: number }): void {
  const sobra = 90;
  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.width = caixa.w + sobra * 2;
  cv.height = caixa.h + sobra * 2;
  Object.assign(cv.style, {
    position: 'absolute',
    left: `${caixa.x - sobra}px`,
    top: `${caixa.y - sobra}px`,
    pointerEvents: 'none',
    zIndex: '1',
  });
  const x = cv.getContext('2d');
  if (!x) return;
  const cor = getComputedStyle(alvo);
  const [tinta, destaque] = [cor.getPropertyValue('--ink').trim(), cor.getPropertyValue('--accent').trim()];
  const [L, H] = PEDACOS;
  const [w, h] = [caixa.w / L, caixa.h / H];
  const pecas = Array.from({ length: L * H }, (_, i) => ({
    x: sobra + (i % L) * w,
    y: sobra + Math.floor(i / L) * h,
    dx: (Math.random() - 0.35) * 60,
    dy: -30 - Math.random() * 70,
    atraso: ((i % L) / L) * 0.35 + Math.random() * 0.12,
    cor: i % 9 === 0 ? destaque : tinta,
  })).filter(() => Math.random() < 0.7);
  alvo.append(cv);
  const t0 = performance.now();
  const passo = (agora: number) => {
    const t = (agora - t0) / PO_MS;
    if (t >= 1 || !cv.isConnected) return cv.remove();
    x.clearRect(0, 0, cv.width, cv.height);
    for (const p of pecas) {
      const u = Math.min(1, Math.max(0, (t - p.atraso) / 0.5));
      const k = 1 - u;
      if (!u || k <= 0) continue;
      const lado = Math.min(9, Math.max(4, Math.min(w, h))) * k;
      x.globalAlpha = 0.7 * k;
      x.fillStyle = p.cor;
      x.fillRect(p.x + p.dx * u * u, p.y + p.dy * u * u, lado, lado);
    }
    requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

/**
 * A CARTA VAI EMBORA no jeito do tema: `el` é o retrato dela, já por cima da que vem. `conta`: o número que diz quantas faltam.
 * Devolve quando ela saiu.
 */
export function levarCarta(
  el: HTMLElement,
  jeito: JeitoDaCarta,
  lado: 1 | -1,
  conta?: Element | null,
): Promise<unknown> {
  const vai = (q: Keyframe[], d: number, e: string) =>
    anima(el, q, { d, e, fill: 'forwards' }).finished.catch(() => undefined);
  if (jeito === 'guarda')
    /* sobe, passa por trás e entra no fim da pilha */
    return vai(
      [
        { transform: 'none', opacity: 1, easing: 'ease-out' },
        { transform: 'translateY(-52px) rotate(-3deg) scale(.97)', opacity: 0.85, offset: 0.46, easing: ENTRA },
        /* some antes de voltar: a próxima já está ali, e duas frases no mesmo lugar não se leem */
        { opacity: 0, offset: 0.78 },
        { transform: 'translateY(8px) scale(.86)', opacity: 0 },
      ],
      380,
      'linear',
    );
  if (jeito === 'ladrilho') {
    /* só onde há letra: a folha é da largura da tela, e o texto fica no meio dela */
    const alcance = document.createRange();
    const linhas = [...(el.children.length ? el.children : [el])].map((p) => {
      alcance.selectNodeContents(p);
      return alcance.getBoundingClientRect();
    });
    const [r, z] = [el.getBoundingClientRect(), zoomDoCorpo()];
    const [x0, y0] = [Math.min(...linhas.map((l) => l.left)), Math.min(...linhas.map((l) => l.top))];
    const [x1, y1] = [Math.max(...linhas.map((l) => l.right)), Math.max(...linhas.map((l) => l.bottom))];
    if (el.parentElement)
      virarPo(el.parentElement, {
        x: el.offsetLeft + (x0 - r.left) / z,
        y: el.offsetTop + (y0 - r.top) / z,
        w: (x1 - x0) / z,
        h: (y1 - y0) / z,
      });
    return vai([{ opacity: 1 }, { opacity: 0 }], 160, 'ease-out');
  }
  if (jeito === 'conta' && conta) {
    const [a, b] = [el.getBoundingClientRect(), conta.getBoundingClientRect()];
    const z = zoomDoCorpo();
    const [x, y] = [
      (b.left + b.width / 2 - a.left - a.width / 2) / z,
      (b.top + b.height / 2 - a.top - a.height / 2) / z,
    ];
    /* o número recebe a carta com um pulinho */
    anima(conta, [{ transform: 'none' }, { transform: 'scale(1.22)', offset: 0.3 }, { transform: 'none' }], {
      d: 300,
      atraso: 300,
      e: 'ease-out',
    });
    return vai(
      [
        { transform: 'none', opacity: 1 },
        { transform: `translate(${x * 0.35}px, ${y * 0.7}px) scale(.42) rotate(4deg)`, opacity: 0.95, offset: 0.55 },
        { transform: `translate(${x}px, ${y}px) scale(.05) rotate(7deg)`, opacity: 0.2 },
      ],
      380,
      'cubic-bezier(.35, 0, .75, .7)',
    );
  }
  return vai(
    [
      { transform: 'none', opacity: 1 },
      { transform: `translateX(${72 * lado}px)`, opacity: 0 },
    ],
    220,
    SAI,
  );
}

/** Põe o retrato por cima, no ponto em que a carta estava, e ele acaba de sair enquanto a nova sobe por baixo. Diz se havia um. */
function terminarDeSair(c: Carta): boolean {
  const { andou, opaco } = doTexto(c);
  const f = retratos.get(c.pe);
  retratos.delete(c.pe);
  if (!f || !f.textos.length || performance.now() - f.em > RETRATO_VALE_MS) return false;
  const folha = folhaDoRetrato(c, f);
  void anima(
    folha,
    [
      { opacity: opaco, transform: `translateX(${andou}px)` },
      { opacity: 0, transform: `translateX(${andou + 72 * f.lado}px)` },
    ],
    { d: 130, e: 'ease-out', fill: 'forwards' },
  )
    .finished.catch(() => undefined)
    .then(() => folha.remove());
  return true;
}

/**
 * A NOTA: o botão tocado assenta, os outros recuam e a carta vai embora no jeito do tema; no da casa, escorrega para o lado da
 * nota (errei, esquerda; lembrei, direita).
 * Ela para esmaecida, e não some: a gravação leva o tempo da rede, e uma tela vazia nesse meio pareceria um defeito.
 */
export function sairComNota(c: Carta, lado: 1 | -1, botao: Element | null): void {
  if (!mexe()) return;
  const { carta, resposta } = jeitoAgora();
  retratar(c, lado);
  /* lembrar é que se comemora: quem esqueceu foi sincero, e o botão só assenta */
  if (botao && lado > 0) responderNaPeca(botao, true, resposta);
  else if (botao) assentar(botao);
  for (const b of varios(c.pe, '.st-notas .st-b'))
    if (b !== botao) anima(b, [{ opacity: 0.35 }], { d: SAIDA_DA_NOTA_MS, e: 'ease', fill: 'forwards' });
  const saem = temPalco() ? varios(c.pe, DA_CARTA) : [...escrita(c), ...varios(c.pe, DA_CARTA)];
  const retrato = retratos.get(c.pe);
  if (carta !== 'direcao' && retrato?.textos.length) {
    /* O retrato vai embora já no toque, no jeito do tema; a carta fica quase apagada por baixo, esperando a rede. */
    retratos.delete(c.pe);
    livreEm.set(c.pe, performance.now() + LIVRE_MS[carta]);
    const folha = folhaDoRetrato(c, retrato);
    folha.style.height = `${Math.max(...retrato.textos.map((t) => t.y + t.copia.offsetHeight))}px`;
    void levarCarta(folha, carta, lado, document.querySelector('.st-rodada .st-conta')).then(() => folha.remove());
    for (const x of saem) anima(x, [{ opacity: 0.12 }], { d: 90, e: 'ease-out', fill: 'forwards' });
    return;
  }
  for (const x of saem)
    anima(x, [{ opacity: 0.12, transform: `translateX(${24 * lado}px)` }], {
      d: SAIDA_DA_NOTA_MS,
      e: SAI,
      fill: 'forwards',
    });
}

/**
 * A PRÓXIMA: já estava por baixo, então sobe um pouco e firma. Desfazer traz a carta de volta do lado para onde ela foi.
 * O palco que o dedo arrastou volta ao meio enquanto as partículas viram a palavra nova.
 */
export function chegarCarta(c: Carta, volta: boolean): void {
  const de = deslocado(c.toque);
  /* Com a de antes ainda saindo, a nova espera um instante: as duas palavras no mesmo lugar não se leem. */
  const saiu = mexe() && !volta && terminarDeSair(c);
  assentarCarta(c);
  /* o anel ou a tinta do botão da nota: o botão já não está ali */
  for (const x of varios(document, '.mv-resposta')) x.remove();
  if (!mexe()) return;
  const espera = Math.max(saiu ? 45 : 0, (livreEm.get(c.pe) ?? 0) - performance.now());
  if (temPalco() && Math.abs(de) > 2)
    anima(c.toque, [{ transform: `translateX(${de}px)` }, { transform: 'translateX(0)' }], { d: 320, e: ENTRA });
  const entram = [...(temPalco() ? [] : escrita(c)), ...varios(c.pe, `${DA_CARTA}, .st-notas, .st-escrever`)];
  entram.forEach((x, i) =>
    anima(
      x,
      [
        { opacity: 0, transform: volta ? 'translateX(28px)' : 'translateY(10px) scale(0.985)' },
        { opacity: 1, transform: 'translate(0, 0) scale(1)' },
      ],
      { d: CHEGA_MS, atraso: espera + Math.min(i, 3) * 25, e: ENTRA },
    ),
  );
}

/* ---- Deslizar com o dedo ------------------------------------------------------------------------- */

/** O quanto o gesto precisa alcançar para valer uma nota. */
export const DESLIZE = 80;
/** Menos que isto é tremor de mão, ou um toque que escorregou: não vira nota, por mais rápido que tenha sido. */
const MINIMO = 40;

/**
 * A nota de um deslize: direita é "lembrei", esquerda é "errei". Vale para onde o gesto IA (com a desaceleração curta de uma
 * peteleca), e não só onde o dedo parou. Voltar com o dedo antes de soltar cancela: a velocidade aponta para o outro lado.
 */
export function notaDoDeslize(dx: number, dy: number, velocidade: number): 'b' | 'e' | null {
  if (Math.abs(dx) < MINIMO || Math.abs(dx) < Math.abs(dy) * 1.5) return null;
  const iria = dx + projetar(velocidade, 0.99);
  if (Math.sign(iria) !== Math.sign(dx) || Math.abs(iria) < DESLIZE) return null;
  return dx > 0 ? 'b' : 'e';
}

interface Deslize {
  /** Só o formato de lembrar aceita o gesto. */
  pode: () => boolean;
  verso: () => boolean;
  aoMostrar: () => void;
  /** Devolve se havia uma nota daquele lado (com duas notas, há sempre as duas pontas). */
  aoDarNota: (nota: 'b' | 'e') => void;
}

/**
 * O DEDO NA CARTA: a frente tocada mostra; o verso segue o dedo 1:1 e, solto, sai com a velocidade do gesto ou volta com mola.
 * Enquanto anda, a nota que o gesto daria se acende no próprio botão. Devolve como desarmar.
 */
export function armarDeslize(c: Carta, o: Deslize): () => void {
  let g: { id: number; x: number; y: number; de: number; indo: boolean; hist: [number, number][] } | null = null;
  let onde = 0;
  let mola: { parar: () => void } | null = null;
  let mira: 'b' | 'e' | null = null;

  const por = (x: number) => {
    onde = x;
    if (!mexe()) return;
    const t = x ? `translateX(${x}px)` : '';
    for (const el of pedacos(c)) el.style.transform = t;
  };
  const mirar = (n: 'b' | 'e' | null) => {
    if (n === mira) return;
    mira = n;
    for (const b of varios(c.pe, '.st-notas [data-nota]')) {
      if (n && b.dataset.nota === n) b.dataset.mira = '';
      else delete b.dataset.mira;
    }
    if (n) vibrar(8);
  };
  const descer = (e: PointerEvent) => {
    if (g || e.pointerType !== 'touch' || !o.pode()) return;
    /* Pegou a carta no meio da volta: ela para na mão, de onde está. */
    mola?.parar();
    mola = null;
    const z = zoomDoCorpo();
    g = { id: e.pointerId, x: e.clientX / z, y: e.clientY / z, de: onde, indo: false, hist: [] };
  };
  const mover = (e: PointerEvent) => {
    if (!g || e.pointerId !== g.id) return;
    const z = zoomDoCorpo();
    const [dx, dy] = [e.clientX / z - g.x, e.clientY / z - g.y];
    if (!g.indo) {
      if (!o.verso() || Math.hypot(dx, dy) < 10) return;
      if (Math.abs(dy) > Math.abs(dx)) return void (g = null);
      g.indo = true;
      for (const el of pedacos(c)) limpar(el);
      c.toque.setPointerCapture?.(e.pointerId);
    }
    g.hist.push([e.clientX / z, performance.now()]);
    if (g.hist.length > 5) g.hist.shift();
    por(g.de + dx);
    mirar(notaDoDeslize(dx, dy, 0));
  };
  const soltar = (e: PointerEvent) => {
    if (!g || e.pointerId !== g.id) return;
    const fim = g;
    g = null;
    const z = zoomDoCorpo();
    const [dx, dy] = [e.clientX / z - fim.x, e.clientY / z - fim.y];
    if (!fim.indo) {
      if (e.type === 'pointerup' && !o.verso() && Math.hypot(dx, dy) < 12) o.aoMostrar();
      return;
    }
    /* O dedo parou antes de soltar: a velocidade de antes da parada não conta. */
    const parado = performance.now() - (fim.hist.at(-1)?.[1] ?? 0) > 90;
    const v = parado ? 0 : velocidadeDoGesto(fim.hist);
    const nota = e.type === 'pointerup' ? notaDoDeslize(dx, dy, v) : null;
    mirar(null);
    if (!nota) {
      if (!mexe()) return por(0);
      mola = molaFisica(onde, 0, v, por, 0.82, 0.34);
      return;
    }
    if (mexe()) {
      const eraOnde = onde;
      por(0);
      retratar(c, dx > 0 ? 1 : -1);
      por(eraOnde);
      /* Continua na velocidade do dedo: quanto mais rápido soltou, menos leva para sair. */
      const lado = Math.sign(dx);
      const anda = 90;
      const d = Math.max(110, Math.min(200, (anda / Math.max(300, Math.abs(v))) * 1000));
      const [de, ate] = [`translateX(${onde}px)`, `translateX(${onde + lado * anda}px)`];
      for (const el of pedacos(c)) {
        const some = el !== c.toque || !temPalco();
        const quadros = [{ transform: de }, some ? { transform: ate, opacity: 0 } : { transform: ate }];
        anima(el, quadros, { d, e: 'cubic-bezier(0.2, 0.6, 0.4, 1)', fill: 'forwards' });
      }
    }
    onde = 0;
    o.aoDarNota(nota);
  };
  const t = c.toque;
  t.addEventListener('pointerdown', descer);
  t.addEventListener('pointermove', mover);
  t.addEventListener('pointerup', soltar);
  t.addEventListener('pointercancel', soltar);
  return () => {
    mola?.parar();
    t.removeEventListener('pointerdown', descer);
    t.removeEventListener('pointermove', mover);
    t.removeEventListener('pointerup', soltar);
    t.removeEventListener('pointercancel', soltar);
  };
}
