import React, { useEffect, useRef, useSyncExternalStore } from 'react';

import { assinarFaltaDePalco, type CenaDoSinal, largarCena, pedirCena, semPalco } from '../../lib/sinal/cenas';
import CenaParada from './CenaParada';

/**
 * O LUGAR DE UMA CENA DE PARTÍCULAS: um espaço vazio que a tela reserva, e o palco desenha ali. Quem lê com leitor de tela
 * não perde nada: a informação está sempre no texto ao lado (por isso `aria-hidden`).
 */
export default function CenaSinal({
  cena,
  nivel,
  ms,
  sutil,
  className,
}: {
  cena: CenaDoSinal;
  nivel?: () => number;
  /** Em quanto tempo ela se forma; o padrão é o da troca de tela. */
  ms?: number;
  /** Quem manda na tela é o texto ao lado (legenda, conversa): a cena fica pequena e discreta. */
  sutil?: boolean;
  className?: string;
}) {
  const lugar = useRef<HTMLDivElement>(null);
  const quem = useRef(Symbol('cena'));
  const parada = useSyncExternalStore(assinarFaltaDePalco, semPalco);
  const chave = JSON.stringify(cena);
  useEffect(() => {
    if (lugar.current)
      pedirCena(quem.current, { cena: JSON.parse(chave) as CenaDoSinal, lugar: lugar.current, nivel, ms, sutil });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `ms` só vale para a cena que está chegando
  }, [chave, nivel, sutil]);
  useEffect(() => {
    const eu = quem.current;
    return () => largarCena(eu);
  }, []);
  /* Qual desenho está formado aqui: o palco é um canvas só, e sem isto nenhum teste saberia. */
  const formado = cena.tipo === 'desenho' ? cena.nome : cena.tipo === 'duo' ? cena.objeto?.nome : undefined;
  return (
    <div
      ref={lugar}
      data-cena-sinal
      data-desenho={formado}
      aria-hidden="true"
      className={className ? `s-cena ${className}` : 's-cena'}
    >
      {parada && <CenaParada cena={cena} />}
    </div>
  );
}
