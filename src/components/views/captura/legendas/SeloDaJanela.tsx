import { useEffect, useRef } from 'react';

import { criarFonteDeCenas, nivelDoSom } from '../../../../lib/sinal/cenas';
import type { NomeDoDesenho } from '../../../../lib/sinal/desenhos';

export type CenaDoSelo = { tipo: 'som' } | { tipo: 'desenho'; nome: NomeDoDesenho } | { tipo: 'texto'; texto: string };

/**
 * O SELO DA JANELA FLUTUANTE: a forma do tema em partículas, que reage à voz e vira o desenho da palavra dita. É o MESMO motor do palco
 * do app (`lib/sinal/forma/motor.ts`), com canvas e cenas próprios, porque a janela é outro documento. Desligado pela pessoa, este
 * componente nem existe: nada desenha e nada gasta.
 *
 * `raiz` é a caixa que o canvas cobre; `className`, o lugar do selo dentro dela.
 */
export default function SeloDaJanela({
  raiz,
  cena,
  festeja,
  className,
}: {
  raiz: React.RefObject<HTMLElement | null>;
  cena: CenaDoSelo;
  /** Muda a cada palavra ou frase guardada: as partículas comemoram. */
  festeja: number;
  className: string;
}) {
  const lugar = useRef<HTMLDivElement>(null);
  const palco = useRef<HTMLDivElement>(null);
  const fonte = useRef(criarFonteDeCenas());
  const quem = useRef(Symbol('selo'));
  const chave = JSON.stringify(cena);
  useEffect(() => {
    if (lugar.current)
      fonte.current.pedir(quem.current, {
        cena: JSON.parse(chave) as CenaDoSelo,
        lugar: lugar.current,
        nivel: nivelDoSom,
        ms: 700,
        sutil: true,
      });
  }, [chave]);
  useEffect(() => {
    if (festeja) fonte.current.reagir('lembrou');
  }, [festeja]);
  useEffect(() => {
    const pai = palco.current;
    const caixa = raiz.current;
    const win = pai?.ownerDocument.defaultView;
    if (!pai || !caixa || !win) return;
    const cv = pai.appendChild(pai.ownerDocument.createElement('canvas'));
    const parado = !!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let vivo = true;
    let encerrar: (() => void) | undefined;
    void import('../../../../lib/sinal/forma/motor')
      .then(({ criarMotorEmForma }) => {
        if (vivo) encerrar = criarMotorEmForma(cv, { parado, leve: false, cenas: fonte.current, caixa })?.encerrar;
      })
      .catch(() => undefined); /* sem o motor, a legenda segue: o selo é enfeite */
    return () => {
      vivo = false;
      encerrar?.();
      cv.remove();
    };
  }, [raiz]);
  return (
    <>
      <div ref={palco} className="jv-palco" aria-hidden />
      <div ref={lugar} className={className} data-cena-sinal aria-hidden />
    </>
  );
}
