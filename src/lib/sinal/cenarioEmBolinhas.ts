/**
 * OS CENÁRIOS FEITOS SÓ DE BOLINHAS (openspec `temas-em-bolinhas`), escolhidos no Laboratório de movimento: o sol talhado do Cordel, a
 * lousa do Giz, a neve, as dunas, o disco, o mato dos vaga-lumes, os tsurus e a contagem do rolo. Cada um é pintado numa folha de
 * 420 de altura e a largura que der, e quem chama escala para a tela (`cenario.ts`). Parado, como os outros: um bitmap só.
 */
export interface FolhaDeBolinhas {
  w: number;
  h: number;
  /** Uma bolinha: `cor` 0 = a tinta, 1 = o destaque, 2 = a segunda cor do tema. */
  p: (x: number, y: number, r: number, cor?: number, forca?: number) => void;
}
type Cena = (d: FolhaDeBolinhas) => void;
export const ALTURA_DA_FOLHA = 420;

const TAU = Math.PI * 2;
const GIRO = 2.39996; /* o ângulo do girassol: enche um disco por igual */
const acaso = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const entre = (a: number, b: number, k: number) => a + (b - a) * k;
function risco(d: FolhaDeBolinhas, a: number[], b: number[], r: number, cor = 0, f = 1, passo = 5) {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / passo));
  for (let i = 0; i <= n; i++) d.p(entre(a[0], b[0], i / n), entre(a[1], b[1], i / n), r, cor, f);
}
function roda(d: FolhaDeBolinhas, x: number, y: number, R: number, r: number, cor = 0, f = 1, passo = 6) {
  const n = Math.max(6, Math.round((R * TAU) / passo));
  for (let i = 0; i < n; i++) d.p(x + Math.cos((i / n) * TAU) * R, y + Math.sin((i / n) * TAU) * R, r, cor, f);
}
function disco(d: FolhaDeBolinhas, x: number, y: number, R: number, r: number, cor = 0, f = 1, passo = 4.8) {
  const n = Math.round((R / passo) ** 2 * 2.6);
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n) * R;
    d.p(x + Math.cos(i * GIRO) * q, y + Math.sin(i * GIRO) * q, r, cor, f);
  }
}

/* O sol talhado em xilogravura e o mandacaru. */
const cordel: Cena = (d) => {
  const X = d.w * 0.74;
  const Y = d.h * 0.4;
  disco(d, X, Y, 58, 2.2, 1, 0.9, 6);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const ate = i % 2 ? 118 : 156;
    for (let r = 70; r < ate; r += 6)
      d.p(X + Math.cos(a) * r, Y + Math.sin(a) * r, 3.7 * (1 - (r - 70) / (ate - 56)), 1);
  }
  for (let k = 0; k < 5; k++)
    for (let x = 0; x < d.w; x += 7)
      d.p(x, d.h * (0.8 + k * 0.046) + Math.sin(x * 0.012 + k * 1.9) * 11, 1.6 + ((Math.floor(x / 7) + k) % 3) * 0.7);
  const tronco = (x: number, y: number, alto: number, largo: number) => {
    for (let j = 0; j < alto; j += 5.5)
      for (let i = -largo; i <= largo; i++) if ((i + Math.round(j / 5.5)) % 2) d.p(x + i * 4.6, y - j, 2.5);
  };
  for (const [q, z] of [
    [0.9, 1],
    [0.53, 0.66],
  ]) {
    const x = d.w * q;
    const pe = d.h * 0.9;
    tronco(x, pe, 170 * z, 3);
    tronco(x - 44 * z, pe - 64 * z, 66 * z, 2);
    tronco(x + 45 * z, pe - 88 * z, 60 * z, 2);
    risco(d, [x - 44 * z, pe - 64 * z], [x, pe - 64 * z], 2.6);
    risco(d, [x, pe - 88 * z], [x + 45 * z, pe - 88 * z], 2.6);
  }
};

