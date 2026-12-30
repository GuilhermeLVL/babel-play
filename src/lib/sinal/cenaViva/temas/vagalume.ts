import { acaso, GIRO, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Folha } from '../tipos';

/**
 * VAGA-LUME: a mata à noite, em volta de uma poça. Quase nada se vê, e o que se vê é porque um vaga-lume está perto: a casca, a
 * samambaia, o cogumelo, a coruja no galho. Eles conversam piscando, e de vez em quando um começa e os outros respondem, em onda. Há
 * algo para mostrar? Eles se juntam em volta e é a luz deles que desenha.
 *
 * A noite anda, devagar: a mata funda, o luar que entra entre os troncos e a noite da revoada.
 */
/** Quanto vale agora cada hora da noite (0 a 1): um minuto cada, com a passagem macia. */
const hora = (f: Folha, k: number) => {
  const d = Math.abs(((((f.t / 60 + 0.22 - k) % 3) + 3) % 3) - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const LUAR = 1;
const REVOADA = 2;

const horizonte = (f: Folha) => f.chao - Math.min(66 * f.u, (f.chao - f.topo) * 0.24);
const poca = (f: Folha) => ({
  x: f.lugar.x - 14 * f.u,
  y: f.chao - 14 * f.u,
  a: Math.min(f.w * 0.34, 330 * f.u),
  b: 33 * f.u,
});

/* ── Os vaga-lumes: tudo o mais nesta mata depende deles ── */
interface Luzes {
  n: number;
  x: Float32Array;
  y: Float32Array;
  /** Quanto cada um brilha agora. */
  i: Float32Array;
  /** Um sobre o quadrado do alcance. */
  k: number;
  /** O pouco que se vê sem luz nenhuma perto. */
  base: number;
  luar: number;
}
function acende(f: Folha): Luzes {
  const { u, w, t } = f;
  const [luar, revoada] = [hora(f, LUAR), hora(f, REVOADA)];
  const n = w > 700 * u ? 15 : 8;
  const l: Luzes = {
    n,
    x: new Float32Array(n),
    y: new Float32Array(n),
    i: new Float32Array(n),
    k: 1 / (168 * u) ** 2,
    base: (f.claro ? 0.2 : 0.1) + luar * 0.07,
    luar,
  };
  const hz = horizonte(f);
  /* a conversa: a cada dezenove segundos um pisca forte e a resposta corre a mata */
  const T = t + 5.6;
  const quem = Math.floor(acaso(Math.floor(T / 19) + 2) * n);
  const conversa = T % 19;
  const X0 = ((quem + 0.5) / n) * w;
  for (let i = 0; i < n; i++) {
    const s = acaso(i + 3);
    const x =
      ((i + 0.5) / n) * w + (Math.sin(t * (0.16 + s * 0.12) + i * 2.4) * 58 + Math.sin(t * 0.43 + i * 5) * 15) * u;
    const y =
      mist(f.topo + 34 * u, f.chao - 22 * u, 0.12 + acaso(i + 19) * 0.84) +
      (Math.sin(t * (0.22 + s * 0.15) + i * 1.3) * 30 + Math.cos(t * 0.57 + i) * 8) * u;
    /* com um objeto no meio, os que estão perto dele vêm em volta */
    const vem = f.ocupado * lim(1.5 - Math.abs(x - f.lugar.x) / (w * 0.3));
    const a = t * 0.2 + i * 1.9;
    l.x[i] = mist(x, f.lugar.x + Math.cos(a) * 185 * u, vem * 0.85) - f.olhar * (5 + s * 9) * u;
    l.y[i] = mist(y, mist(f.topo, hz, 0.55) + Math.sin(a * 1.3) * 92 * u, vem * 0.85);
    const pisca = 0.5 + 0.5 * Math.sin(t * (0.5 + s * 0.3) * (1 - revoada * 0.25) + i * 2.1 * (1 - revoada * 0.7));
    const responde = conversa - 0.8 - Math.abs(((i + 0.5) / n) * w - X0) / (330 * u);
    const fala = responde > 0 ? Math.exp(-responde * 0.9) * Math.min(1, responde * 5) : 0;
    const som = f.eco(Math.abs(x - f.lugar.x) / (900 * u));
    l.i[i] =
      Math.min(1.25, 0.24 + 0.62 * liso(pisca) + fala * 0.6 + som * 0.75 + vem * 0.2) *
      (1 - 0.75 * Math.sin(f.troca * Math.PI));
  }
  return l;
}
/** Quanta luz chega neste ponto: a soma dos que estão perto. */
const luzEm = (l: Luzes, x: number, y: number) => {
  let s = 0;
  for (let i = 0; i < l.n; i++) {
    const dx = x - l.x[i];
    const dy = y - l.y[i];
    const q = 1 - (dx * dx + dy * dy) * l.k;
    if (q > 0) s += q * q * q * l.i[i];
  }
  return s;
};
/** De que lado vem a luz: -1 esquerda, 1 direita. */
const ladoEm = (l: Luzes, x: number, y: number) => {
  let s = 0;
  for (let i = 0; i < l.n; i++) {
    const dx = l.x[i] - x;
    const dy = l.y[i] - y;
    s += (l.i[i] * dx) / (Math.abs(dx) + Math.abs(dy) + 60);
  }
  return lim(s * 0.7, -1, 1);
};

/* ── A mata ── */
function tronco(f: Folha, l: Luzes, x: number, largo: number, pe: number, i: number, perto: number) {
  const { u } = f;
  const passo = mist(6.6, 5.7, perto) * u;
  const alto = pe - f.topo + 30 * u;
  const verga = (acaso(i + 4) - 0.5) * 46 * u;
  const meio = (q: number) => x + verga * q * q + Math.sin(q * 5 + i) * 5 * u;
  for (let y = 0, j = 0; y < alto; y += passo, j++) {
    const q = y / alto;
    const meia = largo * (0.5 - q * 0.13 + 0.42 * Math.exp((-y / u) * 0.055)) * (1 + 0.05 * Math.sin(y * 0.07 + i * 3));
    const X0 = meio(q);
    const Y = pe - y;
    if (X0 + meia < 0 || X0 - meia > f.w) continue;
    const luz = luzEm(l, X0, Y);
    const lado = luz > 0.02 ? ladoEm(l, X0, Y) : 0;
    const n = Math.max(2, Math.round((meia * 2) / passo));
    for (let k = 0; k <= n; k++) {
      const v = ((k + (j % 2) * 0.5) / n) * 2 - 1;
      if (v > 1) continue;
      const X = X0 + v * meia;
      if (f.escondido(X, Y)) continue;
      /* a casca: sulcos compridos que serpenteiam */
      const sulco = Math.sin(v * 9 + Math.sin(y * 0.045 + i * 2) * 1.5 + Math.sin(y * 0.013) * 2);
      const volta = Math.sqrt(1 - v * v * 0.96);
      const pega = lim(0.5 + v * lado * 0.95) * (0.35 + volta * 0.65);
      const lua = l.luar * lim(-v) ** 1.5 * 0.3;
      const forca = l.base * (0.55 + volta * 0.5) + luz * pega * (sulco > 0.15 ? 1.05 : 0.42) + lua;
      f.p(X, Y, (1.05 + (sulco > 0.15 ? 0.3 : 0)) * u, lua > 0.12 && sulco > 0 ? 2 : 0, forca * mist(0.55, 1, perto));
    }
  }
  /* o que passa atrás dele some; a coluna inteira, porque ele vai até o alto */
  const m = largo * 0.4;
  for (let X = meio(0.5) - m; X < meio(0.5) + m; X += 4) f.cobre(X, f.topo - 40 * u);
}

/** Uma samambaia: palmas em arco, cada uma com seus folíolos. */
function samambaia(f: Folha, l: Luzes, x: number, pe: number, t: number, i: number) {
  const { u } = f;
  const palmas = 6;
  for (let k = 0; k < palmas; k++) {
    const lado = (k / (palmas - 1)) * 2 - 1 + (acaso(i * 7 + k) - 0.5) * 0.2;
    const L = t * (0.8 + acaso(i * 5 + k) * 0.4) * u;
    const treme =
      Math.sin(f.t * 0.8 + i + k) * 0.03 + f.eco(Math.abs(x - f.lugar.x) / (900 * u)) * Math.sin(f.t * 3 + k) * 0.1;
    const n = Math.round(L / (5.4 * u));
    for (let j = 1; j <= n; j++) {
      const q = j / n;
      const X = x + lado * L * (0.95 * q + treme * q);
      const Y = pe - L * (1.25 - Math.abs(lado) * 0.55) * Math.sin(q * 2.05) * 0.86;
      if (X < 0 || X > f.w) continue;
      const luz = l.base * 0.9 + luzEm(l, X, Y) * 0.95;
      f.p(X, Y, 1.3 * u, 0, luz);
      const meia = Math.sin(Math.min(1, q * 1.15 + 0.08) * Math.PI) * t * 0.17;
      for (const b of [-1, 1])
        for (let m = 1; m < 4; m++)
          f.p(
            X + (b * m * 0.32 * meia * 0.45 + lado * m * meia * 0.13) * u,
            Y + (b * (m / 3) * meia * 0.8 + m * 0.7) * u,
            (1.3 - m * 0.13) * u,
            (j + k) % 4 ? 0 : 1,
            luz * (b < 0 ? 1 : 0.6),
          );
    }
  }
}

function cogumelo(f: Folha, l: Luzes, x: number, pe: number, t: number) {
  const { u } = f;
  const luz = luzEm(l, x, pe - t * u);
  const lado = ladoEm(l, x, pe - t * u);
  const forca = l.base * 1.5 + luz;
  for (let y = 0; y < t; y += 3.6)
    for (let j = -1; j <= 1; j++) f.p(x + j * t * 0.11 * u, pe - y * u, 1.35 * u, 0, forca * (0.6 + j * lado * 0.35));
  const n = Math.round(t * 2.4);
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n);
    const a = Math.cos(i * GIRO) * q;
    const b = Math.sin(i * GIRO) * q;
    const Y = b < 0 ? b * 0.62 : b * 0.2;
    const pinta = Math.sin(a * 9 + t) * Math.sin(b * 11 + 1) > 0.52;
    f.p(
      x + a * t * 0.62 * u,
      pe - (t - Y * t * 0.72) * u,
      1.45 * u,
      pinta ? 0 : 1,
      forca * (0.62 - b * 0.34 + a * lado * 0.3),
    );
  }
  /* a luz bate nele e ele solta esporos */
  if (luz > 0.45)
    for (let i = 0; i < 9; i++) {
      const v = (f.t * 0.16 + acaso(i + t)) % 1;
      f.p(
        x + (acaso(i + 5) - 0.5) * t * 1.8 * u,
        pe - (t * 1.3 + v * 34) * u,
        1 * u,
        1,
        (luz - 0.45) * Math.sin(v * Math.PI) * 1.2,
      );
    }
}

