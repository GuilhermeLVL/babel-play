import { acaso, GIRO, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha } from '../tipos';

/**
 * OBSERVATÓRIO: por dentro da cúpula, com a fenda aberta. O céu gira em volta do polo, e tudo aqui dentro gira com ele: a roda dentada
 * que leva o telescópio, o pinhão, os anéis da esfera armilar. A luneta aponta para uma constelação, a linha liga estrela a estrela, e
 * quando fica pronta outra é escolhida. Há algo para mostrar? As estrelas descem e se ligam até virar a figura.
 *
 * A noite anda, devagar: a Via Láctea inteira, a lua cheia que nasce atrás da serra e a noite dos meteoros.
 */
/** Quanto vale agora cada hora da noite (0 a 1): um minuto cada, com a passagem macia. */
const hora = (f: Folha, k: number) => {
  const d = Math.abs(((((f.t / 60 + 0.22 - k) % 3) + 3) % 3) - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const LUA = 1;
const METEOROS = 2;
/** No escuro o que está na luz tem mais tinta; no papel, o que está na sombra. */
const tom = (f: Folha, luz: number) => (f.claro ? 0.92 - 0.74 * lim(luz) : 0.09 + 0.91 * lim(luz));

const piso = (f: Folha) => f.chao - 34 * f.u;
/** O tamanho das peças: no celular a sala encolhe. */
const escala = (f: Folha) => Math.min(1, f.w / (1050 * f.u));

/* ── A fenda ── */
interface Fenda {
  x: number;
  meia: number;
  topo: number;
  pe: number;
}
const fenda = (f: Folha): Fenda => ({
  x: f.lugar.x - f.w * 0.035 - f.olhar * 2 * f.u,
  /* quando a tela troca, as portas se mexem um pouco */
  meia: f.w * 0.315 - Math.sin(f.troca * Math.PI) * 34 * f.u,
  topo: f.topo - 14 * f.u,
  pe: piso(f) - 34 * f.u,
});
/** Meia largura da abertura nesta altura: as beiras são a própria curva da cúpula, e fecham para o alto. */
const abertura = (d: Fenda, y: number) => {
  const q = lim((d.pe - y) / (d.pe - d.topo), 0, 1.1);
  return d.meia * (1 - 0.27 * q * q);
};
const noCeu = (d: Fenda, x: number, y: number, folga = 0) => y < d.pe && Math.abs(x - d.x) < abertura(d, y) - folga;

/* ── O céu: gira em volta do polo, e as constelações giram junto ── */
const giro = (f: Folha) => f.t * 0.011 + Math.sin(f.troca * Math.PI) * 0.07;
const polo = (f: Folha, d: Fenda) => ({ x: d.x - d.meia * 0.2, y: mist(d.topo, d.pe, 0.3) });
/** Cada uma: as estrelas (em unidades, do meio dela) e a ordem em que a linha as liga. */
const CONSTELACOES: readonly {
  em: readonly [number, number];
  e: readonly (readonly [number, number, number])[];
  l: readonly (readonly [number, number])[];
}[] = [
  {
    /* a colher */
    em: [-150, 22],
    e: [
      [-78, -22, 1],
      [-46, -30, 0.8],
      [-18, -18, 0.85],
      [8, -4, 0.7],
      [16, 28, 0.9],
      [58, 32, 0.8],
      [62, -4, 1],
    ],
    l: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 3],
    ],
  },
  {
    /* o caçador */
    em: [165, -8],
    e: [
      [-30, -58, 0.9],
      [32, -52, 1],
      [-9, -2, 0.8],
      [2, -5, 0.85],
      [13, -8, 0.8],
      [-27, 48, 0.9],
      [36, 42, 1],
    ],
    l: [
      [0, 1],
      [1, 4],
      [4, 3],
      [3, 2],
      [2, 0],
      [2, 5],
      [5, 6],
      [6, 4],
    ],
  },
  {
    /* a rainha */
    em: [-10, -62],
    e: [
      [-62, -12, 0.9],
      [-30, 20, 1],
      [0, -6, 0.85],
      [28, 24, 1],
      [62, -8, 0.8],
    ],
    l: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  },
  {
    /* o cisne */
    em: [26, 48],
    e: [
      [0, -44, 1],
      [0, -8, 0.9],
      [-44, 8, 0.8],
      [44, 4, 0.8],
      [3, 26, 0.7],
      [6, 52, 0.95],
    ],
    l: [
      [0, 1],
      [1, 4],
      [4, 5],
      [5, 4],
      [2, 1],
      [1, 3],
    ],
  },
];
const CICLO = 22;
const vez = (f: Folha) => {
  const T = f.t + 3.2;
  const n = Math.floor(T / CICLO);
  return {
    t: T - n * CICLO,
    qual: n % CONSTELACOES.length,
    antes: (n + CONSTELACOES.length - 1) % CONSTELACOES.length,
  };
};
/** Um ponto do céu, já girado. */
const noGiro = (f: Folha, d: Fenda, x: number, y: number) => {
  const p = polo(f, d);
  const a = giro(f) % TAU;
  /* as constelações vão e vêm com o céu, para nunca se porem atrás da parede */
  const b = Math.sin(a) * 0.16;
  const s = d.meia / 426;
  const [X, Y] = [
    d.x + x * s - p.x,
    mist(d.topo, d.pe, 0.47) + y * Math.min(1, (d.pe - d.topo) / (230 * f.u)) * f.u - p.y,
  ];
  return [p.x + X * Math.cos(b) - Y * Math.sin(b), p.y + X * Math.sin(b) + Y * Math.cos(b)] as const;
};

