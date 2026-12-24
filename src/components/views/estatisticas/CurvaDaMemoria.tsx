import React, { useMemo, useRef, useState } from 'react';

import {
  diaDoLugar,
  HORIZONTE_DIAS,
  lugarDoDia,
  melhorRitmo,
  REVISOES_NO_MAXIMO,
  simularMemoria,
} from '../../../core/learning/curvaDaMemoria';
import { chanceDeLembrar } from '../../../core/learning/estadoDoCartao';
import { numeroCom, t, tp } from '../../../lib/i18n';
import type { VocabCard } from '../../../types';
import CenaSinal from '../../sinal/CenaSinal';

const MARCAS = [0, 1, 3, 7, 14, 21, 30];
/** Quantas palavras a pessoa pode escolher aqui: as que estão mais perto de sumir. */
const PALAVRAS = 6;

const porcento = (v: number) => `${Math.round(v * 100)}%`;
const emDias = (d: number) =>
  d < 1
    ? tp(Math.max(1, Math.round(d * 24)), '{n} hora', '{n} horas')
    : d < 10
      ? t('{n} dias', { n: numeroCom(d, { maximumFractionDigits: 1 }) })
      : d < 60
        ? tp(Math.round(d), '{n} dia', '{n} dias')
        : d < 365
          ? tp(Math.round(d / 30), '{n} mês', '{n} meses')
          : t('mais de um ano');
/** Quando uma revisão cai, do jeito que se diz. */
const quando = (d: number) => (d < 0.4 ? t('hoje') : d < 1.5 ? t('amanhã') : emDias(Math.round(d)));

/**
 * A CURVA DA MEMÓRIA (Progresso, desenho do Sinal; protótipo "Frasy Sinal"): a pessoa escolhe uma palavra dela, arrasta os
 * dias de revisão e vê a chance de lembrar mudar. A conta é a que agenda as revisões de verdade; nada aqui muda a agenda.
 */
