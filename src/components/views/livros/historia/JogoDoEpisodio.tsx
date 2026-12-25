import React, { useEffect, useMemo, useRef, useState } from 'react';

import { montarRodadas, partirNaPalavra } from '../../../../core/historia/jogo';
import type { EpisodioDaHistoria, TrechoDaHistoria } from '../../../../core/historia/tipos';
import { t } from '../../../../lib/i18n';

const desenho = (d: number, escondido: boolean): TrechoDaHistoria => ({
  cena: 'desenhos',
  en: '',
  pt: '',
  clima: 0.35,
  desenhos: [{ d, palavra: escondido ? 0 : -1 }],
  escondido,
});

/**
 * O JOGO DO FIM DO EPISÓDIO: cinco rodadas rápidas com as palavras e as frases que a pessoa acabou de ouvir. Sem tempo,
 * sem vida perdida e sem moeda; errar mostra a resposta e segue.
 */
export default function JogoDoEpisodio({
  episodio,
  aoMostrar,
  aoResponder,
  aoAcabar,
}: {
  episodio: EpisodioDaHistoria;
  aoMostrar: (t: TrechoDaHistoria) => void;
  /** Devolve quando a frase completa terminou de ser dita (na hora, sem voz). */
  aoResponder: (acertou: boolean, seguidas: number, trecho?: number) => Promise<void>;
  aoAcabar: (acertos: number, total: number) => void;
}) {
  const rodadas = useMemo(() => montarRodadas(episodio), [episodio]);
  const [n, setN] = useState(0);
  const [resposta, setResposta] = useState<number | null>(null);
  const [placar, setPlacar] = useState<boolean[]>([]);
  const vivo = useRef(true);
  const primeira = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  const rodada = rodadas[n];
  const mostrar = useRef(aoMostrar);
  mostrar.current = aoMostrar;
  useEffect(() => {
    mostrar.current(desenho(rodada.certa.d, rodada.tipo === 'frase'));
    primeira.current?.focus({ preventScroll: true });
  }, [rodada]);

  const responder = async (i: number) => {
    if (resposta !== null) return;
    const acertou = rodada.opcoes[i] === rodada.certa;
    const novo = [...placar, acertou];
    setResposta(i);
    setPlacar(novo);
    const seguidas = novo.length - 1 - novo.lastIndexOf(false);
    const pausa = new Promise<void>((ok) => setTimeout(ok, acertou ? 1700 : 2500));
    await Promise.all([aoResponder(acertou, seguidas, rodada.trecho), pausa]);
    if (!vivo.current) return;
    if (n + 1 < rodadas.length) {
      setResposta(null);
      setN(n + 1);
    } else aoAcabar(novo.filter(Boolean).length, rodadas.length);
  };

  const trecho = rodada.trecho != null ? episodio.trechos[rodada.trecho] : null;
  const partes = trecho && partirNaPalavra(trecho.en, rodada.certa.en);
  const acertou = resposta !== null && rodada.opcoes[resposta] === rodada.certa;
  return (
    <div className="hq-folha" data-testid="historia-jogo">
      <div
        className="hq-passos"
        role="img"
        aria-label={t('Rodada {n} de {total}', { n: n + 1, total: rodadas.length })}
      >
        {rodadas.map((r, i) => (
          <i key={r.certa.en} className={placar[i] == null ? (i === n ? 'atual' : '') : placar[i] ? 'ok' : 'nao'} />
        ))}
      </div>
      {partes && trecho ? (
        <>
          <p className="hq-frase" lang="en">
            {partes[0]}
            {resposta === null ? (
              <span className="hq-lacuna">
                <span className="sr-only">{t('palavra escondida')}</span>
              </span>
            ) : (
              <b>{partes[1]}</b>
            )}
            {partes[2]}
          </p>
          <p className="hq-apoio">{trecho.pt}</p>
        </>
      ) : (
        <h2>{t('Que palavra é esta?')}</h2>
      )}
      <div className="hq-opcoes">
        {rodada.opcoes.map((o, i) => (
          <button
            key={o.en}
            ref={i === 0 ? primeira : undefined}
            type="button"
            lang="en"
            disabled={resposta !== null}
            className={resposta === null ? undefined : o === rodada.certa ? 'ok' : i === resposta ? 'nao' : 'apagada'}
            onClick={() => void responder(i)}
          >
            {o.en}
          </button>
        ))}
      </div>
      <p className="hq-veredito" role="status">
        {resposta !== null &&
          (acertou
            ? t('Isso! {palavra} é {traducao}.', { palavra: rodada.certa.en, traducao: rodada.certa.pt })
            : t('Quase. {palavra} é {traducao}.', { palavra: rodada.certa.en, traducao: rodada.certa.pt }))}
      </p>
    </div>
  );
}