/** A coruja no galho: o corpo só aparece com luz perto, e os olhos abrem de vez em quando. */
function coruja(f: Folha, l: Luzes, x: number, y: number, t: number) {
  const { u } = f;
  for (let i = -16; i < 13; i++) {
    const X = x + i * 4.2 * u;
    const Y = y + (t * 0.98 + Math.sin(i * 0.4) * 1.6) * u;
    const luz = l.base * 1.3 + luzEm(l, X, Y);
    for (const j of [0, 1]) f.p(X, Y + j * 3.4 * u, 1.5 * u, 0, luz * (j ? 0.5 : 0.95));
  }
  const lado = ladoEm(l, x, y);
  const vira = Math.sin(f.t * 0.23) * 0.07;
  for (let i = 0; i < 130; i++) {
    const q = Math.sqrt((i + 0.5) / 130);
    const [a, b] = [Math.cos(i * GIRO) * q, Math.sin(i * GIRO) * q];
    const [X, Y] = [x + a * t * 0.58 * u, y + b * t * u];
    const pena = Math.sin(b * 19 + Math.abs(a) * 5) > 0.2;
    f.p(
      X,
      Y,
      1.35 * u,
      pena && b > -0.2 ? 1 : 0,
      (l.base * 1.2 + luzEm(l, X, Y) * 0.85) * (0.6 + a * lado * 0.4) * (pena ? 1 : 0.65),
    );
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      f.p(
        x + s * (0.28 + i * 0.05) * t * u,
        y - (0.92 + i * 0.08) * t * u,
        1.35 * u,
        0,
        l.base * 1.2 + luzEm(l, x, y) * 0.7,
      );
  const T = (f.t + 1) % 23;
  const abre = liso(T / 0.7) * (1 - liso((T - 12) / 0.8)) * (Math.abs(T - 6.5) < 0.16 ? 0.1 : 1);
  /* dormindo, dois arcos de pálpebra; o bico fica no meio */
  const vista = l.base * 1.6 + luzEm(l, x, y - 0.5 * t * u);
  for (const s of [-1, 1])
    for (let i = 0; i <= 7; i++) {
      const a = (i / 7) * Math.PI;
      const X = x + (s * 0.25 + vira) * t * u + Math.cos(a) * 4.8 * u;
      f.p(X, y + (-0.52 * t + Math.sin(a) * 3) * u, 1.4 * u, 1, vista * (1 - abre));
    }
  for (let i = 0; i < 3; i++) f.p(x + vira * t * u, y + (-0.4 * t + i * 2.2) * u, (1.8 - i * 0.4) * u, 1, vista);
  if (abre > 0.03)
    for (const s of [-1, 1]) {
      const X = x + (s * 0.25 + vira) * t * u;
      const Y = y - 0.52 * t * u;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        f.p(X + Math.cos(a) * 4.6 * u, Y + Math.sin(a) * 4.6 * abre * u, 1.35 * u, 1, 0.9 * abre);
      }
      f.p(X + vira * 6 * u, Y, 1.9 * abre * u, 0, abre);
      f.luz(X, Y, 15 * u, 1, 0.22 * abre);
    }
}

