import React, { useEffect, useState } from 'react';

import { fetchDeck } from '../../../data/api';
import type { VocabCard } from '../../../types';
import CenaSinal from '../../sinal/CenaSinal';
import { borraoDoCartao } from './CenaDaRodada';

/** Palavra comprida demais vira um borrão de pontos: acima disto, a cena mostra outra. */
const CABE = 12;

/**
 * A PALAVRA QUE ESTÁ PARA SAIR DA MEMÓRIA, em partículas, no alto de Cartões (protótipo "Frasy Sinal"). Enquanto o caderno
 * não chega, o número do dia; em dia, o troféu. É enfeite do que o título logo abaixo já diz.
 */
export default function CenaDosCartoes({
  hoje,
  total,
  className = 's-cena-dos-cartoes',
}: {
  hoje: number;
  total: number;
  className?: string;
}) {
  const [palavra, setPalavra] = useState<VocabCard | null>(null);
  useEffect(() => {
    if (!hoje) return;
    let vivo = true;
    void fetchDeck()
      .then((cartoes) => {
        if (!vivo) return;
        const daVez = cartoes
          .filter((c) => c.word.length <= CABE)
          .sort((a, b) => (a.dueAtMs ?? 9e15) - (b.dueAtMs ?? 9e15))[0];
        setPalavra(daVez ?? null);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [hoje]);
  if (!total) return <CenaSinal className={className} cena={{ tipo: 'objeto', nome: 'fone', momento: 'vazio' }} />;
  if (!hoje) return <CenaSinal className={className} cena={{ tipo: 'objeto', nome: 'trofeu' }} />;
  return (
    <CenaSinal
      className={className}
      cena={{
        tipo: 'texto',
        texto: palavra?.word ?? String(hoje),
        borrao: palavra ? borraoDoCartao(palavra) : 0,
      }}
    />
  );
}
