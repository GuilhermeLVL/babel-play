import React, { useEffect, useRef } from 'react';

import { movimentoReduzido } from '../../lib/movimento/reduzido';
import { aoMudarOTema, coresDoTema } from '../../lib/sinal/coresDoTema';
import { criarPalcoDoApp } from '../../lib/sinal/palcoDoApp';

/** O CANVAS ÚNICO DO SINAL, atrás de todas as telas (flag `visual_sinal`). Enfeite para quem vê: `aria-hidden`. */
export default function PalcoSinal() {
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const pai = caixa.current;
    if (!pai) return;
    /* Um canvas por montagem: um contexto WebGL encerrado não volta, e o StrictMode monta duas vezes. */
    const c = pai.appendChild(document.createElement('canvas'));
    let vivo = true;
    let palco: Awaited<ReturnType<typeof criarPalcoDoApp>> = null;
    let largar = () => {};
    void criarPalcoDoApp(c, { cores: () => coresDoTema(pai), parado: movimentoReduzido() })
      .then((p) => {
        if (!vivo) {
          p?.encerrar();
          return;
        }
        palco = p;
        /* As telas escondem o texto que o palco escreve em partículas, e só quando ele está de pé. */
        if (p) document.documentElement.dataset.palco = 'de-pe';
        if (p) largar = aoMudarOTema(() => p.pintar());
      })
      .catch(() => undefined); /* sem o motor, as telas seguem com o texto */
    return () => {
      vivo = false;
      delete document.documentElement.dataset.palco;
      largar();
      palco?.encerrar();
      c.remove();
    };
  }, []);
  return <div ref={caixa} className="sinal-palco" aria-hidden="true" />;
}
