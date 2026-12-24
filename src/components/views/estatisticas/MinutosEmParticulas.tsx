import React from 'react';

import { numero, t } from '../../../lib/i18n';
import CenaSinal from '../../sinal/CenaSinal';

/** Os minutos em colunas de partículas (Progresso, desenho do Sinal): tocar numa coluna mostra aquele dia no pé da tela. */
export default function MinutosEmParticulas({
  dados,
  meta,
  sel,
  aoEscolher,
}: {
  dados: { rotulo: string; min: number }[];
  meta: number;
  sel: number;
  aoEscolher: (i: number) => void;
}) {
  const teto = Math.max(meta, ...dados.map((d) => d.min));
  const cada = Math.ceil(dados.length / 7);
  return (
    <div className="s-grafico">
      <span className="s-eixo-y" aria-hidden="true">
        <i style={{ top: `${(1 - meta / teto) * 100}%` }}>{t('meta {n}', { n: numero(meta) })}</i>
        <i style={{ top: '100%' }}>0</i>
      </span>
      <div className="s-area">
        <CenaSinal
          className="s-cena-do-grafico"
          cena={{ tipo: 'colunas', valores: dados.map((d) => d.min), meta, sel }}
        />
        <div className="s-colunas">
          {dados.map((d, i) => (
            <button
              key={d.rotulo}
              type="button"
              aria-pressed={i === sel}
              aria-label={`${d.rotulo}: ${t('{n} min', { n: numero(d.min) })}`}
              title={`${d.rotulo}: ${t('{n} min', { n: numero(d.min) })}`}
              onClick={() => aoEscolher(i)}
            />
          ))}
        </div>
      </div>
      <span className="s-eixo-x" aria-hidden="true">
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
