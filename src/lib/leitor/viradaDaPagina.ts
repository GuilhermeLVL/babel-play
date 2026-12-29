/**
 * COMO A PÁGINA DO LIVRO VIRA, no jeito do tema (`core/sinal/jeitoDoTema.ts`). O jeito `desliza` é o do próprio paginador e não
 * passa por aqui.
 *
 * A folha e a pilha precisam das duas páginas à vista, e o capítulo é um documento só: o navegador fotografa a de antes, a página
 * troca na hora, e as duas fotos se movem na placa de vídeo (View Transitions). Só a página do livro entra na foto; a barra, o
 * narrador e o resto continuam vivos. Onde a API não existe, a página desliza como sempre.
 */
import type { OpcaoDe } from '../../core/sinal/jeitoDoTema';
import { CURVA } from '../movimento/tempos';

export type JeitoDaPagina = OpcaoDe<'pagina'>;
interface Folha {
  quadros: Keyframe[];
  ms: number;
  curva: string;
}

/**
 * Os quadros das duas páginas. `lado`: 1 = a folha sai para a esquerda (avançar, da esquerda para a direita). `largura` (px): a
 * folha larga é vista de mais longe, ou a ponta dela crescia para cima de quem lê.
 */
export function quadrosDaVirada(
  jeito: 'folha' | 'pilha',
  sentido: 1 | -1,
  lado: 1 | -1,
  largura = 0,
): { velha: Folha; nova: Folha; porCima: 'velha' | 'nova' } {
  const avanca = sentido > 0;
  const tras = (q: Keyframe[]) => (avanca ? q : [...q].reverse().map((k) => ({ ...k })));
  /* voltar é o mesmo gesto ao contrário: a folha que saiu volta por cima */
  const [ms, curva] = jeito === 'folha' ? [440, 'cubic-bezier(.45, .05, .35, 1)'] : [340, CURVA.move];
  const longe = `perspective(${Math.max(900, Math.round(largura * 4))}px)`;
  const sai: Keyframe[] =
    jeito === 'folha'
      ? [
          { transform: `${longe} rotateY(0deg)`, filter: 'brightness(1)' },
          { transform: `${longe} rotateY(${-96 * lado}deg)`, filter: 'brightness(.84)' },
        ]
      : [
          /* sai inteira e opaca: meio transparente, as duas páginas se liam uma por cima da outra */
          { transform: 'none' },
          { transform: `translate(${-106 * lado}%, -3%) rotate(${-5 * lado}deg)` },
        ];
  const fica: Keyframe[] =
    jeito === 'folha'
      ? [{ filter: 'brightness(.93)' }, { filter: 'brightness(1)' }]
      : [
          { transform: 'scale(.94)', opacity: 0.4 },
          { transform: 'none', opacity: 1 },
        ];
  const deCima = { quadros: tras(sai), ms, curva };
  const deBaixo = { quadros: tras(fica), ms, curva };
  return avanca
    ? { velha: deCima, nova: deBaixo, porCima: 'velha' }
    : { velha: deBaixo, nova: deCima, porCima: 'nova' };
}

type ComTransicao = Document & {
  startViewTransition?: (muda: () => void) => {
    ready: Promise<void>;
    updateCallbackDone: Promise<void>;
    finished: Promise<void>;
  };
};
const NOME = 'frasy-pagina';
export const viraComFoto = (): boolean =>
  typeof (document as ComTransicao).startViewTransition === 'function' && !document.documentElement.dataset.pagina;

/** Vira com as duas páginas à vista. `muda` troca a página na hora e devolve quando o paginador a deu por virada. */
export async function virarComFoto(
  pagina: HTMLElement,
  jeito: 'folha' | 'pilha',
  sentido: 1 | -1,
  muda: () => Promise<unknown>,
): Promise<void> {
  const raiz = document.documentElement;
  const lado = document.documentElement.dir === 'rtl' ? -1 : 1;
  const { velha, nova, porCima } = quadrosDaVirada(jeito, sentido, lado, pagina.clientWidth);
  const eraNome = pagina.style.viewTransitionName;
  pagina.style.viewTransitionName = NOME;
  /* `data-pagina` tira o resto da tela da foto e diz quem fica por cima (`leitor.css`) */
  raiz.dataset.pagina = porCima;
  let virou: Promise<unknown> = Promise.resolve();
  const t = (document as ComTransicao).startViewTransition!(() => {
    virou = muda();
  });
  t.ready
    .then(() => {
      for (const [quem, f] of [
        ['old', velha],
        ['new', nova],
      ] as const)
        raiz.animate(f.quadros, {
          duration: f.ms,
          easing: f.curva,
          fill: 'both',
          pseudoElement: `::view-transition-${quem}(${NOME})`,
        });
    })
    .catch(() => undefined); /* aba escondida: a página já virou, sem animação */
  await t.updateCallbackDone.catch(() => undefined);
  await virou;
  await t.finished.catch(() => undefined);
  pagina.style.viewTransitionName = eraNome;
  delete raiz.dataset.pagina;
}

/** Os blocos que entram um depois do outro, e o passo entre eles. Página de muitas linhas não demora mais por isso. */
const BLOCOS = 14;
const PASSO_MS = 24;

/** Linha a linha: a página já trocou, e os blocos dela chegam em cascata, do alto para baixo. */
export function entrarLinhaALinha(blocos: readonly Element[], sentido: 1 | -1): void {
  const lado = document.documentElement.dir === 'rtl' ? -1 : 1;
  blocos.slice(0, BLOCOS).forEach((b, i) =>
    b.animate?.(
      [
        { opacity: 0, transform: `translateX(${22 * sentido * lado}px)` },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 240, delay: i * PASSO_MS, easing: CURVA.entra, fill: 'backwards' },
    ),
  );
}

/** Os blocos de texto que a página à vista mostra. */
export function blocosAVista(range: Range | undefined): Element[] {
  const doc = range?.startContainer.ownerDocument;
  if (!range || !doc) return [];
  return [...doc.body.querySelectorAll('p, li, blockquote, h1, h2, h3, h4, h5, h6, img, table, pre')].filter(
    (b) => range.intersectsNode(b) && !b.querySelector('p, li, blockquote'),
  );
}
