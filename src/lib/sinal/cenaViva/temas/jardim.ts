import { acaso, GIRO, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha, Grao } from '../tipos';

/**
 * JARDIM: o canteiro visto do chão. A glicínia pende do alto, as flores altas fecham os dois lados, e entre elas o campo desce até
 * as árvores na bruma, com um riacho no meio. O som é a BRISA, e a brisa passa por tudo: campo, haste, cacho e pétala. Uma borboleta
 * visita flor por flor; a flor cede com o peso e solta pólen.
 *
 * O dia anda, devagar: a manhã com orvalho, a ventania mansa de pétalas, e o anoitecer com vaga-lumes.
 */
/** Quanto vale agora cada hora do dia (0 a 1): um minuto cada, com a passagem macia. */
const hora = (f: Folha, k: number) => {
  const d = Math.abs((((f.t / 60 + 0.22 - k) % 3) + 3) % 3 - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const MANHA = 0;
const PETALAS = 1;
const NOITINHA = 2;

const terra = (f: Folha, x: number) => f.chao + (Math.sin(x * 0.0058 + 2) * 6 + Math.sin(x * 0.016) * 3) * f.u;
/** Onde o campo acaba e começa a bruma. */
const horizonte = (f: Folha) => f.chao - Math.min(104 * f.u, (f.chao - f.topo) * 0.36);
const sopro = (f: Folha, x: number) => f.eco(Math.abs(x - f.lugar.x) / (720 * f.u));
/** De tempos em tempos uma rajada mansa atravessa o jardim, da esquerda para a direita. */
const rajada = (f: Folha, x: number) => {
  const v = ((f.t + 10.6) % 16) / 6.5;
  if (v > 1.3) return 0;
  const d = (x - (v * 1.35 - 0.2) * f.w) / (190 * f.u);
  return Math.exp(-d * d);
};
/** O quanto a planta deita neste ponto: a mesma conta para todas, e por isso o vento se vê passar. */
const vento = (f: Folha, x: number) => {
  const som = sopro(f, x);
  return (
    Math.sin(f.t * 0.8 + (x / f.u) * 0.01) * 0.2 +
    /* a tela mudou: uma lufada passa por todo mundo */
    Math.sin(f.troca * Math.PI) * 0.55 +
    rajada(f, x) * (0.95 + 0.2 * Math.sin(f.t * 3.2 + x * 0.03)) +
    (som > 0.004 ? som * (0.5 + 0.8 * Math.sin(f.t * 4.6 + x * 0.02)) : 0)
  );
};
/** O sol da manhã e a lua do fim da tarde moram no mesmo canto do céu. */
const astro = (f: Folha) => ({ x: f.w * 0.71 - f.olhar * 2 * f.u, y: mist(f.topo, horizonte(f), 0.42) });
/** No escuro, o lado da luz tem mais tinta; no papel, é o da sombra. */
const tom = (f: Folha, luz: number) => (f.claro ? 0.98 - 0.62 * lim(luz) : 0.16 + 0.84 * lim(luz));

/** Uma lâmina cheia (folha ou pétala): um lado na luz, o outro na sombra, a nervura funda. Devolve a ponta. */
function lamina(
  f: Folha,
  x: number,
  y: number,
  giro: number,
  l: number,
  meia: number,
  curva: number,
  cor: Cor,
  forca: number,
  nervura = true,
) {
  const n = Math.max(2, Math.round(l / (4.8 * f.u)));
  const passo = l / n;
  let a = giro;
  for (let i = 0; i < n; i++) {
    const q = (i + 0.5) / n;
    a = giro + curva * q;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    x += c * passo;
    y += s * passo;
    const larga = meia * Math.sin(q ** 0.75 * Math.PI) ** 0.85;
    const m = Math.max(1, Math.round((larga * 2) / (4.3 * f.u)));
    /* a luz vem de cima: o lado de cima da lâmina é o claro, seja qual for o giro */
    const cima = c >= 0 ? -1 : 1;
    for (let j = 0; j <= m; j++) {
      const v = (j / m) * 2 - 1;
      const naLuz = v * cima > 0;
      const luz =
        nervura && Math.abs(v) < 0.2 && m > 2 ? 0.12 : naLuz ? 0.8 + 0.2 * q : 0.4 - 0.12 * Math.abs(v) + q * 0.1;
      f.p(x - s * v * larga, y + c * v * larga, (1.25 + (naLuz ? 0.22 : 0)) * f.u, cor, forca * tom(f, luz));
    }
  }
  return [x, y, a] as const;
}

/* ── As flores altas dos dois lados ── */
const POR_LADO = 5;
interface Planta {
  i: number;
  x: number;
  alto: number;
  tipo: number;
  forca: number;
}
function plantas(f: Folha): Planta[] {
  const l: Planta[] = [];
  const s = Math.min(1, f.w / (980 * f.u));
  for (const lado of [0, 1])
    for (let k = 0; k < POR_LADO; k++) {
      const q = k / POR_LADO;
      const i = k + lado * POR_LADO;
      const x = (26 + q * 330 + acaso(i + 20) * 26) * s * f.u;
      const alto = Math.min((206 - q * 128) * (0.84 + acaso(i + 4) * 0.3) * f.u, f.chao - f.topo - 54 * f.u);
      l.push({
        i,
        x: (lado ? f.w - x : x) - f.olhar * (17 - q * 8) * f.u,
        alto,
        tipo: [0, 2, 1, 0, 1][(k + lado * 2) % 5],
        forca: 1 - q * 0.22,
      });
    }
  return l;
}
/** A visita da borboleta: nove segundos por flor, quatro deles voando. */
const VISITA = 9;
const VOO = 4.2;
const visita = (f: Folha) => {
  const t = f.t + 6.8;
  const n = Math.floor(t / VISITA);
  const flor = (k: number) => [0, 3, 8, 5, 6, 2, 4, 9, 7, 1][((k % 10) + 10) % 10];
  return { v: t - n * VISITA, de: flor(n - 1), para: flor(n) };
};
/** O quanto a flor cede: afunda quando a borboleta pousa, e balança quando ela sai. */
const peso = (f: Folha, i: number) => {
  const { v, de, para } = visita(f);
  const solta = v - VOO;
  if (i === para && solta > 0) return 6 + Math.exp(-solta * 1.5) * (Math.sin(solta * 6) * 9 - 6);
  if (i === de && v < VOO) return Math.exp(-v * 1.5) * Math.cos(v * 6) * 6;
  return 0;
};
/** O caminho da haste, do pé (0) à flor (1). */
const haste = (f: Folha, p: Planta) => {
  const pe = terra(f, p.x) + 6 * f.u;
  const tomba = ((acaso(p.i) - 0.5) * 42 + vento(f, p.x) * 24) * f.u;
  const cede = peso(f, p.i) * f.u;
  return (q: number) => [p.x + (tomba + cede * 0.7) * q * q, pe - p.alto * q + cede * q * q] as const;
};

/** A gota de orvalho: engorda na nervura, escorre até a ponta, pinga e abre um anel no chão. */
function orvalho(f: Folha, x: number, y: number, a: number, s: number) {
  const forca = hora(f, MANHA);
  if (forca < 0.03) return;
  const { u } = f;
  const v = (f.t / 9 + s) % 1;
  const chao = terra(f, x) + 4 * u;
  if (v < 0.72) {
    const q = liso(v / 0.62);
    const volta = (1 - q) * 20 * u;
    const [X, Y] = [x - Math.cos(a) * volta, y - Math.sin(a) * volta + q * 2.5 * u];
    const r = (1.3 + q * 1.5) * u;
    f.p(X, Y, r, f.claro ? 2 : 0, forca);
    if (!f.claro) f.luz(X, Y, r * 5, 0, 0.3 * forca);
  } else if (v < 0.82) {
    const Y = mist(y, chao, ((v - 0.72) / 0.1) ** 2);
    for (let k = 0; k < 4; k++) f.p(x, Y - k * 3 * u, (2.1 - k * 0.4) * u, 0, forca * (1 - k * 0.24));
  } else {
    const q = (v - 0.82) / 0.18;
    for (let i = 0; i < 18; i++) {
      const b = (i / 18) * TAU;
      f.p(x + Math.cos(b) * (3 + q * 20) * u, chao + Math.sin(b) * (1 + q * 5) * u, 1.1 * u, 0, forca * (1 - q) * 0.9);
    }
  }
}

function flor(f: Folha, x: number, y: number, tipo: number, i: number, forca: number) {
  const { u } = f;
  const noite = hora(f, NOITINHA);
  const abre = 0.86 + 0.07 * Math.sin(f.t * 0.4 + i) + sopro(f, x) * 0.2 - noite * 0.3;
  if (tipo === 0) {
    /* margarida: pétalas cheias em volta, vista um pouco de lado, com o miolo em cúpula */
    const R = (34 - (i % 3) * 4) * u;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU + i + Math.sin(f.t * 0.3 + i) * 0.05;
      const [c, s] = [Math.cos(a), Math.sin(a) * 0.76];
      const l = R * (0.7 + (k % 3) * 0.05) * abre * Math.hypot(c, s);
      /* as de baixo ficam na sombra das outras */
      const luz = 0.98 - (s > 0 ? s * 0.45 : 0);
      for (let j = 0; j < 6; j++) {
        const q = (j + 1) / 6;
        const meia = Math.sin(q ** 1.3 * 2.7) * 3.1 * u;
        for (const v of j > 1 ? [-1, 1] : [0]) {
          const [X, Y] = [c * (R * 0.27 + q * l), s * (R * 0.27 + q * l)];
          f.p(x + X - Math.sin(a) * v * meia, y + Y + Math.cos(a) * v * meia * 0.8, 1.5 * u, 0, forca * luz * (0.6 + q * 0.4));
        }
      }
    }
    for (let k = 0; k < 34; k++) {
      const q = Math.sqrt((k + 0.5) / 34);
      const [a, b] = [Math.cos(k * GIRO) * q, Math.sin(k * GIRO) * q];
      f.p(x + a * R * 0.29, y + b * R * 0.22 - (1 - q * q) * 3 * u, 1.35 * u, 2, forca * tom(f, 0.6 - b * 0.45 + a * 0.2));
    }
  } else if (tipo === 1) {
    /* papoula: um copo de pétalas largas, aceso por dentro */
    const R = 28 * u;
    for (const [g, l, m] of [
      [-0.66, 0.9, 0.42],
      [0.66, 0.9, 0.42],
      [-0.26, 1.02, 0.44],
      [0.26, 1.02, 0.44],
    ])
      lamina(f, x, y + 5 * u, -Math.PI / 2 + g * abre * 1.15, R * l, R * m, -g * 0.7, 2, forca, false);
    for (let k = 0; k < 9; k++)
      f.p(x + (k - 4) * 2.1 * u, y - (15 + ((k * 5) % 7) * 1.1) * u, 1.2 * u, 0, forca * 0.95);
  } else {
    /* dedaleira: sinos que diminuem para o alto */
    for (let k = 0; k < 9; k++) {
      const l = (14 - k * 1.15) * u;
      const lado = k % 2 ? 1 : -1;
      const Y = y + (22 - k * 8.2) * u;
      lamina(f, x + lado * u, Y, Math.PI / 2 - lado * (1.02 - k * 0.03), l, l * 0.36, lado * 0.45, k > 6 ? 1 : 2, forca, false);
    }
  }
}

function canteiro(f: Folha) {
  const { u } = f;
  for (const p of plantas(f)) {
    const em = haste(f, p);
    const n = Math.round(p.alto / (3.7 * u));
    for (let k = 0; k <= n; k++) {
      const [X, Y] = em(k / n);
      for (let j = -1; j <= 1; j++)
        f.p(X + j * (1.9 - (k / n) * 0.5) * u, Y, 1.25 * u, 1, p.forca * tom(f, [0.25, 0.5, 0.95][j + 1]));
    }
    const folhas = Math.max(2, Math.round(p.alto / (35 * u)));
    for (let k = 0; k < folhas; k++) {
      const q = (k + 0.5) / (folhas + 0.5);
      const [X, Y] = em(q);
      const lado = (k + p.i) % 2 ? 1 : -1;
      const l = (52 - q * 24) * (0.85 + acaso(p.i * 7 + k) * 0.3) * u;
      const sobe = 0.85 - vento(f, X) * lado * 0.2;
      const giro = lado > 0 ? -sobe : Math.PI + sobe;
      const [px, py, a] = lamina(f, X, Y, giro, l, l * 0.2, lado * 1.05, 1, p.forca * 0.95);
      if (k === 1 && p.i % 5 < 4) orvalho(f, px, py, a, acaso(p.i + 2));
    }
    const [X, Y] = em(1);
    flor(f, X, Y, p.tipo, p.i, p.forca);
  }
}

/** Uma borboleta de asas cheias: `bate` de 0 (fechada) a 1 (aberta). */
function borboleta(f: Folha, x: number, y: number, t: number, bate: number, giro: number, forca: number) {
  const { u } = f;
  const [c, s] = [Math.cos(giro), Math.sin(giro)];
  const poe = (a: number, b: number, r: number, cor: Cor, a_: number) =>
    f.p(x + a * c - b * s, y + a * s + b * c, r * u, cor, forca * a_);
  for (const lado of [-1, 1])
    for (const [cx, cy, rx, ry, n] of [
      [0.62, -0.42, 0.6, 0.5, 34],
      [0.44, 0.36, 0.42, 0.4, 20],
    ])
      for (let i = 0; i < n; i++) {
        const q = Math.sqrt((i + 0.5) / n);
        const a = Math.cos(i * GIRO) * q;
        const b = Math.sin(i * GIRO) * q;
        poe(
          lado * (cx + a * rx) * t * mist(0.22, 1, bate),
          (cy + b * ry - a * 0.16) * t,
          1.3,
          q > 0.8 ? 0 : 2,
          q > 0.8 ? 1 : tom(f, 0.45 + 0.5 * bate - b * 0.2),
        );
      }
  for (let i = 0; i < 6; i++) poe(0, (-0.36 + i * 0.16) * t, 1.5, 0, 1);
}
function visitante(f: Folha) {
  const { u } = f;
  const { v, de, para } = visita(f);
  const todas = plantas(f);
  const pouso = (i: number) => {
    const [x, y] = haste(f, todas[i])(1);
    return [x + 13 * u, y - (todas[i].tipo === 2 ? 60 : todas[i].tipo ? 40 : 34) * u] as const;
  };
  const [bx, by] = pouso(para);
  if (v < VOO) {
    const q = liso(v / VOO);
    const [ax, ay] = pouso(de);
    const solta = Math.sin(q * Math.PI);
    const x = mist(ax, bx, q) + Math.sin(f.t * 2.1) * 15 * solta * u;
    const y = mist(ay, by, q) - solta * 34 * u + (Math.sin(f.t * 3.4) * 9 + Math.sin(f.t * 1.3) * 12) * solta * u;
    borboleta(f, x, y, 21 * u, 0.5 + 0.5 * Math.sin(f.t * 9), lim((bx - ax) / (300 * u), -1, 1) * 0.5 * solta, 1);
    /* o pólen que ela leva vai ficando pelo caminho */
    for (let i = 1; i < 12; i++) {
      const k = liso((v - i * 0.12) / VOO);
      const a = Math.sin(k * Math.PI);
      f.p(
        mist(ax, bx, k) + (acaso(i) - 0.5) * 14 * u,
        mist(ay, by, k) - a * 34 * u + i * 1.6 * u + (acaso(i + 5) - 0.5) * 12 * u,
        1.1 * u,
        2,
        a * (1 - i / 12) * 0.8,
      );
    }
    return;
  }
  borboleta(f, bx, by, 21 * u, 0.55 + 0.45 * Math.cos((v - VOO) * 1.7), 0.32, 1);
  /* o pólen que o pouso levanta, e que a brisa leva */
  const q = (v - VOO) / 3.6;
  if (q < 1)
    for (let i = 0; i < 54; i++) {
      const a = acaso(i + 3) * TAU;
      const r = (10 + acaso(i + 9) * 46) * (1 - (1 - q) ** 3);
      f.p(
        bx + (Math.cos(a) * r + q * q * 34 + vento(f, bx) * q * 26) * u,
        by + (14 + Math.sin(a) * r * 0.62 - q * 16 + q * q * 40 * acaso(i)) * u,
        (0.9 + acaso(i + 1) * 0.8) * u,
        i % 3 ? 2 : 0,
        (1 - q) * 0.9,
      );
    }
}

/* ── A glicínia ── */
const ramo = (f: Folha, x: number) =>
  f.topo +
  (10 +
    30 * Math.min(1, Math.abs(x - f.lugar.x) / (f.w * 0.5)) ** 2 +
    Math.sin((x / f.u) * 0.0093 + 1) * 7 +
    Math.sin((x / f.u) * 0.021) * 4 +
    vento(f, x) * 1.6) *
    f.u;
function glicinia(f: Folha) {
  const { u, w } = f;
  const anda = f.olhar * -11 * u;
  /* o ramo torcido: dois fios que se cruzam */
  for (let x = -20 * u; x < w + 20 * u; x += 3.8 * u) {
    const X = x + anda;
    for (const g of [-1, 1]) {
      const torce = Math.sin((x / u) * 0.045) * g;
      for (let j = 0; j < 2; j++)
        f.p(X, ramo(f, x) + (torce * 4.2 + j * 2.6) * u, (1.25 + torce * 0.25) * u, 1, tom(f, 0.4 + torce * 0.35 - j * 0.2) * 0.85);
    }
  }
  const n = Math.round(w / (58 * u));
  for (let i = 0; i < n; i++) {
    const x = ((i + acaso(i + 2) * 1.1) / n) * w;
    const borda = Math.min(1, Math.abs(x - f.lugar.x) / (w * 0.42));
    const y = ramo(f, x);
    /* as folhas, em leque, por cima */
    for (let k = 0; k < 4; k++) {
      const a = -0.2 + k * 1.12 + (acaso(i * 5 + k) - 0.5) * 0.7 + vento(f, x) * 0.12;
      const l = (23 + acaso(i + k * 9) * 15) * u;
      lamina(f, x + anda + (1.5 - k) * 11 * u, y, a, l, l * 0.19, a < 1.57 ? 0.5 : -0.5, 1, k % 2 ? 0.62 : 0.9);
    }
    /* o cacho: cheio em cima, em ponta embaixo, e pendura como um pêndulo */
    const l = (24 + borda ** 1.5 * 88) * (0.55 + acaso(i + 30) * 0.95) * u;
    const balanca = vento(f, x + 40 * u) * 0.3 + Math.sin(f.t * 0.9 + i) * 0.03;
    const fileiras = Math.round(l / (4.8 * u));
    for (let k = 1; k <= fileiras; k++) {
      const q = k / fileiras;
      const meia = (8 + acaso(i + 12) * 7) * Math.sin(Math.min(1, q * 3.4) * 1.571) * (1 - q) ** 0.62;
      const m = Math.max(1, Math.round(meia / 2.5));
      for (let j = 0; j <= m; j++) {
        const v = m > 1 ? (j / m) * 2 - 1 : 0;
        const X = x + anda + (v * meia + (acaso(k * 7 + j + i) - 0.5) * 2.4) * u + Math.sin(balanca * q) * l * q;
        f.p(
          X,
          y + (4 + (k % 2)) * u + q * l * Math.cos(balanca * q),
          (1.5 - q * 0.35) * u,
          (k + j * 2) % 5 === 0 ? 0 : 2,
          tom(f, 0.62 + v * 0.42 - q * 0.12) * 0.95,
        );
      }
    }
  }
}

/* ── O que fica longe ── */
/** Uma copa redonda: bolas de folha com o lado do sol aceso. */
function arvore(f: Folha, x: number, pe: number, R: number, i: number, forca: number, passo: number) {
  const luz = Math.sign(astro(f).x - x) * 0.62;
  const balanca = vento(f, x) * R * 0.06;
  for (let y = 0; y < R * 1.1; y += passo) f.p(x, pe - y, 1.2 * f.u, 0, forca * 0.45);
  for (let k = 0; k < 5; k++) {
    const r = R * (0.5 + acaso(i * 5 + k) * 0.22);
    const cx = x + [0, -0.62, 0.62, -0.28, 0.3][k] * R + balanca;
    const cy = pe - R * [1.95, 1.3, 1.25, 1.62, 1.55][k];
    const n = Math.round((r * r * 2.1) / (passo * passo));
    for (let j = 0; j < n; j++) {
      const q = Math.sqrt((j + 0.5) / n);
      const [a, b] = [Math.cos(j * GIRO + i) * q, Math.sin(j * GIRO + i) * q];
      const claro = 0.46 + a * luz * 0.5 - b * 0.3;
      f.p(cx + a * r, cy + b * r * 0.86, 1.15 * f.u, 1, forca * tom(f, claro));
    }
  }
}
const riacho = (f: Folha, q: number) =>
  f.lugar.x + (Math.sin(q * 3.4 + 0.6) * 118 * (0.35 + q) - 40) * f.u - f.olhar * q * 12 * f.u;

function campo(f: Folha) {
  const { u, w } = f;
  const hz = horizonte(f);
  const noite = hora(f, NOITINHA);
  const FILAS = 14;
  for (let k = 0; k < FILAS; k++) {
    const q = k / (FILAS - 3); /* 1 = a linha do chão; as últimas passam por baixo dela */
    const y0 = hz + (f.chao - hz) * q ** 1.45;
    const passo = (5.4 + q * 4) * u;
    const [meio, meia] = [riacho(f, q), (5 + q ** 1.6 * 82) * u];
    const [r, bruma] = [(0.8 + q * 0.5) * u, 0.3 + 0.7 * Math.min(1, q * 1.15)];
    for (let x = ((k % 2) * passo) / 2 - 4; x < w; x += passo) {
      const s = acaso(Math.round(x / passo) + k * 131);
      const d = (x - meio) / meia;
      if (q > 0.04 && Math.abs(d) < 1) {
        /* a água: devolve o céu em riscos que piscam devagar */
        const risco = Math.sin((x / u) * 0.05 + k * 2.1 + Math.sin(f.t * 0.7 + k) * 1.6);
        const forca = 0.2 + 0.8 * lim(risco * 1.8 - 0.1);
        if (Math.abs(d) > 0.9) f.p(x, y0 - 2 * u, r * 1.3, 1, bruma * tom(f, 0.8));
        else if (forca > 0.08) f.p(x, y0 + Math.sin(f.t * 0.9 + x * 0.02) * 0.8 * u, r * 1.05, 0, forca * bruma * 0.85);
        continue;
      }
      const onda = rajada(f, x + (1 - q) * 120 * u) + sopro(f, x) * 0.7;
      const deita = vento(f, x) * 3 * q * u;
      const morro = Math.sin((x / u) * 0.009 + k * 0.7) * 3 * u * q;
      const flor_ = s > 0.93;
      const luz = 0.1 + 0.3 * Math.sin((x / u) * 0.012 + k) ** 2 + onda * 0.55 - noite * 0.1;
      f.p(
        x + deita + (((s * 7) % 1) - 0.5) * passo * 0.8,
        y0 + morro + (((s * 31) % 1) - 0.5) * 6 * q * u - (flor_ ? 5 * q * u : 0),
        r * (flor_ ? 1.55 : 1 + onda * 0.25),
        flor_ ? (s > 0.965 ? 2 : 0) : 1,
        bruma * (flor_ ? 0.85 : tom(f, luz) * 0.85),
      );
      /* perto, cada ponto do campo já é um tufo */
      if (q > 0.45 && s < 0.26)
        for (let j = 1; j < 2 + q * 3; j++)
          f.p(x + deita * (1 + j * 0.8), y0 + morro - j * 3.6 * u, r * (1 - j * 0.1), 1, bruma * tom(f, luz + j * 0.09) * 0.8);
    }
  }
}

function ceu(f: Folha) {
  const { u, w } = f;
  const hz = horizonte(f);
  const a = astro(f);
  const [manha, noite] = [hora(f, MANHA), hora(f, NOITINHA)];
  /* a bruma entre o campo e as árvores */
  for (let i = 0; i < 7; i++)
    f.luz(((i + 0.5) / 7) * w + Math.sin(f.t * 0.05 + i) * 30 * u, hz - 6 * u, 150 * u, i % 2 && !f.claro ? 0 : 1, f.claro ? 0.09 : 0.06);
  /* no papel a luz é papel: o sol se faz pela beira, e o clarão é da cor da folha */
  f.luz(a.x, a.y, 210 * u, f.claro ? 1 : 0, 0.07 + manha * 0.05);
  if (!f.claro) f.luz(a.x, a.y, 70 * u, 0, 0.14 + manha * 0.12);
  /* o disco: sol cheio de manhã, lua minguando no fim do dia */
  const R = 27 * u;
  for (let i = 0; i < 150; i++) {
    const q = Math.sqrt((i + 0.5) / 150);
    const [x, y] = [Math.cos(i * GIRO) * q, Math.sin(i * GIRO) * q];
    const fica = mist(1, liso((Math.hypot(x - 0.52, y + 0.24) - 0.72) * 5), noite);
    f.p(a.x + x * R, a.y + y * R, 1.3 * u, 0, fica * (f.claro ? 0.1 + 0.55 * q ** 9 : 0.62 + 0.3 * q));
  }
  /* os fachos da manhã: a poeira só aparece dentro deles */
  if (manha > 0.02)
    for (let i = 0; i < 300; i++) {
      const v = (acaso(i) + f.t * (0.004 + acaso(i + 4) * 0.006)) % 1;
      const facho = i % 4;
      const largo = (acaso(i + 8) + acaso(i + 15) - 1) * (14 + v * 44);
      const dx = [-0.62, -0.28, 0.1, 0.42][facho];
      const y = mist(a.y + 20 * u, f.chao + 10 * u, v);
      const x = a.x + (y - a.y) * dx * 2.1 + largo * u;
      f.p(x, y, (0.75 + acaso(i + 2) * 0.7) * u, f.claro ? 1 : 0, manha * Math.sin(v * Math.PI) ** 0.7 * 0.5);
    }
  /* os vaga-lumes: cada um acende no seu tempo, e clareia o que está em volta */
  if (noite > 0.02)
    for (let i = 0; i < 30; i++) {
      const x = w * (acaso(i + 1) + 0.05 * Math.sin(f.t * 0.31 + i) + 0.02 * Math.sin(f.t * 0.83 + i * 2)) - f.olhar * (i % 3) * 7 * u;
      const y = mist(hz - 34 * u, f.chao, acaso(i + 60)) + Math.sin(f.t * 0.5 + i * 3) * 14 * u;
      const l = lim(Math.sin(f.t * (0.55 + acaso(i) * 0.4) + i * 1.7) * 1.3) ** 2 * noite;
      f.p(x, y, (1.1 + l * 1.3) * u, i % 3 ? 0 : 2, noite * 0.25 + l * 0.75);
      if (l > 0.04) f.luz(x, y, (16 + l * 20) * u, i % 3 ? 0 : 2, 0.36 * l);
    }
}

/** As pétalas que a glicínia larga: poucas sempre, muitas quando o vento passa. */
function petalas(f: Folha) {
  const { u, w } = f;
  const muitas = hora(f, PETALAS);
  const n = Math.round((w / u) * mist(0.03, 0.085, muitas));
  for (let i = 0; i < n; i++) {
    const s = acaso(i + 8);
    const v = (f.t * (0.045 + s * 0.03) + acaso(i + 44)) % 1;
    const x = ((acaso(i) * w + (v * 190 + Math.sin(f.t * 0.9 + i) * 16) * u) % (w + 40 * u)) - 20 * u;
    const y = mist(f.topo + 26 * u, f.chao + 22 * u, v) + Math.sin(v * 15 + i) * 8 * u - rajada(f, x) * 14 * u;
    const gira = f.t * (0.9 + s) + i;
    const some = Math.min(1, v * 9, (1 - v) * 7);
    const cor: Cor = i % 4 ? 2 : 0;
    for (let k = -1; k <= 1; k++)
      f.p(x + Math.cos(gira) * k * 2.1 * u, y + Math.sin(gira) * k * 1.5 * u, (k ? 1.05 : 1.6) * u, cor, some * 0.85);
  }
  /* o pólen que boia na luz */
  const m = Math.round((w * 0.05) / u);
  for (let i = 0; i < m; i++) {
    const s = acaso(i + 208);
    const x = (acaso(i + 100) * w + f.t * (5 + s * 10) * u) % w;
    const y = mist(horizonte(f) - 60 * u, f.chao, acaso(i + 140)) + Math.sin(f.t * (0.4 + s * 0.5) + i) * 12 * u;
    f.p(x, y - sopro(f, x) * 24 * s * u, (0.8 + s * 0.7) * u, i % 3 ? 0 : 2, 0.2 + 0.4 * Math.sin(f.t * 0.6 + i) ** 2);
  }
}

/** Muito perto, fora de foco: folhas e flores encostadas em quem olha. */
function perto(f: Folha) {
  const { u, w } = f;
  for (const lado of [0, 1]) {
    const anda = -f.olhar * 30 * u;
    const x0 = lado ? w + 16 * u : -16 * u;
    for (let g = 0; g < 4; g++) {
      const a = -Math.PI / 2 + (lado ? -1 : 1) * (0.12 + g * 0.36) + vento(f, x0) * 0.05;
      const L = (178 - g * 26) * u;
      for (let i = 0; i < 9; i++) {
        const q = i / 8;
        f.luz(
          x0 + anda + Math.cos(a) * q * L,
          f.chao + 66 * u + Math.sin(a) * q * L + q * q * 30 * u,
          (10 + Math.sin(q * 3.1) * 20) * u,
          1,
          f.claro ? 0.15 : 0.13,
        );
      }
      if (g < 2)
        f.luz(x0 + anda + Math.cos(a) * L * 1.05, f.chao + 84 * u + Math.sin(a) * L, (30 - g * 6) * u, g ? 0 : 2, 0.24);
    }
  }
}

const brota = (f: Folha, g: Grao, x: number, y: number, s: number, l: number) => {
  /* sobe pelo eixo, como um caule, e só depois abre para os lados, girando de leve */
  const e = f.ocupado;
  const sobe = liso(e * 1.35);
  const abre = liso((e - 0.3 - (0.5 - y) * 0.2) / 0.5);
  g.x += x * l * (abre - 1) + Math.sin((1 - abre) * 5 + y * 6) * (1 - abre) * l * 0.045;
  g.y += (0.5 - y) * l * (1 - sobe) + (1 - abre) * Math.abs(x) * l * 0.35;
  g.r *= 0.7 + 0.3 * abre;
  if (e < 0.98) g.a *= 0.75 + 0.25 * s;
};

const cena: CenaViva = {
  chao(f) {
    const { u } = f;
    campo(f);
    /* o capim da frente: baixo no meio, mais alto nas pontas, com o vento passando por ele */
    for (let x = 0; x < f.w; x += 7.4 * u) {
      const i = Math.round(x / (7.4 * u));
      const borda = Math.abs(x - f.w / 2) / (f.w / 2);
      const alto = (8 + acaso(i) * 15 + borda ** 3 * 30) * u;
      const tomba = ((acaso(i + 5) - 0.5) * 13 + vento(f, x) * 15) * u;
      const X = x - f.olhar * 9 * u;
      for (let y = 0; y < alto; y += 3.6 * u) {
        const q = y / alto;
        f.p(
          X + tomba * q * q,
          terra(f, x) + 7 * u - y,
          (1.35 - q * 0.45) * u,
          1,
          tom(f, 0.25 + q * 0.6 + rajada(f, x) * 0.2) * 0.9,
        );
      }
    }
  },
  lugar(f) {
    const { u, w } = f;
    const hz = horizonte(f);
    ceu(f);
    /* três distâncias de árvore: quanto mais longe, mais bruma */
    for (let i = 0; i < 13; i++)
      arvore(f, ((i + 0.5 * acaso(i + 70)) / 12.4) * w - f.olhar * 3 * u, hz + 2 * u, (19 + acaso(i + 6) * 15) * u, i, 0.38, 6 * u);
    for (const [q, R, i] of [
      [0.24, 34, 3],
      [0.36, 25, 5],
      [0.79, 30, 7],
      [0.9, 40, 9],
      [0.09, 42, 11],
    ])
      arvore(f, q * w - f.olhar * 6 * u, hz + 13 * u, R * Math.min(1, w / (900 * u)) * u, i, 0.62, 5.2 * u);
    glicinia(f);
    petalas(f);
    canteiro(f);
    visitante(f);
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'palavra:292', tamanho: 1.1 } /* o girassol que abriu */,
    vazio: { gravura: 'palavra:42', tamanho: 0.82 } /* o broto */,
    ouvir: { gravura: 'palavra:339', solto: true } /* o passarinho no galho */,
    ler: { gravura: 'palavra:291', tamanho: 1.08 } /* a árvore: sombra para ler */,
    jogar: { gravura: 'palavra:358', solto: true, tamanho: 0.84 } /* a borboleta */,
  },
  /* vem da terra, bem no pé dele, e um pouco cai da glicínia */
  materia: (f, a, b) => {
    if (b < 0.72) {
      const x = f.lugar.x + (a - 0.5) * 150 * f.u;
      return [x, terra(f, x) + 14 * f.u];
    }
    const x = f.lugar.x + (a - 0.5) * f.w * 0.5;
    return [x, ramo(f, x) + 30 * f.u];
  },
  tempos: [2.1, 1.1],
  /* chega como planta: junta no caule, sobe e só então abre para os lados; vai embora como pétala, levada pelo vento */
  viaja(f, g, mx, my, e, s) {
    if (f.indo > 0) {
      const caule = f.lugar.x + Math.sin(e * 5 + s * TAU) * 7 * f.u;
      g.x = mist(mist(mx, caule, liso(e * 2.2)), g.x, liso((e - 0.42) / 0.58));
      g.y = mist(my, g.y, liso(e * 1.35));
      return;
    }
    const v = 1 - e;
    g.x += (v * (150 + s * 210) + Math.sin(v * 7 + s * 40) * 18) * f.u;
    g.y += (v * v * (70 - s * 150) + Math.sin(v * 9 + s * 20) * 9) * f.u;
  },
  mexe(f, g, x, y, s, l) {
    if (f.ocupado < 0.999) brota(f, g, x, y, s, l);
    /* vivo, balança preso pelo pé, com o mesmo vento do resto do jardim */
    const q = 0.5 - y;
    g.x += (Math.sin(f.t * 0.9 + q) * 0.03 + vento(f, f.lugar.x) * 0.05) * q * q * l;
    g.y += Math.sin(f.t * 1.1 + Math.abs(x) * 5) * Math.abs(x) * l * 0.012;
    /* e de vez em quando larga uma pétala, que cai rodando e nasce de novo */
    if (s > 0.965 && f.ocupado > 0.98) {
      const v = (f.t * 0.06 + s * 97) % 1;
      if (v > 0.5) {
        const k = (v - 0.5) * 2;
        g.x += (k * 60 + Math.sin(k * 9 + s * 50) * 14) * f.u;
        g.y += k * k * 150 * f.u;
        /* o motor não cala o objeto pronto: a pétala some por conta própria antes de chegar ao texto */
        g.a *= (1 - k) * (1 - liso((g.y - f.chao) / (36 * f.u)));
        g.r *= 1.3;
      } else g.a *= lim(v * 5);
    }
  },
};
export default cena;
