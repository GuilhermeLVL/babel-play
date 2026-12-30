import { acaso, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha } from '../tipos';

/**
 * NEON: uma esquina à noite, logo depois da chuva. Quem ilumina tudo são os letreiros: a parede em volta de cada um, o asfalto molhado,
 * o vapor do bueiro e a beira do guarda-chuva de quem passa. A poça guarda a esquina de cabeça para baixo, e tudo o que cai nela (o
 * pingo do fio, a chuva, o som) faz tremer o reflexo. De vez em quando um letreiro descansa e se acende de novo, tubo por tubo; e o
 * bonde atravessa a esquina levando a luz das janelas pelo chão.
 *
 * A noite anda, devagar: a rua molhada, a chuva que volta, e a neblina da madrugada, com quase todas as janelas apagadas.
 */
/** Quanto vale agora cada hora da noite (0 a 1): um minuto cada, com a passagem macia. */
const hora = (f: Folha, k: number) => {
  const d = Math.abs(((((f.t / 60 + 0.2 - k) % 3) + 3) % 3) - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const CHUVA = 1;
const NEBLINA = 2;
const estreita = (f: Folha) => f.w < 700 * f.u;
/** Onde a parede encontra a calçada. */
const guia = (f: Folha) => f.chao - 52 * f.u;
/** No escuro o que está na luz tem mais tinta; no papel, o que está na sombra. */
const tom = (f: Folha, luz: number) => (f.claro ? 0.62 - 0.46 * lim(luz) : 0.04 + 0.96 * lim(luz));

/* ── Os tubos: cada letreiro é um punhado de traços, já repartidos em bolinhas ─────────────────────────────────────────── */
type Ponto = readonly [number, number];
interface Traco {
  cor: Cor;
  pontos: readonly Ponto[];
  /** Os traços de mesmo número se revezam: o vapor que sobe, o rabo que balança. */
  vez?: number;
}
const arco = (x: number, y: number, rx: number, ry: number, de: number, ate: number): Ponto[] =>
  Array.from({ length: 25 }, (_, i) => {
    const a = mist(de, ate, i / 24) * TAU;
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry] as const;
  });
/** Uma curva macia que passa por todos os pontos. */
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
const estrela = (x: number, y: number, r: number): Ponto[] =>
  Array.from({ length: 11 }, (_, i) => {
    const a = (i / 10) * TAU - TAU / 4;
    const q = i % 2 ? r * 0.44 : r;
    return [x + Math.cos(a) * q, y + Math.sin(a) * q] as const;
  });

/** x, y, em que ponto da sequência acende (0 a 1), cor, vez. */
const POR_PONTO = 5;
const PASSO = 4.3;
function tubo(tracos: readonly Traco[]): Float32Array {
  const m: number[] = [];
  for (const { cor, pontos, vez = -1 } of tracos) {
    let sobra = 0;
    for (let i = 1; i < pontos.length; i++) {
      const [ax, ay] = pontos[i - 1];
      const [bx, by] = pontos[i];
      const l = Math.hypot(bx - ax, by - ay);
      for (; sobra <= l; sobra += PASSO) m.push(mist(ax, bx, sobra / l), mist(ay, by, sobra / l), 0, cor, vez);
      sobra -= l;
    }
  }
  const n = m.length / POR_PONTO;
  for (let i = 0; i < n; i++) m[i * POR_PONTO + 2] = i / n;
  return Float32Array.from(m);
}
const divisa = (y: number): Ponto[] => [
  [-17, y],
  [0, y + 13],
  [17, y],
];
const vapor = (x: number): Ponto[] =>
  curva([
    [x, -18],
    [x - 6, -27],
    [x + 5, -38],
    [x - 3, -50],
  ]);

interface Letreiro {
  /** Fração da largura a partir do meio, e a altura acima da guia. */
  x: number;
  y: number;
  tam: number;
  cor: Cor;
  /** Quanto da rua ele ilumina, em unidades. */
  alcance: number;
  ritmo: number;
  m: Float32Array;
}
const LETREIROS: readonly Letreiro[] = [
  {
    /* a xícara do café */
    x: -0.265,
    y: 128,
    tam: 1.16,
    cor: 1,
    alcance: 92,
    ritmo: 0.55,
    m: tubo([
      {
        cor: 1,
        pontos: curva([
          [-31, -8],
          [-29, 10],
          [-19, 26],
          [0, 30],
          [19, 26],
          [29, 10],
          [31, -8],
        ]),
      },
      {
        cor: 1,
        pontos: [
          [-31, -8],
          [31, -8],
        ],
      },
      {
        cor: 1,
        pontos: curva([
          [30, -3],
          [44, -4],
          [46, 9],
          [35, 17],
          [26, 15],
        ]),
      },
      {
        cor: 2,
        pontos: curva([
          [-42, 38],
          [-20, 43],
          [20, 43],
          [42, 38],
        ]),
      },
      { cor: 2, pontos: vapor(-14), vez: 0 },
      { cor: 2, pontos: vapor(1), vez: 1 },
      { cor: 2, pontos: vapor(16), vez: 2 },
    ]),
  },
  {
    /* a seta grande, que mostra a porta */
    x: -0.415,
    y: 124,
    tam: 1.1,
    cor: 2,
    alcance: 104,
    ritmo: 0,
    m: tubo([
      {
        cor: 2,
        pontos: [
          ...curva([
            [-58, -44],
            [-12, -45],
            [24, -34],
            [40, -8],
            [41, 14],
          ]),
          [58, 14],
          [27, 48],
          [-4, 14],
          [13, 14],
          ...curva([
            [13, 12],
            [11, -6],
            [-6, -19],
            [-30, -22],
            [-58, -22],
          ]),
          [-58, -44],
        ],
      },
    ]),
  },
  {
    /* a lua e as estrelas */
    x: 0.262,
    y: 146,
    tam: 1.06,
    cor: 2,
    alcance: 92,
    ritmo: 1,
    m: tubo([
      { cor: 2, pontos: arco(-6, 0, 38, 38, 0.115, 0.885) },
      { cor: 2, pontos: arco(13, 0, 31, 31, 0.83, 0.17) },
      { cor: 1, pontos: estrela(24, -5, 17) },
      { cor: 0, pontos: estrela(48, -30, 8) },
      { cor: 0, pontos: estrela(50, 22, 7) },
    ]),
  },
  {
    /* o gato, de rabo que balança */
    x: 0.408,
    y: 128,
    tam: 1.2,
    cor: 1,
    alcance: 98,
    ritmo: 0.35,
    m: tubo([
      {
        cor: 1,
        pontos: curva([
          [-13, -14],
          [-24, 0],
          [-29, 22],
          [-26, 42],
          [-12, 47],
          [22, 47],
        ]),
      },
      {
        cor: 1,
        pontos: curva([
          [13, -15],
          [16, 4],
          [14, 24],
          [22, 47],
        ]),
      },
      {
        cor: 1,
        pontos: curva([
          [1, 47],
          [-1, 32],
          [3, 20],
        ]),
      },
      {
        cor: 1,
        pontos: [
          [-19, -26],
          [-19, -52],
          [-6, -42],
          [8, -42],
          [20, -52],
          [20, -26],
        ],
      },
      {
        cor: 1,
        pontos: curva([
          [-19, -28],
          [-15, -17],
          [0, -11],
          [15, -17],
          [20, -28],
        ]),
      },
      {
        cor: 2,
        pontos: [
          [-9, -29],
          [-4, -29],
        ],
      },
      {
        cor: 2,
        pontos: [
          [7, -29],
          [12, -29],
        ],
      },
      {
        cor: 2,
        pontos: curva([
          [-27, 44],
          [-44, 42],
          [-53, 26],
          [-45, 8],
          [-52, -6],
        ]),
        vez: 0,
      },
      {
        cor: 2,
        pontos: curva([
          [-27, 44],
          [-46, 46],
          [-64, 36],
          [-66, 18],
          [-76, 8],
        ]),
        vez: 1,
      },
    ]),
  },
  {
    /* as divisas da esquina, que descem uma a uma */
    x: 0.169,
    y: 118,
    tam: 1,
    cor: 1,
    alcance: 66,
    ritmo: 2,
    m: tubo([
      { cor: 1, pontos: divisa(-50), vez: 0 },
      { cor: 1, pontos: divisa(-26), vez: 1 },
      { cor: 1, pontos: divisa(-2), vez: 2 },
      { cor: 2, pontos: divisa(22), vez: 3 },
      { cor: 2, pontos: divisa(46), vez: 4 },
    ]),
  },
];
/** Quantos traços se revezam em cada letreiro. */
const VEZES = LETREIROS.map((l) => {
  let n = 0;
  for (let i = 4; i < l.m.length; i += POR_PONTO) n = Math.max(n, l.m[i] + 1);
  return n;
});

const lugarDo = (f: Folha, l: Letreiro) => {
  const alto = Math.min(1, (f.chao - f.topo) / (252 * f.u));
  /* no celular os dois que ficam encolhem menos */
  const s = estreita(f) ? 0.62 : Math.min(alto, f.w / (1180 * f.u));
  return {
    s: l.tam * s * f.u,
    x: f.lugar.x + l.x * f.w - f.olhar * 5 * f.u,
    y: guia(f) - l.y * (estreita(f) ? 0.86 : s) * f.u,
  };
};
const cabe = (f: Folha, i: number) => !estreita(f) || i === 0 || i === 2;

/**
 * Quanto do letreiro já se acendeu (0 a 1; mais de 1 é aceso por inteiro). Um por vez, de tempos em tempos, descansa e volta tubo por
 * tubo; e quando a tela muda todos se acendem de novo, da esquina para fora.
 */
const DESCANSO = 26;
function acendeu(f: Folha, i: number) {
  const v = f.t + 4;
  const daVez = Math.floor(v / DESCANSO) % LETREIROS.length;
  const q = v % DESCANSO;
  let k = 1.3;
  if (daVez === i && q < 5.6) k = q < 1.1 ? 1.3 : (q - 1.6) / 3;
  if (f.troca > 0.01) k = Math.min(k, (1 - f.troca) * 2 - Math.abs(LETREIROS[i].x) * 0.7);
  return k;
}
/** A luz que o letreiro joga na rua agora: respira, e cresce quando o som chega nele. */
const potencias = new Float32Array(LETREIROS.length);
const xs = new Float32Array(LETREIROS.length);
const ys = new Float32Array(LETREIROS.length);
function medir(f: Folha) {
  for (let i = 0; i < LETREIROS.length; i++) {
    const l = LETREIROS[i];
    const o = lugarDo(f, l);
    xs[i] = o.x;
    ys[i] = o.y;
    const descansa = (f.t + 4) % DESCANSO;
    const apaga =
      Math.floor((f.t + 4) / DESCANSO) % LETREIROS.length === i && descansa < 1.6 ? liso(1 - descansa / 1.1) : 1;
    potencias[i] = cabe(f, i)
      ? lim(acendeu(f, i)) *
        apaga *
        (0.94 + 0.06 * Math.sin(f.t * 0.7 + i * 2)) *
        (1 + f.eco(Math.abs(l.x) * 1.6) * 0.6) *
        (1 - 0.35 * liso(f.ocupado))
      : 0;
  }
}
/** O banho de luz num ponto da parede ou de quem passa, e a cor de quem mais ilumina ali. */
let corDoBanho: Cor = 0;
function banho(f: Folha, x: number, y: number) {
  let soma = 0;
  let maior = 0;
  for (let i = 0; i < LETREIROS.length; i++) {
    if (!potencias[i]) continue;
    const r = LETREIROS[i].alcance * f.u;
    const b = potencias[i] / (1 + ((x - xs[i]) ** 2 + (y - ys[i]) ** 2) / (r * r)) ** 2;
    soma += b;
    if (b > maior) {
      maior = b;
      corDoBanho = LETREIROS[i].cor;
    }
  }
  return soma;
}

function letreiro(f: Folha, i: number) {
  const { u } = f;
  const l = LETREIROS[i];
  const o = lugarDo(f, l);
  const k = acendeu(f, i);
  const forca = potencias[i];
  const vezes = VEZES[i];
  const volta = (f.t * l.ritmo) % Math.max(1, vezes);
  f.luz(o.x, o.y, 118 * o.s, l.cor, (f.claro ? 0.13 : 0.22) * forca);
  const descansa = forca < 0.02;
  for (let j = 0; j < l.m.length; j += POR_PONTO) {
    const x = o.x + l.m[j] * o.s;
    const y = o.y + l.m[j + 1] * o.s;
    const vez = l.m[j + 4];
    let a = lim((k - l.m[j + 2]) * 14);
    if (vez >= 0) {
      const d = Math.abs(volta - vez);
      const perto = Math.min(d, vezes - d);
      a *= vezes > 3 ? 0.22 + 0.78 * lim(1.5 - perto) : liso(1.35 - perto * 1.3);
    }
    if (descansa) a = 0;
    /* a ponta que está acendendo é mais viva que o resto */
    const ponta = k < 1.05 ? Math.exp(-(((k - l.m[j + 2]) / 0.05) ** 2)) : 0;
    const cor = l.m[j + 3] as Cor;
    f.p(x, y, (1.75 + ponta * 0.7) * u, cor, mist(f.claro ? 0.26 : 0.17, 1, a) * mist(0.8, 1, lim(forca)));
    if (a > 0.1 && !f.claro) f.p(x, y, (0.78 + ponta * 0.5) * u, 0, a * 0.85);
    if (a > 0.1 && (j / POR_PONTO) % 6 === 0) f.luz(x, y, 17 * u, cor, (f.claro ? 0.1 : 0.17) * a);
  }
  if (i !== 1) return;
  /* as lampadinhas correm por dentro da seta, no rumo da ponta; com som, mais depressa */
  for (let j = 0; j < 13; j++) {
    const v = j / 12;
    const [x, y] =
      v < 0.8
        ? [mist(-49, 27, liso(v / 0.8) * 0.5 + (v / 0.8) * 0.5), -33 + 34 * (v / 0.8) ** 3.2]
        : [27, mist(1, 32, (v - 0.8) / 0.2)];
    const corre = lim(Math.cos((v * 2.2 - f.t * 0.42) * TAU) * 1.4 - 0.1) * forca;
    f.p(o.x + x * o.s, o.y + y * o.s, (1.9 + corre * 0.9) * u, corre > 0.5 ? 0 : 1, 0.5 + corre * 0.5);
  }
}

/* ── A rua molhada ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** As poças, em fração da largura e em unidades abaixo da guia. */
const POCAS = [
  [-0.335, 48, 236, 27],
  [0.075, 66, 140, 16],
  [0.345, 47, 232, 26],
] as const;
/** Mais de 0 dentro da poça, 1 no meio dela. */
function naPoca(f: Folha, x: number, y: number) {
  let maior = -1;
  const X = (x - f.lugar.x) / f.w;
  const s = Math.min(1, f.w / (1180 * f.u));
  for (const [px, py, rx, ry] of POCAS) {
    const dx = ((X - px) * f.w) / (rx * s * f.u);
    const dy = (y - guia(f) - py * f.u) / (ry * f.u);
    const a = Math.atan2(dy, dx);
    const d = 1 - (dx * dx + dy * dy) * (1 + 0.16 * Math.sin(a * 3 + px * 40) + 0.09 * Math.sin(a * 5 + 1));
    maior = Math.max(maior, d);
  }
  return maior;
}
/** Quanto a água sai do lugar neste ponto: um fio de vento, o som, e a tela que mudou. */
const treme = (f: Folha, x: number, y: number) => {
  const som = f.eco((Math.abs(x - f.lugar.x) / f.w) * 1.5);
  return (
    (Math.sin((y * 0.42) / f.u - f.t * 1.5 + x * 0.01) * 1.5 +
      Math.sin((y * 0.8) / f.u - f.t * 5) * (som * 9 + Math.sin(f.troca * Math.PI) * 5)) *
    f.u
  );
};
/** O bonde: onde está o meio dele (fora de -0,5 a 1,5 não há bonde). */
const BONDE = 39;
const bonde = (f: Folha) => ((f.t + 24) % BONDE) / 9 - 0.35;

function rua(f: Folha) {
  const { u, w } = f;
  medir(f);
  const g = guia(f);
  const nevoa = hora(f, NEBLINA);
  const chuva = hora(f, CHUVA);
  const v = bonde(f);
  const bx = v * w;
  for (let j = 0; j < 17; j++) {
    const y = g + (3 + j * 4.6 + j * j * 0.19) * u;
    const fundo = j / 16;
    const passo = (6.2 + fundo * 2.4) * u;
    for (let i = -1, x = -passo; x < w + passo; i++, x += passo) {
      const X = x + (j % 2) * passo * 0.5 - f.olhar * (6 + fundo * 16) * u;
      const poca = naPoca(f, X, y);
      const agua = poca > 0;
      const dx = treme(f, X, y) * (agua ? 1.5 : 1);
      /* cada letreiro escorre pelo asfalto numa faixa comprida */
      let luz = 0;
      let maior = 0;
      let cor: Cor = 0;
      for (let k = 0; k < LETREIROS.length; k++) {
        if (!potencias[k]) continue;
        const q = (X + dx * 2.4 - xs[k] + f.olhar * 6 * u) / ((24 + fundo * 26) * u);
        const b = potencias[k] * Math.exp(-q * q) * (1 - fundo * 0.35);
        luz += b;
        if (b > maior) {
          maior = b;
          cor = LETREIROS[k].cor;
        }
      }
      if (v > -0.3 && v < 1.3) {
        const q = Math.abs(X - bx) / (118 * u);
        if (q < 1.25) luz += (1 - fundo) * 0.7 * liso((1.25 - q) * 3) * (0.55 + 0.45 * Math.sin((X - bx) / (5.6 * u)));
      }
      /* o asfalto é áspero: a luz pega nuns grãos e noutros não */
      const grao = 0.42 + 0.58 * acaso(i * 7 + j * 131);
      const onda = 0.62 + 0.38 * Math.sin((y / u) * 0.9 - f.t * 1.2 + X * 0.02);
      const b = agua ? 0.06 + luz * 0.62 * onda : (0.13 + nevoa * 0.03 + luz * 1.25 * onda) * grao;
      const margem = agua && poca < 0.1 ? 0.26 : 0;
      const t = lim(b + margem);
      const a = f.claro ? (agua ? 0.12 : 0.15) + luz * 0.6 * grao + margem : t;
      if (a < 0.045) continue;
      f.p(
        X + dx * 0.4,
        y,
        (0.86 + 0.95 * Math.min(1, luz) * (agua ? 0.7 : grao) + fundo * 0.25) * u,
        luz > 0.2 ? cor : 0,
        a,
      );
    }
  }
  /* a guia: a pedra clara que separa a calçada da rua */
  for (let x = -4; x < w + 4; x += 5.2 * u) {
    const b = banho(f, x, g - 30 * u);
    f.p(x, g, 1.25 * u, b > 0.3 ? corDoBanho : 0, tom(f, 0.24 + b * 0.6));
    f.p(x + 2.6 * u, g - 4 * u, 0.95 * u, 0, tom(f, 0.1 + b * 0.4));
  }
  /* o próprio letreiro, de cabeça para baixo, dentro da poça */
  for (let k = 0; k < LETREIROS.length; k++) {
    if (!potencias[k]) continue;
    const l = LETREIROS[k];
    const o = lugarDo(f, l);
    const aceso = acendeu(f, k);
    for (let j = 0; j < l.m.length; j += POR_PONTO) {
      if (l.m[j + 2] > aceso || l.m[j + 4] > 0) continue;
      const Y = g + (g - (o.y + l.m[j + 1] * o.s)) * 0.4;
      let X = o.x + l.m[j] * o.s;
      const poca = naPoca(f, X, Y);
      X += treme(f, X, Y) * 1.3;
      f.p(X, Y, 1.5 * u, l.m[j + 3] as Cor, (0.26 + 0.7 * lim(poca * 6)) * Math.min(1, potencias[k]));
    }
  }
  /* o que cai na poça abre uma roda: a gota do fio sempre, a chuva quando volta */
  const rodas = 5 + Math.round(chuva * 26);
  for (let i = 0; i < rodas; i++) {
    const q = f.t * (i < 5 ? 0.24 : 0.6) + acaso(i + 4);
    const n = Math.floor(q);
    const r = q - n;
    const [px, py, rx, ry] = POCAS[i % 3];
    const s = acaso(i * 13 + n * 7);
    const x = f.lugar.x + px * w + (s - 0.5) * rx * 1.2 * Math.min(1, w / (1180 * u)) * u;
    const y = g + (py + (acaso(i * 5 + n) - 0.5) * ry) * u;
    const R = (4 + r * (i < 5 ? 46 : 20)) * u;
    const m = Math.round(R / (1.5 * u));
    for (let a = 0; a < m; a++)
      f.p(
        x + Math.cos((a / m) * TAU) * R,
        y + Math.sin((a / m) * TAU) * R * 0.26,
        1.05 * u,
        0,
        (1 - r) ** 1.4 * 0.72 * (i < 5 ? 1 : chuva),
      );
  }
  /* o objeto aceso no meio também tem o reflexo dele */
  if (f.ocupado > 0.02)
    for (let i = 0; i < 90; i++) {
      const y = g + (20 + acaso(i) * 84) * u;
      const x = f.lugar.x + (acaso(i + 9) - 0.5) * (120 + (y - g)) * u;
      f.p(x + treme(f, x, y) * 2, y, 1.5 * u, i % 3 ? 1 : 2, 0.5 * f.ocupado * acaso(i + 30));
    }
}

/* ── Os prédios ────────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** De onde a onde (fração da largura), o alto acima da guia, e quantas unidades tem cada janela. */
const PREDIOS = [
  [-0.62, -0.333, 268, 31],
  [-0.33, -0.172, 204, 27],
  [0.172, 0.325, 222, 28],
  [0.328, 0.62, 262, 32],
] as const;
function predio(f: Folha, k: number) {
  const { u, w } = f;
  const [a, b, alto, vao] = PREDIOS[k];
  const anda = f.lugar.x - f.olhar * 5 * u;
  const [x0, x1] = [anda + a * w, anda + b * w];
  const g = guia(f);
  const s = Math.min(1, (f.chao - f.topo) / (252 * u));
  const topo = g - alto * s * u;
  const loja = 58 * s; /* o térreo é loja */
  const noite = hora(f, NEBLINA);
  const passo = 7.1 * u;
  const andar = 40 * s;
  const janela = (x: number, y: number) => {
    const i = Math.floor(x / vao);
    const n = Math.floor(y / andar);
    const px = x - i * vao;
    const py = y - n * andar;
    return px > 6 && px < vao - 5 && py > 8 && py < andar - 7 ? i * 17 + n * 53 + k * 101 : -1;
  };
  for (let y = g - 8 * u, j = 0; y > Math.max(topo, f.topo - 4 * u); y -= passo * 0.86, j++) {
    const Y = (g - y) / u - loja;
    for (let x = Math.max(x0, -passo); x < Math.min(x1, w + passo); x += passo) {
      const px = x + (j % 2) * passo * 0.5;
      if (px > x1 || f.escondido(px, y)) continue;
      const beira = px - x0 < passo * 0.9 || x1 - px < passo * 0.9;
      const luz = banho(f, px, y);
      const cor = corDoBanho;
      if (Y > 4) {
        const q = janela((px - x0) / u, Y - 4);
        if (q >= 0) {
          /* as janelas se acendem e se apagam sem pressa; de madrugada, quase nenhuma */
          const r = acaso(q);
          const acesa = r > 0.6 ? liso(Math.sin(f.t * 0.05 + r * 90) * 2.4 + 1.5 - noite * 1.7) : 0;
          if (acesa > 0.04) {
            const quem: Cor = r > 0.9 ? 2 : r > 0.8 ? 1 : 0;
            f.p(px, y, 1.55 * u, quem, (f.claro ? 0.5 : 0.62) * acesa * (0.75 + 0.25 * acaso(q + j * 3)));
          } else if (luz > 0.2) f.p(px, y, 0.8 * u, cor, luz * (f.claro ? 0.2 : 0.26));
          continue;
        }
      }
      const parede = Math.abs(Y) < 4;
      const t = f.claro ? 0.16 + luz * 0.36 + (beira ? 0.2 : 0) : (beira || parede ? 0.2 : 0.075) + luz * 0.62;
      f.p(px, y, (0.86 + Math.min(1, luz) * 0.5) * u, luz > 0.16 ? cor : 0, t);
    }
  }
  /* a cornija: duas linhas claras no alto, e o beiral */
  if (topo > f.topo - 6 * u)
    for (let x = Math.max(-4, x0 - 5 * u); x < Math.min(w + 4, x1 + 5 * u); x += 4.8 * u)
      for (let q = 0; q < 2; q++) {
        const Y = topo + q * 5 * u;
        if (f.escondido(x, Y)) continue;
        const b = banho(f, x, Y);
        f.p(x, Y, 1.2 * u, b > 0.2 ? corDoBanho : 0, tom(f, (q ? 0.16 : 0.34) + b * 0.6));
      }
  /* o toldo listrado da loja, e a vitrine acesa por baixo */
  const [t0, t1] = [Math.max(x0 + 12 * u, -20 * u), Math.min(x1 - 12 * u, w + 20 * u)];
  const quem: Cor = k % 3 === 0 ? 2 : 1;
  for (let x = t0; x < t1; x += 5.1 * u) {
    const i = Math.floor((x - x0) / (16 * u));
    const barra = Math.abs((((x - x0) / (16 * u)) % 1) - 0.5) * 2;
    for (let j = 0; j < 5; j++) {
      const y = g + (-loja * 0.98 + j * 4.6 + (j === 4 ? (1 - barra * barra) * 3.4 : 0)) * u;
      const X = x + (x - (t0 + t1) / 2) * j * 0.008;
      if (f.escondido(X, y)) continue;
      const b = banho(f, X, y);
      f.p(X, y, 1.45 * u, i % 2 ? quem : 0, (i % 2 ? 0.55 : 0.3) * (f.claro ? 1 : 0.62 + b * 0.7) * (1 - j * 0.07));
    }
    for (let j = 0; j < 5; j++) {
      const y = g - (29 - j * 5) * u;
      if (f.escondido(x, y)) continue;
      const porta = Math.abs((x - mist(t0, t1, 0.62)) / u) < 11;
      const vulto = acaso(Math.floor((x - x0) / (15 * u)) + k * 9) * 5.4 > j + 1.5;
      if (vulto && !porta) continue;
      f.p(x, y, 1.25 * u, porta ? 0 : quem, (porta ? 0.22 : 0.46) * (1 - noite * 0.4) * (f.claro ? 0.8 : 1));
    }
  }
}

/** A rua que foge: o lado dos prédios em perspectiva, a neblina no fim dela e os faróis que chegam. */
function fuga(f: Folha) {
  const { u, w } = f;
  const g = guia(f);
  const anda = f.olhar * 5 * u;
  const vx = f.lugar.x + w * 0.012 - f.olhar * u;
  const vy = g - 34 * u;
  const nevoa = hora(f, NEBLINA);
  f.luz(vx, vy - 10 * u, 150 * u, 2, (f.claro ? 0.12 : 0.17) * (1 + nevoa * 0.8));
  f.luz(vx, vy, 66 * u, 1, (f.claro ? 0.1 : 0.17) * (1 + nevoa * 0.6));
  for (const lado of [-1, 1]) {
    const cx = f.lugar.x + lado * w * 0.172 - anda;
    const alto = (lado < 0 ? 204 : 222) * Math.min(1, (f.chao - f.topo) / (252 * u)) * u;
    const colunas = 27;
    for (let i = 1; i <= colunas; i++) {
      /* cada coluna está mais longe que a outra: o passo encolhe */
      const k = 1 / (1 + i * 0.105);
      const x = vx + (cx - vx) * k;
      const pe = vy + (g - vy) * k;
      const topo = vy - (alto - 34 * u) * k * [1, 1.3, 0.86, 1.24, 1.02, 1.4][Math.floor((i - 1) / 5)];
      const janela = i % 3 > 0;
      const passo = Math.max(3.4 * u, 7 * k * u);
      for (let y = topo, j = 0; y < pe; y += passo, j++) {
        if (y < f.topo - 4 || f.escondido(x, y)) continue;
        const r = acaso(Math.floor(i / 3) * 7 + Math.floor(j / 3) * 31 + lado * 3);
        const acesa = janela && j % 3 > 0 && r > 0.56 && pe - y > 20 * u * k;
        const luz = banho(f, x, y) * 0.8 + 0.1 * k;
        f.p(
          x,
          y,
          (0.72 + 0.5 * k + (acesa ? 0.25 : 0)) * u,
          acesa ? (r > 0.8 ? 2 : 0) : luz > 0.2 ? corDoBanho : 0,
          acesa ? 0.6 * (1 - nevoa * 0.45) : (f.claro ? 0.2 : 0.13) + luz * 0.6 + (j === 0 || i % 5 === 1 ? 0.14 : 0),
        );
      }
    }
  }
  /* o fim da rua: a cidade em três alturas, com as janelas miúdas */
  for (let i = -9; i <= 9; i++) {
    const n = Math.floor((i + 9) / 3);
    const alto = (34 + acaso(n + 21) * 62) * (1 - Math.abs(i) * 0.02);
    for (let y = 0; y < alto; y += 4.8) {
      const [X, Y] = [vx + i * 5.2 * u, vy + (18 - y) * u];
      if (f.escondido(X, Y)) continue;
      const acesa = acaso(i * 7 + Math.round(y) * 3 + 5) > 0.7;
      f.p(X, Y, (acesa ? 1.15 : 0.8) * u, acesa ? (n % 2 ? 1 : 0) : 2, (acesa ? 0.55 : 0.24) * (1 - nevoa * 0.5));
    }
  }
  /* os letreiros de longe: só manchas de cor na neblina */
  for (let i = 0; i < 9; i++) {
    const lado = i % 2 ? 1 : -1;
    const k = 0.62 - i * 0.055;
    const x = vx + lado * w * 0.15 * k;
    const y = vy - (30 + acaso(i + 3) * 90) * k * u;
    const b = 0.5 + 0.3 * Math.sin(f.t * 0.5 + i * 1.7);
    f.luz(x, y, 26 * k * u + 6 * u, i % 3 ? 1 : 2, 0.3 * b);
    for (let j = 0; j < 5; j++) f.p(x, y + (j - 2) * 4.4 * k * u, 1.6 * k * u + 0.4, i % 3 ? 1 : 2, 0.75 * b);
  }
  /* quem vem vindo: dois faróis, e o rastro deles na água */
  for (let i = 0; i < 3; i++) {
    const v = (f.t / 17 + i / 3) % 1;
    const k = 0.13 + v ** 2.6 * 0.72;
    const x = vx + (i % 2 ? 1 : -1) * 44 * k * u * 1.7;
    const y = vy + (g - vy) * k * 0.9;
    const forca = lim(v * 5) * lim((1 - v) * 4);
    for (const l of [-1, 1]) {
      const X = x + l * 15 * k * u;
      if (f.escondido(X, y)) continue;
      f.p(X, y, (1 + 2.1 * k) * u, i % 2 ? 1 : 0, forca * 0.95);
      f.luz(X, y, (8 + 30 * k) * u, i % 2 ? 1 : 0, 0.3 * forca);
      for (let j = 1; j < 6; j++) f.p(X, y + j * 4 * u * (0.4 + k), 1.1 * u, i % 2 ? 1 : 0, forca * (0.5 - j * 0.08));
    }
  }
}

/** O bonde: comprido, de janelas acesas, com gente dentro (só a sombra). */
function passaBonde(f: Folha) {
  const { u } = f;
  const v = bonde(f);
  if (v < -0.3 || v > 1.3) return;
  const g = guia(f);
  const x = v * f.w;
  const meia = 116;
  const alto = 74;
  for (let j = 0, Y = 4; Y < alto; j++, Y += 4.7)
    for (let X = -meia + (j % 2) * 2.5; X <= meia; X += 5) {
      const canto = Math.max(0, Math.abs(X) - meia + 9) ** 2 / 9;
      if (Y > alto - canto || (Y < 8 && Math.abs(Math.abs(X) - 74) < 15)) continue;
      const vao = (((X + meia) % 29) + 29) % 29;
      const naJanela = Y > 31 && Y < 60 && vao > 3.5 && vao < 27 && Math.abs(X) < meia - 5;
      const n = Math.floor((X + meia) / 29);
      const gente = acaso(n + 40) > 0.55 && Math.hypot(vao - 15, Y - 46) < 5.2;
      const ombro = acaso(n + 40) > 0.55 && Y < 38 && Math.abs(vao - 15) < 8;
      const beira = Y > alto - 5 || Y < 8 || Math.abs(X) > meia - 5;
      const faixa = Y > 19 && Y < 25;
      f.p(
        x + X * u,
        g + (10 - Y) * u,
        (naJanela ? 1.7 : 1.3) * u,
        naJanela || beira ? 0 : faixa ? 1 : 2,
        naJanela ? (gente || ombro ? 0.12 : 0.92) : beira ? 0.7 : faixa ? 0.9 : 0.36,
      );
    }
  f.luz(x, g - 36 * u, 130 * u, 0, f.claro ? 0.05 : 0.13);
  f.luz(x + meia * u, g - 8 * u, 40 * u, 0, 0.35);
  for (let X = -meia; X <= meia; X += 3) f.cobre(x + X * u, g + (12 - alto) * u);
}

/** Quem passa de guarda-chuva: a copa em gomos, o casaco comprido, o passo sem pressa. Tudo sombra, com a beira acesa. */
function passantes(f: Folha) {
  const { u, w } = f;
  const g = guia(f);
  const n = estreita(f) ? 2 : 5;
  for (let i = 0; i < n; i++) {
    const lado = i % 2 ? -1 : 1;
    const passo = (13 + acaso(i + 2) * 9) * lado;
    const largo = w + 160 * u;
    const x = ((((acaso(i + 5) * largo + (i * largo) / n + f.t * passo * u) % largo) + largo) % largo) - 80 * u;
    const perto = 0.86 + (i % 3) * 0.13;
    const s = perto * u;
    const pe = g + (3 + (i % 3) * 9) * u;
    const ritmo = f.t * passo * 0.16;
    const y0 = pe - (64 + Math.abs(Math.sin(ritmo)) * 1.3) * s;
    const cor: Cor = i % 3 === 0 ? 1 : i % 3 === 1 ? 2 : 0;
    const some = 1 - 0.75 * liso(f.ocupado) * liso(1.5 - Math.abs(x - f.lugar.x) / (150 * u));
    /* a copa: redonda, em gomos, com a barra em ondas */
    for (let j = 0; j < 6; j++) {
      const v = (j + 0.5) / 6;
      const meia = Math.sqrt(1 - (1 - v) ** 2) * 28;
      const m = Math.max(1, Math.round(meia / 3.5));
      for (let q = -m; q <= m; q++) {
        const a = q / m;
        const X = x + (a * meia + lado * 3) * s;
        const Y = y0 + (v * 19 - 2 - (j === 5 ? Math.abs(Math.sin(a * 6.28)) * 2.6 : 0)) * s;
        const b = banho(f, X, Y - 24 * u);
        const gomo = 0.5 + 0.5 * Math.abs(Math.cos(a * 4.7));
        const luz = (f.claro ? 0.34 : 0.2) + gomo * 0.34 + (1 - v) * 0.28 + b * 0.35;
        f.p(X, Y, 1.55 * s, cor, some * lim(luz));
      }
    }
    for (let q = 0; q < 3; q++) f.p(x + lado * 3 * s, y0 - (2 + q * 2.4) * s, 0.9 * s, 0, 0.7 * some);
    /* o casaco: ombro, barra larga, e a beira do lado da luz */
    for (let j = 0; j < 11; j++) {
      const v = j / 10;
      const meia = (6 + v * 4.6 - (j === 0 ? 2 : 0)) * s;
      const Y = y0 + (14 + v * 33) * s;
      for (let q = -3; q <= 3; q++) {
        const X = x + (q / 3) * meia + Math.sin(ritmo + v) * v * 1.4 * s;
        const b = banho(f, X, Y);
        const aceso = Math.abs(q) === 3 ? 0.26 + b * 0.7 : 0.12;
        f.p(X, Y, 1.35 * s, b > 0.3 && Math.abs(q) === 3 ? corDoBanho : 0, some * (f.claro ? 0.7 : aceso));
      }
    }
    for (const l of [0, Math.PI])
      for (let j = 0; j < 5; j++)
        for (let q = 0; q < 2; q++)
          f.p(
            x + (Math.sin(ritmo + l) * j * 1.5 + q * 2.2 - 1 + Math.cos(l) * 2.4) * s,
            y0 + (49 + j * 3.4 - Math.max(0, Math.cos(ritmo + l)) * j * 0.5) * s,
            1.2 * s,
            0,
            some * (f.claro ? 0.7 : 0.3),
          );
    /* o reflexo: uma mancha que treme debaixo do pé */
    for (let j = 1; j < 9; j++) {
      const Y = pe + j * 4 * s;
      for (let q = -1; q <= 1; q++)
        f.p(x + q * (4 + j) * s + treme(f, x, Y) * 1.6, Y, 1.2 * s, j > 5 ? cor : 0, some * (0.34 - j * 0.03));
    }
    for (let q = -9; q <= 9; q++)
      f.cobre(x + (q * 2.9 + lado * 3) * s, y0 + (17 - Math.sqrt(1 - (q / 9.4) ** 2) * 17) * s, 2);
  }
}

/** Os fios que cruzam a esquina, com as gotas que correm até a barriga deles e pingam na poça. */
function fios(f: Folha) {
  const { u, w } = f;
  const som = Math.sin(f.troca * Math.PI) * 5;
  for (let k = 0; k < 3; k++) {
    const y0 = f.topo + (12 + k * 15) * u;
    const y1 = f.topo + (30 - k * 8 + (k === 2 ? 26 : 0)) * u;
    const barriga = (24 + k * 13) * u;
    const em = (v: number) =>
      [
        v * w - f.olhar * 8 * u,
        mist(y0, y1, v) +
          Math.sin(v * Math.PI) * (barriga + Math.sin(f.t * 0.6 + k) * 2 * u + som * u) +
          f.eco(v * 0.6) * Math.sin(v * 40 - f.t * 12) * 4 * u,
      ] as const;
    const n = Math.round(w / (5.6 * u));
    for (let i = 0; i <= n; i++) {
      const [x, y] = em(i / n);
      const b = banho(f, x, y);
      f.p(x, y, 0.95 * u, b > 0.3 ? corDoBanho : 0, (f.claro ? 0.5 : 0.26) + b * 0.4);
    }
    for (let i = 0; i < 9; i++) {
      const q = (f.t * 0.035 + acaso(i + k * 20)) % 1;
      const lado = i % 2 ? 1 : -1;
      const [x, y] = em(0.5 + lado * 0.45 * (1 - q) ** 0.7);
      f.p(x, y + 2.6 * u, 1.5 * u, 0, 0.8 * lim(q * 8));
    }
    /* o pingo */
    const cai = (f.t * 0.24 + k / 3) % 1;
    if (cai > 0.72) {
      const [x, y] = em(0.5 + (acaso(Math.floor(f.t * 0.24 + k / 3) + k) - 0.5) * 0.5);
      const q = (cai - 0.72) / 0.28;
      for (let j = 0; j < 4; j++)
        f.p(x, y + (guia(f) + 50 * u - y) * q * q - j * 4 * u, (1.5 - j * 0.25) * u, 0, 0.85 - j * 0.2);
    }
  }
}

/** O bueiro respira, e o vapor pega a cor do letreiro mais perto. */
function bueiro(f: Folha) {
  const { u } = f;
  const x0 = f.lugar.x - f.w * (estreita(f) ? 0.3 : 0.148);
  const y0 = guia(f) + 36 * u;
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < 26 - k * 6; i++) {
      const a = (i / (26 - k * 6)) * TAU;
      f.p(x0 + Math.cos(a) * (24 - k * 7) * u, y0 + Math.sin(a) * (6.6 - k * 2) * u, 1.15 * u, 0, 0.5 - k * 0.1);
    }
  const recua = 1 - 0.6 * liso(f.ocupado);
  for (let i = 0; i < 190; i++) {
    const s = acaso(i + 9);
    const v = (f.t * (0.05 + s * 0.035) + acaso(i + 70)) % 1;
    const gira = Math.sin(v * 7 + s * TAU + f.t * 0.3) * (6 + v * 24);
    const x = x0 + ((acaso(i + 31) - 0.5) * (18 + v * 46) + gira + v * v * 34 + f.som * v * 20) * u;
    const y = y0 - v * 172 * u;
    const b = banho(f, x, y);
    f.p(
      x,
      y,
      (0.8 + v * 1.1) * u,
      b > 0.26 && i % 3 ? corDoBanho : 0,
      Math.sin(v * Math.PI) ** 0.8 * (0.2 + b * 0.55) * recua,
    );
  }
  for (let i = 0; i < 7; i++) {
    const v = (f.t * 0.055 + i / 7) % 1;
    const x = x0 + (Math.sin(v * 6 + i) * 14 * v + v * v * 34) * u;
    f.luz(
      x,
      y0 - v * 165 * u,
      (16 + v * 34) * u,
      i % 2 ? 0 : 1,
      (f.claro ? 0.06 : 0.1) * Math.sin(v * Math.PI) * recua,
    );
  }
}

