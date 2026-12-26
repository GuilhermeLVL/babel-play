import React, { useEffect, useRef } from 'react';

import type { CenaDoSinal } from '../../lib/sinal/cenas';
import { aoMudarOTema, coresDoTema } from '../../lib/sinal/coresDoTema';
import DesenhoSinal from './DesenhoSinal';

/** Cenas que já têm o texto ou o gráfico na própria tela: sem o palco, é ele que aparece. */
const COM_RESERVA = new Set<CenaDoSinal['tipo']>(['texto', 'colunas', 'memoria', 'mapa']);

/** A onda em pontos, parada. */
function Onda() {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const pintar = () => {
      const w = c.clientWidth;
      const h = c.clientHeight;
      const x = c.getContext('2d');
      if (!w || !h || !x) return;
      const k = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round(w * k);
      c.height = Math.round(h * k);
      x.scale(k, k);
      const { traco, destaque } = coresDoTema(c);
      const alto = Math.min(h * 0.3, 90);
      for (let linha = 0; linha < 9; linha++)
        for (let i = 0; i <= w; i += 7) {
          const u = i / w;
          const cerca = Math.sin(Math.PI * u) ** 1.5;
          const y = Math.sin(u * 9 + linha * 0.42) * 0.62 + Math.sin(u * 17 - linha * 0.7) * 0.38;
          x.globalAlpha = 0.2 + 0.09 * linha;
          x.fillStyle = (i / 7 + linha * 5) % 23 === 0 ? destaque : traco;
          x.fillRect(i, h / 2 + y * alto * cerca + (linha - 4) * 7, 1.7, 1.7);
        }
    };
    pintar();
    const largar = aoMudarOTema(pintar);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(pintar);
    ro?.observe(c);
    return () => {
      largar();
      ro?.disconnect();
    };
  }, []);
  return <canvas ref={cv} className="s-parada" />;
}

/** A CENA SEM PARTÍCULAS, para o aparelho sem WebGL 2: o mesmo espaço, com o desenho parado em vez de um vazio. */
export default function CenaParada({ cena }: { cena: CenaDoSinal }) {
  if (COM_RESERVA.has(cena.tipo)) return null;
  const nome =
    cena.tipo === 'desenho'
      ? cena.nome
      : cena.tipo === 'objeto'
        ? (`objeto:${cena.nome}` as const)
        : cena.tipo === 'movimento' && cena.objeto
          ? (`objeto:${cena.objeto}` as const)
          : undefined;
  return nome ? <DesenhoSinal nome={nome} className="s-parada" /> : <Onda />;
}
