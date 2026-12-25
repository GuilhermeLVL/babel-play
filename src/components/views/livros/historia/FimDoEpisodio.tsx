import { Check, Plus } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';

import { partirNaPalavra } from '../../../../core/historia/jogo';
import type { EpisodioDaHistoria } from '../../../../core/historia/tipos';
import { t } from '../../../../lib/i18n';
import type { LangConfig } from '../../../../lib/langConfig';
import { guardarPalavra } from './guardarPalavra';

/** O FIM DO EPISÓDIO: como foi, as palavras para guardar nos cartões e o próximo passo. */
export default function FimDoEpisodio({
  episodio,
  idioma,
  acertos,
  total,
  extras,
  proximo,
  proximoCapitulo,
  config,
  aoSeguir,
  aoRever,
  aoLer,
}: {
  episodio: EpisodioDaHistoria;
  idioma: string;
  acertos: number;
  total: number;
  /** Acertos nas interações durante a leitura. */
  extras: number;
  /** O título do próximo episódio; ausente = este foi o último. */
  proximo?: string;
  /** O número do próximo capítulo animado, quando há. */
  proximoCapitulo?: number;
  config: LangConfig;
  aoSeguir: () => void;
  aoRever: () => void;
  aoLer: () => void;
}) {
  const [guardadas, setGuardadas] = useState<Record<string, 'indo' | 'sim'>>({});
  const seguir = useRef<HTMLButtonElement>(null);
  useEffect(() => seguir.current?.focus({ preventScroll: true }), []);

  const guardar = async (en: string, pt: string) => {
    if (guardadas[en]) return;
    setGuardadas((g) => ({ ...g, [en]: 'indo' }));
    const frase = episodio.trechos.find((x) => partirNaPalavra(x.en, en))?.en ?? en;
    const ok = await guardarPalavra({ palavra: en, traducao: pt, frase, idioma }, config).catch(() => false);
    setGuardadas(({ [en]: _, ...resto }) => (ok ? { ...resto, [en]: 'sim' } : resto));
  };

  return (
    <div className="hq-folha" data-testid="historia-fim">
      <h2>{proximo ? t('Episódio completo.') : t('Capítulo completo.')}</h2>
      <p className="hq-resultado">
        {extras > 0
          ? t('{n} de {total} no jogo. Acertos durante a leitura: {extras}.', { n: acertos, total, extras })
          : t('{n} de {total} no jogo.', { n: acertos, total })}
      </p>
      <p className="hq-apoio">{t('Toque nas palavras que quer guardar nos seus cartões:')}</p>
      <div className="hq-palavras">
        {episodio.palavras.map((p) => {
          const g = guardadas[p.en];
          return (
            <button
              key={p.en}
              type="button"
              aria-pressed={g === 'sim'}
              aria-busy={g === 'indo'}
              onClick={() => void guardar(p.en, p.pt)}
            >
              {g === 'sim' ? <Check aria-hidden /> : <Plus aria-hidden />}
              <b lang={idioma}>{p.en}</b> {p.pt}
            </button>
          );
        })}
      </div>
      <div className="hq-acoes">
        <button
          ref={seguir}
          type="button"
          className="hq-botao cheio"
          onClick={proximo || proximoCapitulo ? aoSeguir : aoLer}
        >
          {proximo
            ? t('Próximo: {titulo}', { titulo: proximo })
            : proximoCapitulo
              ? t('Ir para o capítulo {n}', { n: proximoCapitulo })
              : t('Continuar no livro')}
        </button>
        <button type="button" className="hq-botao" onClick={aoRever}>
          {t('Ver de novo')}
        </button>
      </div>
    </div>
  );
}
