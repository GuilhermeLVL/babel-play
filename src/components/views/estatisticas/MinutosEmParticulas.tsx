import React from 'react';

import { numero, t } from '../../../lib/i18n';
import CenaSinal from '../../sinal/CenaSinal';

/** Os minutos em colunas de partículas (Progresso, desenho do Sinal). O gráfico de sempre continua embaixo, para a impressão
 *  e para o leitor de tela; aqui só se vê, com o valor de cada dia ao apontar. */
export default function MinutosEmParticulas({
  dados,
  meta,
}: {
  dados: { rotulo: string; min: number }[];
  meta: number;
}) {
  const teto = Math.max(meta, ...dados.map((d) => d.min));
  const cada = Math.ceil(dados.length / 7);
  return (
    <div className="s-grafico" aria-hidden="true">
      <span className="s-eixo-y">
        <i style={{ top: `${(1 - meta / teto) * 100}%` }}>{t('meta {n}', { n: numero(meta) })}</i>
        <i style={{ top: '100%' }}>0</i>
      </span>
      <div className="s-area">
        <CenaSinal
          className="s-cena-do-grafico"
          cena={{ tipo: 'colunas', valores: dados.map((d) => d.min), meta, sel: dados.length - 1 }}
        />
        <div className="s-colunas">
          {dados.map((d) => (
            <span key={d.rotulo} title={`${d.rotulo}: ${t('{n} min', { n: numero(d.min) })}`} />
          ))}
        </div>
      </div>
      <span className="s-eixo-x">
        {dados.map((d, i) =>
          (dados.length - 1 - i) % cada ? null : (
            <i key={d.rotulo} style={{ left: `${((i + 0.5) / dados.length) * 100}%` }}>
              {i === dados.length - 1 ? t('Hoje') : d.rotulo.replace(/^.*· |^sem\. /, '')}
            </i>
          ),
        )}
      </span>
    </div>
  );
}
