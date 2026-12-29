/**
 * O MOVIMENTO DO LEITOR que o CSS sozinho não faz: a página que se reacomoda, o destaque que anda e a SAÍDA do que o React
 * tira da tela. Tempos e curvas são os de `src/index.css` (`--mv-*`), escritos aqui porque a Web Animations API não lê
 * variável de CSS. Com menos movimento pedido (`movimentoReduzido`), nada disto se desloca.
 */
import { movimentoReduzido } from '../movimento/reduzido';
import { caminhoDoDestaque, type Linha } from './caminhoDoDestaque';

const TEMPO = { toque: 120, curto: 180, medio: 260, longo: 360 } as const;
const CURVA = {
  entra: 'cubic-bezier(.22, 1, .36, 1)',
  move: 'cubic-bezier(.25, 1, .5, 1)',
  gaveta: 'cubic-bezier(.32, .72, 0, 1)',
  sai: 'cubic-bezier(.4, 0, 1, 1)',
} as const;
/** Sair leva dois terços do tempo de entrar (`docs/movimento.md`). */
const saida = (entrada: number) => Math.round((entrada * 2) / 3);

const animar = (el: Element, quadros: Keyframe[], o: KeyframeAnimationOptions) => {
  try {
    return el.animate?.(quadros, o) ?? null;
  } catch {
    return null; /* navegador sem a API: a mudança acontece, só não se anima */
  }
};

/* ── a página ── */

/** Quanto a página anda quando a narração a vira: um empurrão na direção da leitura, não a página inteira. */
const EMPURRAO_PX = 28;

/** A página mudou de lugar no livro sem ninguém arrastá-la (a narração virou): entra do lado de onde o texto vem. */
export function entrarPagina(pagina: HTMLElement, sentido: 1 | -1, rolagem: boolean) {
  if (movimentoReduzido()) return;
  const eixo = rolagem ? 'Y' : 'X';
  animar(
    pagina,
    [
      { opacity: 0.1, transform: `translate${eixo}(${sentido * EMPURRAO_PX}px)` },
      { opacity: 1, transform: 'none' },
    ],
    { duration: TEMPO.medio, easing: CURVA.entra },
  );
}

/** Capítulo novo, ou o mesmo texto em outra largura (um painel abriu): as linhas mudaram todas, e a tinta volta aos poucos. */
export function assentarPagina(pagina: HTMLElement, de: number) {
  if (movimentoReduzido()) return;
  animar(pagina, [{ opacity: de }, { opacity: 1 }], { duration: TEMPO.medio, easing: 'ease-out' });
}

/* ── o destaque da frase narrada ── */

const DESTAQUE_MS = 300;

/** Anima as linhas do destaque novo (`grupos[i]` é a linha `i`) a partir das do anterior. */
export function andarDestaque(g: SVGElement, grupos: SVGElement[], antes: Linha[], depois: Linha[]) {
  if (movimentoReduzido()) return;
  const passos = caminhoDoDestaque(antes, depois);
  if (!passos) {
    animar(g, [{ opacity: 0 }, { opacity: 1 }], { duration: TEMPO.curto, easing: 'ease-out' });
    return;
  }
  passos.forEach((p, i) => {
    const el = grupos[i];
    el.style.transformBox = 'fill-box';
    el.style.transformOrigin = p.tipo === 'desenrola' && p.lado === 'direita' ? '100% 0' : '0 0';
    animar(
      el,
      [
        {
          transform:
            p.tipo === 'desliza'
              ? `translate(${p.dx}px, ${p.dy}px) scale(${p.sx}, ${p.sy})`
              : 'translate(0, 0) scale(0, 1)',
        },
        { transform: 'translate(0, 0) scale(1, 1)' },
      ],
      {
        duration: DESTAQUE_MS,
        delay: p.tipo === 'desenrola' ? p.atraso : 0,
        easing: CURVA.move,
        fill: 'backwards',
      },
    );
  });
}

/** O destaque da frase que acabou se apaga no lugar, por baixo do novo. */
export function apagarDestaque(camada: SVGElement, g: SVGElement) {
  if (movimentoReduzido()) return;
  const resto = g.cloneNode(true) as SVGElement;
  resto.removeAttribute('data-narracao'); /* quem procura a frase lida acha só a de agora */
  /* a bolinha é uma só, e já está na frase nova */
  for (const bola of resto.querySelectorAll('circle')) bola.remove();
  camada.prepend(resto);
  sumirCom(
    resto,
    animar(resto, [{ opacity: 1 }, { opacity: 0 }], { duration: TEMPO.curto, easing: 'ease-out' }),
    TEMPO.curto,
  );
}

/** Tira `el` quando a animação acaba; e, se a aba escondida a segurar, um pouco depois do prazo dela. */
function sumirCom(el: Element, a: Animation | null, ms: number) {
  const tirar = () => el.remove();
  if (!a) return tirar();
  a.onfinish = a.oncancel = tirar;
  setTimeout(tirar, ms + 400);
}

/* ── o que abre por cima da página ── */

export type JeitoDeSair = 'balao' | 'folha' | 'folha-de-cima' | 'gaveta' | 'esmaece' | 'desce';