/* ── A luneta ── */
interface Luneta {
  x: number;
  y: number;
  /** Para onde ela aponta. */
  a: number;
  s: number;
}
function luneta(f: Folha, d: Fenda): Luneta {
  const s = escala(f) * f.u;
  const x = f.lugar.x + f.w * 0.262 - f.olhar * 7 * f.u;
  const y = piso(f) - 88 * s;
  const { t, qual, antes } = vez(f);
  const mira = (k: number) => {
    const [cx, cy] = noGiro(f, d, ...CONSTELACOES[k].em);
    return Math.atan2(cy - y, cx - x);
  };
  /* vira devagar, passa um nada do ponto e volta */
  const q = liso(t / 4.6);
  const treme = t > 4 && t < 7 ? Math.sin((t - 4) * 5) * Math.exp(-(t - 4) * 1.6) * 0.012 : 0;
  return { x, y, a: lim(mist(mira(antes), mira(qual), q), -2.72, -2.05) + treme, s };
}
const TUBO = { frente: 176, atras: 104, meia: 27 };
/** O que a luneta esconde. */
const naLuneta = (l: Luneta, x: number, y: number) => {
  const [dx, dy] = [(x - l.x) / l.s, (y - l.y) / l.s];
  const ao = dx * Math.cos(l.a) + dy * Math.sin(l.a);
  const de = -dx * Math.sin(l.a) + dy * Math.cos(l.a);
  if (ao > -TUBO.atras - 6 && ao < TUBO.frente + 6 && Math.abs(de) < TUBO.meia + 5) return true;
  return dx * dx + dy * dy < 48 * 48 || (Math.abs(dx) < 20 && dy > 0);
};

function telescopio(f: Folha, l: Luneta) {
  const { u } = f;
  const { s } = l;
  const [c, n_] = [Math.cos(l.a), Math.sin(l.a)];
  const poe = (ao: number, de: number, r: number, cor: Cor, forca: number) =>
    f.p(l.x + (ao * c - de * n_) * s, l.y + (ao * n_ + de * c) * s, r * u, cor, forca);
  /* o tubo: um cilindro, com a luz do céu em cima e a do chão embaixo */
  const passo = 4.9 / Math.max(0.6, s / u);
  for (let ao = -TUBO.atras, i = 0; ao <= TUBO.frente; ao += passo, i++) {
    const boca = ao > TUBO.frente - 20;
    const cabo = ao < -TUBO.atras + 26;
    const meia = boca ? TUBO.meia + 3.5 : cabo ? 14 : TUBO.meia - (ao < -40 ? 3 : 0);
    const anel = Math.abs(ao + 34) < 4 || Math.abs(ao - 62) < 4 || boca || Math.abs(ao + 74) < 3;
    const n = Math.round((meia * 2) / passo);
    for (let j = 0; j <= n; j++) {
      const v = ((j + (i % 2) * 0.5) / n) * 2 - 1;
      if (v > 1) continue;
      /* o lado que olha para o céu é o de cima, seja qual for a mira */
      const luz =
        0.14 +
        0.8 * Math.exp(-(((v - 0.42) / 0.3) ** 2)) +
        0.24 * Math.exp(-(((v + 0.86) / 0.18) ** 2)) +
        (anel ? 0.16 : 0);
      poe(ao, v * meia, anel ? 1.5 : 1.25, anel ? 1 : 0, tom(f, luz));
    }
  }
  /* a lente: um disco visto quase de lado, com o céu dentro */
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU;
    poe(TUBO.frente + 3 + Math.cos(a) * 6, Math.sin(a) * (TUBO.meia + 3), 1.45, 0, 0.95);
  }
  /* a buscadora, deitada em cima, e a ocular */
  for (let ao = -52; ao < 34; ao += passo)
    for (let j = -1; j <= 1; j++) poe(ao, TUBO.meia + 12 + j * 3.6, 1.3, j ? 0 : 1, tom(f, 0.55 + j * 0.32));
  for (const ao of [-38, 20]) for (let j = 0; j < 3; j++) poe(ao, TUBO.meia + 1 + j * 3.4, 1.3, 0, 0.8);
  for (let j = 0; j < 7; j++)
    for (const k of [-1, 0, 1]) poe(-TUBO.atras + 5 + k * 3.6, 14 + j * 3.6, 1.3, j > 5 ? 1 : 0, tom(f, 0.6 - k * 0.2));
  f.luz(l.x + (-TUBO.atras * c - 40 * n_) * s, l.y + (-TUBO.atras * n_ + 40 * c) * s, 15 * u, 1, 0.3 + f.som * 0.3);
}