/* A lousa: as ondas da pronúncia, os compassos e o pó no pé. */
const giz: Cena = (d) => {
  for (let l = 0; l < 3; l++)
    for (let x = d.w * 0.42; x < d.w * 0.97; x += 4.4) {
      const i = Math.floor(x) + l * 999;
      const q = (x - d.w * 0.42) / (d.w * 0.55);
      d.p(
        x + (acaso(i) - 0.5) * 1.4,
        d.h * (0.3 + l * 0.15) + Math.sin(q * (13 + l * 6)) * 24 * Math.sin(q * Math.PI),
        0.9 + acaso(i + 3) * 1.3,
        l === 1 ? 1 : 0,
        0.45 + 0.55 * acaso(i + 8),
      );
    }
  const X = d.w * 0.82;
  for (const R of [64, 92]) roda(d, X, d.h * 0.42, R, 1.3, 2, 0.7, 5);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    risco(
      d,
      [X + Math.cos(a) * 92, d.h * 0.42 + Math.sin(a) * 92],
      [X + Math.cos(a) * 102, d.h * 0.42 + Math.sin(a) * 102],
      1.2,
      2,
      0.7,
    );
  }
  for (let i = 0; i < d.w * 0.9; i++) {
    const fundo = acaso(i + 40) ** 2.4;
    d.p(acaso(i) * d.w, d.h * (0.97 - fundo * 0.3), 0.7 + acaso(i + 9), 0, 0.75 * (1 - fundo));
  }
  for (let y = 0; y < 3; y++) for (let x = 0; x < d.w; x += 5) d.p(x, d.h * 0.975 + y * 4, 1.6, 0, 0.8);
};

/* Três distâncias de pinheiros, e a neve em três tamanhos. */
const neve: Cena = (d) => {
  for (let k = 0; k < Math.ceil(d.w / 46); k++) {
    const x = k * 46 + acaso(k) * 24;
    const alto = 70 + acaso(k + 7) * 96;
    const pe = d.h * 0.87;
    for (let j = 0; j < alto; j += 6) {
      const meia = (j / alto) * alto * 0.3 * (0.7 + (0.3 * (Math.floor(j / 6) % 3)) / 2);
      for (let i = -meia; i <= meia; i += 6) d.p(x + i, pe - alto + j, 1.7, k % 4 === 1 ? 1 : 0, 0.7);
    }
  }
  for (let i = 0; i < d.w * 0.34; i++) {
    const z = 1 + (i % 3);
    d.p(acaso(i + 900) * d.w, acaso(i) * d.h * 0.86, 0.7 + z * 0.75, i % 5 ? 0 : 1, 0.3 + z * 0.2);
  }
  for (let k = 0; k < 6; k++)
    for (let x = 0; x < d.w; x += 6)
      d.p(x + k * 2, d.h * 0.88 + k * 9 + Math.sin(x * 0.014 + k) * 6, 2.2, 0, 0.9 - k * 0.08);
};

/* As dunas penteadas pelo vento e os grãos que saem da crista. */
const areia: Cena = (d) => {
  for (let k = 0; k < 4; k++) {
    const crista = (x: number) =>
      d.h * (0.52 + k * 0.13) + Math.sin(x * 0.0072 + k * 2.2) * 34 + Math.sin(x * 0.019 + k) * 9;
    for (let l = 0; l < 7; l++)
      for (let x = (l % 2) * 3.5; x < d.w; x += 7)
        d.p(
          x,
          crista(x) + l * 8 + Math.sin(x * 0.09 + l) * 1.6,
          1.8 - l * 0.15,
          0,
          (0.95 - l * 0.1) * (0.5 + k * 0.16),
        );
    for (let i = 0; i < d.w * 0.09; i++) {
      const x = acaso(i * 3 + k) * d.w;
      d.p(x, crista(x) - 5 - acaso(i + 7) ** 2 * 34, 1.5, 1, 0.9 * (1 - acaso(i + 7)));
    }
  }
  disco(d, d.w * 0.8, d.h * 0.22, 42, 2, 1, 0.9, 6);
};

/* O disco com o brilho parado em cima, o selo e o braço da agulha. */
const vinil: Cena = (d) => {
  const X = d.w * 0.76;
  const Y = d.h * 0.6;
  const R = d.h * 0.52;
  for (let r = R * 0.34; r < R; r += 6.4) {
    const n = Math.round(r * 0.92);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + r;
      const luz = Math.exp(-((Math.sin(a - 0.8) / 0.24) ** 2));
      d.p(X + Math.cos(a) * r, Y + Math.sin(a) * r, 1.1 + luz * 1.4, 0, 0.42 + luz * 0.58);
    }
  }
  for (let r = 7; r < R * 0.29; r += 6) roda(d, X, Y, r, 2, 1, 0.9, 6);
  const [bx, by] = [X - R * 1.12, Y - R * 0.9];
  risco(d, [bx, by], [bx + 8, Y + R * 0.1], 2.8, 0, 1, 7);
  risco(d, [bx + 8, Y + R * 0.1], [X - R * 0.7, Y + R * 0.42], 2.8, 0, 1, 7);
  disco(d, bx, by, 15, 2.2, 0, 1, 5);
  disco(d, X - R * 0.7, Y + R * 0.42, 8, 2.2, 1, 1, 5);
};

