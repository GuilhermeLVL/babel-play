import { acaso, GIRO, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha, Grao } from '../tipos';

/**
 * BABEL: o canteiro da torre, e tudo nele trabalha junto. O forno coze o tijolo e solta a fumaça, que vira nuvem; a roda gira e puxa a
 * corda; o fardo sobe, corre pelo cabo até o alto da torre e a fiada cresce; das janelas acesas saem letras de todos os alfabetos, que
 * se alinham como quem vai dizer uma palavra, trocam de lugar e se desmancham em poeira. O som sobe pela rampa, de janela em janela.
 *
 * O dia anda: o poente atrás da obra, as nuvens baixas na altura do meio, e a noite com as tochas subindo.
 */
const hora = (f: Folha, k: number) => {
  const d = Math.abs((((f.t / 60 + 0.22 - k) % 3) + 3) % 3 - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const POENTE = 0;
const NUVENS = 1;
const NOITE = 2;
const tom = (f: Folha, luz: number) => (f.claro ? 0.98 - 0.7 * lim(luz) : 0.1 + 0.9 * lim(luz));
const estreita = (f: Folha) => f.w < 700 * f.u;

/* ── O que já tem coisa na frente: desenha-se de perto para longe ── */
const LADO = 4;
let tampa = new Uint8Array(0);
let colunas = 0;
let linhas = 0;
const limpa = (f: Folha) => {
  colunas = Math.ceil(f.w / LADO) + 1;
  linhas = Math.ceil(f.h / LADO) + 1;
  if (tampa.length === colunas * linhas) tampa.fill(0);
  else tampa = new Uint8Array(colunas * linhas);
};
const tapado = (x: number, y: number) => {
  const i = Math.round(x / LADO);
  const j = Math.round(y / LADO);
  return i >= 0 && j >= 0 && i < colunas && tampa[j * colunas + i] === 1;
};
/** Tapa, linha a linha, o que fica entre `de` e `ate`. */
const tapa = (y0: number, y1: number, faixa: (y: number) => readonly [de: number, ate: number]) => {
  for (let j = Math.max(0, Math.round(y0 / LADO)); j <= Math.min(linhas - 1, Math.round(y1 / LADO)); j++) {
    const [a, b] = faixa(j * LADO);
    const [i0, i1] = [Math.max(0, Math.round(a / LADO)), Math.min(colunas - 1, Math.round(b / LADO))];
    if (i1 >= i0) tampa.fill(1, j * colunas + i0, j * colunas + i1 + 1);
  }
};
/** Uma linha de bolinhas: corda, tábua, haste. */
function risco(f: Folha, x0: number, y0: number, x1: number, y1: number, r: number, cor: Cor, forca: number, passo = 4.2) {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / (passo * f.u)));
  for (let i = 0; i <= n; i++) {
    const [x, y] = [mist(x0, x1, i / n), mist(y0, y1, i / n)];
    if (!tapado(x, y)) f.p(x, y, r * f.u, cor, forca);
  }
}
/** Uma viga: três fios, o de cima na luz. */
function viga(f: Folha, x0: number, y0: number, x1: number, y1: number, grossa: number, forca: number) {
  const d = Math.hypot(x1 - x0, y1 - y0) || 1;
  const [nx, ny] = [(-(y1 - y0) / d) * grossa * f.u, ((x1 - x0) / d) * grossa * f.u];
  for (let k = -1; k <= 1; k++) {
    const cima = (ny || nx) * k < 0;
    risco(f, x0 + nx * k, y0 + ny * k, x1 + nx * k, y1 + ny * k, 1.25, 0, forca * tom(f, k ? (cima ? 0.95 : 0.25) : 0.55));
  }
}

/* ── O trabalho: treze segundos por fardo, quatro fardos por fiada ── */
const VEZ = 13;
const OBRA = VEZ * 4;
const obra = (f: Folha) => {
  const t = f.t + 1.2;
  const v = (t % VEZ) / VEZ;
  return {
    /** Quanto o fardo já subiu, e quanto já andou no cabo. */
    sobe: liso(v / 0.34),
    corre: liso((v - 0.38) / 0.36),
    /** O gancho que volta vazio. */
    volta: liso((v - 0.82) / 0.18),
    solta: v - 0.74,
    /** Quantas fiadas do alto estão prontas (0 a 1), e o tanto que já desmoronou. */
    feito: (Math.floor((t % OBRA) / VEZ) + liso((v - 0.72) / 0.14)) / 4,
    cai: lim(((t % OBRA) - (OBRA - 4)) / 4),
  };
};
type Obra = ReturnType<typeof obra>;

/* ── A torre ── */
const ANDARES = [
  [1, 47],
  [0.865, 44],
  [0.735, 41],
  [0.61, 38],
  [0.49, 35],
  [0.375, 34],
] as const;
/** O quanto a rampa sobe numa volta, em alturas de andar. */
const RAMPA = 0.5;
const torre = (f: Folha) => {
  const cabe = estreita(f);
  const s = Math.min(1, (f.chao - f.topo) / (285 * f.u)) * (cabe ? 0.84 : 1);
  return {
    x: (cabe ? f.lugar.x + f.w * 0.08 : f.lugar.x + Math.min(f.w * 0.205, 300 * f.u)) - f.olhar * 5 * f.u,
    pe: f.chao + 6 * f.u,
    R: Math.min(252 * f.u, f.w * (cabe ? 0.38 : 0.2)) * mist(s, 1, 0.5),
    s: s * f.u,
  };
};
type Torre = ReturnType<typeof torre>;
const ACHATA = 0.085;
/** Um ponto na parede: andar, ângulo (0 = de frente) e altura no andar. */
const parede = (T: Torre, base: number, k: number, a: number, h: number) =>
  [
    T.x + Math.sin(a) * T.R * ANDARES[k][0],
    base + (Math.cos(a) * T.R * ANDARES[k][0] * ACHATA - (h + (a / TAU) * RAMPA) * ANDARES[k][1] * T.s),
  ] as const;
/** As janelas que ficam acesas: mais à noite, e uma onda delas quando há som. */
const acesa = (f: Folha, k: number, j: number, noite: number) => {
  const s = acaso(k * 17 + j * 5 + 2);
  const som = f.eco(0.1 + k * 0.22 + j * 0.02);
  return Math.max(liso((mist(0.42, 1.08, noite) - s) * 5) * (0.75 + 0.25 * Math.sin(f.t * 0.5 + s * 40)), liso(som * 2.4 - s * 0.6));
};

