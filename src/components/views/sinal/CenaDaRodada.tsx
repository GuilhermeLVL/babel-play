import React from 'react';

import { chanceDeLembrar } from '../../../core/learning/estadoDoCartao';
import { cabeNoPalco } from '../../../lib/sinal/cenas';
import type { VocabCard } from '../../../types';
import CenaSinal from '../../sinal/CenaSinal';

/** O quanto a palavra aparece desfeita: a chance real de lembrar, pela curva do FSRS. A que nunca foi vista, um pouco. */
export const borraoDoCartao = (c: VocabCard): number => {
  const chance = chanceDeLembrar(c);
  return chance === null ? 0.45 : Math.min(1, 1 - chance);
};

/**
 * A PALAVRA DA RODADA EM PARTÍCULAS (protótipo "Frasy Sinal"): na frente, a palavra, tão desfeita quanto está perto de sumir da
 * memória; no verso, a tradução, nítida e na cor da pessoa. `escondida`: o formato pede a palavra como resposta, e o palco
 * não pode entregá-la antes da hora.
 */
export default function CenaDaRodada({
  cartao,
  verso,
  escondida,
  className = 's-cena-da-rodada',
}: {
  cartao: VocabCard;
  verso: boolean;
  escondida: boolean;
  className?: string;
}) {
  const texto = verso && !escondida ? cartao.translation : cartao.word;
  if (escondida && !verso) return <CenaSinal className={className} cena={{ tipo: 'forma', nome: 'anel' }} />;
  if (!cabeNoPalco(texto)) return null;
  return (
    <CenaSinal
      className={`${className} s-escreve`}
      cena={{ tipo: 'texto', texto, destaque: verso, borrao: verso ? 0 : borraoDoCartao(cartao) }}
    />
  );
}
