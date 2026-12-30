import { acaso, GIRO, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Folha } from '../tipos';

/**
 * AREIA: a praia vista de lado, com o chão cortado para se ver o que ele guarda. À esquerda o mar entra em lâmina, apaga as marcas do
 * vento e volta; o vento as redesenha. À direita a duna, que solta grãos da crista, e o coqueiro. Debaixo, em camadas, o que ficou
 * enterrado: uma ânfora, um caracol de pedra, um peixe. Quando o caranguejo passa por cima, a areia escorre e o que está ali acende.
 *
 * O dia anda, devagar: a manhã de sol, a tarde de vento e o poente com o farol.
 */
/** Quanto vale agora cada hora do dia (0 a 1): um minuto cada, com a passagem macia. */
const hora = (f: Folha, k: number) => {
  const d = Math.abs(((((f.t / 60 + 0.22 - k) % 3) + 3) % 3) - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const VENTO = 1;
const POENTE = 2;
/** No escuro o que está na luz tem mais tinta; no papel, o que está na sombra. */
const tom = (f: Folha, luz: number) => (f.claro ? 0.94 - 0.7 * lim(luz) : 0.12 + 0.88 * lim(luz));

const nivel = (f: Folha) => f.chao - 62 * f.u;
const horizonte = (f: Folha) => nivel(f) - Math.min(84 * f.u, (nivel(f) - f.topo) * 0.42);
/** O vento de agora, neste ponto: a brisa, a tarde de vento, o som, e a rajada de quando a tela troca. */
const vento = (f: Folha, x: number) =>
  0.28 +
  0.12 * Math.sin(f.t * 0.6 + (x / f.u) * 0.006) +
  hora(f, VENTO) * (0.42 + 0.2 * Math.sin(f.t * 0.9 - (x / f.u) * 0.005)) +
  f.eco(Math.abs(x - f.lugar.x) / (800 * f.u)) * 0.7 +
  Math.sin(f.troca * Math.PI) * 0.8;

/* ── A maré: uma lâmina a cada quinze segundos, e cada uma vai até um lugar ── */
const CICLO = 15;
const SOBE = 3.6;
const DESCE = 6;
interface Mare {
  t: number;
  de: number;
  ate: number;
  /** Até onde a água chega agora. */
  x: number;
}
function mare(f: Folha): Mare {
  const T = f.t + 11.4;
  const n = Math.floor(T / CICLO);
  const t = T - n * CICLO;
  const de = f.w * 0.235;
  const ate = f.w * (0.37 + acaso(n + 5) * 0.045) + f.som * 40 * f.u;
  const a = t < SOBE ? liso(t / SOBE) : 1 - liso((t - SOBE) / DESCE);
  return { t, de, ate, x: mist(de, ate, a) };
}
/** Há quantos segundos a água saiu deste ponto; 0 com ela em cima, e muito para onde ela não chega. */
const seco = (m: Mare, x: number) => {
  const r = (x - m.de) / (m.ate - m.de);
  if (r >= 1) return 99;
  if (r <= 0 || x < m.x) return 0;
  const saiu = m.t - SOBE - DESCE * (1 - r);
  return saiu > 0 ? saiu : m.t + CICLO - SOBE - DESCE * (1 - r);
};
/** A linha da areia: desce para dentro do mar, é plana no meio e sobe na duna. */
const solo = (f: Folha, x: number) => {
  const q = 1 - x / (f.w * 0.36);
  const v = (x / f.w - 0.6) / 0.4;
  const duna = v <= 0 ? 0 : v < 0.6 ? liso(v / 0.6) : 1 - 0.62 * liso((v - 0.6) / 0.4);
  return nivel(f) + ((q > 0 ? 42 * q ** 1.3 : 0) - 74 * duna + Math.sin((x / f.u) * 0.012) * 2.2) * f.u;
};
/** As marcas do vento na areia seca. */
const marcas = (f: Folha, m: Mare, x: number) =>
  Math.sin((x / f.u) * 0.2 + Math.sin((x / f.u) * 0.021) * 2 - f.t * 0.12) * 1.9 * liso(seco(m, x) / 8) * f.u;

/* ── O caranguejo: sai de um buraco, atravessa de lado e entra no outro ── */
const PASSEIO = 29;
function caranguejo(f: Folha) {
  const T = f.t + 1.2;
  const n = Math.floor(T / PASSEIO);
  const t = T - n * PASSEIO;
  const [a, b] = n % 2 ? [0.735, 0.585] : [0.585, 0.735];
  const anda = lim((t - 2.4) / 13);
  /* anda e para, anda e para */
  const q = lim(anda + Math.sin(anda * TAU * 3) * 0.045);
  const fora = liso(t / 2) * (1 - liso((t - 16) / 2.2));
  return { x: mist(a, b, q) * f.w, fora, t, anda: anda > 0 && anda < 1 ? 1 : 0, lado: b > a ? 1 : -1 };
}
type Bicho = ReturnType<typeof caranguejo>;

/* ── O que está enterrado ── */
const guardados = (f: Folha) => {
  const largo = f.w > 700 * f.u;
  return [
    { x: 0.315, y: 40, r: 30, qual: 'anfora' },
    { x: 0.5, y: 38, r: 27, qual: 'caracol' },
    { x: 0.665, y: 52, r: 31, qual: 'peixe' },
    { x: 0.86, y: 62, r: 22, qual: 'estrela' },
  ]
    .filter((_, i) => largo || i % 2 === 1)
    .map((g) => ({ ...g, X: g.x * f.w - f.olhar * 3 * f.u, Y: solo(f, g.x * f.w) + g.y * f.u, R: g.r * f.u }));
};
type Guardado = ReturnType<typeof guardados>[number];

function corte(f: Folha, m: Mare, c: Bicho, l: readonly Guardado[]) {
  const { u, w } = f;
  const passo = 6.6 * u;
  for (let k = 0; k < 24; k++)
    for (let i = 0; i * passo < w; i++) {
      const s = acaso(i + k * 217);
      const x = (i + (k % 2) * 0.5 + (s - 0.5) * 0.7) * passo;
      if (x < 0 || x > w) continue;
      const y0 = solo(f, x);
      const fundo = k * 6.2 + ((s * 13) % 1) * 3;
      let y = y0 + (3 + fundo) * u + marcas(f, m, x) * Math.exp(-k * 0.5);
      if (y > f.chao + 56 * u) continue;
      if (l.some((g) => (x - g.X) ** 2 + ((y - g.Y) * 1.15) ** 2 < g.R * g.R * 1.12)) continue;
      /* o som desce pelas camadas, do meio para os lados */
      const som = f.eco((Math.abs(x - f.lugar.x) / u) * 0.0012 + k * 0.035);
      y -= som * Math.sin(k * 0.9 - f.t * 7) * 6 * u;
      const veio = fundo + Math.sin((x / u) * 0.0068 + 1) * 10 + Math.sin((x / u) * 0.021) * 3.4;
      const camada = Math.floor(veio / 21);
      const linha = Math.abs(veio / 21 - camada - 0.06) < 0.13;
      if (!linha && (s * 71) % 1 < [0.1, 0.42, 0.18, 0.5, 0.3][((camada % 5) + 5) % 5]) continue;
      const enxuto = seco(m, x);
      const molha = Math.exp(-enxuto / 5) * Math.exp(-k / 5);
      const cai = Math.exp(-(((x - c.x) / (34 * u)) ** 2)) * c.fora;
      const luz = (linha ? 0.62 : 0.3 + 0.14 * (((camada % 3) + 3) % 3)) + som * 0.4 + cai * 0.3 - molha * 0.12;
      const agua = molha > 0.25 && (s * 37) % 1 < molha * 0.6;
      f.p(
        x,
        y,
        (0.85 + ((s * 29) % 1) * 0.75 + (linha ? 0.2 : 0)) * u,
        agua ? 2 : (s * 53) % 1 > 0.93 || (linha && camada % 2) ? 1 : 0,
        tom(f, luz) * (f.claro ? 0.72 : 0.78),
      );
    }
  /* a pele da praia: a linha acesa, que desenha as marcas do vento */
  for (let x = 0; x < w; x += 3.9 * u) {
    const y = solo(f, x) + marcas(f, m, x);
    const face = marcas(f, m, x + 3 * u) - marcas(f, m, x - 3 * u);
    const molhado = Math.exp(-seco(m, x) / 3);
    f.p(x, y, 1.45 * u, molhado > 0.5 ? 2 : 0, f.claro ? 0.72 + face / u / 5 : 0.8 - face / u / 5);
    f.p(x + 2 * u, y + 3.4 * u, 1.15 * u, 0, tom(f, 0.55 + molhado * 0.3) * 0.8);
    f.cobre(x, y, 2.4 * u);
  }
  /* o fio de areia que escorre do buraco do caranguejo */
  for (let i = 0; i < 26; i++) {
    const v = (f.t * 0.7 + i / 26) % 1;
    f.p(c.x + (acaso(i) - 0.5) * (4 + v * 14) * u, solo(f, c.x) + (4 + v * 50) * u, 1.2 * u, 1, c.fora * (1 - v) * 0.9);
  }
}

function enterrados(f: Folha, c: Bicho, l: readonly Guardado[]) {
  const { u } = f;
  for (const g of l) {
    /* acende com o caranguejo em cima, com o som, e sozinho de vez em quando */
    const passa = Math.exp(-(((g.X - c.x) / (80 * u)) ** 2)) * c.fora;
    const brilho = lim(0.5 + passa * 0.5 + f.eco(0.25) * 0.5 + 0.12 * Math.sin(f.t * 0.45 + g.x * 20));
    if (brilho > 0.65) f.luz(g.X, g.Y, g.R * 2, 1, (brilho - 0.65) * 0.5);
    const poe = (x: number, y: number, r: number, luz: number, cor: 0 | 1 = 1) =>
      f.p(g.X + x * g.R, g.Y + y * g.R, r * u, cor, tom(f, luz) * (0.55 + brilho * 0.45));
    if (g.qual === 'caracol')
      for (let i = 0; i < 150; i++) {
        const v = i / 150;
        const a = v ** 0.72 * TAU * 2.7 - 0.6;
        const r = 0.085 * Math.exp((a + 0.6) * 0.145);
        const j = (i % 3) - 1;
        poe(
          Math.cos(a) * r * (1 + j * 0.19),
          Math.sin(a) * r * (1 + j * 0.19),
          1.3,
          0.55 - j * 0.32 - Math.sin(a) * 0.2,
          j ? 1 : 0,
        );
      }
    else if (g.qual === 'anfora')
      for (let j = 0; j < 14; j++) {
        const v = j / 13;
        const meia = v < 0.2 ? 0.2 + (v < 0.07 ? 0.08 : 0) : 0.14 + 0.42 * Math.sin(((v - 0.2) / 0.8) ** 0.75 * 2.75);
        const n = Math.max(2, Math.round(meia * 15));
        for (let i = 0; i <= n; i++) {
          const k = (i / n) * 2 - 1;
          const [x, y] = [k * meia, v * 1.9 - 0.95];
          poe(x * 0.88 - y * 0.47, x * 0.47 + y * 0.88, 1.5, 1 - Math.abs(k + 0.35) * 0.6, j === 5 || j === 8 ? 0 : 1);
        }
        if (j > 1 && j < 6)
          for (const lado of [-1, 1]) {
            const [x, y] = [lado * (0.36 + Math.sin(((j - 1) / 5) * Math.PI) * 0.17), v * 1.9 - 0.95];
            poe(x * 0.88 - y * 0.47, x * 0.47 + y * 0.88, 1.3, 0.6);
          }
      }
    else if (g.qual === 'peixe') {
      for (let i = 0; i < 26; i++) {
        const v = i / 25;
        const y = Math.sin(v * 3) * -0.09;
        poe(v * 1.5 - 0.55, y, 1.45, 0.85, 0);
        if (i % 2 === 0 && i < 22)
          for (const lado of [-1, 1])
            for (let k = 1; k < 5; k++) {
              const l_ = Math.sin(v ** 0.7 * 2.7) * 0.4;
              poe(v * 1.5 - 0.55 + k * 0.035, y + (lado * k * l_) / 4, 1.05, 0.7 - k * 0.09, 0);
            }
      }
      for (let i = 0; i < 26; i++) {
        const a = i * GIRO;
        const q = Math.sqrt(i / 26);
        if (i !== 6) poe(-0.72 + Math.cos(a) * q * 0.24, Math.sin(a) * q * 0.22, 1.2, 0.7 - Math.sin(a) * q * 0.4, 0);
      }
      for (let i = 0; i < 12; i++) {
        const k = (i % 6) / 5;
        poe(0.95 + k * 0.17, (i < 6 ? -1 : 1) * k * 0.32, 1.2, 0.7, 0);
      }
    } else
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 8; j++)
          for (const k of [-1, 0, 1]) {
            const a = (i / 5) * TAU + 0.35;
            const q = j / 7;
            const larga = k * 0.2 * (1 - q) ** 0.8;
            poe(
              Math.cos(a) * q - Math.sin(a) * larga,
              Math.sin(a) * q + Math.cos(a) * larga,
              k ? 1.25 : 1.05,
              0.62 - k * 0.28,
            );
          }
  }
}

/** O mar de perto: o corpo d'água cortado, a lâmina que sobe a praia e a espuma na ponta dela. */
function lamina(f: Folha, m: Mare) {
  const { u } = f;
  const alto = nivel(f) + 8 * u;
  const nasce = (x: number) =>
    alto +
    (Math.sin((x / u) * 0.024 - f.t * 1.1) * 3 +
      Math.sin((x / u) * 0.05 + f.t * 0.8) * 1.4 -
      f.eco((m.x - x) / (500 * u)) * 24) *
      u;
  for (let x = 1; x < m.x; x += 5.2 * u) {
    const pe = solo(f, x);
    /* onde a praia já é mais alta que o mar, a lâmina é só um filme de água */
    const filme = pe - (1 + 6 * liso((m.x - x) / (120 * u))) * u;
    const y0 = Math.min(nasce(x), filme);
    f.p(x, y0, 1.5 * u, Math.sin((x / u) * 0.06 - f.t) > 0.5 ? 0 : 2, 0.95);
    for (let y = y0 + 4.6 * u, k = 1; y < pe; y += 5 * u, k++) {
      const brilho = Math.sin((x / u) * 0.05 + k * 1.3 + f.t * 0.6) * Math.sin((x / u) * 0.017 - k * 0.6 + f.t * 0.3);
      f.p(x + (k % 2) * 2.6 * u, y, 1.15 * u, 2, 0.34 + 0.4 * lim(brilho) - k * 0.012);
    }
    f.cobre(x, y0, 3 * u);
  }
  /* a espuma: ferve na ponta e fica para trás em renda quando a água volta */
  for (let i = 0; i < 130; i++) {
    const s = acaso(i + 21);
    const atras = (s ** 1.4 * 150 - 5 * acaso(i + 50)) * u;
    const x = m.x - atras + Math.sin(f.t * 1.2 + i) * 2 * u;
    if (x < 0) continue;
    const some = m.t < SOBE + 1 ? 1 : 1 - liso((m.t - SOBE - 1) / 5);
    f.p(
      x,
      Math.min(nasce(x), solo(f, x)) - (1 + acaso(i + 4) * 8 * (1 - s) * lim((s + 0.08) * 6)) * u,
      (1 + acaso(i + 9) * 1.1) * u,
      0,
      some * (0.95 - s * 0.6),
    );
  }
}

function bicho(f: Folha, c: Bicho) {
  if (c.fora < 0.03) return;
  const { u } = f;
  const t = 13 * u;
  const chao = solo(f, c.x);
  const incl = Math.atan2(solo(f, c.x + 10 * u) - solo(f, c.x - 10 * u), 20 * u);
  const x = c.x;
  const y = chao - t * 0.85 * c.fora + t * 0.6 * (1 - c.fora) - (c.anda ? Math.abs(Math.sin(f.t * 9)) * 1.2 * u : 0);
  const poe = (a: number, b: number, r: number, luz: number, cor: 0 | 1 = 1) => {
    const X = x + (a * Math.cos(incl) - b * Math.sin(incl)) * t;
    const Y = y + (a * Math.sin(incl) + b * Math.cos(incl)) * t;
    if (Y < chao + 2 * u) f.p(X, Y, r * u, cor, tom(f, luz) * c.fora);
  };
  for (let i = 0; i < 46; i++) {
    const q = Math.sqrt((i + 0.5) / 46);
    const [a, b] = [Math.cos(i * GIRO) * q, Math.sin(i * GIRO) * q];
    poe(a * 1.12, b * 0.6, 1.35, 0.68 - b * 0.42);
  }
  for (const lado of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const passo = c.anda ? Math.sin(f.t * 9 + k * 2.1 + lado) * 0.16 : 0;
      for (let i = 0; i < 6; i++) {
        const q = i / 5;
        poe(lado * (0.8 + q * (0.62 + k * 0.16) + passo * q), 0.2 - Math.sin(q * 2.2) * 0.42 + q * 0.72, 1.15, 0.5);
      }
    }
    /* as pinças acenam, uma de cada vez */
    const acena = 0.18 * Math.sin(f.t * 1.7 + lado * 1.4);
    for (let i = 0; i < 4; i++) poe(lado * (0.92 + i * 0.1), -0.3 - i * 0.14, 1.2, 0.7);
    for (let i = 0; i < 14; i++) {
      const a = -2.2 + (i / 13) * 4.6;
      poe(lado * (1.32 + Math.cos(a) * 0.3), -0.98 - acena + Math.sin(a) * 0.3, i % 13 ? 1.35 : 1.6, 0.85);
    }
    for (let i = 0; i < 3; i++) poe(lado * 0.3, -0.62 - i * 0.14, i === 2 ? 1.8 : 1, 0.95, 0);
  }
  /* a areia que ele joga ao sair e ao entrar */
  const cava = Math.max(Math.exp(-(((c.t - 0.9) / 0.8) ** 2)), Math.exp(-(((c.t - 17) / 0.9) ** 2)));
  if (cava > 0.03)
    for (let i = 0; i < 34; i++) {
      const v = (f.t * 1.4 + acaso(i)) % 1;
      const a = (acaso(i + 8) - 0.5) * 60 * v;
      f.p(x + a * u, chao - Math.sin(v * Math.PI) * (12 + acaso(i + 3) * 20) * u, 1.2 * u, i % 3 ? 0 : 1, cava * 0.9);
    }
}