function chaoDaMata(f: Folha, l: Luzes) {
  const { u, w } = f;
  const hz = horizonte(f);
  const p = poca(f);
  const FILAS = 14;
  for (let k = 0; k < FILAS; k++) {
    const q = k / (FILAS - 3);
    const y0 = hz + (f.chao - hz) * q ** 1.35;
    const passo = (5.8 + q * 2.6) * u;
    for (let x = ((k % 2) * passo) / 2; x < w; x += passo) {
      const s = acaso(Math.round(x / passo) + k * 137);
      const X = x + (s - 0.5) * passo * 0.9;
      const Y = y0 + (((s * 17) % 1) - 0.5) * 7 * u * q + Math.sin((x / u) * 0.011) * 3 * u;
      if (((X - p.x) / p.a) ** 2 + ((Y - p.y) / p.b) ** 2 < 1.06) continue;
      const luz = l.base * (0.5 + q * 0.6) + luzEm(l, X, Y) * 0.8;
      f.p(X, Y, (0.9 + q * 0.4 + (s > 0.8 ? 0.4 : 0)) * u, s > 0.86 ? 1 : 0, luz * (0.35 + ((s * 7) % 1) * 0.65));
    }
  }
}

/** A poça: escura, com a luz de cada vaga-lume em pé dentro dela, partida pela água. */
function agua(f: Folha, l: Luzes) {
  const { u } = f;
  const p = poca(f);
  /* a folha que cai e abre os anéis */
  const T = (f.t + 9.4) % 17;
  const fx = p.x + (acaso(Math.floor((f.t + 9.4) / 17) + 8) - 0.5) * p.a * 0.9;
  const cai = lim(T / 6);
  const anel = T - 6;
  if (cai < 1 || anel < 5) {
    const y = mist(f.topo + 20 * u, p.y, cai);
    const x = fx + Math.sin(cai * 14) * (1 - cai) * 34 * u;
    const a = Math.sin(cai * 14 + 1) * 0.7 * (1 - cai);
    const forca = (0.35 + luzEm(l, x, y)) * (1 - liso((anel - 3) / 2));
    for (let i = -4; i <= 4; i++)
      for (const j of [-1, 0, 1]) {
        const m = Math.cos((i / 4.6) * 1.57) * 2.4 * j;
        f.p(
          x + (i * 1.8 * Math.cos(a) - m * Math.sin(a)) * u,
          y + (i * 1.8 * Math.sin(a) + m * Math.cos(a) * (0.4 + 0.6 * (1 - cai))) * u,
          1.25 * u,
          1,
          forca,
        );
      }
  }
  const passoY = 4.1 * u;
  for (let y = -p.b, j = 0; y <= p.b; y += passoY, j++) {
    const larga = p.a * Math.sqrt(1 - (y / p.b) ** 2);
    const Y = p.y + y;
    const passo = (5 + (y / p.b) * 0.9) * u;
    for (let x = -larga + (j % 2) * passo * 0.5; x <= larga; x += passo) {
      const X = p.x + x;
      let onda = Math.sin((x / u) * 0.045 + j * 1.7 + f.t * 0.7) * 0.5;
      if (anel > 0 && anel < 7) {
        const d = Math.sqrt((X - fx) ** 2 + ((Y - p.y) * 3.4) ** 2) / u;
        const z = (d - anel * 42) / 13;
        if (z > -3 && z < 3) onda += Math.exp(-z * z) * 1.5 * (1 - anel / 7);
      }
      const som = f.eco(Math.abs(x) / (620 * u));
      if (som > 0.004) onda += Math.sin((Math.abs(x) / u) * 0.09 - f.t * 6) * som * 1.2;
      let reflexo = 0;
      for (let i = 0; i < l.n; i++) {
        const dx = (X - l.x[i] + onda * 5 * u) / (9 * u + (y + p.b) * 0.12);
        if (dx > -2.4 && dx < 2.4) reflexo += Math.exp(-dx * dx) * l.i[i];
      }
      reflexo *= 0.35 + 0.65 * lim(0.5 + onda);
      const beira = Math.abs(x) > larga - passo ? 0.3 : 0;
      const lua = l.luar * lim(onda * 0.9) * 0.34;
      const forca =
        l.base * 0.55 +
        luzEm(l, X, Y) * 0.22 +
        reflexo * 0.85 +
        beira * (0.4 + luzEm(l, X, Y)) +
        lua +
        lim(onda - 0.5) * 0.4;
      f.p(X, Y - onda * 1.1 * u, (0.95 + reflexo * 0.75) * u, reflexo > 0.2 ? 1 : lua > 0.1 ? 2 : 0, forca);
    }
  }
}

