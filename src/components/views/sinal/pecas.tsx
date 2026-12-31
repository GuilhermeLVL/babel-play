import '../../../styles/sinalTelas.css';

import React, { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import { t } from '../../../lib/i18n';
import { abrirPeca } from '../../../lib/movimento/superficie';
import { useTextoEmVista } from '../../../lib/movimento/useEntradaDaPagina';
import type { CenaDoSinal } from '../../../lib/sinal/cenas';
import CenaSinal from '../../sinal/CenaSinal';

/**
 * AS PEÇAS DAS TELAS DO SINAL (openspec `visual-sinal`), portadas do protótipo "Frasy Sinal": a tela que cabe inteira na
 * janela, a barra de cima, o seletor preto e branco, os filtros em contorno, a vitrine (palco à esquerda, opções à direita),
 * as páginas e o painel que abre ao lado do botão. Toda tela do app se monta com elas; nenhuma traz o desenho de antes.
 */

export interface Opcao<T extends string> {
  id: T;
  rotulo: ReactNode;
  /** Contagem miúda ao lado do rótulo. */
  n?: number;
  desligada?: boolean;
}
interface Escolha<T extends string> {
  opcoes: readonly Opcao<T>[];
  valor: T | null;
  aoTrocar: (id: T) => void;
  rotulo: string;
  classe?: string;
}

function Botoes<T extends string>({ opcoes, valor, aoTrocar, rotulo, classe }: Escolha<T>) {
  return (
    <div className={classe} role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === valor}
          disabled={o.desligada}
          data-op={o.id}
          onClick={() => aoTrocar(o.id)}
        >
          {o.rotulo}
          {o.n !== undefined && <small>{o.n}</small>}
        </button>
      ))}
    </div>
  );
}
/** O seletor cheio (Hoje | Palavras). */
export const Seg = <T extends string>(p: Escolha<T>) => <Botoes {...p} classe={`st-seg ${p.classe ?? ''}`.trim()} />;
/** Os filtros em contorno, numa linha só. */
export const Filtros = <T extends string>(p: Escolha<T>) => (
  <Botoes {...p} classe={`st-chs ${p.classe ?? ''}`.trim()} />
);

/** A barra fina de sempre. */
export const Fio = ({ fracao, rotulo }: { fracao: number; rotulo: string }) => (
  <span
    className="st-fio"
    role="progressbar"
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.round(fracao * 100)}
    aria-label={rotulo}
    style={{ '--f': `${Math.round(Math.max(0, Math.min(1, fracao)) * 100)}%` } as React.CSSProperties}
  />
);

/** A tela inteira: ocupa a janela sem rolar (só as listas de dentro rolam). */
export function TelaSinal({
  nome,
  barra,
  children,
  ...resto
}: { nome: string; barra?: ReactNode; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...resto} className={`st st-${nome} ${resto.className ?? ''}`.trim()} data-tela-sinal={nome}>
      {barra && <div className="st-bar">{barra}</div>}
      {children}
    </div>
  );
}

/** Palco à esquerda (a cena e do que se trata), opções à direita: a mesma forma em Palavras, Jogar, Gravações e Livros. */
export function VitrineSinal({
  cena,
  palco,
  sobre,
  rotulo,
  quem,
  children,
}: {
  cena: CenaDoSinal | null;
  /** O que não é partícula no palco, no lugar da cena (a amostra de uma peça). */
  palco?: ReactNode;
  sobre: ReactNode;
  rotulo: string;
  /** De quem é o texto do palco: quando muda, o texto troca com um esmaecer. */
  quem?: string;
  children: ReactNode;
}) {
  const texto = useTextoEmVista<HTMLDivElement>(quem);
  return (
    <div className="st-vit">
      <aside className="st-vp" aria-label={rotulo}>
        {cena ? <CenaSinal className="st-vs" cena={cena} /> : <div className="st-vs">{palco}</div>}
        <div ref={texto} className="st-vi">
          {sobre}
        </div>
      </aside>
      <div className="st-vl">{children}</div>
    </div>
  );
}

