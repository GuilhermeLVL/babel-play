import { acaso, GIRO, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha, Grao } from '../tipos';

/**
 * MOCHI: uma casa de chá ao entardecer, onde tudo é macio. A água da bica enche o cocho, o cocho pesa, o pilão sobe e cai na massa: o
 * tranco corre o balcão, e cada coisa responde do seu jeito, com o atraso de quem está mais longe. Os bolinhos pulam, amassam e
 * grudam um no outro, a farinha sobe, a tampa do vapor levanta, o pano da porta balança, e as nuvens da janela redonda também são massa.
 *
 * A tarde anda: a luz de mel, a hora do vapor, e a noite de lua com o vento de pétalas.
 */
const hora = (f: Folha, k: number) => {
  const d = Math.abs((((f.t / 60 + 0.22 - k) % 3) + 3) % 3 - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const VAPOR = 1;
const LUA = 2;
const tom = (f: Folha, luz: number) => (f.claro ? 0.98 - 0.56 * lim(luz) : 0.1 + 0.9 * lim(luz));
/** Farinha, vapor, poeira: no claro são só um sopro de tinta. */
const pouca = (f: Folha) => (f.claro ? 0.42 : 1);
const estreita = (f: Folha) => f.w < 700 * f.u;
const caber = (f: Folha) => Math.min(1, f.w / (1150 * f.u), (f.chao - f.topo) / (250 * f.u)) * f.u;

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
const tapa = (y0: number, y1: number, faixa: (y: number) => readonly [de: number, ate: number]) => {
  for (let j = Math.max(0, Math.round(y0 / LADO)); j <= Math.min(linhas - 1, Math.round(y1 / LADO)); j++) {
    const [a, b] = faixa(j * LADO);
    const i0 = Math.max(0, Math.round(a / LADO));
    const i1 = Math.min(colunas - 1, Math.round(b / LADO));
    if (i1 >= i0) tampa.fill(1, j * colunas + i0, j * colunas + i1 + 1);
  }
};
const elipse = (x: number, y: number, rx: number, ry: number) =>
  tapa(y - ry, y + ry, (Y) => {
    const m = rx * Math.sqrt(Math.max(0, 1 - ((Y - y) / ry) ** 2));
    return [x - m, x + m];
  });

/* ── O pilão de água, e o tranco que ele dá em tudo ── */
const BATE = 11;
/** A batida: aos nove segundos e meio de cada volta. */
const CAI = 9.5;
const volta = (f: Folha) => (f.t + 1.35) % BATE;
/** Quanto o pilão está no alto (0 a 1), e quanto o cocho está cheio. */
const pilao = (f: Folha) => {
  const v = volta(f);
  const sobe = liso((v - 6.6) / 2.1);
  const cai = v > 9.1 ? ((v - 9.1) / 0.4) ** 2 : 0;
  const quica = v > CAI ? Math.exp(-(v - CAI) * 4) * Math.abs(Math.sin((v - CAI) * 9)) * 0.14 : 0;
  return { alto: v > CAI ? quica : sobe * (1 - lim(cai)), cheio: v < 6.8 ? 0.15 + 0.85 * (v / 6.8) : 1 - liso((v - 7.6) / 1.2) * 0.85, vira: liso((v - 7.4) / 0.8) * (1 - liso((v - 9.1) / 0.4)) };
};
const usu = (f: Folha) => {
  const s = caber(f);
  return { x: f.w * 0.122 - f.olhar * 9 * f.u, pe: f.chao + 34 * f.u, s };
};
/** Há quanto tempo a batida chegou aqui: ela corre o balcão a setecentos por segundo. */
const chegou = (f: Folha, x: number) => {
  const v = volta(f) - CAI;
  return (v < 0 ? v + BATE : v) - Math.abs(x - usu(f).x) / (700 * f.u);
};
/** O pulo (para cima, em unidades) e o amasso (positivo = achatado) de quem está em `x`. */
function tranco(f: Folha, x: number, leve: number) {
  const t = chegou(f, x);
  const troca = Math.sin(f.troca * Math.PI);
  const som = f.eco(Math.abs(x - f.lugar.x) / (700 * f.u));
  let pulo = som * 16 * (0.5 + 0.5 * Math.sin(f.t * 6 + x * 0.02)) + troca * 14 * leve;
  let amassa = 0.035 * Math.sin(f.t * 0.9 + x * 0.013) + som * 0.12 * Math.cos(f.t * 6 + x * 0.02) - troca * 0.12;
  if (t > 0 && t < 3.4) {
    const some = Math.exp(-t * 1.5);
    const fase = t * 4.6;
    pulo += some * Math.abs(Math.sin(fase)) * 25 * leve;
    amassa += some * Math.cos(fase * 2) * 0.24;
  }
  return { pulo, amassa };
}

/** A luz: a janela atrás, à esquerda de quem olha, e o quentinho do vapor. */
const sombra = (a: number, b: number) => {
  const z = Math.sqrt(Math.max(0, 1 - a * a - b * b));
  return lim(0.32 + z * 0.3 - a * 0.4 - b * 0.5);
};
/** Uma bola de massa: macia, com o pé assentado e a farinha por cima. */
function massa(f: Folha, x: number, pe: number, R: number, amassa: number, cor: Cor, i: number, forca = 1, passo = 5) {
  const { u } = f;
  const [rx, ry] = [R * (1 + amassa * 0.62), R * 0.82 * (1 - amassa)];
  const cy = pe - ry * 0.86;
  const n = Math.round((R * R * 0.82 * Math.PI) / (passo * passo * 0.9 * u * u));
  for (let k = 0; k < n; k++) {
    const r = Math.sqrt((k + 0.5) / n);
    const a = Math.cos(k * GIRO + i) * r;
    const b0 = Math.sin(k * GIRO + i) * r;
    /* o peso assenta a barriga */
    const b = b0 > 0 ? b0 * 0.86 : b0;
    const [X, Y] = [cx(x, a, rx, b0), cy + b * ry];
    if (tapado(X, Y)) continue;
    const luz = sombra(a, b0);
    const farinha = acaso(k * 3 + i * 91) > 0.9 && b0 < 0.2;
    const beira = r > 0.94;
    if (f.claro) {
      /* no papel, massa branca é papel: só a sombra e a beira têm tinta. A colorida é que enche */
      const some = (1 - luz) ** 1.7;
      if (cor) f.p(X, Y, (1.75 - luz * 0.3) * u, some > 0.5 && k % 3 === 0 ? 0 : cor, forca * (beira ? 1 : 0.72 + 0.28 * some));
      else f.p(X, Y, (1 + some * 0.5) * u, 0, forca * (beira ? 0.62 : 0.05 + some * 0.72));
      continue;
    }
    f.p(X, Y, (1.15 + luz * 0.6 + (farinha ? 0.25 : 0)) * u, farinha ? 0 : cor, forca * tom(f, luz * 1.05 + (farinha ? 0.25 : 0) + (beira && b0 < 0 ? 0.24 : 0)));
  }
  elipse(x, cy, rx * 0.97, ry * 0.95);
  return { x, cy, rx, ry };
}
/** A bola de massa é um pouco mais larga embaixo. */
const cx = (x: number, a: number, rx: number, b: number) => x + a * rx * (1 + b * 0.09);

/* ── Os bolinhos na bandeja ── */
interface Bolinho {
  x: number;
  R: number;
  cor: Cor;
  leve: number;
}
/** No celular a bandeja é a dona da cena: sem pilão, sem tigela, e os bolinhos maiores. */
const daBandeja = (f: Folha) => (estreita(f) ? 0.56 * Math.min(f.u, f.w / 600) * 1.45 : caber(f));
const bandeja = (f: Folha) => ({ x: f.lugar.x - 8 * f.u - f.olhar * 7 * f.u, y: f.chao + 22 * f.u, rx: 292 * daBandeja(f), ry: 31 * daBandeja(f) });
/** O bolinho que passa rolando: trinta segundos, da direita para a esquerda, empurrando quem está no caminho. */
const PASSEIO = 34;
const rolando = (f: Folha) => {
  const v = ((f.t + 19) % PASSEIO) / 9;
  return { v, x: mist(f.w + 90 * f.u, -90 * f.u, v), R: 43 * caber(f) };
};
function turma(f: Folha): Bolinho[] {
  const s = daBandeja(f);
  const B = bandeja(f);
  const r = rolando(f);
  /* com alguém no meio da bandeja, eles se apertam para os lados */
  const abre = liso(f.ocupado);
  return (
    [
      [-206, 32, 1, 0.9],
      [-136, 47, 0, 0.6],
      [-54, 36, 2, 0.95],
      [12, 29, 0, 1.2],
      [118, 58, 0, 0.45],
      [203, 34, 1, 0.9],
      [251, 23, 0, 1.15],
    ] as const
  ).map(([X, R, cor, leve], i) => {
    const lado = i < 4 ? -1 : 1;
    let x = B.x + (X + Math.sin(f.t * 0.35 + i * 2) * 4) * s;
    x = mist(x, B.x + lado * (170 + (lado < 0 ? 3 - i : i - 4) * 40) * s, abre);
    if (r.v < 1) {
      const d = (x - r.x) / (s * 80);
      x += Math.sign(d) * Math.exp(-d * d) * 26 * s;
    }
    return { x, R: R * s * mist(1, i === 4 ? 0.66 : 0.8, abre), cor, leve };
  });
}
function bolinhos(f: Folha) {
  const { u } = f;
  const B = bandeja(f);
  const T = turma(f);
  const feitos = T.map((b, i) => {
    const { pulo, amassa } = tranco(f, b.x, b.leve);
    return { ...b, i, pulo: pulo * u, amassa, pe: B.y + (i % 2 ? -5 : 9) * u };
  });
  /* o fio de massa entre os que grudaram: estica quando um pula e o outro não */
  for (const [a, b] of [
    [0, 1],
    [2, 3],
    [4, 5],
  ] as const) {
    const [p, q] = [feitos[a], feitos[b]];
    const [x0, x1] = [p.x + p.R * 0.72, q.x - q.R * 0.72];
    if (x1 - x0 > 90 * u || f.ocupado > 0.6) continue;
    const [y0, y1] = [p.pe - p.pulo - p.R * 0.62, q.pe - q.pulo - q.R * 0.62];
    const fino = Math.max(1.6 * u, Math.min(p.R, q.R) * (0.32 - (Math.abs(y1 - y0) + Math.max(0, x1 - x0)) / (190 * u)));
    const m = Math.max(3, Math.round((x1 - x0) / (4.4 * u)));
    for (let k = 0; k <= m; k++) {
      const v = k / m;
      const h = fino + (Math.min(p.R, q.R) * 0.5 - fino) * (v * 2 - 1) ** 4;
      const n = Math.max(1, Math.round((h * 2) / (4.4 * u)));
      for (let j = 0; j <= n; j++) {
        const c = (j / n) * 2 - 1;
        f.p(mist(x0, x1, v), mist(y0, y1, v) + Math.sin(v * Math.PI) * 5 * u + c * h, 1.4 * u, 0, tom(f, 0.62 - c * 0.34));
      }
    }
  }
  /* os da frente primeiro */
  for (const b of feitos.filter((v) => v.i % 2 === 0).concat(feitos.filter((v) => v.i % 2))) massa(f, b.x, b.pe - b.pulo, b.R, b.amassa, b.cor, b.i);
  /* o do meio leva a laranjinha por cima, como manda o ano-novo */
  const m = feitos[4];
  const o = tranco(f, m.x + 20 * u, 1.3);
  if (f.ocupado < 0.7) {
    const y = m.pe - m.pulo - m.R * 1.5 * (1 - m.amassa) - o.pulo * 0.5 * u;
    massa(f, m.x - 1 * u, y + 5 * u, m.R * 0.6, o.amassa, 0, 11, 1 - f.ocupado);
    massa(f, m.x, y - m.R * 0.82, m.R * 0.29, o.amassa * 0.5, 1, 12, 1 - f.ocupado, 3.9);
  }
}
function passeio(f: Folha) {
  const r = rolando(f);
  if (r.v >= 1) return;
  const { u } = f;
  const { pulo, amassa } = tranco(f, r.x, 0.8);
  const anda = Math.abs(Math.sin(r.v * 21)) * 15;
  const pe = f.chao + 50 * u;
  massa(f, r.x, pe - (pulo + anda) * u, r.R, amassa + 0.14 * Math.cos(r.v * 42), 2, 40);
  /* a farinha que ele levanta */
  for (let i = 0; i < 16; i++) {
    const v = (f.t * 1.1 + i / 16) % 1;
    f.p(r.x + r.R + (v * 60 + acaso(i) * 12) * u, pe - v * (14 + acaso(i + 4) * 16) * u, (1.4 - v * 0.6) * u, 0, (1 - v) * 0.6 * pouca(f));
  }
}
function tabuleiro(f: Folha) {
  const { u } = f;
  const B = bandeja(f);
  /* a bandeja de laca, com a borda alta e a farinha por dentro */
  for (let j = 0; j < 3; j++) {
    const n = Math.round((B.rx * 4.1) / (5.2 * u));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const y = B.y + Math.sin(a) * (B.ry + j * 1.2 * u) + (Math.sin(a) > 0 ? j * 4.4 * u : j * -1.5 * u);
      const x = B.x + Math.cos(a) * (B.rx + (Math.sin(a) > 0 ? -j : j) * 2 * u);
      if (!tapado(x, y)) f.p(x, y, 1.3 * u, j === 1 ? 1 : 0, tom(f, (j === 0 ? 0.8 : 0.42) - Math.cos(a) * 0.24));
    }
  }
  for (let i = 0; i < 520; i++) {
    const r = Math.sqrt((i + 0.5) / 520) * 0.97;
    const a = i * GIRO;
    const [x, y] = [B.x + Math.cos(a) * r * B.rx, B.y + Math.sin(a) * r * B.ry];
    if (tapado(x, y)) continue;
    const t = chegou(f, x);
    const salta = t > 0 && t < 0.9 ? Math.sin((t / 0.9) * Math.PI) * acaso(i + 5) * 15 : 0;
    const monte = 0.5 + 0.5 * Math.sin(Math.cos(a) * r * 9 + 1) * Math.sin(Math.sin(a) * r * 5 + i * 0.002);
    f.p(x, y - salta * u, (0.85 + acaso(i) * 0.6) * u, 0, (f.claro ? 0.1 : 0.24) + monte * 0.36 + salta * 0.02);
  }
  elipse(B.x, B.y, B.rx, B.ry + 8 * u);
}

/* ── O balcão ── */
function balcao(f: Folha) {
  const { u, w } = f;
  const y0 = f.chao - 30 * u;
  for (let j = 0; j < 15; j++) {
    const q = j / 14;
    const y = y0 + (q * 52 + q * q * 42) * u;
    const passo = (6.7 + q * 2) * u;
    for (let x = ((j % 2) * passo) / 2 - 4; x < w; x += passo) {
      if (tapado(x, y)) continue;
      const X = (x + f.olhar * q * 9 * u) / u;
      const veio = 0.5 + 0.5 * Math.sin(j * 1.3 + Math.sin(X / 170 + j * 0.28) * 3 + Math.sin(X / 60) * 0.5);
      /* a onda do tranco se vê passar na madeira */
      const t = chegou(f, x);
      const onda = t > 0 && t < 0.35 ? 1 - t / 0.35 : 0;
      const luz = 0.1 + veio * 0.24 + Math.exp(-(((x - f.lugar.x) / (420 * u)) ** 2)) * 0.2 + (j === 0 ? 0.42 : 0) + onda * 0.4;
      f.p(x, y - onda * 3 * u, (0.92 + q * 0.3 + (j === 0 ? 0.3 : 0)) * u, veio > 0.88 && j ? 1 : 0, tom(f, luz) * (f.claro ? 0.34 : 0.72));
    }
  }
}

/* ── O pilão ── */
function moinho(f: Folha) {
  if (estreita(f)) return;
  const { u } = f;
  const U = usu(f);
  const { s } = U;
  const alto = 84 * s;
  const boca = U.pe - alto;
  const P = pilao(f);
  const v = volta(f);
  const bate = v > CAI ? Math.exp(-(v - CAI) * 3) : 0;
  /* a massa no cocho: afunda no meio quando o pilão está nela, e cresce de volta */
  const fundo = 1 - P.alto;
  for (let i = 0; i < 190; i++) {
    const r = Math.sqrt((i + 0.5) / 190);
    const [a, b] = [Math.cos(i * GIRO) * r, Math.sin(i * GIRO) * r];
    const sobe = (Math.cos(r * 1.571) * mist(30, 9, fundo) + Math.exp(-(((r - 0.66) / 0.2) ** 2)) * 13 * fundo) * (1 + 0.12 * Math.sin(bate * 14));
    const x = U.x + a * 53 * s;
    const y = boca + (b * 11 - sobe + 3) * s;
    if (!tapado(x, y)) f.p(x, y, 1.5 * u, 0, tom(f, 0.72 - a * 0.3 - b * 0.2 + bate * 0.2));
  }
  tapa(boca - 14 * s, boca + 2 * s, (y) => {
    const m = 50 * s * Math.sqrt(lim((y - boca + 18 * s) / (16 * s)));
    return [U.x - m, U.x + m];
  });
  /* o cocho de tronco: cintura fina, casca em riscos e dois aros */
  const filas = Math.round(alto / (5 * u));
  const largo = (h: number) => (64 - 17 * Math.sin(lim(h * 1.1) * Math.PI) + (h < 0.1 ? 5 : 0)) * s;
  for (let j = 0; j <= filas; j++) {
    const h = j / filas;
    const m = largo(h);
    const n = Math.round((m * Math.PI) / (5.7 * u));
    for (let i = 0; i <= n; i++) {
      const a = ((i + (j % 2) * 0.5) / n - 0.5) * Math.PI;
      if (a > 1.571) continue;
      const [x, y] = [U.x + Math.sin(a) * m, U.pe - h * alto + Math.cos(a) * 9 * s];
      const aro = Math.abs(h - 0.2) < 0.035 || Math.abs(h - 0.86) < 0.035;
      const casca = 0.5 + 0.5 * Math.sin(a * 13 + Math.sin(h * 5) * 1.3);
      f.p(x, y, (aro ? 1.5 : 1.2) * u, aro ? 1 : 0, tom(f, aro ? 0.8 - a * 0.2 : 0.14 + Math.max(0, Math.cos(a + 0.7)) * 0.5 + casca * 0.2));
    }
  }
  tapa(boca, U.pe + 8 * s, (y) => {
    const m = largo(lim((U.pe - y) / alto));
    return [U.x - m, U.x + m];
  });
}
function alavanca(f: Folha) {
  if (estreita(f)) return;
  const { u } = f;
  const U = usu(f);
  const { s } = U;
  const P = pilao(f);
  const boca = U.pe - 84 * s;
  /* o eixo, e a vara que gira nele: a cabeça de um lado, o cocho d'água do outro */
  const [ex, ey] = [U.x + 172 * s, boca - 34 * s];
  const a = -0.03 + P.alto * 0.42;
  const em = (d: number, k = 0) => [ex - Math.cos(a) * d * s + Math.sin(a) * k * s, ey - Math.sin(a) * d * s + Math.cos(a) * k * s] as const;
  const ponto = (x: number, y: number, r: number, cor: Cor, luz: number) => {
    if (!tapado(x, y)) f.p(x, y, r * u, cor, tom(f, luz));
  };
  /* a cabeça do pilão: um toco roliço, com a ponta enfarinhada */
  const [hx, hy] = em(172);
  for (let j = -7; j <= 9; j++)
    for (let i = -4; i <= 4; i++) {
      const c = i / 4;
      const [X, Y] = [hx + (c * 19 - Math.sin(a) * j * -4.6) * s, hy + (j * 4.7 + Math.sqrt(1 - c * c) * 4) * s];
      ponto(X, Y, 1.4, j > 5 ? 0 : 1, j > 5 ? 0.95 - c * 0.15 : 0.62 - c * 0.36 + (j === -7 ? 0.25 : 0));
    }
  tapa(hy - 34 * s, hy + 46 * s, () => [hx - 20 * s, hx + 20 * s]);
  /* o cocho d'água: a caixa que enche e entorna */
  const [cx0, cy0] = em(-80);
  for (let j = 0; j < 6; j++)
    for (let i = -6; i <= 6; i++) {
      const [x, y] = [cx0 + (i * 4.6 * Math.cos(a) - j * 4.4 * Math.sin(-a)) * s, cy0 + (i * 4.6 * Math.sin(-a) * -1 - 12 + j * 4.6) * s];
      const agua = 1 - j / 6 < P.cheio && Math.abs(i) < 6;
      ponto(x, y, agua ? 1.4 : 1.2, agua ? 2 : 0, agua ? 0.62 + 0.3 * Math.sin(f.t * 3 + i) ** 2 : 0.5 - i * 0.05);
    }
  tapa(cy0 - 14 * s, cy0 + 14 * s, () => [cx0 - 28 * s, cx0 + 28 * s]);
  for (let d = -58; d < 152; d += 4.4) for (let k = -1; k <= 1; k++) ponto(...em(d, k * 4), 1.3, 0, 0.6 - k * 0.32 + 0.1 * Math.sin(d * 0.2));
  /* o esteio, em forquilha */
  for (let y = -6; y < 108; y += 4.6)
    for (const k of [-1, 0, 1]) {
      const abre = y < 16 ? (16 - y) * 0.35 : 0;
      ponto(ex + (k * 5 + k * abre) * s, ey + y * s, 1.3, 0, 0.5 - k * 0.3);
    }
  for (let i = 0; i < 12; i++) ponto(ex + Math.cos((i / 12) * TAU) * 6 * s, ey + Math.sin((i / 12) * TAU) * 6 * s, 1.4, 1, 0.9);
  /* a bica de bambu, com os nós, e o fio d'água */
  const [bx, by] = [ex + 84 * s, f.topo + 46 * s];
  for (let i = 0; i < 26; i++)
    for (let k = -2; k <= 2; k++) {
      const no = i % 9 === 4;
      ponto(bx - 9 * s + i * 4.6 * s, by + (k * (no ? 4.1 : 3.5) - i * 0.9) * s, no ? 1.5 : 1.3, 1, 0.68 - k * 0.2 + (no ? 0.2 : 0));
    }
  const ate = cy0 - 14 * s;
  for (let i = 0; i < 40; i++) {
    const v = (i / 40 + f.t * 0.9) % 1;
    const y = mist(by + 7 * s, ate, v * v * 0.5 + v * 0.5);
    ponto(bx - 9 * s + Math.sin(y * 0.12 + f.t * 5) * 1.1 * u + ((i % 3) - 1) * 1.7 * s, y, 1.35, 2, 0.75);
  }
  for (let i = 0; i < 12; i++) {
    const v = (f.t * 1.7 + acaso(i)) % 1;
    ponto(bx - 9 * s + (acaso(i + 3) - 0.5) * 44 * v * s, ate - Math.sin(v * Math.PI) * 11 * s, 1.1, 2, 0.8 * (1 - v));
  }
  /* o que entorna quando ele vira */
  if (P.vira > 0.05)
    for (let i = 0; i < 44; i++) {
      const v = (f.t * 1.4 + acaso(i)) % 1;
      f.p(cx0 + (22 + v * 12 + acaso(i + 9) * 7) * s, cy0 + (6 + v * v * 74) * s, 1.4 * u, 2, P.vira * (1 - v * 0.5) * 0.85);
    }
  /* a farinha que a batida levanta: uma coroa que abre e fica no ar */
  const t = volta(f) - CAI + (volta(f) < CAI ? BATE : 0);
  if (t < 5)
    for (let i = 0; i < 120; i++) {
      const b = acaso(i) * Math.PI;
      const longe = (1 - Math.exp(-t * (1.6 + acaso(i + 3)))) * (44 + acaso(i + 6) * 104);
      const x = U.x + Math.cos(b) * longe * 1.25 * s + Math.sin(f.t * 0.7 + i) * 5 * u;
      const y = boca - 8 * s - (Math.sin(b) * longe * 0.66 - t * t * 3) * s;
      f.p(x, y, (0.9 + acaso(i + 2) * 1.1) * u, 0, (1 - t / 5) ** 1.4 * 0.8 * pouca(f));
    }
}

/* ── O lado do chá ── */
/** Vapor: fios que sobem em S e se abrem. */
function vapor(f: Folha, x: number, y: number, alto: number, largo: number, forca: number, semente: number) {
  if (forca < 0.03) return;
  const { u } = f;
  const n = Math.round(alto * 0.62);
  for (let i = 0; i < n; i++) {
    const v = (f.t * 0.085 + acaso(i + semente)) % 1;
    const fio = (i % 3) - 1;
    const abre = 0.25 + v * 1.1;
    const X = x + (fio * largo * 0.42 * abre + Math.sin(v * 6.5 - f.t * 0.8 + fio * 2 + semente) * largo * 0.4 * v + (acaso(i + semente + 5) - 0.5) * largo * 0.36 * abre) * u;
    const Y = y - v * alto * u;
    if (!tapado(X, Y)) f.p(X, Y, (1 + Math.sin(v * Math.PI) * 0.9) * u, 0, forca * pouca(f) * Math.sin(v * Math.PI) ** 0.8 * 0.62);
  }
}
const chawan = (f: Folha) => ({ x: f.w * 0.79 - f.olhar * 9 * f.u, pe: f.chao + 30 * f.u, s: caber(f) });
function cha(f: Folha) {
  if (estreita(f)) return;
  const { u } = f;
  const C = chawan(f);
  const { s } = C;
  const { pulo, amassa } = tranco(f, C.x, 0.22);
  const pe = C.pe - pulo * u;
  const [R, alto] = [66 * s, 62 * s];
  const boca = pe - alto;
  /* o chá: espuma verde que gira, com o anel que o tranco abre */
  for (let i = 0; i < 170; i++) {
    const r = Math.sqrt((i + 0.5) / 170);
    const a = i * GIRO + f.t * 0.12 + r * 2;
    const t = chegou(f, C.x);
    const anel = t > 0 && t < 1.6 ? Math.exp(-(((r - t * 0.75) / 0.12) ** 2)) * (1 - t / 1.6) : 0;
    const espuma = 0.5 + 0.5 * Math.sin(a * 3 - r * 7);
    f.p(C.x + Math.cos(a) * r * R * 0.9, boca + Math.sin(a) * r * 12.5 * s - anel * 3 * u + amassa * 4 * u, 1.45 * u, 1, tom(f, 0.4 + espuma * 0.42 + anel * 0.4) * (f.claro ? 1.2 : 1));
  }
  for (let i = 0; i < 74; i++) {
    const a = (i / 74) * TAU;
    f.p(C.x + Math.cos(a) * R, boca + Math.sin(a) * 15 * s, 1.5 * u, 0, tom(f, 0.86 - Math.cos(a) * 0.2 - Math.sin(a) * 0.1));
  }
  elipse(C.x, boca, R, 15 * s);
  /* a tigela: barro torto de torno, esmalte que escorreu */
  const filas = Math.round(alto / (4.9 * u));
  const largo = (h: number) => (h < 0.1 ? 0.46 : Math.sin(mist(0.72, 1.571, Math.min(1, (h - 0.1) / 0.62)))) * R;
  for (let j = 0; j <= filas; j++) {
    const h = j / filas;
    const m = largo(h);
    const n = Math.round((m * Math.PI) / (5.6 * u));
    for (let i = 0; i <= n; i++) {
      const a = ((i + (j % 2) * 0.5) / n - 0.5) * Math.PI;
      if (a > 1.571) continue;
      const [x, y] = [C.x + Math.sin(a) * m, pe - h * alto + Math.cos(a) * 14 * s * (0.4 + h * 0.6)];
      if (y < boca + 12 * s * Math.cos(a) + 2 * u) continue;
      const esmalte = h > 0.44 + 0.13 * Math.sin(a * 4 + 1) + 0.07 * Math.sin(a * 9);
      const luz = 0.12 + Math.max(0, Math.cos(a + 0.75)) * 0.6 + (esmalte ? 0.14 : 0) + Math.exp(-(((a + 0.8) / 0.16) ** 2)) * 0.3;
      f.p(x, y, 1.3 * u, esmalte ? 2 : 0, tom(f, luz));
    }
  }
  tapa(boca, pe + 6 * s, (y) => {
    const m = largo(lim((pe - y) / alto + 0.1));
    return [C.x - m, C.x + m];
  });
}
const vaporeira = (f: Folha) => ({ x: f.w * 0.915 - f.olhar * 10 * f.u, pe: f.chao + 26 * f.u, s: caber(f) });
/** A tampa levanta quando o tranco chega, e na hora do vapor respira sozinha. */
const tampaDoVapor = (f: Folha, x: number) => {
  const t = chegou(f, x);
  return (t > 0 && t < 2.6 ? Math.sin((t / 2.6) * Math.PI) ** 0.6 : 0) * 13 + hora(f, VAPOR) * (7 + 5 * Math.sin(f.t * 1.3)) + f.eco(0.7) * 14;
};
function vapores(f: Folha) {
  if (estreita(f)) return;
  const { u } = f;
  const V = vaporeira(f);
  const { s } = V;
  const R = 78 * s;
  const andar = 34 * s;
  const levanta = tampaDoVapor(f, V.x) * s;
  /* três andares de bambu trançado, com o aro de cima e o de baixo */
  for (let k = 0; k < 3; k++) {
    const { pulo } = tranco(f, V.x + k * 12, 0.1 + k * 0.08);
    const pe = V.pe - k * andar - pulo * u;
    for (let j = 0; j < 7; j++) {
      const n = Math.round((R * Math.PI) / (5.7 * u));
      for (let i = 0; i <= n; i++) {
        const a = ((i + (j % 2) * 0.5) / n - 0.5) * Math.PI;
        if (a > 1.571) continue;
        const aro = j === 0 || j >= 5;
        const trama = (Math.floor(i / 2) + j) % 2;
        const luz = Math.max(0, Math.cos(a + 0.7)) * 0.52 + (aro ? 0.32 : trama ? 0.22 : 0.02) + (Math.abs(a + 0.2) < 0.04 ? 0.3 : 0);
        f.p(V.x + Math.sin(a) * R, pe - (j / 6.4) * andar + Math.cos(a) * 11 * s, (aro ? 1.4 : 1.2) * u, aro ? 0 : 1, tom(f, luz));
      }
    }
  }
  const topo = V.pe - 3 * andar - levanta;
  /* o que se vê na fresta: três bolinhos no vapor */
  if (levanta > 4 * s) f.luz(V.x, topo + 7 * s, 84 * s, 0, 0.018 * (levanta / s));
  for (let j = 0; j < 8; j++) {
    const q = j / 7;
    const m = R * 1.03 * Math.cos(q * 1.35);
    const n = Math.max(3, Math.round((m * Math.PI) / (5.7 * u)));
    for (let i = 0; i <= n; i++) {
      const a = ((i + (j % 2) * 0.5) / n - 0.5) * Math.PI;
      if (a > 1.571) continue;
      const trama = (i + j) % 3 === 0;
      f.p(V.x + Math.sin(a) * m, topo - q * 24 * s + Math.cos(a) * 11 * s * (1 - q * 0.7), 1.3 * u, trama ? 1 : 0, tom(f, 0.2 + Math.max(0, Math.cos(a + 0.7)) * 0.5 + q * 0.26 + (j === 0 ? 0.2 : 0)));
    }
  }
  for (let i = 0; i < 24; i++) {
    const r = Math.sqrt((i + 0.5) / 24) * 8 * s;
    f.p(V.x + Math.cos(i * GIRO) * r, topo - 27 * s + Math.sin(i * GIRO) * r * 0.7, 1.4 * u, 0, tom(f, 0.7 - Math.sin(i * GIRO) * 0.3));
  }
  tapa(topo - 24 * s, V.pe + 10 * s, (y) => {
    const m = y < topo ? R * Math.sqrt(lim((y - topo + 28 * s) / (28 * s))) : R;
    return [V.x - m, V.x + m];
  });
}
/** Os espetinhos de três cores, no copo: balançam como vara. */
function espetos(f: Folha) {
  if (estreita(f)) return;
  const { u } = f;
  const s = caber(f);
  const x0 = f.w * 0.71 - f.olhar * 8 * u;
  const pe = f.chao + 12 * u;
  const { amassa, pulo } = tranco(f, x0, 0.3);
  /* o copo de bambu */
  for (let j = 0; j < 10; j++)
    for (let i = 0; i <= 13; i++) {
      const a = ((i + (j % 2) * 0.5) / 13 - 0.5) * Math.PI;
      if (a > 1.571) continue;
      f.p(x0 + Math.sin(a) * 19 * s, pe - pulo * u - j * 4.9 * s + Math.cos(a) * 5 * s, 1.3 * u, 1, tom(f, 0.14 + Math.max(0, Math.cos(a + 0.7)) * 0.56 + (j === 9 || j === 5 ? 0.28 : 0)));
    }
  tapa(pe - pulo * u - 44 * s, pe + 4 * s, () => [x0 - 19 * s, x0 + 19 * s]);
  for (const [k, g] of [-0.38, 0.01, 0.4].entries()) {
    const a = g + amassa * 0.5 * (k - 1.2) + Math.sin(f.t * 0.8 + k) * 0.02;
    const [c, d] = [Math.sin(a), -Math.cos(a)];
    const L = (150 - Math.abs(k - 1) * 16) * s;
    const [bx, by] = [x0 + (k - 1) * 7 * s, pe - pulo * u - 40 * s];
    for (let b = 0; b < 3; b++) {
      const q = L - (14 + b * 29) * s;
      const cor: Cor = b === 0 ? 2 : b === 1 ? 0 : 1;
      const [X, Y] = [bx + c * q, by + d * q];
      massa(f, X, Y + 11.5 * s, 16.4 * s, amassa * 0.6, cor, 60 + k * 5 + b, 1, 4);
    }
    for (let q = 0; q < L + 7 * s; q += 4 * s) if (!tapado(bx + c * q, by + d * q)) f.p(bx + c * q, by + d * q, 1.2 * u, 0, tom(f, 0.7));
  }
}
/** O pano da porta: três tiras com o desenho da casa, que o vapor e o tranco balançam. */
function noren(f: Folha) {
  if (estreita(f)) return;
  const { u, w } = f;
  const s = caber(f);
  const x0 = w * 0.735 - f.olhar * 5 * u;
  const largo = 62 * s;
  const y0 = f.topo + 6 * u;
  const alto = 84 * s;
  for (let x = -10 * u; x < largo * 4 + 14 * u; x += 4.6 * u) for (let k = 0; k < 2; k++) f.p(x0 + x, y0 - 4 * u + k * 3.4 * u, 1.25 * u, 0, tom(f, k ? 0.35 : 0.75));
  for (let k = 0; k < 4; k++) {
    const t = chegou(f, x0 + k * largo);
    const bate = t > 0 && t < 4 ? Math.exp(-t * 0.9) * Math.sin(t * 4.2) * 9 : 0;
    const vai = Math.sin(f.t * 0.7 + k * 0.6) * (3 + hora(f, VAPOR) * 4) + bate + Math.sin(f.troca * Math.PI) * 16 + f.eco(0.4 + k * 0.05) * Math.sin(f.t * 5 + k) * 10;
    const n = Math.round(largo / (5.2 * u));
    const m = Math.round(alto / (5 * u));
    for (let j = 0; j <= m; j++)
      for (let i = 0; i < n; i++) {
        const [p, q] = [(i + (j % 2) * 0.5) / (n - 0.5), j / m];
        const x = x0 + k * largo + 2 * u + p * (largo - 5 * u) + vai * q * q * u;
        const y = y0 + q * alto - Math.abs(vai) * q * q * 0.3 * u + Math.sin(p * Math.PI) * 2 * q * u;
        if (tapado(x, y)) continue;
        /* o desenho: um bolinho redondo mordido, metade em cada tira do meio */
        const [dx, dy] = [(k + p - 2) * largo, (q - 0.52) * alto];
        const bola = Math.hypot(dx, dy * 1.08);
        const marca = bola < 31 * s && bola > 21 * s;
        const miolo = bola < 11 * s;
        const prega = Math.sin(p * 9 + q * 1.5 + vai * 0.1) * 0.15;
        f.p(x, y, (marca || miolo ? 1.5 : 1.2) * u, marca || miolo ? 0 : 2, marca || miolo ? 0.95 : tom(f, 0.34 + prega + q * 0.12) * (f.claro ? 1.1 : 0.85));
      }
  }
  tapa(y0 - 4 * u, y0 + alto, () => [x0, x0 + largo * 4]);
}

/* ── A janela redonda: nuvens de massa, lua, ramo ── */
const janela = (f: Folha) => {
  const R = Math.min(132 * f.u, (f.chao - f.topo) * 0.47);
  return { x: f.lugar.x + (estreita(f) ? 0 : -30 * f.u) - f.olhar * 4 * f.u, y: f.topo + R + 8 * f.u, R };
};
/** Uma nuvem de massa: bolas que se encostam, incham e cedem. */
function nuvem(f: Folha, x: number, y: number, s: number, i: number, forca: number, dentro: (x: number, y: number) => boolean) {
  const { u } = f;
  const { amassa } = tranco(f, x, 0.2);
  for (const [k, [bx, by, br]] of (
    [
      [0, -0.16, 0.8],
      [-0.88, 0.1, 0.56],
      [0.86, 0.06, 0.6],
      [-0.42, 0.22, 0.6],
      [0.44, 0.24, 0.56],
    ] as const
  ).entries()) {
    const R = br * s * (1 + 0.05 * Math.sin(f.t * 0.7 + k * 1.7 + i));
    const [rx, ry] = [R * (1 + amassa * 0.5), R * 0.84 * (1 - amassa * 0.8)];
    const [X0, Y0] = [x + bx * s, y + by * s];
    const n = Math.round((R * R * 2.5) / (24 * u * u));
    for (let j = 0; j < n; j++) {
      const r = Math.sqrt((j + 0.5) / n);
      const [a, b] = [Math.cos(j * GIRO + k) * r, Math.sin(j * GIRO + k) * r];
      const [X, Y] = [X0 + a * rx, Y0 + b * ry];
      if (Y > y + s * 0.5 || !dentro(X, Y)) continue;
      const luz = sombra(a, b);
      f.p(X, Y, (1.15 + luz * 0.5) * u, 0, forca * (f.claro ? 0.06 + 0.6 * (1 - luz) ** 1.6 : tom(f, luz * 1.1)));
    }
    elipse(X0, Y0, rx * 0.95, Math.min(ry, y + s * 0.45 - Y0) * 0.95);
  }
}
function vista(f: Folha) {
  const { u } = f;
  const J = janela(f);
  const noite = hora(f, LUA);
  const dentro = (x: number, y: number) => Math.hypot(x - J.x, y - J.y) < J.R - 6 * u && !tapado(x, y);
  /* o aro de madeira, grosso, e a treliça de um lado só */
  for (let k = 0; k < 4; k++) {
    const R = J.R + (k * 4.2 - 2) * u;
    const n = Math.round((R * TAU) / (5 * u));
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) * 0.5) / n) * TAU;
      const [x, y] = [J.x + Math.cos(a) * R, J.y + Math.sin(a) * R];
      if (!tapado(x, y)) f.p(x, y, 1.3 * u, k === 1 ? 1 : 0, tom(f, [0.95, 0.5, 0.36, 0.62][k] - Math.cos(a - 0.9) * 0.24));
    }
  }
  for (const q of [-0.72, -0.46])
    for (let y = -J.R; y < J.R; y += 4.7 * u) if (dentro(J.x + q * J.R, J.y + y)) f.p(J.x + q * J.R, J.y + y, 1.2 * u, 0, tom(f, 0.46));
  for (const q of [-0.3, 0.2])
    for (let x = -J.R; x < -0.46 * J.R; x += 4.7 * u) if (dentro(J.x + x, J.y + q * J.R)) f.p(J.x + x, J.y + q * J.R, 1.2 * u, 0, tom(f, 0.46));
  /* com alguém na frente dela, o que está lá fora se apaga: sobra o aro, como moldura */
  const cheia = f.forca;
  f.forca *= 1 - 0.82 * f.ocupado;
  /* o ramo florido, que entra pela direita */
  const ramo = (q: number) => [J.x + J.R * (1.02 - q * 1.02), J.y - J.R * (0.5 - Math.sin(q * 2.6) * 0.1 + q * 0.26) + Math.sin(f.t * 0.6 + q * 2) * 1.6 * q * u] as const;
  for (let i = 0; i <= 46; i++) {
    const [x, y] = ramo(i / 46);
    for (let k = 0; k < 2; k++) if (dentro(x, y + k * 3 * u)) f.p(x, y + k * 3 * u, (1.5 - (i / 46) * 0.5) * u, 0, tom(f, 0.66 - k * 0.34));
  }
  for (let i = 0; i < 13; i++) {
    const q = 0.08 + (i / 13) * 0.92;
    const [x0, y0] = ramo(q);
    const [x, y] = [x0 + (acaso(i + 3) - 0.5) * 20 * u, y0 + (acaso(i + 8) - 0.4) * 27 * u];
    const R = (6.4 + acaso(i) * 2.6) * u;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU + i + Math.sin(f.t * 0.4 + i) * 0.1;
      for (let j = 0; j < 4; j++) {
        const [X, Y] = [x + Math.cos(a) * R * 0.62 + Math.cos(j * 1.571 + a) * R * 0.27, y + Math.sin(a) * R * 0.62 + Math.sin(j * 1.571 + a) * R * 0.27];
        if (dentro(X, Y)) f.p(X, Y, 1.35 * u, f.claro ? 2 : 0, f.claro ? 1 : 0.93 - j * 0.08);
      }
    }
    if (dentro(x, y)) f.p(x, y, 1.6 * u, 1, 1);
  }
  /* as nuvens, que passam e se apertam umas nas outras */
  for (let i = 0; i < 4; i++) {
    const v = (f.t * 0.0075 + i / 4 + 0.03) % 1;
    const x = J.x + mist(-1.75, 1.75, v) * J.R;
    nuvem(f, x, J.y + (0.5 - (i % 2) * 0.2 + Math.sin(f.t * 0.3 + i * 2) * 0.03) * J.R, (0.36 + acaso(i + 4) * 0.12) * J.R, i, 0.56, dentro);
  }
  /* o sol de mel ou a lua: também de massa, e cede com o tranco */
  const { amassa } = tranco(f, J.x, 0.1);
  const [lx, ly, R] = [J.x + 0.05 * J.R, J.y + mist(-0.02, -0.24, noite) * J.R, 0.33 * J.R];
  f.luz(lx, ly, R * 3.6, noite > 0.5 ? 0 : 1, f.claro ? 0.1 : 0.2);
  for (let i = 0; i < 210; i++) {
    const r = Math.sqrt((i + 0.5) / 210);
    const [a, b] = [Math.cos(i * GIRO) * r, Math.sin(i * GIRO) * r];
    const [x, y] = [lx + a * R * (1 + amassa * 0.5), ly + b * R * (1 - amassa * 0.6)];
    if (dentro(x, y)) f.p(x, y, 1.5 * u, noite > 0.5 ? 0 : 1, f.claro ? (noite > 0.5 ? 0.12 : 0.75) + 0.25 * r ** 5 : 0.72 + 0.28 * r);
  }
  /* o céu, em riscos mansos */
  for (let j = 0; j < 22; j++) {
    const y = J.y - J.R + ((j + 0.5) / 22) * J.R * 2;
    for (let x = J.x - J.R + ((j % 2) * 4 + 2) * u; x < J.x + J.R; x += 8.2 * u) {
      const X = x + f.olhar * 1.5 * u;
      if (!dentro(X, y)) continue;
      const faixa = Math.sin(y / (9 * u) + Math.sin(x / (60 * u) + f.t * 0.1) * 1.4);
      f.p(X, y, (0.8 + faixa * 0.25) * u, j % 4 === 1 ? 2 : 0, (0.2 + 0.16 * faixa) * (f.claro ? 0.8 : 1));
    }
  }
  f.forca = cheia;
}
/** A parede: ripas finas de madeira, e o clarão redondo que a janela deita nela. */
function parede(f: Folha) {
  const { u, w } = f;
  const J = janela(f);
  f.luz(J.x, J.y, J.R * 2.5, 0, f.claro ? 0.03 : 0.07);
  for (let x = 6 * u, i = 0; x < w; x += 17 * u, i++) {
    const X = x - f.olhar * 2 * u;
    const longe = Math.abs(X - J.x) / (w * 0.5);
    for (let y = f.topo + 4 * u; y < f.chao - 32 * u; y += 8.4 * u) {
      const Y = y + (i % 2) * 4.2 * u;
      if (tapado(X, Y) || Math.hypot(X - J.x, Y - J.y) < J.R + 14 * u) continue;
      f.p(X, Y, u, i % 7 === 3 ? 1 : 0, (0.3 - longe * 0.17) * (0.75 + 0.25 * Math.sin(y * 0.05 + i)));
    }
  }
}