/** O que fica longe: troncos finos na bruma e a folhagem que fecha o alto. */
function fundo(f: Folha, l: Luzes) {
  const { u, w } = f;
  const hz = horizonte(f);
  const passo = 7.8 * u;
  const n = Math.round(w / (52 * u));
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.15 + acaso(i + 90) * 0.7) / n) * w - f.olhar * 3 * u;
    const largo = (4 + acaso(i + 30) ** 2 * 21) * u;
    const verga = (acaso(i + 12) - 0.5) * 64 * u;
    const meias = Math.max(1, Math.round(largo / (5.6 * u)));
    for (let y = hz + 6 * u; y > f.topo - 10 * u; y -= passo) {
      const X = x + verga * ((hz - y) / (hz - f.topo)) ** 2;
      if (f.escondido(X, y)) continue;
      const luz = l.base * 0.75 + luzEm(l, X, y) * 0.34 + l.luar * 0.07;
      for (let j = 0; j <= meias; j++)
        f.p(
          X + (j / meias - 0.5) * largo,
          y + (j % 2) * passo * 0.5,
          1.05 * u,
          l.luar > 0.5 && !j ? 2 : 0,
          luz * (j ? 0.85 : 1.25),
        );
    }
  }
  /* a folhagem do alto: tufos que pendem mais nas pontas da tela */
  const tufos = Math.round(w / (42 * u));
  for (let i = 0; i < tufos; i++) {
    const x = ((i + acaso(i + 7)) / tufos) * w - f.olhar * 8 * u;
    const borda = Math.min(1, Math.abs(x - f.lugar.x) / (w * 0.5));
    const y = f.topo + (4 + borda * borda * 40 * acaso(i + 2)) * u;
    const R = (22 + acaso(i + 5) * 18) * u;
    const balanca = Math.sin(f.t * 0.6 + i) * 2 * u;
    for (let k = 0; k < 7; k++) {
      const a = k * GIRO + i;
      const [cx, cy] = [
        x + Math.cos(a) * R * Math.sqrt(k / 7) + balanca,
        y + Math.sin(a) * R * 0.62 * Math.sqrt(k / 7),
      ];
      const luz = l.base * 0.85 + luzEm(l, cx, cy) * 0.9 + l.luar * 0.08;
      if (luz < 0.04) continue;
      const g = acaso(i * 7 + k) * TAU;
      for (let j = 0; j < 9; j++) {
        const q = (j % 5) / 4 - 0.5;
        const m = j < 5 ? 0 : (j % 2 ? 1 : -1) * 2.6 * u;
        f.p(
          cx + (Math.cos(g) * q * 15 * u - Math.sin(g) * m),
          cy + (Math.sin(g) * q * 11 * u + Math.cos(g) * m),
          1.2 * u,
          (i + k) % 5 ? 0 : 1,
          luz * (m > 0 ? 0.55 : 0.95),
        );
      }
    }
  }
}