/** Uma roda dentada, com raios: `z` dentes, girada em `a`. */
function roda(f: Folha, x: number, y: number, R: number, z: number, a: number, forca: number, cor: Cor, raios = 6) {
  const { u } = f;
  const n = z * 6;
  for (let i = 0; i < n; i++) {
    const g = (i / n) * TAU + a;
    const dente = i % 6 < 3 ? 1 : 0;
    const luz = tom(f, 0.52 - Math.sin(g) * 0.36);
    for (let j = 0; j < 2 + dente; j++) {
      const r = R - 5 * u + j * 3.7 * u;
      f.p(x + Math.cos(g) * r, y + Math.sin(g) * r, 1.3 * u, cor, forca * luz);
    }
  }
  for (let k = 0; k < raios; k++) {
    const g = (k / raios) * TAU + a;
    for (let r = R * 0.26; r < R - 8 * u; r += 4 * u)
      for (const j of [-1, 1])
        f.p(
          x + Math.cos(g) * r - Math.sin(g) * j * 1.9 * u,
          y + Math.sin(g) * r + Math.cos(g) * j * 1.9 * u,
          1.15 * u,
          cor,
          forca * tom(f, 0.42 - Math.sin(g) * 0.2 - j * 0.14),
        );
  }
  const m = Math.round((R / u) * 0.9);
  for (let i = 0; i < m; i++) {
    const q = Math.sqrt((i + 0.5) / m) * R * 0.27;
    f.p(
      x + Math.cos(i * GIRO) * q,
      y + Math.sin(i * GIRO) * q,
      1.3 * u,
      0,
      forca * tom(f, 0.58 - Math.sin(i * GIRO) * (q / R) * 1.3),
    );
  }
}

/** O pilar, a roda grande que leva o céu nas costas e o pinhão que a empurra. */
function montagem(f: Folha, l: Luneta) {
  const { u } = f;
  const { s } = l;
  const pe = piso(f) + 14 * u;
  const alto = pe - l.y;
  for (let y = 0, j = 0; y < alto; y += 4.8 * u, j++) {
    const q = y / alto;
    const meia = (15 + 14 * q ** 3 + (q > 0.93 ? 12 : 0)) * s;
    const n = Math.max(3, Math.round((meia * 2) / (4.9 * u)));
    for (let i = 0; i <= n; i++) {
      const v = (i / n) * 2 - 1;
      f.p(
        l.x + v * meia,
        l.y + y,
        1.25 * u,
        0,
        tom(f, 0.12 + 0.62 * Math.exp(-(((v + 0.45) / 0.34) ** 2)) + (q > 0.93 ? 0.16 : 0)),
      );
    }
  }
  /* 32 dentes contra 10: quando ela anda uma volta, o pinhão anda três e pouco para o outro lado */
  const a = f.t * 0.055 + Math.sin(f.troca * Math.PI) * 0.35;
  const [R, r] = [47 * s, 15 * s];
  roda(f, l.x, l.y, R, 32, a, 1, 1, 6);
  const g = 0.62;
  const [px, py] = [l.x + Math.cos(g) * (R + r - 3 * u), l.y + Math.sin(g) * (R + r - 3 * u)];
  roda(f, px, py, r, 10, -a * 3.2, 1, 2, 4);
  roda(f, px + 25 * s, py + 21 * s, 21 * s, 14, a * 2.28, 0.8, 0, 5);
}

