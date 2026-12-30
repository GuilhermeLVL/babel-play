import { acaso, GIRO, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha } from '../tipos';

/**
 * GIZ: a sala de aula depois que a turma saiu. O quadro continua a aula sozinho: o giz risca um desenho traço por traço, espera, e o
 * apagador passa e leva tudo em pó, que cai na calha. No meio do quadro mora a onda do som. A janela deita a luz do dia no quadro, com a
 * sombra das folhas do galho lá de fora; o frasco borbulha, o relógio anda.
 *
 * O dia anda, devagar: a manhã de sol, a chuva lá fora, e o fim da tarde, com a luz comprida e dourada. De vez em quando um avião de
 * papel atravessa a sala, e um pé de vento traz folhas pela janela.
 */
/** Quanto vale agora cada hora do dia (0 a 1): um minuto cada, com a passagem macia. */
const hora = (f: Folha, k: number) => {
  const d = Math.abs(((((f.t / 60 + 0.2 - k) % 3) + 3) % 3) - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const CHUVA = 1;
const TARDE = 2;
const estreita = (f: Folha) => f.w < 700 * f.u;

/* ── O quadro ──────────────────────────────────────────────────────────────────────────────────────────────────────────── */
interface Quadro {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
const quadro = (f: Folha): Quadro => {
  const anda = -f.olhar * 3 * f.u;
  const cel = estreita(f);
  return {
    x0: f.lugar.x + anda - f.w * (cel ? 0.45 : 0.345),
    x1: f.lugar.x + anda + f.w * (cel ? 0.45 : 0.375),
    y0: f.topo + 14 * f.u,
    y1: f.chao - 16 * f.u,
  };
};

/* ── As lições: traços de verdade, já repartidos em grãos de giz ── */
type Ponto = readonly [number, number];
interface Traco {
  cor: Cor;
  pontos: readonly Ponto[];
}
const arco = (x: number, y: number, rx: number, ry = rx, de = 0, ate = 1): Ponto[] => {
  const n = Math.max(8, Math.round((Math.abs(ate - de) * (rx + ry)) / 2.4));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = mist(de, ate, i / n) * TAU;
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry] as const;
  });
};
const curva = (p: readonly Ponto[]): Ponto[] => {
  const o: Ponto[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      const em = (j: 0 | 1) =>
        0.5 *
        (2 * b[j] +
          (c[j] - a[j]) * t +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
          (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      o.push([em(0), em(1)]);
    }
  }
  o.push(p[p.length - 1]);
  return o;
};
const reta = (...p: Ponto[]): Ponto[] => p;
/** A hachura de quem pinta com giz: riscos inclinados dentro de uma forma. */
const hachura = (cor: Cor, dentro: (x: number, y: number) => boolean, L: number, A: number, passo = 6.5): Traco[] => {
  const o: Traco[] = [];
  for (let k = -L - A; k < L + A; k += passo) {
    let de: Ponto | null = null;
    let ate: Ponto = [0, 0];
    for (let y = -A; y <= A; y += 2) {
      const x = k + y * 0.7;
      if (dentro(x, y)) {
        de ??= [x, y];
        ate = [x, y];
      }
    }
    if (de && ate[1] - de[1] > 3) o.push({ cor, pontos: o.length % 2 ? [ate, de] : [de, ate] });
  }
  return o;
};
/** Rabisco no lugar de letra: a palavra que se lê de longe, sem dizer nada. */
const rabisco = (x: number, y: number, l: number, cor: Cor = 0): Traco => ({
  cor,
  pontos: Array.from(
    { length: Math.round(l / 2) },
    (_, i) => [x + i * 2, y + Math.sin(i * 1.7) * 2.6 + Math.sin(i * 0.6) * 1.2] as const,
  ),
});
const folhinha = (x: number, y: number, l: number, a: number): Ponto[] =>
  curva([
    [x, y],
    [x + Math.cos(a - 0.42) * l * 0.6, y + Math.sin(a - 0.42) * l * 0.6],
    [x + Math.cos(a) * l, y + Math.sin(a) * l],
    [x + Math.cos(a + 0.42) * l * 0.6, y + Math.sin(a + 0.42) * l * 0.6],
    [x, y],
  ]);

/** x, y, em que ponto do desenho é riscado (0 a 1), cor. */
const POR_GIZ = 4;
function riscar(tracos: readonly Traco[]): Float32Array {
  const m: number[] = [];
  for (const { cor, pontos } of tracos) {
    let sobra = 0;
    for (let i = 1; i < pontos.length; i++) {
      const [ax, ay] = pontos[i - 1];
      const [bx, by] = pontos[i];
      const l = Math.hypot(bx - ax, by - ay);
      for (; sobra <= l; sobra += 2.9) m.push(mist(ax, bx, l ? sobra / l : 0), mist(ay, by, l ? sobra / l : 0), 0, cor);
      sobra -= l;
    }
  }
  const n = m.length / POR_GIZ;
  for (let i = 0; i < n; i++) m[i * POR_GIZ + 2] = i / n;
  return Float32Array.from(m);
}
/** Cada lição cabe em 250 por 180 unidades, em volta do zero. */
const FLOR = riscar([
  { cor: 0, pontos: reta([-86, 44], [86, 44]) },
  {
    cor: 1,
    pontos: curva([
      [0, 44],
      [-3, 12],
      [3, -18],
      [0, -40],
    ]),
  },
  { cor: 1, pontos: folhinha(-1, 18, 46, -2.6) },
  { cor: 1, pontos: folhinha(1, 4, 44, -0.5) },
  { cor: 1, pontos: reta([-1, 18], [-30, 1]) },
  { cor: 1, pontos: reta([1, 4], [28, -11]) },
  { cor: 0, pontos: arco(0, -54, 11) },
  ...Array.from(
    { length: 8 },
    (_, i): Traco => ({
      cor: 2,
      pontos: folhinha(Math.cos((i * TAU) / 8) * 12, -54 + Math.sin((i * TAU) / 8) * 12, 25, (i * TAU) / 8),
    }),
  ),
  {
    cor: 0,
    pontos: curva([
      [0, 45],
      [-3, 60],
      [-20, 70],
      [-26, 84],
    ]),
  },
  {
    cor: 0,
    pontos: curva([
      [0, 45],
      [2, 62],
      [-3, 76],
      [2, 88],
    ]),
  },
  {
    cor: 0,
    pontos: curva([
      [1, 46],
      [8, 60],
      [24, 66],
      [32, 80],
    ]),
  },
  { cor: 0, pontos: reta([42, -62], [66, -70]) },
  rabisco(71, -72, 44),
  { cor: 0, pontos: reta([-46, -4], [-64, -20]) },
  rabisco(-112, -24, 42),
  { cor: 0, pontos: reta([30, 74], [54, 72]) },
  rabisco(60, 72, 40),
]);
const TRIANGULO = riscar([
  { cor: 0, pontos: reta([-34, 20], [38, 20], [-34, -34], [-34, 20]) },
  { cor: 0, pontos: reta([-34, 10], [-24, 10], [-24, 20]) },
  { cor: 1, pontos: reta([-34, 20], [-34, 88], [38, 88], [38, 20]) },
  ...hachura(1, (x, y) => x > -31 && x < 35 && y > 23 && y < 85, 60, 90, 9),
  { cor: 2, pontos: reta([-34, 20], [-88, 20], [-88, -34], [-34, -34]) },
  ...hachura(2, (x, y) => x > -85 && x < -37 && y > -31 && y < 17, 100, 60, 9),
  { cor: 0, pontos: reta([38, 20], [92, -52], [20, -88 - 18], [-34, -34]) },
  rabisco(56, 34, 58, 0),
  rabisco(56, 50, 40, 1),
  rabisco(56, 66, 50, 2),
  { cor: 0, pontos: reta([54, 78], [112, 78]) },
]);
const CIRCULO = riscar([
  { cor: 0, pontos: reta([-118, 0], [118, 0]) },
  { cor: 0, pontos: reta([-62, -72], [-62, 72]) },
  { cor: 0, pontos: arco(-62, 0, 48) },
  { cor: 1, pontos: reta([-62, 0], [-28, -34]) },
  { cor: 1, pontos: arco(-62, 0, 16, 16, 0, -0.125) },
  { cor: 2, pontos: reta([-28, -34], [-28, 0]) },
  { cor: 0, pontos: reta([-28, -34], [14, -34]) },
  {
    cor: 2,
    pontos: Array.from({ length: 60 }, (_, i) => [2 + i * 1.95, -Math.sin((i / 59) * TAU + 0.05) * 48] as const),
  },
  ...[30, 60, 90].map((x): Traco => ({ cor: 0, pontos: reta([x, -5], [x, 5]) })),
  { cor: 0, pontos: reta([110, -6], [118, 0], [110, 6]) },
  rabisco(24, 68, 62, 0),
  rabisco(-20, -66, 40, 1),
]);
const PLANETAS = riscar([
  { cor: 1, pontos: arco(-92, 0, 21) },
  ...Array.from({ length: 10 }, (_, i): Traco => {
    const a = (i / 10) * TAU;
    return {
      cor: 1,
      pontos: reta([-92 + Math.cos(a) * 27, Math.sin(a) * 27], [-92 + Math.cos(a) * 36, Math.sin(a) * 36]),
    };
  }),
  ...[56, 92, 138, 186].map(
    (r, i): Traco => ({ cor: 0, pontos: arco(-92, 0, r, r * 0.92, -0.13 + i * 0.022, 0.13 - i * 0.022) }),
  ),
  { cor: 0, pontos: arco(-39, -14, 6) },
  { cor: 2, pontos: arco(-3, 20, 9) },
  ...hachura(2, (x, y) => Math.hypot(x + 3, y - 20) < 8, 40, 40, 5),
  { cor: 0, pontos: arco(43, -24, 14) },
  {
    cor: 0,
    pontos: curva([
      [30, -27],
      [40, -22],
      [56, -26],
    ]),
  },
  {
    cor: 0,
    pontos: curva([
      [31, -20],
      [42, -15],
      [55, -19],
    ]),
  },
  { cor: 1, pontos: arco(92, 22, 13) },
  { cor: 2, pontos: arco(92, 22, 27, 7, 0.44, 1.06) },
  rabisco(-4, 44, 34),
  rabisco(70, 50, 44),
  rabisco(28, -52, 36),
]);
const VULCAO = riscar([
  {
    cor: 0,
    pontos: curva([
      [-112, 52],
      [-66, 34],
      [-34, -4],
      [-17, -34],
    ]),
  },
  {
    cor: 0,
    pontos: curva([
      [17, -34],
      [34, -4],
      [66, 34],
      [112, 52],
    ]),
  },
  {
    cor: 0,
    pontos: curva([
      [-17, -34],
      [-6, -29],
      [6, -31],
      [17, -34],
    ]),
  },
  {
    cor: 2,
    pontos: curva([
      [-7, -30],
      [-5, 6],
      [-9, 40],
      [-40, 58],
    ]),
  },
  {
    cor: 2,
    pontos: curva([
      [7, -31],
      [6, 6],
      [9, 40],
      [40, 58],
    ]),
  },
  { cor: 2, pontos: arco(0, 72, 46, 17) },
  ...hachura(2, (x, y) => (x / 44) ** 2 + ((y - 72) / 15) ** 2 < 1, 90, 90, 6),
  {
    cor: 1,
    pontos: curva([
      [-3, -36],
      [-10, -62],
      [-32, -76],
    ]),
  },
  {
    cor: 1,
    pontos: curva([
      [1, -36],
      [2, -66],
      [-4, -86],
    ]),
  },
  {
    cor: 1,
    pontos: curva([
      [4, -36],
      [14, -62],
      [34, -72],
    ]),
  },
  {
    cor: 0,
    pontos: curva([
      [-70, 40],
      [-44, 46],
      [-14, 42],
    ]),
  },
  {
    cor: 0,
    pontos: curva([
      [14, 42],
      [44, 46],
      [70, 40],
    ]),
  },
  {
    cor: 0,
    pontos: curva([
      [-42, 12],
      [-28, 18],
      [-10, 14],
    ]),
  },
  {
    cor: 0,
    pontos: curva([
      [10, 14],
      [28, 18],
      [42, 12],
    ]),
  },
  { cor: 0, pontos: reta([12, 0], [58, -20]) },
  rabisco(63, -22, 46),
  { cor: 0, pontos: reta([-46, 72], [-70, 78]) },
  rabisco(-114, 80, 40, 2),
]);
const nuvem = (x: number, y: number, s: number): Ponto[] =>
  curva(
    [
      [-34, 8],
      [-38, -6],
      [-22, -12],
      [-12, -24],
      [8, -22],
      [16, -12],
      [32, -10],
      [34, 6],
      [-34, 8],
    ].map(([a, b]) => [x + a * s, y + b * s] as const),
  );
const AGUA = riscar([
  {
    cor: 0,
    pontos: curva([
      [-118, 34],
      [-84, 22],
      [-64, -28],
      [-44, -8],
      [-26, -30],
      [2, 26],
      [24, 44],
    ]),
  },
  { cor: 0, pontos: reta([-73, -6], [-66, 1], [-60, -8], [-54, -1]) },
  {
    cor: 2,
    pontos: curva([
      [24, 46],
      [40, 42],
      [56, 48],
      [72, 42],
      [88, 48],
      [104, 42],
      [118, 47],
    ]),
  },
  {
    cor: 2,
    pontos: curva([
      [34, 60],
      [50, 56],
      [66, 62],
      [82, 56],
      [98, 62],
      [116, 57],
    ]),
  },
  {
    cor: 2,
    pontos: curva([
      [50, 74],
      [66, 70],
      [82, 76],
      [98, 70],
      [114, 75],
    ]),
  },
  { cor: 1, pontos: arco(98, -62, 15) },
  ...Array.from({ length: 8 }, (_, i): Traco => {
    const a = (i / 8) * TAU + 0.2;
    return {
      cor: 1,
      pontos: reta([98 + Math.cos(a) * 20, -62 + Math.sin(a) * 20], [98 + Math.cos(a) * 28, -62 + Math.sin(a) * 28]),
    };
  }),
  { cor: 0, pontos: nuvem(-46, -64, 0.92) },
  ...Array.from({ length: 6 }, (_, i): Traco => ({ cor: 2, pontos: reta([-72 + i * 11, -50], [-77 + i * 11, -38]) })),
  {
    cor: 0,
    pontos: curva([
      [84, 30],
      [74, 8],
      [84, -12],
      [72, -30],
    ]),
  },
  { cor: 0, pontos: reta([80, -24], [71, -33], [67, -21]) },
  {
    cor: 0,
    pontos: curva([
      [50, -56],
      [26, -70],
      [0, -68],
    ]),
  },
  { cor: 0, pontos: reta([9, -76], [-2, -68], [9, -60]) },
  {
    cor: 0,
    pontos: curva([
      [-20, 48],
      [-2, 60],
      [22, 62],
    ]),
  },
  { cor: 0, pontos: reta([13, 55], [24, 62], [14, 69]) },
  rabisco(-92, 62, 56),
]);
const LICOES: readonly (readonly Float32Array[])[] = [
  [FLOR, CIRCULO, TRIANGULO],
  [PLANETAS, VULCAO, AGUA],
];

/* ── O andamento de cada lado do quadro ── */
const AULA = 33;
const RISCA = 15;
const APAGA = 28.4;
const painel = (f: Folha, q: Quadro, k: number) => {
  const v = f.t + (k ? 4.9 : 11.4);
  const n = Math.floor(v / AULA);
  const s = v % AULA;
  const cel = estreita(f);
  const alto = q.y1 - q.y0;
  const larga = (q.x1 - q.x0) * 0.33;
  return {
    s: Math.min((alto * (cel ? 0.58 : 0.9)) / 192, larga / 236 + (cel ? 0.4 : 0)),
    x: cel ? (q.x0 + q.x1) / 2 : k ? q.x1 - larga * 0.5 - 8 * f.u : q.x0 + larga * 0.5 + 8 * f.u,
    y: q.y0 + alto * (cel ? 0.36 : 0.5),
    m: LICOES[k][((n % 3) + 3) % 3],
    /** Quanto já foi riscado, e quanto já foi apagado. */
    risco: lim(s / RISCA),
    apagado: lim((s - APAGA) / 3.4) + (s > APAGA + 3.4 ? 0.2 : 0),
  };
};
/** O apagador vai e volta de cima a baixo enquanto atravessa o desenho. */
const zigue = (v: number) => Math.abs(((v * 7) % 2) - 1) * 2 - 1;

/** Um grão de giz: nunca redondo de máquina, sempre com o áspero do quadro. */
function grao(f: Folha, x: number, y: number, i: number, cor: Cor, forca: number, grosso = 1) {
  const s = acaso(i + 3);
  f.p(
    x + (s - 0.5) * 1.5 * f.u,
    y + (acaso(i + 71) - 0.5) * 1.5 * f.u,
    (1 + s * 0.85) * grosso * f.u,
    cor,
    forca * (0.55 + 0.45 * acaso(i + 137)),
  );
}
/** O pedaço de giz na ponta do traço, com o pó que solta. */
function pedaco(f: Folha, x: number, y: number, cor: Cor) {
  const { u } = f;
  const treme = Math.sin(f.t * 21) * 0.5;
  for (let i = 0; i < 11; i++)
    for (let j = -1; j <= 1; j++)
      f.p(x + (i * 1.75 + j * 1.4 + treme) * u, y - (i * 2.1 - j * 1.4 + 1) * u, 1.35 * u, cor, 0.98 - (j + 1) * 0.17);
  for (let i = 0; i < 12; i++) {
    const v = (f.t * 0.9 + i / 12) % 1;
    f.p(x + (acaso(i) - 0.5) * 12 * v * u, y + v * v * 46 * u, 0.85 * u, cor, (1 - v) * 0.7);
  }
}
/** O apagador: feltro embaixo, madeira em cima, e a nuvem que ele levanta. */
function apagador(f: Folha, x: number, y: number, anda: number, deitado = false) {
  const { u } = f;
  const [L, A] = deitado ? [25, 7] : [11, 24];
  for (let i = -L; i <= L; i += 3.5)
    for (let j = -A; j <= A; j += 3.5) {
      const feltro = deitado ? j > 0 : i < -2;
      const beira = Math.abs(i) > L - 3.5 || Math.abs(j) > A - 3.5;
      const luz = feltro ? 0.36 : 0.62 + (beira ? 0.3 : 0) - ((j + A) / (A * 2)) * 0.2;
      f.p(x + i * u, y + j * u, 1.75 * u, feltro ? 0 : 1, f.claro ? 1.15 - luz * 0.5 : luz);
    }
  if (anda <= 0) return;
  for (let i = 0; i < 54; i++) {
    const v = (f.t * (0.5 + acaso(i) * 0.4) + acaso(i + 9)) % 1;
    f.p(
      x - (8 + acaso(i + 4) * 44 * v) * u,
      y + ((acaso(i + 5) - 0.5) * 50 + v * v * 60) * u,
      (0.7 + acaso(i + 2) * 0.7) * u,
      0,
      (1 - v) * 0.6 * anda,
    );
  }
  f.luz(x - 16 * u, y + 6 * u, 46 * u, 0, 0.12 * anda);
}

function licao(f: Folha, q: Quadro, k: number) {
  const { u } = f;
  const p = painel(f, q, k);
  const { m } = p;
  const cel = estreita(f);
  const recua = cel ? 1 - liso(f.ocupado) : 1;
  const frente = -132 + p.apagado * 270;
  /* na troca de tela o quadro perde um pouco do pó, e ele cai */
  const susto = Math.sin(f.troca * Math.PI);
  let px = 0;
  let py = 0;
  let cor: Cor = 0;
  for (let j = 0, i = 0; j < m.length; j += POR_GIZ, i++) {
    if (m[j + 2] > p.risco) break;
    const x = p.x + m[j] * p.s;
    const y = p.y + m[j + 1] * p.s;
    cor = m[j + 3] as Cor;
    px = x;
    py = y;
    const levado = p.apagado > 0 && m[j] < frente;
    /* o apagador nunca apaga de todo: fica a sombra da aula passada */
    if (levado) {
      if (i % 3 === 0)
        grao(f, x + (acaso(i) - 0.3) * 12 * u, y, i, 0, 0.13 * recua * (1 - lim(p.apagado - 1) * 2), 1.3);
      continue;
    }
    const cai = susto > 0.01 && acaso(i + 400) < 0.3 ? susto * susto * acaso(i + 401) * 26 * u : 0;
    grao(f, x, y + cai, i, cor, recua);
    if (i % 2) grao(f, x + 1.2 * u, y + 0.9 * u, i + 900, cor, recua * 0.55, 0.75);
  }
  if (recua < 0.5) return;
  if (p.risco < 1 && p.risco > 0) pedaco(f, px, py, cor);
  if (p.apagado > 0 && p.apagado < 1) apagador(f, p.x + frente * p.s, p.y + zigue(p.apagado) * 66 * p.s, 1);
}

/** No meio do quadro: os eixos e a onda do som. Em silêncio, é só a onda da lição, que anda devagar. */
function onda(f: Folha, q: Quadro) {
  const { u } = f;
  const forca = 1 - liso(f.ocupado * 1.6);
  if (forca < 0.02) return;
  const cel = estreita(f);
  const x = f.lugar.x - f.olhar * 3 * u;
  const meia = cel ? (q.x1 - q.x0) * 0.42 : (q.x1 - q.x0) * 0.155;
  const y = mist(q.y0, q.y1, cel ? 0.82 : 0.5);
  const alto = (q.y1 - q.y0) * (cel ? 0.12 : 0.33);
  for (let i = 0, a = -meia; a <= meia; a += 3.1 * u, i++) grao(f, x + a, y, i, 0, 0.55 * forca, 0.9);
  if (!cel)
    for (let i = 0, a = -alto * 1.2; a <= alto * 1.2; a += 3.1 * u, i++)
      grao(f, x - meia, y + a, i + 300, 0, 0.55 * forca, 0.9);
  for (let i = 1; i < 9; i++)
    for (let j = -2; j <= 2; j++)
      grao(f, x - meia + (i / 8) * meia * 2, y + j * 2.2 * u, i * 9 + j, 0, 0.5 * forca, 0.8);
  const passo = 1.45 * u;
  for (let i = 0, a = -meia; a <= meia; a += passo, i++) {
    const v = (a + meia) / (meia * 2);
    const som = f.eco(v * 1.1);
    const janela = Math.sin(v * Math.PI) ** 0.7;
    const calma = Math.sin(v * 15 - f.t * 1.1) * 0.42 * (0.7 + 0.3 * Math.sin(v * 5 + f.t * 0.3));
    const fala = Math.sin(v * 34 - f.t * 11) * (0.6 + 0.4 * Math.sin(v * 13 + f.t * 4)) * som * 1.15;
    const Y = y - lim(calma * (1 - som * 0.6) + fala, -1.1, 1.1) * alto * janela;
    grao(f, x + a, Y, i + 40, 1, forca, 1.2);
    grao(f, x + a, Y + 1.8 * u, i + 700, 1, 0.6 * forca, 0.9);
    /* a sombra da onda de um instante atrás, em giz mais fraco */
    if (i % 2 === 0) {
      const Z = y - Math.sin(v * 15 - f.t * 1.1 - 0.9) * 0.3 * alto * janela * (1 + som);
      grao(f, x + a, Z, i + 1400, 2, 0.42 * forca, 0.85);
    }
  }
}

/* ── A luz da janela ───────────────────────────────────────────────────────────────────────────────────────────────────── */
/** Quanto de sol bate neste ponto do quadro: os quatro vidros, tortos, com a sombra das folhas passando. */
function sol(f: Folha, q: Quadro, x: number, y: number) {
  const { u } = f;
  const tarde = hora(f, TARDE);
  const chuva = hora(f, CHUVA);
  const X = (x - q.x0) / u - mist(74, 250, tarde) - ((y - q.y0) * mist(0.62, 1.15, tarde)) / u;
  const Y = (y - q.y0) / u - mist(16, 58, tarde);
  const L = mist(250, 400, tarde);
  const A = mist(190, 150, tarde);
  if (X < 0 || X > L || Y < 0 || Y > A) return 0;
  /* o caixilho faz a cruz de sombra */
  const cx = Math.abs(X - L / 2) < 9 ? 0 : 1;
  const cy = Math.abs(Y - A * 0.46) < 7 ? 0 : 1;
  const beira = lim(Math.min(X, L - X, Y * 1.4, (A - Y) * 1.4) / 12);
  const vento = f.t * 0.55;
  const folhas =
    Math.sin(X * 0.052 + Math.sin(vento) * 1.1 + Y * 0.03) +
    Math.sin(Y * 0.071 - X * 0.028 + Math.sin(vento * 0.7 + 1) * 1.3) +
    Math.sin((X + Y) * 0.043 + vento * 0.4) * 0.6;
  return cx * cy * beira * (0.34 + 0.66 * liso(0.75 - folhas * 0.75)) * (1 - chuva * 0.72);
}
function lousa(f: Folha, q: Quadro) {
  const { u } = f;
  const passo = 8.3 * u;
  const cheio = f.ocupado;
  for (let y = q.y0 + 7 * u, j = 0; y < q.y1 - 3 * u; y += passo * 0.87, j++)
    for (let x = q.x0 + 8 * u + (j % 2) * passo * 0.5, i = 0; x < q.x1 - 5 * u; x += passo, i++) {
      if (f.escondido(x, y)) continue;
      const luz = sol(f, q, x, y);
      /* o pano que passou: arcos largos de pó, de uma borda à outra */
      const pano =
        0.5 + 0.5 * Math.sin(Math.hypot((x - q.x0) / u - 260, (y - q.y1) / u - 330) * 0.075 + Math.sin(x * 0.004) * 2);
      const t = 0.05 + pano * 0.12 + acaso(i * 3 + j * 57) * 0.06 + luz * mist(0.62, 0.42, cheio);
      if (t < 0.075) continue;
      f.p(x, y, (0.95 + pano * 0.25 + luz * 1.05) * u, luz > 0.14 ? 1 : 0, f.claro ? t * 1.15 : t);
    }
}

/** A moldura de madeira, com a luz na beira de cima. */
function moldura(f: Folha, q: Quadro) {
  const { u } = f;
  const passo = 4.7 * u;
  for (let k = 0; k < 3; k++) {
    const fora = (k * 4.4 + 1) * u;
    const forca = [0.85, 0.42, 0.62][k];
    for (let x = q.x0 - fora; x <= q.x1 + fora; x += passo) {
      const veio = 0.78 + 0.22 * Math.sin((x / u) * 0.05 + k * 2);
      if (!f.escondido(x, q.y0 - fora)) f.p(x, q.y0 - fora, 1.35 * u, k === 1 ? 0 : 1, forca * veio);
    }
    for (let y = q.y0 - fora; y <= q.y1; y += passo)
      for (const x of [q.x0 - fora, q.x1 + fora])
        if (!f.escondido(x, y)) f.p(x, y, 1.35 * u, k === 1 ? 0 : 1, forca * 0.8);
  }
}

/** A calha: uma prateleira funda, com o pó acumulado, os gizes, o apagador e o esquadro. */
function calha(f: Folha, q: Quadro) {
  const { u } = f;
  const y = q.y1 + 3 * u;
  const [x0, x1] = [q.x0 - 14 * u, q.x1 + 14 * u];
  const p = [painel(f, q, 0), painel(f, q, 1)];
  const passo = 4.9 * u;
  for (let j = 0; j < 6; j++)
    for (let x = x0 - j * 1.6 * u + (j % 2) * passo * 0.5; x <= x1 + j * 1.6 * u; x += passo) {
      const frente = j > 2;
      const luz = j === 3 ? 0.95 : frente ? 0.5 - (j - 3) * 0.12 : 0.2 + j * 0.07;
      const veio = 0.8 + 0.2 * Math.sin((x / u) * 0.06 + j);
      f.p(x, y + (j * 4.3 + (frente ? 1.5 : 0)) * u, (frente ? 1.45 : 1.15) * u, frente ? 1 : 0, luz * veio);
    }
  /* o pó: monta onde o apagador passou, e o som o faz pular */
  const n = Math.round((x1 - x0) / (3.4 * u));
  for (let i = 0; i < n; i++) {
    const x = mist(x0, x1, acaso(i + 11));
    let monte = 0.35;
    for (const l of p) monte += Math.exp(-(((x - l.x) / (90 * u)) ** 2)) * (0.6 + 0.8 * lim(l.apagado));
    const pula = f.eco(Math.abs(x - f.lugar.x) / f.w) * Math.abs(Math.sin(f.t * 9 + i)) * 15;
    f.p(
      x,
      y + (10 - acaso(i + 5) ** 2 * monte * 8 - pula) * u,
      (0.7 + acaso(i + 8) * 0.8) * u,
      i % 7 ? 0 : i % 2 ? 1 : 2,
      0.4 + monte * 0.3,
    );
  }
  /* os pedaços de giz: roliços, cada um gasto de um tanto */
  const cel = estreita(f);
  const gizes = cel ? 5 : 11;
  for (let i = 0; i < gizes; i++) {
    const x = mist(x0, x1, 0.07 + ((i + 0.3 + acaso(i + 60) * 0.4) / gizes) * 0.88);
    const l = 13 + acaso(i + 3) * 20;
    const cor = ([0, 1, 0, 2] as const)[i % 4];
    const a = (acaso(i + 44) - 0.5) * 0.22;
    for (let k = 0; k <= l; k += 2.7)
      for (let j = 0; j < 4; j++)
        f.p(
          x + k * u + j * a * u,
          y + (7.5 - j * 2.3 + k * a) * u,
          1.5 * u,
          cor,
          k < 2.7 ? 1 : [0.5, 0.74, 0.96, 0.8][j],
        );
  }
  if (!cel && !(p[0].apagado > 0 && p[0].apagado < 1) && !(p[1].apagado > 0 && p[1].apagado < 1))
    apagador(f, mist(x0, x1, 0.71), y - 1 * u, 0, true);
  /* e o que não coube cai da beira, sem parar */
  for (let i = 0; i < 46; i++) {
    const v = (f.t * (0.16 + acaso(i) * 0.16) + acaso(i + 21)) % 1;
    const l = p[i % 2];
    const x = i % 3 ? l.x + (acaso(i + 7) - 0.5) * 190 * u : mist(x0, x1, acaso(i + 7));
    f.p(x + Math.sin(v * 9 + i) * 3 * u, y + (22 + v * 46) * u, (0.7 + acaso(i + 2) * 0.6) * u, 0, (1 - v) * 0.6);
  }
}

/** A parede embaixo do quadro: tábuas de pé, que somem na sombra. */
function lambris(f: Folha, q: Quadro) {
  const { u } = f;
  const passo = 8 * u;
  for (let i = 0, x = (-f.olhar * 3 * u) % passo; x < f.w + passo; x += passo, i++) {
    const fresta = i % 5 === 0;
    const perto = Math.exp(-(((x - q.x0 - 260 * u) / (300 * u)) ** 2));
    for (let j = 0; j < 7; j++) {
      const y = q.y1 + (35 + j * 7) * u;
      f.p(x, y, (fresta ? 1.2 : 0.95) * u, fresta ? 1 : 0, (fresta ? 0.42 : 0.15) + perto * 0.16);
    }
  }
}

/** A janela: quatro vidros, o galho que balança do lado de fora, e o tempo que faz. */
function janela(f: Folha, q: Quadro) {
  const { u } = f;
  const anda = -f.olhar * 3 * u;
  const x1 = q.x0 - 34 * u;
  const x0 = Math.max(16 * u + anda, x1 - 156 * u);
  const y0 = q.y0 + 2 * u;
  const y1 = q.y1 - 34 * u;
  const chuva = hora(f, CHUVA);
  const tarde = hora(f, TARDE);
  const cx = (x0 + x1) / 2;
  const cy = mist(y0, y1, 0.46);
  f.luz(cx, mist(y0, y1, 0.4 + tarde * 0.3), 150 * u, 1, (f.claro ? 0.14 : 0.24) * (1 - chuva * 0.6));
  const passo = 4.8 * u;
  for (const [X, g] of [
    [x0, 0.7],
    [x0 + 5 * u, 0.4],
    [cx - 2.4 * u, 0.6],
    [cx + 2.4 * u, 0.8],
    [x1 - 5 * u, 0.5],
    [x1, 0.95],
  ])
    for (let y = y0; y <= y1; y += passo) if (!f.escondido(X, y)) f.p(X, y, 1.35 * u, 0, g);
  for (const [y, g] of [
    [y0, 0.9],
    [y0 + 5 * u, 0.45],
    [cy, 0.75],
    [y1, 0.6],
    [y1 + 5 * u, 0.95],
    [y1 + 10 * u, 0.5],
  ])
    for (let x = x0 - (y > y1 ? 7 * u : 0); x <= x1 + (y > y1 ? 7 * u : 0); x += passo)
      if (!f.escondido(x, y)) f.p(x, y, 1.35 * u, 0, g);
  const dentro = (x: number, y: number) =>
    x > x0 + 9 * u &&
    x < x1 - 9 * u &&
    y > y0 + 9 * u &&
    y < y1 - 4 * u &&
    Math.abs(x - cx) > 6 * u &&
    Math.abs(y - cy) > 4 * u &&
    !f.escondido(x, y);
  const alto = y1 - y0;
  /* o galho: poucos ramos, folhas grandes que balançam juntas; as de trás ficam menores e mais claras */
  for (let g = 0; g < 3; g++) {
    const n = 30;
    const larga = (x1 - x0) / u;
    for (let k = 0; k <= n; k++) {
      const v = k / n;
      const vento = Math.sin(f.t * 0.55 + g + v * 1.5) * 5 * v;
      const x = x0 + v * larga * [0.9, 0.72, 0.5][g] * u;
      const y =
        y0 + ([0.06, 0.3, 0.52][g] + v * [0.1, 0.02, -0.06][g]) * alto + Math.sin(v * 2.6 + g) * 9 * u + vento * u;
      if (dentro(x, y)) f.p(x, y, 1.3 * u, 0, 0.75);
      if (k % 6 !== 3) continue;
      const lado = (k / 3) % 4 > 2 ? -1 : 1;
      const a = lado * 0.85 + 0.25 + Math.sin(f.t * 0.9 + k + g) * 0.13;
      const l = 25 + acaso(k + g * 31) * 9;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      for (let p = 2; p < l; p += 3.7) {
        const meia = Math.sin((p / l) * Math.PI) ** 0.8 * l * 0.27;
        for (let q = -meia; q <= meia; q += 3.7) {
          const [X, Y] = [x + (p * c - q * d) * u, y + (p * d + q * c) * u];
          if (dentro(X, Y))
            f.p(X, Y, 1.5 * u, Math.abs(q) < 1.9 ? 0 : 1, lim((q * lado < 0 ? 0.95 : 0.5) * (1 - chuva * 0.35)));
        }
      }
    }
  }
  /* lá fora: dois morros e o sol, que desce com a tarde */
  const [sx, sy] = [mist(x0, x1, 0.72), mist(y0, y1, mist(0.62, 0.74, tarde))];
  for (let j = 0, y = y0 + 0.5 * alto; y < y1; y += 5.4 * u, j++)
    for (let x = x0 + (j % 2) * 2.8 * u; x < x1; x += 5.6 * u) {
      if (!dentro(x, y)) continue;
      const v = (x - x0) / (x1 - x0);
      const perto = y > mist(y0, y1, 0.86 - Math.sin(v * 4 + 0.6) * 0.07);
      const longe = y > mist(y0, y1, 0.76 + Math.sin(v * 5.2) * 0.05);
      const noSol = (x - sx) ** 2 + (y - sy) ** 2 < (17 * u) ** 2;
      if (perto) f.p(x, y, 1.3 * u, 1, 0.5);
      else if (longe) f.p(x, y, 1.05 * u, 0, 0.32);
      else if (noSol && chuva < 0.9) f.p(x, y, 1.9 * u, 1, 0.95 * (1 - chuva));
    }
  if (chuva > 0.02)
    for (let i = 0; i < 44; i++) {
      const v = (f.t * (1.1 + acaso(i) * 0.4) + acaso(i + 5)) % 1;
      const x = mist(x0, x1, acaso(i + 50));
      const y = mist(y0, y1, v);
      for (let k = 0; k < 4; k++)
        if (dentro(x + k * u, y - k * 3.8 * u)) f.p(x + k * u, y - k * 3.8 * u, 0.9 * u, 2, chuva * 0.8);
    }
}

/** O facho: a poeira de giz que só se vê onde o sol passa. */
function facho(f: Folha, q: Quadro) {
  const { u } = f;
  const forca = (1 - hora(f, CHUVA) * 0.8) * (1 - 0.5 * f.ocupado);
  const tarde = hora(f, TARDE);
  const xa = q.x0 - 100 * u;
  const ya = mist(q.y0, q.y1, 0.32);
  const xb = q.x0 + mist(300, 560, tarde) * u;
  const yb = mist(q.y0, q.y1, 0.72);
  for (let i = 0; i < 8; i++) {
    const v = (i + 0.5) / 8;
    f.luz(mist(xa, xb, v), mist(ya, yb, v), (52 + v * 46) * u, 1, (f.claro ? 0.045 : 0.06) * forca);
  }
  for (let i = 0; i < 150; i++) {
    const v = (acaso(i) + f.t * 0.007 * (acaso(i + 4) + 0.3)) % 1;
    const largo = (44 + v * 74) * u;
    const x = mist(xa, xb, v) + Math.sin(f.t * 0.3 + i) * 7 * u;
    const y =
      mist(ya, yb, v) +
      (acaso(i + 20) - 0.5) * 2 * largo +
      Math.sin(f.t * 0.23 + i * 2) * 9 * u -
      f.som * acaso(i + 8) * 24 * u;
    f.p(
      x,
      y,
      (0.7 + acaso(i + 6) * 0.9) * u,
      i % 3 ? 1 : 0,
      Math.sin(v * Math.PI) * forca * (0.28 + 0.4 * Math.max(0, Math.sin(f.t * 0.6 + i * 1.9))),
    );
  }
}

/* ── O que está em volta ── */
/** Um corpo redondo de perfil: `meia(q)` é a meia largura em cada altura; a luz vem da janela. */
function torno(
  f: Folha,
  x: number,
  pe: number,
  alto: number,
  meia: (q: number) => number,
  cor: (q: number, k: number) => Cor,
  forca = 1,
) {
  const { u } = f;
  for (let y = 0, j = 0; y <= alto; y += 3.5, j++) {
    const m = meia(y / alto);
    const n = Math.max(1, Math.round(m / 3.9));
    for (let i = -n; i <= n; i++) {
      const k = i / n;
      const luz = 0.2 + 0.8 * Math.exp(-(((k + 0.42) / 0.42) ** 2)) + (Math.abs(i) === n ? 0.16 : 0);
      f.p(
        x + (k * m + (j % 2 ? (i < n ? (m / n) * 0.5 : 0) : 0)) * u,
        pe - y * u + Math.sqrt(1 - k * k) * 2.4 * u,
        1.45 * u,
        cor(y / alto, k),
        lim(f.claro ? 0.95 - luz * 0.4 : luz) * forca,
      );
    }
    f.cobre(x, pe - y * u, m * u);
  }
}
/** Na mesa da esquerda, os livros e a maçã; na da direita, o frasco que borbulha. Em cima, o relógio. */
function mesa(f: Folha, q: Quadro) {
  const { u, w } = f;
  const anda = -f.olhar * 9 * u;
  const pe = f.chao + 22 * u;
  const xe = q.x0 - 98 * u + anda;
  const xd = q.x1 + 84 * u + anda;
  /* a maçã primeiro: ela está em cima de tudo */
  const livros = [
    [58, 13, 1],
    [50, 11, 2],
    [62, 14, 0],
    [54, 11, 1],
  ] as const;
  let y = pe;
  const altos = livros.map(([, a]) => (y -= a * u) + a * u);
  torno(
    f,
    xe - 6 * u,
    y + 1 * u,
    35,
    (v) => 19.5 * Math.sqrt(Math.max(0, 1 - (v * 2 - 1) ** 2)) ** 0.8 * (0.86 + v * 0.2),
    () => 2,
  );
  for (let i = 0; i < 6; i++) f.p(xe - (6 - i * 0.7) * u, y - (33 + i * 2.2) * u, 1.4 * u, 0, 0.9);
  for (let i = 0; i < 16; i++) {
    const r = Math.sqrt((i + 0.5) / 16);
    f.p(
      xe + (6 + Math.cos(i * GIRO) * r * 9) * u,
      y - (42 + Math.sin(i * GIRO) * r * 3.6 + Math.cos(i * GIRO) * r * 3) * u,
      1.35 * u,
      1,
      0.9,
    );
  }
  livros.forEach(([meia, a, cor], k) => {
    const b = altos[k];
    const torto = [3, -5, 1, 6][k] * u;
    for (let j = 0; j < a; j += 3.3)
      for (let i = -meia; i <= meia; i += 3.9) {
        const capa = j < 3 || j > a - 3.6 || i < -meia + 9;
        const luz = capa ? 0.92 - ((i + meia) / (meia * 2)) * 0.45 : 0.3 + 0.22 * (Math.round(j / 3.3) % 2);
        f.p(xe + torto + i * u, b - j * u, 1.45 * u, capa ? (cor as Cor) : 0, f.claro ? (capa ? 0.85 : 0.36) : luz);
      }
    for (let i = -meia; i <= meia; i += 4) f.cobre(xe + torto + i * u, b - a * u);
  });
  /* o frasco: vidro na beira, o líquido que balança, as bolhas que o som apressa */
  const F = 92;
  const perfil = (v: number) => (v > 0.62 ? 8.5 + (v > 0.95 ? 3 : 0) : mist(41, 8.5, lim(v / 0.62) ** 0.92));
  const nivel = 0.36 + 0.02 * Math.sin(f.t * 1.3);
  for (let yy = 0; yy <= F; yy += 3.7) {
    const v = yy / F;
    const m = perfil(v);
    const cheio = v < nivel;
    const n = Math.max(2, Math.round(m / 2.6));
    for (let i = -n; i <= n; i++) {
      const beira = Math.abs(i) === n || yy === 0;
      if (!beira && !cheio && !(i === -n + 2 && v < 0.9)) continue;
      const onda = cheio && v > nivel - 0.07 ? Math.sin(i * 0.8 + f.t * 2) * 1.4 : 0;
      f.p(
        xd + (i / n) * m * u,
        pe - (yy + onda) * u,
        (beira ? 1.4 : 1.5) * u,
        beira ? 0 : cheio ? 1 : 0,
        beira ? 0.92 : cheio ? 0.62 + 0.3 * (1 - (i + n) / (n * 2)) : 0.3,
      );
    }
    f.cobre(xd, pe - yy * u, m * u);
  }
  for (let i = 0; i < 26; i++) {
    const v = (f.t * (0.16 + acaso(i) * 0.14) + acaso(i + 3)) % 1;
    const yy = v * (1.5 + f.som * 0.5) * F;
    const m = yy < F ? perfil(yy / F) * 0.7 : 9 + (yy - F) * 0.35;
    const r = (1 + acaso(i + 9) * 2) * u;
    f.p(
      xd + Math.sin(i * 2.4 + v * 8) * m * u,
      pe - yy * u,
      r,
      yy < F * nivel ? 0 : 1,
      yy < F ? 0.85 : 0.75 * (1 - (yy - F) / (F * 0.9)),
    );
  }
  f.luz(xd, pe - 16 * u, 58 * u, 1, 0.2 + f.som * 0.14);
  /* os tampos */
  for (const [a, b] of [
    [-10, xe + 82 * u],
    [xd - 58 * u, w + 10],
  ])
    for (let j = 0; j < 5; j++)
      for (let x = a; x <= b; x += 5.2 * u)
        f.p(
          x + (j % 2) * 2.6 * u,
          pe + (3 + j * 5) * u,
          (j ? 1.1 : 1.45) * u,
          j ? 0 : 1,
          (j ? 0.26 - j * 0.03 : 0.85) * (0.8 + 0.2 * Math.sin((x / u) * 0.07 + j * 2)),
        );
  /* o relógio da parede: o ponteiro fino anda de segundo em segundo, com o tranco dele */
  const [rx, ry, R] = [q.x1 + 78 * u - f.olhar * 3 * u, q.y0 + 42 * u, 33];
  for (let k = 0; k < 3; k++) {
    const r = R + k * 3.6;
    const n = Math.round((r * TAU) / 4.6);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      f.p(
        rx + Math.cos(a) * r * u,
        ry + Math.sin(a) * r * u,
        1.35 * u,
        k === 1 ? 0 : 1,
        0.5 + 0.45 * Math.cos(a - 3.9),
      );
    }
  }
  for (let i = 0; i < 12; i++)
    f.p(rx + Math.cos((i / 12) * TAU) * 26 * u, ry + Math.sin((i / 12) * TAU) * 26 * u, (i % 3 ? 1.2 : 2) * u, 0, 0.9);
  const s = Math.floor(f.t) + liso((f.t % 1) * 5);
  for (const [a, l, r, cor] of [
    [s / 60, 25, 0.95, 2],
    [f.t / 600 + 0.12, 20, 1.6, 0],
    [f.t / 7200 + 0.82, 13, 1.9, 0],
  ] as const)
    for (let i = 0; i < l; i += 2.6)
      f.p(rx + Math.sin(a * TAU) * i * u, ry - Math.cos(a * TAU) * i * u, r * u, cor, 0.95);
}

