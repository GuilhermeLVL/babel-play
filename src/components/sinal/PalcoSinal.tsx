import React, { useEffect, useRef } from 'react';

import { informarFaltaDePalco } from '../../lib/sinal/cenas';
import { aoMudarOTema, coresDoTema } from '../../lib/sinal/coresDoTema';
import { criarPalcoDoApp } from '../../lib/sinal/palcoDoApp';
import CenarioDoTema from './CenarioDoTema';

/** `parado`: as animações estão desligadas. `leve`: o Modo desempenho, que se mexe gastando menos. */
export type MovimentoDoPalco = 'cheio' | 'leve' | 'parado';

/**
 * O CANVAS ÚNICO DO SINAL, atrás de todas as telas (flag `visual_sinal`). Enfeite para quem vê: `aria-hidden`.
 *
 * O movimento vem de quem o decide (`App`), e não das classes do `<body>`: o efeito daqui roda antes do que as aplica, e a
 * cena nascia com a escolha ANTERIOR (desligar o Modo desempenho deixava tudo parado até recarregar). Trocou, monta de novo.
 */
export default function PalcoSinal({ movimento }: { movimento: MovimentoDoPalco }) {
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const pai = caixa.current;
    if (!pai) return;
    /* Um canvas por montagem: um contexto WebGL encerrado não volta, e o StrictMode monta duas vezes. */
    const c = pai.appendChild(document.createElement('canvas'));
    let vivo = true;
    let palco: Awaited<ReturnType<typeof criarPalcoDoApp>> = null;
    let largar = () => {};
    void criarPalcoDoApp(c, {
      cores: (lugar) => coresDoTema(lugar ?? pai),
      parado: movimento === 'parado',
      leve: movimento === 'leve',
    })
      .then((p) => {
        if (!vivo) {
          p?.encerrar();
          return;
        }
        palco = p;
        informarFaltaDePalco(!p);
        /* As telas escondem o texto que o palco escreve em partículas, e só quando ele está de pé. */
        if (p) document.documentElement.dataset.palco = 'de-pe';
        if (p) largar = aoMudarOTema(() => p.pintar());
      })
      .catch(() => vivo && informarFaltaDePalco(true)); /* sem o motor, as telas seguem com o texto e a cena parada */
    return () => {
      vivo = false;
      delete document.documentElement.dataset.palco;
      largar();
      palco?.encerrar();
      c.remove();
    };
  }, [movimento]);
  return (
    <>
      <CenarioDoTema />
      <div ref={caixa} className="sinal-palco" aria-hidden="true" />
    </>
  );
}