/** O coqueiro: tronco em anéis e palmas cheias, com os folíolos caindo dos dois lados da nervura. */
function coqueiro(f: Folha, x0: number, topoY: number, s: number, forca: number) {
  const { u } = f;
  const v = vento(f, x0);
  const pe = solo(f, x0) + 4 * u;
  const alto = pe - topoY;
  const em = (q: number) => [x0 - Math.sin(q * 1.5) * alto * 0.2 + v * q * q * 7 * u, pe - alto * q] as const;
  for (let y = 0; y < alto; y += 3.7 * u) {
    const [X, Y] = em(y / alto);
    const meia = (5.4 - (y / alto) * 2) * s;
    const anel = Math.round(y / (3.7 * u)) % 4 === 0;
    for (let j = -2; j <= 2; j++)
      f.p(
        X + (j / 2) * meia * u,
        Y + ((j * j) / 4) * 1.6 * u,
        1.35 * u,
        0,
        forca * tom(f, (anel ? 0.25 : 0.62) - j * 0.17),
      );
  }
  const [cx, cy] = em(1);
  for (let k = 0; k < 9; k++) {
    const a = -2.98 + (k / 8) * 2.8 + v * 0.1 + Math.sin(f.t * 1.1 + k * 1.3) * 0.035;
    const l = (74 + (k % 3) * 13) * s * u;
    const n = Math.round(l / (6.2 * u));
    for (let i = 1; i <= n; i++) {
      const q = i / n;
      const X = cx + Math.cos(a) * l * q + v * q * q * 14 * u;
      const Y = cy + Math.sin(a) * l * q * 0.8 + q * q * l * 0.72;
      f.p(X, Y, 1.35 * u, 0, forca * tom(f, 0.9));
      const cai = Math.sin(Math.min(1, q * 1.25 + 0.12) * Math.PI) * 17 * s;
      for (const lado of [-1, 1])
        for (let j = 1; j < 5; j++) {
          const d = j / 4;
          f.p(
            X + (lado * d * cai * 0.5 + d * v * 5) * u,
            Y + (d * cai * (lado < 0 ? 0.75 : 1) - (1 - d) * 1.5) * u,
            (1.3 - d * 0.35) * u,
            (i + k) % 5 ? 0 : 1,
            forca * tom(f, lado < 0 ? 0.72 - d * 0.22 : 0.4 - d * 0.16) * 0.92,
          );
        }
    }
  }
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < 16; i++) {
      const q = Math.sqrt((i + 0.5) / 16) * 5.6 * s;
      const [a, b] = [Math.cos(i * GIRO) * q, Math.sin(i * GIRO) * q];
      f.p(
        cx + ((k - 1) * 9 * s + a) * u,
        cy + (7 + (k % 2) * 4 + b) * u,
        1.3 * u,
        1,
        forca * tom(f, 0.6 - b * 0.07 - a * 0.03),
      );
    }
}

