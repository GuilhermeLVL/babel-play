import React, { useCallback, useLayoutEffect, useRef } from 'react';

import { t } from '../../../lib/i18n';
import { sairDeCena } from '../../../lib/leitor/movimentoDoLeitor';
import type { VistaDoNarrador } from '../../../lib/leitor/narrador';
import { cabeNoPalco, type CenaDoSinal } from '../../../lib/sinal/cenas';
import { useDesenhoDaPalavra } from '../../../lib/sinal/palavras';
import { FORMA_MS, useObjetoDaFala } from '../../../lib/sinal/useObjetoDaFala';
import CenaSinal from '../../sinal/CenaSinal';

/**
 * O PALCO DO AUDIOLIVRO (flag `visual_sinal`; protótipo "Frasy Sinal"): ao lado da página, as partículas viram cada objeto
 * que a narração diz, no instante em que a voz chega na palavra, e entre um e outro são a onda da voz. A palavra que a pessoa
 * toca no livro passa na frente enquanto o cartão dela está aberto: o objeto dela ou, sem desenho, ela mesma escrita. É apoio: o texto
 * destacado na página é o que se lê, e a palavra embaixo do desenho não é anunciada pelo leitor de tela.
 */
export default function PalcoDoAudiolivro({
  vista,
  idioma,
  tocada,
}: {
  vista: VistaDoNarrador;
  idioma: string;
  /** A palavra que a pessoa abriu no livro. */
  tocada?: string;
}) {
  const lendo = vista.fase === 'tocando' && !!vista.frase;
  const dito = useObjetoDaFala(
    lendo ? { id: `${vista.indice}-${vista.frase}`, texto: vista.frase, lang: idioma } : null,
    { narrada: true, velocidade: vista.opcoes.velocidade },
  );
  const desenhoDaTocada = useDesenhoDaPalavra(tocada, idioma);
  const cena: CenaDoSinal =
    tocada && desenhoDaTocada
      ? { tipo: 'desenho', nome: desenhoDaTocada }
      : tocada && desenhoDaTocada === null && cabeNoPalco(tocada)
        ? { tipo: 'texto', texto: tocada, destaque: true }
        : dito
          ? { tipo: 'desenho', nome: dito.nome }
          : { tipo: 'som' };
  /* Com a palavra escrita em partículas, a linha de baixo a repetiria. */
  const legenda = tocada ? (desenhoDaTocada ? tocada : '') : (dito?.palavra ?? '');
  /* O palco chega e sai só por opacidade: as partículas medem o lugar dele, e um palco andando as arrastaria. */
  const raiz = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = raiz.current;
    return () => sairDeCena(el, 'esmaece');
  }, []);
  const tocando = useRef(lendo);
  tocando.current = lendo;
  /* O volume da voz do aparelho não é medido: a onda respira enquanto há narração e deita quando ela para. */
  const nivel = useCallback(() => {
    if (!tocando.current) return 0;
    const s = performance.now() / 1000;
    return 0.34 + 0.2 * Math.sin(s * 7.3) * Math.sin(s * 2.1) + 0.12 * Math.sin(s * 13);
  }, []);
  return (
    <aside ref={raiz} className="leitor-palco" aria-label={t('Desenhos da leitura')} data-testid="palco-do-audiolivro">
      <CenaSinal className="leitor-palco-cena" nivel={nivel} ms={FORMA_MS} cena={cena} />
      <p lang={idioma} aria-hidden data-testid="palavra-do-palco">
        {/* a chave refaz só o texto: cada palavra entra esmaecendo, no compasso do desenho */}
        <span key={legenda}>{legenda.toLocaleLowerCase()}</span>
      </p>
    </aside>
  );
}
