import React, { useEffect, useRef } from 'react';

import { aoMudarOTema, coresDoTema } from '../../lib/sinal/coresDoTema';
import { deslizar } from '../../lib/sinal/palco/deslizar';

/** O PROGRESSO DESENHADO como a faixa de uma gravação: o que já passou leva a cor de destaque (protótipo "Frasy Sinal"). */
export default function OndaDoProgresso({
  feito,
  total,
  rotulo,
  classe,
}: {
  feito: number;
  total: number;
  rotulo: string;
  classe?: string;
}) {
  const cv = useRef<HTMLCanvasElement>(null);
  /** Até onde o destaque está pintado (0 a 1): um passo a mais desliza daqui, em vez de pular. */
  const pintado = useRef<number | null>(null);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const pintar = () => {
      const w = c.clientWidth;
      const h = c.clientHeight;
      const x = c.getContext('2d');
      if (!w || !h || !x) return;
      const k = Math.min(2, devicePixelRatio || 1);
      c.width = w * k;
      c.height = h * k;
      x.scale(k, k);
      const { traco, destaque } = coresDoTema(c);
      const n = Math.floor(w / 4);
      const ate = Math.max(1, Math.round(n * (pintado.current ?? 0)));
      for (let i = 0; i < n; i++) {
        const alto =
          2 + (h - 4) * Math.abs(Math.sin(i * 0.31) * Math.sin(i * 0.083 + 1) * Math.sin(i * 1.7 + 2)) ** 0.8;
        x.globalAlpha = i < ate ? 1 : 0.34;
        x.fillStyle = i < ate ? destaque : traco;
        x.fillRect(i * 4, (h - alto) / 2, 2, alto);
      }
    };
    const alvo = feito / Math.max(1, total);
    const parar = deslizar(pintado.current ?? alvo, alvo, (v) => {
      pintado.current = v;
      pintar();
    });
    const largar = aoMudarOTema(pintar);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(pintar);
    ro?.observe(c);
    return () => {
      parar();
      largar();
      ro?.disconnect();
    };
  }, [feito, total]);
  return (
    <canvas
      ref={cv}
      className={classe}
      role="progressbar"
      aria-label={rotulo}
      aria-valuenow={feito}
      aria-valuemin={0}
      aria-valuemax={total}
    />
  );
}