/** A esfera armilar: anéis que giram com o céu em volta de um mundo pequeno, no pedestal dela. */
function armilar(f: Folha) {
  const { u } = f;
  const s = escala(f) * u;
  const x = f.lugar.x - f.w * 0.375 - f.olhar * 8 * u;
  const pe = piso(f) + 20 * u;
  const R = 63 * s;
  const y = pe - 78 * s - R * 0.86;
  f.luz(x, y, R * 2.1, 1, f.claro ? 0.1 : 0.15 + f.som * 0.1);
  /* a coluna e a meia-lua que segura */
  for (let h = 0; h < 80 * s; h += 4.4 * u) {
    const q = h / (80 * s);
    const meia = (q < 0.1 ? 25 : q < 0.2 ? 15 : 5 + 5 * Math.sin(q * 9) ** 2) * s;
    const n = Math.max(2, Math.round((meia * 2) / (4.4 * u)));
    for (let i = 0; i <= n; i++) {
      const v = (i / n) * 2 - 1;
      f.p(x + v * meia, pe - h, 1.3 * u, 0, tom(f, 0.2 + 0.62 * Math.exp(-(((v - 0.4) / 0.42) ** 2))));
    }
  }
  for (let i = 0; i <= 44; i++) {
    const a = (i / 44) * Math.PI;
    for (const j of [0, 1])
      f.p(
        x + Math.cos(a) * (R + (6 + j * 3.6) * s),
        y + Math.sin(a) * (R + (6 + j * 3.6) * s),
        1.3 * u,
        0,
        tom(f, 0.4 + 0.4 * Math.cos(a)),
      );
  }
  /* os anéis: cada um num plano, o da frente aceso e o de trás apagado */
  const t = f.t * 0.13 + Math.sin(f.troca * Math.PI) * 0.6;
  /* visto um pouco de cima: nenhum anel vira risco */
  const [ca, sa] = [Math.cos(0.42), Math.sin(0.42)];
  for (const [raio, inclina, vira, cor] of [
    [1, 0.42, t, 1],
    [0.9, 1.36, t * 0.7 + 1, 0],
    [0.8, 0.95, -t * 1.3 + 2, 2],
    [0.97, 1.571, 0.4, 0],
  ] as const) {
    const n = Math.round((raio * R * TAU) / (4.2 * u));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      /* um círculo no espaço: inclinado, depois virado em volta do eixo de pé */
      const [X, Y, Z] = [Math.cos(a), Math.sin(a) * Math.cos(inclina), Math.sin(a) * Math.sin(inclina)];
      const [X2, Z2] = [X * Math.cos(vira) - Z * Math.sin(vira), X * Math.sin(vira) + Z * Math.cos(vira)];
      const r = raio * R;
      const Y2 = Y * ca + Z2 * sa;
      for (const j of [0, 1])
        f.p(
          x + X2 * (r - j * 3 * u),
          y + Y2 * (r - j * 3 * u),
          (1.1 + Z2 * 0.35) * u,
          cor,
          tom(f, 0.5 + Z2 * 0.36 - j * 0.12) * (0.72 + Z2 * 0.28),
        );
    }
    /* o astro que corre neste anel */
    const a = t * 2.2 + raio * 9;
    const [X, Y, Z] = [Math.cos(a), Math.sin(a) * Math.cos(inclina), Math.sin(a) * Math.sin(inclina)];
    const [X2, Z2] = [X * Math.cos(vira) - Z * Math.sin(vira), X * Math.sin(vira) + Z * Math.cos(vira)];
    f.p(x + X2 * raio * R, y + (Y * ca + Z2 * sa) * raio * R, (2.8 + Z2) * u, cor, 0.7 + Z2 * 0.3);
  }
  for (let i = 0; i < 90; i++) {
    const q = Math.sqrt((i + 0.5) / 90);
    const [a, b] = [Math.cos(i * GIRO) * q, Math.sin(i * GIRO) * q];
    const terra = Math.sin(a * 5 + f.t * 0.3) * Math.sin(b * 6 + 1) > 0.15;
    f.p(x + a * R * 0.27, y + b * R * 0.27, 1.4 * u, terra ? 1 : 0, tom(f, 0.62 + a * 0.3 - b * 0.34));
  }
}

