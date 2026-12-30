import { acaso, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Folha } from '../tipos';

/**
 * ÁGUA: o fundo do mar, em seis planos: algas desfocadas de quem olha, o recife das pontas, a areia, o cardume, a encosta e o azul.
 * Tudo se comunica pela LUZ: a onda da superfície entorta os fachos, e onde o facho bate acende a areia (as cáusticas), a pedra e o
 * peixe que passa. O cardume abre a alga quando cruza com ela e dá a volta em quem está no meio. O som é a onda: corre pela
 * superfície e solta bolhas do fundo. De vez em quando, muito ao longe, uma baleia; depois, uma arraia. A hora muda devagar: dia
 * claro, fim de tarde com a luz deitada, noite de plâncton aceso.
 */

/* ── os desenhos fixos, guardados por tamanho: a mesma folha dá sempre o mesmo desenho ── */
const moldes = new Map<string, Float32Array>();
function molde(chave: string, faz: () => number[]) {
  let m = moldes.get(chave);
  if (!m) {
    if (moldes.size > 60) moldes.clear();
    moldes.set(chave, (m = Float32Array.from(faz())));
  }
  return m;
}
/** Quanto de tinta vale uma luz: no claro o papel é a luz, e quem pinta é a sombra. */
const tinta = (f: Folha, luz: number) => (f.claro ? 1 - luz * 0.82 : luz);

/* ── a hora ── */
const DIA = 168;
const hora = (f: Folha) => {
  const v = f.t % DIA;
  const noite = liso((v - 96) / 16) * (1 - liso((v - 144) / 18));
  const tarde = liso((v - 48) / 14) * (1 - liso((v - 88) / 16));
  return { noite, tarde, sol: 1 - noite * 0.78 - tarde * 0.12 };
};

/** A troca de tela, sem tranco: sobe do zero, passa e volta ao zero. */
const golpe = (f: Folha) => Math.sin(Math.PI * f.troca);

/* ── a superfície e os fachos ── */
/** O som corre pela superfície, do meio para as pontas; a troca de tela é uma onda também. */
const sopro = (f: Folha, x: number) => f.eco(Math.abs(x - f.lugar.x) / (700 * f.u)) + golpe(f) * 0.4;
/** A altura da onda neste ponto, em unidades: a mesma conta move a superfície e entorta o facho. */
const onda = (f: Folha, x: number, k: number) =>
  Math.sin((x / f.u) * 0.0085 + f.t * 0.75 + k * 0.7) * 5 +
  Math.sin((x / f.u) * 0.021 - f.t * 1.05 + k * 1.3) * 2.4 +
  Math.sin((x / f.u) * 0.032 - f.t * 4.5 + k * 0.6) * sopro(f, x) * 22;
/** De que ponto da superfície vem a luz que chega aqui. */
const origem = (f: Folha, x: number, y: number) => x + (y - f.topo) * (0.3 + hora(f).tarde * 0.45);
const facho = (f: Folha, s: number) => {
  const X = s / f.u;
  const v =
    Math.sin(X * 0.0102 + f.t * 0.1) +
    0.8 * Math.sin(X * 0.0235 - f.t * 0.16 + 1) +
    0.5 * Math.sin(X * 0.051 + f.t * 0.24) +
    onda(f, s, 0) * 0.035;
  return liso((v - 0.1) / 1.5);
};
/** Os fachos deste quadro, um número a cada 8 px da superfície. */
const PASSO = 8;
const fachos = (f: Folha) => {
  const n = Math.ceil((f.w * 1.1 + f.h) / PASSO) + 2;
  const { sol } = hora(f);
  const inclina = 0.3 + hora(f).tarde * 0.45;
  const l = Float32Array.from({ length: n }, (_, i) => facho(f, i * PASSO) * sol);
  return (x: number, y: number) => l[Math.max(0, Math.min(n - 1, Math.round((x + (y - f.topo) * inclina) / PASSO)))];
};
type Luz = ReturnType<typeof fachos>;

/* ── a areia ── */
const horizonte = (f: Folha) => f.chao - 30 * f.u;
const FUNDURA = 96;
const escala = (d: number) => 0.22 + (d / FUNDURA) * 0.78;
const relevo = (X: number, Z: number) => Math.sin(X * 0.0062 + Z * 1.4 + 0.6) + 0.45 * Math.sin(X * 0.015 - Z * 2);
const areia = (f: Folha, x: number, d = 30) => {
  const s = escala(d);
  return horizonte(f) + (d - relevo((x - f.w / 2) / (f.u * s), 1 / s) * 6 * s) * f.u;
};
/** x, y, X e Z do mundo, a luz da ondinha da areia, e a fundura. */
const fundoDeAreia = (meia: number) =>
  molde(`a${meia}`, () => {
    const m: number[] = [];
    for (let d = 0, k = 0; d < FUNDURA; d += 2.4 + d * 0.055, k++) {
      const s = escala(d);
      const Z = 1 / s;
      const passo = 4.9 + d * 0.034;
      for (let x = -meia - 30 + (k % 2) * passo * 0.5; x < meia + 30; x += passo) {
        const X = x / s;
        const risca = Math.sin(Z * 26 + Math.sin(X * 0.02) * 1.6 + X * 0.012);
        const ladeira = relevo(X + 16, Z) - relevo(X, Z);
        m.push(x, d - relevo(X, Z) * 6 * s - risca * 0.7 * s, X, Z, lim(0.3 + risca * 0.16 + ladeira * 1.3, 0.05), d);
      }
    }
    return m;
  });

