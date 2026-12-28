/** ONDE A FRASE DO GUIA FICA: encostada no botão, sem cobrir o que a pessoa está lendo quando há espaço livre em volta dele. */
export interface Caixa {
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** Quanto incomoda ser coberta (1 = texto; menos que isso, enfeite). */
  peso?: number;
}
/** Entre a frase e o botão: as partículas correm a 9 px do contorno. */
const FOLGA = 16;
/** Colada no botão só há texto? Ela pode se afastar até aqui, de passo em passo, para achar uma linha livre. */
const LONGE = 132;
const PASSO = 12;
/** Entre a frase e a beira da janela. */
const MARGEM = 10;

const cobre = (x: number, y: number, w: number, h: number, c: Caixa): number =>
  Math.max(0, Math.min(x + w, c.right) - Math.max(x, c.left)) *
  Math.max(0, Math.min(y + h, c.bottom) - Math.max(y, c.top)) *
  (c.peso ?? 1);

/**
 * O canto (x, y) da frase de `w` × `h`. Embaixo é o lugar de sempre; ele só muda quando outro cobre menos. Sem lugar livre
 * nenhum, fica no que cobre menos.
 */
export function lugarDaFrase(
  alvo: Caixa,
  w: number,
  h: number,
  janela: { w: number; h: number },
  ocupadas: readonly Caixa[],
): { x: number; y: number } {
  const larg = alvo.right - alvo.left;
  const alto = alvo.bottom - alvo.top;
  const dentro = (v: number, t: number, total: number) => Math.max(MARGEM, Math.min(total - t - MARGEM, v));
  const noMeio = alvo.left + larg / 2 - w / 2;
  /* de cima a baixo na coluna do botão: no meio dele, ou alinhada a uma das pontas */
  const colunas = larg < w ? [alvo.left, noMeio, alvo.right - w] : [noMeio, alvo.left, alvo.right - w];
  const embaixo = alvo.bottom + FOLGA;
  const emcima = alvo.top - h - FOLGA;
  const aoLado = dentro(alvo.top + alto / 2 - h / 2, h, janela.h);
  const candidatos: { x: number; y: number; longe: number }[] = [];
  const naColuna = (y: number, longe: number) => {
    for (const x of colunas) candidatos.push({ x: dentro(x, w, janela.w), y, longe });
  };
  naColuna(embaixo, 0);
  naColuna(emcima, 0);
  candidatos.push({ x: alvo.right + FOLGA, y: aoLado, longe: 0 }, { x: alvo.left - w - FOLGA, y: aoLado, longe: 0 });
  for (let d = PASSO; d <= LONGE; d += PASSO) {
    naColuna(embaixo + d, d);
    naColuna(emcima - d, d);
  }
  let melhor = candidatos[0];
  let menor = Infinity;
  for (const c of candidatos) {
    const cabe =
      c.x >= MARGEM - 1 && c.y >= MARGEM - 1 && c.x + w <= janela.w - MARGEM + 1 && c.y + h <= janela.h - MARGEM + 1;
    /* afastar-se custa, mas menos que tapar um quarto da frase em texto */
    let custo = (cabe ? 0 : 1e9) + (c.longe / LONGE) * w * h * 0.25;
    for (const o of ocupadas) custo += cobre(c.x, c.y, w, h, o);
    /* um roçar de borda não vale a mudança: o primeiro lugar da lista ganha o empate */
    if (custo < menor - w * h * 0.02) {
      menor = custo;
      melhor = c;
    }
  }
  return { x: melhor.x, y: melhor.y };
}
