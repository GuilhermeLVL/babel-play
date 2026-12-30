import { desenho } from '../desenhos';
import type { ObjetoDaCena } from './tipos';

export const POR_GRAO = 5;
/** Um objeto em bolinhas: `POR_GRAO` números por bolinha (x, y, raio, cor, beira), em fração do lado; a base do desenho encosta em y = 0,5. */
export interface Gravura {
  pontos: Float32Array;
  /** Largura dividida pela altura do que está desenhado. */
  forma: number;
}
const prontas = new Map<string, Promise<Gravura>>();

/** Uma retícula de jornal: a folha vira uma grade em quincôncio, e a bolinha cresce com a tinta que há embaixo dela. */
export function reticular(d: Uint8ClampedArray, L: number, linhas: number): Gravura {
  let [x0, x1, y0, y1] = [L, 0, L, 0];
  for (let y = 0; y < L; y++)
    for (let x = 0; x < L; x++)
      if (d[(y * L + x) * 4 + 3] > 110) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (x1 <= x0 || y1 <= y0) return { pontos: new Float32Array(0), forma: 1 };
  const alto = y1 - y0 + 1;
  const largo = x1 - x0 + 1;
  const passo = alto / linhas;
  /* a grade inteira primeiro: é olhando as vizinhas que se sabe quem está na beira */
  const colunas = Math.ceil(largo / passo) + 1;
  const cheio = new Float32Array(linhas * colunas);
  const quente = new Uint8Array(linhas * colunas);
  for (let j = 0; j < linhas; j++)
    for (let i = 0; i < colunas; i++) {
      const ax = Math.floor(x0 + (i + (j % 2 ? 0.5 : 0)) * passo);
      const ay = Math.floor(y0 + j * passo);
      let [tinta, cor, n] = [0, 0, 0];
      for (let y = ay; y < ay + passo; y++)
        for (let x = ax; x < ax + passo; x++) {
          n++;
          if (x >= L || y >= L) continue;
          const k = (y * L + x) * 4;
          tinta += d[k + 3] / 255;
          if (d[k] > 140) cor += d[k + 3] / 255;
        }
      cheio[j * colunas + i] = tinta / Math.max(1, n);
      quente[j * colunas + i] = cor / tinta > 0.5 ? 1 : 0;
    }
  const tem = (j: number, i: number, cor: number) =>
    j >= 0 && j < linhas && i >= 0 && i < colunas && cheio[j * colunas + i] > 0.42 && quente[j * colunas + i] === cor;
  const pontos: number[] = [];
  for (let j = 0; j < linhas; j++)
    for (let i = 0; i < colunas; i++) {
      const c = cheio[j * colunas + i];
      if (c < 0.24) continue;
      const cor = quente[j * colunas + i];
      const l = j % 2 ? i : i - 1;
      let vizinhas = 0;
      for (const [b, a] of [
        [j, i - 1],
        [j, i + 1],
        [j - 1, l],
        [j - 1, l + 1],
        [j + 1, l],
        [j + 1, l + 1],
      ])
        if (tem(b, a, cor)) vizinhas++;
      pontos.push(
        ((i + (j % 2 ? 1 : 0.5)) * passo - largo / 2) / alto,
        ((j + 0.5) * passo) / alto - 0.5,
        (Math.sqrt(Math.min(1, c * 1.1)) * 0.5) / linhas,
        cor,
        vizinhas > 5 ? 0 : 1,
      );
    }
  return { pontos: new Float32Array(pontos), forma: largo / alto };
}

async function abrir(o: ObjetoDaCena, linhas: number): Promise<Gravura> {
  if (o.gravura) {
    const c = await desenho(o.gravura);
    const x = c.getContext('2d', { willReadFrequently: true });
    return x
      ? reticular(x.getImageData(0, 0, c.width, c.height).data, c.width, linhas)
      : { pontos: new Float32Array(0), forma: 1 };
  }
  const L = 420;
  const c = document.createElement('canvas');
  c.width = c.height = L;
  const x = c.getContext('2d', { willReadFrequently: true });
  if (!x || !o.escrita) return { pontos: new Float32Array(0), forma: 1 };
  x.font = `italic 700 100px Georgia, 'Times New Roman', serif`;
  const cabe = (L * 0.98) / x.measureText(o.escrita).width;
  x.font = `italic 700 ${Math.floor(100 * cabe)}px Georgia, 'Times New Roman', serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(o.escrita, L / 2, L / 2);
  const g = reticular(x.getImageData(0, 0, L, L).data, L, linhas);
  /* letra é para ler: cheia, sem miolo ralo */
  for (let i = POR_GRAO - 1; i < g.pontos.length; i += POR_GRAO) g.pontos[i] = 1;
  return g;
}

/** `linhas`: quantas fileiras de bolinhas cabem na altura do objeto. */
export function gravura(o: ObjetoDaCena, linhas: number): Promise<Gravura> {
  const chave = `${o.gravura ?? o.escrita}|${linhas}`;
  const pronta = prontas.get(chave);
  if (pronta) return pronta;
  const nova = abrir(o, linhas).catch((e: unknown) => {
    prontas.delete(chave);
    throw e;
  });
  prontas.set(chave, nova);
  return nova;
}
