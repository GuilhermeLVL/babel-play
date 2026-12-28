import React, { useEffect, useRef } from 'react';

import { aoMudarOTema, coresDoTema } from '../../lib/sinal/coresDoTema';
import { gravar, type NomeDoDesenho, pontilhar } from '../../lib/sinal/desenhos';

/**
 * A miniatura de um desenho do Sinal, em pontos ou, com `nitido`, a gravura inteira. Parada: quem se mexe é o palco. Enfeite,
 * `aria-hidden`.
 */
export default function DesenhoSinal({
  nome,
  className,
  nitido = false,
}: {
  nome: NomeDoDesenho;
  className?: string;
  nitido?: boolean;
}) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    let vista = typeof IntersectionObserver === 'undefined';
    const pintar = () => {
      if (!vista) return;
      const { traco, destaque } = coresDoTema(c);
      void (nitido ? gravar : pontilhar)(c, nome, traco, destaque).catch(() => undefined);
    };
    /* Uma prateleira tem dezenas de livros: cada desenho só é baixado e pintado quando está para aparecer. */
    let largarVista = () => {};
    if (typeof IntersectionObserver === 'undefined') pintar();
    else {
      const io = new IntersectionObserver(
        (e) => {
          if (!e.some((x) => x.isIntersecting)) return;
          io.disconnect();
          vista = true;
          pintar();
        },
        { rootMargin: '300px' },
      );
      io.observe(c);
      largarVista = () => io.disconnect();
    }
    const largar = aoMudarOTema(pintar);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(pintar);
    ro?.observe(c);
    return () => {
      largar();
      largarVista();
      ro?.disconnect();
    };
  }, [nome, nitido]);
  return <canvas ref={cv} aria-hidden="true" className={className ? `s-desenho ${className}` : 's-desenho'} />;
}