/** O luar: três fachos inclinados que só existem na poeira, e a mancha que fazem no chão. */
function luar(f: Folha, l: Luzes) {
  if (l.luar < 0.02) return;
  const { u, w } = f;
  for (let k = 0; k < 3; k++) {
    const x0 = w * [0.24, 0.44, 0.7][k];
    const anda = Math.sin(f.t * 0.11 + k * 2) * 10 * u;
    for (let i = 0; i < 120; i++) {
      const v = (acaso(i + k * 130) + f.t * (0.006 + acaso(i) * 0.008)) % 1;
      const largo = (acaso(i + 9 + k * 130) - 0.5) * (30 + v * 46) * u;
      f.p(
        x0 + anda + v * 92 * u + largo,
        mist(f.topo - 6 * u, f.chao - 6 * u, v),
        (0.8 + acaso(i + 4) * 0.7) * u,
        2,
        l.luar * 0.5 * (1 - v * 0.4),
      );
    }
    f.luz(x0 + anda + 88 * u, f.chao - 14 * u, 74 * u, 2, 0.13 * l.luar);
    for (let j = 0; j < 6; j++)
      f.luz(x0 + anda + j * 16 * u, mist(f.topo, f.chao, j / 6), (34 + j * 4) * u, 2, 0.05 * l.luar);
  }
}