/** Pétalas que entram pela janela e a farinha que nunca assenta de todo. */
function noAr(f: Folha) {
  const { u, w } = f;
  const J = janela(f);
  const vento = hora(f, LUA);
  const n = Math.round(mist(9, 40, vento) * Math.min(1, w / (900 * u)));
  for (let i = 0; i < n; i++) {
    const s = acaso(i + 8);
    const v = (f.t * (0.04 + s * 0.025) + acaso(i + 44)) % 1;
    const lado = i % 3 ? 1 : -1;
    const x = J.x + (0.4 - acaso(i + 2) * 0.8) * J.R + lado * v * (120 + s * 420) * u + Math.sin(f.t * 0.9 + i) * 15 * u;
    const y = mist(J.y - J.R * 0.6, f.chao + 34 * u, v) + Math.sin(v * 13 + i) * 9 * u;
    const gira = f.t * (0.8 + s) + i;
    const some = Math.min(1, v * 7, (1 - v) * 6);
    for (let k = -1; k <= 1; k++) f.p(x + Math.cos(gira) * k * 2.3 * u, y + Math.sin(gira) * k * 1.6 * u, (k ? 1.25 : 1.75) * u, i % 4 ? (f.claro ? 2 : 0) : 1, some * 0.9);
  }
  const m = Math.round((w * 0.06) / u);
  for (let i = 0; i < m; i++) {
    const s = acaso(i + 208);
    const x = (acaso(i + 100) * w + f.t * (3 + s * 6) * u) % w;
    const y = mist(f.topo + 30 * u, f.chao + 10 * u, acaso(i + 140)) + Math.sin(f.t * (0.3 + s * 0.4) + i) * 12 * u;
    f.p(x, y, (0.7 + s * 0.8) * u, 0, (0.16 + 0.34 * Math.sin(f.t * 0.5 + i) ** 2) * pouca(f));
  }
}

