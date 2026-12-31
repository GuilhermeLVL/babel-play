import React, { lazy, Suspense, useLayoutEffect } from 'react';

import { FLAG_CENA_VIVA } from '../../core/planos';
import { useFlag } from '../../lib/flags';
import { ligarTemasEmForma } from '../../lib/sinal/forma/daVez';

/* Um OU outro: o de antes traz o `three` (145 KB), que quem vê os temas em forma nunca usa. */
const PalcoEmForma = lazy(() => import('./PalcoEmForma'));
const PalcoDeAntes = lazy(() => import('./PalcoDeAntes'));

/** `parado`: as animações estão desligadas. `leve`: o Modo desempenho, que se mexe gastando menos. */
export type MovimentoDoPalco = 'cheio' | 'leve' | 'parado';

/**
 * O CANVAS ÚNICO DO SINAL, atrás de todas as telas (flag `visual_sinal`). Enfeite para quem vê: `aria-hidden`.
 *
 * O movimento vem de quem o decide (`App`), e não das classes do `<body>`: o efeito daqui roda antes do que as aplica, e a
 * cena nascia com a escolha ANTERIOR (desligar o Modo desempenho deixava tudo parado até recarregar). Trocou, monta de novo.
 */
export default function PalcoSinal({ movimento }: { movimento: MovimentoDoPalco }) {
  const emForma = useFlag(FLAG_CENA_VIVA);
  /* As telas leem isto no mesmo desenho: a letra e os cartões do tema chegam junto com o motor dele. */
  useLayoutEffect(() => {
    ligarTemasEmForma(emForma);
    return () => ligarTemasEmForma(false);
  }, [emForma]);
  return (
    <Suspense fallback={null}>
      {emForma ? <PalcoEmForma movimento={movimento} /> : <PalcoDeAntes movimento={movimento} />}
    </Suspense>
  );
}