/** O mar ao longe, o morro com o farol, o céu e o que passa nele. */
function longe(f: Folha) {
  const { u, w } = f;
  const hz = horizonte(f);
  const perto = nivel(f) + 12 * u;
  const poente = hora(f, POENTE);
  const sx = w * 0.37 - f.olhar * 2 * u;
  const sy = mist(mist(f.topo, hz, 0.42), hz - 5 * u, liso(poente));
  /* as ondas chegam: cada fileira nasce no horizonte e se abre ao vir */
  const FILAS = 21;
  for (let k = 0; k < FILAS; k++) {
    const q = (k + ((f.t * 0.09) % 1)) / FILAS;
    const id = k - Math.floor(f.t * 0.09);
    const y = hz + (perto - hz) * q ** 1.6;
    const passo = (5 + q * 3) * u;
    const aberta = Math.min(1, q * 9) * Math.min(1, (1 - q) * 7);
    for (let x = ((((id * 0.37) % 1) + 1) % 1) * passo; x < w; x += passo) {
      const o = Math.sin((x / u) * (0.03 - q * 0.014) + id * 2.3) + Math.sin((x / u) * 0.011 + id * 5.1 + f.t * 0.2);
      const Y = y - o * q * 3.4 * u - f.eco(1.3 - q) * q * 14 * Math.max(0, o) * u;
      if (f.escondido(x, Y)) continue;
      const espuma = o > 1.32 && q > 0.3;
      const coluna =
        Math.exp(-(((x - sx) / ((18 + q * 66) * u)) ** 2)) * lim(0.8 + Math.sin(x * 0.2 + id * 3 + f.t * 1.2) * 0.8);
      const cor = coluna > 0.3 ? 1 : espuma ? 0 : 2;
      f.p(
        x,
        Y,
        (0.85 + q * 0.6 + (espuma ? 0.25 : 0)) * u,
        cor,
        aberta * (coluna > 0.3 ? 0.5 + coluna * 0.5 : espuma ? 0.85 : 0.2 + 0.5 * lim(o * 0.4 + 0.45)),
      );
    }
  }
  /* o morro, com o farol na ponta */
  const morro = (x: number) => {
    const v = (x + f.olhar * 4 * u) / u;
    return (58 * liso(1.15 - v / 270) + Math.sin(v * 0.05) * 5 + Math.sin(v * 0.13) * 2) * u * liso((262 - v) / 40);
  };
  const fx = 196 * u - f.olhar * 4 * u;
  const fy = hz - morro(fx);
  for (let x = 0; x < 262 * u; x += 5.4 * u) {
    const h = morro(x);
    for (let y = 0, j = 0; y < h; y += 5.4 * u, j++) {
      const X = x + (j % 2) * 2.7 * u;
      const face = (morro(X + 8 * u) - morro(X - 8 * u)) / (16 * u);
      if (!f.escondido(X, hz - y)) f.p(X, hz - y, 1.05 * u, 0, tom(f, 0.42 - face * 0.6 + (y / h) * 0.35) * 0.62);
    }
  }
  for (let j = 0; j < 12; j++)
    for (let i = -2; i <= 2; i++) {
      const topo = j > 9;
      if (topo && Math.abs(i) > 1) continue;
      const faixa = Math.floor(j / 3) % 2;
      f.p(
        fx + i * (2.6 - j * 0.1) * u,
        fy - j * 3.5 * u,
        1.3 * u,
        faixa ? 1 : 0,
        topo ? 1 : tom(f, 0.6 + i * 0.16) * 0.85,
      );
    }
  if (poente > 0.02) {
    /* o facho gira devagar: abre para cá, fecha para lá */
    const a = f.t * 0.42;
    const ly = fy - 38 * u;
    f.luz(fx, ly, (22 + 20 * Math.max(0, Math.sin(a))) * u, 1, 0.4 * poente);
    for (let i = 1; i < 60; i++) {
      const q = i / 60;
      const X = fx + Math.cos(a) * q * 330 * u;
      for (const j of [-1, 0, 1])
        f.p(
          X,
          ly + (j * q * 17 + q * 6) * u,
          (0.9 + q * 0.5) * u,
          1,
          poente * (1 - q) ** 1.4 * 0.34 * Math.abs(Math.cos(a)),
        );
    }
  }
  /* o sol: bola de grãos; no poente ele encosta na água e cresce */
  const R = mist(25, 36, poente) * u;
  if (!f.claro) f.luz(sx, sy, R * 4.6, 1, 0.16 + poente * 0.08);
  else f.luz(sx, sy, R * 3.6, 1, 0.12);
  for (let i = 0; i < 230; i++) {
    const q = Math.sqrt((i + 0.5) / 230);
    const [a, b] = [Math.cos(i * GIRO) * q, Math.sin(i * GIRO) * q];
    const Y = sy + b * R;
    if (Y < hz && !f.escondido(sx + a * R, Y)) f.p(sx + a * R, Y, 1.4 * u, 1, 0.62 + 0.3 * q + b * 0.08);
  }
  /* as nuvens: claras em cima, com a barriga na sombra */
  for (let k = 0; k < 5; k++) {
    const largo = (74 + acaso(k + 2) * 70) * u;
    const X0 =
      ((((acaso(k + 6) * w + k * w * 0.23 + f.t * (2 + k * 0.5) * u) % (w + largo * 2)) + w + largo * 2) %
        (w + largo * 2)) -
      largo;
    const Y0 = mist(f.topo + 18 * u, hz - 46 * u, acaso(k + 31));
    for (let i = 0; i < 120; i++) {
      const v = acaso(i + k * 90) * 2 - 1;
      const cheia = Math.sqrt(1 - v * v) * (0.6 + 0.4 * Math.abs(Math.sin(v * 5 + k)));
      const h = acaso(i + k * 90 + 400);
      f.p(
        X0 + v * largo * 0.6,
        Y0 - h * cheia * 22 * u,
        1.2 * u,
        poente > 0.5 && h < 0.4 ? 1 : 0,
        (0.16 + h * 0.5) * cheia,
      );
    }
  }
  if (poente > 0.02)
    for (let i = 0; i < 90; i++) {
      const y = mist(f.topo, hz - 40 * u, acaso(i + 71) ** 1.4);
      f.p(acaso(i + 12) * w, y, (0.8 + acaso(i) * 0.7) * u, 0, poente * (0.25 + 0.4 * Math.sin(f.t * 0.5 + i) ** 2));
    }
  /* de vez em quando, três gaivotas atravessam a praia */
  const v = ((f.t + 5) % 33) / 17;
  if (v < 1)
    for (let k = 0; k < 3; k++) {
      const X = mist(-60 * u, w + 80 * u, v) - k * 44 * u;
      const Y = mist(f.topo + 44 * u, f.topo + 26 * u, v) + (Math.sin(f.t * 0.8 + k) * 9 + k * 13 - k * k * 10) * u;
      const bate = Math.sin(f.t * 3.1 + k * 1.7) * 0.5 + 0.2;
      const s = 1 - k * 0.16;
      for (const lado of [-1, 1])
        for (let i = 0; i < 10; i++) {
          const q = i / 9;
          const asa = -Math.sin(q * 2.1) * (6 + bate * 9) + q * q * 7 * (0.4 + bate);
          for (const j of [0, 1])
            if (!j || i < 7)
              f.p(
                X + lado * (1.5 + q * 19) * s * u,
                Y + (asa + j * 2.6) * s * u,
                (1.5 - q * 0.5) * s * u,
                0,
                j ? tom(f, 0.4) : 0.95,
              );
        }
      for (let i = -2; i < 4; i++) f.p(X + i * 2 * s * u, Y + 1.5 * u, 1.7 * s * u, i === 3 ? 1 : 0, 0.95);
    }
}

