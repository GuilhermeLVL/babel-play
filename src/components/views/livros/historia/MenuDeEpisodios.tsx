import { Check } from 'lucide-react';
import React, { useEffect, useRef } from 'react';

import {
  type EpisodioDaHistoria,
  type LinguaDaVoz,
  minutosDoEpisodio,
  type PacoteDaHistoria,
  vozDoEpisodio,
} from '../../../../core/historia/tipos';
import type { ProgressoDaHistoria } from '../../../../lib/historia/progresso';
import { t } from '../../../../lib/i18n';
import { langLabel } from '../../../../lib/languages';

/** A ENTRADA DA HISTÓRIA: os episódios do capítulo, o que já foi visto e de onde continuar. */
export default function MenuDeEpisodios({
  pacote,
  progresso,
  capitulo,
  quantos,
  lingua,
  aoTrocarDeLingua,
  aoTrocarDeCapitulo,
  aoAbrir,
  aoVerResumo,
}: {
  pacote: PacoteDaHistoria;
  progresso: ProgressoDaHistoria;
  capitulo: number;
  /** Quantos capítulos do livro já têm história. */
  quantos: number;
  lingua: LinguaDaVoz;
  aoTrocarDeLingua: (l: LinguaDaVoz) => void;
  aoTrocarDeCapitulo: (capitulo: number) => void;
  aoAbrir: (ep: number, trecho: number) => void;
  aoVerResumo: () => void;
}) {
  const sugerido = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const b = sugerido.current;
    b?.focus({ preventScroll: true });
    /* Na tela estreita a lista é uma fileira que desliza: começa no episódio da vez. */
    const item = b?.closest('li');
    if (item?.parentElement) item.parentElement.scrollLeft = item.offsetLeft - 18;
  }, []);

  const temDublagem = !!pacote.episodios[0].vozes[pacote.traducao];
  const minutos = (e: EpisodioDaHistoria) => minutosDoEpisodio(e, vozDoEpisodio(e, lingua, pacote.traducao));
  const { ep, trecho, vistos } = progresso;
  const noMeio = trecho > 0 && vistos[ep] == null;
  const tudoVisto = pacote.episodios.every((_, i) => vistos[i] != null);
  return (
    <div className="hq-folha" data-testid="historia-menu">
      {quantos > 1 && (
        <div className="hq-capitulos" role="group" aria-label={t('Capítulos')}>
          <span aria-hidden>{t('Capítulos')}</span>
          {Array.from({ length: quantos }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={i === capitulo}
              aria-label={t('Capítulo {n}', { n: i + 1 })}
              onClick={() => aoTrocarDeCapitulo(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      )}
      <h2>
        {tudoVisto ? t('Você terminou o capítulo.') : noMeio ? t('Continue de onde parou.') : t('Escolha um episódio.')}
      </h2>
      <ol className="hq-episodios">
        {pacote.episodios.map((e, i) => {
          const visto = vistos[i] != null;
          const continuar = i === ep && noMeio;
          return (
            <li key={e.titulo}>
              <button
                ref={i === ep ? sugerido : undefined}
                type="button"
                className={i === ep ? 'atual' : undefined}
                onClick={() => aoAbrir(i, continuar ? trecho : 0)}
              >
                <span className="n" aria-hidden>
                  {visto ? <Check /> : i + 1}
                </span>
                <b>{e.titulo}</b>
                <small>{t('{n} min', { n: minutos(e) })}</small>
                <span className="s">
                  {continuar
                    ? t('Continuar do trecho {n}', { n: trecho + 1 })
                    : visto
                      ? t('Visto, {n} de {total} no jogo', { n: vistos[i], total: 5 })
                      : e.resumo}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {/* Na mesma linha: uma a mais tirava espaço do desenho em cima da folha. */}
      <div className="hq-pe-do-menu">
        {temDublagem && (
          <div className="hq-lingua" role="group" aria-label={t('Ouvir em')} data-testid="historia-lingua">
            <span aria-hidden>{t('Ouvir em')}</span>
            {(['original', 'dublada'] as const).map((l) => (
              <button key={l} type="button" aria-pressed={lingua === l} onClick={() => aoTrocarDeLingua(l)}>
                {langLabel(l === 'original' ? pacote.idioma : pacote.traducao)}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="hq-link" onClick={aoVerResumo}>
          {t('Ver só o resumo animado, {n} min', { n: minutos(pacote.resumo) })}
        </button>
      </div>
    </div>
  );
}