const Seta = ({ para }: { para: 'antes' | 'depois' }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
    <path d={para === 'antes' ? 'M14.5 5.5 8 12l6.5 6.5' : 'M9.5 5.5 16 12l-6.5 6.5'} />
  </svg>
);
export function VoltarSinal({ rotulo = t('Voltar'), aoClicar }: { rotulo?: string; aoClicar: () => void }) {
  return (
    <button type="button" className="st-b o st-vb" onClick={aoClicar}>
      <Seta para="antes" />
      {rotulo}
    </button>
  );
}

/** As páginas de uma grade: a grade nunca rola no computador, vira a página. */
export function Paginas({ pagina, total, aoIr }: { pagina: number; total: number; aoIr: (p: number) => void }) {
  if (total < 2) return null;
  return (
    <nav className="st-pgn" aria-label={t('Páginas')}>
      <button type="button" aria-label={t('Página anterior')} disabled={pagina <= 0} onClick={() => aoIr(pagina - 1)}>
        <Seta para="antes" />
      </button>
      <span>{t('{n} de {total}', { n: pagina + 1, total })}</span>
      <button
        type="button"
        aria-label={t('Próxima página')}
        disabled={pagina >= total - 1}
        onClick={() => aoIr(pagina + 1)}
      >
        <Seta para="depois" />
      </button>
    </nav>
  );
}

/**
 * Quantas peças cabem na grade sem rolar, pela medida real dela. `alto`: a altura de uma linha, ou uma conta a partir da
 * largura da coluna. No celular a lista rola, e a página tem um tamanho fixo.
 */
