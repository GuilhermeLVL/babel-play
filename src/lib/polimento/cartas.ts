/**
 * AS CARTAS DA MESA (Memória) — virar, distribuir, juntar o par e recolher.
 *
 * As regras do movimento, e por quê:
 *   - A CARTA É UM OBJETO SÓ. A perspectiva vai dentro do `transform` de cada uma: com a perspectiva no tabuleiro, a carta da
 *     ponta virava torta e a do meio, reta.
 *   - A FACE TROCA DE PERFIL (90°), quando não há nada para ver: nem texto espelhado, nem meio-tom entre as duas cores.
 *   - O TOQUE RESPONDE NO PRIMEIRO QUADRO. A primeira metade começa andando; a de antes gastava 100 ms quase parada.
 *   - NADA AQUI SEGURA A JOGADA: quem espera é a regra do jogo (`compararEmMs`), nunca a animação.
 */
import { zoomDoCorpo } from '../zoomDoCorpo';
import { anima, EO, limpar, polido, reduz } from './base';

/** De frente até ficar de perfil, e do perfil até pousar. Juntas, bem menos que a menor espera do jogo (560 ms). */
const MEIA_VOLTA_MS = 130;
const POUSO_MS = 270;
/** A distribuição: cada carta leva `DISTRIBUI_MS` e sai `PASSO_MS` depois da anterior. */
export const DISTRIBUI_MS = 440;
export const PASSO_MS = 24;
/** O par se aproxima no máximo isto (menos que o vão entre as cartas, para não encostar na vizinha). */
export const PASSO_DO_PAR = 9;

const mexe = () => polido() && !reduz();
const DE_LONGE = 'perspective(720px)';

type Ponto = readonly [number, number];
const meio = (el: Element): Ponto => {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
};

/** O giro de cada carta, para um giro novo aposentar o anterior no meio do caminho. */
const giros = new WeakMap<Element, number>();

/**
 * Vira a carta. `trocar` põe a outra face, e roda exatamente quando a carta está de perfil. Um giro novo na mesma carta
 * aposenta este: ele não troca mais nada.
 */
export async function virarCarta(el: HTMLElement | null | undefined, trocar: () => void): Promise<void> {
  if (!el || !mexe()) return trocar();
  const n = (giros.get(el) ?? 0) + 1;
  giros.set(el, n);
  limpar(el);
  try {
    await anima(
      el,
      [{ transform: `${DE_LONGE} rotateY(0deg) scale(1)` }, { transform: `${DE_LONGE} rotateY(90deg) scale(1.06)` }],
      { d: MEIA_VOLTA_MS, e: 'cubic-bezier(0.35, 0.1, 0.8, 0.7)', fill: 'forwards' },
    ).finished;
  } catch {
    /* cancelada por um giro mais novo */
  }
  if (giros.get(el) !== n) return;
  trocar();
  limpar(el);
  /* Passa 5° do ponto e assenta: é o peso da carta batendo na mesa. */
  anima(
    el,
    [
      { transform: `${DE_LONGE} rotateY(-90deg) scale(1.06)`, easing: 'cubic-bezier(0.2, 0.5, 0.35, 1)' },
      { transform: `${DE_LONGE} rotateY(5deg) scale(1.01)`, offset: 0.62, easing: 'ease-in-out' },
      { transform: `${DE_LONGE} rotateY(0deg) scale(1)` },
    ],
    { d: POUSO_MS, e: 'linear' },
  );
}

/** O passo que leva `a` na direção de `b`, com no máximo `ate` px (menos quando estão quase juntos). */
export function passoAte(a: Ponto, b: Ponto, ate = PASSO_DO_PAR): [number, number] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.hypot(dx, dy);
  if (d < 1) return [0, 0];
  const n = Math.min(ate, d / 4);
  return [+((dx / d) * n).toFixed(2), +((dy / d) * n).toFixed(2)];
}

/** O PAR SE ENCONTRA: as duas dão um passo uma na direção da outra e voltam ao lugar. */
export function juntarPar(a: HTMLElement | null | undefined, b: HTMLElement | null | undefined): void {
  if (!a || !b || !mexe()) return;
  const [pa, pb] = [meio(a), meio(b)];
  const z = zoomDoCorpo(); // px da janela → px do body (zoom do A±)
  for (const [el, de, para] of [
    [a, pa, pb],
    [b, pb, pa],
  ] as const) {
    const [x, y] = passoAte(de, para).map((v) => v / z);
    anima(
      el,
      [
        { transform: 'translate(0, 0) scale(1)', easing: EO },
        { transform: `translate(${x}px, ${y}px) scale(1.04)`, offset: 0.34, easing: 'ease-in-out' },
        { transform: `translate(${-x * 0.16}px, ${-y * 0.16}px) scale(0.995)`, offset: 0.74, easing: 'ease-in-out' },
        { transform: 'translate(0, 0) scale(1)' },
      ],
      { d: 420, e: 'linear' },
    );
  }
}