const SAIDAS: Record<JeitoDeSair, { ms: number; curva: string; ate: Keyframe }> = {
  balao: { ms: saida(TEMPO.curto), curva: CURVA.sai, ate: { opacity: 0, transform: 'scale(0.97)' } },
  folha: { ms: saida(TEMPO.longo), curva: CURVA.sai, ate: { transform: 'translateY(100%)' } },
  'folha-de-cima': { ms: saida(TEMPO.longo), curva: CURVA.sai, ate: { transform: 'translateY(-100%)' } },
  gaveta: { ms: saida(TEMPO.medio), curva: CURVA.sai, ate: { opacity: 0, transform: 'translateX(24px)' } },
  esmaece: { ms: saida(TEMPO.medio), curva: 'ease-out', ate: { opacity: 0 } },
  desce: { ms: saida(TEMPO.curto), curva: CURVA.sai, ate: { opacity: 0, transform: 'translateY(8px)' } },
};
/** Uma lista enorme (o sumário de mil capítulos) custa mais para copiar do que a saída vale. */
const ELEMENTOS_DEMAIS = 1500;

/**
 * A SAÍDA DE CENA: o React tira o elemento na hora; uma cópia inerte dele fica no lugar por um instante e vai embora.
 * Chame na limpeza de um efeito de layout ou de um `ref` (o elemento ainda está na página). Se ele não saiu de verdade (o
 * `StrictMode` monta duas vezes) ou outro igual entrou no lugar (a seleção mudou, o balão foi refeito), nada acontece.
 */
export function sairDeCena(el: HTMLElement | null, jeito: JeitoDeSair, classeDaMoldura = '') {
  if (!el || movimentoReduzido()) return;
  const leitor = el.closest<HTMLElement>('.leitor');
  const caixa = el.getBoundingClientRect();
  if (!leitor || !caixa.width || !caixa.height || el.getElementsByTagName('*').length > ELEMENTOS_DEMAIS) return;
  const { zIndex, transformOrigin } = getComputedStyle(el);
  const copia = el.cloneNode(true) as HTMLElement;
  /* A cópia não é encontrada por ninguém: nem leitor de tela, nem teste, nem o palco das partículas, que segue as cenas. */
  for (const n of [copia, ...copia.querySelectorAll<HTMLElement>('*')])
    for (const a of ['id', 'data-testid', 'data-guia', 'for', 'name', 'autofocus']) n.removeAttribute(a);
  for (const n of copia.querySelectorAll<HTMLElement>('[data-cena-sinal], canvas, iframe')) {
    n.removeAttribute('data-cena-sinal');
    n.style.visibility = 'hidden';
  }
  Object.assign(copia.style, {
    position: 'relative',
    inset: 'auto',
    width: '100%',
    height: '100%',
    maxHeight: 'none',
    margin: '0',
    animation: 'none',
  });
  const moldura = document.createElement('div');
  moldura.className = `leitor-fantasma ${classeDaMoldura}`.trim();
  moldura.setAttribute('aria-hidden', 'true');
  moldura.inert = true;
  Object.assign(moldura.style, {
    left: `${caixa.left}px`,
    top: `${caixa.top}px`,
    width: `${caixa.width}px`,
    height: `${caixa.height}px`,
    zIndex: zIndex === 'auto' ? '5' : zIndex,
    transformOrigin,
  });
  const folha = jeito === 'folha' || jeito === 'folha-de-cima';
  /* A folha some por trás da borda em que se apoia (a barra do pé), sem passar por cima dela; a sombra do outro lado fica. */
  if (folha) moldura.style.clipPath = jeito === 'folha' ? 'inset(-48px -48px 0)' : 'inset(0 -48px -48px)';
  moldura.append(copia);
  const rolado = el.scrollTop;
  const familia = el.classList[0];
  queueMicrotask(() => {
    if (el.isConnected || !leitor.isConnected) return;
    if (familia && leitor.querySelector(`.${CSS.escape(familia)}`)) return;
    leitor.append(moldura);
    if (rolado) copia.scrollTop = rolado;
    const s = SAIDAS[jeito];
    sumirCom(
      moldura,
      animar(folha ? copia : moldura, [{ opacity: 1, transform: 'none' }, s.ate], {
        duration: s.ms,
        easing: s.curva,
        fill: 'forwards',
      }),
      s.ms,
    );
  });
}

/** Para um elemento sem componente próprio: `ref={saidaComo('gaveta')}`, criado uma vez, fora do componente. */
export const saidaComo =
  (jeito: JeitoDeSair | (() => JeitoDeSair)) =>
  (el: HTMLElement | null): (() => void) | undefined =>
    el ? () => sairDeCena(el, typeof jeito === 'function' ? jeito() : jeito) : undefined;

/** O cartão já aberto foi para outra palavra: nasce de novo dela, mais depressa que na primeira vez. */
export function renascer(el: HTMLElement | null) {
  if (!el || movimentoReduzido()) return;
  animar(
    el,
    [
      { opacity: 0.4, transform: 'scale(0.97)' },
      { opacity: 1, transform: 'none' },
    ],
    { duration: TEMPO.curto, easing: CURVA.entra },
  );
}
