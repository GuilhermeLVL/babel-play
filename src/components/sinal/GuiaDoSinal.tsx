import React, { useEffect, useRef, useSyncExternalStore } from 'react';

import { t } from '../../lib/i18n';
import { movimentoReduzido } from '../../lib/movimento/reduzido';
import {
  assinarGuia,
  aVista,
  guiaLigado,
  marcarVista,
  porApresentar,
  proximoPasso,
  trilho,
} from '../../lib/sinal/guia';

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

interface Particula {
  x: number;
  y: number;
  /** Lugar no contorno, atraso, desvio e brilho. */
  a: number;
  d: number;
  o: number;
  g: number;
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

    /* A frase encosta no botão, embaixo se couber. */
    const encostar = () => {
      const r = alvo!.getBoundingClientRect();
      /* O A± é um `zoom` no body: os retângulos vêm em pixel da janela, e o que se escreve aqui passa por ele. */
      const z = Number(getComputedStyle(document.documentElement).getPropertyValue('--zoom-a')) || 1;
      const [w, h] = [E.offsetWidth * z, E.offsetHeight * z];
      const embaixo = r.bottom + h + 22 < innerHeight;
      const x = r.width < w ? r.left : r.left + r.width / 2 - w / 2;
      const y = embaixo ? r.bottom + 14 : r.top - h - 14;
      E.style.transform = `translate(${Math.max(10, Math.min(innerWidth - w - 10, x)) / z}px, ${y / z}px)`;
    };
    const mostrar = (el: HTMLElement, s: number) => {
      marcarVista(el.dataset.guia!);
      alvo = el;
      idade = 0;
      dura = s;
      saindo = 1;
      E.textContent = el.dataset.guiaFrase ?? '';
      E.hidden = false;
      E.dataset.alvo = el.dataset.guia;
      encostar();
      if (movimentoReduzido()) {
        ps = [];
      } else if (ps.length) {
        /* De um passo para o outro são as mesmas partículas: elas voam para o próximo botão. */
        for (const p of ps) p.d = Math.random() * 0.45;
      } else {
        cor = getComputedStyle(E).getPropertyValue('--accent-ink').trim() || cor;
        const n = innerWidth < 700 ? 320 : 620;
        ps = Array.from({ length: n }, (_, i) => ({
          x: innerWidth * (0.5 + (Math.random() - 0.5) * 0.34),
          y: innerHeight * (0.35 + (Math.random() - 0.5) * 0.22),
          a: i / n,
          d: Math.random() * 0.7,
          o: (Math.random() + Math.random() - 1) * 7,
          g: 0.35 + 0.65 * Math.random(),
        }));
        const k = Math.min(2, devicePixelRatio || 1);
        cv.width = innerWidth * k;
        cv.height = innerHeight * k;
        cv.getContext('2d')?.setTransform(k, 0, 0, k, 0, 0);
      }
      cv.hidden = !ps.length;
      if (!quadro) {
        antes = performance.now();
        quadro = requestAnimationFrame(desenhar);
      }
    };
    const largar = () => {
      if (!alvo) return;
      alvo = null;
      E.hidden = true;
    };
    const proximo = () => {
      const el = fila.shift();
      if (el && aVista(el)) mostrar(el, FICA_NO_PASSO_S);
      else if (el) proximo();
      else largar();
    };
    const desenhar = (agora: number) => {
      const dt = Math.min(0.05, (agora - antes) / 1000);
      antes = agora;
      idade += dt;
      if (alvo && !alvo.isConnected) {
        fila = [];
        largar();
      } else if (alvo && idade > dura) proximo();
      if (alvo) encostar();
      else saindo -= dt * 2.2;
      if (!alvo && saindo <= 0) {
        ps = [];
        cv.hidden = true;
        quadro = 0;
        return;
      }
      const x = ps.length ? cv.getContext('2d') : null;
      if (x) {
        x.clearRect(0, 0, innerWidth, innerHeight);
        x.fillStyle = cor;
        const r = alvo?.getBoundingClientRect();
        const pulso = 0.35 + 0.25 * (1 + Math.sin(idade * 4));
        for (const p of ps) {
          if (r) {
            const u = Math.min(1, Math.max(0, (idade - p.d) / 0.9));
            const [tx, ty] = trilho(r, p.a + idade * 0.05);
            const k = 1 - Math.exp(-dt * (u < 1 ? 1.6 + 9 * u * u : 18));
            p.x += (tx + p.o * pulso - p.x) * k;
            p.y += (ty + p.o * pulso - p.y) * k;
          } else {
            p.x += p.o * 0.5;
            p.y += 1.4;
          }
          x.globalAlpha = p.g * Math.max(0, saindo);
          x.fillRect(p.x, p.y, 1.9, 1.9);
        }
        x.globalAlpha = 1;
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
    return () => {
      window.clearInterval(relogio);
      cancelAnimationFrame(quadro);
      document.removeEventListener('pointerdown', aoTocar, true);
      document.removeEventListener('keydown', aoAgir, true);
      document.removeEventListener('input', aoRolar, true);
      document.removeEventListener('wheel', aoRolar, true);
      document.removeEventListener('pointermove', aoMover);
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
