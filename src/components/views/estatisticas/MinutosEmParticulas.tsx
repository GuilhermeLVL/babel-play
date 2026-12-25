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
  const dizer = (i: number) => `${dados[i].rotulo}: ${t('{n} min', { n: numero(dados[i].min) })}`;
  const ir = (i: number) => aoEscolher(Math.max(0, Math.min(dados.length - 1, i)));
  const apontar = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    ir(Math.floor(((e.clientX - r.left) / r.width) * dados.length));
  };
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
        {/* Um controle só para todos os dias: arrastar o dedo passa por eles, e no celular nenhuma coluna vira um alvo fino. */}
        <div
          className="s-colunas"
          role="slider"
          tabIndex={0}
          aria-label={t('Dia')}
          aria-valuemin={1}
          aria-valuemax={dados.length}
          aria-valuenow={sel + 1}
          aria-valuetext={dizer(sel)}
          title={dizer(sel)}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            apontar(e);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) apontar(e);
          }}
          onKeyDown={(e) => {
            const para = { ArrowLeft: sel - 1, ArrowRight: sel + 1, Home: 0, End: dados.length - 1 }[e.key];
            if (para === undefined) return;
            e.preventDefault();
            ir(para);
          }}
        >
          {dados.map((d, i) => (
            <span key={d.rotulo} data-sel={i === sel || undefined} />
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
