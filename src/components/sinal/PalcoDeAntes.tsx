import React, { useEffect, useRef } from 'react';

import { informarFaltaDePalco } from '../../lib/sinal/cenas';
import { aoMudarOTema, coresDoTema } from '../../lib/sinal/coresDoTema';
import { criarPalcoDoApp } from '../../lib/sinal/palcoDoApp';
import CenarioDoTema from './CenarioDoTema';
import type { MovimentoDoPalco } from './PalcoSinal';

/** O palco sem a flag `cena_viva`: o motor em `three`. */
export default function PalcoDeAntes({ movimento }: { movimento: MovimentoDoPalco }) {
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