/** O avião de papel: entra de um lado, dá uma volta em cima do quadro e sai do outro; a sombra vai atrás, no quadro. */
const AVIAO = 31;
function aviao(f: Folha, q: Quadro) {
  const { u, w } = f;
  const v = ((f.t + 16) % AVIAO) / 8.5;
  if (v > 1) return;
  const em = (k: number) => {
    const a = lim((k - 0.36) / 0.3) * TAU;
    const base = k < 0.36 ? k / 0.36 : k < 0.66 ? 1 : 1 + (k - 0.66) / 0.34;
    return [
      mist(-60 * u, w + 60 * u, base * 0.5) + Math.sin(a) * 74 * u,
      mist(q.y0, q.y1, 0.52) -
        (1 - Math.cos(a)) * 46 * u +
        Math.sin(k * 11) * 9 * u -
        (k > 0.66 ? (k - 0.66) * 160 * u : 0),
    ] as const;
  };
  const [x, y] = em(v);
  const [nx, ny] = em(v + 0.012);
  const a = Math.atan2(ny - y, nx - x);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const vira = 0.45 + 0.35 * Math.sin(v * 13);
  const poe = (X: number, Y: number, r: number, cor: Cor, forca: number, dx = 0, dy = 0) =>
    f.p(x + (X * c - Y * s) * u + dx * u, y + (X * s + Y * c) * u + dy * u, r * u, cor, forca);
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const X = 26 - t * 48;
    const asa = t * 21 * vira;
    for (let j = 0; j <= Math.ceil((t * 21) / 3.6); j++) {
      const k = j / Math.max(1, Math.ceil((t * 21) / 3.6));
      poe(X, -asa * k, 1.45, 0, 0.98 - k * 0.2);
      poe(X, asa * k * 0.55 + k * t * 5, 1.4, 0, 0.46);
      if (i % 2) poe(X, -asa * k * 0.8, 1.6, 0, f.claro ? 0.16 : 0.1, 26, 24);
    }
  }
  for (let i = 1; i < 26; i++) {
    const [px, py] = em(Math.max(0, v - i * 0.011));
    if (i % 2) f.p(px, py, 0.95 * u, 1, 0.6 * (1 - i / 26));
  }
}
/** O pé de vento: folhas que entram pela janela e atravessam o quadro. */
const VENTO = 37;
function folhas(f: Folha, q: Quadro) {
  const { u } = f;
  const v = ((f.t + 5) % VENTO) / 11;
  if (v > 1) return;
  for (let k = 0; k < 11; k++) {
    const e = lim((v - acaso(k) * 0.26) / 0.74);
    if (e <= 0 || e >= 1) continue;
    const x = q.x0 - 60 * u + e * (560 + acaso(k + 3) * 620) * u;
    const y = mist(q.y0 + 40 * u, q.y1 + 22 * u, e ** 1.4 * 0.86 + acaso(k + 8) * 0.14) + Math.sin(e * 15 + k) * 17 * u;
    const a = e * 11 + k;
    const abre = 0.35 + 0.65 * Math.abs(Math.cos(e * 9 + k * 2));
    for (let i = 0; i < 15; i++) {
      const r = Math.sqrt((i + 0.5) / 15);
      const [p, s] = [Math.cos(i * GIRO) * r * 11, Math.sin(i * GIRO) * r * 5 * abre];
      f.p(
        x + (p * Math.cos(a) - s * Math.sin(a)) * u,
        y + (p * Math.sin(a) + s * Math.cos(a)) * u,
        1.4 * u,
        k % 3 ? 1 : 2,
        0.9 * lim(e * 8) * lim((1 - e) * 5),
      );
    }
  }
}

