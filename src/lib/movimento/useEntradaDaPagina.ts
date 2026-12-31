import { useCallback, useLayoutEffect, useRef } from 'react';

import { anima, polido, reduz } from '../polimento/base';
import { CURVA, TEMPO } from './tempos';

/** A cascata é por COLUNA, com as fileiras juntas: peça por peça, a fileira de baixo ficava vazia até a de cima acabar. */
const POR_COLUNA_MS = 20;
const TETO_MS = 100;

const entra = (passo: string, opacidade = 0): Keyframe[] => [
  { opacity: opacidade, transform: passo },
  { opacity: 1, transform: 'none' },
];
const ESMAECE: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];

/**
 * A PÁGINA DE UMA GRADE QUE VIRA: as peças novas chegam pelo lado para onde a pessoa foi (a seguinte vem da direita). Trocar o
 * filtro não tem lado, e elas só sobem um pouco. A primeira vez não anima: quem entra é a tela.
 *
 * `lista` diz o que está à vista (a prateleira, o filtro) e `pagina`, qual página dela. Devolve o `ref` da grade, que também
 * entrega o elemento a `lugar` (quem mede quantas peças cabem).
 */
export function useEntradaDaPagina<T extends HTMLElement>(
  lugar: (el: HTMLElement | null) => void,
  lista: string,
  pagina: number,
  colunas: number,
): (el: T | null) => void {
  const grade = useRef<T | null>(null);
  const antes = useRef<{ lista: string; pagina: number } | null>(null);
  useLayoutEffect(() => {
    const a = antes.current;
    antes.current = { lista, pagina };
    const el = grade.current;
    if (!a || !el || (a.lista === lista && a.pagina === pagina) || !polido()) return;
    const rtl = document.documentElement.dir === 'rtl';
    const lado = a.lista !== lista ? 0 : pagina > a.pagina !== rtl ? 1 : -1;
    const pecas = [...el.children].slice(0, 24);
    if (reduz()) return pecas.forEach((x) => void anima(x, ESMAECE, { d: 150 }));
    /* Parte de um terço, e não do nada: a página de antes já saiu, e do zero a estante piscava vazia. */
    const quadros = entra(lado ? `translateX(${18 * lado}px)` : 'translateY(8px)', 0.3);
    /* A primeira coluna é a que está na frente no sentido em que elas andam. */
    const vez = (i: number) => (lado < 0 ? colunas - 1 - (i % colunas) : i % colunas);
    pecas.forEach((x, i) =>
      anima(x, quadros, { d: TEMPO.curto + 20, atraso: Math.min(vez(i) * POR_COLUNA_MS, TETO_MS), e: CURVA.entra }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mudar o número de colunas (a janela) não é virar a página
  }, [lista, pagina]);
  return useCallback(
    (el: T | null) => {
      grade.current = el;
      lugar(el);
    },
    [lugar],
  );
}

/**
 * O TEXTO DO QUE ESTÁ EM VISTA (o livro, a palavra, a gravação escolhida na grade): o título e as linhas trocam junto com as
 * partículas, e não secos por cima delas. Os botões ficam parados: são os mesmos, e a mão já está neles.
 */
export function useTextoEmVista<T extends HTMLElement>(quem: string | undefined) {
  const caixa = useRef<T>(null);
  const antes = useRef(quem);
  useLayoutEffect(() => {
    if (antes.current === quem) return;
    antes.current = quem;
    if (!polido()) return;
    const quadros = reduz() ? ESMAECE : entra('translateY(5px)');
    for (const x of caixa.current?.querySelectorAll(':scope > :is(h2, p, blockquote)') ?? [])
      anima(x, quadros, { d: reduz() ? 150 : TEMPO.curto, e: CURVA.entra });
  }, [quem]);
  return caixa;
}
