import React, { type RefObject, useEffect, useRef } from 'react';

import type { TrechoDaHistoria } from '../../../../core/historia/tipos';
import { moverAlvos } from './InteracaoDoTrecho';

/** Os desenhos já à mostra quando a palavra `dita` acabou de ser falada: a mesma regra do palco animado. */
function aMostra(trecho: TrechoDaHistoria, dita: number): boolean[] {
  const lista = trecho.desenhos ?? [];
  const nenhumNasceu = lista.every((d) => d.palavra >= 0 || d.palavra === -2);
  return lista.map((d, i) =>
    d.some
      ? dita < d.palavra
      : d.palavra === -1 || (d.palavra >= 0 && dita >= d.palavra) || (!i && nenhumNasceu && !trecho.escondido),
  );
}

/**
 * A CENA PARADA: a mesma imagem, sem partículas, para o aparelho sem WebGL 2. Fica acima do texto e segue as palavras
 * (cada desenho aparece quando é dito). É apoio: quem usa leitor de tela tem o texto.
 */
export default function DesenhoParado({
  pasta,
  trecho,
  dita,
  quantosDesenhos,
  alvos,
}: {
  pasta: string;
  trecho: TrechoDaHistoria;
  dita: number;
  quantosDesenhos: number;
  /** Os botões da interação "toque no desenho": aqui os desenhos não se mexem, basta pôr cada anel uma vez. */
  alvos: RefObject<(HTMLButtonElement | null)[]>;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const soltos = trecho.cena === 'desenhos';
  const visiveis = soltos ? aMostra(trecho, dita) : [];
  const chave = visiveis.join();

  useEffect(() => {
    if (trecho.interacao?.tipo !== 'tocar') return;
    const por = () => {
      const itens = [...(caixa.current?.children ?? [])];
      moverAlvos(
        alvos.current,
        itens.map((el) => {
          const r = el.getBoundingClientRect();
          return {
            x: (r.left + r.width / 2) / innerWidth,
            y: (r.top + r.height / 2) / innerHeight,
            lado: r.width / innerWidth,
            visivel: el.hasAttribute('data-visivel'),
          };
        }),
      );
    };
    por();
    window.addEventListener('resize', por);
    return () => window.removeEventListener('resize', por);
  }, [trecho, chave, alvos]);

  if (!soltos) {
    const porta = trecho.cena === 'porta';
    const n = Number(trecho.cena.slice(1)) || 0;
    return (
      <div className="hq-parada" aria-hidden data-testid="historia-parada">
        <i
          key={trecho.cena}
          className={porta ? 'cena porta' : 'cena'}
          style={{
            backgroundImage: `url(${pasta}${porta ? 'porta' : 'cenas'}.webp)`,
            backgroundSize: porta ? '300% 100%' : '300% 300%',
            backgroundPosition: porta ? '0 0' : `${(n % 3) * 50}% ${Math.floor(n / 3) * 50}%`,
          }}
        />
      </div>
    );
  }
  const linhas = Math.ceil(quantosDesenhos / 10);
  const lista = trecho.desenhos ?? [];
  return (
    <div
      ref={caixa}
      className="hq-parada"
      aria-hidden
      data-testid="historia-parada"
      data-quantos={Math.min(lista.length, 4)}
    >
      {lista.map((d, i) => (
        <i
          key={`${d.d}-${i}`}
          data-visivel={visiveis[i] ? '' : undefined}
          style={{
            backgroundImage: `url(${pasta}desenhos.webp)`,
            backgroundSize: `1000% ${linhas * 100}%`,
            backgroundPosition: `${((d.d % 10) / 9) * 100}% ${linhas > 1 ? (Math.floor(d.d / 10) / (linhas - 1)) * 100 : 0}%`,
            rotate: d.vira ? '180deg' : undefined,
          }}
        />
      ))}
    </div>
  );
}
