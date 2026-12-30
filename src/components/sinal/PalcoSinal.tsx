import React, { useEffect, useRef, useSyncExternalStore } from 'react';

import { FLAG_CENA_VIVA } from '../../core/planos';
import { useFlag } from '../../lib/flags';
import { informarFaltaDePalco } from '../../lib/sinal/cenas';
import { ligarCenaViva, temCenaViva } from '../../lib/sinal/cenaViva/daVez';
import { aoMudarOTema, coresDoTema } from '../../lib/sinal/coresDoTema';
import { criarPalcoDoApp } from '../../lib/sinal/palcoDoApp';
import CenarioDoTema from './CenarioDoTema';
import CenaViva from './CenaViva';

/** `parado`: as animações estão desligadas. `leve`: o Modo desempenho, que se mexe gastando menos. */
export type MovimentoDoPalco = 'cheio' | 'leve' | 'parado';

const temaAgora = () => document.documentElement.dataset.theme;

/**
 * O CANVAS ÚNICO DO SINAL, atrás de todas as telas (flag `visual_sinal`). Enfeite para quem vê: `aria-hidden`.
 *
 * O movimento vem de quem o decide (`App`), e não das classes do `<body>`: o efeito daqui roda antes do que as aplica, e a
 * cena nascia com a escolha ANTERIOR (desligar o Modo desempenho deixava tudo parado até recarregar). Trocou, monta de novo.
 */
export default function PalcoSinal({ movimento }: { movimento: MovimentoDoPalco }) {
  const caixa = useRef<HTMLDivElement>(null);
  /* Antes do efeito de baixo: o palco pergunta de quem é a cena assim que nasce. */
  const ligada = useFlag(FLAG_CENA_VIVA);
  ligarCenaViva(ligada);
  const tema = useSyncExternalStore(aoMudarOTema, temaAgora);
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
  }, [movimento, ligada]);
  return (
    <>
      {/* UMA CAMADA SÓ: o tema com lugar próprio não tem cenário parado atrás */}
      {temCenaViva(tema) ? <CenaViva tema={tema} parado={movimento !== 'cheio'} /> : <CenarioDoTema />}
      <div ref={caixa} className="sinal-palco" aria-hidden="true" />
    </>
  );
}