/* ── o recife das pontas ── */
/** Fração da largura, fundura, raio, achatado. */
const PEDRAS = [
  [0.03, 58, 66, 0.8],
  [0.115, 34, 34, 0.74],
  [0.175, 20, 17, 0.7],
  [0.965, 54, 78, 0.86],
  [0.875, 36, 40, 0.8],
  [0.815, 18, 20, 0.66],
] as const;
const pedras = (f: Folha) =>
  PEDRAS.map(([q, d, R, chata], i) => {
    const x = q * f.w - f.olhar * (3 + d * 0.3) * f.u;
    return { x, y: areia(f, x, d) + 3 * f.u, R: R * (f.w / f.u < 700 ? 0.6 : 1), chata, i };
  });
/** Uma pedra redonda e gasta: a luz vem de cima, os buracos ficam no escuro. */
const pedraria = (R: number, chata: number, i: number) =>
  molde(`r${R}|${i}`, () => {
    const m: number[] = [];
    const passo = R > 40 ? 4.3 : 3.6;
    for (let y = -R * chata * 1.16, j = 0; y < R * 0.3; y += passo * 0.88, j++)
      for (let x = -R * 1.35 + (j % 2) * passo * 0.5; x < R * 1.35; x += passo) {
        const a = Math.atan2(y / chata, x / 1.25);
        const beira = 1 + 0.09 * Math.sin(a * 3 + i * 2) + 0.06 * Math.sin(a * 7 + i);
        const q = Math.hypot(y / chata, x / 1.25) / R / beira;
        if (q > 1) continue;
        const oco = Math.sin(x * 0.19 + i) * Math.sin(y * 0.24 - x * 0.06 + i * 2);
        const luz = lim(
          0.12 - (y / R / chata) * 0.78 * Math.sqrt(1.05 - Math.min(1, (x / R / 1.35) ** 2)) + oco * 0.26,
          0.04,
        );
        m.push(x, y, luz, oco > 0.5 ? 1 : 0);
      }
    return m;
  });
/** Um leque de coral: galhos que se abrem, mais finos na ponta. x, y, grossura e quanto a corrente leva. */
const leque = (n: number, i: number) =>
  molde(`l${n}|${i}`, () => {
    const m: number[] = [];
    const galho = (x: number, y: number, a: number, l: number, nivel: number) => {
      const X = x + Math.cos(a) * l;
      const Y = y + Math.sin(a) * l;
      for (let k = 0; k < l; k += 3.1) m.push(mist(x, X, k / l), mist(y, Y, k / l), nivel, -y / n);
      if (!nivel) return;
      const s = acaso(m.length + i * 17);
      galho(X, Y, a - 0.42 - s * 0.16, l * (0.68 + s * 0.16), nivel - 1);
      galho(X, Y, a + 0.36 + s * 0.2, l * (0.74 + s * 0.12), nivel - 1);
      if (nivel === 3) galho(X, Y, a - 0.02, l * 0.7, nivel - 1);
    };
    galho(0, 0, -Math.PI / 2 + (acaso(i) - 0.5) * 0.4, n * 0.3, 4);
    return m;
  });

/* ── o cardume ── */
const VOLTA = 0.15;
/** O caminho do cardume: um oito deitado, largo, que dá a volta em quem estiver no meio e foge de onde a pessoa aponta. */
const caminho = (f: Folha, t: number) => {
  const a = t * VOLTA + 3.75;
  const meio = f.topo + (f.chao - f.topo) * 0.53;
  return [
    f.lugar.x + Math.cos(a) * f.w * mist(0.27, 0.35, f.ocupado) - f.olhar * 24 * f.u,
    meio + Math.sin(a * 2 + 0.6) * (f.chao - f.topo) * 0.15 + Math.sin(a * 5) * 6 * f.u,
  ] as const;
};

