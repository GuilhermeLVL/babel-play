import { X } from 'lucide-react';
import React, { useCallback, useRef } from 'react';

import { t } from '../../../lib/i18n';
import type { VistaDoNarrador } from '../../../lib/leitor/narrador';
import { FORMA_MS, useObjetoDaFala } from '../../../lib/sinal/useObjetoDaFala';
import CenaSinal from '../../sinal/CenaSinal';

/**
 * O PALCO DO AUDIOLIVRO (flag `visual_sinal`; protótipo "Frasy Sinal"): ao lado da página, as partículas viram cada objeto
 * que a narração diz, no instante em que a voz chega na palavra, e entre um e outro são a onda da voz. É apoio: o texto
 * destacado na página é o que se lê, e a palavra embaixo do desenho não é anunciada pelo leitor de tela.
 */
export default function PalcoDoAudiolivro({
  vista,
  idioma,
  aoEsconder,
}: {
  vista: VistaDoNarrador;
  idioma: string;
  aoEsconder: () => void;
}) {
  const lendo = vista.fase === 'tocando' && !!vista.frase;
  const dito = useObjetoDaFala(
    lendo ? { id: `${vista.indice}-${vista.frase}`, texto: vista.frase, lang: idioma } : null,
    { narrada: true, velocidade: vista.opcoes.velocidade },
  );
  const tocando = useRef(lendo);
  tocando.current = lendo;
  /* O volume da voz do aparelho não é medido: a onda respira enquanto há narração e deita quando ela para. */
  const nivel = useCallback(() => {
    if (!tocando.current) return 0;
    const s = performance.now() / 1000;
    return 0.34 + 0.2 * Math.sin(s * 7.3) * Math.sin(s * 2.1) + 0.12 * Math.sin(s * 13);
  }, []);
  return (
    <aside className="leitor-palco" aria-label={t('Desenhos da leitura')} data-testid="palco-do-audiolivro">
      <CenaSinal
        className="leitor-palco-cena"
        nivel={nivel}
        ms={FORMA_MS}
        cena={dito ? { tipo: 'desenho', nome: dito.nome } : { tipo: 'som' }}
      />
      <p lang={idioma} aria-hidden data-testid="palavra-do-palco">
        {dito?.palavra.toLocaleLowerCase() ?? ''}
      </p>
      <button type="button" className="leitor-botao" aria-label={t('Esconder os desenhos')} onClick={aoEsconder}>
        <X aria-hidden />
      </button>
    </aside>
  );
}
