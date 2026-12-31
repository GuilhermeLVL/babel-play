import { Pause, Play } from 'lucide-react';
import React, { useEffect } from 'react';

import { t } from '../../lib/i18n';
import { useDesenhoDaPalavra } from '../../lib/sinal/palavras';
import { useFraseEmImagens, useGlosaDoPasso } from '../../lib/sinal/useFraseEmImagens';
import { useObjetoDaFala } from '../../lib/sinal/useObjetoDaFala';
import DesenhoSinal from './DesenhoSinal';

/**
 * A FRASE EM FIGURAS (openspec `visual-sinal`): as palavras dela que têm desenho, na ordem em que são ditas. Ao abrir, cada uma acende na sua vez,
 * com a tradução embaixo; tocar numa abre a palavra. Frase sem nenhuma figura não ocupa lugar.
 */
export function FigurasDaFrase({
  id,
  texto,
  lang,
  aoTocar,
  aoConsultar,
}: {
  id: string;
  texto: string;
  lang: string;
  aoTocar: (palavra: string) => void;
  aoConsultar?: (palavra: string, frase: string, lang?: string) => Promise<{ traducao: string }>;
}) {
  const { passos, i, passo, tocando, tocar, parar } = useFraseEmImagens({ id, texto, lang });
  useEffect(() => tocar(id), [tocar, id]);
  const glosa = useGlosaDoPasso(passo?.palavra, texto, lang, aoConsultar);
  if (!passos?.length) return null;
  return (
    <>
      <div
        className="s-figuras"
        data-n={passos.length}
        data-testid="figuras-da-frase"
        data-tocando={tocando ? '' : undefined}
      >
        {passos.map((f, n) => (
          <button
            key={f.nome}
            type="button"
            aria-label={t('Abrir a palavra: {palavra}', { palavra: f.palavra })}
            aria-current={n === i ? 'step' : undefined}
            onClick={() => aoTocar(f.palavra)}
          >
            <DesenhoSinal nome={f.nome} nitido />
            <span lang={lang}>{f.palavra}</span>
          </button>
        ))}
      </div>
      {passos.length > 1 && (
        <p className="s-figuras-pe">
          <button type="button" className="s-figuras-tocar" onClick={() => (tocando ? parar() : tocar())}>
            {tocando ? <Pause aria-hidden /> : <Play aria-hidden />}{' '}
            {tocando ? t('Parar as imagens') : t('Ver de novo')}
          </button>
          {passo && glosa && (
            <span>
              <b lang={lang}>{passo.palavra}</b> {glosa}
            </span>
          )}
        </p>
      )}
    </>
  );
}

/** A figura de uma palavra, grande. Sem desenho, nada. */
export function FiguraDaPalavra({ palavra, lang, frase }: { palavra: string; lang: string; frase?: string }) {
  const nome = useDesenhoDaPalavra(palavra, lang, frase);
  return nome ? <DesenhoSinal nome={nome} nitido className="s-figura" /> : null;
}

/** Na janela flutuante: a figura do que está sendo dito agora, uma de cada vez. */
export function FiguraDaFala({ fala }: { fala: { id: string; original: string; lang?: string } | undefined }) {
  const dito = useObjetoDaFala(fala ? { id: fala.id, texto: fala.original, lang: fala.lang ?? '' } : null);
  return (
    <div className="le-figura" aria-hidden data-vazia={dito ? undefined : ''}>
      {dito && <DesenhoSinal key={dito.nome} nome={dito.nome} nitido />}
    </div>
  );
}
