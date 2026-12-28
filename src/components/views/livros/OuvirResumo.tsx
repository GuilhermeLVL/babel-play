import { Square, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { t } from '../../../lib/i18n';
import { cancelSpeech, codigoDeFala, speak } from '../../../lib/tts';

/**
 * OUVIR O RESUMO DO LIVRO no idioma dele, pela mesma voz do resto do app (`speak()`): a de alta qualidade quando ela está no
 * aparelho, senão a melhor voz do sistema.
 */
export default function OuvirResumo({ texto, idioma }: { texto: string; idioma: string }) {
  const [lendo, setLendo] = useState(false);
  const vivo = useRef(true);
  const falando = useRef(false);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
      if (falando.current) cancelSpeech(); // só cala o que começou aqui
    };
  }, []);
  const mudar = (l: boolean) => {
    falando.current = l;
    if (vivo.current) setLendo(l);
  };
  const alternar = () => {
    if (lendo) {
      cancelSpeech();
      mudar(false);
      return;
    }
    mudar(true);
    speak(texto, { lang: codigoDeFala(idioma), onEnd: () => mudar(false), onError: () => mudar(false) });
  };
  return (
    <button
      type="button"
      className="q-chip lv-ouvir"
      aria-pressed={lendo}
      onClick={alternar}
      data-testid="ouvir-resumo"
    >
      {lendo ? <Square aria-hidden /> : <Volume2 aria-hidden />} {lendo ? t('Parar') : t('Ouvir o resumo')}
    </button>
  );
}