/* a corrente e o cardume empurram a planta; `q` é a altura nela, de 0 a 1 */
const correnteza = (f: Folha, x: number, i: number, q: number, cx: number, vai: number) => {
  const perto = 1 / (1 + ((x - cx) / (70 * f.u)) ** 2);
  return (
    (Math.sin(f.t * 0.62 + i + q * 2.8) * 13 +
      Math.sin(i * 7) * 16 +
      vai * perto * 26 +
      sopro(f, x) * Math.sin(f.t * 5 - q * 5) * 9) *
    q ** 1.3 *
    f.u
  );
};
function alga(
  f: Folha,
  luz: Luz,
  x: number,
  pe: number,
  alto: number,
  i: number,
  forca: number,
  cx: number,
  vai: number,
) {
  const { u } = f;
  for (let y = 0, k = 0; y < alto; y += 4, k++) {
    const q = y / alto;
    const X = x + correnteza(f, x, i, q, cx, vai);
    const Y = pe - y * u;
    const b = lim(0.34 + q * 0.3 + luz(X, Y) * 0.6);
    f.p(X, Y, (1.5 - q * 0.6) * u, 1, forca * b);
    if (k % 3 !== 1 || q > 0.95) continue;
    /* a folha comprida: nasce no talo, abre e cai na direção da corrente */
    const lado = k % 2 ? 1 : -1;
    const n = 7;
    const longa = (17 + 12 * Math.sin(q * Math.PI)) * u;
    const cai = Math.sin(f.t * 0.7 + i + k) * 0.18;
    for (let j = 1; j <= n; j++) {
      const v = j / n;
      const FX = X + lado * longa * v;
      const FY = Y - longa * (0.62 * v - (0.75 + cai) * v * v);
      const larga = Math.sin(v * Math.PI) * 1.9 * u;
      f.p(FX, FY - larga, (1.25 - v * 0.4) * u, 1, forca * b * 0.95);
      if (j > 1 && j < n) f.p(FX - lado * u, FY + larga, (1.05 - v * 0.35) * u, 1, forca * b * 0.55);
    }
  }
}

/** Um corpo de peixe em gota, em retícula: x (1 = focinho), y, e se é lombo. `n` fileiras. */
const corpo = (n: number) =>
  molde(`f${n}`, () => {
    const m: number[] = [];
    const passo = 2 / n;
    for (let a = -1, c = 0; a <= 1; a += passo, c++) {
      const v = (a + 1) / 2;
      const meia = (n > 8 ? 0.4 : 0.3) * Math.sin(Math.PI * v ** 0.8) ** 0.85;
      for (let y = -meia + (c % 2) * passo * 0.3; y <= meia; y += passo * 0.92) m.push(a, y, y / (meia + 0.01));
    }
    /* o rabo, em leque */
    for (let k = 1; k * passo < 0.62; k++)
      for (let j = -k; j <= k; j += 2) m.push(-1 - k * passo * 0.8, (j / k) * k * passo * 0.62, 2);
    return m;
  });

function peixe(
  f: Folha,
  luz: Luz,
  o: { x: number; y: number; l: number; vira: number; i: number; n: number; forca: number; raia?: boolean },
) {
  const { u } = f;
  const m = corpo(o.n);
  const grao = (o.l / o.n) * 0.9;
  const clara = luz(o.x, o.y);
  for (let i = 0; i < m.length; i += 3) {
    const a = m[i];
    const y = m[i + 1];
    const lombo = m[i + 2];
    const bate = a < 0.2 ? Math.sin(f.t * (o.raia ? 3 : 6) + o.i * 2 + a * 2.2) * 0.13 * (0.2 - a) : 0;
    /* a barriga é de prata: pisca quando o peixe cruza um facho */
    const b = lim(lombo === 2 ? 0.5 : 0.42 + lombo * 0.24 + clara * 0.5);
    const listra = o.raia && lombo < 2 && Math.sin(a * 7.5 + 1.1) > 0.35;
    if (o.raia && a > 0.6 && a < 0.6 + 2 / o.n && Math.abs(y + 0.08) < 1.2 / o.n) continue;
    const t = tinta(f, b);
    f.p(
      o.x + a * o.vira * o.l * u,
      o.y + (y + bate) * o.l * u,
      grao * (0.62 + 0.4 * t) * u,
      listra || (!o.raia && o.i % 5 === 0) || lombo < -0.55 ? 1 : 0,
      o.forca * (0.34 + 0.66 * t),
    );
  }
  if (!o.raia) return;
  /* as nadadeiras de cima e de baixo, moles */
  for (const de of [-1, 1])
    for (let k = 0; k < 10; k++)
      for (let j = 1; j < 4; j++) {
        const a = 0.35 - k * 0.1 - j * 0.05;
        const v = (a + 1) / 2;
        const y = 0.4 * Math.sin(Math.PI * v ** 0.8) ** 0.85 + j * 0.055 * Math.sin((k / 9) * Math.PI);
        const mole = Math.sin(f.t * 2.4 + k * 0.6 + o.i) * 0.02 * j;
        f.p(
          o.x + a * o.vira * o.l * u,
          o.y + de * (y + mole) * o.l * u,
          grao * 0.6 * u,
          1,
          o.forca * (0.75 - j * 0.14),
        );
      }
}