function levanta(f: Folha, T: Torre, o: Obra) {
  const { u } = f;
  const [noite, poente] = [hora(f, NOITE), hora(f, POENTE)];
  const paralaxe = f.olhar * 0.03;
  let base = T.pe;
  const bases: number[] = [];
  for (const [, alto] of ANDARES) {
    bases.push(base);
    base -= alto * T.s;
  }
  /* o alto primeiro: o andar de baixo tem a rampa na frente do pé dele */
  for (let k = 0; k < ANDARES.length; k++) {
    const [q, alto] = ANDARES[k];
    const R = T.R * q;
    const ultimo = k === ANDARES.length - 1;
    const filas = Math.max(4, Math.round((alto * T.s) / (5.4 * u)));
    const n = Math.round((R * Math.PI) / (6.1 * u));
    const arcos = Math.round(15 * q);
    for (let i = 0; i <= n; i++) {
      const a = ((i + 0.25) / (n + 0.5) - 0.5) * Math.PI;
      const [seno, cosseno] = [Math.sin(a), Math.cos(a)];
      /* a luz vem do poente, da esquerda, e escorre pela pedra; a sombra é do outro lado */
      const lado = Math.max(0, Math.cos(a + 0.85));
      const rebate = Math.max(0, seno - 0.75) * 0.5;
      const teto = ultimo
        ? lim(0.24 + o.feito * (1 - o.cai) * 0.85 - Math.floor((a + 1.571) * 2.2) * 0.1 + (Math.floor(acaso(Math.round((a + 2) * 4.2)) * 3) - 1) * 0.17, 0.12, 1)
        : 1;
      const A = ((a + paralaxe + 1.571) / Math.PI) * arcos;
      const arco = Math.floor(A);
      const v = Math.abs(A - arco - 0.5);
      const luzDaJanela = ultimo ? 0 : acesa(f, k, arco, noite);
      for (let j = 0; j <= filas; j++) {
        const h = j / filas;
        if (h > teto) break;
        const x = T.x + seno * R + (j % 2 ? 1.5 * u * cosseno : 0);
        const y = bases[k] + cosseno * R * ACHATA - (h + (a / TAU) * RAMPA) * alto * T.s;
        if (tapado(x, y)) continue;
        /* a rampa: dois fios claros que sobem de um andar para o outro */
        const parapeito = j >= filas - 1 && !ultimo;
        /* o vão: alto e redondo em cima */
        const vao = !parapeito && h < 0.7 && v < 0.29 && (h < 0.42 || v * v + ((h - 0.42) * 1.05) ** 2 < 0.082);
        const moldura = !vao && !parapeito && h < 0.84 && v < 0.4;
        if (vao) {
          if (luzDaJanela > 0.12) f.p(x, y, 1.55 * u, 1, luzDaJanela * (1 - h * 0.55) * (0.5 + 0.5 * cosseno));
          else if (f.claro) f.p(x, y, 1.2 * u, 0, 0.6 * cosseno);
          continue;
        }
        const tijolo = acaso(Math.floor((i + (j % 2) * 1.5) / 3) * 7 + j * 31 + k * 113);
        const luz =
          0.1 + lado * (0.62 + poente * 0.12 - noite * 0.24) + rebate * 0.3 + (tijolo - 0.5) * 0.26 + (parapeito ? 0.26 : 0) + (moldura ? 0.2 : 0) + luzDaJanela * (moldura ? 0.3 : 0.05);
        const quente = parapeito ? j === filas && poente > 0.3 && lado > 0.8 && i % 3 === 0 : tijolo > 0.86;
        f.p(x, y, (parapeito ? 1.35 : 1.1 + luz * 0.2) * u, quente ? 1 : 0, tom(f, luz) * (parapeito ? 1 : 0.92) * (f.claro ? 0.85 : 1));
      }
    }
  }
  /* o que a torre esconde */
  for (let k = 0; k < ANDARES.length; k++) {
    const [q, alto] = ANDARES[k];
    const R = T.R * q;
    const topo = bases[k] - alto * T.s * (k === ANDARES.length - 1 ? 0.35 : 1);
    tapa(topo, bases[k] + R * ACHATA * 0.4, () => [T.x - R, T.x + R]);
  }
  return bases;
}

/** As tochas de quem sobe a rampa: dão a volta e somem atrás da torre. */
function tochas(f: Folha, T: Torre, bases: readonly number[]) {
  const { u } = f;
  const noite = hora(f, NOITE);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const v = ((f.t * 0.011 + i / n) % 1) * (ANDARES.length - 1);
    const k = Math.floor(v);
    const a = (v - k) * TAU - Math.PI;
    if (Math.abs(a) > 1.5) continue;
    const [x, y0] = parede(T, bases[k], k, a, 1);
    const y = y0 - 5 * u;
    const treme = 1 + 0.12 * Math.sin(f.t * 5 + i * 3);
    const forca = (0.4 + noite * 0.6) * Math.min(1, (1.5 - Math.abs(a)) * 4);
    f.luz(x, y, (15 + noite * 16) * treme * u, 1, forca * (f.claro ? 0.35 : 0.55));
    f.p(x, y, 2.1 * u, 1, forca);
    f.p(x, y - 3.6 * u, 1.3 * u, f.claro ? 1 : 0, forca);
    for (let j = 1; j < 3; j++) f.p(x, y + j * 3 * u, 1.1 * u, 0, forca * 0.8);
  }
}

