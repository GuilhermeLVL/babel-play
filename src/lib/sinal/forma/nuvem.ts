import type { CenaDoSinal } from '../cenas';

/**
 * AS NUVENS: tudo o que não é a forma do tema (gravura, palavra, gráfico) vira uma lista de pontos. Quatro números por grão: x, y, a cor
 * (0 tinta, 1 destaque; -1 = a tinta, com o destaque passeando) e o brilho. O centro é o zero e `mx`, `my` dizem até onde ela vai.
 */
export interface Nuvem {
  pontos: Float32Array;
  mx: number;
  my: number;
}
type Sorteio = () => number;
const VARREDURA = -1;

/** O desenho vira uma lista de lugares cheios; a beira leva mais grãos, e uns poucos se soltam. */
function semear(
  n: number,
  w: number,
  h: number,
  tinta: (x: number, y: number) => number,
  naBeira: number,
  por: (x: number, y: number, cor: number, beira: boolean, solto: boolean) => readonly [number, number, number, number],
  sorte: Sorteio,
): Float32Array {
  const cheios: number[] = [];
  const beiras: number[] = [];
  const cheio = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : tinta(x, y));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = cheio(x, y);
      if (!v) continue;
      cheios.push(x, y, v);
      if (!(cheio(x - 1, y) && cheio(x + 1, y) && cheio(x, y - 1) && cheio(x, y + 1))) beiras.push(x, y, v);
    }
  const o = new Float32Array(n * 4);
  if (!cheios.length) return o;
  for (let i = 0; i < n; i++) {
    const beira = beiras.length > 0 && sorte() < naBeira;
    const l = beira ? beiras : cheios;
    const j = Math.floor((sorte() * l.length) / 3) * 3;
    const solto = sorte() < 0.035 ? sorte() ** 3 * 0.1 * w : 0;
    const g = sorte() * Math.PI * 2;
    o.set(
      por(l[j] + sorte() + Math.cos(g) * solto, l[j + 1] + sorte() + Math.sin(g) * solto, l[j + 2], beira, solto > 0),
      i * 4,
    );
  }
  return o;
}

/** A caixa do que está pintado, para o desenho encher o lugar seja qual for a margem do arquivo. */
function caixaDaTinta(d: Uint8ClampedArray, w: number, h: number) {
  let [x0, x1, y0, y1] = [w, 0, h, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 110) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  return x1 < x0
    ? null
    : { cx: (x0 + x1 + 1) / 2, cy: (y0 + y1 + 1) / 2, mx: (x1 - x0 + 1) / 2, my: (y1 - y0 + 1) / 2 };
}

/** Uma gravura do acervo: a tinta escura segue a cor da letra e a segunda tinta segue o destaque. */
export function nuvemDaGravura(d: Uint8ClampedArray, lado: number, n: number, sorte: Sorteio = Math.random): Nuvem {
  const c = caixaDaTinta(d, lado, lado);
  if (!c) return { pontos: new Float32Array(n * 4), mx: 1, my: 1 };
  const k = 1 / Math.max(c.mx, c.my);
  const tinta = (x: number, y: number) => {
    const i = (y * lado + x) * 4;
    return d[i + 3] > 110 ? (d[i] > 140 ? 2 : 1) : 0;
  };
  const pontos = semear(
    n,
    lado,
    lado,
    tinta,
    0.4,
    (x, y, cor, beira, solto) => [(x - c.cx) * k, (c.cy - y) * k, cor - 1, solto ? 0.35 : beira ? 1.05 : 0.42],
    sorte,
  );
  return { pontos, mx: c.mx * k, my: c.my * k };
}

/** A altura de uma cena pintada, na medida das formas: vai de -0,73 a 0,73. */
export const CENA_ALTA = 0.73;
/**
 * UMA CENA PINTADA (`cenas.ts`): a ilustração já vem separada em três mapas cinza no mesmo arquivo. Em cima, `w` por `h`, quantos grãos cabem em
 * cada lugar; embaixo, com metade do lado, a cor (0, 1 ou 2) e o mapa do que se mexe.
 *
 * Os grãos não são sorteados soltos: andam pela imagem em blocos vizinhos e caem a passos iguais de tinta. Assim ficam bem espalhados, sem os
 * montinhos e buracos do sorteio, e o traço fino aparece com os mesmos cem mil pontos.
 */
