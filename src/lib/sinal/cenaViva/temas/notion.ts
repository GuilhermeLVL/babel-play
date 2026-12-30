import { acaso, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Folha } from '../tipos';

/**
 * NOTION: um caderno de desenho aberto, e a página é a paisagem. O bastão de carvão levanta um horizonte leve, volta reforçando em
 * hachura, um dedo esfuma o céu, e então o desenho VIVE: a água anda, a copa balança, a nuvem passa. No fim de cada minuto a folha vira
 * e outra paisagem começa. A borracha às vezes abre uma nesga de luz no céu, e o farelo dela rola pela página até o vento levar. O som
 * corre pela linha do horizonte como um tremor na mão de quem desenha. A fita do marcador é a única cor.
 *
 * Os três tempos do lugar são as três páginas: a serra e o lago, a árvore no morro, o mar e a falésia.
 */
const PAGINA = 60;
const estreita = (f: Folha) => f.w < 700 * f.u;
/** Qual página está aberta, há quantos segundos, e quanto dela já virou (0 a 1). */
const aberta = (f: Folha) => {
  const v = f.t + 13;
  const n = Math.floor(v / PAGINA);
  const s = v - n * PAGINA;
  return { n: n % 3, s, vira: lim((s - PAGINA + 2.4) / 2.4) };
};
type Aberta = ReturnType<typeof aberta>;