export default function CurvaDaMemoria({ cartoes }: { cartoes: VocabCard[] }) {
  const [agora] = useState(() => Date.now());
  const palavras = useMemo(
    () =>
      cartoes
        .filter((c) => c.inDeck)
        .map((c) => ({ c, chance: chanceDeLembrar(c, agora) }))
        .sort((a, b) => (a.chance ?? 2) - (b.chance ?? 2))
        .slice(0, PALAVRAS)
        .map((x) => x.c),
    [cartoes, agora],
  );
  const [qual, setQual] = useState<string | null>(null);
  const palavra = palavras.find((c) => c.id === qual) ?? palavras[0];
  const memoria = useMemo(
    () => ({
      stability: palavra?.fsrsStability || palavra?.stability,
      difficulty: palavra?.fsrsDifficulty,
      lastReview: palavra?.lastReview,
    }),
    [palavra],
  );
  const [mexidas, setMexidas] = useState<number[] | null>(null);
  const revisoes = useMemo(() => mexidas ?? melhorRitmo(memoria, agora), [mexidas, memoria, agora]);
  const curva = useMemo(() => simularMemoria(memoria, revisoes, agora), [memoria, revisoes, agora]);
  const area = useRef<HTMLDivElement>(null);
  const arrastando = useRef<number | null>(null);

  if (!palavra)
    return (
      <div className="q-secao">
        <header>
          <div>
            <h2>{t('Memória')}</h2>
            <p>{t('Guarde uma palavra e a curva dela aparece aqui.')}</p>
          </div>
        </header>
      </div>
    );

  const ajustar = (i: number, dia: number) =>
    setMexidas(revisoes.map((d, k) => (k === i ? Math.min(HORIZONTE_DIAS, Math.max(0.1, dia)) : d)));
  const tirar = (i: number) => setMexidas(revisoes.filter((_, k) => k !== i));
  const juntar = (dia: number) => {
    if (revisoes.length < REVISOES_NO_MAXIMO) setMexidas([...revisoes, dia]);
  };
  const diaEm = (x: number) => {
    const r = area.current!.getBoundingClientRect();
    return diaDoLugar((x - r.left) / r.width);
  };
  /** Mais uma: no meio do maior vão que sobrou. */
  const maisUma = () => {
    const pontos = [0, ...[...revisoes].sort((a, b) => a - b), HORIZONTE_DIAS];
    let melhor = 1;
    for (let i = 1; i < pontos.length; i++)
      if (
        lugarDoDia(pontos[i]) - lugarDoDia(pontos[i - 1]) >
        lugarDoDia(pontos[melhor]) - lugarDoDia(pontos[melhor - 1])
      )
        melhor = i;
    juntar((pontos[melhor] + pontos[melhor - 1]) / 2);
  };
  const primeira = Math.min(...revisoes, Infinity);

  return (
    <div className="s-memoria" data-testid="curva-da-memoria">
      <div className="s-grafico">
        <span className="s-eixo-y" aria-hidden="true">
          <i style={{ top: 0 }}>100%</i>
          <i style={{ top: '50%' }}>50%</i>
          <i style={{ top: '100%' }}>0%</i>
        </span>
        <div
          ref={area}
          className="s-area"
          onClick={(e) => {
            if (e.target === e.currentTarget || (e.target as Element).hasAttribute('data-cena-sinal'))
              juntar(Math.max(0.1, diaEm(e.clientX)));
          }}
        >
          <CenaSinal
            className="s-cena-do-grafico"
            cena={{
              tipo: 'memoria',
              linha: curva.linha,
              com: curva.com,
              sem: curva.sem,
              salto: Number.isFinite(primeira) ? lugarDoDia(primeira) : 2,
            }}
          />
          {/* A mesma curva em linha, para quem não tem as partículas e para a impressão. */}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="s-reserva" aria-hidden="true">
            <polyline points={curva.sem.map((r, i) => `${i / 4},${100 - r * 100}`).join(' ')} className="sem" />
            <polyline points={curva.linha.map(([x, r]) => `${x * 100},${100 - r * 100}`).join(' ')} className="com" />
          </svg>
          {revisoes.map((d, i) => (
            <button
              key={i}
              type="button"
              role="slider"
              className="s-alca"
              style={{ left: `${lugarDoDia(d) * 100}%` }}
              aria-label={t('Revisão {n}', { n: i + 1 })}
              aria-valuemin={0}
              aria-valuemax={HORIZONTE_DIAS}
              aria-valuenow={Math.round(d)}
              aria-valuetext={quando(d)}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                arrastando.current = i;
              }}
              onPointerMove={(e) => {
                if (arrastando.current === i) ajustar(i, diaEm(e.clientX));
              }}
              onPointerUp={() => {
                arrastando.current = null;
              }}
              onPointerCancel={() => {
                arrastando.current = null;
              }}
              onDoubleClick={() => tirar(i)}
              onKeyDown={(e) => {
                const passo = e.shiftKey ? 3 : 1;
                if (e.key === 'ArrowRight' || e.key === 'ArrowUp') ajustar(i, d + passo);
                else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') ajustar(i, d - passo);
                else if (e.key === 'Delete' || e.key === 'Backspace') tirar(i);
                else return;
                e.preventDefault();
              }}
            >
              <span aria-hidden="true">{quando(d)}</span>
            </button>
          ))}
        </div>
        <span className="s-eixo-x" aria-hidden="true">
          {MARCAS.map((d) => (
            <i key={d} style={{ left: `${lugarDoDia(d) * 100}%` }} data-dia={d}>
              {d === 0 ? t('Hoje') : d === 30 ? t('{n} dias', { n: 30 }) : d}
            </i>
          ))}
        </span>
      </div>
      <div className="s-memoria-pe">
        <div>
          <h2 aria-live="polite">
            {t('Daqui a {n} dias,', { n: HORIZONTE_DIAS })} <b>{porcento(curva.noFim)}</b> {t('de chance de lembrar.')}
          </h2>
          <dl className="s-numeros">
            <div>
              <dd>{revisoes.length}</dd>
              <dt>{t('revisões')}</dt>
            </div>
            <div>
              <dd>{porcento(curva.semRevisar)}</dd>
              <dt>{t('sem revisar')}</dt>
            </div>
            <div>
              <dd>{emDias(curva.diasAteMetade)}</dd>
              <dt>{t('para cair à metade')}</dt>
            </div>
          </dl>
        </div>
        <div>
          <div className="q-abas s-solta" role="group" aria-label={t('Palavra')}>
            {palavras.map((c) => (
              <button
                key={c.id}
                type="button"
                className="q-aba"
                lang={c.srcLang || undefined}
                aria-pressed={c.id === palavra.id}
                onClick={() => {
                  setQual(c.id);
                  setMexidas(null);
                }}
              >
                {c.word}
              </button>
            ))}
          </div>
          <div className="s-vitrine-acoes">
            <button type="button" className="q-ctl pri" onClick={() => setMexidas(null)}>
              {t('Melhor ritmo')}
            </button>
            <button type="button" className="q-ctl" disabled={revisoes.length >= REVISOES_NO_MAXIMO} onClick={maisUma}>
              {t('Mais uma revisão')}
            </button>
            <button type="button" className="q-ctl" disabled={!revisoes.length} onClick={() => setMexidas([])}>
              {t('Limpar')}
            </button>
          </div>
          <p className="s-nota">
            {t(
              'Arraste um ponto para mudar o dia; toque no gráfico para pôr outra revisão, ou duas vezes num ponto para tirar.',
            )}{' '}
            {palavra.lastReview
              ? t('É uma simulação com a mesma conta que agenda as suas revisões. A agenda não muda.')
              : t('Esta palavra ainda não foi revisada: a curva supõe a primeira revisão hoje. A agenda não muda.')}
          </p>
        </div>
      </div>
    </div>
  );
}