export function nuvemDaCena(
  d: Uint8ClampedArray,
  w: number,
  h: number,
  n: number,
  sorte: Sorteio = Math.random,
): Nuvem {
  const o = new Float32Array(n * 4);
  const v = (x: number, y: number) => d[(y * w + x) * 4];
  const BLOCO = 8;
  const [bx, by] = [Math.ceil(w / BLOCO), Math.ceil(h / BLOCO)];
  /** Os pixels na ordem do passeio: blocos em vaivém, e dentro do bloco também. */
  const ordem = new Uint32Array(w * h);
  let k = 0;
  for (let j = 0; j < by; j++)
    for (let a = 0; a < bx; a++) {
      const i = j % 2 ? bx - 1 - a : a;
      for (let q = 0; q < BLOCO; q++) {
        const x = i * BLOCO + (j % 2 ? BLOCO - 1 - q : q);
        if (x >= w) continue;
        for (let s = 0; s < BLOCO; s++) {
          const y = j * BLOCO + (q % 2 ? BLOCO - 1 - s : s);
          if (y < h) ordem[k++] = y * w + x;
        }
      }
    }
  let total = 0;
  for (let i = 0; i < k; i++) total += d[ordem[i] * 4];
  if (!total) return { pontos: o, mx: 1, my: CENA_ALTA };
  /* quem desenha menos grãos desenha os primeiros: eles têm de estar espalhados pela cena inteira */
  let salto = Math.floor(n * 0.618034) | 1;
  const mdc = (a: number, b: number): number => (b ? mdc(b, a % b) : a);
  while (mdc(salto, n) > 1) salto += 2;
  const passo = total / n;
  let soma = 0;
  let j = -1;
  const [mw, mh] = [w >> 1, h >> 1];
  const escala = (2 * CENA_ALTA) / h;
  for (let i = 0; i < n; i++) {
    const alvo = (i + sorte()) * passo;
    while (j < k - 1 && soma <= alvo) soma += d[ordem[++j] * 4];
    const [x, y] = [ordem[j] % w, Math.floor(ordem[j] / w)];
    const [px, py] = [Math.min(mw - 1, x >> 1), h + Math.min(mh - 1, y >> 1)];
    const cor = Math.round(v(px, py) / 127.5);
    const mapa = Math.round((v(mw + px, py) / 255) * 63);
    o.set(
      [
        (x + sorte() - w / 2) * escala,
        (h / 2 - y - sorte()) * escala,
        cor + 4 * mapa,
        0.62 + 0.4 * (d[ordem[j] * 4] / 255),
      ],
      ((i * salto) % n) * 4,
    );
  }
  return { pontos: o, mx: (w / h) * CENA_ALTA, my: CENA_ALTA };
}

export interface Escrita {
  linhas: readonly string[];
  /** A cor de cada linha: `null` = a tinta com o destaque passeando. */
  destaque: readonly (boolean | null)[];
  /** 0 = nítida, 1 = quase poeira. */
  borrao: number;
}
const CORPO = 200;
/** O que foi escrito, em pixels: é a única parte que precisa da página. */
export interface Tinta {
  d: Uint8ClampedArray<ArrayBuffer>;
  w: number;
  h: number;
}
export function pintarEscrita(e: Escrita, letra: string, peso: string): Tinta | null {
  const cv = document.createElement('canvas');
  const x = cv.getContext('2d', { willReadFrequently: true });
  if (!x) return null;
  const fonte = `${peso} ${CORPO}px ${letra}`;
  x.font = fonte;
  const largo = Math.max(1, ...e.linhas.map((l) => x.measureText(l).width));
  /* palavra comprida não pode virar um canvas gigante */
  const k = Math.min(1, 1500 / largo);
  cv.width = Math.ceil(largo * k + CORPO * k);
  cv.height = Math.ceil(CORPO * k * 1.12 * e.linhas.length + CORPO * k * 0.5);
  x.scale(k, k);
  x.font = fonte;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  /* a linha vai escrita no vermelho: 85 por linha dá para três */
  e.linhas.forEach((l, i) => {
    x.fillStyle = `rgb(${i * 85} 0 0)`;
    x.fillText(l, cv.width / k / 2, CORPO * (0.8 + i * 1.12));
  });
  const { width: w, height: h } = cv;
  return { d: x.getImageData(0, 0, w, h).data, w, h };
}
export function nuvemDaEscrita(e: Escrita, { d: data, w, h }: Tinta, n: number, sorte: Sorteio = Math.random): Nuvem {
  const c = caixaDaTinta(data, w, h);
  if (!c) return { pontos: new Float32Array(n * 4), mx: 1, my: 1 };
  const m = 1 / c.mx;
  const pontos = semear(
    n,
    w,
    h,
    (px, py) => (data[(py * w + px) * 4 + 3] > 120 ? 1 + Math.round(data[(py * w + px) * 4] / 85) : 0),
    0.22,
    (px, py, linha, beira, solto) => {
      const d = e.destaque[linha - 1];
      return [
        (px - c.cx) * m,
        (c.cy - py) * m,
        d === null || d === undefined ? VARREDURA : d ? 1 : 0,
        solto ? 0.35 : beira ? 1 : 0.62,
      ];
    },
    sorte,
  );
  if (e.borrao > 0) {
    /* a palavra que está indo embora solta poeira em volta, mas continua sendo lida: a maioria dos grãos fica na letra. A medida é a
       ALTURA da letra: pela largura, uma palavra comprida virava uma mancha */
    const alta = (c.my * m) / e.linhas.length;
    for (let i = 0; i < n; i++) {
      const solto = sorte() < e.borrao * 0.3;
      const g = sorte() * Math.PI * 2;
      const longe = e.borrao * alta * (solto ? 0.15 + 0.75 * sorte() ** 2 : 0.045 * Math.sqrt(sorte()));
      pontos[i * 4] += Math.cos(g) * longe;
      pontos[i * 4 + 1] += Math.sin(g) * longe;
      pontos[i * 4 + 3] *= solto ? 0.5 : 1 - 0.3 * e.borrao;
    }
  }
  return { pontos, mx: 1, my: c.my * m };
}