/** Muito perto, fora de foco: um bolinho encostado em quem olha, de cada lado, e o ramo que caiu no balcão. */
function perto(f: Folha) {
  const { u, w } = f;
  const anda = -f.olhar * 28 * u;
  for (const [x, y, R, cor] of [
    [-14, 40, 78, 0],
    [92, 64, 40, 1],
    [w / u + 14, 42, 80, 0],
    [w / u - 96, 66, 38, 2],
  ] as const) {
    const { pulo, amassa } = tranco(f, x * u, 0.4);
    const [X, Y] = [x * u + anda, f.chao + (y - pulo) * u];
    for (let i = 0; i < 15; i++) {
      const r = Math.sqrt((i + 0.5) / 15);
      const [a, b] = [Math.cos(i * GIRO) * r, Math.sin(i * GIRO) * r];
      f.luz(X + a * R * (1 + amassa) * u, Y + b * R * 0.8 * (1 - amassa) * u, R * 0.5 * u, cor, (f.claro ? 0.08 : 0.06) + (f.claro ? 1 - sombra(a, b) : sombra(a, b)) * 0.15);
    }
  }
}

/** O último ponto pedido, em fração do objeto. */
const agora = { x: 0, y: 0, l: 1 };
/** Desfaz a conta da viagem: o relógio do objeto inteiro, igual para todas as bolinhas dele. */
const relogio = (e: number, y: number, s: number) => 0.5 - Math.sin(Math.asin(1 - 2 * e) / 3) + s * 0.25 + (0.5 - y) * 0.45;