/** Muito perto do olho, fora de foco: luzes redondas nas duas pontas e, com chuva, as gotas no vidro. */
function perto(f: Folha) {
  const { u, w } = f;
  const anda = -f.olhar * 26 * u;
  for (let i = 0; i < 10; i++) {
    const lado = i % 2 ? 1 : 0;
    const x = lado * w + (lado ? -1 : 1) * (acaso(i + 2) * 56 - 16) * u + anda;
    const y = mist(f.topo + 30 * u, f.chao + 26 * u, acaso(i + 13)) + Math.sin(f.t * 0.2 + i) * 4 * u;
    const r = (13 + acaso(i + 6) * 17) * u;
    const cor: Cor = i % 2 ? 1 : 2;
    const forca = (f.claro ? 0.09 : 0.1) * (0.8 + 0.3 * Math.sin(f.t * 0.4 + i * 1.3));
    f.p(x, y, r, cor, forca * 0.6);
    f.luz(x, y, r * 1.7, cor, forca * 1.5);
  }
}

const cena: CenaViva = {
  chao(f) {
    rua(f);
  },
  lugar(f) {
    const { u, w } = f;
    medir(f);
    const chuva = hora(f, CHUVA);
    const nevoa = hora(f, NEBLINA);
    /* da frente para o fundo */
    passantes(f);
    passaBonde(f);
    for (let k = 0; k < PREDIOS.length; k++) predio(f, k);
    fuga(f);
    for (let i = 0; i < LETREIROS.length; i++) if (cabe(f, i)) letreiro(f, i);
    fios(f);
    bueiro(f);
    if (chuva > 0.02)
      for (let i = 0; i < 130; i++) {
        const z = acaso(i + 3);
        const q = (f.t * (0.9 + z * 0.6) + acaso(i + 60)) % 1;
        const x = acaso(i + 130 + Math.floor(f.t * (0.9 + z * 0.6) + acaso(i + 60))) * w * 1.1 - q * 26 * u;
        const y = mist(f.topo, guia(f) + (10 + z * 60) * u, q);
        const b = banho(f, x, y);
        for (let k = 0; k < 4; k++)
          f.p(
            x + k * 0.8 * u,
            y - k * 4.4 * u,
            (0.6 + z * 0.5) * u,
            b > 0.3 ? corDoBanho : 0,
            chuva * (0.24 + b * 0.5) * (1 - k * 0.18),
          );
      }
    if (nevoa > 0.02)
      for (let i = 0; i < 12; i++) {
        const x =
          ((((acaso(i) * w + f.t * (4 + acaso(i + 3) * 5) * u) % (w + 300 * u)) + w + 300 * u) % (w + 300 * u)) -
          150 * u;
        f.luz(
          x,
          guia(f) - acaso(i + 8) * 120 * u,
          (90 + acaso(i + 5) * 70) * u,
          i % 3 ? 2 : 0,
          nevoa * (f.claro ? 0.05 : 0.07),
        );
      }
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'palavra:1022', tamanho: 1.06, sobe: 14 } /* o flamingo, inteiro aceso */,
    vazio: { gravura: 'palavra:3', tamanho: 0.92, sobe: 20 } /* o guarda-chuva que alguém esqueceu */,
    ouvir: { gravura: 'palavra:897', tamanho: 0.98, sobe: 20 } /* o trompete do clube */,
    ler: { gravura: 'palavra:612', tamanho: 0.98, sobe: 18 } /* a lâmpada acesa até tarde */,
    jogar: { gravura: 'palavra:661', tamanho: 0.96, sobe: 18 } /* o alvo do parque */,
  },
  /* nasce no fio que cruza a esquina: é por ele que a corrente chega */
  materia: (f, a, b) => [f.lugar.x + (a - 0.5) * f.w * 0.62, f.topo + (34 + b * 30) * f.u],
  tempos: [2.3, 1],
  viaja(f, g, mx, my, e, s) {
    if (f.indo > 0) {
      /* a corrente só anda em ângulo reto: corre pelo fio, e desce direto para o tubo */
      const pelo = liso(e / 0.5);
      const desce = liso((e - 0.42) / 0.58);
      g.x = mist(mx, g.x, pelo);
      g.y = mist(my + Math.sin(pelo * Math.PI) * 6 * f.u, g.y, desce);
      g.cor = e < 0.9 ? (s > 0.5 ? 1 : 2) : g.cor;
      return;
    }
    /* apagado, escorre para a poça como quem derrete */
    const v = 1 - e;
    const fundo = guia(f) + (22 + s * 40) * f.u;
    g.y = mist(g.y, fundo, v * v * (0.7 + s * 0.3));
    g.x += treme(f, g.x, g.y) * v * 2;
    g.a *= 1 - v * 0.5;
  },
  mexe(f, g, x, y, s, l) {
    /* é um letreiro: a beira é tubo aceso, o miolo é só o brilho dele na chapa */
    const tuboAceso = g.a > 0.7;
    const respira = 0.94 + 0.06 * Math.sin(f.t * 0.7);
    /* uma corrente de luz dá a volta nele, de baixo para cima */
    const passa = Math.exp(-(((0.5 - y - ((f.t * 0.22) % 1.7) + 0.2) / 0.09) ** 2));
    if (tuboAceso) {
      g.cor = g.cor === 1 ? 2 : 1;
      g.r *= 1.12 + passa * 0.3;
      g.a = Math.min(1, respira + passa * 0.2 + f.som * 0.2);
      if (passa > 0.6 && !f.claro) g.cor = 0;
      if (s > 0.94) f.luz(g.x, g.y, l * 0.13, g.cor, (f.claro ? 0.09 : 0.16) * f.ocupado);
    } else {
      g.a = g.cor === 1 ? 0.5 : f.claro ? 0.3 : 0.2;
      g.cor = g.cor === 1 ? 2 : 1;
      g.r *= 0.9;
    }
    g.y += Math.sin(f.t * 0.5) * l * 0.003;
    g.x += Math.sin(f.t * 0.5 + 1) * (y - 0.5) * l * 0.006;
  },
};
export default cena;