/** Muito perto, fora de foco: o lápis e o caderno de quem ficou na carteira. */
function perto(f: Folha) {
  const { u, w } = f;
  const anda = -f.olhar * 28 * u;
  for (let i = 0; i < 9; i++)
    f.luz(-14 * u + anda + i * 9 * u, f.chao + (66 - i * 8) * u, 17 * u, i > 7 ? 0 : 1, f.claro ? 0.16 : 0.2);
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 2; j++)
      f.luz(w + 20 * u + anda - i * 13 * u, f.chao + (52 + j * 15 + i * 2) * u, 21 * u, 0, f.claro ? 0.08 : 0.09);
}

/* ── O objeto: riscado em vaivém, traço a traço ── */
/** O andamento de verdade (0 a 1): o contrário da passagem macia. */
const andamento = (f: Folha) => 0.5 - Math.sin(Math.asin(1 - 2 * lim(f.ocupado)) / 3);
const FAIXAS = 15;
/** Em que momento a mão passa por este ponto: faixas inclinadas, do canto de baixo ao de cima, em vaivém. */
const vez = (x: number, y: number) => {
  const d = lim((x - y + 1) / 2) * FAIXAS;
  const n = Math.floor(d);
  const l = lim((x + y + 1) / 2);
  return (n + (n % 2 ? 1 - l : l)) / FAIXAS;
};
const riscado = (f: Folha) => (andamento(f) - 0.26) / 0.68;
const lousaDoObjeto = (f: Folha) => {
  const q = quadro(f);
  return { y: (q.y0 + q.y1) / 2, w: (q.x1 - q.x0) * (estreita(f) ? 0.86 : 0.36), h: (q.y1 - q.y0) * 0.94 };
};
/** A mão que não se vê: o giz enquanto o objeto se forma, o apagador quando ele vai embora. */
function mao(f: Folha) {
  if (f.ocupado < 0.02 || f.ocupado > 0.985) return;
  const j = lousaDoObjeto(f);
  if (f.indo > 0) {
    const v = lim(riscado(f)) * FAIXAS;
    const n = Math.floor(v);
    const l = n % 2 ? 1 - (v - n) : v - n;
    const [d, s] = [((n + 0.5) / FAIXAS) * 2 - 1, l * 2 - 1];
    pedaco(
      f,
      f.lugar.x + lim((s + d) / 2, -0.5, 0.5) * j.h,
      j.y + lim((s - d) / 2, -0.5, 0.5) * j.h,
      n % 4 === 1 ? 1 : 0,
    );
  } else {
    const v = 1 - andamento(f);
    apagador(f, f.lugar.x + mist(-0.62, 0.68, v) * j.h, j.y + zigue(v) * j.h * 0.36, 1);
  }
}