interface Papel {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
const papel = (f: Folha): Papel => {
  const meia = Math.min(f.w * 0.462, f.w * 0.5 - 20 * f.u);
  const anda = -f.olhar * 3 * f.u;
  return { x0: f.lugar.x - meia + anda, x1: f.lugar.x + meia + anda, y0: f.topo + 12 * f.u, y1: f.chao + 70 * f.u };
};

/* ── As paisagens: X em unidades a partir do meio, Y para cima a partir da linha do chão ──────────────────────────────── */
/* a paisagem é perguntada dez mil vezes por quadro: seno, ruído e sorteio saem de tabelas */
const SENO = Float32Array.from({ length: 4096 }, (_, i) => Math.sin((i / 4096) * TAU));
const seno = (x: number) => SENO[Math.floor(x * 651.8986) & 4095];
const RUIDO = Float32Array.from({ length: 32768 }, (_, i) => {
  const x = i / 40;
  return Math.sin(x) * 0.5 + Math.sin(x * 2.17 + 1.3) * 0.27 + Math.sin(x * 4.73 + 0.7) * 0.15;
});
const ruido = (x: number) => RUIDO[Math.floor(x * 40) & 32767];
const SORTEIO = Float32Array.from({ length: 4096 }, (_, i) => acaso(i));
const sorte = (i: number) => SORTEIO[i & 4095];
/** Tremor da mão: o som corre pela linha, do meio para as pontas. */
const tremor = (f: Folha, X: number) => {
  const som = f.eco((Math.abs(X) / 640) * 1.3);
  return som < 0.004 ? 0 : som * (Math.sin(X * 0.11 - f.t * 9) * 17 + Math.sin(X * 0.27 + f.t * 13) * 8);
};
/** Um pico: onde está, o alto, e quanto abre de cada lado. */
type Pico = readonly [x: number, alto: number, esq: number, dir: number];
const LONGE: readonly Pico[] = [
  [-520, 112, 0.62, 0.5],
  [-330, 150, 0.7, 0.62],
  [-60, 128, 0.5, 0.56],
  [210, 176, 0.74, 0.6],
  [430, 138, 0.6, 0.66],
  [640, 160, 0.6, 0.6],
];
const PERTO: readonly Pico[] = [
  [-600, 104, 0.52, 0.42],
  [-410, 74, 0.36, 0.3],
  [380, 66, 0.26, 0.4],
  [590, 118, 0.46, 0.5],
];
/** Respostas que as contas deixam ao lado do valor: o lado do cume e o carvão do céu. Num vetor, para não virar lixo a cada ponto. */
const deixa = new Float32Array(2);
const LADO = 0;
const CEU = 1;
/** A altura da serra em X; deixa em `doPico` de que lado do cume se está (menos de 0 = o lado da luz). */
function serra(picos: readonly Pico[], X: number) {
  let alto = -99;
  for (const [px, h, e, d] of picos) {
    const x = X - px;
    const y = h - Math.abs(x) * (x < 0 ? e : d) + ruido(X * 0.06 + px) * 9;
    if (y > alto) {
      alto = y;
      deixa[LADO] = x;
    }
  }
  return alto;
}

/** As serras já medidas, de dois em dois: a altura e o lado do cume. */
const MEIA = 900;
const medidas = [PERTO, LONGE].map((picos) => {
  const m = new Float32Array(MEIA * 2);
  for (let i = 0; i < MEIA; i++) {
    m[i * 2] = serra(picos, (i - MEIA / 2) * 2);
    m[i * 2 + 1] = deixa[LADO];
  }
  return m;
});
const altura = (qual: number, X: number) => {
  const i = Math.max(0, Math.min(MEIA - 1, Math.round(X / 2 + MEIA / 2)));
  deixa[LADO] = medidas[qual][i * 2 + 1];
  return medidas[qual][i * 2];
};

/** O que a paisagem diz de um ponto: quanto de luz há ali (0 a 1), ou -1 no céu. `deixa[CEU]` guarda quanto carvão o céu leva. */
type Cena = (f: Folha, X: number, Y: number) => number;

const LAGO = 26;
const montanhas: Cena = (f, X, Y) => {
  if (Y < LAGO) {
    /* o lago devolve a serra, quebrada pela ondinha */
    const q = (LAGO - Y) / 60;
    const x = X + seno(Y * 0.9 + f.t * 0.9) * (2 + q * 9);
    const y = LAGO + (LAGO - Y) * 2.1 + seno(X * 0.05 + f.t * 0.7) * 2;
    const perto = altura(0, x);
    const longe = altura(1, x);
    const onda = 0.5 + 0.5 * seno(Y * 1.35 + seno(X * 0.021 + f.t * 0.35) * 2.6 - f.t * 0.8);
    if (y < perto) return 0.12 + onda * 0.2;
    if (y < longe) return 0.36 + onda * 0.3;
    const sol = Math.exp(-(((X - 70) / (16 + q * 46)) ** 2));
    return 0.56 + onda * 0.2 + sol * 0.4;
  }
  const t = tremor(f, X);
  const perto = altura(0, X + f.olhar * 6) + LAGO + t;
  const ladoP = deixa[LADO];
  if (Y < perto) {
    return 0.1 + (ladoP < 0 ? 0.2 : 0) * lim((perto - Y) / 26) + 0.12 * lim(1 - (Y - LAGO) / 22);
  }
  const longe = altura(1, X + f.olhar * 3) + LAGO + t;
  const lado = deixa[LADO];
  if (Y < longe) {
    /* a face do sol e a face da sombra, divididas por uma aresta que serpenteia; o pé some na bruma */
    const aresta = lado + ruido(Y * 0.07 + 2) * 15;
    const neve = longe - Y < 26 + ruido(X * 0.13) * 13;
    const bruma = lim(1 - (Y - LAGO) / 58) * (0.75 + 0.25 * seno(X * 0.014 + f.t * 0.16));
    return mist(aresta < 0 ? (neve ? 0.98 : 0.72) : neve ? 0.5 : 0.24, 0.66, bruma);
  }
  const d = Math.sqrt((X - 70) ** 2 + (Y - LAGO - 172) ** 2);
  if (d < 25) {
    return 1;
  }
  deixa[CEU] =
    0.12 +
    0.2 * lim((Y - 90) / 190) * (0.6 + 0.4 * seno(X * 0.006 + Y * 0.03 + f.t * 0.05)) -
    0.2 * Math.exp(-(d - 25) / 46);
  return -1;
};

const colina = (X: number, k: number) =>
  [30 + ruido(X * 0.0062 + 2) * 34, 58 + ruido(X * 0.0048 + 5) * 40, 92 + ruido(X * 0.0066 + 9) * 34][k];
const TRONCO = -372;
const arvore: Cena = (f, X, Y) => {
  const vento = seno(f.t * 0.6) * 0.6 + seno(f.t * 0.23 + 1) * 0.6;
  const base = colina(TRONCO, 0) - 4;
  const y = Y - base;
  if (y > 0 && y < 232 && Math.abs(X - TRONCO) < 150) {
    /* a copa: bolas de folhagem que se inclinam com o vento, claras do lado do sol */
    const x = X - TRONCO - vento * (y / 200) ** 2 * 13 - tremor(f, X) * (y / 260);
    let dentro = -1;
    let luz = 0;
    for (const [bx, by, r] of COPA) {
      const ondula = r + (ruido((x + y * 1.3) * 0.11 + bx) + ruido(x * 0.31 - y * 0.27)) * 8;
      const d = 1 - Math.sqrt((x - bx) ** 2 + (y - by) ** 2) / ondula;
      if (d > dentro) {
        dentro = d;
        luz = 0.36 + ((x - bx) / r) * 0.4 + ((y - by) / r) * 0.36 + (y - 150) * 0.0016;
      }
    }
    if (dentro > 0) {
      return lim(luz + ruido(x * 0.23 + y * 0.19 + seno(f.t * 0.9 + y * 0.04) * 0.5) * 0.24, 0.06, 0.96);
    }
    const grosso = 9.5 + 15 * Math.exp(-y / 13) + Math.max(0, y - 74) * 0.05;
    const galho = Math.min(Math.abs(x - (y - 62) * 0.62), Math.abs(x + (y - 54) * 0.7)) < 4.5 && y > 60 && y < 118;
    if ((Math.abs(x) < grosso && y < 124) || galho) {
      return 0.12 + lim(x / grosso) * 0.5;
    }
  }
  const t = tremor(f, X);
  for (let k = 0; k < 3; k++) {
    const h = colina(X + f.olhar * (9 - k * 3), k) + t * (1 - k * 0.2);
    if (Y >= h) continue;
    const fundo = h - Y;
    const capim = 0.5 + 0.5 * seno(X * 0.05 - f.t * 1.1 + fundo * 0.09 + k * 2) * seno(X * 0.017 - f.t * 0.4);
    if (k === 0) {
      /* a sombra da árvore deita na encosta; o caminho sobe em curva */
      const s = Math.exp(-(((X - TRONCO + 62 + fundo * 1.2) / 74) ** 2) - ((fundo - 16) / 17) ** 2);
      const caminho = Math.abs(X - 150 - seno(fundo * 0.045) * 74 - fundo * 0.7) < 6 + fundo * 0.32;
      if (caminho) return 0.95;
      return lim(0.4 + capim * 0.3 - s * 0.5 - lim(fundo / 90) * 0.12);
    }
    const caminho = k === 1 && Math.abs(X - 172 + seno(fundo * 0.09) * 26) < 4 + fundo * 0.14;
    return caminho ? 0.95 : 0.3 + k * 0.17 + capim * 0.16 + lim(fundo / 60) * 0.22;
  }
  /* nuvens compridas, esfumadas, que passam devagar */
  const n = ruido(X * 0.0085 - f.t * 0.02 + seno(Y * 0.03) * 0.8) + seno(Y * 0.052 + X * 0.002) * 0.5;
  deixa[CEU] = 0.08 + 0.26 * lim(n * 1.2 - 0.05);
  return -1;
};
const COPA = [
  [0, 158, 54],
  [-52, 132, 42],
  [54, 136, 42],
  [-28, 190, 38],
  [34, 192, 36],
  [-84, 108, 26],
  [86, 110, 26],
] as const;

const HORIZONTE = 78;
const falesia: Cena = (f, X, Y) => {
  const t = tremor(f, X);
  /* a falésia, à direita: degraus de pedra, a face virada para o mar na luz */
  const borda = 330 - Math.max(0, 176 - Y) * 0.3 + ruido(Y * 0.055) * 20;
  const x = X + f.olhar * 7;
  const alto = 176 + ruido(x * 0.014) * 16 + t * 0.6;
  if (x > borda && Y < alto) {
    const fenda = seno(x * 0.085 + ruido(Y * 0.05) * 2.4);
    if (alto - Y < 13) return 0.72 + 0.2 * ruido(x * 0.4);
    return lim(
      0.8 - (x - borda) * 0.0042 - (fenda > 0.5 ? 0.42 : 0) - (seno(Y * 0.13 + x * 0.012) > 0.82 ? 0.24 : 0),
      0.08,
      1,
    );
  }
  /* a pedra sozinha no mar */
  const p = Math.abs(X - 214 + ruido(Y * 0.09) * 6) < 24 - (Y - 30) * 0.12 && Y > 26 && Y < 116 + ruido(X * 0.2) * 7;
  if (p) return X < 208 ? 0.74 : 0.16;
  if (Y < HORIZONTE + t * 0.7) {
    const q = (HORIZONTE - Y) / 100;
    /* ondas compridas que vêm vindo, com a crista clara */
    const fase = Math.sqrt(Math.max(0, q)) * 23 - f.t * 0.75 + ruido(X * 0.008 + q * 2) * 2.2;
    const crista = lim(seno(fase) * 1.7 - 0.55);
    const espuma = Math.exp(-(((X - borda + 14) / 24) ** 2)) * (0.6 + 0.4 * seno(f.t * 0.9 + Y * 0.1));
    const brilho = Math.exp(-(((X + 210) / (30 + q * 110)) ** 2)) * 0.3;
    return lim(0.26 + crista * 0.6 + espuma * 0.6 + brilho + 0.12 * seno(X * 0.03 + Y * 0.6));
  }
  /* a nuvem grande: lombos cheios, claros em cima e pesados embaixo */
  let nuvem = -1;
  let luz = 0;
  const vai = ((f.t * 1.6 + 60) % 300) - 60;
  for (const [bx, by, r] of LOMBOS) {
    const [dx, dy] = [X - bx - vai * 0.5, Y - by];
    const d = 1 - Math.sqrt(dx * dx + dy * dy * 1.5) / (r + ruido((dx - dy) * 0.07 + bx) * 6);
    if (d > nuvem) {
      nuvem = d;
      luz = 0.6 - (dx / r) * 0.3 + (dy / r) * 0.5;
    }
  }
  if (nuvem > 0 && Y > 128) {
    return lim(luz + 0.12 * ruido(X * 0.06 + Y * 0.05), 0.2, 1);
  }
  deixa[CEU] = 0.1 + 0.2 * lim((Y - 120) / 160) + 0.07 * seno(Y * 0.05 + X * 0.004);
  return -1;
};
const LOMBOS = [
  [-300, 152, 44],
  [-246, 178, 52],
  [-184, 196, 44],
  [-140, 164, 46],
  [-352, 142, 30],
  [-86, 146, 32],
] as const;
const PAISAGENS = [montanhas, arvore, falesia];

/** Os contornos de cada página, em traço contínuo: é o que se risca primeiro. `poe` recebe o ponto e o quanto apertar. */
type Poe = (X: number, Y: number, aperta: number) => void;
const bolas = (
  l: readonly (readonly [number, number, number])[],
  poe: Poe,
  dx: (y: number) => number,
  dy: number,
  achata: number,
  corta: number,
  crespo: number,
) => {
  for (const [bx, by, r] of l)
    for (let a = 0; a < TAU; a += 3.1 / r) {
      const [x, y] = [bx + Math.cos(a) * r, by + (Math.sin(a) * r) / achata];
      if (y < corta || l.some(([cx, cy, q]) => (x - cx) ** 2 + ((y - cy) * achata) ** 2 < (q - 1.5) ** 2)) continue;
      const folha = crespo * Math.sin(a * r * 0.34 + bx);
      poe(x + dx(y) + Math.cos(a) * folha + ruido((x + y) * 0.11 + bx) * 4, y + dy + Math.sin(a) * folha, 0.8);
    }
};
const CONTORNOS: readonly ((f: Folha, meia: number, poe: Poe) => void)[] = [
  (f, meia, poe) => {
    for (let X = -meia; X < meia; X += 2.9) {
      const t = tremor(f, X);
      const perto = altura(0, X + f.olhar * 6);
      const longe = altura(1, X + f.olhar * 3);
      if (perto > 0) poe(X, perto + LAGO + t, 0.95);
      if (longe > perto && longe > 0) poe(X, longe + LAGO + t, 0.82);
      if (Math.sin(X * 0.021) > -0.7) poe(X, LAGO + ruido(X * 0.02) * 1.5, 0.6);
    }
    for (let a = 0; a < TAU; a += 0.115) poe(70 + Math.cos(a) * 25, LAGO + 172 + Math.sin(a) * 25, 0.7);
  },
  (f, meia, poe) => {
    for (let X = -meia; X < meia; X += 2.9) {
      const t = tremor(f, X);
      let teto = -99;
      for (let k = 0; k < 3; k++) {
        const h = colina(X + f.olhar * (9 - k * 3), k) + t * (1 - k * 0.2);
        if (h > teto) poe(X, h, 0.95 - k * 0.17);
        teto = Math.max(teto, h);
      }
    }
    const vento = Math.sin(f.t * 0.6) * 0.6 + Math.sin(f.t * 0.23 + 1) * 0.6;
    const base = colina(TRONCO, 0) - 4;
    bolas(COPA, poe, (y) => TRONCO + vento * (y / 200) ** 2 * 13, base, 1, 0, 4.5);
    for (let y = 0; y < 92; y += 2.9)
      for (const l of [-1, 1]) poe(TRONCO + l * (9.5 + 15 * Math.exp(-y / 13)), base + y, 0.9);
  },
  (f, meia, poe) => {
    for (let X = -meia; X < meia; X += 2.9) {
      const t = tremor(f, X);
      if (X > 326) poe(X, 176 + ruido((X + f.olhar * 7) * 0.014) * 16 + t * 0.6, 0.95);
      else if (Math.abs(X - 214) > 22) poe(X, HORIZONTE + t * 0.7, 0.75);
    }
    for (let Y = 20; Y < 174; Y += 2.9) poe(330 - (176 - Y) * 0.3 + ruido(Y * 0.055) * 20 - f.olhar * 7, Y, 0.9);
    for (let Y = 30; Y < 114; Y += 2.9)
      for (const l of [-1, 1]) poe(214 - ruido(Y * 0.09) * 6 + l * (24 - (Y - 30) * 0.12), Y, 0.8);
    const vai = ((f.t * 1.6 + 60) % 300) - 60;
    bolas(LOMBOS, poe, () => vai * 0.5, 0, 1.225, 129, 0);
  },
];

/* ── O gesto ── */
/** Em segundos: o esboço leve, a hachura que reforça, o dedo que esfuma. */
const ESBOCO = 3.4;
const REFORCA = 13;
/** (Os nomes não são `x` e `y` de propósito: um objeto da mesma forma do ponteiro da folha a deixa quatro vezes mais lenta.)
 * Até onde a mão já foi, em fração da largura da página, com o vaivém de quem hachura. */
const mao = (s: number) => {
  if (s < ESBOCO) return { foi: liso(s / ESBOCO) * 1.05, alto: 0.42 + 0.14 * Math.sin(s * 5), desenha: s > 0.2 };
  const q = (s - ESBOCO) / (REFORCA - ESBOCO);
  return { foi: q * 1.12 - 0.04, alto: 0.5 + 0.4 * Math.sin(s * 9), desenha: q < 1 };
};

/** Onde a folha está dobrada enquanto vira: à direita disso já é a página nova. */
const dobra = (f: Folha, p: Papel, a: Aberta) =>
  a.vira > 0 ? mist(p.x1 + 40 * f.u, p.x0 - 90 * f.u, liso(a.vira)) : 1e6;

/** A nesga que a borracha abre: vai de um lado ao outro num arco, e o carvão volta a assentar em volta dela. */
const BORRACHA = 23;
const borracha = (f: Folha) => {
  const v = ((f.t + 7) % BORRACHA) / 3;
  const n = Math.floor((f.t + 7) / BORRACHA);
  const de = (acaso(n * 5 + 2) - 0.5) * 620;
  const y = 176 + acaso(n * 3 + 1) * 44;
  return {
    v,
    n,
    em: (q: number) => [de - 130 + q * 260, y + Math.sin(q * Math.PI) * 24 + Math.sin(q * 19) * 5] as const,
  };
};

/** O jeito da mão neste quadro. O laço de fora, o risco e o grão são funções separadas: juntos, o motor do navegador se perde. */
interface Jeito {
  cena: Cena;
  p: Papel;
  segundos: number;
  mao: number;
  /** Quanto da nesga da borracha ainda se vê, e até onde ela foi. */
  apaga: number;
  foi: number;
  recua: number;
  susto: number;
  dedo: number;
  passo: number;
}
const nesga = new Float32Array(18);
function abrirNesga(f: Folha, j: Jeito) {
  const b = borracha(f);
  j.foi = b.v;
  j.apaga = b.v < 7 ? 1 - liso((b.v - 3.5) / 3.5) : 0;
  for (let e = 0; e <= 8; e++) nesga.set(b.em(e / 8), e * 2);
}
/** Quanto carvão sobra neste ponto do céu depois da borracha. */
function sobra(j: Jeito, X: number, Y: number) {
  let t = 1;
  for (let e = 0; e <= 8 && e / 8 <= j.foi; e++)
    t *= 1 - j.apaga * Math.exp(-(((X - nesga[e * 2]) / 24) ** 2) - ((Y - nesga[e * 2 + 1]) / 10) ** 2);
  return t;
}
function carvao(f: Folha, j: Jeito, i: number, k: number, x: number, y: number) {
  const { u } = f;
  const X = (x - f.lugar.x) / u;
  const Y = (f.chao - y) / u + 8;
  const q = (x - j.p.x0) / (j.p.x1 - j.p.x0);
  const semente = i * 131 + Math.round(x / j.passo);
  const r1 = sorte(semente);
  const luz = j.cena(f, X, Y);
  const noCeu = luz < 0;
  /* o céu leva metade dos riscos: é ar */
  if (noCeu && (i + k) % 2) return;
  const forte = j.segundos > REFORCA + 1 ? 1 : liso((j.mao - q + (r1 - 0.5) * 0.06) * 9);
  let t = (noCeu ? deixa[CEU] * 1.25 : f.claro ? 1.06 - luz * 1.08 : luz * luz * 0.55 + luz * 0.52 - 0.03) * forte;
  if (noCeu && j.apaga > 0.02 && Math.abs(X - nesga[8]) < 200 && Math.abs(Y - nesga[1] - 12) < 44) t *= sobra(j, X, Y);
  if (t < 0.05) return;
  /* carvão: o risco falha onde o papel é liso, e nunca tem a mesma grossura; o céu, esfumado, perde o grão */
  const falha = 0.5 + 0.5 * seno(k * 0.45 + sorte(i + 70) * 40);
  const macio = noCeu ? j.dedo * 0.8 : 0.2;
  const grao = mist(0.5 + r1 * 0.5, 0.85, macio) * (falha < 0.14 && t < 0.7 ? mist(0.4, 1, macio) : 1);
  const jx = (sorte(semente + 7) - 0.5) * 2.4 * u;
  const cai = j.susto > 0.01 && r1 > 0.72 ? j.susto * j.susto * sorte(semente + 3) * 24 * u : 0;
  f.p(
    x + jx,
    y + jx * -0.5 + cai,
    (0.72 + (0.62 + r1 * 0.85) * Math.sqrt(t) + macio * 0.25) * u,
    0,
    lim(t * 1.3) * grao * j.recua,
  );
}
function risco(f: Folha, j: Jeito, i: number, D: number, x0: number, x1: number) {
  let k = 0;
  for (let x = x0 + sorte(i + 9) * j.passo; x < x1; x += j.passo) carvao(f, j, i, k++, x, (D - 0.6 * x) / 0.8);
}
function desenho(f: Folha, p: Papel, de: number, ate: number) {
  const { u } = f;
  const a = aberta(f);
  /* no esboço só há contorno */
  if (a.s < ESBOCO) return;
  const fim = dobra(f, p, a);
  const cel = estreita(f);
  const j: Jeito = {
    cena: PAISAGENS[a.n],
    p,
    segundos: a.s,
    mao: mao(a.s).foi,
    apaga: 0,
    foi: 0,
    recua: 1 - 0.32 * liso(f.ocupado),
    susto: Math.sin(f.troca * Math.PI),
    dedo: lim((a.s - REFORCA) / 3.5),
    passo: (cel ? 4.4 : 5.2) * 0.8 * u,
  };
  abrirNesga(f, j);
  /* a hachura: riscos paralelos, inclinados; o risco i é a reta  0,6·x + 0,8·y = i · entre */
  const entre = (cel ? 5.6 : 6.5) * u;
  const ultimo = Math.ceil((p.x1 * 0.6 + ate * 0.8) / entre);
  for (let i = Math.floor((p.x0 * 0.6 + de * 0.8) / entre); i <= ultimo; i++) {
    const D = i * entre;
    risco(
      f,
      j,
      i,
      D,
      Math.max(p.x0 + 26 * u, (D - ate * 0.8) / 0.6),
      Math.min(p.x1 - 9 * u, fim, (D - de * 0.8) / 0.6),
    );
  }
}

function contorno(f: Folha, p: Papel) {
  const { u } = f;
  const a = aberta(f);
  const m = mao(a.s);
  const fim = dobra(f, p, a);
  const recua = 1 - 0.3 * liso(f.ocupado);
  const ate = a.s < ESBOCO ? p.x0 + (p.x1 - p.x0) * m.foi : fim;
  /* leve no esboço; mais escuro depois que a mão voltou */
  const peso = mist(0.5, 1, liso((a.s - ESBOCO) / (REFORCA - ESBOCO)));
  let i = 0;
  CONTORNOS[a.n](f, (p.x1 - p.x0) / 2 / u, (X, Y, aperta) => {
    i++;
    const x = f.lugar.x + X * u;
    if (x < p.x0 + 26 * u || x > p.x1 - 9 * u || x > Math.min(ate, fim)) return;
    const y = f.chao + (8 - Y) * u;
    const r = sorte(i * 7);
    /* a mão aperta e alivia ao longo do traço */
    const forca = aperta * peso * (0.68 + 0.32 * Math.sin(X * 0.043 + Y * 0.03)) * recua;
    f.p(x + (r - 0.5) * 1.4 * u, y + (sorte(i * 11) - 0.5) * 1.4 * u, (0.95 + r * 0.75) * u, 0, forca);
    if (i % 2) f.p(x + 1.4 * u, y + (1.8 + r) * u, (0.7 + r * 0.6) * u, 0, forca * 0.55);
  });
}

/** O papel: a beira, as folhas de baixo, o arame da espiral e os pontinhos da pauta. */
function caderno(f: Folha, p: Papel, chao: boolean) {
  const { u } = f;
  const a = aberta(f);
  const fim = dobra(f, p, a);
  const [y0, y1] = chao ? [f.chao - 8 * u, p.y1] : [p.y0, f.chao - 8 * u];
  for (let k = 0; k < 3; k++) {
    const fora = k * 5.2 * u;
    const forca = [0.62, 0.34, 0.2][k];
    for (let y = y0 + fora; y < y1; y += 4.6 * u) f.p(p.x1 + fora + ruido(y * 0.05 + k) * u, y, 1.1 * u, 0, forca);
    if (!chao)
      for (let x = p.x0 + fora; x < p.x1 + fora; x += 4.6 * u)
        f.p(x, p.y0 - fora + ruido(x * 0.03 + k) * u, 1.1 * u, 0, forca * 0.9);
  }
  for (let y = y0; y < y1; y += 4.6 * u) f.p(p.x0, y, 1.1 * u, 0, 0.5);
  /* a pauta de pontos, que aparece onde ainda não há desenho */
  const malha = 21 * u;
  for (let y = p.y0 + malha; y < p.y1; y += malha)
    if (y >= y0 && y < y1)
      for (let x = p.x0 + malha * 1.7; x < p.x1 - 8 * u; x += malha)
        f.p(x, y, 0.9 * u, 0, a.s < 5 || x > fim ? 0.34 : 0.13);
  /* a espiral: cada volta sai de um furo, passa por fora e entra no outro */
  for (let y = p.y0 + 13 * u, i = 0; y < p.y1; y += 19 * u, i++) {
    if (y < y0 || y >= y1) continue;
    for (let k = 0; k <= 13; k++) {
      const g = (k / 13) * Math.PI * 1.25 - 0.3;
      const luz = 0.42 + 0.58 * Math.max(0, Math.sin(g * 1.5 + 0.4));
      f.p(
        p.x0 + (8 - Math.sin(g) * 19) * u,
        y + (Math.cos(g) * 6 - k * 0.12) * u,
        1.35 * u,
        0,
        f.claro ? 1.05 - luz * 0.5 : luz,
      );
    }
    f.p(p.x0 + 12 * u, y + 5 * u, 1.9 * u, 0, 0.5);
  }
}

/** A folha que vira: o rolo claro da dobra, e o verso dela por cima do que já passou. */
function virada(f: Folha, p: Papel) {
  const a = aberta(f);
  if (a.vira <= 0 || a.vira >= 1) return;
  const { u } = f;
  const x = dobra(f, p, a);
  const larga = 60 + Math.sin(a.vira * Math.PI) * 90;
  for (let y = p.y0 - 6 * u; y < f.chao + 40 * u; y += 7 * u) {
    const torto = ((y - p.y0) / (f.chao - p.y0)) * 46 * u;
    for (let i = 0; i <= 16; i++) {
      const v = i / 16;
      const X = x + torto + v * larga * u;
      if (X < p.x0 - 60 * u || X > p.x1 + 20 * u) continue;
      const luz = Math.sin(v * Math.PI) ** 1.5;
      f.p(
        X,
        y - Math.sin(v * Math.PI) * 9 * u,
        (1 + luz * 0.6) * u,
        0,
        f.claro
          ? 0.5 - luz * 0.42 + (i === 0 || i === 16 ? 0.4 : 0)
          : 0.14 + luz * 0.5 + (i === 0 || i === 16 ? 0.25 : 0),
      );
    }
  }
}

/** Um bastão de carvão, roliço e gasto na ponta. `a` é o ângulo. */
function bastao(f: Folha, x: number, y: number, a: number, l = 70) {
  const { u } = f;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  for (let i = 0; i <= l; i += 3.1) {
    const m = i < 6 ? 2 + i * 0.55 : 6.6;
    for (let j = -m; j <= m; j += 2.8) {
      const lustro = Math.exp(-(((j / m + 0.4) / 0.34) ** 2));
      const luz = f.claro ? 0.95 - lustro * 0.45 : 0.28 + lustro * 0.7;
      f.p(x + (i * c - j * s) * u, y + (i * s + j * c) * u, 1.55 * u, 0, luz * (0.86 + 0.14 * acaso(i * 7 + j)));
    }
  }
}
function gesto(f: Folha, p: Papel) {
  const { u } = f;
  const a = aberta(f);
  const m = mao(a.s);
  const longe = 1 - liso(f.ocupado);
  if (m.desenha && longe > 0.4) {
    const x = mist(p.x0 + 26 * u, p.x1 - 20 * u, lim(m.foi));
    const y = mist(f.chao + 4 * u, p.y0 + 30 * u, m.alto);
    bastao(f, x, y, -0.95 + Math.sin(a.s * 9) * 0.05);
    for (let i = 0; i < 16; i++) {
      const v = (f.t * 0.8 + i / 16) % 1;
      f.p(x + (acaso(i) - 0.5) * 26 * v * u, y + v * v * 60 * u, (0.7 + acaso(i + 5) * 0.8) * u, 0, (1 - v) * 0.7);
    }
  } else {
    /* pousado no pé da página, rola um nada quando a tela muda */
    const rola = Math.sin(f.troca * Math.PI) * 12 * u;
    bastao(f, p.x1 - 232 * u - f.olhar * 6 * u + rola, f.chao + 27 * u, -0.07, 92);
  }
  /* a borracha, macia, e a nesga que ela deixa */
  const b = borracha(f);
  if (b.v > -0.1 && b.v < 1.15) {
    const [X, Y] = b.em(lim(b.v));
    const [x, y] = [f.lugar.x + X * u, f.chao + (8 - Y) * u];
    const some = lim(b.v * 8 + 0.8) * lim((1.15 - b.v) * 7);
    for (let i = 0; i < 74; i++) {
      const r = Math.sqrt((i + 0.5) / 74);
      const g = i * 2.4;
      const [dx, dy] = [Math.cos(g) * r * 17, Math.sin(g) * r * 11 * (1 + 0.2 * Math.cos(g * 2))];
      const luz = lim(0.66 - dx * 0.018 - dy * 0.034);
      f.p(x + dx * u, y + dy * u, 1.5 * u, 2, some * (f.claro ? 0.95 - luz * 0.5 : 0.24 + luz * 0.76));
    }
  }
}

/** O farelo: cai de onde a borracha passou, assenta no pé da página, e a cada tanto o vento o leva embora. */
const VENTO = 29;
function farelo(f: Folha, p: Papel) {
  const { u } = f;
  const sopro = ((f.t + 18) % VENTO) / 6;
  for (let i = 0; i < 130; i++) {
    const s = acaso(i + 2);
    const x0 = mist(p.x0 + 40 * u, p.x1 - 30 * u, acaso(i + 31));
    const y0 = f.chao + (2 + acaso(i + 52) ** 1.6 * 46) * u;
    let [x, y, forca] = [x0, y0, 0.62];
    if (sopro < 1) {
      const q = lim((sopro - s * 0.35 - ((x0 - p.x0) / (p.x1 - p.x0)) * 0.12) / 0.5);
      x += q * q * (320 + s * 420) * u;
      y -= Math.sin(q * 2.6) * (22 + s * 86) * u + Math.sin(q * 15 + i) * 6 * u * q;
      forca *= 1 - q * q;
    } else forca *= liso((sopro - 1) * 1.6 - s * 0.7);
    const pula = f.eco(Math.abs(x - f.lugar.x) / f.w) * Math.abs(Math.sin(f.t * 8 + i)) * 20 * u;
    f.p(x, y - pula, (0.7 + s * 1.25) * u, i % 9 ? 0 : 2, forca * (0.5 + 0.5 * acaso(i + 77)));
  }
}

/** A fita do marcador: cetim, com as bordas claras, que o ar da sala balança. */
function fita(f: Folha, p: Papel) {
  const { u } = f;
  const x0 = mist(p.x0, p.x1, 0.925) - f.olhar * 5 * u;
  const alto = f.chao + 34 * u - p.y0;
  const n = Math.round(alto / (4.3 * u));
  for (let i = 0; i <= n; i++) {
    const v = i / n;
    const onda = Math.sin(v * 5.2 - f.t * 0.8) * (3 + v * 13) + Math.sin(v * 2.1 - f.t * 0.37) * 9 * v;
    const som = f.eco(0.3 + v * 0.7) * Math.sin(v * 21 - f.t * 9) * 12;
    const vira = Math.cos(v * 5.2 - f.t * 0.8 + 0.6);
    const x = x0 + (onda + som) * u;
    const y = p.y0 - 5 * u + v * alto;
    const meia = 7.4 * (0.62 + 0.38 * Math.abs(vira));
    for (let k = -2; k <= 2; k++) {
      /* a ponta é cortada em bico */
      if (v > 0.965 && Math.abs(k) < 1.5) continue;
      const luz = 0.68 + vira * 0.22 + (Math.abs(k) === 2 ? 0.2 : 0);
      f.p(x + (k / 2) * meia * u, y + Math.abs(k) * 0.4 * u, 1.65 * u, 1, lim(f.claro ? 1.12 - luz * 0.42 : luz));
    }
  }
}

/** Muito perto, fora de foco: outro bastão e a dobra de um pano sujo de carvão. */
function perto(f: Folha) {
  const { u, w } = f;
  const anda = -f.olhar * 28 * u;
  for (let i = 0; i < 8; i++)
    f.luz(-16 * u + anda + i * 12 * u, f.chao + (62 - i * 6) * u, 17 * u, 0, f.claro ? 0.16 : 0.13);
  for (let i = 0; i < 6; i++)
    f.luz(
      w + 6 * u + anda - i * 17 * u,
      f.chao + (58 + Math.sin(i * 1.4 + f.t * 0.2) * 5) * u,
      30 * u,
      i % 3 ? 0 : 1,
      f.claro ? 0.09 : 0.08,
    );
}

/* ── O objeto: um esboço leve, depois reforçado ────────────────────────────────────────────────────────────────────────── */
/** O andamento de verdade (0 a 1): o contrário da passagem macia. */
const andamento = (f: Folha) => 0.5 - Math.sin(Math.asin(1 - 2 * lim(f.ocupado)) / 3);
/** As linhas de construção: um círculo solto, o eixo e a base. Ficam por baixo, quase apagadas, como em todo desenho de verdade. */
function construcao(f: Folha) {
  if (f.ocupado < 0.01) return;
  const { u } = f;
  const pe = f.chao + 34 * u;
  const R = Math.min((pe - f.topo - 6 * u) * 0.5, Math.max(f.lugar.h, 230 * u) * 0.5);
  const cy = pe - R;
  const k = andamento(f);
  const forca = f.indo > 0 ? mist(0.6, 0.2, liso((k - 0.4) / 0.6)) : 0.2 * k;
  const ate = f.indo > 0 ? lim(k / 0.34) : 1;
  const n = Math.round((R * TAU) / (4.6 * u));
  for (const g of [0, 1])
    for (let i = 0; i < n * ate; i++) {
      const a = (i / n) * TAU - 1.9 + g * 0.5;
      const r = R * (0.97 + 0.035 * Math.sin(a * 2 + g * 2) + g * 0.02);
      f.p(
        f.lugar.x + Math.cos(a) * r,
        cy + Math.sin(a) * r,
        (0.7 + acaso(i + g * 99) * 0.5) * u,
        0,
        forca * (0.5 + 0.5 * acaso(i * 3 + g)),
      );
    }
  for (let i = 0; i < 64 * ate; i++) {
    const v = i / 63;
    f.p(f.lugar.x + Math.sin(v * 5) * u, cy + (v * 2 - 1) * R * 1.02, 0.8 * u, 0, forca * 0.75);
    f.p(f.lugar.x + (v * 2 - 1) * R * 1.25, pe - Math.sin(v * 4) * 1.4 * u, 0.8 * u, 0, forca * 0.9);
  }
}

const cena: CenaViva = {
  chao(f) {
    const p = papel(f);
    caderno(f, p, true);
    desenho(f, p, f.chao - 8 * f.u, f.chao + 46 * f.u);
    farelo(f, p);
  },
  lugar(f) {
    const p = papel(f);
    caderno(f, p, false);
    desenho(f, p, p.y0 + 6 * f.u, f.chao - 8 * f.u);
    contorno(f, p);
    construcao(f);
    gesto(f, p);
    virada(f, p);
    if (!estreita(f)) fita(f, p);
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'palavra:351', tamanho: 0.94 } /* o elefante, que não esquece */,
    vazio: { gravura: 'palavra:459', tamanho: 0.98 } /* o lápis, diante da página em branco */,
    ouvir: { gravura: 'palavra:14', tamanho: 1.02 } /* o coelho, de orelha em pé */,
    ler: { gravura: 'palavra:475', tamanho: 0.76, solto: true } /* os óculos de leitura */,
    jogar: { gravura: 'palavra:17', tamanho: 0.92 } /* a bicicleta */,
  },
  pe: (f) => f.chao + 34 * f.u,
  materia: (f, a, b) => [f.lugar.x + (a - 0.5) * 420 * f.u, f.chao + (8 + b * 34) * f.u],
  tempos: [2.6, 1.7],
  /* o gesto está todo em `mexe`: o carvão nasce no lugar */
  viaja() {},
  mexe(f, g, x, y, s, l) {
    const { u } = f;
    const contorno = g.a > 0.7;
    const [r1, r2] = [(s * 37) % 1, (s * 91) % 1];
    /* carvão: grão grosso, irregular, e o miolo em hachura inclinada */
    const linha = Math.round(((x * 0.6 + y * 0.8) * l) / (5.2 * u));
    const falha = Math.sin((x * 0.8 - y * 0.6) * l * 0.07 + linha * 2.4);
    g.x += (r1 - 0.5) * 2.1 * u;
    g.y += (r2 - 0.5) * 2.1 * u;
    g.r *= contorno ? 0.94 + r1 * 0.5 : 0.82 + r1 * 0.44;
    g.a = contorno ? 0.76 + r2 * 0.24 : (linha % 2 ? 0.34 : 0.68) * (falha < -0.72 ? 0.5 : 1) * (0.72 + r2 * 0.4);
    if (f.ocupado > 0.996) {
      /* pronto, a mão ainda o respira: a hachura escurece e clareia devagar, e o som o faz tremer */
      g.a = lim(g.a * (1 + 0.12 * Math.sin(f.t * 0.7 + x * 4 + y * 3)));
      const som = f.eco(Math.abs(x) * 0.9);
      g.x += Math.sin(y * 34 - f.t * 9) * som * 6 * u;
      return;
    }
    const k = andamento(f);
    if (f.indo > 0) {
      /* primeiro o contorno, leve e com a mão solta, em volta; depois o reforço, em diagonal, do canto da luz para o da sombra */
      const volta = (Math.atan2(y, x) / TAU + 1.75) % 1;
      const leve = contorno ? liso(((k - 0.1) / 0.36 - volta) * 9) : 0;
      const forte = liso(((k - 0.4) / 0.52 - (x * 0.55 + y * 0.5 + 0.55) / 1.1) * 6 + r1 * 0.5);
      const solta = 1 - forte;
      g.x += Math.sin(y * 7 + 1) * solta * 7 * u + (r2 - 0.5) * solta * 3 * u;
      g.y += Math.sin(x * 6) * solta * 6 * u;
      g.r *= mist(0.62, 1, forte);
      g.a *= Math.max(leve * 0.42 * (r2 > 0.3 ? 1 : 0.4), forte);
      if (forte < 0.5) g.cor = 0;
      return;
    }
    /* o dedo passa e arrasta: o traço vira mancha, e o que era grão cai como farelo */
    const v = 1 - k;
    const passou = liso((v * 1.9 - (x + 0.75) * 0.62) * 2.2);
    if (passou <= 0) return;
    if (r1 > 0.8) {
      g.y = mist(g.y, f.chao + (10 + r2 * 34) * u, passou * passou);
      g.a *= 1 - passou * 0.6;
      return;
    }
    g.x += passou * (34 + r2 * 120) * u;
    g.y += Math.sin(x * 9 + r2 * 3) * passou * 9 * u - passou * 10 * u;
    g.r *= 1 + passou * 0.75;
    g.a *= (1 - passou) ** 1.3 * (1 - passou * 0.25) + 0.05 * (1 - v);
    if (passou > 0.3) g.cor = 0;
  },
};
export default cena;