/* ── quem passa ao fundo: um a cada 39 segundos, ora a baleia, ora a arraia ── */
const RONDA = 78;
function baleia(f: Folha, luz: Luz) {
  const v = (f.t + 4) % RONDA;
  const q = v / 32;
  if (q > 1) return;
  const { u } = f;
  const L = Math.min(400, (f.w / u) * 0.5);
  const some = liso(q * 7) * liso((1 - q) * 7) * (1 - f.ocupado * 0.5) * (f.claro ? 0.62 : 0.72);
  const x0 = mist(-0.12, 1.2, q) * f.w - f.olhar * 2 * u;
  const y0 = f.topo + (f.chao - f.topo) * (0.42 - Math.sin(q * 3) * 0.05);
  const passo = 5.2;
  for (let a = 0, c = 0; a < L; a += passo, c++) {
    const k = a / L; /* 0 = focinho, 1 = cauda */
    const dorso = 0.088 * L * Math.sin(Math.PI * Math.min(1, k * 0.94 + 0.05) ** 0.62) ** 0.8;
    const ventre =
      0.1 * L * Math.max(0, Math.sin(Math.PI * Math.min(1, k * 1.12 + 0.03) ** 0.66)) ** 0.75 + (k > 0.8 ? 2 : 0);
    const nada = Math.sin(f.t * 0.75 - k * 2.6) * 13 * k * k;
    const testa = Math.sqrt(Math.min(1, k / 0.1 + 0.02));
    const X = x0 - a * u;
    for (let y = -dorso + (c % 2) * passo * 0.5; y <= ventre; y += passo) {
      if (y < -dorso * testa || y > ventre * testa) continue;
      const Y = y0 + (y + nada) * u;
      const alto = lim((ventre - y) / (dorso + ventre));
      /* as pregas da garganta, claras, e o lombo que pega o facho */
      const prega = y > ventre * 0.28 && k > 0.06 && k < 0.46 ? (Math.round(y / passo) % 2 ? 0.42 : 0.1) : 0;
      const b = 0.2 + alto ** 2 * 0.36 + prega + luz(X, Y) * 0.42;
      f.p(X, Y, (0.8 + b * 0.75) * u, prega > 0.2 ? 0 : 1, some * lim(b));
    }
  }
  /* a nadadeira, que rema devagar, e a cauda deitada */
  const rema = Math.sin(f.t * 0.6) * 0.3;
  for (let j = 0; j < 18; j++) {
    const v2 = j / 17;
    const larga = 15 * Math.sin(Math.PI * (0.2 + v2 * 0.78)) ** 0.8;
    for (let i = 0; i <= larga; i += 4.6) {
      const X = -L * 0.27 - v2 ** 1.2 * 58 - i;
      const Y = L * 0.075 + v2 * (40 + rema * 30) - v2 * v2 * 14 + i * 0.25;
      f.p(x0 + X * u, y0 + Y * u, 1.05 * u, i < 4 ? 0 : 1, some * (0.72 - v2 * 0.2));
    }
  }
  const bate = Math.sin(f.t * 0.75 - 2.6);
  for (const de of [-1, 1])
    for (let j = 0; j < 13; j++)
      for (let i = 0; i < 4; i++) {
        const v2 = j / 12;
        const X = -L - v2 * 21 - i * 4.2 * (1 - v2 * 0.7) + 12;
        const Y = bate * 13 + de * v2 ** 1.3 * 15 - bate * v2 * 8 * de;
        f.p(x0 + X * u, y0 + Y * u, 1.1 * u, 1, some * (0.72 - v2 * 0.2));
      }
}
function arraia(f: Folha, luz: Luz) {
  const v = (f.t + 4 - 41 + RONDA) % RONDA;
  const q = v / 24;
  if (q > 1) return;
  const { u } = f;
  const R = 74;
  const some = liso(q * 6) * liso((1 - q) * 6) * (1 - f.ocupado * 0.4) * 0.86;
  const x0 = mist(1.1, -0.1, q) * f.w - f.olhar * 6 * u;
  const y0 = f.topo + (f.chao - f.topo) * (0.62 - q * 0.2) + Math.sin(f.t * 0.7) * 6 * u;
  for (let s = -1; s <= 1; s += 0.064) {
    const m = Math.abs(s);
    /* a asa bate da raiz para a ponta */
    const asa = Math.sin(f.t * 1.5 - m * 1.5) * m ** 1.4 * 15;
    const corda = (1 - m) ** 0.72 * 48 + 3;
    for (let c = 0; c < corda; c += 4.4) {
      const X = (c - corda * 0.42 + m * 17) * 1.15;
      const Y = s * R * 0.46 + asa * (s < 0 ? 1 : 0.8) - X * 0.12;
      const b = 0.34 + 0.3 * (s < 0 ? m : 1 - m) + (c < 4.4 ? 0.3 : 0) + luz(x0 + X * u, y0 + Y * u) * 0.4;
      f.p(x0 + X * u, y0 + Y * u, (0.85 + b * 0.5) * u, c < 4.4 || m < 0.1 ? 0 : 1, some * lim(b));
    }
  }
  for (let j = 0; j < 26; j++)
    f.p(
      x0 + (28 + j * 3.6) * u,
      y0 + (Math.sin(f.t * 1.5 - j * 0.16) * j * 0.3 - 4) * u,
      (1.2 - j * 0.03) * u,
      1,
      some * (0.8 - j * 0.02),
    );
}