/* O mato alto e as luzes, cada uma num brilho. */
const vagalume: Cena = (d) => {
  for (let i = 0; i < d.w / 5; i++) {
    const x = i * 5;
    const alto = 44 + acaso(i) * 120;
    const tomba = (acaso(i + 3) - 0.5) * 52;
    for (let j = 0; j < alto; j += 5.5) d.p(x + tomba * (j / alto) ** 2, d.h - j, 2 * (1 - (j / alto) * 0.6), 0, 0.75);
  }
  for (let i = 0; i < d.w * 0.05; i++) {
    const x = d.w * acaso(i);
    const y = d.h * (0.08 + acaso(i + 60) * 0.72);
    const luz = acaso(i + 20);
    for (let k = 1; k <= 3; k++) d.p(x, y, k * 6 * luz, 1, 0.24 * luz);
    d.p(x, y, 1.4 + 2.6 * luz, 1, 0.5 + 0.5 * luz);
  }
};

/* A revoada de tsurus de papel. */
const origami: Cena = (d) => {
  const n = Math.max(4, Math.round(d.w / 105));
  for (let k = 0; k < n; k++) {
    const z = 0.9 + acaso(k + 3) * 1.1;
    const x = d.w * ((k + 0.5) / n);
    const y = d.h * (0.2 + ((k * 0.618) % 1) * 0.66);
    const bate = -0.1 + acaso(k + 11) * 1.1;
    const dobra = (a: number[], b: number[], c: number[], cor: number, f = 1) => {
      const m = Math.max(
        1,
        Math.round((Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - a[0], c[1] - a[1])) * z) / 5),
      );
      for (let i = 0; i <= m; i++)
        for (let j = 0; j <= m - i; j++)
          d.p(
            x + z * (a[0] + ((b[0] - a[0]) * i + (c[0] - a[0]) * j) / m),
            y + z * (a[1] + ((b[1] - a[1]) * i + (c[1] - a[1]) * j) / m),
            1.6,
            cor,
            f,
          );
    };
    const cor = k % 3 === 2 ? 2 : 1;
    dobra([-7, -1], [13, -1], [9, -8 - 38 * bate], cor, 0.5);
    dobra([-18, -1], [18, -1], [0, 12], 0);
    dobra([12, 2], [18, -1], [33, -25], 0);
    dobra([33, -25], [31, -20], [42, -17], cor);
    dobra([-12, 2], [-18, -1], [-38, -22], 0);
    dobra([-11, 0], [10, 0], [-6, -10 - 42 * bate], cor);
  }
};

/* A contagem do rolo, com os furos da película dos dois lados. */
const cinema: Cena = (d) => {
  const X = d.w * 0.76;
  const Y = d.h * 0.52;
  for (const R of [142, 160]) roda(d, X, Y, R, 1.9, 0, 0.9, 7);
  const giro = TAU * 0.64;
  for (let r = 9; r < 136; r += 9) {
    const n = Math.round((giro * r) / 9);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i * 9) / r;
      d.p(X + Math.cos(a) * r, Y + Math.sin(a) * r, 1.5, 0, 0.5);
    }
    d.p(X + Math.cos(giro - Math.PI / 2) * r, Y + Math.sin(giro - Math.PI / 2) * r, 2.6, 1);
  }
  risco(d, [X - 184, Y], [X + 184, Y], 1.2, 0, 0.6, 7);
  risco(d, [X, Y - 184], [X, Y + 184], 1.2, 0, 0.6, 7);
  for (const x of [4, d.w - 4])
    for (let y = 14; y < d.h; y += 34)
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) d.p(x + a * 6, y + b * 5.4, 2.4, 0, 0.9);
};

export const CENARIOS_EM_BOLINHAS: Readonly<Record<string, Cena>> = {
  cordel,
  giz,
  neve,
  areia,
  vinil,
  vagalume,
  origami,
  cinema,
};