/** Os andaimes: paus amarrados do lado direito e no alto, onde a obra está. */
function andaimes(f: Folha, T: Torre, bases: readonly number[]) {
  const { u } = f;
  const forca = f.claro ? 0.85 : 0.8;
  const monta = (x0: number, x1: number, y0: number, y1: number, vaos: number, pisos: number) => {
    for (let i = 0; i <= vaos; i++) {
      const x = mist(x0, x1, i / vaos);
      risco(f, x, y1 - (6 + acaso(i + vaos) * 12) * u, x, y0, 1.2, 0, forca * (i % 2 ? 0.6 : 0.9));
    }
    for (let j = 0; j < pisos; j++) {
      const y = mist(y1, y0, (j + 0.3) / pisos);
      risco(f, x0 - 7 * u, y, x1 + 7 * u, y, 1.2, 0, forca);
      risco(f, x0 - 7 * u, y + 3 * u, x1 + 7 * u, y + 3 * u, 1, 1, forca * 0.55);
    }
    for (let i = 0; i < vaos; i++) risco(f, mist(x0, x1, i / vaos), y0, mist(x0, x1, (i + 1) / vaos), y1, 0.9, 0, forca * 0.4);
  };
  const [q2, q3] = [T.R * ANDARES[2][0], T.R * ANDARES[3][0]];
  monta(T.x + q3 * 0.86, T.x + q2 * 1.02, bases[2] - ANDARES[2][1] * T.s + 2 * u, bases[4] - 6 * u, 3, 3);
  const q5 = T.R * ANDARES[5][0];
  monta(T.x - q5 * 0.98, T.x - q5 * 0.4, bases[5] - 2 * u, bases[5] - 34 * T.s, 2, 2);
}

/* ── O forno, a roda e o guindaste ── */
const tamanho = (f: Folha) => Math.min(1, f.w / (1150 * f.u), (f.chao - f.topo) / (250 * f.u)) * f.u;
const forno = (f: Folha) => {
  const s = tamanho(f);
  return { x: f.w * 0.075 - f.olhar * 11 * f.u, pe: f.chao + 16 * f.u, R: 78 * s, s };
};
function coze(f: Folha) {
  const { u } = f;
  const F = forno(f);
  const alto = F.R * 1.22;
  const brasa = 0.8 + 0.12 * Math.sin(f.t * 1.7) + 0.08 * Math.sin(f.t * 4.3) + f.eco(0.3) * 0.3;
  const boca = 0.36;
  const filas = Math.round(alto / (5.3 * u));
  for (let j = 0; j <= filas; j++) {
    const h = j / filas;
    const meia = F.R * Math.sqrt(Math.max(0, 1 - h ** 2.3 * 0.93));
    const n = Math.round((meia * Math.PI) / (6 * u));
    for (let i = 0; i <= n; i++) {
      const a = ((i + (j % 2) * 0.5) / n - 0.5) * Math.PI;
      if (a > 1.571) continue;
      const x = F.x + Math.sin(a) * meia;
      const y = F.pe - h * alto + Math.cos(a) * meia * 0.09;
      const [bx, by] = [(x - F.x) / F.R, h];
      const naBoca = Math.abs(bx) < boca && (by < 0.24 || bx * bx + ((by - 0.24) * 1.1) ** 2 < boca * boca);
      const beira = !naBoca && Math.abs(bx) < boca * 1.32 && by < 0.24 + boca * 1.28;
      if (naBoca) {
        /* o fogo: línguas que sobem dentro do vão */
        const lingua = 0.5 + 0.5 * Math.sin(bx * 17 + Math.sin(f.t * 2.3 + bx * 9) * 1.5) - by * 1.3;
        f.p(x, y, 1.5 * u, lingua > 0.45 && !f.claro ? 0 : 1, lim(0.6 + lingua * 0.6) * brasa);
        continue;
      }
      const luz = 0.12 + Math.max(0, Math.cos(a - 0.8)) * 0.4 + (acaso(Math.floor(i / 3) + j * 13) - 0.5) * 0.24 + (beira ? 0.6 * brasa : 0);
      f.p(x, y, 1.2 * u, beira && (i + j) % 2 ? 1 : 0, tom(f, luz));
    }
  }
  tapa(F.pe - alto, F.pe, (y) => {
    const h = lim((F.pe - y) / alto);
    const m = F.R * Math.sqrt(Math.max(0, 1 - h ** 2.3 * 0.93));
    return [F.x - m, F.x + m];
  });
  f.luz(F.x, F.pe - F.R * 0.2, F.R * 1.25, 1, (f.claro ? 0.14 : 0.2) * brasa);
  /* a chaminé, e a fumaça que sobe e vai virar nuvem */
  const cy = F.pe - alto;
  for (let j = 0; j < 4; j++) for (let i = -3; i <= 3; i++) f.p(F.x + i * 4.4 * F.s, cy - (j * 4.6 - 6) * F.s, 1.25 * u, 0, tom(f, 0.5 + i * 0.13));
  for (let i = 0; i < 70; i++) {
    const v = (f.t * 0.05 + i / 70) % 1;
    const abre = 5 + v * 44;
    const [a, r] = [i * GIRO, Math.sqrt(acaso(i + 4))];
    const x = F.x + (Math.cos(a) * r * abre + v * v * 130 + Math.sin(v * 7 - f.t * 0.5) * 12 * v) * F.s;
    const y = cy - (12 + v * 118 - Math.sin(a) * r * abre * 0.6) * F.s;
    if (!tapado(x, y)) f.p(x, y, (1.7 - v * 0.6) * u, v < 0.12 ? 1 : 0, Math.sin(v * Math.PI) ** 0.7 * (0.4 + 0.3 * Math.cos(a + 2)));
  }
}