/** A água-viva: a cúpula que pulsa, a luz dentro, e os fios que vêm atrás. */
function aguaViva(f: Folha, i: number, noite: number) {
  const { u } = f;
  const [qx, qy, R] = [
    [0.285, 0.4, 19],
    [0.7, 0.34, 25],
    [0.61, 0.66, 13],
  ][i];
  const pulso = Math.sin(f.t * 1.15 + i * 2);
  const x0 = qx * f.w + Math.sin(f.t * 0.09 + i * 3) * 46 * u - f.olhar * (4 + R * 0.3) * u;
  const y0 = mist(f.topo, f.chao, qy) + Math.sin(f.t * 0.13 + i) * 26 * u - pulso * 3 * u;
  const r = R * (1 + pulso * 0.1);
  const alto = R * (0.86 - pulso * 0.1);
  const forca = (0.62 + noite * 0.38) * (0.55 + R / 55) * (1 - f.ocupado * 0.35);
  f.luz(x0, y0 - alto * 0.3 * u, r * 2.5 * u, 2, (f.claro ? 0.1 : 0.13) + noite * 0.16);
  for (let a = 0, c = 0; a <= 1.0001; a += 0.14, c++) {
    const n = Math.max(1, Math.round(r * Math.cos((a * Math.PI) / 2) * 0.72));
    for (let k = -n; k <= n; k++) {
      const v = k / n;
      const beira = Math.abs(v) > 0.86 || c < 1 ? 1 : 0;
      const X = Math.sin((v * Math.PI) / 2) * r * Math.cos((a * Math.PI) / 2);
      const Y = -Math.sin((a * Math.PI) / 2) * alto + (c < 1 ? Math.abs(Math.sin(v * 9)) * 2.2 : 0);
      f.p(x0 + X * u, y0 + Y * u, (beira ? 1.25 : 0.9) * u, beira ? 0 : 2, forca * (beira ? 0.85 : 0.3 + a * 0.4));
    }
  }
  for (let k = -3; k <= 3; k++) {
    const longo = R * (1.7 + acaso(k + i * 9) * 1.5);
    for (let y = 2; y < longo; y += 3.4) {
      const q = y / longo;
      const X = (k / 3.4) * r * (0.8 - q * 0.25) + Math.sin(f.t * 1.15 + i * 2 - y * 0.075 + k) * 5.5 * q;
      f.p(x0 + X * u, y0 + y * u, (1.05 - q * 0.45) * u, k % 2 ? 2 : 0, forca * 0.72 * (1 - q));
    }
  }
}