/** O capim da duna e o que o vento leva: grãos que saltam rente à praia e a pluma da crista. */
function solto(f: Folha) {
  const { u, w } = f;
  for (let i = 0; i < 46; i++) {
    const x = w * (0.73 + acaso(i + 3) * 0.27);
    const h = (15 + acaso(i + 8) * 25) * u;
    const deita = vento(f, x) * 13 * u + (acaso(i) - 0.5) * 11 * u;
    for (let y = 0; y < h; y += 3.7 * u) {
      const q = y / h;
      f.p(
        x + deita * q * q,
        solo(f, x) - y + q * q * deita * 0.25,
        (1.4 - q * 0.5) * u,
        i % 7 ? 0 : 1,
        tom(f, 0.3 + q * 0.6) * 0.9,
      );
    }
  }
  const n = Math.round((w / u) * (0.12 + hora(f, VENTO) * 0.16));
  for (let i = 0; i < n; i++) {
    const s = acaso(i + 40);
    const x = (acaso(i) * w + f.t * (34 + s * 60) * u) % w;
    if (x < w * 0.38) continue;
    const pulo = Math.abs(Math.sin(f.t * (0.8 + s) + i * 2.4)) * (3 + s * 15) * (0.4 + vento(f, x));
    f.p(x, solo(f, x) - pulo * u, (0.8 + s * 0.6) * u, i % 5 ? 0 : 1, 0.35 + s * 0.4);
  }
  for (let i = 0; i < 230; i++) {
    const s = acaso(i + 900);
    const v = (f.t * (0.13 + s * 0.12) + acaso(i + 600)) % 1;
    const x0 = w * (0.76 + acaso(i + 300) * 0.09);
    const forca = lim(vento(f, x0) * 1.15);
    const x = x0 + v * (70 + s * 210) * u * forca;
    f.p(
      x,
      solo(f, x0) - (Math.sin(v * 2.2) * (6 + s * 30) * forca - v * v * 26) * u,
      (0.8 + s * 0.65) * u,
      i % 4 ? 0 : 1,
      forca * (1 - v) * Math.min(1, v * 8) * 0.85,
    );
  }
}

