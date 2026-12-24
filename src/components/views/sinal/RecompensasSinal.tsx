import React, { type ReactNode, useEffect, useState } from 'react';

import type { MinigameId } from '../../../core/minigames/types';
import { numero, t } from '../../../lib/i18n';
import type { CenaDoSinal } from '../../../lib/sinal/cenas';
import DesenhoSinal from '../../sinal/DesenhoSinal';
import { Filtros, type Opcao, Paginas, useQuantasCabem, VitrineSinal } from './pecas';

/** Uma linha da estante: conquista, jogo da maestria ou peça da loja. */
export interface Premio {
  id: string;
  nome: string;
  /** Uma linha: o que é, ou quanto falta. */
  linha: ReactNode;
  /** 0 a 1; ausente = sem barra. */
  fracao?: number;
  /** Já é seu / já foi feita. */
  pronto?: boolean;
  /** O desenho do jogo no cartão. */
  jogo?: MinigameId;
}

/** A barra fina de sempre. */
export const Fio = ({ fracao, rotulo }: { fracao: number; rotulo?: string }) => (
  <span
    className="st-fio"
    {...(rotulo
      ? {
          role: 'progressbar',
          'aria-valuemin': 0,
          'aria-valuemax': 100,
          'aria-valuenow': Math.round(fracao * 100),
          'aria-label': rotulo,
        }
      : { 'aria-hidden': true })}
    style={{ '--f': `${Math.round(Math.max(0, Math.min(1, fracao)) * 100)}%` } as React.CSSProperties}
  />
);

/**
 * A ESTANTE DE RECOMPENSAS no desenho do Sinal: conquistas, maestria e loja são a mesma tela (a vitrine do protótipo): à esquerda
 * o que está em vista, com o que falta e a ação; à direita os filtros e os cartões em páginas.
 */
export function EstanteSinal<T extends string>({
  rotulo,
  premios,
  filtros,
  filtro,
  aoFiltrar,
  cena,
  palco,
  sobre,
  vazio,
  topo,
  nome,
}: {
  rotulo: string;
  premios: readonly Premio[];
  filtros?: readonly Opcao<T>[];
  filtro?: T;
  aoFiltrar?: (f: T) => void;
  cena: (id: string) => CenaDoSinal | null;
  /** O que não é partícula no palco (a amostra de uma peça da loja). */
  palco?: (id: string) => ReactNode;
  sobre: (id: string) => ReactNode;
  vazio: string;
  topo?: ReactNode;
  nome: string;
}) {
  const [vista, setVista] = useState<string | null>(null);
  const [pagina, setPagina] = useState(0);
  useEffect(() => setPagina(0), [filtro]);
  const comDesenho = premios.some((p) => p.jogo);
  const { setLugar, colunas, linhas, porPagina } = useQuantasCabem(
    (w) => (w < 560 ? 2 : 3),
    () => (comDesenho ? 176 : 128),
    12,
    [2, 5],
    40,
  );
  const paginas = Math.max(1, Math.ceil(premios.length / porPagina));
  const p = Math.min(pagina, paginas - 1);
  const daPagina = premios.slice(p * porPagina, (p + 1) * porPagina);
  const x = premios.find((y) => y.id === vista) ?? daPagina[0];
  return (
    <VitrineSinal
      rotulo={rotulo}
      cena={x ? cena(x.id) : null}
      palco={x && palco?.(x.id)}
      sobre={x ? sobre(x.id) : <p className="st-hj">{vazio}</p>}
    >
      {topo}
      {filtros && filtro !== undefined && aoFiltrar && (
        <Filtros<T> rotulo={rotulo} valor={filtro} opcoes={filtros} aoTrocar={aoFiltrar} />
      )}
      <ul
        ref={setLugar}
        className={comDesenho ? 'st-hl st-grade st-premios' : 'st-hl st-grade st-premios so-texto'}
        style={{ '--k': colunas, '--l': linhas } as React.CSSProperties}
        data-testid={nome}
      >
        {daPagina.map((y) => (
          <li key={y.id}>
            <button
              type="button"
              data-premio={y.id}
              data-pronto={y.pronto ? '' : undefined}
              aria-pressed={x?.id === y.id}
              onClick={() => setVista(y.id)}
            >
              {y.jogo && <DesenhoSinal nome={y.jogo} />}
              <b>{y.nome}</b>
              <small>{y.linha}</small>
              {y.fracao !== undefined && <Fio fracao={y.fracao} />}
            </button>
          </li>
        ))}
        {!daPagina.length && <li className="st-vz">{vazio}</li>}
      </ul>
      <Paginas pagina={p} total={paginas} aoIr={setPagina} />
    </VitrineSinal>
  );
}

