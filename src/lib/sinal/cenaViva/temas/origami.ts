import { acaso, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha, Grao } from '../tipos';

/**
 * ORIGAMI: um mundo que saiu de uma folha só. O lago é um miura-ori, a dobra em paralelogramos que abre e fecha como fole; as
 * montanhas são faces com vinco, e cada uma pega a luz do seu jeito; a lua é um papel redondo que se dobra ao meio e faz as fases.
 * O som abre o fole do lago, sobe pelas faces da serra e bate a asa dos tsurus.
 *
 * De tempos em tempos uma folha solta cai do céu, dobra-se no ar (as quatro pontas do quadrado são mesmo a cabeça, a cauda e as duas
 * asas) e vai embora com o bando. O dia anda: o luar, o vento que traz quadradinhos de papel, e o leque do sol que se abre atrás da serra.
 */
const hora = (f: Folha, k: number) => {
  const d = Math.abs((((f.t / 60 + 0.22 - k) % 3) + 3) % 3 - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const VENTO = 1;
const SOL = 2;

type P = readonly [x: number, y: number];
const entre = (a: P, b: P, k: number): P => [mist(a[0], b[0], k), mist(a[1], b[1], k)];
/** Papel no escuro: a face na luz tem mais tinta. No claro é a da sombra que se vê. */
const tom = (f: Folha, luz: number) => (f.claro ? 0.96 - 0.72 * lim(luz) : 0.1 + 0.9 * lim(luz));

/* ── O que já tem papel na frente: a cena se desenha de perto para longe, e cada folha tapa as de trás ── */
const LADO = 4;
let tampa = new Uint8Array(0);
let colunas = 0;
const limpa = (f: Folha) => {
  colunas = Math.ceil(f.w / LADO) + 1;
  const n = colunas * (Math.ceil(f.h / LADO) + 1);
  if (tampa.length === n) tampa.fill(0);
  else tampa = new Uint8Array(n);
};
const tapado = (x: number, y: number) => {
  const i = Math.round(x / LADO);
  const j = Math.round(y / LADO);
  return i >= 0 && j >= 0 && i < colunas && tampa[j * colunas + i] === 1;
};
/** Tapa um polígono convexo. */
function tapa(f: Folha, pts: readonly P[]) {
  let [y0, y1] = [1e6, -1e6];
  for (const [, y] of pts) {
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  const ultima = Math.min(Math.floor(f.h / LADO), Math.round(y1 / LADO));
  for (let j = Math.max(0, Math.round(y0 / LADO)); j <= ultima; j++) {
    const y = lim(j * LADO, y0, y1);
    let [a, b] = [1e6, -1e6];
    for (let i = 0; i < pts.length; i++) {
      const [px, py] = pts[i];
      const [qx, qy] = pts[(i + 1) % pts.length];
      if (py === qy || y < Math.min(py, qy) || y > Math.max(py, qy)) continue;
      const x = px + ((qx - px) * (y - py)) / (qy - py);
      a = Math.min(a, x);
      b = Math.max(b, x);
    }
    const [i0, i1] = [Math.max(0, Math.round(a / LADO)), Math.min(colunas - 1, Math.round(b / LADO))];
    if (i1 >= i0) tampa.fill(1, j * colunas + i0, j * colunas + i1 + 1);
  }
}

interface Papel {
  cor: Cor;
  forca: number;
  passo: number;
  r: number;
  /** Tamanho natural da face, para a asa que bate não ganhar nem perder bolinha. */
  medida?: readonly [alto: number, largo: number];
}
/** Uma face: fileiras paralelas ao vinco `b`–`c`, que apertam na ponta `a`. As beiras são o vinco, e brilham. */
function face(f: Folha, a: P, b: P, c: P, luz: number, o: Papel) {
  const passo = o.passo * f.u;
  const alto = o.medida?.[0] ?? Math.hypot((b[0] + c[0]) / 2 - a[0], (b[1] + c[1]) / 2 - a[1]);
  const largo = o.medida?.[1] ?? Math.hypot(c[0] - b[0], c[1] - b[1]);
  const m = Math.max(2, Math.round(alto / passo));
  const [tinta, risco] = [o.forca * tom(f, luz), o.forca * (f.claro ? tom(f, luz * 0.5) : tom(f, luz * 0.8 + 0.22))];
  const r = o.r * f.u * (f.claro ? 1.12 - 0.2 * luz : 0.84 + 0.24 * luz);
  for (let i = 0; i <= m; i++) {
    const q = i / m;
    const n = Math.max(1, Math.round((largo * q) / passo));
    const [x0, y0] = entre(a, b, q);
    const [x1, y1] = entre(a, c, q);
    for (let j = 0; j <= n; j++) {
      const k = j / n;
      const [x, y] = [mist(x0, x1, k), mist(y0, y1, k)];
      if (tapado(x, y)) continue;
      const vinco = i === m || j === 0 || j === n;
      f.p(x, y, vinco ? r * 1.1 : r, o.cor, vinco ? risco : tinta);
    }
  }
}

/* ── O lago: miura-ori ── */
const horizonte = (f: Folha) => f.chao - 46 * f.u;
const PULO = 21;
/** O peixe de papel: quando salta, onde, e quanto do salto já fez. */
const peixe = (f: Folha) => {
  const n = Math.floor((f.t + 9) / PULO);
  return { v: (f.t + 9 - n * PULO) / 1.9, x: f.w * (0.2 + acaso(n + 3) * 0.6), y: f.chao + 2 * f.u, lado: n % 2 ? 1 : -1 };
};
/** O quanto o fole abre neste ponto: o som, o vento, e o anel de quem caiu na água. */
const fole = (f: Folha, x: number, y: number, p = peixe(f)) => {
  let abre = f.eco(Math.abs(x - f.lugar.x) / (620 * f.u)) * 0.9 + (f.troca > 0 ? Math.sin(f.troca * Math.PI) * 0.6 : 0);
  /* o anel de quando ele sai, e o de quando ele volta */
  for (let k = 0; k < 2; k++) {
    const v = p.v - k;
    if (v < 0 || v > 4) continue;
    const longe = Math.hypot((x - p.x - p.lado * k * 120 * f.u) / f.u, ((y - p.y) * 2.6) / f.u) - v * 110;
    if (Math.abs(longe) < 80) abre += Math.exp(-((longe / 34) ** 2)) * (0.8 - v * 0.2);
  }
  return abre;
};
/** A altura da água dobrada: o barco sobe e desce com ela. */
const onda = (f: Folha, x: number, abre: number, vento: number) =>
  Math.sin(x / (92 * f.u) - f.t * 0.55) * (2.2 + 2.6 * vento) + (abre > 0.01 ? abre * 7 * Math.sin(x / (40 * f.u) - f.t * 2.6) : 0);
const naAgua = (f: Folha, x: number, y: number) => onda(f, x, fole(f, x, y), hora(f, VENTO));

function lago(f: Folha) {
  const { u, w } = f;
  const y0 = horizonte(f);
  const alto = f.chao + 60 * u - y0;
  const [p, vento, luar] = [peixe(f), hora(f, VENTO), 0.34 * (1 - hora(f, SOL))];
  let k = 0;
  for (let y = y0; y < y0 + alto; k++) {
    const q = (y - y0) / alto;
    const escala = (40 + q * 116) * u;
    const fundo = 2.3 / (q + 0.3) - f.t * 0.012; /* a fileira de dobras em que este ponto cai */
    const fila = Math.floor(fundo);
    const dentro = fundo - fila;
    const desvia = (fila % 2 ? dentro : 1 - dentro) * 0.72;
    const passo = (5.4 + q * 2.4) * u;
    const some = Math.min(1, 0.45 + q * 1.6);
    for (let x = ((k % 2) * passo) / 2 - 4; x < w + 4; x += passo) {
      if (tapado(x, y)) continue;
      const X = (x - f.lugar.x + f.olhar * (4 + q * 12) * u) / escala + desvia;
      const coluna = Math.floor(X);
      const v = X - coluna;
      const abre = fole(f, x, y, p);
      const par = (coluna + 4000) % 2;
      /* quatro faces por dobra: duas olham para a luz, duas não */
      const luz = (par ? 0.7 : 0.03) + (fila % 2 ? 0.14 : 0) + Math.sin(coluna * 0.7 + fila * 1.1 - f.t * 0.5) * 0.12 + abre * (par ? 0.4 : 0.1);
      const vinco = v < passo / escala || dentro < 0.06 + (1 - q) * 0.08;
      const lua = luar * Math.exp(-(((x - w * 0.33) / ((60 + q * 80) * u)) ** 2));
      const sobe = ((par ? 1 - v : v) * (3 + q * 7) * (0.7 + abre * 1.6) + onda(f, x, abre, vento) * q * 0.7) * u;
      f.p(
        x,
        y - sobe,
        (0.75 + q * 0.5 + luz * 0.3 + (vinco ? 0.12 : 0)) * u,
        par && (coluna + fila * 3 + 4000) % 5 === 0 ? 2 : 0,
        some * tom(f, (vinco ? luz + 0.2 : luz) + lua) * (f.claro ? 0.7 : 0.86),
      );
    }
    y += (3.4 + q * 5) * u;
  }
}

/* ── As montanhas ── */
/** O livro que se abre: a tela mudou, a serra deita e volta a ficar de pé, uma de cada vez. */
const dePe = (f: Folha, s: number) => 1 - 0.42 * Math.sin(lim(f.troca * 1.5 - s * 0.5) * Math.PI);
interface Serra {
  y: number;
  alto: number;
  largo: number;
  forca: number;
  passo: number;
  anda: number;
  cor: number;
  semente: number;
}
function serra(f: Folha, o: Serra) {
  const { u, w } = f;
  const passo = o.largo * u;
  const n = Math.ceil(w / passo) + 1;
  const luzX = mist(-0.62, 0.7, hora(f, SOL));
  /* os picos mais altos primeiro: são eles que ficam na frente */
  const picos = Array.from({ length: n }, (_, i) => i).sort((a, b) => acaso(b + o.semente) - acaso(a + o.semente));
  for (const i of picos) {
    const s = acaso(i + o.semente);
    const cx = (i + 0.2 + acaso(i + o.semente + 9) * 0.5) * passo - passo * 0.4 - f.olhar * o.anda * u;
    const H = o.alto * (0.55 + s * 0.45) * u * dePe(f, i / n);
    const meia = passo * (0.62 + acaso(i + o.semente + 20) * 0.22);
    const A: P = [cx + (acaso(i + 40 + o.semente) - 0.5) * passo * 0.24, o.y - H];
    const E: P = [mist(A[0], cx - meia, 0.52), o.y - H * (0.44 + s * 0.08)];
    const D: P = [mist(A[0], cx + meia, 0.46), o.y - H * (0.5 - s * 0.08)];
    const K: P = [A[0] + (acaso(i + 60 + o.semente) - 0.45) * passo * 0.3, o.y - H * 0.42];
    const base: readonly P[] = [
      [cx - meia, o.y],
      [K[0] - passo * 0.1, o.y],
      [cx + meia, o.y],
    ];
    const volta: readonly P[] = [A, E, base[0], base[1], base[2], D];
    for (let k = 0; k < 6; k++) {
      const [a, b] = [volta[k], volta[(k + 1) % 6]];
      /* a normal da face, com o vinco do meio saltado para a frente */
      const [mx, my] = [(a[0] + b[0]) / 2 - K[0], (a[1] + b[1]) / 2 - K[1]];
      const d = Math.hypot(mx, my) || 1;
      const som = f.eco(0.15 + (1 - (o.y - my - K[1]) / (o.alto * u)) * 0.2 + Math.abs(cx - f.lugar.x) / (900 * u));
      const respira = 0.05 * Math.sin(f.t * 0.3 + k * 1.3 + i);
      const luz = 0.4 + (mx / d) * luzX * 0.62 - (my / d) * 0.24 + respira + som * (k % 2 ? 0.5 : 0.12);
      const rosa = (k + i * 2 + o.semente) % 6 < o.cor;
      face(f, K, a, b, luz, { cor: rosa ? 1 : 0, forca: o.forca, passo: o.passo, r: 1.2 });
    }
    tapa(f, volta);
  }
}

/* ── O céu: a folha aberta, com a marca das dobras que ela já teve ── */
const lua = (f: Folha) => ({ x: f.w * 0.33 - f.olhar * 2 * f.u, y: f.topo + 74 * f.u, R: Math.min(48 * f.u, (f.chao - f.topo) * 0.2) });
function ceu(f: Folha) {
  const { u, w } = f;
  const sol = hora(f, SOL);
  const l = lua(f);
  /* a lua: um disco de doze lados, com uma aba que dobra por cima e faz a fase */
  const cheia = 1 - sol;
  if (cheia > 0.02) {
    f.luz(l.x, l.y, l.R * 3.6, 0, (f.claro ? 0.05 : 0.13) * cheia);
    const dobra = 0.4 + Math.cos(((f.t + 70) / 95) * TAU) * 0.42; /* onde passa o vinco, de -1 a 1 */
    const giro = -0.42;
    const [c, s] = [Math.cos(giro), Math.sin(giro)];
    const passo = (4.5 * u) / l.R;
    for (let j = -1; j <= 1; j += passo)
      for (let i = -1; i <= 1; i += passo) {
        const X = i + (Math.round(j / passo) % 2 ? passo / 2 : 0);
        const a = Math.atan2(j, X);
        const beira = Math.cos(Math.PI / 12) / Math.cos(((((a % (TAU / 12)) + TAU / 12) % (TAU / 12)) - TAU / 24));
        const raio = Math.hypot(X, j) / beira;
        if (raio > 1 || X > dobra) continue;
        /* o reflexo do que foi dobrado: é o verso, na cor do papel */
        const deLa = Math.hypot(2 * dobra - X, j) < beira * 0.98;
        const gomo = (Math.floor(((a + TAU) / TAU) * 12) % 2) * 0.16;
        const [x, y] = [l.x + (X * c - j * s) * l.R, l.y + (X * s + j * c) * l.R];
        if (tapado(x, y)) continue;
        const borda = raio > 1 - passo || Math.abs(X - dobra) < passo * 0.6;
        const luz = (deLa ? 0.66 + 0.3 * (dobra - X) : 0.72 + gomo) + (borda ? 0.2 : 0);
        f.p(x, y, (1.45 + (borda ? 0.2 : 0)) * u, deLa ? 1 : 0, cheia * (f.claro && !borda ? tom(f, luz) * 1.6 : tom(f, luz)));
      }
  }
  /* o sol: um leque que se abre atrás da serra */
  if (sol > 0.02) {
    const [x, y] = [w * 0.7 - f.olhar * 2 * u, horizonte(f) - 12 * u];
    const R = (y - f.topo) * 0.92;
    f.luz(x, y - R * 0.3, R * 1.7, 1, (f.claro ? 0.08 : 0.16) * sol);
    const varetas = 22;
    for (let k = 0; k < varetas; k++) {
      const abre = liso(sol * 1.2 - 0.1);
      const [a0, a1] = [k, k + 1].map((v) => Math.PI * (0.5 + (0.5 - v / varetas) * abre * 1.04));
      const n = Math.round((R * 0.72) / (5 * u));
      for (let i = 0; i <= n; i++) {
        const r = R * mist(0.28, 1, i / n);
        const m = Math.max(1, Math.round((r * Math.abs(a1 - a0)) / (5 * u)));
        for (let j = 0; j < m; j++) {
          const a = mist(a0, a1, j / m);
          const [X, Y] = [x + Math.cos(a) * r, y - Math.sin(a) * r];
          if (tapado(X, Y)) continue;
          const faixa = i / n > 0.8;
          f.p(X, Y, 1.25 * u, faixa ? 0 : 1, sol * tom(f, (k % 2 ? 0.86 : 0.14) + (j ? 0 : 0.2) - (i / n) * 0.12) * (f.claro ? 0.8 : 1));
        }
      }
    }
  }
  /* as marcas: o quadriculado e as diagonais de quem já foi dobrado e aberto */
  const lado = 176 * u;
  const oy = f.topo + 8 * u;
  const alto = horizonte(f) - oy;
  const ponto = (x: number, y: number, k: number) => {
    if (x < 1 || x > w || tapado(x, y) || Math.hypot(x - l.x, y - l.y) < l.R * 1.25) return;
    const brilho = Math.exp(-(((x / u + y / u - ((f.t * 46) % 2600)) / 60) ** 2));
    f.p(x, y, 0.85 * u, k % 3 ? 0 : 2, 0.17 + brilho * 0.4 + f.eco(0.5) * 0.15);
  };
  for (let i = -2; i * lado < w + lado; i++) {
    const x0 = i * lado - f.olhar * u;
    for (let y = 0; y < alto; y += 7.5 * u) {
      ponto(x0, oy + y, 1);
      ponto(x0 + y, oy + y, 3);
      ponto(x0 + 2 * lado - y, oy + y, 3);
    }
    for (let x = 0; x < lado; x += 7.5 * u) ponto(x0 + x, oy + lado * 0.5, 1);
  }
}

/* ── Os tsurus ── */
interface Ave {
  x: number;
  y: number;
  /** O tamanho: do peito à ponta do bico. */
  s: number;
  lado: number;
  /** A asa, de -1 (embaixo) a 1 (em cima). */
  bate: number;
  forca: number;
  cor: Cor;
  /** Quanto a cabeça, a cauda e as asas já saíram do corpo (1 = tsuru pronto). */
  abre?: number;
  passo?: number;
}
function tsuru(f: Folha, o: Ave) {
  const { s } = o;
  const abre = o.abre ?? 1;
  const inclina = -0.1 * o.lado;
  const em = (x: number, y: number): P => {
    const [X, Y] = [x * o.lado * s, y * s];
    return [o.x + X * Math.cos(inclina) - Y * Math.sin(inclina), o.y + X * Math.sin(inclina) + Y * Math.cos(inclina)];
  };
  const a = o.bate * 1.05;
  /* fechado, tudo aponta para cima, como a base do pássaro */
  const vai = (x: number, y: number) => em(mist(x * 0.06, x, abre), mist(-1.15, y, abre));
  const [peito, rabo, quilha] = [em(mist(0.14, 0.42, abre), 0), em(mist(-0.14, -0.42, abre), 0), em(0, 0.5)];
  const nuca = vai(0.98, -0.62);
  const bico = vai(1.3, -0.4);
  const cauda = vai(-1.12, -0.6);
  const perto = vai(-0.2, -Math.sin(a) * 1.5 + Math.cos(a) * 0.62);
  const longe = vai(0.2, -Math.sin(a) * 1.4 - Math.cos(a) * 0.3);
  const papel = (cor: Cor, medida?: readonly [number, number]): Papel => ({
    cor,
    forca: o.forca,
    passo: o.passo ?? 4,
    r: 1.25,
    medida: medida && ([medida[0] * s, medida[1] * s] as const),
  });
  const meio = entre(rabo, peito, 0.52);
  /* da frente para trás: a asa de cá, o corpo, o pescoço, a cauda, a asa de lá */
  const luzAsa = 0.62 + o.bate * 0.3;
  const faces: readonly (readonly [P, P, P, number, Papel])[] = [
    [perto, rabo, meio, luzAsa + 0.12, papel(0, [1.45, 0.42])],
    [perto, meio, peito, luzAsa - 0.26, papel(0, [1.45, 0.42])],
    [quilha, rabo, peito, 0.42, papel(o.cor, [0.5, 0.84])],
    [nuca, em(0.2 * abre, -0.04), em(0.42 * abre, 0.2), 0.86, papel(o.cor, [0.85, 0.3])],
    [bico, nuca, entre(nuca, peito, 0.24), 0.95, papel(0, [0.34, 0.2])],
    [cauda, em(-0.2 * abre, -0.04), em(-0.42 * abre, 0.2), 0.6, papel(o.cor, [0.95, 0.3])],
    [longe, rabo, peito, 0.3 - o.bate * 0.16, papel(o.cor, [1.4, 0.84])],
  ];
  for (const [A, B, C, luz, p] of faces) {
    face(f, A, B, C, luz, p);
    tapa(f, [A, B, C]);
  }
}

/** Os fios de papel dobrado que pendem do alto, como no templo: balançam com o som, e cada peça gira no seu fio. */
function fios(f: Folha) {
  const { u, w } = f;
  const s = Math.min(1, w / (1000 * u));
  for (const [q, n, i] of [
    [0.205, 3, 1],
    [0.247, 2, 2],
    [0.772, 2, 4],
    [0.818, 3, 5],
  ]) {
    const x0 = q * w - f.olhar * 8 * u;
    const balanca = Math.sin(f.t * 0.6 + i) * 0.03 + hora(f, VENTO) * 0.05 * Math.sin(f.t * 1.1 + i * 2) + f.eco(0.2 + i * 0.05) * 0.12 * Math.sin(f.t * 3 + i);
    const fim = (30 + n * 36 + acaso(i) * 12) * s * u;
    for (let y = 0; y < fim; y += 5 * u) f.p(x0 + balanca * y, f.topo + y, 0.8 * u, 0, 0.4);
    for (let k = 0; k < n; k++) {
      const y = fim - k * 36 * s * u;
      const c = Math.cos(f.t * 0.5 + i + k * 1.9);
      const [a, b] = [15 * s * u, 11 * s * u * (0.25 + 0.75 * Math.abs(c))];
      const em = (X: number, Y: number): P => [x0 + balanca * y + X, f.topo + y + Y];
      const o: Papel = { cor: ((k + i) % 3) as Cor, forca: 0.95, passo: 3.9, r: 1.25 };
      face(f, em(-b, 0), em(0, -a), em(0, a), 0.62 + c * 0.3, { ...o, medida: [11 * s * u, 2 * a] });
      face(f, em(b, 0), em(0, -a), em(0, a), 0.62 - c * 0.3, { ...o, medida: [11 * s * u, 2 * a] });
      tapa(f, [em(-b, 0), em(0, -a), em(b, 0), em(0, a)]);
    }
  }
}

/** O bando: atravessa a cena em V, sobe um pouco, e a asa bate da frente para trás. */
const TRAVESSIA = 38;
/** No celular o bando voa mais longe, e por isso menor. */
const escalaDoBando = (f: Folha) => f.u * (f.w < 700 * f.u ? 0.68 : 1);
const rota = (f: Folha, i: number): P => {
  const v = (((f.t + 15) % TRAVESSIA) / TRAVESSIA) * 1.5 - 0.16;
  const fila = Math.ceil(i / 2);
  const lado = i % 2 ? 1 : -1;
  return [
    v * f.w - fila * 88 * escalaDoBando(f),
    f.topo + (84 + Math.sin(v * 5) * 20 + lado * fila * 28 * (escalaDoBando(f) / f.u) + Math.sin(f.t * 0.7 + i) * 4) * f.u,
  ];
};
function bando(f: Folha) {
  const vento = hora(f, VENTO);
  const n = 5;
  for (let i = 0; i < n; i++) {
    const [x, y] = rota(f, i);
    if (x < -60 * f.u || x > f.w + 60 * f.u) continue;
    const compasso = f.t * (2.1 + vento * 0.6) - Math.ceil(i / 2) * 0.7 + (i % 2) * 0.3;
    tsuru(f, {
      x,
      y,
      s: (41 - i * 2) * escalaDoBando(f),
      lado: 1,
      bate: Math.sin(compasso) * (0.6 + f.eco(i * 0.12) * 0.3) + 0.34,
      forca: 0.95 - i * 0.04,
      cor: i % 3 === 1 ? 2 : 1,
      passo: 3.9,
    });
  }
}

/** A folha que cai, dobra-se no ar e sai voando. */
const DOBRA = 33;
function folhaSolta(f: Folha) {
  const { u } = f;
  const t = (f.t + 1.6) % DOBRA;
  if (t > 19) return;
  const n = Math.floor((f.t + 1.6) / DOBRA);
  const L = 44 * u;
  const cai = lim(t / 11);
  const x0 = f.w * (n % 2 ? 0.64 : 0.455) + Math.sin(t * 0.9) * 30 * u * (1 - liso((t - 8) / 3));
  const y0 = mist(f.topo - 40 * u, f.topo + 118 * u, 1 - (1 - cai) ** 2);
  const papel = (cor: Cor): Papel => ({ cor, forca: 1, passo: 4.3, r: 1.35 });
  const poe = (A: P, B: P, C: P, luz: number, cor: Cor) => {
    face(f, A, B, C, luz, papel(cor));
    tapa(f, [A, B, C]);
  };
  if (t < 9.6) {
    const gira = Math.sin(t * 0.8) * 0.22;
    const em = (x: number, y: number): P => [x0 + (x * Math.cos(gira) - y * Math.sin(gira)) * L, y0 + (x * Math.sin(gira) + y * Math.cos(gira)) * L];
    const k1 = liso((t - 2.8) / 1.9); /* a ponta de baixo sobe até a de cima */
    const k2 = liso((t - 5.4) / 1.9); /* a direita vem para a esquerda */
    const k3 = liso((t - 7.9) / 1.7); /* e a peça vira de perfil: do outro lado já é a base do pássaro */
    const fino = 1 - k3;
    const pe = Math.cos(k1 * Math.PI);
    const dir = Math.cos(k2 * Math.PI);
    const [E, O, T] = [em(-fino, 0), em(0, 0), em(0, -1)];
    const D = em(dir * fino, k2 > 0 ? -Math.sin(k2 * Math.PI) * 0.18 : 0);
    if (k2 > 0) poe(D, O, T, k2 < 0.5 ? 0.9 - k2 : 0.5 + k2 * 0.4, k2 < 0.5 ? 0 : 1);
    if (k1 > 0.5 && k2 === 0) poe(em(0, pe), em(-1, 0), em(1, 0), 0.42 + k1 * 0.4, 1);
    poe(E, O, T, 0.66, 0);
    if (k2 === 0) poe(D, O, T, 0.86, 0);
    if (k1 <= 0.5) poe(em(0, pe), em(-1, 0), em(1, 0), 0.62 - k1 * 0.8, 0);
    return;
  }
  const abre = liso((t - 9.8) / 2.6);
  const vai = Math.max(0, t - 11.6);
  tsuru(f, {
    x: x0 + vai * vai * 21 * u,
    y: y0 - Math.sin(Math.min(1.571, vai * 0.5)) * 26 * u + Math.sin(f.t * 2.6) * 3 * u,
    s: mist(44, 34, lim(vai / 5)) * u,
    lado: 1,
    bate: abre * Math.sin(Math.max(0, t - 11) * 3.1) * 0.85,
    forca: 1,
    cor: 1,
    abre,
    passo: 4.1,
  });
}

/* ── O que está perto ── */
function barco(f: Folha) {
  const { u, w } = f;
  const v = ((f.t + 52) % 130) / 130;
  const x = mist(-80 * u, w + 80 * u, v) - f.olhar * 9 * u;
  const y = f.chao + 7 * u;
  /* com alguém no meio do lago, ele passa por trás e se apaga */
  const forca = 1 - f.ocupado * Math.exp(-(((x - f.lugar.x) / (250 * u)) ** 4));
  if (forca < 0.05) return;
  const sobe = naAgua(f, x, y) * u;
  const joga = Math.sin(f.t * 0.8) * 0.05 + (naAgua(f, x + 20 * u, y) - naAgua(f, x - 20 * u, y)) * 0.012;
  const s = 47 * u;
  const em = (a: number, b: number): P => [x + (a * Math.cos(joga) - b * Math.sin(joga)) * s, y - sobe + (a * Math.sin(joga) + b * Math.cos(joga)) * s];
  const papel = (cor: Cor): Papel => ({ cor, forca, passo: 4.2, r: 1.35 });
  const casco: readonly P[] = [em(-1.15, -0.5), em(-0.62, 0.12), em(0.62, 0.12), em(1.15, -0.5), em(0, -0.16)];
  face(f, casco[1], casco[0], casco[4], 0.94, papel(0));
  face(f, casco[4], casco[1], casco[2], 0.68, papel(0));
  face(f, casco[2], casco[4], casco[3], 0.4, papel(0));
  tapa(f, [casco[0], casco[1], casco[4]]);
  tapa(f, [casco[1], casco[2], casco[4]]);
  tapa(f, [casco[2], casco[3], casco[4]]);
  const [vela, p0, p1] = [em(0, -1.12), em(-0.52, -0.2), em(0.52, -0.2)];
  face(f, vela, p0, em(0, -0.14), 0.86, papel(1));
  face(f, vela, em(0, -0.14), p1, 0.36, papel(1));
  tapa(f, [vela, p0, p1]);
  /* a esteira: dois vincos que se abrem atrás dele */
  for (let i = 1; i < 22; i++)
    for (const l of [-1, 1]) {
      const X = x - (40 + i * 7) * u;
      f.p(X, y + (4 + l * i * 0.9 + i * 0.4) * u - naAgua(f, X, y) * 0.7 * u, 1.15 * u, 0, (1 - i / 22) * 0.75 * forca);
    }
}

/** Um pinheiro de saias dobradas: cada saia tem um lado na luz e outro na sombra. */
function pinheiro(f: Folha, x: number, pe: number, alto: number, i: number, forca: number) {
  const { u } = f;
  const vento = Math.sin(f.t * 0.7 + i * 1.7) * (0.012 + hora(f, VENTO) * 0.035);
  const som = f.eco(Math.abs(x - f.lugar.x) / (620 * u));
  const fecha = 1 - 0.5 * Math.sin(lim(f.troca * 1.4 - (i % 3) * 0.12) * Math.PI);
  const saias = 4;
  const luzE = mist(0.92, 0.34, hora(f, SOL));
  for (let k = 0; k < saias; k++) {
    const q = k / saias;
    const topo = pe - alto * (1 - q * 0.78);
    const base = topo + alto * (0.34 + q * 0.06);
    const meia = alto * (0.15 + q * 0.17) * fecha * (1 + som * 0.24 * (k % 2 ? 1 : 0.4));
    const des = (Y: number) => (pe - Y) * (vento + som * 0.03 * Math.sin(f.t * 5 + i));
    const [T, E, D, M]: P[] = [
      [x + des(topo), topo],
      [x - meia + des(base), base],
      [x + meia + des(base), base],
      [x + meia * 0.12 + des(base), base + alto * 0.05],
    ];
    const cor: Cor = i % 3 === 2 ? 0 : 2;
    const o: Papel = { cor, forca, passo: 5, r: 1.35 };
    face(f, T, E, M, luzE - k * 0.05, o);
    face(f, T, M, D, 1.2 - luzE - k * 0.05, o);
    tapa(f, [T, E, M, D]);
  }
  for (let y = 0; y < 12; y += 4) for (let j = -1; j <= 1; j++) f.p(x + j * 3.4 * u, pe - y * u, 1.2 * u, 0, forca * tom(f, 0.4 - j * 0.3));
}
function margens(f: Folha) {
  const { u, w } = f;
  const s = Math.min(1, w / (1000 * u));
  for (const [q, alto, dy, i] of [
    [0.028, 206, 30, 1],
    [0.098, 146, 20, 2],
    [0.157, 100, 8, 3],
    [0.978, 188, 32, 4],
    [0.915, 134, 20, 5],
    [0.852, 92, 8, 6],
  ]) {
    const H = Math.min(alto * s * u, f.chao - f.topo);
    pinheiro(f, q * w - f.olhar * (6 + alto * 0.06) * u, f.chao + dy * u, H, i, 0.95);
  }
}

/** Muito perto, fora de foco: a ponta de uma folha de cada lado, dobrada, encostada em quem olha. */
function perto(f: Folha) {
  const { u, w } = f;
  const anda = -f.olhar * 30 * u;
  for (const lado of [0, 1])
    for (let i = 0; i < 7; i++)
      for (let j = 0; j < 7 - i; j++) {
        const x = (i * 19 - 26) * u;
        const y = f.chao + (66 - j * 23 - i * 4 + Math.sin(f.t * 0.4 + lado) * 3) * u;
        f.luz(lado ? w - x + anda : x + anda, y, 21 * u, (i + j) % 2 ? 1 : 0, (i > j ? 0.05 : 0.1) * (f.claro ? 1.2 : 1));
      }
}

/** Os quadradinhos que o vento traz: cada um gira no seu vinco, e pisca de cor quando mostra o verso. */
function papeizinhos(f: Folha) {
  const { u, w } = f;
  const vento = hora(f, VENTO);
  const n = Math.round((w / u) * mist(0.018, 0.075, vento));
  for (let i = 0; i < n; i++) {
    const s = acaso(i + 8);
    const v = (f.t * (0.03 + s * 0.03) + acaso(i + 44)) % 1;
    const x = ((acaso(i) * w + v * (150 + 260 * vento) * u + Math.sin(f.t * 0.8 + i) * 18 * u) % (w + 40 * u)) - 20 * u;
    const y = mist(f.topo, f.chao + 24 * u, v) + Math.sin(v * 14 + i) * 10 * u;
    const vira = Math.sin(f.t * (0.8 + s) + i * 2);
    const some = Math.min(1, v * 9, (1 - v) * 7) * 0.9;
    const giro = i + f.t * 0.3;
    const [c, d] = [Math.cos(giro) * 3 * u, Math.sin(giro) * 3 * u];
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        f.p(x + a * c - b * d * vira, y + a * d + b * c * vira, 1.15 * u, vira > 0 ? 0 : i % 3 ? 1 : 2, some * tom(f, 0.35 + 0.6 * Math.abs(vira)));
  }
}

function saltador(f: Folha) {
  const { u } = f;
  const p = peixe(f);
  if (p.v < 0 || p.v > 1) return;
  const x = p.x + p.lado * p.v * 120 * u;
  const y = p.y - Math.sin(p.v * Math.PI) * 82 * u;
  const a = Math.atan2(-Math.cos(p.v * Math.PI) * 82 * Math.PI, 120) * p.lado;
  const s = 25 * u;
  const em = (i: number, j: number): P => [x + (i * p.lado * Math.cos(a) - j * Math.sin(a)) * s, y + (i * p.lado * Math.sin(a) + j * Math.cos(a)) * s];
  const rabo = Math.sin(f.t * 11) * 0.2;
  const o: Papel = { cor: 2, forca: Math.min(1, p.v * 8, (1 - p.v) * 8), passo: 3.8, r: 1.35 };
  face(f, em(1, 0), em(0, -0.55), em(-0.1, 0.02), 0.95, o);
  face(f, em(1, 0), em(-0.1, 0.02), em(0, 0.5), 0.5, { ...o, cor: 0 });
  face(f, em(-0.85, 0), em(0, -0.55), em(0, 0.5), 0.72, o);
  face(f, em(-0.7, 0), em(-1.4, -0.5 + rabo), em(-1.4, 0.45 + rabo), 0.9, { ...o, cor: 0 });
}

/* ── O objeto: dobras que se abrem ── */
/** A bolinha de agora, em fração do objeto: quem viaja precisa saber em que dobra ela está. */
const agora = { x: 0, y: 0, l: 1 };
/** Desfaz a conta da viagem: quanto do caminho esta fileira já andou, igual para todas as bolinhas dela. */
const andou = (e: number, s: number) => 0.5 - Math.sin(Math.asin(1 - 2 * e) / 3) + s * 0.25;

const cena: CenaViva = {
  chao(f) {
    limpa(f);
    barco(f);
    margens(f);
    lago(f);
  },
  lugar(f) {
    const { u } = f;
    const y = horizonte(f) + 3 * u;
    fios(f);
    papeizinhos(f);
    saltador(f);
    folhaSolta(f);
    bando(f);
    const livre = Math.min(1, (f.chao - f.topo) / (285 * u));
    serra(f, { y, alto: 116 * livre, largo: 196, forca: f.claro ? 0.74 : 0.92, passo: 5.7, anda: 7, cor: 2, semente: 5 });
    serra(f, { y: y - 4 * u, alto: 176 * livre, largo: 262, forca: 0.44, passo: 7.2, anda: 4, cor: 0, semente: 31 });
    ceu(f);
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'palavra:947', tamanho: 0.92 } /* o cisne no lago */,
    vazio: { gravura: 'palavra:16', tamanho: 0.98 } /* o barco a vela, pronto para sair */,
    ouvir: { gravura: 'palavra:339', solto: true } /* o passarinho que canta */,
    ler: { gravura: 'palavra:620', tamanho: 1.04 } /* o livro que se arma em castelo */,
    jogar: { gravura: 'palavra:759', solto: true, tamanho: 1.02 } /* a pipa */,
  },
  /* sai das faces da serra, dos dois lados */
  materia: (f, a, b) => [f.lugar.x + (a < 0.5 ? -1 : 1) * (150 + a * 260) * f.u, horizonte(f) - b * 90 * f.u],
  tempos: [2, 1.1],
  /**
   * Nasce dobrado em quatro: primeiro uma tira estreita no meio, que se abre para os dois lados em torno do vinco, e depois a metade
   * de cima levanta. Sai do mesmo jeito, ao contrário, e o quadradinho que sobra escorrega para a serra.
   */
  viaja(f, g, mx, my, e, s) {
    const { x, y, l } = agora;
    const [cx, cy] = [g.x - x * l, g.y - y * l];
    const T = andou(e, s) + (0.5 - y) * 0.45;
    const abre = liso((T - 0.42) / 0.55);
    const levanta = liso((T - 0.86) / 0.5);
    /* as abas dos lados giram em torno do vinco, a um sexto do meio */
    const V = 0.17;
    let [X, Y] = [x, y];
    let luz = 1;
    if (Math.abs(x) > V && abre < 1) {
      const a = (1 - abre) * Math.PI;
      const d = Math.abs(x) - V;
      X = Math.sign(x) * (V + d * Math.cos(a));
      Y += Math.sin(a) * d * 0.34;
      luz = 0.45 + 0.55 * Math.abs(Math.cos(a));
    }
    if (y < 0.06 && levanta < 1) {
      const a = (1 - levanta) * Math.PI;
      const d = 0.06 - y;
      Y = Y - y + 0.06 - d * Math.cos(a);
      X *= 1 + Math.sin(a) * 0.16;
      luz *= 0.45 + 0.55 * Math.abs(Math.cos(a));
    }
    const chega = liso(T / 0.42);
    const giro = (1 - chega) * 2.4 * f.indo;
    const pequeno = mist(0.4, 1, chega);
    const [A, B] = [X * l * pequeno, Y * l * pequeno];
    const deOnde = f.lugar.x + (mx < f.lugar.x ? -1 : 1) * 190 * f.u;
    g.x = mist(deOnde, cx, chega) + A * Math.cos(giro) - B * Math.sin(giro);
    g.y = mist(my, cy, chega) + A * Math.sin(giro) + B * Math.cos(giro);
    g.a *= luz;
  },
  mexe(f, g: Grao, x, y, s, l) {
    agora.x = x;
    agora.y = y;
    agora.l = l;
    /* pronto, ainda é papel: as duas metades abrem e fecham um pouco no vinco do meio, e a luz muda de lado */
    const a = Math.sin(f.t * 0.8) * 0.16 + f.eco(0.1) * 0.35;
    const aba = Math.max(0, Math.abs(x) - 0.04);
    g.x -= Math.sign(x) * aba * l * (1 - Math.cos(a * 1.6));
    g.y += (Math.sin(a) * aba * 0.16 + Math.sin(f.t * 0.65) * 0.008) * l;
    const sombra = x * Math.sin(f.t * 0.8) > 0 ? 0.13 * Math.abs(Math.sin(f.t * 0.8)) : 0;
    g.a *= 1 - sombra;
    /* e um vinco de luz corre por ele, em diagonal */
    const brilho = Math.exp(-(((x + y + 1.4 - ((f.t * 0.3) % 3.4)) / 0.07) ** 2));
    g.a = Math.min(1, g.a + brilho * 0.35);
    g.r *= 1 + brilho * 0.2 + (s > 0.9 ? 0.06 : 0);
  },
};
export default cena;