/** Muito perto, fora de foco: a palma de um canto e o monte de areia do outro. */
function perto(f: Folha) {
  const { u, w } = f;
  const anda = -f.olhar * 28 * u;
  for (let g = 0; g < 4; g++) {
    const a = 0.1 + g * 0.4 + vento(f, 0) * 0.05;
    for (let i = 0; i < 10; i++) {
      const q = i / 9;
      const l = (170 - g * 18) * u;
      f.luz(
        anda - 40 * u + Math.cos(a) * q * l,
        f.topo - 26 * u + Math.sin(a) * q * l + q * q * 26 * u,
        (8 + Math.sin(q * 3) * 15) * u,
        0,
        f.claro ? 0.12 : 0.1,
      );
    }
  }
  for (let i = 0; i < 12; i++)
    f.luz(w + anda + (30 - i * 15) * u, f.chao + (14 + i * 4.2) * u, (32 - i) * u, i % 4 ? 0 : 1, 0.1);
}

const cena: CenaViva = {
  chao(f) {
    const m = mare(f);
    const c = caranguejo(f);
    const l = guardados(f);
    corte(f, m, c, l);
    enterrados(f, c, l);
  },
  lugar(f) {
    const { u, w } = f;
    lamina(f, mare(f));
    longe(f);
    coqueiro(f, w * 0.955 - f.olhar * 10 * u, f.topo + 52 * u, Math.min(1, w / (620 * u)), 1);
    if (w > 700 * u) coqueiro(f, w * 0.845 - f.olhar * 7 * u, f.topo + 92 * u, 0.68, 0.66);
    solto(f);
    bicho(f, caranguejo(f));
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'palavra:324', tamanho: 1.04 } /* o castelo pronto */,
    vazio: { gravura: 'palavra:774', tamanho: 0.8 } /* o balde, à espera de areia */,
    ouvir: { gravura: 'palavra:799', tamanho: 0.8 } /* a concha, que guarda o som do mar */,
    ler: { gravura: 'palavra:319', tamanho: 0.98 } /* a sombra do guarda-sol */,
    jogar: { gravura: 'palavra:759', solto: true, tamanho: 0.92 } /* a pipa */,
  },
  tempos: [2.3, 1.2],
  pe: (f) => nivel(f) + 9 * f.u,
  /* a areia de cima da ampulheta: um monte no ar, em funil */
  materia: (f, a, b) => {
    const q = Math.sqrt(b);
    return [f.lugar.x + (a - 0.5) * 210 * q * f.u, f.topo + (46 - q * 34) * f.u];
  },
  viaja(f, g, mx, my, e, s) {
    const { u } = f;
    if (f.indo > 0) {
      /* escorre pelo gargalo, cai em fio e se amontoa: o objeto sobe do pé para a cabeça, como na ampulheta */
      const gx = f.lugar.x + (s - 0.5) * 5 * u;
      const gy = f.topo + 52 * u;
      if (e < 0.36) {
        const k = liso(e / 0.36);
        g.x = mist(mx, gx, k);
        g.y = mist(my, gy, k * k);
        return;
      }
      const k = (e - 0.36) / 0.64;
      const abre = liso((k - 0.45) / 0.55);
      g.x = mist(gx + Math.sin(k * 20 + s * 9) * 1.4 * u, g.x, abre);
      g.y = mist(gy, g.y, Math.min(1, k * k * 1.5));
      return;
    }
    /* desfeito, o vento o leva para a duna, rente ao chão */
    const v = 1 - e;
    const x = g.x + v * v * (260 + s * 420) * u;
    g.x = x;
    g.y =
      mist(g.y, solo(f, Math.min(f.w, x)) - (4 + s * 30 * (1 - v)) * u, liso(v * 1.3)) +
      Math.sin(v * 8 + s * 30) * 5 * v * u;
  },
  mexe(f, g, x, y, s, l) {
    const { u } = f;
    /* feito de areia: o vento come a beira do lado de lá, e o grão volta */
    if (s > 0.94 && f.ocupado > 0.98) {
      const v = (f.t * 0.11 + s * 61) % 1;
      if (v > 0.55) {
        const k = (v - 0.55) / 0.45;
        g.x += k * (40 + s * 60) * vento(f, g.x) * u;
        g.y = Math.min(g.y + k * k * 60 * u, nivel(f) + 6 * u);
        g.a *= 1 - k;
      } else g.a *= lim(v * 6);
    }
    /* o solto balança na linha; o de pé fica quieto, e só a luz do sol passa por ele */
    const alto = lim((f.chao - g.y) / (f.chao - f.topo));
    g.x += Math.sin(f.t * 0.8 + y * 2) * vento(f, g.x) * (0.5 - y) ** 2 * l * 0.02;
    const luz = Math.exp(-(((x * 0.8 + y * 0.5 + 0.9 - ((f.t * 0.12) % 2.4)) / 0.16) ** 2));
    g.a = Math.min(1, g.a * (0.94 + alto * 0.06) + luz * 0.22);
    g.r *= 0.92 + s * 0.2 + luz * 0.14;
  },
};
export default cena;
