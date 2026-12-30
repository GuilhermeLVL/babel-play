import { acaso, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha } from '../tipos';

/**
 * PREMIUM: um teatro de ópera em ferradura, visto do palco, vazio e aceso. À direita o piano de cauda aberto, à esquerda a harpa; em volta,
 * quatro ordens de camarotes que fazem a curva até o fundo, cada um com a sua luzinha, e no alto o lustre de cristal. O som nasce nas
 * cordas, sobe em pó de ouro e ATRAVESSA o teatro: a luz de cada camarote cresce quando ele passa, do palco para o fundo, e o lustre
 * responde em faíscas. O que o app tem a dizer pousa no palco em folha de ouro.
 *
 * A noite anda, devagar: o lustre pleno, a hora do concerto (a sala baixa, o palco na luz) e a madrugada, com a lua entrando de lado.
 */
/** Quanto vale agora cada hora da noite (0 a 1): um minuto cada, com a passagem macia. */
const hora = (f: Folha, k: number) => {
  const d = Math.abs(((((f.t / 60 + 0.2 - k) % 3) + 3) % 3) - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const CONCERTO = 1;
const LUA = 2;
const estreita = (f: Folha) => f.w < 700 * f.u;
/** No escuro o que está na luz tem mais tinta; no papel, o que está na sombra. */
const tom = (f: Folha, luz: number) => (f.claro ? 0.86 - 0.52 * lim(luz) : 0.04 + 0.96 * lim(luz));

/* ── O teatro em metros, com o olho no zero: X para a direita, Y para cima, Z para o fundo da plateia ─────────────────── */
const horizonte = (f: Folha) => f.chao - 95 * f.u * altura(f);
/** Quanto o teatro encolhe quando a tela dá menos alto a ele. */
const altura = (f: Folha) => Math.min(1.25, (f.chao - f.topo) / (285 * f.u));
const foco = (f: Folha) => 510 * f.u * altura(f);
/** Meia largura da ferradura: acompanha a janela. */
const larga = (f: Folha) => ((f.w * 0.44) / foco(f)) * 10;
let ex = 0;
let ey = 0;
function ve(f: Folha, X: number, Y: number, Z: number) {
  const s = foco(f) / Z;
  ex = f.lugar.x + X * s - (f.olhar * 46 * f.u) / Z;
  ey = horizonte(f) - Y * s;
  return s;
}
/** O palco vai até aqui; depois dele, a plateia. */
const BOCA = 6;
const PALCO = -1;

/* ── A música: o que se ouve e, de tempos em tempos, uma frase que o piano toca sozinho ── */
const VOLTA = 21;
const TOCA = 7.5;
/** Quanto a frase vale `s` segundos atrás (0 a 1). */
const frase = (f: Folha, s = 0) => {
  const v = (((f.t - s + 15.5) % VOLTA) + VOLTA) % VOLTA;
  return v < TOCA ? Math.sin((v / TOCA) * Math.PI) ** 0.6 * (0.55 + 0.45 * Math.max(0, Math.sin(v * 5.2)) ** 2) : 0;
};
const toca = (f: Folha, s = 0) => Math.min(1.2, f.eco(s) + frase(f, s) * 0.55);

/* ── A luz da sala ── */
const lustreAceso = (f: Folha) =>
  (1 - 0.6 * hora(f, CONCERTO) - 0.42 * hora(f, LUA)) *
  (1 - 0.4 * liso(f.ocupado)) *
  (1 - 0.35 * Math.sin(f.troca * Math.PI)) *
  (1 + 0.02 * Math.sin(f.t * 1.1));

/** As quatro ordens de camarotes, da frente para o fundo da curva. */
const ORDENS = [-0.3, 1.8, 3.9, 6] as const;
const CAMAROTES = 27;
const CURVA = 1.86;
function ferradura(f: Folha) {
  const { u, w } = f;
  const A = larga(f);
  const acesa = lustreAceso(f);
  const lua = hora(f, LUA);
  const concerto = hora(f, CONCERTO);
  const recua = 1 - 0.25 * liso(f.ocupado);
  const y1 = horizonte(f) + 60 * u;
  const passo = estreita(f) ? 5.6 : 7.8;
  for (let o = 0; o < ORDENS.length; o++) {
    const Y = ORDENS[o];
    let antesX = -999;
    /* anda pela curva em passos iguais NA TELA */
    for (let a = -CURVA, i = 0; a <= CURVA; a += 0.0021) {
      const X = Math.sin(a) * A;
      const Z = 11 + Math.cos(a) * 11;
      const s = ve(f, X, Y, Z);
      if (Math.abs(ex - antesX) < passo * u * (Math.abs(a) > 1.35 ? 0.72 : 1)) continue;
      antesX = ex;
      i++;
      if (ex < -4 || ex > w + 4) continue;
      const x = ex;
      const pe = ey;
      const c = ((a + CURVA) / (CURVA * 2)) * CAMAROTES;
      const n = Math.floor(c);
      const q = (c - n) * 2 - 1;
      /* o som chega em cada camarote na sua hora: primeiro os do lado do palco, por fim os do fundo */
      const chega = toca(f, 0.15 + (Z / 22) * 1.5 + o * 0.12);
      const vela = (0.5 + 0.16 * Math.sin(f.t * 0.8 + n * 2.3 + o)) * (1 - concerto * 0.35) + chega * 0.75;
      const luzDoLustre = acesa * (0.36 + 0.4 * lim(1 - Math.abs(o - 2.2) * 0.3)) * (0.7 + 0.3 * Math.cos(a));
      const daLua = lua * lim(-Math.sin(a) * 1.2 - 0.1) * 0.5;
      const base = luzDoLustre + daLua;
      const cor: Cor = daLua > luzDoLustre * 0.9 ? 2 : 1;
      const r = (1.08 + 0.012 * s) * u;
      /* o parapeito: fio de ouro em cima, a guirlanda no meio, a barra embaixo */
      const alto = 0.78 * s;
      const linhas = Math.max(3, Math.round(alto / (6.1 * u)));
      for (let j = 0; j <= linhas; j++) {
        const v = j / linhas;
        const y = pe - v * alto;
        if (y > y1 || y < f.topo - 8 * u || f.escondido(x, y)) continue;
        const guirlanda = Math.abs(v - (0.72 - (1 - q * q) * 0.42)) < 0.17;
        const fio = j === linhas || j === 0;
        const luz = fio ? 0.34 + base * 0.7 : guirlanda ? 0.2 + base * 0.62 : 0.07 + base * 0.16;
        f.p(
          x,
          y,
          r * (fio ? 1.25 : guirlanda ? 1.15 : 0.9),
          fio && !f.claro && base > 0.4 && i % 3 === 0 ? 0 : cor,
          tom(f, luz + chega * 0.2) * recua,
        );
      }
      /* a boca do camarote: escura, com a cortina presa dos lados e a luz lá dentro */
      const vao = 1.22 * s;
      const arco = Math.sqrt(Math.max(0, 1 - q * q));
      const m = Math.max(2, Math.round(vao / (6.7 * u)));
      for (let j = 1; j <= m; j++) {
        const v = j / m;
        const y = pe - alto - v * vao;
        if (y < f.topo - 8 * u || f.escondido(x, y)) continue;
        const coluna = Math.abs(q) > 0.8;
        const noArco = v > 0.62 + arco * 0.3;
        if (coluna || noArco) {
          f.p(
            x,
            y,
            r * (coluna ? 1.12 : 0.92),
            cor,
            tom(f, (coluna ? 0.2 : 0.1) + base * (coluna ? 0.55 : 0.3)) * recua,
          );
          continue;
        }
        const pano = Math.abs(q) > 0.8 - 0.34 * (1 - Math.abs(v - 0.3)) ** 2;
        const brilho = vela * Math.exp(-(q * q * 2.2 + (v - 0.38) ** 2 * 5));
        if (pano) f.p(x, y, r, 2, (f.claro ? 0.5 : 0.2 + brilho * 0.5) * recua);
        else if (brilho > 0.12)
          f.p(x, y, r * (0.8 + brilho * 0.5), 1, (f.claro ? 0.12 + brilho * 0.45 : brilho * 0.62) * recua);
      }
    }
    /* a arandela no pé de cada coluna */
    for (let n = 0; n <= CAMAROTES; n++) {
      const a = (n / CAMAROTES) * CURVA * 2 - CURVA;
      const Z = 11 + Math.cos(a) * 11;
      const s = ve(f, Math.sin(a) * A, Y + 0.98, Z);
      if (ex < -9 || ex > w + 9 || ey < f.topo - 6 * u || f.escondido(ex, ey)) continue;
      const chega = toca(f, 0.15 + (Z / 22) * 1.5 + o * 0.12);
      const b = lim((0.66 + 0.12 * Math.sin(f.t * 1.3 + n * 3 + o * 2)) * (1 - concerto * 0.4) + chega * 0.6);
      f.p(ex, ey, (0.032 * s + 0.75 * u) * (0.9 + chega * 0.4), f.claro ? 1 : 0, (0.35 + b * 0.65) * recua);
      f.luz(ex, ey, (0.4 * s + 3 * u) * (1 + chega * 0.5), 1, (f.claro ? 0.12 : 0.24) * b * recua);
    }
  }
  /* a cornija e o teto: os gomos da cúpula que correm para o lustre */
  for (let k = 0; k < 6; k++)
    for (let a = -1.5; a <= 1.5; a += k > 1 ? 0.034 : 0.017) {
      const enc = 1 - k * 0.09;
      ve(f, Math.sin(a) * A * enc, 7.95 + k * 0.42, 11 + Math.cos(a) * 11 * enc);
      if (ey < f.topo - 6 * u || f.escondido(ex, ey)) continue;
      const gomo = Math.abs(((((a * 11) % 1) + 1) % 1) - 0.5) < 0.2;
      f.p(ex, ey, (k < 2 ? 1.3 : 1) * u, 1, tom(f, (k < 2 ? 0.34 : gomo ? 0.26 : 0.09) + acesa * 0.3) * recua);
    }
}

/** A plateia: as costas das poltronas em arcos, até a boca do palco. */
function plateia(f: Folha) {
  const { u } = f;
  const A = larga(f);
  const acesa = lustreAceso(f);
  const lua = hora(f, LUA);
  for (let k = 0; k < 6; k++) {
    const q = k / 5;
    const Z0 = mist(20.6, 10.6, q ** 0.8);
    const meia = A * mist(1.02, 0.98, q);
    const s = foco(f) / Z0;
    const n = Math.round((meia * 2 * s) / (7 * u));
    const chega = toca(f, 0.2 + (Z0 / 22) * 1.2);
    for (let i = 0; i <= n; i++) {
      const v = (i / n) * 2 - 1;
      ve(f, v * meia, -1.42 - q * 0.05, Z0 - v * v * 3.4);
      if (f.escondido(ex, ey)) continue;
      const encosto = Math.abs(((i / 4) % 1) - 0.5) * 2;
      const luz = 0.2 + acesa * 0.42 * (1 - v * v * 0.6) + chega * 0.25 + lua * lim(v * -0.5 + 0.1);
      f.p(ex, ey - (1 - encosto ** 2) * 3.4 * u, (1.2 + q * 0.4) * u, 2, tom(f, luz * (0.5 + encosto * -0.3 + 0.4)));
      if (encosto < 0.6) f.p(ex, ey - 7 * u, (0.9 + q * 0.3) * u, 1, tom(f, luz * 0.95));
    }
  }
}

/* ── O lustre ──────────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** Quando algo vai ocupar o palco, o lustre sobe para o teto, como nas óperas. */
const lustre = (f: Folha) => {
  const s = altura(f) * f.u * (estreita(f) ? 0.72 : 1);
  const balanca = Math.sin(f.t * 0.5) * 0.012 + Math.sin(f.troca * Math.PI) * 0.05 * Math.sin(f.t * 5);
  return { s, balanca, x: f.lugar.x - f.olhar * 6 * f.u, y: f.topo + (74 - 215 * liso(f.ocupado * 1.15)) * s };
};
const ANEIS = [
  [104, 6, 20],
  [68, -20, 14],
  [34, -42, 8],
] as const;
function pendura(f: Folha) {
  const { u } = f;
  const L = lustre(f);
  const acesa = lustreAceso(f);
  const lua = hora(f, LUA);
  const chega = toca(f, 0.9);
  const sala = 1 - 0.7 * liso(f.ocupado);
  /* tudo pende do alto: o que está mais baixo anda mais */
  const em = (x: number, y: number) => [L.x + (x + (y + 80) * L.balanca) * L.s, L.y + y * L.s] as const;
  const gira = f.t * 0.05;
  f.luz(L.x, L.y - 8 * L.s, 270 * L.s, 1, (f.claro ? 0.13 : 0.22) * acesa * sala);
  f.luz(L.x, L.y - 14 * L.s, 118 * L.s, f.claro ? 1 : 0, (f.claro ? 0.04 : 0.16) * acesa * sala);
  /** Uma conta de cristal: quase apagada, e de repente uma faísca. */
  const cristal = (x: number, y: number, i: number, r = 1.15) => {
    const [X, Y] = em(x, y);
    const faisca = Math.max(0, Math.sin(f.t * (0.7 + acaso(i) * 0.8) + acaso(i + 5) * 40)) ** 14;
    const b = lim(0.34 + acesa * 0.4 + faisca * (0.5 + chega) + chega * 0.2);
    f.p(
      X,
      Y,
      (r + faisca * 1.1) * u,
      faisca > 0.3 && !f.claro ? 0 : acaso(i + 2) > 0.7 + lua * -0.3 ? 2 : i % 3 ? 1 : 0,
      b * sala,
    );
    if (faisca > 0.6) f.luz(X, Y, 13 * u, f.claro ? 1 : 0, (f.claro ? 0.16 : 0.4) * faisca * sala);
  };
  /* a haste, em balaústre */
  for (let y = -96; y < 34; y += 3.6) {
    const m =
      2 +
      5.5 * Math.exp(-(((y + 50) / 9) ** 2)) +
      7 * Math.exp(-(((y - 14) / 11) ** 2)) +
      3.5 * Math.exp(-(((y + 20) / 6) ** 2));
    for (let i = -m; i <= m; i += 3.3) {
      const [X, Y] = em(i, y);
      f.p(X, Y, 1.35 * u, 1, lim(0.9 - Math.abs(i / m + 0.3) * 0.5) * sala);
    }
  }
  let k = 0;
  for (const [R, y0, velas] of ANEIS) {
    const n = Math.round(R * 1.25);
    /* o aro: duas voltas, a de trás na sombra */
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const frente = Math.sin(a);
      for (const g of [0, 4]) {
        const [X, Y] = em(Math.cos(a) * R, y0 + frente * R * 0.17 + g);
        f.p(X, Y, (1.2 + frente * 0.2) * u, 1, lim(0.56 + frente * 0.3 + acesa * 0.2 - g * 0.05) * sala);
      }
    }
    for (let i = 0; i < velas; i++, k++) {
      const a = (i / velas) * TAU + gira;
      const x = Math.cos(a) * R;
      const y = y0 + Math.sin(a) * R * 0.17;
      const frente = 0.72 + 0.28 * Math.sin(a);
      /* a vela e a chama, que respira */
      for (let j = 1; j < 4; j++) {
        const [X, Y] = em(x, y - j * 3.2);
        f.p(X, Y, 1.35 * u, 0, 0.8 * frente * sala);
      }
      const chama = acesa * (0.9 + 0.1 * Math.sin(f.t * 2.1 + k * 1.7)) + chega * 0.25;
      const [X, Y] = em(x + Math.sin(f.t * 1.4 + k) * 0.6, y - 15.5);
      f.p(X, Y, (1.7 + chama * 0.9) * u, f.claro ? 1 : 0, lim(0.25 + chama) * sala);
      f.p(X, Y - 3.6 * u, (0.9 + chama * 0.4) * u, 1, lim(0.2 + chama) * sala);
      f.luz(X, Y, (10 + chama * 13) * u, 1, (f.claro ? 0.16 : 0.34) * chama * frente * sala);
      /* os festões de cristal, de vela em vela, e a gota que pende */
      const b = ((i + 1) / velas) * TAU + gira;
      const xb = Math.cos(b) * R;
      const yb = y0 + Math.sin(b) * R * 0.17;
      for (let j = 0; j <= 5; j++) {
        const v = j / 5;
        cristal(mist(x, xb, v), mist(y, yb, v) + 5 + Math.sin(v * Math.PI) * 12, k * 31 + j);
      }
      for (let j = 0; j < 4; j++) cristal(x, y + 9 + j * 4.2, k * 47 + j + 900, j === 3 ? 1.9 : 1.05);
    }
    /* os fios que sobem do aro até a coroa do alto */
    const fios = Math.round(velas * 0.7);
    for (let i = 0; i < fios; i++) {
      const a = (i / fios) * TAU + gira + 0.2;
      for (let j = 1; j < 9; j++) {
        const v = j / 9;
        cristal(
          Math.cos(a) * mist(R, 7, v ** 0.62),
          mist(y0 + Math.sin(a) * R * 0.17, y0 - 34, v),
          i * 61 + j + R * 7,
          0.95,
        );
      }
    }
  }
  /* o cacho de baixo, e a esfera que fecha tudo */
  for (let j = 0; j < 6; j++) {
    const m = 25 * (1 - j / 6) + 3;
    for (let i = -m; i <= m; i += 5)
      cristal(i + (j % 2) * 2.5, 22 + j * 5.2 + (1 - (i / m) ** 2) * 5, j * 41 + Math.round(i) + 2000, 1.3);
  }
}

/* ── O palco ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** Os instrumentos: onde pisam e o tamanho deles. */
const piano = (f: Folha) => {
  const s = Math.min(1, altura(f) * 0.98, f.w / (1240 * f.u)) * f.u;
  return { s, x: f.lugar.x + f.w * 0.292 - f.olhar * 11 * f.u, y: f.chao + 34 * f.u };
};
const harpa = (f: Folha) => {
  const s = Math.min(1, altura(f) * 0.98, f.w / (1240 * f.u)) * f.u;
  return { s, x: f.lugar.x - f.w * 0.3 - f.olhar * 11 * f.u, y: f.chao + 30 * f.u };
};
function palco(f: Folha) {
  const { u, w } = f;
  const hz = horizonte(f);
  const F = foco(f);
  const acesa = lustreAceso(f);
  const concerto = hora(f, CONCERTO);
  const lua = hora(f, LUA);
  const L = lustre(f);
  const p = piano(f);
  const h = harpa(f);
  const y0 = hz + (F * -PALCO) / BOCA;
  /* a beira do palco: o friso dourado e a ribalta, uma fila de conchas acesas */
  for (let x = -4; x < w + 4; x += 5 * u) {
    const b = 0.5 + 0.5 * Math.cos(((x - f.lugar.x) / (46 * u)) * TAU);
    f.p(x, y0, 1.35 * u, 1, tom(f, 0.55 + b * 0.35));
    f.p(x + 2.5 * u, y0 + 4 * u, 1 * u, 1, tom(f, 0.26 + b * 0.3));
  }
  for (let i = -20; i <= 20; i++) {
    const x = f.lugar.x + i * 46 * u - (f.olhar * 46 * u) / BOCA;
    if (x < -20 || x > w + 20) continue;
    const chega = toca(f, Math.abs(i) * 0.035);
    const b = 0.62 + concerto * 0.3 + chega * 0.4;
    for (let k = 0; k < 9; k++) {
      const a = (k / 8) * Math.PI;
      f.p(x + Math.cos(a) * 7.5 * u, y0 - (1 + Math.sin(a) * 7.5) * u, 1.25 * u, 1, lim(0.5 + b * 0.4));
    }
    f.p(x, y0 - 3 * u, 1.9 * u, f.claro ? 1 : 0, lim(b));
    f.luz(x, y0 + 7 * u, 34 * u, 1, (f.claro ? 0.09 : 0.17) * b);
  }
  /* as tábuas: correm para o fundo, enceradas; nelas se deitam o lustre, a harpa e o piano */
  for (let j = 0; j < 17; j++) {
    const y = y0 + (9 + j * 5.7 + j * j * 0.14) * u;
    if (y > f.chao + 64 * u) break;
    const Z = (F * -PALCO) / (y - hz);
    const passo = (7.3 + j * 0.15) * u;
    for (let i = 0, x = ((j % 2) * passo) / 2 - 3; x < w + 3; x += passo, i++) {
      const X = ((x - f.lugar.x) * Z) / F;
      const tabua = Math.floor(X / 0.21 + 400);
      const veio = 0.5 + 0.5 * Math.sin(tabua * 2.7 + Z * 3 + Math.sin(X * 9) * 0.6);
      const onda = 0.75 + 0.25 * Math.sin((y * 0.5) / u + x * 0.03 - f.t * 0.6);
      const fresta = Math.abs(((X / 0.21 + 400) % 1) - 0.5) > 0.42;
      const doLustre = acesa * Math.exp(-(((x - L.x) / (118 * u)) ** 2)) * 0.62 * onda;
      const doFoco =
        concerto * Math.exp(-(((x - f.lugar.x) / (260 * u)) ** 2 + ((y - f.chao - 20 * u) / (44 * u)) ** 2)) * 0.6;
      const doPiano = Math.exp(-(((x - p.x) / (120 * p.s)) ** 2)) * (0.16 + toca(f, 0.05) * 0.3) * onda;
      const daHarpa = Math.exp(-(((x - h.x) / (46 * h.s)) ** 2)) * (0.22 + toca(f, 0.15) * 0.3) * onda;
      const daLua = lua * Math.exp(-(((x - f.lugar.x + 190 * u - (y - y0) * 1.6) / (130 * u)) ** 2)) * 0.6;
      const luz = 0.07 + veio * 0.09 + doLustre + doFoco + doPiano + daHarpa + daLua - (fresta ? 0.05 : 0);
      f.p(
        x,
        y,
        (0.95 + luz * 0.7) * u,
        daLua > doLustre + 0.1 ? 2 : luz > 0.22 && i % 5 ? 1 : 0,
        f.claro ? 0.16 + luz * 0.5 : lim(luz),
      );
    }
  }
}

type Ponto = readonly [number, number];
/** Enche uma forma fechada com bolinhas em quincôncio; `p` recebe o ponto e a distância (grosseira) até a beira. */
const formas = new Map<string, Float32Array>();
function encher(chave: string, borda: readonly Ponto[], passo: number): Float32Array {
  const pronta = formas.get(chave);
  if (pronta) return pronta;
  const m: number[] = [];
  const xs = borda.map((b) => b[0]);
  const ys = borda.map((b) => b[1]);
  const dentro = (x: number, y: number) => {
    let d = false;
    for (let i = 0, j = borda.length - 1; i < borda.length; j = i++) {
      const [ax, ay] = borda[i];
      const [bx, by] = borda[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) d = !d;
    }
    return d;
  };
  for (let y = Math.min(...ys), j = 0; y <= Math.max(...ys); y += passo * 0.87, j++)
    for (let x = Math.min(...xs) + (j % 2) * passo * 0.5; x <= Math.max(...xs); x += passo)
      if (dentro(x, y)) m.push(x, y);
  const pontos = Float32Array.from(m);
  formas.set(chave, pontos);
  return pontos;
}
const linha = (borda: readonly Ponto[], passo: number, faz: (x: number, y: number, v: number) => void) => {
  let total = 0;
  for (let i = 1; i < borda.length; i++)
    total += Math.hypot(borda[i][0] - borda[i - 1][0], borda[i][1] - borda[i - 1][1]);
  let andou = 0;
  let sobra = 0;
  for (let i = 1; i < borda.length; i++) {
    const [ax, ay] = borda[i - 1];
    const [bx, by] = borda[i];
    const l = Math.hypot(bx - ax, by - ay);
    for (; sobra <= l; sobra += passo) faz(mist(ax, bx, sobra / l), mist(ay, by, sobra / l), (andou + sobra) / total);
    sobra -= l;
    andou += l;
  }
};
/** Uma curva macia por poucos pontos. */
const macia = (p: readonly Ponto[]): Ponto[] => {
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
/** O piano: a beira da frente em S, a tampa em asa, e as cordas à mostra. O pé é o zero; y para cima é negativo. */
const BEIRA = macia([
  [-150, -80],
  [-60, -77],
  [6, -80],
  [52, -92],
  [104, -98],
  [146, -104],
  [160, -113],
]);
const ASA = macia([
  [-126, -232],
  [-40, -231],
  [22, -219],
  [66, -190],
  [112, -172],
  [148, -146],
  [160, -114],
]);
const TAMPA: readonly Ponto[] = [[-112, -114], ...ASA];
const DENTRO: readonly Ponto[] = [...BEIRA, [-112, -114]];
const LADO: readonly Ponto[] = [...BEIRA, [160, -92], ...[...BEIRA].reverse().map(([x, y]) => [x, y + 27] as const)];

/** O piano é laca, não vidro: o teatro não aparece através dele. */
function tapa(f: Folha) {
  const P = piano(f);
  linha([[-152, -78], [-114, -112], [-126, -232], ...ASA], 3, (x, y) =>
    f.cobre(P.x + x * P.s, P.y + y * P.s + 2 * f.u, 2 * f.u),
  );
}
function pianoDeCauda(f: Folha) {
  const { u } = f;
  const P = piano(f);
  const acesa = lustreAceso(f);
  const concerto = hora(f, CONCERTO);
  const sala = 0.45 + acesa * 0.4 + concerto * 0.3;
  const poe = (x: number, y: number, r: number, cor: Cor, forca: number) =>
    f.p(P.x + x * P.s, P.y + y * P.s, r * u, cor, forca);
  const som = toca(f);
  /* a madeira laqueada: quase negra, com o reflexo comprido das luzes */
  const verniz = encher('lado', LADO, 5.5);
  for (let i = 0; i < verniz.length; i += 2) {
    const [x, y] = [verniz[i], verniz[i + 1]];
    const lustro = Math.exp(-(((x + 66 + y * 0.4) / 17) ** 2)) + Math.exp(-(((x - 88 + y * 0.4) / 10) ** 2)) * 0.7;
    poe(x, y, 1.3, 0, f.claro ? 0.86 - lustro * 0.55 : 0.13 + lustro * 0.8 * sala);
  }
  linha(BEIRA, 3.7, (x, y) => poe(x, y, 1.5, 1, lim(0.6 + sala * 0.5)));
  linha(BEIRA, 4.4, (x, y) => poe(x, y + 27, 1.25, 1, 0.62));
  /* por dentro: a tábua dourada e as cordas, que tremem quando soam */
  const tabua = encher('dentro', DENTRO, 5.8);
  for (let i = 0; i < tabua.length; i += 2) {
    const [x, y] = [tabua[i], tabua[i + 1]];
    poe(x, y, 1.3, 1, f.claro ? 0.4 : lim(0.3 + sala * 0.28 + som * 0.3));
  }
  for (let c = 0; c < 11; c++) {
    const v = c / 10;
    const [ax, ay] = [mist(-112, -92, v), mist(-84, -112, v)];
    const [bx, by] = [mist(20, 148, v ** 0.8), mist(-83, -112, v)];
    const vibra = toca(f, 0.02 * c) * Math.sin(f.t * 31 + c * 1.9) * 2.2;
    for (let k = 0; k <= 21; k++) {
      const q = k / 21;
      poe(
        mist(ax, bx, q),
        mist(ay, by, q) + vibra * Math.sin(q * Math.PI),
        0.95,
        0,
        f.claro ? 0.6 : lim(0.42 + sala * 0.3 + som * 0.4),
      );
    }
  }
  /* a tampa: por baixo ela é espelho, e devolve as cordas e a luz do lustre */
  const asa = encher('tampa', TAMPA, 5.8);
  for (let i = 0; i < asa.length; i += 2) {
    const [x, y] = [asa[i], asa[i + 1]];
    const espelho = Math.max(0, Math.sin((x * 0.42 - y * 0.9) * 0.34 + Math.sin(f.t * 0.4) * 0.5)) ** 3;
    const perto = lim((y + 236) / 122);
    const lustro = Math.exp(-(((x + y * 0.85 + 208 + Math.sin(f.t * 0.23) * 12) / 24) ** 2));
    const luz = 0.1 + espelho * perto * (0.42 + som * 0.5) + lustro * 0.55 * sala;
    poe(x, y, 1.2 + luz * 0.4, luz > 0.3 && lustro < 0.4 ? 1 : 0, f.claro ? 0.72 - luz * 0.5 : lim(luz));
  }
  linha(
    [
      [-112, -114],
      [-126, -232],
    ],
    3.8,
    (x, y) => poe(x, y, 1.45, 1, 0.8),
  );
  linha(ASA, 3.8, (x, y, v) => poe(x, y, 1.55, v < 0.3 && !f.claro ? 0 : 1, lim(0.62 + sala * 0.4)));
  /* a haste que segura a tampa, e a estante da partitura */
  linha(
    [
      [58, -94],
      [40, -203],
    ],
    3.4,
    (x, y) => poe(x, y, 1.5, 1, 0.95),
  );
  for (let j = 0; j < 6; j++)
    for (let i = 0; i < 8; i++)
      poe(-98 + i * 4.4 + j * 0.7, -110 - j * 4.3, 1.4, 0, (i === 4 ? 0.45 : 0.9) * (j % 2 && i !== 4 ? 0.7 : 1));
  /* o teclado: as teclas descem sozinhas quando há música */
  for (let k = 0; k < 17; k++) {
    const v = k / 16;
    const [x, y] = [mist(-152, -120, v), mist(-76, -112, v)];
    const desce = lim(toca(f, 0) * 2.2 * Math.max(0, Math.sin(f.t * 6.5 + k * 2.4)) ** 5);
    for (let j = 0; j < 6; j++) {
      const preta = k % 7 !== 2 && k % 7 !== 6 && k % 2 === 1 && j < 3;
      poe(x - 3 - j * 4, y + 3 + desce * 3, 1.5, desce > 0.4 ? 1 : 0, preta ? 0.16 : 0.95 - v * 0.2);
    }
  }
  linha(
    [
      [-178, -68],
      [-146, -106],
    ],
    3.8,
    (x, y) => poe(x, y, 1.4, 1, 0.75),
  );
  linha(
    [
      [-178, -66],
      [-152, -54],
    ],
    3.8,
    (x, y) => poe(x, y, 1.3, 0, 0.5),
  );
  /* as três pernas torneadas, com o pé de latão, e a lira dos pedais */
  for (const [x, y0, y1] of [
    [-134, -54, 0],
    [-96, -51, -13],
    [112, -70, -9],
  ])
    for (let y = y0; y <= y1; y += 3.5) {
      const v = (y - y0) / (y1 - y0);
      const m = v > 0.92 ? 6 : 8.4 - v * 4.4 + (Math.abs(v - 0.2) < 0.06 ? 2 : 0);
      for (let i = -m; i <= m; i += 3.3)
        poe(
          x + i,
          y,
          1.4,
          v > 0.86 ? 1 : 0,
          f.claro ? 0.85 : v > 0.86 ? 0.95 : 0.2 + 0.62 * Math.exp(-(((i / m + 0.4) / 0.4) ** 2)),
        );
    }
  for (const x of [-30, -16])
    linha(
      [
        [x, -51],
        [x + (x < -20 ? 2 : -2), -16],
      ],
      3.6,
      (a, b) => poe(a, b, 1.2, 1, 0.75),
    );
  for (let i = -3; i <= 3; i++) poe(-23 + i * 3.6, -13 + (i % 2 ? 2.4 : 0), 1.5, 1, 0.95);
  /* a banqueta, de veludo */
  for (let j = 0; j < 5; j++)
    for (let i = -8; i <= 8; i++)
      poe(-206 + i * 4 + (j % 2) * 2, -46 + j * 3.8, 1.5, j === 0 ? 1 : 2, j === 0 ? 0.9 : 0.62 - j * 0.07);
  for (const x of [-234, -180])
    for (let y = -26; y <= -3; y += 3.6) for (const i of [-1.6, 1.6]) poe(x + i, y, 1.3, 0, f.claro ? 0.8 : 0.42);
}

/** A harpa: a coluna de ouro, o pescoço em S, a caixa inclinada, e as cordas que soam uma a uma. */
const PESCOCO = macia([
  [-46, -206],
  [-30, -218],
  [-8, -196],
  [22, -176],
  [46, -182],
  [58, -168],
]);
function harpaDeOuro(f: Folha) {
  const { u } = f;
  const H = harpa(f);
  const acesa = lustreAceso(f);
  const sala = 0.45 + acesa * 0.4 + hora(f, CONCERTO) * 0.3;
  const poe = (x: number, y: number, r: number, cor: Cor, forca: number) =>
    f.p(H.x + x * H.s, H.y + y * H.s, r * u, cor, forca);
  /* a coluna, canelada, com o capitel */
  for (let y = -206; y <= -12; y += 3.6) {
    const v = (y + 206) / 194;
    const m = v < 0.09 ? 9.5 - v * 26 : v > 0.93 ? 9 : 5.4;
    for (let i = -m; i <= m; i += 3.6) {
      const luz = 0.3 + 0.75 * Math.exp(-(((i / m - 0.3) / 0.5) ** 2)) * sala + (v < 0.09 || v > 0.93 ? 0.2 : 0);
      poe(-46 + i, y, 1.4, luz > 0.98 && !f.claro ? 0 : 1, f.claro ? 1.1 - luz * 0.45 : lim(luz));
    }
  }
  /* o pescoço: três fios grossos em curva */
  for (const d of [0, 4, 8, 12])
    linha(PESCOCO, 3.5, (x, y, v) =>
      poe(x, y + d, 1.5, d === 0 && !f.claro && v > 0.2 ? 0 : 1, lim(0.95 - d * 0.035 + sala * 0.1)),
    );
  /* a caixa: larga embaixo, estreita em cima */
  for (let k = 0; k <= 42; k++) {
    const v = k / 42;
    const [x, y] = [mist(60, -20, v), mist(-166, -14, v)];
    const m = mist(4, 15, v);
    for (let i = -m; i <= m; i += 3.9) {
      const luz = 0.26 + 0.6 * lim(0.5 - i / m) * sala;
      poe(
        x + i * 0.9,
        y + i * 0.36,
        1.4,
        Math.abs(i) > m - 3.9 ? 1 : i % 2 ? 1 : 0,
        f.claro ? 0.9 - luz * 0.4 : lim(luz),
      );
    }
  }
  /* o pedestal */
  for (let j = 0; j < 4; j++)
    for (let i = -10; i <= 10; i++)
      poe(-34 + i * (3.4 + j * 0.35), -12 + j * 3.7, 1.45, 1, lim(0.8 - j * 0.1) * (0.6 + 0.4 * sala));
  /* as cordas: o som as percorre da mais curta à mais longa */
  const N = 15;
  for (let c = 0; c < N; c++) {
    const v = (c + 0.6) / N;
    const onde = PESCOCO[Math.round(mist(PESCOCO.length - 3, 7, v))];
    const x = onde[0];
    const de = onde[1] + 14;
    const q = lim((60 - x) / 80);
    const ate = mist(-166, -14, q) - 4;
    const forte = toca(f, v * 0.7);
    const vibra = forte * Math.sin(f.t * 27 + c * 2.1) * 2.6;
    const n = Math.max(2, Math.round((ate - de) / 4.9));
    for (let k = 0; k <= n; k++) {
      const w = k / n;
      poe(
        x + vibra * Math.sin(w * Math.PI),
        mist(de, ate, w),
        0.95 + forte * 0.4,
        c % 7 === 3 ? 2 : 0,
        f.claro ? 0.62 : lim(0.36 + sala * 0.25 + forte * 0.5),
      );
    }
  }
  f.luz(H.x + 6 * H.s, H.y - 110 * H.s, 90 * H.s, 1, (f.claro ? 0.05 : 0.09) * (0.6 + toca(f, 0.3)));
}

/** O pó de ouro: sai das cordas e sobe até o lustre; com música, em nuvem. Sem ela, vaga pela sala. */
function poDeOuro(f: Folha) {
  const { u, w } = f;
  const P = piano(f);
  const L = lustre(f);
  const cel = estreita(f);
  const livre = 1 - 0.5 * liso(f.ocupado);
  const [ox, oy] = cel ? [f.lugar.x, f.chao] : [P.x + 10 * P.s, P.y - 104 * P.s];
  for (let i = 0; i < 170; i++) {
    const s = acaso(i + 3);
    const v = (f.t * (0.045 + s * 0.04) + acaso(i + 40)) % 1;
    const som = toca(f, v * 1.6);
    const e = liso(v);
    const largo = Math.sin(v * Math.PI) * (34 + som * 40);
    const x =
      mist(ox + (acaso(i + 9) - 0.5) * 150 * P.s, L.x + (acaso(i + 12) - 0.5) * 170 * u, e) +
      Math.sin(v * 8 + i + f.t * 0.3) * largo * 0.5 * u;
    const y = mist(oy, L.y + 20 * u, v ** 0.8) - Math.sin(v * Math.PI) * 34 * u + (acaso(i + 15) - 0.5) * largo * u;
    const gira = Math.abs(Math.sin(f.t * (1 + s) + i * 2));
    f.p(
      x,
      y,
      (0.65 + s * 0.8 + som * 0.5) * u,
      gira > 0.8 && !f.claro ? 0 : 1,
      Math.sin(v * Math.PI) ** 0.7 * (0.16 + gira * 0.34 + som * 0.45) * livre,
    );
  }
  for (let i = 0; i < 70; i++) {
    const x = (acaso(i + 200) * w + f.t * (acaso(i + 210) - 0.4) * 5 * u + w) % w;
    const y = mist(f.topo, f.chao + 20 * u, (acaso(i + 220) + f.t * 0.006 * (0.4 + acaso(i + 230))) % 1);
    f.p(x, y, (0.6 + acaso(i + 240) * 0.8) * u, 1, 0.1 + 0.42 * Math.max(0, Math.sin(f.t * 0.7 + i * 2.4)) ** 4);
  }
}

/** A chuva de folha de ouro: poucas lâminas, que caem do teto rodando e brilham quando viram para a luz. */
const FOLHAS = 34;
function folhasDeOuro(f: Folha) {
  const { u, w } = f;
  const v = ((f.t + 22) % FOLHAS) / 12;
  if (v > 1) return;
  for (let k = 0; k < 17; k++) {
    const e = (v - acaso(k) * 0.4) / 0.6;
    if (e <= 0 || e >= 1) continue;
    const x = f.lugar.x + (acaso(k + 5) - 0.5) * w * 0.8 + Math.sin(e * 9 + k) * 26 * u;
    const y = mist(f.topo - 10 * u, f.chao + 26 * u, e);
    const vira = Math.cos(e * 17 + k * 1.3);
    const a = Math.sin(e * 6 + k) * 0.7;
    const luz = Math.abs(vira) ** 3;
    for (let i = -2; i <= 2; i++)
      for (let j = -1; j <= 1; j++) {
        /* lâmina rasgada à mão: falta sempre um canto */
        if (acaso(k * 17 + i * 5 + j) < 0.26) continue;
        const [p, q] = [i * 2.7 + j, j * 2.8 * vira];
        f.p(
          x + (p * Math.cos(a) - q * Math.sin(a)) * u,
          y + (p * Math.sin(a) + q * Math.cos(a)) * u,
          1.6 * u,
          luz > 0.75 && !f.claro ? 0 : 1,
          (0.4 + luz * 0.6) * lim(e * 8) * lim((1 - e) * 6),
        );
      }
    if (luz > 0.8) f.luz(x, y, 20 * u, 1, 0.24 * luz);
  }
}

/** As cortinas do palco: veludo azul da noite, só a beira delas, com a franja de ouro. */
function cortina(f: Folha) {
  const { u, w } = f;
  const n = estreita(f) ? 5 : 9;
  const sala = 0.35 + lustreAceso(f) * 0.3 + hora(f, LUA) * 0.3;
  for (const lado of [0, 1])
    for (let i = 0; i < n; i++) {
      const v = i / (n - 1);
      const fase = v * 9.5 + lado;
      const prega = 0.5 + 0.5 * Math.sin(fase * 1.5);
      const franja = i === n - 1;
      for (let y = f.topo - 4 * u + (i % 2) * 3 * u; y < f.chao + 40 * u; y += 6.9 * u) {
        const q = (y - f.topo) / (f.chao - f.topo);
        const abre =
          (6 +
            v * 58 -
            Math.sin(q * 2.6) * 13 * v +
            Math.sin(f.t * 0.4 + q * 2 + v * 4) * 1.8 * q +
            Math.sin(f.troca * Math.PI) * 15 * v) *
          u;
        const X = (lado ? w - abre : abre) - f.olhar * 14 * u * (lado ? 1 : 1);
        const luz = 0.12 + prega * 0.6 * sala + v * 0.14;
        f.p(
          X,
          y,
          (franja ? 1.7 : 1.15 + prega * 0.45) * u,
          franja ? 1 : 2,
          franja ? 0.85 : f.claro ? 0.72 - prega * 0.4 : lim(luz),
        );
      }
    }
  for (let y = f.topo; y < f.chao + 40 * u; y += 14 * u)
    for (const lado of [0, 1]) f.cobre(lado ? w - 26 * u : 26 * u, f.topo - 8 * u, 26 * u);
}

/** Muito perto, fora de foco: o ombro dourado de uma poltrona e o castiçal ao lado de quem olha. */
function perto(f: Folha) {
  const { u, w } = f;
  const anda = -f.olhar * 28 * u;
  for (let i = 0; i < 7; i++)
    f.luz(w - (4 + i * 12) * u + anda, f.chao + (34 + i * i * 1.1) * u, 26 * u, i > 4 ? 1 : 2, f.claro ? 0.16 : 0.2);
  const x = 30 * u + anda;
  const chama = 0.9 + 0.1 * Math.sin(f.t * 2.3) + toca(f, 0.1) * 0.2;
  for (let i = 0; i < 5; i++)
    f.luz(x, f.chao + (52 - i * 13) * u, 14 * u, i < 2 || f.claro ? 1 : 0, f.claro ? 0.14 : 0.2);
  f.luz(x, f.chao - 22 * u, 22 * u, f.claro ? 1 : 0, 0.34 * chama);
  f.luz(x, f.chao - 26 * u, 58 * u, 1, 0.3 * chama);
}

/** O fio de lua que entra de lado, e o foco do concerto: dois fachos com o pó dentro. */
function fachos(f: Folha) {
  const { u, w } = f;
  for (const [k, cor, x0, x1] of [
    [LUA, 2, f.lugar.x - w * 0.42, f.lugar.x - 90 * u],
    [CONCERTO, 1, f.lugar.x + w * 0.2, f.lugar.x],
  ] as const) {
    const forca = hora(f, k);
    if (forca < 0.02) continue;
    for (let i = 0; i < 9; i++) {
      const v = (i + 0.5) / 9;
      f.luz(
        mist(x0, x1, v),
        mist(f.topo - 20 * u, f.chao + 10 * u, v),
        (30 + v * 74) * u,
        cor,
        (f.claro ? 0.05 : 0.09) * forca,
      );
    }
    for (let i = 0; i < 90; i++) {
      const v = (acaso(i + k * 50) + f.t * 0.008 * (0.3 + acaso(i))) % 1;
      const largo = (12 + v * 50) * u;
      const x = mist(x0, x1, v) + (acaso(i + 7) - 0.5) * 2 * largo + Math.sin(f.t * 0.3 + i) * 5 * u;
      f.p(
        x,
        mist(f.topo, f.chao + 10 * u, v),
        (0.7 + acaso(i + 2) * 0.8) * u,
        i % 3 ? cor : 0,
        forca * Math.sin(v * Math.PI) * (0.25 + 0.45 * Math.max(0, Math.sin(f.t * 0.8 + i * 2))),
      );
    }
  }
}

const cena: CenaViva = {
  chao(f) {
    palco(f);
  },
  lugar(f) {
    /* a cortina e a boca do palco tapam o que vem atrás */
    cortina(f);
    if (!estreita(f)) tapa(f);
    ferradura(f);
    plateia(f);
    pendura(f);
    fachos(f);
    if (!estreita(f)) {
      harpaDeOuro(f);
      pianoDeCauda(f);
    }
    poDeOuro(f);
    folhasDeOuro(f);
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'palavra:793', tamanho: 0.88 } /* a coroa: noite de gala */,
    vazio: { gravura: 'palavra:1051', tamanho: 0.94 } /* a poltrona de honra, à espera */,
    ouvir: { gravura: 'palavra:896', tamanho: 1.06 } /* o violino do solo */,
    ler: { gravura: 'palavra:798', tamanho: 1.02 } /* a pena e o tinteiro do libreto */,
    jogar: { gravura: 'palavra:761', tamanho: 1.04 } /* o cavalo do xadrez */,
  },
  pe: (f) => f.chao + 40 * f.u,
  /* cai do lustre, vela por vela */
  materia: (f, a, b) => {
    const L = lustre(f);
    const R = ANEIS[Math.floor(b * 2.99)];
    return [L.x + Math.cos(a * TAU) * R[0] * L.s, L.y + (R[1] + Math.sin(a * TAU) * R[0] * 0.17) * L.s];
  },
  tempos: [2.7, 1.3],
  viaja(f, g, mx, my, e, s) {
    const v = 1 - e;
    if (f.indo > 0) {
      /* a folha de ouro não cai reta: plana de um lado para o outro, vira, e assenta */
      const plana = Math.sin(e * 9 + s * TAU) * v * 46 * f.u;
      g.x = mist(mx, g.x, liso(e * 1.15)) + plana;
      g.y = mist(my, g.y, e * e * (3 - 2 * e)) - Math.abs(plana) * 0.35;
      const vira = Math.abs(Math.cos(e * 11 + s * 9));
      g.r *= 0.7 + vira * 0.5;
      g.cor = vira > 0.8 && !f.claro ? 0 : 1;
      return;
    }
    /* e sai como entrou: um sopro levanta a folha, da esquerda para a direita, e ela sobe virando */
    g.x += v * v * (150 + s * 190) * f.u;
    g.y -= Math.sin(v * 2.2) * (40 + s * 90) * f.u - v * v * v * 70 * f.u;
    g.x += Math.sin(v * 8 + s * 20) * v * 16 * f.u;
    g.cor = Math.cos(v * 13 + s * 9) > 0.5 && !f.claro ? 0 : 1;
  },
  mexe(f, g, x, y, s, l) {
    /* tudo é ouro velho: o traço em ouro, o que era destaque em marfim */
    const beira = g.a > 0.7;
    const marfim = g.cor === 1;
    g.cor = marfim ? 0 : 1;
    if (!beira) g.a = marfim ? 0.62 : 0.5;
    /* a folha é batida à mão: cada pedacinho tem o seu brilho, e ele muda com o lugar de onde se olha */
    const lamina = acaso(Math.floor(x * 13) * 7 + Math.floor(y * 13) * 31 + 60);
    const vira = Math.sin(lamina * TAU + f.olhar * 1.6 + f.t * 0.35);
    g.a = lim(g.a + vira * 0.13);
    /* e a luz do lustre passa por ele, de cima para baixo, sem pressa */
    const passa = Math.exp(-(((y + x * 0.4 + 0.8 - ((f.t * 0.17) % 2.3)) / 0.1) ** 2));
    g.a = lim(g.a + passa * 0.4 + f.som * 0.15);
    g.r *= 1 + passa * 0.22;
    if (passa > 0.55 && beira && !f.claro) g.cor = 0;
    if (s > 0.988) {
      const faisca = Math.max(0, Math.sin(f.t * 1.1 + s * 9000)) ** 12;
      g.r *= 1 + faisca;
      if (faisca > 0.4) f.luz(g.x, g.y, l * 0.07, 1, 0.4 * faisca * f.ocupado);
    }
  },
};
export default cena;
