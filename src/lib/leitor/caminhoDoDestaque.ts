/**
 * POR ONDE O DESTAQUE DA NARRAÇÃO ANDA — puro (geometria, sem DOM). O destaque da frase nova não aparece do nada: a
 * primeira linha dela sai de onde a voz estava (o fim da frase anterior) e as outras se desenrolam no sentido da leitura,
 * uma logo atrás da outra. Voltar uma frase faz o caminho inverso. Longe demais (outra coluna, outra página, um salto no
 * texto), não há caminho a mostrar: `null`, e o destaque só esmaece.
 */
export interface Linha {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type PassoDaLinha =
  /** Vem de outro lugar: o deslocamento (px) e a escala com que a linha começa. */
  | { tipo: 'desliza'; dx: number; dy: number; sx: number; sy: number }
  /** Abre-se a partir de um lado, depois de `atraso` ms. */
  | { tipo: 'desenrola'; atraso: number; lado: 'esquerda' | 'direita' };

/** Até quantas alturas de linha de distância o olho ainda acompanha o destaque. Um título e o espaço dele cabem. */
const PERTO = 4;
/** Entre uma linha e a seguinte, e o máximo somado: frase longa não pode atrasar a leitura. */
const CASCATA_MS = 45;
const CASCATA_MAXIMA_MS = 180;

const mesmaColuna = (a: Linha, b: Linha) => a.x < b.x + b.w && b.x < a.x + a.w;

export function caminhoDoDestaque(antes: readonly Linha[], depois: readonly Linha[]): PassoDaLinha[] | null {
  if (!antes.length || !depois.length) return null;
  const fim = antes[antes.length - 1];
  const comeco = depois[0];
  const avanca = comeco.y > antes[0].y + 1 || (Math.abs(comeco.y - antes[0].y) <= 1 && comeco.x >= antes[0].x);
  const de = avanca ? fim : antes[0];
  const para = avanca ? 0 : depois.length - 1;
  const alvo = depois[para];
  const altura = Math.max(de.h, alvo.h);
  const passo = Math.abs(alvo.y - de.y);
  const vao = Math.max(alvo.x - (de.x + de.w), de.x - (alvo.x + alvo.w));
  /* Na mesma linha a frase continua ao lado; em outra, as duas têm de dividir a coluna. */
  if (passo > altura * PERTO) return null;
  if (passo <= altura * 0.5 ? vao > altura * PERTO : !mesmaColuna(de, alvo) && !vizinhas(antes, depois)) return null;
  return depois.map((l, i): PassoDaLinha => {
    if (i === para)
      return {
        tipo: 'desliza',
        dx: de.x - l.x,
        dy: de.y - l.y,
        sx: de.w / Math.max(1, l.w),
        sy: de.h / Math.max(1, l.h),
      };
    const ordem = Math.abs(i - para);
    return {
      tipo: 'desenrola',
      atraso: Math.min(CASCATA_MAXIMA_MS, ordem * CASCATA_MS),
      lado: avanca ? 'esquerda' : 'direita',
    };
  });
}

/** A frase curta no fim de uma linha e a seguinte no começo da outra não se cruzam, mas a coluna é a mesma. */
function vizinhas(antes: readonly Linha[], depois: readonly Linha[]): boolean {
  const faixa = (l: readonly Linha[]) => [Math.min(...l.map((a) => a.x)), Math.max(...l.map((a) => a.x + a.w))];
  const [a0, a1] = faixa(antes);
  const [b0, b1] = faixa(depois);
  const vao = Math.max(a0, b0) - Math.min(a1, b1);
  return vao < Math.max(a1 - a0, b1 - b0) * 0.5;
}