function vagalumes(f: Folha, l: Luzes) {
  const { u, w } = f;
  for (let i = 0; i < l.n; i++) {
    const [x, y, b] = [l.x[i], l.y[i], l.i[i]];
    f.luz(x, y, 92 * u, 1, (f.claro ? 0.12 : 0.15) * b);
    f.luz(x, y, (15 + b * 13) * u, 1, 0.55 * b);
    f.p(x, y, (1.4 + b * 1.5) * u, 1, 0.45 + b * 0.55);
    /* o corpo e as asas, que tremem */
    f.p(x - 1.2 * u, y - 3.4 * u, 1.3 * u, 0, 0.5 + b * 0.4);
    const asa = 2.4 + Math.sin(f.t * 13 + i) * 0.8;
    for (const s of [-1, 1]) f.p(x + s * asa * u, y - 4.4 * u, 1.05 * u, 0, 0.4 + b * 0.3);
    /* o rastro de quem anda no escuro */
    for (let k = 1; k < 8; k++)
      f.p(
        x - Math.cos(f.t * 0.3 + i * 2.4) * k * 3.6 * u,
        y + Math.sin(k * 0.8 + f.t * 1.4 + i) * 1.6 * u + k * 0.7 * u,
        (1.1 - k * 0.09) * u,
        1,
        b * 0.5 * (1 - k / 8),
      );
  }
  /* os de longe, um pontinho cada: muitos na noite da revoada */
  const n = Math.round(mist(34, 130, hora(f, REVOADA)) * Math.min(1, w / (1200 * u)));
  for (let i = 0; i < n; i++) {
    const x = w * acaso(i + 210) + Math.sin(f.t * 0.24 + i * 1.7) * 26 * u;
    const y = mist(f.topo + 26 * u, f.chao - 26 * u, acaso(i + 250)) + Math.sin(f.t * 0.37 + i) * 13 * u;
    if (f.escondido(x, y)) continue;
    const b = lim(Math.sin(f.t * (0.5 + acaso(i) * 0.4) + x * 0.012) * 1.2) ** 2;
    f.p(x, y, (0.95 + b * 0.8) * u, 1, 0.12 + b * 0.75);
    if (b > 0.4) f.luz(x, y, 11 * u, 1, 0.26 * b);
  }
}