/** O que falta e o que rende, em frases curtas. */
export const linhaDeGanho = (seeds: number, xp: number): string =>
  [seeds > 0 && t('+{n} Seeds', { n: numero(seeds) }), xp > 0 && t('+{n} XP', { n: numero(xp) })]
    .filter(Boolean)
    .join('\u00a0 · \u00a0');

/** Um prêmio da trilha da temporada. */
export interface PremioDaTrilha {
  rotulo: string;
  estado: 'longe' | 'resgatar' | 'resgatado' | 'assinatura';
  aoTocar: (el: HTMLElement) => void;
  id: string;
}

/** A TEMPORADA: o nível num anel de partículas e os degraus em linhas, dez por vez. */
export function TemporadaSinal({
  titulo,
  periodo,
  nota,
  nivel,
  total,
  fracao,
  rotuloDaBarra,
  degraus,
  assinante,
  convite,
}: {
  titulo: string;
  periodo: string;
  nota?: string;
  nivel: number;
  total: number;
  fracao: number;
  rotuloDaBarra: string;
  degraus: readonly { n: number; gratis?: PremioDaTrilha; assinante?: PremioDaTrilha }[];
  assinante: boolean;
  /** O convite para a assinatura, quando cabe. */
  convite?: ReactNode;
}) {
  const [faixa, setFaixa] = useState(() => Math.min(2, Math.floor(Math.max(0, nivel - 1) / 10)));
  const premio = (p: PremioDaTrilha | undefined) =>
    p ? (
      <button
        type="button"
        data-px-premio={p.id}
        data-rotulo={p.rotulo}
        data-estado={p.estado}
        onClick={(e) => p.aoTocar(e.currentTarget)}
      >
        {p.rotulo}
        <small>
          {p.estado === 'resgatado'
            ? t('resgatado')
            : p.estado === 'resgatar'
              ? t('resgatar')
              : ''}
        </small>
      </button>
    ) : (
      <span />
    );
  return (
    <VitrineSinal
      rotulo={t('Temporada')}
      cena={{ tipo: 'medida', fracao, texto: String(nivel) }}
      sobre={
        <div data-testid="temporada">
          <h2>{titulo}</h2>
          <p className="st-mt" data-testid="nivel-da-temporada">
            {t('Nível {n} de {total}', { n: nivel, total })}
          </p>
          <Fio fracao={fracao} rotulo={rotuloDaBarra} />
          {nota && <p className="st-hj">{nota}</p>}
          <p className="st-hj" data-testid="faixa-da-temporada">
            {periodo}
          </p>
          {convite}
        </div>
      }
    >
      <Filtros<string>
        rotulo={t('Ir para os níveis')}
        valor={String(faixa)}
        opcoes={[0, 1, 2].map((i) => ({ id: String(i), rotulo: `${i * 10 + 1} a ${i * 10 + 10}` }))}
        aoTrocar={(f) => setFaixa(Number(f))}
      />
      <div className="st-trilha">
        <div className="st-trilha-topo">
          <span>{t('Nível')}</span>
          <span>{t('Estudando')}</span>
          <span>{assinante ? t('Na sua assinatura') : t('Com a assinatura')}</span>
        </div>
        {degraus.slice(faixa * 10, faixa * 10 + 10).map((d) => (
          <div key={d.n} className="st-degrau" data-nivel={d.n} data-feito={d.n <= nivel ? '' : undefined}>
            <b>{d.n}</b>
            {premio(d.gratis)}
            {premio(d.assinante)}
          </div>
        ))}
      </div>
    </VitrineSinal>
  );
}