const guindaste = (f: Folha) => {
  const s = tamanho(f);
  const x = f.w * 0.25 - f.olhar * 8 * f.u;
  const pe = f.chao + 12 * f.u;
  return { x, pe, s, roda: { x: x - 34 * s, y: pe - 62 * s, R: 55 * s }, mastro: pe - 216 * s, ponta: { x: x + 106 * s, y: pe - 222 * s } };
};
type Guindaste = ReturnType<typeof guindaste>;
/** O fardo: seis tijolos numa tábua, na ponta da corda. */
function fardo(f: Folha, x: number, y: number, s: number, cheio: boolean) {
  const { u } = f;
  const balanca = Math.sin(f.t * 1.4) * 2 * s;
  for (const l of [-1, 1]) risco(f, x, y - 22 * s, x + l * 15 * s + balanca, y, 0.9, 0, 0.7, 3.6);
  risco(f, x - 18 * s + balanca, y + 2 * s, x + 18 * s + balanca, y + 2 * s, 1.35, 0, 1, 3.8);
  if (!cheio) return;
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 8; i++)
      f.p(x + (i - 3.5) * 4 * s + balanca, y - (2.4 + j * 3.9) * s, 1.45 * u, (i + (j > 1 ? 2 : 0)) % 4 === 3 ? 0 : 1, 0.95 - j * 0.06);
}
function ergue(f: Folha, G: Guindaste, T: Torre, bases: readonly number[], o: Obra) {
  const { u } = f;
  const { s, roda: r, ponta } = G;
  const alvo = { x: T.x - T.R * ANDARES[5][0] * 0.66, y: bases[5] - 44 * T.s };
  /* a roda onde se anda: duas voltas de aro, os raios e os degraus. Gira quando a corda puxa. */
  const gira = -(o.sobe - o.volta) * 9 - Math.floor((f.t + 1.2) / VEZ) * 0.6 - f.t * 0.02;
  for (const [q, n, luz] of [
    [1, 62, 0.95],
    [0.9, 56, 0.5],
    [0.17, 12, 0.9],
  ])
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + gira;
      f.p(r.x + Math.cos(a) * r.R * q, r.y + Math.sin(a) * r.R * q, (q === 1 ? 1.5 : 1.25) * u, q < 0.5 ? 1 : 0, tom(f, luz - 0.3 * Math.sin(a - 0.5)));
    }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + gira;
    for (const d of [-0.035, 0.035])
      risco(f, r.x + Math.cos(a + d * 4) * r.R * 0.17, r.y + Math.sin(a + d * 4) * r.R * 0.17, r.x + Math.cos(a + d) * r.R * 0.88, r.y + Math.sin(a + d) * r.R * 0.88, 1.1, 0, tom(f, 0.62 - 0.25 * Math.sin(a)), 4.4);
  }
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * TAU + gira;
    f.p(r.x + Math.cos(a) * r.R * 0.95, r.y + Math.sin(a) * r.R * 0.95, 1.6 * u, 1, 0.9);
  }
  /* o cavalete, o mastro e a lança, com as escoras */
  const topo = G.mastro;
  viga(f, G.x, G.pe, G.x, topo, 2.6, 1);
  viga(f, G.x - 74 * s, G.pe, r.x, r.y, 1.9, 0.8);
  viga(f, r.x + 6 * s, r.y, G.x + 38 * s, G.pe, 1.9, 0.7);
  viga(f, G.x - 12 * s, topo + 52 * s, ponta.x, ponta.y, 2.3, 1);
  viga(f, G.x, topo + 96 * s, G.x + 56 * s, topo + 23 * s, 1.7, 0.75);
  viga(f, G.x - 92 * s, G.pe + 2 * s, G.x + 52 * s, G.pe + 2 * s, 2.2, 0.9);
  risco(f, G.x, topo, ponta.x, ponta.y, 0.95, 0, 0.55);
  /* a corda: da roda ao alto, do alto à ponta, da ponta ao fardo */
  risco(f, r.x + r.R * 0.17, r.y, G.x - 4 * s, topo + 6 * s, 0.95, 1, 0.8, 3.6);
  risco(f, G.x - 4 * s, topo + 6 * s, ponta.x, ponta.y - 3 * s, 0.95, 1, 0.8, 3.6);
  for (let i = 0; i < 12; i++) f.p(ponta.x + Math.cos((i / 12) * TAU + gira) * 5 * s, ponta.y + Math.sin((i / 12) * TAU + gira) * 5 * s, 1.2 * u, 0, 1);
  /* o cabo até o alto da torre, com a barriga que o peso faz */
  const [cx, cy] = [ponta.x, ponta.y + 6 * s];
  const peso = Math.sin(o.corre * Math.PI);
  const cabo = (v: number) =>
    [mist(cx, alvo.x, v), mist(cy, alvo.y, v) + (Math.sin(v * Math.PI) * 17 + peso * 13 * (1 - Math.abs(v - o.corre)) ** 2) * u] as const;
  const n = Math.round((alvo.x - cx) / (5.4 * u));
  for (let i = 0; i <= n; i++) {
    const [x, y] = cabo(i / n);
    const som = f.eco(i / n * 0.8);
    if (!tapado(x, y)) f.p(x, y + som * Math.sin(i * 0.6 - f.t * 9) * 5 * u, 0.95 * u, 0, 0.62);
  }
  const [cheio, volta] = [o.solta < 0, o.volta];
  if (o.corre < 0.001) {
    const y = mist(G.pe - 8 * s, ponta.y + 40 * s, o.sobe);
    risco(f, ponta.x, ponta.y, ponta.x, y - 22 * s, 0.95, 1, 0.8, 3.6);
    fardo(f, ponta.x, y, s, true);
  } else {
    const [x, y] = cabo(volta > 0 ? 1 - volta : o.corre);
    f.p(x, y, 2.6 * u, 0, 1);
    fardo(f, x, y + 32 * s, s, cheio);
    /* a poeira de quando ele encosta */
    if (o.solta > 0 && o.solta < 0.2)
      for (let i = 0; i < 46; i++) {
        const [q, a] = [o.solta / 0.2, acaso(i) * Math.PI];
        const d = (12 + acaso(i + 7) * 52) * liso(q * 1.4) * T.s;
        f.p(alvo.x + 14 * u + Math.cos(a) * d, alvo.y + 32 * u - Math.sin(a) * d * 0.42, (1 + acaso(i + 2)) * u, i % 3 ? 0 : 1, (1 - q) * 0.75);
      }
  }
}

/** O estoque: tijolo empilhado, com a frente e o topo de cada um. */
function pilhas(f: Folha) {
  const { u, w } = f;
  const s = tamanho(f);
  const monte = (x: number, pe: number, largura: readonly number[], q: number) => {
    const [bw, bh] = [25 * s * q, 12 * s * q];
    for (let j = 0; j < largura.length; j++)
      for (let k = 0; k < largura[j]; k++) {
        const x0 = x + (k - largura[j] / 2) * bw + (j % 2 ? bw * 0.18 : 0);
        const y0 = pe - (j + 1) * bh;
        const claro = acaso(k * 3 + j * 11 + Math.round(x)) * 0.36;
        for (let b = 0; b < 3; b++)
          for (let a = 0; a < 6; a++) {
            const [X, Y] = [x0 + (a + 0.4) * (bw / 6.6), y0 + (b + 0.4) * (bh / 3.5)];
            if (!tapado(X, Y)) f.p(X, Y, 1.35 * u * Math.min(1.1, q), 1, tom(f, (b === 0 ? 0.88 : 0.42) - b * 0.06 + claro - a * 0.03));
          }
      }
    tapa(pe - largura.length * bh, pe, () => [x - (largura[0] * bw) / 2, x + (largura[0] * bw) / 2 - bw * 0.3]);
  };
  const anda = f.olhar * 10 * u;
  monte(w * 0.158 - anda, f.chao + 26 * u, [4, 4, 3, 2], 1);
  if (!estreita(f)) {
    monte(w * 0.945 - anda * 1.3, f.chao + 28 * u, [6, 5, 5, 3, 2], 1.1);
    monte(w * 0.868 - anda, f.chao + 32 * u, [3, 2], 1);
  }
}