/* ── A cúpula e o chão ── */
function cupula(f: Folha, d: Fenda, l: Luneta) {
  const { u, w } = f;
  const pe = d.pe + 6 * u;
  const lua = hora(f, LUA);
  const passo = 7.4 * u;
  for (let y = d.topo + 6 * u, j = 0; y < pe; y += passo * 0.86, j++) {
    const larga = abertura(d, y);
    const q = (pe - y) / (pe - d.topo);
    for (const lado of [-1, 1]) {
      const beira = d.x + lado * larga;
      const fim = lado < 0 ? beira : w - beira;
      for (let k = 0; k * passo < fim; k++) {
        const x = beira + lado * (k + (j % 2) * 0.5) * passo;
        if (x < 0 || x > w || naLuneta(l, x, y)) continue;
        const longe = (k * passo) / u;
        /* entre as costelas, chapas com rebites */
        const vao = (longe / (1 + q * 0.42)) % 66;
        const chapa = j % 8 === 3;
        /* a luz do céu escorre pela beira, e a da sala sobe do chão */
        const doCeu = Math.exp(-longe / 52) * (0.62 + lua * 0.25);
        const daSala = Math.exp(-q * 2.6) * 0.34;
        const luz = 0.03 + (doCeu + daSala) * (0.45 + 0.55 * Math.sin((vao / 66) * Math.PI)) + (chapa ? 0.2 : 0);
        f.p(x, y, (chapa ? 1.15 : 0.95) * u, chapa && k % 4 === 0 ? 1 : 0, tom(f, luz) * 0.66);
      }
      /* as costelas: nervuras grossas que sobem com a curva da fenda e se fecham no alto */
      for (let k = 1; k < 8; k++) {
        const x = beira + lado * k * 66 * (1 + q * 0.42) * u;
        if (x < -8 * u || x > w + 8 * u) break;
        const luz = Math.exp(-k / 2.6) * 0.62 + Math.exp(-q * 2.4) * 0.3 + 0.12;
        for (const g of [-1, 0, 1])
          for (const m of [0, 0.5])
            if (!naLuneta(l, x + g * 3.4 * u, y + m * passo))
              f.p(
                x + g * 3.4 * u,
                y + m * passo * 0.86,
                1.25 * u,
                0,
                tom(f, luz * [1.25, 0.75, 0.35][lado < 0 ? 1 - g : g + 1]) * 0.9,
              );
      }
      /* o batente: duas fileiras vivas, é nele que a noite encosta */
      for (const g of [0, 1, 2]) {
        const X = beira + lado * (g * 3.8 - 3) * u;
        if (!naLuneta(l, X, y)) f.p(X, y, 1.45 * u, g === 1 ? 1 : 0, f.claro ? 0.85 - g * 0.15 : 0.95 - g * 0.25);
        if (!naLuneta(l, X, y + passo * 0.43)) f.p(X, y + passo * 0.43, 1.35 * u, 0, 0.6 - g * 0.12);
      }
    }
  }
  /* o trilho onde a cúpula corre */
  const corre = f.t * 1.4 * u;
  for (let x = 0; x < w; x += 4.6 * u)
    for (let j = 0; j < 3; j++) {
      const y = pe + j * 4.6 * u;
      if (!naLuneta(l, x, y)) f.p(x, y, 1.2 * u, 0, tom(f, [0.72, 0.34, 0.5][j]) * 0.8);
    }
  for (let x = -(corre % (52 * u)); x < w; x += 52 * u)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      const [X, Y] = [x + Math.cos(a) * 3.8 * u, pe + (4.6 + Math.sin(a) * 3.8) * u];
      if (X > 0 && !naLuneta(l, X, Y)) f.p(X, Y, 1.35 * u, 1, 0.8);
    }
}
function assoalho(f: Folha, d: Fenda, l: Luneta) {
  const { u, w } = f;
  const y0 = d.pe + 22 * u;
  const FILAS = 13;
  const cx = d.x + d.meia * 0.1;
  for (let k = 0; k < FILAS; k++) {
    const q = k / (FILAS - 1);
    const y = y0 + (f.chao + 58 * u - y0) * q ** 1.3;
    const passo = (5.8 + q * 2.6) * u;
    for (let x = ((k % 2) * passo) / 2; x < w; x += passo) {
      if (y < l.y + 112 * l.s && Math.abs(x - l.x) < 20 * l.s) continue;
      /* o desenho do chão: a rosa dos ventos em anéis, vista de lado */
      const dx = (x - cx) / u;
      const dy = ((y - y0 - 34 * u) / u) * 5.4;
      const r = Math.sqrt(dx * dx + dy * dy);
      const a = Math.atan2(dy, dx) - giro(f) * 0.5;
      const anel = Math.abs((r % 118) - 59) > 54;
      const raio = Math.abs(Math.sin(a * 8)) < 0.07 && r > 90 && r < 500;
      const onda = f.eco(r / 700) * Math.sin(r * 0.045 - f.t * 5) ** 2;
      /* o céu refletido no verniz */
      const claro = Math.exp(-(((x - d.x) / (d.meia * 0.8)) ** 2)) * 0.26;
      const luz = 0.08 + claro + (anel || raio ? 0.4 : 0) + onda * 0.5;
      f.p(
        x,
        y,
        (0.95 + q * 0.3 + (anel || raio ? 0.3 : 0)) * u,
        anel || onda > 0.4 ? 1 : 0,
        tom(f, luz) * (f.claro ? 0.62 : 0.85),
      );
    }
  }
}

/* ── O que se vê pela fenda ── */
function serra(f: Folha, d: Fenda, l: Luneta) {
  const { u } = f;
  const passo = 5.6 * u;
  for (const k of [1, 0]) {
    const crista = (x: number) => {
      const v = (x - f.olhar * -3 * (k + 1)) / u;
      return (
        d.pe -
        (k ? 15 : 31) * u -
        (Math.sin(v * 0.011 + k * 2) * 11 + Math.sin(v * 0.027 + k) * 7 + Math.abs(Math.sin(v * 0.06 + k)) * 5) *
          (k ? 0.7 : 1) *
          u
      );
    };
    for (let x = d.x - d.meia; x < d.x + d.meia; x += passo) {
      if (x < 0 || x > f.w) continue;
      const y0 = crista(x);
      const face = (crista(x + 6 * u) - y0) / (6 * u);
      for (let y = y0, j = 0; y < d.pe; y += passo, j++) {
        if (f.escondido(x, y) || !noCeu(d, x, y, 5 * u) || naLuneta(l, x, y)) continue;
        f.p(
          x + (j % 2) * passo * 0.4,
          y,
          (j ? 1 : 1.3) * u,
          0,
          tom(f, (j ? 0.26 : 0.6) + face * 0.3) * (k ? 0.8 : 0.46),
        );
      }
      f.cobre(x, y0, passo * 0.5);
    }
  }
  /* a cidade pequena, lá embaixo */
  for (let i = 0; i < 26; i++) {
    const x = d.x + d.meia * (0.18 + (acaso(i + 4) + acaso(i + 40) - 1) * 0.16);
    const y = d.pe - (3 + acaso(i + 9) * 11) * u;
    if (!naLuneta(l, x, y)) f.p(x, y, 1.25 * u, 1, 0.35 + 0.45 * Math.sin(f.t * 0.3 + i * 2) ** 2);
  }
}

