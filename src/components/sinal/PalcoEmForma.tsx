import '../../styles/temasEmForma.css';

import React, { useEffect, useRef } from 'react';

import { informarFaltaDePalco } from '../../lib/sinal/cenas';
import { aoMudarOTema, coresDoCenario } from '../../lib/sinal/coresDoTema';
import { carregarLetraDoTema } from '../../lib/sinal/forma/letras';
import type { MovimentoDoPalco } from './PalcoSinal';

/** O CANVAS ÚNICO dos temas em forma (`lib/sinal/forma/motor.ts`), atrás do app inteiro. Enfeite para quem vê: `aria-hidden`. */
export default function PalcoEmForma({ movimento }: { movimento: MovimentoDoPalco }) {
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const letra = () => carregarLetraDoTema(document.documentElement.dataset.theme);
    letra();
    return aoMudarOTema(letra);
  }, []);
  useEffect(() => {
    const pai = caixa.current;
    if (!pai) return;
    /* um canvas por montagem: um contexto WebGL encerrado não volta */
    const cv = pai.appendChild(document.createElement('canvas'));
    let vivo = true;
    let encerrar: (() => void) | undefined;
    void import('../../lib/sinal/forma/motor')
      .then(({ criarMotorEmForma }) => {
        if (!vivo) return;
        const m = criarMotorEmForma(cv, { parado: movimento === 'parado', leve: movimento === 'leve' });
        encerrar = m?.encerrar;
        informarFaltaDePalco(!m);
        if (m) document.documentElement.dataset.palco = 'de-pe';
      })
      .catch(() => vivo && informarFaltaDePalco(true));
    return () => {
      vivo = false;
      delete document.documentElement.dataset.palco;
      encerrar?.();
      cv.remove();
    };
  }, [movimento]);
  return <div ref={caixa} className="sinal-palco" aria-hidden="true" />;
}

/** A forma do tema, parada, no cartão dele. */
export function RetratoDaForma({ tema, escuro }: { tema: string; escuro: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const dono = cv?.closest<HTMLElement>('[data-theme]');
    if (!cv || !dono) return;
    let largar: (() => void) | undefined;
    let vivo = true;
    void import('../../lib/sinal/forma/retrato')
      .then(({ retratoDaForma }) => {
        if (vivo) largar = retratoDaForma(cv, tema, coresDoCenario(dono));
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
      largar?.();
    };
  }, [tema, escuro]);
  return <canvas ref={ref} aria-hidden="true" />;
}
