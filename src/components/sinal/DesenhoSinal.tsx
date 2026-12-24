import React, { useEffect, useRef } from 'react';

import { aoMudarOTema, coresDoTema } from '../../lib/sinal/coresDoTema';
import { type NomeDoDesenho, pontilhar } from '../../lib/sinal/desenhos';

/** A miniatura de um desenho do Sinal, em pontos. Parada: quem se mexe é o palco. Enfeite, `aria-hidden`. */
export default function DesenhoSinal({ nome, className }: { nome: NomeDoDesenho; className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const pintar = () => {
      const { traco, destaque } = coresDoTema(c);
      void pontilhar(c, nome, traco, destaque).catch(() => undefined);
    };
    pintar();
    const largar = aoMudarOTema(pintar);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(pintar);
    ro?.observe(c);
    return () => {
      largar();
      ro?.disconnect();
    };
  }, [nome]);
  return <canvas ref={cv} aria-hidden="true" className={className ? `s-desenho ${className}` : 's-desenho'} />;
}