/** O terreiro: terra batida em lajotas que se alargam para a frente. */
function terreiro(f: Folha) {
  const { u, w } = f;
  const y0 = f.chao - 14 * u;
  const F = forno(f);
  const noite = hora(f, NOITE);
  for (let j = 0; j < 13; j++) {
    const q = j / 12;
    const y = y0 + q ** 1.35 * 78 * u;
    const passo = (6 + q * 2.6) * u;
    const lajota = (34 + q * 46) * u;
    for (let x = ((j % 2) * passo) / 2 - 4; x < w; x += passo) {
      if (tapado(x, y)) continue;
      const X = (x - f.lugar.x + f.olhar * q * 12 * u) / lajota + (Math.floor(j / 3) % 2) * 0.5;
      const junta = j % 3 === 0 || Math.abs(X - Math.round(X)) < passo / lajota / 2;
      const fogo = Math.exp(-(((x - F.x) / (150 * u)) ** 2)) * 0.6;
      const luz = (junta ? 0.42 : 0.12) + (acaso(Math.floor(X) * 7 + Math.floor(j / 3) * 19) - 0.5) * 0.2 + fogo - noite * 0.08 + f.eco(Math.abs(x - f.lugar.x) / (700 * u)) * 0.3;
      f.p(x, y - (acaso(Math.round(x / passo) + j * 9) - 0.5) * 1.6 * u, (0.85 + q * 0.4) * u, fogo > 0.2 && !junta ? 1 : 0, tom(f, luz) * (f.claro ? 0.5 : 0.8));
    }
  }
}

/* ── As nuvens que cruzam a torre no meio ── */
function nuvem(f: Folha, x: number, y: number, s: number, i: number, forca: number, tampar: boolean) {
  const { u } = f;
  const bolas = [
    [0, 0, 1],
    [-0.95, 0.2, 0.68],
    [0.98, 0.16, 0.74],
    [-0.45, -0.3, 0.72],
    [0.5, -0.24, 0.7],
    [-1.75, 0.36, 0.42],
    [1.8, 0.34, 0.46],
  ] as const;
  for (const [k, [bx, by, br]] of bolas.entries()) {
    const R = br * s * (0.92 + acaso(i * 7 + k) * 0.16) * (1 + 0.03 * Math.sin(f.t * 0.5 + k));
    const [cx, cy] = [x + bx * s, y + by * s * 0.7];
    const n = Math.round((R * R * 1.55) / (26 * u * u));
    for (let j = 0; j < n; j++) {
      const r = Math.sqrt((j + 0.5) / n);
      const [a, b] = [Math.cos(j * GIRO + k) * r, Math.sin(j * GIRO + k) * r];
      const X = cx + a * R;
      const Y = cy + b * R * 0.62;
      /* a barriga da nuvem é reta e some; o lombo é que pega luz */
      if (Y > y + s * 0.42 || tapado(X, Y)) continue;
      const luz = 0.5 - b * 0.42 - a * 0.16;
      f.p(X, Y, (1.15 + luz * 0.3) * u, 0, forca * (f.claro ? 0.25 + 0.5 * (1 - luz) : 0.16 + 0.66 * luz) * liso((y + s * 0.46 - Y) / (s * 0.34)));
    }
    if (tampar)
      tapa(cy - R * 0.62, Math.min(cy + R * 0.5, y + s * 0.3), (Y) => {
        const m = R * Math.sqrt(Math.max(0, 1 - ((Y - cy) / (R * 0.62)) ** 2));
        return [cx - m, cx + m];
      });
  }
}
function nuvens(f: Folha, perto: boolean) {
  const { u, w } = f;
  const muitas = hora(f, NUVENS);
  const s = Math.min(1, w / (1000 * u)) * u;
  const n = perto ? 4 : 5;
  for (let i = 0; i < n; i++) {
    const forca = perto ? (i < 2 ? 0.95 : muitas) : 0.27;
    if (forca < 0.03) continue;
    const volta = w + 420 * u;
    const x = ((acaso(i + (perto ? 3 : 41)) * volta + f.t * (perto ? 7 + i * 1.5 : 3 + i) * u + (perto && i === 0 ? 170 * u : 0)) % volta) - 210 * u - f.olhar * (perto ? 9 : 2) * u;
    const y = perto ? f.chao - (112 + (i % 2) * 34 - i * 9) * s : f.topo + (34 + acaso(i + 60) * 78) * s;
    nuvem(f, x, y, (perto ? 42 + acaso(i + 9) * 18 : 24 + acaso(i + 2) * 12) * s, i, forca, perto && forca > 0.6);
  }
}

