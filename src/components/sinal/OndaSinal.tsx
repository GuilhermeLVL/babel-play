import '../../styles/sinal.css';

import React, { useEffect, useRef } from 'react';

import { movimentoReduzido } from '../../lib/movimento/reduzido';
import { aoMudarOTema, coresDoTema } from '../../lib/sinal/coresDoTema';
import { type CoresDaOnda, criarOnda } from '../../lib/sinal/onda';

const rgb = (h: string) =>
  [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as unknown as readonly [number, number, number];

/**
 * A ONDA DE PARTÍCULAS nas telas do app (flag `visual_sinal`). Enfeite para quem vê (`aria-hidden`), mas nunca mentira:
 * com `nivel`, ela só se levanta com o som que está entrando de verdade; sem, fica respirando.
 */
export default function OndaSinal({ nivel, className }: { nivel?: () => number; className?: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!caixa.current) return;
    /* Um canvas por montagem: um contexto WebGL encerrado não volta, e o StrictMode monta duas vezes no mesmo elemento. */
    const c = caixa.current.appendChild(document.createElement('canvas'));
    const cores = (): CoresDaOnda => {
      const { traco, destaque } = coresDoTema(c);
      return { traco: rgb(traco), destaque: rgb(destaque) };
    };
    const onda = criarOnda(c, { cores, nivel: nivel ?? (() => 0), parada: movimentoReduzido() });
    if (!onda) {
      c.remove();
      return;
    }
    const largar = aoMudarOTema(() => onda.pintar());
    return () => {
      largar();
      onda.encerrar();
      c.remove();
    };
  }, [nivel]);
  return <div ref={caixa} aria-hidden className={className ? `sinal-onda ${className}` : 'sinal-onda'} />;
}