function ceu(f: Folha, d: Fenda, l: Luneta) {
  const { u, w } = f;
  const p = polo(f, d);
  const [lua, meteoros] = [hora(f, LUA), hora(f, METEOROS)];
  const via = 1 - lua * 0.75 - meteoros * 0.35;
  const g = giro(f);
  const vale = (x: number, y: number) => noCeu(d, x, y, 5 * u) && !f.escondido(x, y) && !naLuneta(l, x, y);
  const alcance = d.meia * 1.45;
  /* o som corre pelo céu em anéis, do polo para fora */
  const pulsa = (r: number) => f.eco((r / alcance) * 0.9);
  /* as estrelas, com o rastro de quem gira */
  const n = Math.round((mist(720, 460, lua) * Math.min(w, 1500 * u)) / (1352 * u));
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt(acaso(i + 2)) * alcance;
    const a = acaso(i + 500) * TAU + g;
    const x = p.x + Math.cos(a) * r;
    const y = p.y + Math.sin(a) * r;
    if (!vale(x, y)) continue;
    const z = acaso(i + 90) ** 3;
    const som = pulsa(r);
    const pisca = 0.72 + 0.28 * Math.sin(f.t * (0.6 + acaso(i)) + i * 3);
    const cor: Cor = i % 7 === 0 ? 1 : i % 11 === 0 ? 2 : 0;
    f.p(x, y, (0.8 + z * 1.4 + som * 0.9) * u, cor, (0.5 + z * 0.5) * pisca + som * 0.4);
    if (z > 0.45) {
      if (z > 0.7) f.luz(x, y, 11 * u, cor, 0.22 * pisca);
      const rastro = 7 + Math.round((som + Math.sin(f.troca * Math.PI)) * 12);
      for (let k = 1; k < rastro; k++) {
        const b = a - (k * 3.4 * u) / r;
        const [X, Y] = [p.x + Math.cos(b) * r, p.y + Math.sin(b) * r];
        if (vale(X, Y)) f.p(X, Y, 0.85 * u, cor, 0.4 * (1 - k / rastro));
      }
    }
  }
  /* a Via Láctea: um rio de grão fino, com a fenda escura no meio */
  if (via > 0.03)
    for (let i = 0; i < 2900; i++) {
      const v = acaso(i + 3000) * 2 - 1;
      const o = acaso(i + 6000) + acaso(i + 9000) + acaso(i + 12000) - 1.5;
      const escura = Math.abs(o - 0.1 * Math.sin(v * 7)) < 0.09 + 0.06 * Math.sin(v * 11);
      if (escura && i % 5) continue;
      const a = -0.52 + g * 0.35;
      const X = v * alcance * 0.95;
      const Y = o * 78 * u * (1 - Math.abs(v) * 0.35) + Math.sin(v * 3) * 12 * u;
      const x = d.x + 20 * u + X * Math.cos(a) - Y * Math.sin(a);
      const y = mist(d.topo, d.pe, 0.44) + X * Math.sin(a) + Y * Math.cos(a);
      if (!vale(x, y)) continue;
      const denso = Math.exp(-((o / 0.42) ** 2));
      f.p(
        x,
        y,
        (0.7 + acaso(i) * 0.5) * u,
        i % 6 ? 0 : i % 4 ? 1 : 2,
        via * (0.16 + denso * 0.5) * (0.8 + 0.2 * Math.sin(f.t * 0.5 + i)),
      );
    }
  if (via > 0.03 && !f.claro)
    for (let i = 0; i < 6; i++) {
      const v = (i / 5) * 2 - 1;
      f.luz(
        d.x + 20 * u + v * d.meia * 0.62,
        mist(d.topo, d.pe, 0.44) - v * d.meia * 0.3,
        92 * u,
        i % 2 ? 1 : 2,
        0.06 * via,
      );
    }
  if (lua > 0.02) {
    /* a lua cheia sai de trás da serra e sobe: bola de grãos, com os mares */
    const R = 39 * u;
    const x = d.x + d.meia * 0.2;
    const y = d.pe - (10 + 118 * liso(lua)) * u;
    if (!f.claro) f.luz(x, y, R * 4.2, 0, 0.17 * lua);
    for (let i = 0; i < 460; i++) {
      const q = Math.sqrt((i + 0.5) / 460);
      const [a, b] = [Math.cos(i * GIRO) * q, Math.sin(i * GIRO) * q];
      if (!vale(x + a * R, y + b * R)) continue;
      const mar = Math.sin(a * 2.7 + 1.4) * Math.sin(b * 2.5 + 1.1) + 0.45 * Math.sin(a * 6 - b * 4) > 0.42;
      const bola = Math.sqrt(1 - q * q);
      f.p(
        x + a * R,
        y + b * R,
        1.45 * u,
        mar ? 1 : 0,
        lua * (mar ? 0.5 : f.claro ? 0.24 + q ** 6 * 0.6 : 0.62 + bola * 0.36),
      );
    }
  }
  /* os meteoros: um de cada vez; na noite deles, mais seguidos */
  for (let k = 0; k < 3; k++) {
    const cada = k ? 9.5 : 26;
    const T = f.t + 14 + k * 4.1;
    const v = (T % cada) / 1.7;
    const forca = k ? meteoros : 1;
    if (v > 1 || forca < 0.03) continue;
    const s = acaso(Math.floor(T / cada) * 3 + k);
    const [x0, y0] = [d.x + (s * 1.5 - 0.5) * d.meia, mist(d.topo, d.pe, 0.08 + s * 0.25)];
    for (let i = 0; i < 38; i++) {
      const q = liso(v) - i * 0.011;
      if (q < 0) break;
      const [x, y] = [x0 - q * 250 * u, y0 + q * 92 * u];
      if (vale(x, y))
        f.p(x, y, (i ? 1.5 - i * 0.026 : 2.3) * u, i < 5 ? 0 : 1, forca * Math.sin(v * Math.PI) ** 0.6 * (1 - i / 38));
    }
  }
}