const cena: CenaViva = {
  chao(f) {
    limpa(f);
    passeio(f);
    bolinhos(f);
    tabuleiro(f);
    cha(f);
    vapores(f);
    moinho(f);
    balcao(f);
  },
  lugar(f) {
    const [C, V] = [chawan(f), vaporeira(f)];
    const muito = hora(f, VAPOR);
    noAr(f);
    alavanca(f);
    espetos(f);
    if (!estreita(f)) {
      vapor(f, C.x, C.pe - 66 * C.s, 104, 46, 0.62 + muito * 0.3, 3);
      const solta = lim(tampaDoVapor(f, V.x) / 14);
      vapor(f, V.x - 46 * V.s, V.pe - 118 * V.s, 130, 50, solta, 31);
      vapor(f, V.x + 40 * V.s, V.pe - 118 * V.s, 116, 44, solta * 0.8, 57);
    }
    noren(f);
    vista(f);
    parede(f);
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'palavra:1045', tamanho: 0.94 } /* a xícara: a pausa merecida */,
    vazio: { gravura: 'palavra:1162', tamanho: 0.8 } /* as mãos na massa: tudo por fazer */,
    ouvir: { gravura: 'palavra:1154', tamanho: 0.98 } /* a chaleira que canta */,
    ler: { gravura: 'palavra:641', tamanho: 0.86 } /* a almofada, e quem dorme nela */,
    jogar: { gravura: 'palavra:481', tamanho: 0.84 } /* a bola */,
  },
  pe: (f) => f.chao + 36 * f.u,
  /* sai da farinha da bandeja */
  materia: (f, a, b) => {
    const B = bandeja(f);
    return [B.x + (a - 0.5) * B.rx * 1.7, B.y + (b - 0.5) * B.ry * 1.6];
  },
  tempos: [2.1, 1.2],
  /**
   * Nasce como massa: a farinha se junta numa bola, a bola incha, e é de dentro dela que ele se modela. Ao sair, volta a ser bola,
   * e a bola se parte em três, que rolam cada uma para um lado e murcham.
   */
  viaja(f, g, mx, my, e, s) {
    const { x, y, l } = agora;
    const q = relogio(e, y, s);
    const pe = g.y - y * l + l * 0.5;
    const modela = liso((q - 0.42) / 0.56);
    const a = Math.atan2(y, x) + s * 0.5;
    const r = Math.sqrt(acaso(Math.round((x + 2) * 977 + (y + 2) * 3163)));
    if (f.indo > 0) {
      const incha = liso(q / 0.5);
      const R = l * 0.31 * mist(0.45, 1, incha);
      const mole = Math.sin(q * 15) * (1 - modela) * 0.13;
      const bx = f.lugar.x + Math.cos(a) * r * R * (1.1 + mole);
      const by = pe - R * 0.84 * (1 - mole) + Math.sin(a) * r * R * 0.84 * (1 - mole);
      const junta = liso(e * 2.6);
      g.x = mist(mist(mx, bx, junta), g.x, modela);
      g.y = mist(mist(my, by, junta), g.y, modela);
      return;
    }
    const parte = 1 - liso((q - 0.08) / 0.5);
    const qual = Math.floor(s * 2.999) - 1;
    const R = l * 0.31 * mist(1, 0.42, parte) * mist(1, 0.6, liso(1.2 - q * 2.4));
    const pula = Math.abs(Math.sin(parte * 6)) * 16 * f.u * (1 - parte);
    const bx = f.lugar.x + qual * parte * (170 + qual * 14) * f.u + Math.cos(a + parte * 4 * qual) * r * R;
    const by = pe - R * 0.84 - pula + Math.sin(a + parte * 4 * qual) * r * R * 0.84;
    g.x = mist(bx, g.x, modela);
    g.y = mist(by, g.y, modela);
  },
  mexe(f, g: Grao, x, y, s, l) {
    agora.x = x;
    agora.y = y;
    agora.l = l;
    /* pronto, continua macio: respira, treme quando chega ao lugar, e pula com o tranco como os outros */
    const { pulo, amassa } = tranco(f, f.lugar.x, 0.42);
    const chegando = f.ocupado < 0.999 ? Math.sin(f.ocupado * 24) * (1 - f.ocupado) * 0.5 : 0;
    const mole = amassa * 0.42 + chegando;
    const altura = 0.5 - y;
    g.x += x * l * mole * 0.7 * (1.15 - altura * 0.3) + Math.sin(f.t * 1.1 + altura * 2.6) * altura * altura * l * 0.014;
    g.y += altura * l * mole * 0.62 - pulo * f.u;
    /* a farinha por cima: uns grãos mais claros */
    if (s > 0.93) {
      g.r *= 1.2;
      g.a = Math.min(1, g.a * 1.35);
    }
    const lustro = Math.exp(-(((x + 0.16) / 0.13) ** 2) - ((y + 0.2) / 0.16) ** 2);
    g.a = Math.min(1, g.a + lustro * 0.24);
  },
};
export default cena;