/* ── As letras ── */
/** Onze linhas por letra, em bits: latim, cirílico, grego, chinês, japonês, hebraico, híndi, árabe, espanhol, coreano, georgiano. */
const LETRAS: readonly (readonly [largo: number, linhas: readonly number[]])[] = [
  [10, [0x78, 0x78, 0x78, 0xdc, 0xcc, 0xcc, 0x1fe, 0x1fe, 0x186, 0x387, 0x307]],
  [11, [0x623, 0x727, 0x326, 0x1a4, 0x1fc, 0x1fc, 0x1fc, 0x326, 0x326, 0x222, 0x623]],
  [10, [0x78, 0x1fe, 0x186, 0x387, 0x383, 0x303, 0x387, 0x186, 0x186, 0x3cf, 0x3cf]],
  [11, [0x20, 0x20, 0x7ff, 0x18c, 0x18c, 0xd8, 0xf0, 0x70, 0xf8, 0x79f, 0x202]],
  [10, [0x60, 0x1fe, 0x1fc, 0x6c, 0x7e, 0x1cb, 0x15b, 0x373, 0x363, 0x3ee, 0xc]],
  [11, [0x633, 0x633, 0x633, 0x733, 0x363, 0x3e6, 0x3c6, 0x306, 0x31e, 0x3fc, 0x1f0]],
  [9, [0x1ff, 0x38, 0xf8, 0xc0, 0xe0, 0xf8, 0x98, 0x98, 0x40, 0x30, 0x8]],
  [9, [0x70, 0xf0, 0x1c0, 0x1fc, 0xfc, 0xe0, 0x1c0, 0x1c0, 0x1c1, 0xff, 0x7e]],
  [6, [0x19, 0x1f, 0, 0x6, 0x3f, 0x33, 0x33, 0x33, 0x33, 0x33, 0x33]],
  [11, [0xc6, 0x3f6, 0xe6, 0x1e7, 0x137, 0x136, 0x1e6, 0x6, 0x80, 0x80, 0xfe]],
  [11, [0x1dc, 0x3fe, 0x777, 0x673, 0x673, 0x633, 0x677, 0x677, 0x766, 0x3ee, 0x1cc]],
];
function letra(f: Folha, i: number, x: number, y: number, passo: number, giro: number, cor: Cor, forca: number, solta: number) {
  const [largo, filas] = LETRAS[i % LETRAS.length];
  const [c, s] = [Math.cos(giro), Math.sin(giro)];
  for (let j = 0; j < 11; j++)
    for (let k = 0; k < largo; k++) {
      if (!((filas[j] >> (largo - 1 - k)) & 1)) continue;
      const q = acaso(i * 131 + j * 11 + k);
      const [a, b] = [(k - (largo - 1) / 2) * passo, (j - 5) * passo];
      /* solta, cada bolinha dela é um grão de poeira */
      const [dx, dy] = solta > 0.01 ? [Math.cos(q * 40) * solta * (14 + q * 60) * f.u, (Math.sin(q * 40) * 40 - 30) * solta * f.u] : [0, 0];
      f.p(x + a * c - b * s + dx, y + a * s + b * c + dy, passo * mist(0.44, 0.3, solta), cor, forca * (1 - solta * 0.75));
    }
}
/** A frase que quase se diz: vinte e dois segundos, e a cada vez com outras letras. */
const DITO = 22;
function frase(f: Folha, T: Torre, bases: readonly number[]) {
  const { u } = f;
  const t = f.t + 1.4;
  const volta = Math.floor(t / DITO);
  const v = (t % DITO) / DITO;
  const cabe = estreita(f);
  const n = cabe ? 5 : 7;
  const passo = (cabe ? 2.7 : 3.3) * u;
  const vao = 13.5 * passo;
  /* com um objeto no meio, a fila se desfaz: ficam só as miúdas, no ar */
  const recua = liso(f.ocupado * 1.4);
  const meio = f.lugar.x + (cabe ? 0 : -22 * u);
  const alto = mist(f.topo, f.chao, cabe ? 0.06 : 0.4);
  for (let i = 0; i < n; i++) {
    const s = acaso(i + volta * 13);
    const chega = liso((v - s * 0.1) / 0.24);
    const troca = liso((v - 0.52 - s * 0.05) / 0.12);
    const some = Math.max(recua, liso((v - 0.8 - s * 0.08) / 0.12));
    if (chega < 0.01 || some > 0.99) continue;
    /* sai de uma janela, dá a volta por cima e entra na fila; depois troca de lugar com a vizinha */
    const k = i % 3;
    const [jx, jy] = parede(T, bases[k + 1], k + 1, -1.2 + s * 0.5, 0.3);
    const outro = i % 2 ? i - 1 : Math.min(n - 1, i + 1);
    const casa = mist(i, outro, troca) - (n - 1) / 2;
    const onda = Math.sin(f.t * 1.1 + i * 0.8) * 4 + f.eco(i * 0.07) * Math.sin(f.t * 7 + i) * 16;
    const px = meio + casa * vao;
    const py = alto + (onda - Math.sin(troca * Math.PI) * (i % 2 ? 42 : -42)) * u;
    const arco = Math.sin(chega * Math.PI);
    const x = mist(jx, px, chega) - arco * 26 * u + Math.sin(f.troca * Math.PI) * (s - 0.5) * 260 * u;
    const y = mist(jy, py, chega) - arco * (46 + s * 40) * u;
    const giro = (1 - chega) * (s - 0.5) * 7 + Math.sin(f.t * 0.7 + i * 2) * 0.09 + Math.sin(troca * Math.PI) * 0.5;
    const cor: Cor = (i + volta) % 3 === 0 ? 1 : (i + volta) % 3 === 1 ? 0 : 2;
    letra(f, i * 3 + volta * 5, x, y, passo * mist(0.45, 1, chega), giro, cor, Math.min(1, chega * 3) * (1 - recua), some);
  }
  /* e as que ficam no ar o tempo todo, miúdas, como poeira no sol */
  const m = cabe ? 6 : 15;
  for (let i = 0; i < m; i++) {
    const q = (f.t * (0.012 + acaso(i) * 0.012) + acaso(i + 30)) % 1;
    const x = T.x + (acaso(i + 50) - 0.62) * (T.R * 3.1) + Math.sin(f.t * 0.3 + i) * 20 * u;
    const y = mist(f.chao - 26 * u, f.topo + 8 * u, q);
    if (!tapado(x, y) || i % 3 === 0) letra(f, i * 2 + 1, x, y, 1.65 * u, Math.sin(f.t * 0.4 + i * 3) * 0.5, i % 4 === 0 ? 1 : i % 4 === 2 ? 2 : 0, Math.sin(q * Math.PI) * 0.62, 0);
  }
}