export function useQuantasCabem(
  colunas: (largura: number) => number,
  alto: (coluna: number) => number,
  vao: number,
  linhas: [min: number, max: number] = [1, 9],
  naMao = 12,
) {
  const [lugar, setLugar] = useState<HTMLElement | null>(null);
  const [grade, setGrade] = useState({ colunas: 3, linhas: 2 });
  const contas = useRef({ colunas, alto });
  contas.current = { colunas, alto };
  const [min, max] = linhas;
  useLayoutEffect(() => {
    if (!lugar || typeof ResizeObserver === 'undefined') return;
    const medir = () => {
      const w = lugar.clientWidth;
      const h = lugar.clientHeight;
      if (!w || !h) return;
      const c = contas.current.colunas(w);
      const l = Math.max(min, Math.min(max, Math.floor((h + vao) / (contas.current.alto((w + vao) / c - vao) + vao))));
      setGrade((g) => (g.colunas === c && g.linhas === l ? g : { colunas: c, linhas: l }));
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(lugar);
    return () => ro.disconnect();
  }, [lugar, vao, min, max]);
  const estreita = useJanelaEstreita();
  return { setLugar, ...grade, porPagina: estreita ? naMao : grade.colunas * grade.linhas };
}

const ESTREITA = '(max-width: 959px)';
/** A janela em que a vitrine empilha (celular e metade de tela). */
export function useJanelaEstreita(): boolean {
  const [estreita, setEstreita] = useState(() => !!globalThis.matchMedia?.(ESTREITA).matches);
  useEffect(() => {
    const m = globalThis.matchMedia?.(ESTREITA);
    if (!m) return;
    const f = () => setEstreita(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return estreita;
}

/**
 * O PAINEL AO LADO DO BOTÃO: o que o protótipo tira da tela e deixa a um toque ("Mais opções", "Ajustes", "Próximos dias").
 * Fecha com Esc, clicando fora ou ao escolher um item (`data-fecha`).
 */
export function Painel({
  rotulo,
  classe = 'st-lk',
  nome,
  children,
}: {
  rotulo: ReactNode;
  classe?: string;
  nome?: string;
  children: ReactNode | ((fechar: () => void) => ReactNode);
}) {
  const [aberto, setAberto] = useState(false);
  const gatilho = useRef<HTMLButtonElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const id = useId();
  const fechar = () => {
    setAberto(false);
    gatilho.current?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    if (!aberto) return;
    const g = gatilho.current;
    const c = caixa.current;
    if (!g || !c) return;
    const por = () => {
      const r = g.getBoundingClientRect();
      const larg = c.offsetWidth;
      const alt = c.offsetHeight;
      const M = 12;
      c.style.left = `${Math.max(M, Math.min(r.left, innerWidth - larg - M))}px`;
      const embaixo = r.bottom + 8;
      /* No celular a navegação mora no pé da janela e passa na frente: o painel para antes dela. */
      const nav = document.querySelector('.s-nav')?.getBoundingClientRect();
      const chao = nav && nav.top > innerHeight / 2 ? nav.top : innerHeight;
      c.style.maxHeight = `${chao - 2 * M}px`;
      const emCima = Math.min(r.top - alt - 8, chao - alt - M);
      c.style.top = `${embaixo + alt + M <= chao ? embaixo : Math.max(M, emCima)}px`;
    };
    por();
    const fecharPeca = abrirPeca(c, { jeito: 'menu', chave: g, origem: g });
    c.querySelector<HTMLElement>('button,input,select,[tabindex]')?.focus({ preventScroll: true });
    const fora = (e: PointerEvent) => {
      const a = e.target as Node;
      /* o que abriu por cima (o catálogo de conteúdo, um diálogo) não é "fora" */
      if ((a as Element).closest?.('dialog, [role="dialog"]')) return;
      if (!c.contains(a) && !g.contains(a)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      e.stopPropagation();
      fechar();
    };
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(por);
    ro?.observe(c);
    addEventListener('pointerdown', fora, true);
    addEventListener('keydown', tecla, true);
    addEventListener('resize', por);
    return () => {
      fecharPeca();
      ro?.disconnect();
      removeEventListener('pointerdown', fora, true);
      removeEventListener('keydown', tecla, true);
      removeEventListener('resize', por);
    };
  }, [aberto]);
  return (
    <>
      <button
        ref={gatilho}
        type="button"
        className={classe}
        aria-expanded={aberto}
        aria-haspopup="true"
        aria-controls={aberto ? id : undefined}
        data-testid={nome}
        onClick={() => setAberto((a) => !a)}
      >
        {rotulo}
      </button>
      {aberto && (
        <div
          ref={caixa}
          id={id}
          className="st-fo"
          onClick={(e) => (e.target as HTMLElement).closest('[data-fecha]') && setAberto(false)}
        >
          {typeof children === 'function' ? children(fechar) : children}
        </div>
      )}
    </>
  );
}
/** Uma ação dentro do painel. */
export function Item({
  children,
  detalhe,
  aoClicar,
  perigo,
  desligado,
  nome,
}: {
  children: ReactNode;
  detalhe?: ReactNode;
  aoClicar: () => void;
  perigo?: boolean;
  desligado?: boolean;
  nome?: string;
}) {
  return (
    <button
      type="button"
      data-fecha=""
      data-testid={nome}
      className={`st-item${perigo ? ' perigo' : ''}`}
      disabled={desligado}
      onClick={aoClicar}
    >
      <span>{children}</span>
      {detalhe && <small>{detalhe}</small>}
    </button>
  );
}

/** Os números grandes de uma tela ("150 min em 14 dias"). */
export function Numeros({ itens }: { itens: readonly (readonly [ReactNode, ReactNode] | false | null | undefined)[] }) {
  return (
    <dl className="st-nm">
      {itens.map(
        (x, i) =>
          x && (
            <div key={i}>
              <dt>{x[1]}</dt>
              <dd>{x[0]}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

/** O sinal de mais dos botões do Sinal. */
export const Mais = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
