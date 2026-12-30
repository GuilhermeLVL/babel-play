import React, { useEffect, useRef } from 'react';

import { cenaVivaDe } from '../../lib/sinal/cenaViva/daVez';
import { coresDoCenario } from '../../lib/sinal/coresDoTema';

/** O LUGAR DO TEMA, vivo, atrás do app inteiro (`lib/sinal/cenaViva/`). Enfeite para quem vê: `aria-hidden`. */
export default function CenaViva({ tema, parado }: { tema: string; parado: boolean }) {
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const pai = caixa.current;
    if (!pai) return;
    /* um canvas por montagem: um contexto WebGL encerrado não volta */
    const cv = pai.appendChild(document.createElement('canvas'));
    let encerrar: (() => void) | undefined;
    let vivo = true;
    void Promise.all([cenaVivaDe(tema), import('../../lib/sinal/cenaViva/motor')])
      .then(([cena, { criarMotorDaCena }]) => {
        if (vivo && cena) encerrar = criarMotorDaCena(cv, cena, { parado })?.encerrar;
      })
      .catch(() => undefined); /* sem a cena o app segue: o fundo fica liso */
    return () => {
      vivo = false;
      encerrar?.();
      cv.remove();
    };
  }, [tema, parado]);
  return <div ref={caixa} className="sinal-palco sinal-cena-viva" data-tema={tema} aria-hidden="true" />;
}

/** O mesmo lugar, parado, no cartão do tema. */
export function RetratoDaCena({ tema, escuro }: { tema: string; escuro: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    const dono = cv?.closest<HTMLElement>('[data-theme]');
    if (!cv || !dono) return;
    let vivo = true;
    void Promise.all([cenaVivaDe(tema), import('../../lib/sinal/cenaViva/motor')])
      .then(([cena, { retrato }]) => {
        const r = cv.getBoundingClientRect();
        if (vivo && cena) retrato(cv, cena, coresDoCenario(dono), r.width, r.height, !escuro);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [tema, escuro]);
  return <canvas ref={ref} aria-hidden="true" />;
}