/* ── O fundo ── */
function aves(f: Folha, T: Torre, frente: boolean) {
  const { u } = f;
  for (let i = 0; i < 17; i++) {
    const a = f.t * 0.16 + (i / 17) * 2.1 + acaso(i) * 0.5 + (i % 5 === 0 ? 2.6 : 0);
    if (Math.sin(a) > 0 !== frente) continue;
    const longe = 1 + acaso(i + 8) * 0.28;
    const x = T.x + Math.cos(a) * T.R * 1.34 * longe;
    const y = T.pe - (150 + acaso(i + 4) * 62) * T.s + Math.sin(a) * 15 * u + Math.sin(f.t * 0.8 + i) * 5 * u;
    if (tapado(x, y)) continue;
    const s = (frente ? 1.25 : 0.95) * u;
    /* bate três vezes e plana */
    const bate = Math.sin(f.t * 6 + i * 2) * liso(Math.sin(f.t * 0.7 + i) * 3) * 0.8 + 0.35;
    for (let k = -3; k <= 3; k++) {
      const m = Math.abs(k) / 3;
      f.p(x + k * 2.9 * s, y - Math.sin(m * 1.9) * bate * 5.6 * s + m * m * 2 * s, (1.45 - m * 0.5) * u, 0, frente ? 0.95 : 0.6);
    }
  }
}
function fundo(f: Folha) {
  const { u, w } = f;
  const [poente, noite] = [hora(f, POENTE), hora(f, NOITE)];
  const hz = f.chao - 14 * u;
  /* a cidade de casas baixas e, atrás, os morros */
  for (let x = -10 * u, i = 0; x < w; i++) {
    const largo = (16 + acaso(i + 2) * 22) * u;
    const alto = (9 + acaso(i + 12) * 20 + (i % 9 === 4 ? 16 : 0)) * u;
    for (let y = hz - alto; y < hz; y += 5.8 * u)
      for (let X = x; X < x + largo; X += 5.8 * u) {
        const px = X - f.olhar * 3 * u;
        if (tapado(px, y)) continue;
        const janela = acaso(Math.round(X / u) + Math.round(y / u) * 3) > 0.87 && noite > 0.1;
        f.p(px, y, (janela ? 1.4 : 0.95) * u, janela ? 1 : 0, janela ? 0.35 + noite * 0.6 : tom(f, y - (hz - alto) < 3 * u ? 0.5 : 0.17 + (X - x) / largo * 0.12) * (f.claro ? 0.36 : 0.8));
      }
    x += largo + 4 * u;
  }
  for (let k = 0; k < 2; k++)
    for (let x = 0; x < w; x += 5.6 * u) {
      const X = x + f.olhar * (2 - k) * u;
      const y = hz - (34 + k * 22 + Math.sin(X / (150 * u) + k * 2) * 12 + Math.sin(X / (61 * u) + k) * 6) * u;
      for (let j = 0; j < 3; j++) if (!tapado(x, y + j * 6 * u)) f.p(x, y + j * 6 * u, u, 0, (0.4 - k * 0.12) * (1 - j * 0.32));
    }
  /* o sol grande, já meio posto, cortado em faixas pelo ar quente */
  const sx = (estreita(f) ? f.w * 0.2 : f.lugar.x - 34 * u) - f.olhar * u;
  const R = Math.min(82 * u, (f.chao - f.topo) * 0.29);
  const desce = mist(0, R * 1.5, noite);
  const sy = hz - R * 0.36 + desce;
  f.luz(sx, sy, R * 3.4, 1, (f.claro ? 0.1 : 0.17) * (0.35 + 0.65 * poente) * (1 - noite));
  if (noite < 0.95) {
    const passo = 5.4 * u;
    for (let y = 1.2 * u - R, j = 0; y < R; y += passo * 0.88, j++) {
      const meia = Math.sqrt(R * R - y * y);
      const fenda = y > 0 ? (y / R) * 0.75 : 0;
      if (fenda > 0.12 && (j % 3 === 0 || (fenda > 0.4 && j % 3 === 1))) continue;
      for (let x = -meia + ((j % 2) * passo) / 2; x < meia; x += passo) {
        const [X, Y] = [sx + x + Math.sin(y * 0.2 + f.t * 0.7) * fenda * 3 * u, sy + y];
        if (Y > hz - 2 * u || tapado(X, Y)) continue;
        f.p(X, Y, 1.55 * u, 1, (0.5 + 0.4 * (y / R + 1) * 0.5) * (0.45 + 0.55 * poente) * (1 - noite));
      }
    }
  }
  /* o céu: riscos de nuvem alta ao poente, estrelas à noite */
  if (noite > 0.03)
    for (let i = 0; i < 90; i++) {
      const [x, y] = [acaso(i + 3) * w, f.topo + acaso(i + 77) ** 1.4 * (hz - f.topo - 60 * u)];
      if (!tapado(x, y)) f.p(x, y, (0.7 + acaso(i) * 0.8) * u, i % 6 ? 0 : 2, noite * (0.35 + 0.35 * Math.sin(f.t * 0.6 + i * 2)));
    }
  if (noite < 0.97)
    for (let i = 0; i < 15; i++) {
      const [x0, y] = [acaso(i + 21) * w + Math.sin(f.t * 0.03 + i) * 30 * u, f.topo + (14 + acaso(i + 31) * 120) * u];
      const n = 10 + Math.round(acaso(i + 5) * 22);
      for (let k = 0; k < n; k++) {
        const x = x0 + (k - n / 2) * 6 * u;
        if (!tapado(x, y)) f.p(x, y + Math.sin(k * 0.3 + i) * 1.5 * u, u, i % 3 ? 0 : 1, (1 - noite) * 0.34 * Math.sin((k / n) * Math.PI));
      }
    }
}

/** O que cai quando a fiada desaba: tijolos que rolam pelos andares, e a poeira atrás deles. */
function desaba(f: Folha, T: Torre, bases: readonly number[], o: Obra) {
  if (o.cai <= 0) return;
  const { u } = f;
  for (let i = 0; i < 40; i++) {
    const v = o.cai * 1.5 - acaso(i) * 0.5;
    if (v <= 0 || v >= 1) continue;
    const lado = acaso(i + 20) - 0.5;
    /* a cada andar um salto */
    const salto = Math.abs(Math.sin(v * Math.PI * 3)) * (1 - v) * 24;
    const x = T.x + lado * (T.R * 0.7 + v * T.R * 1.35);
    const y = mist(bases[5] - 20 * T.s, T.pe, v * v * 0.5 + v * 0.5) - salto * u;
    const a = v * 9 + i;
    for (let k = -2; k <= 2; k++) f.p(x + Math.cos(a) * k * 2.5 * u, y + Math.sin(a) * k * 2.5 * u, 1.6 * u, 1, 1 - v * v);
    for (let k = 1; k < 4; k++) f.p(x - lado * k * 14 * u, y - k * 7 * u, (1.6 - k * 0.3) * u, 0, 0.4 * (1 - v) * (1 - k / 4));
  }
}

