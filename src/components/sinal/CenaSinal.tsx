import React, { useEffect, useRef } from 'react';

import { type CenaDoSinal, largarCena, pedirCena } from '../../lib/sinal/cenas';

/**
 * O LUGAR DE UMA CENA DE PARTÍCULAS: um espaço vazio que a tela reserva, e o palco desenha ali. Quem lê com leitor de tela
 * não perde nada: a informação está sempre no texto ao lado (por isso `aria-hidden`).
 */
export default function CenaSinal({
  cena,
  nivel,
  className,
}: {
  cena: CenaDoSinal;
  nivel?: () => number;
  className?: string;
}) {
  const lugar = useRef<HTMLDivElement>(null);
  const quem = useRef(Symbol('cena'));
  const chave = JSON.stringify(cena);
  useEffect(() => {
    if (lugar.current) pedirCena(quem.current, { cena: JSON.parse(chave) as CenaDoSinal, lugar: lugar.current, nivel });
  }, [chave, nivel]);
  useEffect(() => {
    const eu = quem.current;
    return () => largarCena(eu);
  }, []);
  return (
    <div ref={lugar} data-cena-sinal aria-hidden="true" className={className ? `s-cena ${className}` : 's-cena'} />
  );
}