const cena: CenaViva = {
  chao(f) {
    const { u, w } = f;
    const luz = fachos(f);
    const { noite, tarde } = hora(f);
    const m = fundoDeAreia(Math.round(w / 2 / u / 10) * 10 + 20);
    const y0 = horizonte(f);
    const ps = pedras(f);
    const T = f.t;
    for (let i = 0; i < m.length; i += 6) {
      const d = m[i + 5];
      const s = escala(d);
      const x = w / 2 + m[i] * u - f.olhar * d * 0.3 * u;
      if (x < -4 || x > w + 4) continue;
      const y = y0 + m[i + 1] * u;
      let cala = 1;
      for (const p of ps) {
        const dx = Math.abs(x - p.x) / (p.R * u);
        if (dx > 1.75) continue;
        const dy = (y - p.y) / (p.R * u);
        if (dx < 1.2 && dy < 0.24 - dx * dx * 0.2) cala = 0.06;
        else if (dy > -0.2 && dy < 0.62) cala = Math.min(cala, 0.4 + dx * 0.34);
      }
      /* as cáusticas: a rede de luz que a onda desenha na areia, só onde o facho chega */
      const X = m[i + 2];
      const Z = m[i + 3];
      const v =
        Math.sin(X * 0.034 + Math.sin(Z * 7 + T * 0.5) * 1.5 + T * 0.33) +
        Math.sin(X * 0.021 - Z * 12 + T * 0.45 + Math.sin(X * 0.013) * 2);
      const rede = Math.max(0, 1 - Math.abs(v) * 1.5) ** 1.4;
      const bate = luz(x, y);
      const caustica = rede * (0.14 + bate * 1.05) * (1 - noite * 0.6);
      const b = f.claro
        ? 0.2 + (1 - m[i + 4]) * 0.2 + caustica * 0.62
        : m[i + 4] * (0.7 + bate * 0.7) * (1 - noite * 0.3) + caustica * 0.8;
      f.p(
        x,
        y + onda(f, x, 2) * 0.03 * s * u,
        (0.7 + 0.36 * s + Math.min(1, b) * 0.6) * u,
        caustica > 0.3 ? (tarde > 0.6 ? 2 : 1) : 0,
        lim(0.09 + b) * cala * (0.6 + 0.4 * Math.min(1, d / 16)),
      );
    }
    for (let x = 0; x < w; x += 4) f.cobre(x, y0 - relevo((x - w / 2) / (u * 0.22), 1 / 0.22) * 1.3 * u);
    /* o que flutua na água: pó fino, e alguns grãos muito perto, fora de foco */
    const n = Math.round((w * 0.13) / u);
    for (let i = 0; i < n; i++) {
      const z = acaso(i + 3);
      const x = (acaso(i + 900) * w + (Math.sin(T * 0.3 + i) * 12 + T * (2 + z * 5)) * u) % w;
      const y = f.topo + ((acaso(i) + T * (0.004 + z * 0.007)) % 1) * (f.chao + 40 * u - f.topo);
      if (i % 13 === 0) f.luz(x, y, (6 + z * 9) * u, i % 2 ? 1 : 0, f.claro ? 0.12 : 0.13);
      else f.p(x, y, (0.55 + z * 0.6) * u, i % 5 ? 0 : 1, 0.16 + luz(x, y) * 0.6);
    }
    /* fios de bolhas: saem das pedras, uma remessa de cada vez, e crescem na subida */
    for (let i = 0; i < 32; i++) {
      const fonte = ps[i % ps.length];
      const v = T * (0.07 + acaso(i + 31) * 0.012) + acaso(i % ps.length) + acaso(i + 77) * 0.34;
      const q = v % 1;
      if (q > 0.98) continue;
      const y = mist(fonte.y - fonte.R * 0.6 * u, f.topo + 34 * u, liso(q * 0.5) * 2);
      if (y < f.topo + 30 * u) continue;
      const x = fonte.x + (Math.sin(q * 17 + i) * (3 + q * 9) + (acaso(i + 12) - 0.5) * 34 + q * 14) * u;
      bolha(f, x, y, (1.2 + acaso(i + 9) * 2.4 + q * 1.8) * u, 0.75 * Math.min(1, q * 12) * Math.min(1, (1 - q) * 5));
    }
  },
  lugar(f) {
    const { u, w } = f;
    const luz = fachos(f);
    const { noite, tarde, sol } = hora(f);
    const alto = f.chao - f.topo;
    const [cx] = caminho(f, f.t - 2.4);
    const vai = Math.sign(cx - caminho(f, f.t - 2.9)[0]);

    /* muito perto e fora de foco: a folha de alga nas duas quinas */
    for (const lado of [0, 1])
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < 12; i++) {
          const q = i / 11;
          const x =
            (lado ? w : 0) +
            (lado ? -1 : 1) * (k * 30 - 8 + Math.sin(q * 3 + f.t * 0.45 + k + lado) * 20 * q) * u -
            f.olhar * 30 * u;
          f.luz(x, f.chao + (50 - q * (250 - k * 90)) * u, (17 - q * 9) * u, 1, (f.claro ? 0.2 : 0.22) * (1 - q * 0.5));
        }

    /* o recife: pedra, leque e alga, nas duas pontas */
    const estreita = w / u < 700;
    const ps = pedras(f);
    for (const p of ps) {
      const m = pedraria(p.R, p.chata, p.i);
      for (let i = 0; i < m.length; i += 4) {
        const X = p.x + m[i] * u;
        const Y = p.y + m[i + 1] * u;
        const t = tinta(f, lim(m[i + 2] * (0.62 + sol * 0.2) + luz(X, Y) * 0.42 * (m[i + 2] + 0.2)));
        f.p(
          X,
          Y,
          (0.7 + 0.9 * t) * u,
          m[i + 3] || m[i + 2] < 0.24 ? 1 : 0,
          (0.1 + 0.86 * t) * (1 - liso((m[i + 1] / p.R + 0.24) / 0.5)),
        );
      }
    }
    for (const [i, k, n, desvio] of [
      [0, 1, 74, 4],
      [1, 0, 96, 34],
      [2, 4, 86, -6],
      [3, 3, 104, -52],
      [4, 5, 48, 4],
    ] as const) {
      const p = ps[k];
      const m = leque(n * (estreita ? 0.6 : 1), i);
      const x0 = p.x + desvio * u;
      const y0 = p.y - p.R * p.chata * (Math.abs(desvio) > 30 ? 0.6 : 0.86) * u;
      const empurra = correnteza(f, x0, i + 3, 1, cx, vai) * 0.42;
      for (let j = 0; j < m.length; j += 4) {
        const X = x0 + m[j] * u + empurra * m[j + 3];
        const Y = y0 + m[j + 1] * u;
        const b = 0.45 + 0.13 * (4 - m[j + 2]) * 0.6 + luz(X, Y) * 0.4;
        f.p(X, Y, (0.85 + m[j + 2] * 0.2) * u, i % 2 ? 2 : 1, lim(b) * 0.86);
      }
    }
    for (let i = 0; i < 12; i++) {
      const lado = i % 2;
      const q = Math.floor(i / 2) / 6;
      const x = (lado ? 1 - (0.008 + q * 0.19) : 0.012 + q * 0.18) * w - f.olhar * (14 - q * 7) * u;
      const n = (196 - q * 150) * (0.72 + acaso(i + 40) * 0.5) * (estreita ? 0.62 : 1);
      alga(f, luz, x, areia(f, x, 52 - q * 34) + 3 * u, Math.min(n, (alto / u) * 0.8), i, 0.95 - q * 0.35, cx, vai);
    }

    /* o som solta bolhas da areia */
    for (let i = 0; i < 60; i++) {
      const v = (f.t * (0.24 + acaso(i) * 0.2) + acaso(i + 90)) % 1;
      const forca = f.eco(v * 1.6) + golpe(f) * 0.5;
      if (forca < 0.05) continue;
      const x = f.lugar.x + (acaso(i + 33) - 0.5) * w * 0.66;
      bolha(
        f,
        x + Math.sin(v * 9 + i) * 8 * u,
        mist(areia(f, x), f.topo + 40 * u, v),
        (1.4 + forca * 5 * acaso(i + 8)) * u,
        forca * 1.3 * (1 - v),
      );
    }

    /* o cardume: cada peixe segue o caminho com o seu atraso, e a barriga acende no facho */
    const n = estreita ? 40 : 76;
    for (let i = 0; i < n; i++) {
      const s = acaso(i + 2);
      const atraso = s * 6.4;
      const t = f.t - atraso;
      const [x, y] = caminho(f, t);
      const [xa] = caminho(f, t - 0.4);
      const gordo = 0.4 + Math.sin(s * Math.PI) * 0.75;
      const abre = 1 + f.eco(0.05 + s * 0.3) * 0.9;
      const passo = (x - xa) / (0.4 * VOLTA * w * 0.27);
      peixe(f, luz, {
        x: x + (acaso(i + 60) - 0.5) * 58 * gordo * abre * u,
        y: y + ((acaso(i + 160) - 0.5) * 78 * gordo * abre + Math.sin(f.t * 1.1 + i) * 3) * u,
        l: 6.4 + acaso(i + 260) * 4,
        vira: (passo < 0 ? -1 : 1) * Math.max(0.34, Math.min(1, Math.abs(passo) * 1.5)),
        i,
        n: 6,
        forca: 0.62 + acaso(i + 260) * 0.38,
      });
      /* de noite, o plâncton acende por onde eles passam */
      if (noite > 0.05)
        for (let k = 0; k < 3; k++) {
          const [px, py] = caminho(f, t - 0.8 - k * 0.7);
          const j = i * 3 + k;
          f.p(
            px + (acaso(j + 400) - 0.5) * 90 * u,
            py + (acaso(j + 700) - 0.5) * 96 * u,
            (0.8 + acaso(j) * 0.8) * u,
            2,
            noite * (0.75 - k * 0.2) * (0.6 + 0.4 * Math.sin(f.t * 1.3 + j)),
          );
        }
    }
    /* dois peixes grandes, sem pressa, perto do recife */
    if (!estreita)
      for (let i = 0; i < 2; i++) {
        const a = f.t * 0.085 + i * 2.6 + 0.5;
        const vira = Math.cos(a) * (i ? -1 : 1);
        peixe(f, luz, {
          x: f.lugar.x + (i ? 0.29 : -0.3) * w + Math.sin(a) * 0.085 * w * (i ? -1 : 1) - f.olhar * 9 * u,
          y: mist(f.topo, f.chao, i ? 0.79 : 0.7) + Math.sin(a * 2.7) * 13 * u,
          l: i ? 21 : 26,
          vira: Math.sign(vira) * Math.max(0.3, Math.min(1, Math.abs(vira) * 1.7)),
          i,
          n: 13,
          forca: 0.95,
          raia: true,
        });
      }
    for (let i = 0; i < 3; i++) aguaViva(f, i, noite);

    /* a superfície vista de baixo: um teto de ondas que foge para o fundo */
    for (let k = 0; k < 7; k++) {
      const q = k / 6; /* 0 = longe, 1 = em cima de quem olha */
      const base = f.topo + (56 - 54 * q ** 1.35) * u;
      const passo = (4.2 + q * 2.8) * u;
      for (let x = (k % 2) * passo * 0.5; x < w; x += passo) {
        const o = onda(f, x, k);
        const crista = 0.5 + 0.5 * Math.sin((x / u) * (0.044 - q * 0.02) + f.t * 0.8 + k * 2.1 + o * 0.12);
        const b = (k ? 0.2 : 0.55) + crista ** 2 * 0.62 + luz(x, base) * 0.25;
        f.p(
          x,
          base + o * (0.35 + q * 0.8) * u,
          (0.8 + q * 0.3 + b * 0.5) * u,
          crista > 0.55 && k ? (tarde > 0.5 && k % 2 ? 2 : 1) : 0,
          lim(b) * (1 - noite * 0.45) * 0.92,
        );
      }
    }
    baleia(f, luz);
    arraia(f, luz);
    /* a encosta do fundo, quase só bruma */
    const nx = Math.round(w / (6.8 * u));
    for (let i = 0; i < nx; i++) {
      const x = i * 6.8 * u - f.olhar * 2 * u;
      const longe = Math.abs(x - f.lugar.x) / (w / 2);
      const H = (14 + longe ** 1.6 * 74 + Math.sin(i * 0.11) * 10 + Math.sin(i * 0.31) * 4) * u;
      const y1 = horizonte(f);
      for (let y = (i % 2) * 3; y < H / u; y += 6.6) {
        const Y = y1 - H + y * u;
        if (f.escondido(x, Y)) continue;
        f.p(x, Y, (y < 6 ? 1.05 : 0.85) * u, 1, ((y < 6 ? 0.42 : 0.22) + luz(x, Y) * 0.2) * (1 - ((y * u) / H) * 0.6));
      }
    }
    /* os fachos: o pó da água aceso em linhas tortas, que morrem antes do chão */
    const inclina = 0.3 + tarde * 0.45;
    const desce = alto + 10 * u;
    for (let s = 0, c = 0; s < w + desce * inclina; s += 8.8 * u, c++) {
      const forca = luz(s, f.topo);
      if (forca < 0.05) continue;
      const some = 0.62 + 0.38 * acaso(c);
      for (let y = 50 + ((c * 5) % 9); y < desce / u; y += 9.2) {
        const q = (y * u) / desce;
        const a = forca * (1 - q) ** 0.8 * 0.86 * some;
        if (a > 0.025)
          f.p(s - y * u * inclina, f.topo + y * u, (0.75 + forca * 0.35) * u, tarde > 0.5 && c % 2 ? 2 : 1, a);
      }
    }
    for (let i = 0; i < 6; i++) {
      const s = ((i + 0.5) / 6) * w * 1.1;
      f.luz(s - 80 * u, f.topo + 60 * u, 190 * u, tarde > 0.5 ? 2 : 1, luz(s, f.topo) * (f.claro ? 0.1 : 0.13) + 0.04);
    }
  },
  objetos: {
    emDia: { gravura: 'palavra:515', tamanho: 0.92 } /* o baú aberto */,
    vazio: { gravura: 'palavra:799', tamanho: 0.68 } /* a concha: encoste o ouvido */,
    ouvir: { gravura: 'palavra:10', solto: true, tamanho: 0.96 } /* a baleia, que canta */,
    ler: { gravura: 'palavra:355', solto: true, tamanho: 0.86 } /* a tartaruga, sem pressa */,
    jogar: { gravura: 'palavra:364', solto: true, tamanho: 0.96 } /* o golfinho */,
  },
  /* sobe da areia, como bolha: larga embaixo, um fio de cada vez */
  materia: (f, a, b) => {
    const x = f.lugar.x + (Math.round(a * 7) / 7 - 0.5) * f.w * 0.36 + (b - 0.5) * 22 * f.u;
    return [x, areia(f, x, 40) - b * 30 * f.u];
  },
  tempos: [2.2, 1.5],
  viaja(f, g, mx, my, e, s) {
    const falta = 1 - e;
    if (f.indo > 0) {
      /* sobe como bolha: gorda, em fio, balançando de um lado para o outro, até achar o lugar */
      const balanca = Math.sin(e * 13 + s * TAU + f.t * 2) * falta * (14 + s * 22) * f.u;
      g.x = mist(mx, g.x, liso(e * 1.3 - 0.3)) + balanca;
      g.y = mist(my, g.y, e ** 0.8);
      g.r *= 1 + Math.sin(e * Math.PI) * (s > 0.8 ? 1.6 : 0.3);
      return;
    }
    /* o cardume passa e leva: cada bolinha vira um ponto dele */
    const [x, y] = caminho(f, f.t - s * 6.4 + falta * 1.2);
    const vai = liso(falta);
    g.x = mist(g.x, x + (((s * 37) % 1) - 0.5) * 80 * f.u, vai);
    g.y =
      mist(g.y, y + (((s * 91) % 1) - 0.5) * 80 * f.u, vai) + Math.sin(falta * 7 + s * TAU) * vai * falta * 20 * f.u;
  },
  mexe(f, g, x, y, s, l) {
    /* o facho passa por ele como passa por tudo */
    g.a *= 0.82 + 0.3 * facho(f, origem(f, g.x, g.y)) * hora(f).sol;
    if (g.cor === 1) g.a *= 0.86 + 0.14 * Math.sin(f.t * 1.4 + x * 9);
    /* quem nada, nada: o corpo ondula e sobe e desce devagar */
    if (f.chao - g.y > l * (0.52 - y)) {
      g.y += Math.sin(f.t * 1.1 + x * 3.2) * l * 0.022 + Math.sin(f.t * 0.6) * l * 0.015;
      g.x += Math.sin(f.t * 0.4) * l * 0.03;
    } else g.x += Math.sin(f.t * 0.9 + y * 7) * l * 0.004;
  },
};
export default cena;

function bolha(f: Folha, x: number, y: number, r: number, forca: number) {
  if (r < 2.2 * f.u) return f.p(x, y, r * 0.7, 0, forca);
  const n = Math.max(7, Math.round((r / f.u) * 2.4));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const brilho = 0.45 + 0.55 * Math.max(0, Math.cos(a + 2.2));
    f.p(x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35, 0.8 * f.u, 0, forca * brilho);
  }
}