const cena: CenaViva = {
  chao(f) {
    const q = quadro(f);
    lambris(f, q);
    calha(f, q);
  },
  lugar(f) {
    const q = quadro(f);
    if (!estreita(f)) {
      mesa(f, q);
      janela(f, q);
    }
    moldura(f, q);
    lousa(f, q);
    onda(f, q);
    licao(f, q, 0);
    if (!estreita(f)) licao(f, q, 1);
    facho(f, q);
    folhas(f, q);
    aviao(f, q);
    mao(f);
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'palavra:266', solto: true, tamanho: 0.98 } /* a maçã da professora */,
    vazio: { gravura: 'palavra:881', solto: true, tamanho: 0.98 } /* a mochila, à espera de caderno */,
    ouvir: { gravura: 'palavra:126', solto: true } /* o ouvido, da aula de ciências */,
    ler: { gravura: 'palavra:731', solto: true, tamanho: 1 } /* o globo: ler é viajar */,
    jogar: { gravura: 'palavra:372', solto: true, tamanho: 0.98 } /* o dinossauro, que todo mundo desenha */,
  },
  janela: lousaDoObjeto,
  /* o pó que está na calha */
  materia: (f, a, b) => [f.lugar.x + (a - 0.5) * 260 * f.u, f.chao - (6 - b * 6) * f.u],
  tempos: [2.8, 1.5],
  viaja(f, g, mx, my, e, s) {
    if (f.indo > 0) return; /* riscado, ele já nasce no lugar */
    /* apagado, o pó escorre pelo quadro até a calha */
    const v = lim(1 - e * 1.3);
    if (g.a < 0.3) {
      g.y = mist(g.y, my, v * v * (0.4 + s * 0.6));
      g.x += (s - 0.5) * 30 * v * f.u;
      if (mx < 0) g.a = 0;
    }
  },
  mexe(f, g, x, y, s) {
    /* giz: áspero, com o quadro aparecendo no meio, e o miolo em hachura */
    const miolo = g.a < 0.7;
    const risca = ((((x + y) * 15) % 1) + 1) % 1;
    g.x += (s - 0.5) * 1.7 * f.u;
    g.y += (((s * 57) % 1) - 0.5) * 1.7 * f.u;
    g.r *= (miolo ? 1.02 : 1.05) * (0.74 + ((s * 13) % 1) * 0.5);
    g.a = miolo ? (risca < 0.62 ? 0.7 : 0.2) * (0.7 + 0.3 * ((s * 91) % 1)) : 0.72 + 0.28 * ((s * 31) % 1);
    /* o desenho feito à mão: três versões que se revezam bem devagar, como em bloquinho de folhear */
    const folha = Math.floor(f.t * 2.4) % 3;
    g.x += Math.sin(y * 9 + folha * 2.1) * 0.75 * f.u;
    g.y += Math.sin(x * 8 + folha * 3.7) * 0.75 * f.u;
    if (f.ocupado > 0.995) {
      /* o sol da janela passa por ele */
      g.a = Math.min(1, g.a + 0.2 * Math.max(0, Math.sin(x * 3 + y * 2 - f.t * 0.5)));
      return;
    }
    if (f.indo > 0) {
      const falta = riscado(f) - vez(x, y);
      if (falta < 0) g.a = 0;
      return;
    }
    const passou = mist(-0.62, 0.68, 1 - andamento(f)) - x;
    if (passou > 0) g.a *= 0.28 * (1 - lim(passou * 1.6));
  },
};
export default cena;
