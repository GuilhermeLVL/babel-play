import React, { useEffect, useState } from 'react';

import { palavrasDaFala } from '../../core/sinal/palavrasDaFala';
import { t } from '../../lib/i18n';
import type { NomeDoDesenho } from '../../lib/sinal/desenhos';
import { desenhoDaPalavra, useDesenhoDaPalavra } from '../../lib/sinal/palavras';
import { useObjetoDaFala } from '../../lib/sinal/useObjetoDaFala';
import DesenhoSinal from './DesenhoSinal';

/** Quantas figuras contam a frase: mais que isto, nenhuma se vê. */
const NO_MAXIMO = 4;

interface Figura {
  palavra: string;
  nome: NomeDoDesenho;
}

/**
 * A FRASE EM FIGURAS (openspec `visual-sinal`): as palavras dela que têm desenho, na ordem em que são ditas. Tocar numa abre a
 * palavra. Frase sem nenhuma figura não ocupa lugar.
 */
export function FigurasDaFrase({
  texto,
  lang,
  aoTocar,
}: {
  texto: string;
  lang: string;
  aoTocar: (palavra: string) => void;
}) {
  const [figuras, setFiguras] = useState<Figura[]>([]);
  useEffect(() => {
    let vivo = true;
    void Promise.all(
      palavrasDaFala(texto, lang).map(async ({ palavra }) => ({
        palavra,
        nome: await desenhoDaPalavra(palavra, lang, texto),
      })),
    ).then((l) => {
      if (!vivo) return;
      const vistas = new Set<string>();
      setFiguras(
        l.filter((f): f is Figura => !!f.nome && !vistas.has(f.nome) && !!vistas.add(f.nome)).slice(0, NO_MAXIMO),
      );
    });
    return () => {
      vivo = false;
    };
  }, [texto, lang]);
  if (!figuras.length) return null;
  return (
    <div className="s-figuras" data-n={figuras.length} data-testid="figuras-da-frase">
      {figuras.map((f) => (
        <button
          key={f.nome}
          type="button"
          aria-label={t('Abrir a palavra: {palavra}', { palavra: f.palavra })}
          onClick={() => aoTocar(f.palavra)}
        >
          <DesenhoSinal nome={f.nome} nitido />
          <span lang={lang}>{f.palavra}</span>
        </button>
      ))}
    </div>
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