/** Muito perto, fora de foco: a ponta de uma escada de um lado, uma corda e uma talha do outro. */
function perto(f: Folha) {
  const { u, w } = f;
  const anda = -f.olhar * 28 * u;
  const forca = f.claro ? 0.16 : 0.13;
  for (let i = 0; i < 13; i++) {
    const [x, y] = [anda + (-30 + i * 4) * u, f.chao + (70 - i * 15) * u];
    for (const d of [0, 50]) f.luz(x + d * u, y, 15 * u, 0, forca);
    if (i % 3 === 1) for (let k = 1; k < 5; k++) f.luz(x + k * 10 * u, y, 11 * u, 0, forca);
  }
  for (let j = 0; j < 8; j++)
    for (let i = -3; i <= 3; i++) {
      const barriga = [13, 11, 20, 28, 32, 32, 28, 22][j];
      f.luz(w - 24 * u + anda + (i / 3) * barriga * u, f.chao + (-22 + j * 12) * u, 14 * u, j === 3 ? 1 : 0, forca * (0.7 - i * 0.12));
    }
}

/* ── O objeto: assentado tijolo a tijolo ── */
const agora = { x: 0, y: 0, l: 1 };
/** Desfaz a conta da viagem: o relógio do objeto inteiro, igual para todas as bolinhas. */
const relogio = (e: number, y: number, s: number) => 0.5 - Math.sin(Math.asin(1 - 2 * e) / 3) + s * 0.25 + (0.5 - y) * 0.45;
/** Em que tijolo esta bolinha está: o meio dele, em pixels do objeto. */
const tijoloDe = (f: Folha, X: number, Y: number) => {
  const [bw, bh] = [31 * f.u, 13 * f.u];
  const fila = Math.floor(Y / bh);
  const torto = fila % 2 ? bw / 2 : 0;
  const coluna = Math.floor((X + torto) / bw);
  return { x: (coluna + 0.5) * bw - torto, y: (fila + 0.5) * bh, s: acaso(coluna * 7 + fila * 53 + 900), bw, bh, fila };
};

const cena: CenaViva = {
  chao(f) {
    limpa(f);
    pilhas(f);
    coze(f);
    terreiro(f);
  },
  lugar(f) {
    const T = torre(f);
    const o = obra(f);
    const bases: number[] = [];
    let base = T.pe;
    for (const [, alto] of ANDARES) {
      bases.push(base);
      base -= alto * T.s;
    }
    frase(f, T, bases);
    ergue(f, guindaste(f), T, bases, o);
    desaba(f, T, bases, o);
    aves(f, T, true);
    nuvens(f, true);
    tochas(f, T, bases);
    andaimes(f, T, bases);
    levanta(f, T, o);
    aves(f, T, false);
    nuvens(f, false);
    fundo(f);
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'palavra:1229', tamanho: 1.02 } /* o arco de pedra, fechado */,
    vazio: { gravura: 'palavra:44', tamanho: 0.86 } /* a mão que põe o primeiro tijolo */,
    ouvir: { gravura: 'palavra:1057', solto: true, tamanho: 0.9 } /* a trompa que chama a obra */,
    ler: { gravura: 'palavra:1216', tamanho: 0.98 } /* a lousa */,
    jogar: { gravura: 'palavra:461', tamanho: 0.98 } /* os blocos de montar */,
  },
  /* sai das pilhas, dos dois lados */
  materia: (f, a, b) => [f.lugar.x + (a < 0.5 ? -1 : 1) * (200 + a * 200) * f.u, f.chao + (20 - b * 40) * f.u],
  tempos: [2.2, 1.3],
  /** Chega pelo ar já em tijolo, um de cada vez, e assenta de baixo para cima. Ao sair, desmorona de cima para baixo. */
  viaja(f, g, mx, _my, e, s) {
    const { x, y, l } = agora;
    const b = tijoloDe(f, x * l, y * l);
    const altura = 0.5 - b.y / l;
    const k = lim((relogio(e, y, s) - altura * 0.45 - b.s * 0.12 - 0.02) / 0.66);
    let X: number;
    let Y: number;
    let a: number;
    if (f.indo > 0) {
      /* desce, encosta, e quica um nada */
      const cai = 1 - lim(k / 0.72) ** 2;
      const quica = k > 0.72 ? Math.sin(((k - 0.72) / 0.28) * Math.PI) * 5 : 0;
      Y = -(cai * (110 + b.s * 90) + quica) * f.u;
      X = cai * (b.s - 0.5) * 60 * f.u;
      a = cai * (b.s - 0.5) * 1.6;
    } else {
      const v = 1 - k;
      const chao = Math.max(0, altura * l - 8 * f.u);
      Y = Math.min(chao, v * v * 1.7 * (chao + 40 * f.u));
      X = v * (b.x * 0.7 + (b.s - 0.5) * 130 * f.u) + (mx - f.lugar.x) * 0.02 * v;
      a = v * (b.s - 0.5) * 7;
      if (Y >= chao) Y -= Math.abs(Math.sin(v * 9)) * 9 * (1 - v) * f.u;
      g.a *= lim(k * 2.4);
    }
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const [px, py] = [x * l - b.x, y * l - b.y];
    g.x += X + px * (c - 1) - py * d;
    g.y += Y + px * d + py * (c - 1);
  },
  mexe(f, g: Grao, x, y, s, l) {
    agora.x = x;
    agora.y = y;
    agora.l = l;
    const b = tijoloDe(f, x * l, y * l);
    /* a junta entre um tijolo e outro fica funda: é por ela que se vê que foi assentado */
    const junta = Math.abs(x * l - b.x) > b.bw * 0.43 || Math.abs(y * l - b.y) > b.bh * 0.36;
    g.a *= junta ? 0.5 : 0.92 + b.s * 0.08;
    if (junta) g.r *= 0.86;
    /* o som passa por ele fiada a fiada, e uma tocha sobe pela frente */
    const som = f.eco((0.5 - y) * 0.5);
    g.x += som * Math.sin(f.t * 6 + b.fila * 1.3) * 5 * f.u;
    const sobe = Math.exp(-(((0.62 - y - ((f.t * 0.17) % 2)) / 0.13) ** 2));
    g.a = Math.min(1, g.a + sobe * 0.34);
    g.r *= 1 + sobe * 0.18;
    /* de vez em quando um tijolo sai um dedo do lugar, e volta */
    const vez = Math.sin(f.t * 0.9 + b.s * 60);
    if (vez > 0.94) g.x += ((vez - 0.94) / 0.06) * 2.6 * f.u * (b.s > 0.5 ? 1 : -1);
    if (s > 0.985) g.a = Math.min(1, g.a * 1.3);
  },
};
export default cena;