/* ── OS GRÁFICOS: `r` é a largura do lugar dividida pela altura; a altura vai de -1 a 1 ─────────────────────────────── */
type Grafico = Extract<CenaDoSinal, { tipo: 'colunas' | 'memoria' | 'mapa' | 'medida' }>;
export function nuvemDoGrafico(cena: Grafico, r: number, n: number, sorte: Sorteio = Math.random): Nuvem {
  const o = new Float32Array(n * 4);
  const poe = (i: number, x: number, y: number, cor: number, brilho: number) => o.set([x, y, cor, brilho], i * 4);
  const w = () => sorte() - 0.5;
  if (cena.tipo === 'colunas') {
    const teto = Math.max(1, cena.meta, ...cena.valores);
    const q = Math.max(1, cena.valores.length);
    const passo = (2 * r) / q;
    /* poucas colunas concentram todos os grãos: cada um acende menos, para a coluna não virar uma placa */
    const area = cena.valores.reduce((a, v) => a + (2 * v) / teto, 0) * passo * 0.52;
    const luz = Math.min(1, Math.max(0.1, (area / (4 * r)) * 3.2));
    /* cada coluna leva grãos na medida da altura; a linha do chão e a da meta, uma sobra */
    const soma = cena.valores.reduce((a, v) => a + v, 0);
    let ate = 0;
    const cortes = cena.valores.map((v) => (ate += soma ? v / soma : 1 / q));
    for (let i = 0; i < n; i++) {
      const s = sorte();
      if (s < 0.05) poe(i, w() * 2 * r, -1 + w() * 0.012, 0, 0.5);
      else if (s < 0.08 && cena.meta > 0) poe(i, w() * 2 * r, -1 + (2 * cena.meta) / teto + w() * 0.01, 1, 0.5);
      else if (soma) {
        const u = sorte();
        const j = Math.max(
          0,
          cortes.findIndex((c) => u <= c),
        );
        const alto = (2 * cena.valores[j]) / teto;
        const beira = sorte() < 0.3;
        const x = beira ? (sorte() < 0.5 ? -0.5 : 0.5) : w();
        poe(
          i,
          -r + passo * (j + 0.5 + x * 0.52),
          -1 + sorte() * alto,
          j === cena.sel ? 1 : 0,
          (beira ? 0.95 : 0.4) * luz,
        );
      }
    }
  } else if (cena.tipo === 'memoria') {
    const { linha, com, sem, salto } = cena;
    const M = Math.max(1, com.length - 1);
    const L = [0];
    for (let i = 1; i < linha.length; i++)
      L.push(L[i - 1] + Math.hypot((linha[i][0] - linha[i - 1][0]) * r, linha[i][1] - linha[i - 1][1]));
    const total = L[L.length - 1] || 1;
    for (let i = 0; i < n; i++) {
      const u = sorte();
      const s = sorte();
      const k = Math.round(u * M);
      const X = (v: number) => (v * 2 - 1) * r;
      const Y = (v: number) => v * 2 - 1;
      if (s < 0.46 && linha.length > 1) {
        const l = u * total;
        let j = 1;
        while (j < L.length - 1 && L[j] < l) j++;
        const f = (l - L[j - 1]) / (L[j] - L[j - 1] || 1);
        const px = linha[j - 1][0] + (linha[j][0] - linha[j - 1][0]) * f;
        const py = linha[j - 1][1] + (linha[j][1] - linha[j - 1][1]) * f;
        poe(i, X(px) + w() * 0.012, Y(py) + w() * w() * 0.09, px >= salto - 1e-6 ? 1 : 0, 0.75);
      } else if (s < 0.78) {
        const c = com[k] ?? 0;
        const z = sem[k] ?? 0;
        poe(i, X(u), Y(z + (c - z) * sorte()), c - z > 0.01 ? 1 : 0, 0.22);
      } else if (s < 0.95) poe(i, X(u), Y(sem[k] ?? 0) + w() * 0.02, 0, 0.45);
      else poe(i, X(u), (s < 0.975 ? -1 : 0) + w() * 0.01, 0, 0.3);
    }
  } else if (cena.tipo === 'mapa') {
    const q = Math.max(1, cena.pontos.length);
    for (let i = 0; i < n; i++) {
      const p = cena.pontos[i % q];
      if (!p) continue;
      const [px, py, firme] = p;
      const g = sorte() * Math.PI * 2;
      const longe = (0.03 + 0.07 * (1 - firme)) * (sorte() < 0.35 ? 0.35 : Math.sqrt(sorte()));
      poe(
        i,
        (px * 2 - 1) * r + Math.cos(g) * longe,
        1 - py * 2 + Math.sin(g) * longe,
        firme > 0.6 ? 1 : 0,
        0.3 + 0.5 * firme,
      );
    }
  } else {
    /* a medida: um anel que enche; o número do meio é da tela, escrito por cima */
    for (let i = 0; i < n; i++) {
      const v = sorte();
      const cheio = v < cena.fracao;
      const g = Math.PI / 2 - v * Math.PI * 2;
      const raio = 0.86 + w() * (cheio ? 0.1 : 0.03);
      poe(i, Math.cos(g) * raio, Math.sin(g) * raio, cheio ? 1 : 0, cheio ? 0.6 : 0.4);
    }
    return { pontos: o, mx: 1, my: 1 };
  }
  return { pontos: o, mx: r, my: 1 };
}

