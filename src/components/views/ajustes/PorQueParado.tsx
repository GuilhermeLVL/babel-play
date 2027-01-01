import { useState } from 'react';

import { t } from '../../../lib/i18n';

/**
 * POR QUE NADA SE MEXE, dito ao lado do interruptor. Sem placa de vídeo, num aparelho que não aguenta ou com o sistema pedindo
 * menos movimento, as animações param sozinhas, e a pessoa via só um app feio e sem explicação.
 * `palcoParado` é posto pelo palco (`lib/sinal/forma/motor.ts`).
 */
export default function PorQueParado({ animacoesLigadas }: { animacoesLigadas: boolean }) {
  const [motivo] = useState(() => document.documentElement.dataset.palcoParado);
  const [sistemaPedeMenos] = useState(() => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const frase = !animacoesLigadas
    ? sistemaPedeMenos &&
      t(
        'As animações estão desligadas porque o seu sistema pede menos movimento (no Windows: Configurações → Acessibilidade → Efeitos visuais). Para ver as animações só no Frasy, desligue aqui o "Reduzir movimento".',
      )
    : motivo === 'sem-placa'
      ? t(
          'Os desenhos estão parados porque este navegador está sem a aceleração de vídeo, e tudo fica mais lento. No Chrome ou no Edge: Configurações → Sistema → ligue a aceleração gráfica e reinicie o navegador.',
        )
      : motivo === 'lento' &&
        t(
          'Os desenhos pararam para deixar o computador livre: ele estava ocupado demais. O Frasy tenta de novo sozinho.',
        );
  return frase ? (
    <p className="q-aju-nota" role="note">
      {frase}
    </p>
  ) : null;
}
