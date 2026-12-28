import React, { useEffect, useRef, useState } from 'react';

import { polido, reduz } from '../polimento/base';
import { TEMPO } from './tempos';

/**
 * UM TEXTO QUE TROCA NO LUGAR (a frase do Início): o de antes sobe e some enquanto o novo chega de baixo. Antes o novo entrava
 * e o velho sumia de uma vez, com um buraco entre os dois. O velho é só desenho: quem lê com leitor de tela ouve o novo.
 */
export default function TextoQueTroca({ texto }: { texto: string }) {
  const [saindo, setSaindo] = useState<string | null>(null);
  const [agora, setAgora] = useState(texto);
  const relogio = useRef(0);
  /* No render, e não num efeito: a troca e a saída do velho têm de cair no mesmo quadro. */
  if (agora !== texto) {
    setAgora(texto);
    setSaindo(polido() && !reduz() ? agora : null);
  }
  useEffect(() => {
    if (saindo === null) return;
    relogio.current = window.setTimeout(() => setSaindo(null), TEMPO.curto);
    return () => window.clearTimeout(relogio.current);
  }, [saindo]);
  return (
    <span className="mv-troca">
      {saindo !== null && (
        <span key={`-${saindo}`} className="mv-troca-sai" aria-hidden="true">
          {saindo}
        </span>
      )}
      <span key={agora} className="mv-troca-entra">
        {agora}
      </span>
    </span>
  );
}
