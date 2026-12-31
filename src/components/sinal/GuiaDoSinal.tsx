import React, { useEffect, useRef, useSyncExternalStore } from 'react';

import { t } from '../../lib/i18n';
import { movimentoReduzido } from '../../lib/movimento/reduzido';
import { assinarGuia, aVista, guiaLigado, marcarVista, porApresentar, proximoPasso } from '../../lib/sinal/guia';
import { type Caixa, lugarDaFrase } from '../../lib/sinal/palco/lugarDaFrase';

/** Quanto a tela espera a pessoa se situar antes de se apresentar. */
const APRESENTA_EM_MS = 2200;
const FICA_NO_PASSO_S = 3.6;
const FICA_NA_DICA_S = 9;
/** Tocar três vezes onde não há nada, ou trocar cinco vezes de tela sem fazer nada: a pessoa está procurando. */
const TOQUES_NO_VAZIO = { n: 3, em: 7000 };
const TROCAS = { n: 5, em: 14_000 };
const O_QUE_SE_TOCA =
  'button, a, input, textarea, select, label, canvas, dialog, summary, iframe, li, [role="button"], [role="dialog"], [tabindex="0"]';
/** Enquanto uma destas estiver na tela, ninguém é interrompido: um diálogo, a captura em curso, a rodada de um jogo. */
const NAO_AGORA =
  'dialog[open], [aria-modal="true"], .cartao-palavra, .st-vivo[data-estado="gravando"], .st-conversa[data-em-curso], .leitor[data-painel]';

/* AS BATIDAS (s): 0 a 0,35 as partículas saem do meio da tela, cada uma na sua vez; em arco, chegam ao contorno por volta de
   0,8, passam um nada dele e assentam; a frase aparece aos 0,35, do lado do botão. Ao sair, elas se soltam no embalo em que
   corriam e apagam em 0,45. */
const SAEM_EM_S = 0.35;
const APARECE_S = 0.18;
const SOLTA_S = 0.45;
/** A mola: rapidez (rad/s) da mais pesada à mais leve, em quatro massas, e quanto ela amortece. */
const MASSAS = [6.5, 7.6, 8.8, 10];
const AMORTECE = 0.78;
/** A força do arco: velocidade de lado com que cada uma sai, em fração do caminho por segundo. */
const ARCO = 1.5;
/** Quanto do contorno elas correm por segundo. */
const CORRE = 0.05;
const FOLGA_DO_CONTORNO = 9;
/** Até onde se procura texto em volta do botão (px). */
const EM_VOLTA = 360;

interface Particula {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Lugar no contorno, quanto falta para sair, desvio, brilho, massa e quanto já apareceu. */
  a: number;
  d: number;
  o: number;
  g: number;
  m: number;
  f: number;
}