/** A constelação da vez: a linha sai da primeira estrela e vai ligando as outras. */
function constelacao(f: Folha, d: Fenda, l: Luneta) {
  const { u } = f;
  const { t, qual } = vez(f);
  const livre = 1 - liso(f.ocupado * 1.5);
  if (livre < 0.02) return;
  const vale = (x: number, y: number) => noCeu(d, x, y, 6 * u) && !naLuneta(l, x, y);
  for (const [k, c] of CONSTELACOES.entries()) {
    const e = c.e.map(([x, y]) => noGiro(f, d, c.em[0] + x, c.em[1] + y));
    const daVez = k === qual;
    const forca = daVez ? liso((t - 3.4) / 2) * (1 - liso((t - 18.6) / 2.6)) : 0;
    for (const [i, [x, y]] of e.entries()) {
      if (!vale(x, y)) continue;
      const z = c.e[i][2];
      const cresce = z * (1.5 + forca * 1.3) + 0.12 * Math.sin(f.t * 1.1 + i * 2) + f.som * 0.7;
      f.p(x, y, cresce * u, 0, 0.75 + forca * 0.25);
      f.luz(x, y, (9 + forca * 10) * u, forca > 0.3 ? 1 : 0, 0.2 + forca * 0.24);
      /* as pontas da estrela, só quando ela está ligada */
      if (forca > 0.05)
        for (let j = 1; j < 5; j++)
          for (const [a, b] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ])
            f.p(
              x + a * (2 + j * 2.3) * z * u,
              y + b * (2 + j * 2.3) * z * u,
              (1.2 - j * 0.17) * u,
              0,
              forca * (1 - j / 5.4) * livre,
            );
    }
    if (forca < 0.03) continue;
    for (const [i, [a, b]] of c.l.entries()) {
      const vai = lim((t - 4.8 - i * 1.05) / 1.05);
      const [[x0, y0], [x1, y1]] = [e[a], e[b]];
      const L = Math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2);
      const n = Math.round(L / (4.3 * u));
      for (let j = 2; j < (n - 1) * vai; j++) {
        const q = j / n;
        const [x, y] = [mist(x0, x1, q), mist(y0, y1, q)];
        const onde = (((q - f.t * 0.22 + i * 0.3) % 1) + 1) % 1;
        const corre = Math.exp(-((onde / 0.08) ** 2));
        if (vale(x, y)) f.p(x, y, (1.2 + corre * 0.7) * u, 1, forca * livre * (0.8 + corre * 0.2));
      }
      /* a ponta da linha, acesa enquanto anda */
      if (vai > 0 && vai < 1) f.luz(mist(x0, x1, vai), mist(y0, y1, vai), 13 * u, 1, 0.55 * forca * livre);
    }
    /* o fio de luz que vem dela até a lente */
    const [cx, cy] = noGiro(f, d, ...c.em);
    const [lx, ly] = [l.x + Math.cos(l.a) * (TUBO.frente + 6) * l.s, l.y + Math.sin(l.a) * (TUBO.frente + 6) * l.s];
    for (let i = 0; i < 74; i++) {
      const v = (acaso(i + 13) + f.t * 0.13) % 1;
      const abre = (acaso(i + 31) - 0.5) * mist(76, 40, v) * u;
      const x = mist(cx, lx, v) + abre * Math.sin(l.a);
      const y = mist(cy, ly, v) - abre * Math.cos(l.a);
      if (vale(x, y)) f.p(x, y, 0.95 * u, i % 3 ? 1 : 0, forca * livre * Math.sin(v * Math.PI) * 0.6);
    }
  }
}

