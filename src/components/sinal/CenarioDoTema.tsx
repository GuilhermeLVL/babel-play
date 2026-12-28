import React, { useEffect, useRef } from 'react';

import { desenharCenario } from '../../lib/sinal/cenario';
import { aoMudarOTema, coresDoCenario } from '../../lib/sinal/coresDoTema';

/** A folha no tamanho certo, já em pixels de CSS. `null` = sem 2D ou sem lugar na tela. */
function folha(cv: HTMLCanvasElement, w: number, h: number, dpr: number) {
  if (!w || !h) return null;
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  const x = cv.getContext('2d');
  x?.scale(cv.width / w, cv.height / h);
  return x;
}

/**
 * O CENÁRIO DO TEMA, atrás das partículas (`lib/sinal/cenario.ts`). Um desenho só por tema e tamanho de janela: depois de
 * pronto ele não gasta quadro nenhum. Enfeite para quem vê: `aria-hidden`.
 */
export default function CenarioDoTema() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    let feito = '';
    let quadro = 0;
    const desenhar = () => {
      quadro = 0;
      const raiz = document.documentElement;
      const tema = raiz.dataset.theme ?? '';
      const claro = !raiz.classList.contains('dark') && tema !== 'aurora';
      const c = coresDoCenario(raiz);
      const [w, h] = [innerWidth, innerHeight];
      /* A barra do navegador do celular entra e sai mudando a altura: não vale um desenho novo. */
      const chave = [tema, claro, ...Object.values(c), w, Math.round(h / 140)].join();
      if (chave === feito) return;
      const trocou = feito !== '' && !feito.startsWith(`${tema},${claro}`);
      feito = chave;
      const x = folha(cv, w, h, Math.min(devicePixelRatio || 1, 1.5));
      if (!x) return;
      const fonte = getComputedStyle(raiz).getPropertyValue('--font-display-val').trim() || 'sans-serif';
      desenharCenario(tema, { x, w, h, c, claro, forca: 1, fonte });
      /* No círculo da troca o cenário já chega com a tela nova: um segundo efeito por cima só atrasava. */
      if (trocou && !raiz.classList.contains('q-vt') && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        cv.animate?.({ opacity: [0, Number(getComputedStyle(cv).opacity)] }, { duration: 260, easing: 'ease-out' });
    };
    const pedir = () => {
      quadro ||= requestAnimationFrame(desenhar);
    };
    pedir();
    const largar = aoMudarOTema(pedir);
    let espera = 0;
    const aoRedimensionar = () => {
      clearTimeout(espera);
      espera = window.setTimeout(pedir, 180);
    };
    addEventListener('resize', aoRedimensionar);
    return () => {
      largar();
      cancelAnimationFrame(quadro);
      clearTimeout(espera);
      removeEventListener('resize', aoRedimensionar);
    };
  }, []);
  return <canvas ref={ref} className="sinal-cenario" aria-hidden="true" />;
}

/** O mesmo cenário em miniatura, no cartão do tema: sem texto por cima, o traço pode ser mais forte. */
export function CenarioEmMiniatura({ tema, escuro }: { tema: string; escuro: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const dono = cv?.closest<HTMLElement>('[data-theme]');
    if (!cv || !dono) return;
    const desenhar = () => {
      const r = cv.getBoundingClientRect();
      const x = folha(cv, r.width, r.height, Math.min(devicePixelRatio || 1, 2));
      if (!x) return;
      const k = 2.7;
      x.scale(1 / k, 1 / k);
      const c = coresDoCenario(dono);
      const claro = !escuro && tema !== 'aurora';
      desenharCenario(tema, { x, w: r.width * k, h: r.height * k, c, claro, forca: 2, fonte: 'sans-serif' });
    };
    desenhar();
    /* As cores próprias mudam com a pessoa mexendo nelas. */
    return tema === 'custom' ? aoMudarOTema(desenhar) : undefined;
  }, [tema, escuro]);
  return <canvas ref={ref} aria-hidden="true" />;
}