/** Muito perto, fora de foco: folhas nos cantos e um ou outro vaga-lume rente à lente. */
function perto(f: Folha, l: Luzes) {
  const { u, w } = f;
  const anda = -f.olhar * 30 * u;
  for (const lado of [0, 1])
    for (let g = 0; g < 4; g++) {
      const a = -Math.PI / 2 + (lado ? -1 : 1) * (0.08 + g * 0.4) + Math.sin(f.t * 0.4 + g) * 0.02;
      const L = (196 - g * 30) * u;
      for (let i = 0; i < 10; i++) {
        const q = i / 9;
        const x = (lado ? w + 22 * u : -22 * u) + anda + Math.cos(a) * q * L;
        const y = f.chao + 68 * u + Math.sin(a) * q * L + q * q * 40 * u;
        f.luz(x, y, (9 + Math.sin(q * 3.1) * 18) * u, i % 3 ? 0 : 1, 0.06 + luzEm(l, x, y) * 0.16);
      }
    }
  for (let i = 0; i < 5; i++) {
    const x = ((acaso(i + 61) + f.t * 0.006 * (i % 2 ? 1 : -1) + 9) % 1) * w + anda;
    const y = mist(f.topo + 40 * u, f.chao, acaso(i + 66)) + Math.sin(f.t * 0.3 + i * 2) * 26 * u;
    const longeDoMeio = liso((Math.abs(x - f.lugar.x) / w - 0.14) * 7);
    f.luz(x, y, (26 + i * 5) * u, 1, longeDoMeio * (0.1 + 0.12 * Math.sin(f.t * 0.6 + i * 2) ** 2));
  }
}