/** Muito perto, fora de foco: uma roda dentada num canto e o corrimão no outro. */
function perto(f: Folha) {
  const { u, w } = f;
  const anda = -f.olhar * 28 * u;
  const a = f.t * 0.03;
  for (let i = 0; i < 30; i++) {
    const g = (i / 30) * TAU + a;
    f.luz(
      -12 * u + anda + Math.cos(g) * 88 * u,
      f.chao + 40 * u + Math.sin(g) * 88 * u,
      (i % 2 ? 17 : 24) * u,
      i % 2 ? 0 : 1,
      0.12,
    );
  }
  for (let i = 0; i < 9; i++) f.luz(w - i * 17 * u + 20 * u + anda, f.chao + (2 + i * 2.4) * u, 15 * u, 0, 0.1);
  for (let k = 0; k < 2; k++)
    for (let i = 0; i < 4; i++) f.luz(w - (14 + k * 66) * u + anda, f.chao + (12 + i * 13) * u, 12 * u, 0, 0.09);
}

const cena: CenaViva = {
  chao(f) {
    const d = fenda(f);
    assoalho(f, d, luneta(f, d));
  },
  lugar(f) {
    const d = fenda(f);
    const l = luneta(f, d);
    serra(f, d, l);
    ceu(f, d, l);
    constelacao(f, d, l);
    cupula(f, d, l);
    montagem(f, l);
    telescopio(f, l);
    armilar(f);
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'palavra:304', solto: true, tamanho: 0.98 } /* a estrela cadente */,
    vazio: { gravura: 'palavra:303', solto: true, tamanho: 0.94 } /* só a lua no céu */,
    ouvir: { gravura: 'palavra:1144', tamanho: 0.96 } /* a antena que escuta o espaço */,
    ler: { gravura: 'palavra:1217', solto: true, tamanho: 0.98 } /* a carta do céu */,
    jogar: { gravura: 'palavra:417', solto: true, tamanho: 0.98 } /* o foguete */,
  },
  tempos: [2.2, 1.2],
  pe: (f) => piso(f) + 14 * f.u,
  /* as estrelas do céu: os grãos se juntam em poucas delas */
  materia: (f, a, b) => {
    const d = fenda(f);
    const c = CONSTELACOES[Math.floor(b * 3.999)];
    const e = c.e[Math.floor(a * c.e.length * 0.999)];
    return noGiro(f, d, c.em[0] + e[0], c.em[1] + e[1]);
  },
  viaja(f, g, mx, my, e, s) {
    const d = fenda(f);
    const p = polo(f, d);
    if (f.indo > 0) {
      /* da estrela até a figura em linha reta, em fila, como quem liga os pontos; a reta chega girando com o céu */
      const k = liso(lim(e * 1.35 - s * 0.35));
      const a = (1 - k) * 0.5;
      const [X, Y] = [mist(mx, g.x, k) - f.lugar.x, mist(my, g.y, k) - f.lugar.y];
      g.x = f.lugar.x + X * Math.cos(a) - Y * Math.sin(a);
      g.y = f.lugar.y + X * Math.sin(a) + Y * Math.cos(a);
      return;
    }
    /* desfeito, volta para o céu em rastro de estrela: um arco em volta do polo */
    const v = 1 - e;
    const [X, Y] = [g.x - p.x, g.y - p.y];
    const a = v * v * (0.5 + s * 0.9);
    const r = 1 + v * (s - 0.35) * 0.7;
    g.x = p.x + (X * Math.cos(a) - Y * Math.sin(a)) * r;
    g.y = p.y + (X * Math.sin(a) + Y * Math.cos(a)) * r;
    g.r *= 1 - v * 0.4;
  },
  mexe(f, g, x, y, s, l) {
    /* boia, como o que não pesa */
    g.y += Math.sin(f.t * 0.6) * l * 0.008;
    g.x += Math.sin(f.t * 0.43 + y) * l * 0.004;
    /* algumas bolinhas são estrelas: cintilam uma de cada vez */
    if (s > 0.93) {
      const b = Math.max(0, Math.sin(f.t * (0.8 + ((s * 37) % 0.6)) + s * 500)) ** 3;
      g.r *= 1 + b * 0.9;
      g.a = Math.min(1, g.a + b * 0.45);
      if (b > 0.5) g.cor = 0;
    }
    /* e um ponteiro de luz dá a volta nele, no passo da roda dentada */
    const a = Math.atan2(y, x) - f.t * 0.5;
    const varre = lim(Math.cos(a)) ** 14 * Math.min(1, Math.sqrt(x * x + y * y) * 4);
    g.a = Math.min(1, g.a + varre * 0.26);
    g.r *= 1 + varre * 0.16;
  },
};
export default cena;