/** O texto e os controles em volta do botão: o que a frase não deve cobrir. Lido uma vez, quando ela aparece. */
function emVolta(alvo: HTMLElement, frase: HTMLElement): Caixa[] {
  const r = alvo.getBoundingClientRect();
  const l: Caixa[] = [];
  const junta = (c: DOMRect, peso = 1) => {
    if (
      c.width > 1 &&
      c.height > 1 &&
      c.right > r.left - EM_VOLTA &&
      c.left < r.right + EM_VOLTA &&
      c.bottom > r.top - EM_VOLTA &&
      c.top < r.bottom + EM_VOLTA
    )
      l.push({ left: c.left, top: c.top, right: c.right, bottom: c.bottom, peso });
  };
  const anda = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const faixa = document.createRange();
  for (let n = anda.nextNode(); n; n = anda.nextNode()) {
    const pai = n.parentElement;
    if (!pai || !n.nodeValue?.trim() || alvo.contains(pai) || frase.contains(pai)) continue;
    if (pai.checkVisibility && !pai.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    faixa.selectNodeContents(n);
    for (const c of faixa.getClientRects?.() ?? []) junta(c);
  }
  for (const el of document.querySelectorAll('button, a, input, select, textarea, img'))
    if (!alvo.contains(el) && !el.contains(alvo)) junta(el.getBoundingClientRect());
  /* a cena de partículas é enfeite: melhor cobrir um pedaço dela que uma linha de texto */
  for (const el of document.querySelectorAll('[data-cena-sinal]')) junta(el.getBoundingClientRect(), 0.2);
  return l;
}

/**
 * QUEM MOSTRA O CAMINHO (openspec `caminhos-a-vista`): as partículas saem do meio da tela e contornam o botão que vale a pena,
 * com uma frase curta encostada nele. Regras e marcação em `lib/sinal/guia.ts`. Não prende o foco nem o toque: qualquer
 * gesto o dispensa. Com menos movimento, fica só a frase.
 */
export default function GuiaDoSinal({ tela }: { tela: string }) {
  const ligado = useSyncExternalStore(assinarGuia, guiaLigado);
  return ligado ? <Guia tela={tela} /> : null;
}

function Guia({ tela }: { tela: string }) {
  const frase = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const trocou = useRef<() => void>(() => {});

  useEffect(() => {
    const E = frase.current!;
    const cv = canvas.current!;
    let alvo: HTMLElement | null = null;
    let fila: HTMLElement[] = [];
    let dura = FICA_NA_DICA_S;
    let idade = 0;
    let volta = 0;
    let saindo = 0;
    let ps: Particula[] = [];
    let quadro = 0;
    let antes = 0;
    let cor = '#c2410c';
    let mexeuEm = performance.now();
    let chegouEm = performance.now();
    let toques: number[] = [];
    let trocas: number[] = [];
    let ultimo: [number, number] = [0, 0];
    /* a frase: a medida dela, o zoom da letra e onde fica em relação ao botão */
    let larg = 0;
    let alto = 0;
    let zoom = 1;
    let aoLadoX = 0;
    let aoLadoY = 0;
    let ondeX = NaN;
    let ondeY = NaN;
    let some = 0;
    /** O pedaço do canvas que foi pintado no quadro de antes: só ele é limpo. */
    const sujo = { x0: 0, y0: 0, x1: 0, y1: 0 };
    /** A conta da mola para cada massa, refeita uma vez por quadro. */
    const conta = MASSAS.map(() => ({ xx: 0, xv: 0, vx: 0, vv: 0 }));

    /** Escolhe o lado do botão uma vez; daí em diante a frase só o acompanha. */
    const escolherLado = () => {
      const r = alvo!.getBoundingClientRect();
      /* O A± é um `zoom` no body: os retângulos vêm em pixel da janela, e o que se escreve aqui passa por ele. */
      zoom = Number(getComputedStyle(document.documentElement).getPropertyValue('--zoom-a')) || 1;
      larg = E.offsetWidth * zoom;
      alto = E.offsetHeight * zoom;
      const p = lugarDaFrase(r, larg, alto, { w: innerWidth, h: innerHeight }, emVolta(alvo!, E));
      aoLadoX = p.x - r.left;
      aoLadoY = p.y - r.top;
      /* ela chega do botão para fora: 8 px, na direção em que está dele */
      const dx = p.x + larg / 2 - (r.left + r.width / 2);
      const dy = p.y + alto / 2 - (r.top + r.height / 2);
      const deLado = p.y < r.bottom && p.y + alto > r.top;
      E.style.setProperty('--de-x', deLado ? `${dx > 0 ? -8 : 8}px` : '0px');
      E.style.setProperty('--de-y', deLado ? '0px' : `${dy > 0 ? -8 : 8}px`);
      ondeX = NaN;
    };
    const encostar = (r: DOMRect) => {
      const x = Math.max(10, Math.min(innerWidth - larg - 10, r.left + aoLadoX)) / zoom;
      const y = (r.top + aoLadoY) / zoom;
      if (x === ondeX && y === ondeY) return;
      ondeX = x;
      ondeY = y;
      E.style.transform = `translate(${x}px, ${y}px)`;
    };
    /** Dá a cada partícula um empurrão de lado, todas para o mesmo: é o que faz do caminho um arco. */
    const emArco = (r: DOMRect) => {
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      for (const p of ps) {
        const k = ARCO * (0.6 + 0.8 * Math.random());
        p.vx += (p.y - cy) * k;
        p.vy += (cx - p.x) * k;
      }
    };
    const mostrar = (el: HTMLElement, s: number) => {
      marcarVista(el.dataset.guia!);
      alvo = el;
      idade = 0;
      dura = s;
      saindo = 1;
      window.clearTimeout(some);
      E.textContent = el.dataset.guiaFrase ?? '';
      E.hidden = false;
      E.dataset.alvo = el.dataset.guia;
      delete E.dataset.sai;
      /* de um passo para o outro a frase é outra: a entrada roda de novo */
      E.style.animation = 'none';
      escolherLado();
      E.style.animation = '';
      const r = el.getBoundingClientRect();
      encostar(r);
      if (movimentoReduzido()) {
        ps = [];
      } else {
        const k = Math.min(2, devicePixelRatio || 1);
        if (!ps.length || cv.width !== Math.round(innerWidth * k) || cv.height !== Math.round(innerHeight * k)) {
          cv.width = Math.round(innerWidth * k);
          cv.height = Math.round(innerHeight * k);
          cv.getContext('2d')?.setTransform(k, 0, 0, k, 0, 0);
        }
        if (ps.length) {
          /* De um passo para o outro são as mesmas partículas: elas voam para o próximo botão, de onde estão. */
          for (const p of ps) p.d = Math.random() * SAEM_EM_S;
        } else {
          cor = getComputedStyle(E).getPropertyValue('--accent-ink').trim() || cor;
          const n = innerWidth < 700 ? 320 : 620;
          ps = Array.from({ length: n }, (_, i) => ({
            x: innerWidth * (0.5 + (Math.random() - 0.5) * 0.34),
            y: innerHeight * (0.35 + (Math.random() - 0.5) * 0.22),
            vx: 0,
            vy: 0,
            a: i / n,
            d: Math.random() * SAEM_EM_S,
            o: (Math.random() + Math.random() - 1) * 7,
            g: 0.35 + 0.65 * Math.random(),
            m: Math.trunc(Math.random() * MASSAS.length),
            f: 0,
          }));
        }
        emArco(r);
      }
      cv.hidden = !ps.length;
      if (!quadro) {
        antes = performance.now();
        quadro = requestAnimationFrame(desenhar);
      }
    };
    const largar = () => {
      if (!alvo) return;
      const r = alvo.getBoundingClientRect();
      alvo = null;
      /* soltas: seguem no embalo em que corriam, para fora do botão, e o ar as freia */
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      for (const p of ps) {
        const l = Math.hypot(p.x - cx, p.y - cy) || 1;
        const v = 40 + 90 * Math.random();
        p.vx = p.vx * 0.5 + ((p.x - cx) / l) * v;
        p.vy = p.vy * 0.5 + ((p.y - cy) / l) * v;
      }
      if (movimentoReduzido()) {
        E.hidden = true;
        return;
      }
      E.dataset.sai = '';
      some = window.setTimeout(() => (E.hidden = true), 160);
    };
    const proximo = () => {
      const el = fila.shift();
      if (el && aVista(el)) mostrar(el, FICA_NO_PASSO_S);
      else if (el) proximo();
      else largar();
    };
    /* Um quadro. Nada é criado aqui além do retângulo do botão. */
    const desenhar = (agora: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (agora - antes) / 1000));
      antes = agora;
      idade += dt;
      volta += dt * CORRE;
      if (alvo && !alvo.isConnected) {
        fila = [];
        largar();
      } else if (alvo && idade > dura) proximo();
      const r = alvo?.getBoundingClientRect();
      if (r) encostar(r);
      else saindo -= dt / SOLTA_S;
      const x = ps.length ? cv.getContext('2d') : null;
      x?.clearRect(sujo.x0, sujo.y0, sujo.x1 - sujo.x0, sujo.y1 - sujo.y0);
      if (!alvo && saindo <= 0) {
        ps = [];
        cv.hidden = true;
        quadro = 0;
        return;
      }
      if (x) {
        sujo.x0 = sujo.y0 = Infinity;
        sujo.x1 = sujo.y1 = -Infinity;
        x.fillStyle = cor;
        /* a conta exata da mola amortecida (a de `palco/contas.ts`), uma por massa */
        for (let i = 0; i < MASSAS.length; i++) {
          const w = MASSAS[i];
          const am = AMORTECE * w;
          const wd = w * Math.sqrt(1 - AMORTECE * AMORTECE);
          const e = Math.exp(-am * dt);
          const c = Math.cos(wd * dt);
          const s = Math.sin(wd * dt) / wd;
          const k = conta[i];
          k.xx = e * (c + am * s);
          k.xv = e * s;
          k.vx = -e * w * w * s;
          k.vv = e * (c - am * s);
        }
        const freia = Math.exp(-dt * 3);
        const aparece = 1 - Math.exp(-dt / APARECE_S);
        /* o contorno respira, e um fôlego nunca é igual ao outro */
        const pulso = 0.62 + 0.24 * Math.sin(idade * 3.6) + 0.1 * Math.sin(idade * 5.7 + 1);
        const L = r ? r.width + FOLGA_DO_CONTORNO * 2 : 0;
        const H = r ? r.height + FOLGA_DO_CONTORNO * 2 : 0;
        const X = r ? r.left - FOLGA_DO_CONTORNO : 0;
        const Y = r ? r.top - FOLGA_DO_CONTORNO : 0;
        for (const p of ps) {
          if (r) {
            if ((p.d -= dt) > 0) {
              if (!p.f) continue;
            } else {
              /* o ponto do contorno (o mesmo passeio de `trilho`, em `guia.ts`, sem criar um par por partícula) */
              let q = ((p.a + volta) % 1) * 2 * (L + H);
              let tx = X;
              let ty = Y;
              if (q < L) tx += q;
              else if ((q -= L) < H) {
                tx += L;
                ty += q;
              } else if ((q -= H) < L) {
                tx += L - q;
                ty += H;
              } else ty += H - (q - L);
              const k = conta[p.m];
              const dx = p.x - (tx + p.o * pulso);
              const dy = p.y - (ty + p.o * pulso);
              p.x += dx * (k.xx - 1) + p.vx * k.xv;
              p.y += dy * (k.xx - 1) + p.vy * k.xv;
              p.vx = dx * k.vx + p.vx * k.vv;
              p.vy = dy * k.vx + p.vy * k.vv;
            }
            p.f += (1 - p.f) * aparece;
          } else {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vx *= freia;
            p.vy *= freia;
          }
          x.globalAlpha = p.g * p.f * Math.max(0, saindo);
          x.fillRect(p.x, p.y, 1.9, 1.9);
          if (p.x < sujo.x0) sujo.x0 = p.x;
          if (p.y < sujo.y0) sujo.y0 = p.y;
          if (p.x > sujo.x1) sujo.x1 = p.x;
          if (p.y > sujo.y1) sujo.y1 = p.y;
        }
        x.globalAlpha = 1;
        if (sujo.x0 > sujo.x1) sujo.x0 = sujo.y0 = sujo.x1 = sujo.y1 = 0;
        else {
          sujo.x0 -= 2;
          sujo.y0 -= 2;
          sujo.x1 += 4;
          sujo.y1 += 4;
        }
      }
      quadro = requestAnimationFrame(desenhar);
    };

    const podeAgora = () => !alvo && !document.hidden && !document.querySelector(NAO_AGORA);
    const relogio = window.setInterval(() => {
      if (!podeAgora()) return;
      const agora = performance.now();
      if (agora - Math.max(chegouEm, mexeuEm) > APRESENTA_EM_MS) {
        const l = porApresentar();
        if (l.length) {
          fila = l;
          return proximo();
        }
      }
      const p = proximoPasso();
      if (p && agora - mexeuEm > Number(p.dataset.guiaEspera) * 1000) mostrar(p, FICA_NA_DICA_S);
    }, 700);

    const aoAgir = () => {
      mexeuEm = performance.now();
      /* Quem já saiu tocando não precisa do resto da apresentação. */
      for (const el of fila) marcarVista(el.dataset.guia!);
      fila = [];
      largar();
    };
    const aoRolar = () => void (mexeuEm = performance.now());
    /* Ler com o ponteiro parado não conta como estar perdido; andar com ele adia a dica, sem zerar a conta. */
    const aoMover = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - ultimo[0], e.clientY - ultimo[1]) < 60) return;
      ultimo = [e.clientX, e.clientY];
      mexeuEm = Math.max(mexeuEm, performance.now() - 6000);
    };
    const aoTocar = (e: PointerEvent) => {
      aoAgir();
      if ((e.target as Element | null)?.closest?.(O_QUE_SE_TOCA)) return;
      const agora = performance.now();
      toques = [...toques.filter((x) => agora - x < TOQUES_NO_VAZIO.em), agora];
      if (toques.length < TOQUES_NO_VAZIO.n) return;
      toques = [];
      const p = proximoPasso();
      if (p && podeAgora()) mostrar(p, FICA_NA_DICA_S);
    };
    trocou.current = () => {
      const agora = performance.now();
      chegouEm = agora;
      fila = [];
      largar();
      trocas = [...trocas.filter((x) => agora - x < TROCAS.em), agora];
      if (trocas.length < TROCAS.n) return;
      trocas = [];
      const busca = document.querySelector<HTMLElement>('[data-guia="busca"]');
      if (busca && aVista(busca)) window.setTimeout(() => podeAgora() && mostrar(busca, FICA_NA_DICA_S), 900);
    };
    document.addEventListener('pointerdown', aoTocar, true);
    document.addEventListener('keydown', aoAgir, true);
    document.addEventListener('input', aoRolar, true);
    document.addEventListener('wheel', aoRolar, { capture: true, passive: true });
    document.addEventListener('pointermove', aoMover, { passive: true });
    /* a janela mudou de tamanho: o canvas, as medidas e o melhor lado são outros */
    const aoRedimensionar = () => {
      if (!alvo) return;
      escolherLado();
      const k = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.round(innerWidth * k);
      cv.height = Math.round(innerHeight * k);
      cv.getContext('2d')?.setTransform(k, 0, 0, k, 0, 0);
    };
    window.addEventListener('resize', aoRedimensionar);
    return () => {
      window.clearInterval(relogio);
      window.clearTimeout(some);
      cancelAnimationFrame(quadro);
      document.removeEventListener('pointerdown', aoTocar, true);
      document.removeEventListener('keydown', aoAgir, true);
      document.removeEventListener('input', aoRolar, true);
      document.removeEventListener('wheel', aoRolar, true);
      document.removeEventListener('pointermove', aoMover);
      window.removeEventListener('resize', aoRedimensionar);
    };
  }, []);

  useEffect(() => trocou.current(), [tela]);

  return (
    <>
      <canvas ref={canvas} hidden className="s-guia-p" aria-hidden="true" />
      <div ref={frase} hidden className="s-guia" role="note" aria-label={t('Dica')} data-testid="guia-da-tela" />
    </>
  );
}