/** O anel e o texto juntos: metade dos grãos para cada um. */
export function juntar(a: Nuvem, b: Nuvem, escala: number): Nuvem {
  const o = a.pontos.slice();
  for (let i = 0; i < o.length; i += 8) {
    o[i] = b.pontos[i] * escala;
    o[i + 1] = b.pontos[i + 1] * escala;
    o[i + 2] = b.pontos[i + 2];
    o[i + 3] = b.pontos[i + 3];
  }
  return { pontos: o, mx: a.mx, my: a.my };
}

/** Tudo o que precisa de conta para virar nuvem, num pacote que pode ir para outra linha de execução. */
export type PedidoDeNuvem = { n: number } & (
  | { tipo: 'gravura'; d: Uint8ClampedArray<ArrayBuffer>; lado: number }
  | { tipo: 'cena'; d: Uint8ClampedArray<ArrayBuffer>; w: number; h: number }
  | { tipo: 'escrita'; e: Escrita; tinta: Tinta }
  | { tipo: 'grafico'; cena: Grafico; r: number; miolo: { e: Escrita; tinta: Tinta } | null }
);
export function fazerNuvem(p: PedidoDeNuvem): Nuvem {
  if (p.tipo === 'gravura') return nuvemDaGravura(p.d, p.lado, p.n);
  if (p.tipo === 'cena') return nuvemDaCena(p.d, p.w, p.h, p.n);
  if (p.tipo === 'escrita') return nuvemDaEscrita(p.e, p.tinta, p.n);
  const g = nuvemDoGrafico(p.cena, p.r, p.n);
  if (!p.miolo) return g;
  const n = nuvemDaEscrita(p.miolo.e, p.miolo.tinta, p.n);
  return juntar(g, n, Math.min(0.5, 0.42 / n.my));
}