const cena: CenaViva = {
  chao(f) {
    const l = acende(f);
    chaoDaMata(f, l);
    agua(f, l);
  },
  lugar(f) {
    const { u, w } = f;
    const l = acende(f);
    const s = Math.min(1, w / (900 * u));
    /* da frente para o fundo: cada tronco esconde o que vem depois */
    for (const [q, largo, desce, k, z] of [
      [0.045, 74, 22, 1, 1],
      [0.962, 88, 26, 2, 1],
      [0.178, 42, -8, 3, 0.8],
      [0.835, 38, -4, 4, 0.8],
      [0.285, 25, -34, 5, 0.45],
      [0.735, 28, -30, 6, 0.45],
      [0.655, 17, -44, 7, 0.3],
    ])
      tronco(f, l, q * w - f.olhar * z * 13 * u, largo * s * u, f.chao + desce * u, k, z);
    coruja(f, l, w * 0.895 - f.olhar * 10 * u, mist(f.topo, f.chao, 0.3), 30 * mist(0.7, 1, s));
    fundo(f, l);
    luar(f, l);
    for (const [q, desce, t, k] of [
      [0.115, 26, 82, 1],
      [0.895, 30, 74, 2],
      [0.235, 4, 58, 3],
      [0.775, 6, 62, 4],
      [0.005, 34, 88, 5],
      [0.995, 20, 90, 6],
      [0.335, -22, 34, 7],
      [0.69, -26, 36, 8],
    ])
      samambaia(f, l, q * w - f.olhar * 12 * u, f.chao + desce * u, t * mist(0.6, 1, s), k);
    for (const [q, desce, t] of [
      [0.158, 26, 31],
      [0.176, 32, 20],
      [0.142, 33, 17],
      [0.842, 28, 27],
      [0.858, 34, 18],
      [0.292, 2, 17],
      [0.303, 5, 12],
      [0.728, 0, 15],
    ])
      cogumelo(f, l, q * w - f.olhar * 13 * u, f.chao + desce * u, t);
    /* o capim da beira da poça */
    const p = poca(f);
    for (let i = 0; i < 74; i++) {
      const lado = i % 2 ? 1 : -1;
      const x = p.x + lado * p.a * (0.86 + acaso(i + 2) * 0.36);
      const h = 11 + acaso(i + 6) * 27;
      const pe = p.y + (acaso(i + 9) - 0.3) * 34 * u;
      const deita =
        ((acaso(i) - 0.5) * 16 + Math.sin(f.t * 0.7 + i) * 2.5 + f.eco(0.2) * Math.sin(f.t * 4 + i) * 7) * u;
      const luz = l.base + luzEm(l, x, pe - h * 0.6 * u);
      for (let y = 0; y < h; y += 3.6)
        f.p(
          x + deita * (y / h) ** 2,
          pe - y * u,
          (1.35 - (y / h) * 0.45) * u,
          i % 6 ? 0 : 1,
          luz * (0.5 + (y / h) * 0.5),
        );
    }
    /* a bruma rente à água */
    for (let i = 0; i < 6; i++)
      f.luz(
        p.x + Math.sin(f.t * 0.07 + i * 1.4) * p.a * 0.9,
        p.y - 24 * u,
        (90 + i * 9) * u,
        l.luar > 0.5 ? 2 : 0,
        0.03 + l.luar * 0.03,
      );
    vagalumes(f, l);
    perto(f, l);
  },
  objetos: {
    emDia: { gravura: 'palavra:370', tamanho: 1.1 } /* o cervo, que só aparece quando está tudo quieto */,
    vazio: { gravura: 'palavra:20', tamanho: 0.84 } /* o cogumelo na clareira */,
    ouvir: { gravura: 'palavra:1041', tamanho: 0.76 } /* o grilo */,
    ler: { gravura: 'palavra:18', tamanho: 0.98 } /* o lampião */,
    jogar: { gravura: 'palavra:354', tamanho: 0.84 } /* o sapo na folha */,
  },
  tempos: [2.4, 1.3],
  pe: (f) => f.chao + 6 * f.u,
  /* nasce da luz: cada grão sai de um dos vaga-lumes que vieram */
  materia: (f, a, b) => {
    const { u } = f;
    const i = Math.floor(a * 7);
    const g = f.t * 0.2 + i * 1.9;
    const r = Math.sqrt(b) * 9 * u;
    return [
      f.lugar.x + Math.cos(g) * 185 * u + Math.cos(b * 40) * r,
      mist(f.topo, horizonte(f), 0.55) + Math.sin(g * 1.3) * 92 * u + Math.sin(b * 40) * r,
    ];
  },
  viaja(f, g, mx, my, e, s) {
    const { u } = f;
    const pisca = 0.5 + 0.5 * Math.sin(e * 17 + s * 40);
    if (f.indo > 0) {
      /* voa como quem procura: em voltas largas que se fecham no lugar dele, apagando aqui e acendendo ali */
      const k = liso(e);
      const r = Math.sin(e * Math.PI) * (26 + s * 74) * u;
      const a = s * TAU + e * (s > 0.5 ? 6 : -6);
      g.x = mist(mx, g.x, k) + Math.cos(a) * r;
      g.y = mist(my, g.y, k) + Math.sin(a) * r * 0.7;
    } else {
      /* cada um vai para o seu lado, sem pressa, e se apaga no caminho */
      const v = 1 - e;
      const a = s * TAU * 7;
      g.x += (Math.cos(a) * v * (90 + s * 190) + Math.sin(v * 9 + s * 20) * 13 * v) * u;
      g.y += (Math.sin(a) * v * 86 - v * v * 46) * u;
    }
    g.a *= mist(0.3 + pisca * 0.7, 1, e * e);
    if (e < 0.7 && s > 0.35) g.cor = 1;
  },
  mexe(f, g, x, y, s, l) {
    /* o que se vê dele é o que a volta dos vaga-lumes alcança: a luz passeia, e o resto fica na penumbra */
    let luz = 0;
    for (let i = 0; i < 7; i++) {
      const a = f.t * 0.2 + i * 1.9;
      const dx = (g.x - f.lugar.x) / f.u - Math.cos(a) * 185;
      const dy = (g.y - mist(f.topo, horizonte(f), 0.55)) / f.u - Math.sin(a * 1.3) * 92;
      const q = 1 - (dx * dx + dy * dy) / 36000;
      if (q > 0) luz += q * q * (0.6 + 0.3 * Math.sin(f.t * 0.6 + i * 2.1));
    }
    luz = lim(luz + f.som * 0.3);
    g.a = Math.min(1, g.a * (0.6 + luz * 0.55));
    g.r *= 0.94 + luz * 0.14;
    /* respira */
    g.x += Math.sin(f.t * 0.7) * x * (0.5 - y) * l * 0.008;
    g.y += Math.sin(f.t * 0.7) * (0.5 - y) * l * -0.006;
    /* e alguns grãos da beira piscam como eles */
    if (s > 0.95) {
      const b = lim(Math.sin(f.t * (0.7 + ((s * 31) % 0.5)) + s * 300) * 1.3);
      if (b > 0.2) g.cor = 1;
      g.r *= 1 + b * 0.7;
      g.a = Math.min(1, g.a + b * 0.4);
    }
  },
};
export default cena;
