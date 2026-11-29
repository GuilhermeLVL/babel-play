import { Copy, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { falaCombina } from '../../../../core/legendas/legendaEstudo';
import { t, tp } from '../../../../lib/i18n';
import { direcaoDoTexto } from '../../../../lib/languages';
import { TextoComOcultas } from './TextoComOcultas';

export interface FalaNoHistorico {
  id: string;
  original: string;
  traducao: string;
  lang?: string;
  quem?: string;
  /** Quando fechou (ms), se se sabe. */
  em?: number;
}

/** Quantas falas a lista desenha de uma vez (as mais recentes; a busca procura em todas). */
const DESENHADAS = 300;

const hora = (ms: number | undefined) =>
  ms ? new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';

/**
 * O HISTÓRICO DA SESSÃO dentro da janela: todas as falas fechadas desta captura (a mais recente embaixo, como a legenda), com
 * busca simples (sem acento e sem caixa) e "Copiar" em cada uma. Tocar numa fala a mostra na legenda (na faixa, fica nela até
 * a pessoa voltar ao ao vivo). A legenda continua ao vivo por baixo: fechar volta a ela. Nada daqui vai ao servidor.
 */
export default function HistoricoDaLegenda({
  falas,
  aoFechar,
  aoCopiar,
  aoMostrar,
}: {
  falas: readonly FalaNoHistorico[];
  aoFechar: () => void;
  aoCopiar: (texto: string) => void;
  aoMostrar?: (id: string) => void;
}) {
  const [busca, setBusca] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLOListElement>(null);
  const achadas = useMemo(() => falas.filter((f) => falaCombina(f, busca)), [falas, busca]);
  const desenhadas = achadas.slice(-DESENHADAS);

  useEffect(() => {
    campo.current?.focus({ preventScroll: true });
  }, []);
  /* Abre no fim (a mais recente), como a legenda. */
  useEffect(() => {
    const el = lista.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [busca]);

  const textoDe = (f: FalaNoHistorico) => (f.traducao ? `${f.original}\n${f.traducao}` : f.original);

  return (
    <section className="le-historico" role="dialog" aria-modal="false" aria-label={t('Histórico desta sessão')}>
      <header className="le-hist-topo">
        <h2>{t('Histórico desta sessão')}</h2>
        <span className="le-hist-conta">{tp(falas.length, '{n} fala', '{n} falas')}</span>
        <span className="le-esp" />
        {falas.length > 0 && (
          <button
            type="button"
            className="le-hist-tudo"
            onClick={() => aoCopiar(achadas.map(textoDe).join('\n\n'))}
            title={busca ? t('Copiar as falas achadas') : t('Copiar tudo')}
          >
            <Copy aria-hidden /> {busca ? t('Copiar achadas') : t('Copiar tudo')}
          </button>
        )}
        <button
          type="button"
          className="le-ic"
          data-controle="fechar-historico"
          aria-label={t('Fechar o histórico (Esc)')}
          title={t('Fechar o histórico (Esc)')}
          onClick={aoFechar}
        >
          <X aria-hidden />
        </button>
      </header>
      <label className="le-hist-busca">
        <Search aria-hidden />
        <input
          ref={campo}
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder={t('Buscar no que foi dito')}
          aria-label={t('Buscar no que foi dito')}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && busca) {
              e.preventDefault();
              e.stopPropagation();
              setBusca('');
            }
          }}
        />
      </label>
      {falas.length === 0 ? (
        <p className="le-nada">{t('Ainda não há falas nesta sessão. Elas aparecem aqui quando terminam.')}</p>
      ) : achadas.length === 0 ? (
        <p className="le-nada" role="status">
          {t('Nada com "{busca}".', { busca })}
        </p>
      ) : (
        <ol ref={lista} className="le-hist-lista" aria-label={t('Falas desta sessão')}>
          {desenhadas.map((f) => (
            <li key={f.id} className="le-hist-item" data-fala={f.id}>
              <button
                type="button"
                className="le-hist-texto"
                onClick={aoMostrar ? () => aoMostrar(f.id) : undefined}
                disabled={!aoMostrar}
                title={aoMostrar ? t('Mostrar na legenda') : undefined}
              >
                <span className="le-hist-meta">
                  {hora(f.em)}
                  {f.quem ? ` · ${f.quem}` : ''}
                </span>
                <span
                  className="le-hist-o"
                  lang={f.lang || undefined}
                  dir={f.lang ? direcaoDoTexto(f.lang) : undefined}
                >
                  <TextoComOcultas texto={f.original} />
                </span>
                {f.traducao && (
                  <span className="le-hist-t">
                    <TextoComOcultas texto={f.traducao} />
                  </span>
                )}
              </button>
              <button
                type="button"
                className="le-ic"
                aria-label={t('Copiar esta fala')}
                title={t('Copiar esta fala')}
                onClick={() => aoCopiar(textoDe(f))}
              >
                <Copy aria-hidden />
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