/** De onde as cartas saem e para onde voltam: o desenho do baralho ao lado da mesa ou, sem ele, um monte embaixo dela. */
function lugarDoBaralho(mesa: Element): Ponto {
  const cena = mesa.closest('.st-mesa')?.querySelector('.st-mesa-cena');
  const r = cena?.getBoundingClientRect();
  if (r && r.width > 40 && r.height > 40) return [r.left + r.width / 2, r.top + r.height / 2];
  const m = mesa.getBoundingClientRect();
  return [m.left + m.width / 2, m.bottom + 60];
}

/** O tabuleiro rola por dentro e corta o que sai dele: enquanto as cartas viajam, ele deixa passar. */
function deixarPassar(mesa: Element, ms: number): void {
  const caixa = mesa.closest<HTMLElement>('.st-mesa-jogo');
  if (!caixa || caixa.scrollTop > 0) return;
  caixa.style.overflow = 'visible';
  window.setTimeout(() => (caixa.style.overflow = ''), ms);
}

/** DISTRIBUIR: as cartas saem do baralho uma a uma, em arco, e pousam no lugar delas. Já dá para virar no caminho. */
export function distribuir(mesa: Element | null, cartas: readonly HTMLElement[]): void {
  if (!mesa || !cartas.length || !mexe()) return;
  const [bx, by] = lugarDoBaralho(mesa);
  deixarPassar(mesa, DISTRIBUI_MS + PASSO_MS * cartas.length);
  const z = zoomDoCorpo();
  cartas.forEach(limpar); // uma distribuição já no ar falsearia a medida do lugar
  const lugares = cartas.map(meio); // as medidas todas antes das escritas
  cartas.forEach((el, i) => {
    const [x, y] = lugares[i];
    const [dx, dy] = [(bx - x) / z, (by - y) / z];
    const giro = (i % 2 ? 1 : -1) * (6 + (i % 5) * 2);
    anima(
      el,
      [
        { opacity: 0, transform: `translate(${dx}px, ${dy}px) rotate(${giro}deg) scale(0.62)` },
        { opacity: 1, offset: 0.12 },
        {
          transform: `translate(${dx * 0.42}px, ${dy * 0.42 - 26}px) rotate(${giro * 0.5}deg) scale(0.86)`,
          offset: 0.5,
        },
        { opacity: 1, transform: 'translate(0, 0) rotate(0deg) scale(1)' },
      ],
      /* Sai devagar o bastante para se ver de onde vem: com a curva de entrada de sempre, a carta já nascia quase no lugar. */
      { d: DISTRIBUI_MS, atraso: i * PASSO_MS, e: 'cubic-bezier(0.45, 0.15, 0.2, 1)' },
    );
  });
}

/**
 * RECOLHER: no fim, as cartas voltam para o baralho na mesma ordem. Cabe na pausa que o jogo já fazia antes da tela de fim:
 * `ms` é ela inteira, e a última carta chega antes de ela acabar.
 */
export function recolher(mesa: Element | null, cartas: readonly HTMLElement[], ms: number): void {
  if (!mesa || !cartas.length || !mexe()) return;
  const [bx, by] = lugarDoBaralho(mesa);
  const dura = 260;
  const passo = Math.min(12, (ms - dura) / cartas.length);
  deixarPassar(mesa, ms + 400);
  const z = zoomDoCorpo();
  cartas.forEach(limpar);
  const lugares = cartas.map(meio);
  cartas.forEach((el, i) => {
    const [x, y] = lugares[i];
    const [dx, dy] = [(bx - x) / z, (by - y) / z];
    anima(
      el,
      [
        { opacity: 1, transform: 'translate(0, 0) rotate(0deg) scale(1)' },
        { opacity: 1, offset: 0.7 },
        { opacity: 0, transform: `translate(${dx}px, ${dy}px) rotate(${i % 2 ? 8 : -8}deg) scale(0.5)` },
      ],
      { d: dura, atraso: i * passo, e: 'cubic-bezier(0.55, 0, 0.8, 0.45)', fill: 'forwards' },
    );
  });
}
