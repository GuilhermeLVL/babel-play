import { acaso, dente, GIRO, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha } from '../tipos';

/**
 * NEVE: um vale à noite, em cinco planos: o galho desfocado de quem olha, os pinheiros grandes, o campo com a cabana, a serra e o céu.
 * Tudo se comunica: a RAJADA atravessa o vale, dobra cada pinheiro quando chega nele e derruba a neve dos galhos; a lua, à direita,
 * acende um lado de tudo e faz o campo cintilar; a janela da cabana clareia a neve em volta. O som é o vento.
 * De vez em quando, sem pressa: uma raposa que cruza ao longe e deixa pegadas, uma estrela cadente. O tempo muda devagar: noite limpa
 * com aurora, nevada, madrugada rosada.
 */

/* ── os desenhos fixos, guardados por tamanho de janela: a mesma folha dá sempre o mesmo desenho ── */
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
const tinta = (f: Folha, luz: number) => (f.claro ? 1.02 - luz * 0.88 : luz);

/* ── o tempo que faz ── */
const DIA = 156;
/** Três horas que se misturam: a noite limpa (com aurora), a nevada e a madrugada. */
const clima = (f: Folha) => {
  const v = f.t % DIA;
  const nevada = liso((v - 52) / 12) * (1 - liso((v - 98) / 14));
  const rosa = liso((v - 104) / 14) * (1 - liso((v - 142) / 14));
  return { limpa: (1 - nevada) * (1 - rosa), nevada, rosa };
};

/** A troca de tela, sem tranco: sobe do zero, passa e volta ao zero. */
const golpe = (f: Folha) => Math.sin(Math.PI * f.troca);

/* ── o vento ── */
const VOLTA = 17;
/** Há quanto tempo a rajada passou por este ponto (negativo: ainda não chegou). */
const passou = (f: Folha, x: number) => ((f.t + VOLTA - 3.1) % VOLTA) - (x / f.w) * 4.6;
const vez = (f: Folha) => Math.floor((f.t + VOLTA - 3.1) / VOLTA);
const rajada = (f: Folha, x: number) => {
  const v = passou(f, x);
  /* a troca de tela também é uma lufada, que passa pelo vale inteiro */
  const lufada = golpe(f) * 0.62;
  if (v < -0.3) return lufada;
  return Math.max(lufada, liso((v + 0.3) / 0.9) * Math.exp(-Math.max(0, v - 0.4) * 0.62) * (0.6 + 0.4 * acaso(vez(f))));
};
/** O som sai do meio e anda para as pontas. */
const sopro = (f: Folha, x: number) => f.eco(Math.abs(x - f.lugar.x) / (620 * f.u));

/* ── o campo ── */
const horizonte = (f: Folha) => f.chao - 34 * f.u;
const FUNDURA = 100;
/** O tamanho das coisas a `d` unidades abaixo do horizonte. */
const escala = (d: number) => 0.2 + (d / FUNDURA) * 0.8;
const relevo = (X: number, Z: number) =>
  Math.sin(X * 0.0049 + Z * 1.7) + 0.55 * Math.sin(X * 0.0113 - Z * 2.6 + 1) + 0.25 * Math.sin(X * 0.027 + Z * 5);
const campo = (f: Folha, x: number, d = 34) => {
  const s = escala(d);
  return horizonte(f) + (d - relevo((x - f.w / 2) / (f.u * s), 1 / s) * 7 * s) * f.u;
};
/** O campo inteiro: x e y em unidades a partir do meio do horizonte, a luz da lua no dorso de cada onda, a fundura e um sorteio. */
const neveDoChao = (meia: number) =>
  molde(`c${meia}`, () => {
    const m: number[] = [];
    for (let d = 0, k = 0; d < FUNDURA; d += 2.3 + d * 0.052, k++) {
      const s = escala(d);
      const Z = 1 / s;
      const passo = 4.3 + d * 0.036;
      for (let x = -meia - 30 + (k % 2) * passo * 0.5; x < meia + 30; x += passo) {
        const X = x / s;
        const q = acaso(m.length);
        const alto = relevo(X, Z);
        const ladeira = relevo(X + 16, Z) - alto;
        const risco = Math.sin(X * 0.052 + Z * 9 + Math.sin(X * 0.011) * 3);
        m.push(x + (q - 0.5) * 1.5, d - alto * 7 * s, lim(0.4 - ladeira * 2.1 + alto * 0.1 + risco * 0.09), d, q);
      }
    }
    return m;
  });

interface Pinheiro {
  x: number;
  pe: number;
  alto: number;
  i: number;
}
/** Os pinheiros grandes emolduram: altos nas pontas, nenhum no meio. Fração da largura, fundura e altura. */
const GRANDES = [
  [0.012, 62, 236],
  [0.083, 34, 178],
  [0.15, 18, 118],
  [0.206, 9, 78],
  [0.79, 8, 70],
  [0.852, 16, 124],
  [0.915, 36, 186],
  [0.993, 58, 226],
] as const;
function pinheiros(f: Folha): Pinheiro[] {
  const estreita = f.w / f.u < 700;
  const l: Pinheiro[] = [];
  for (let i = GRANDES.length - 1; i >= 0; i--) {
    const [q, d, alto] = GRANDES[i];
    if (estreita && i % 3 === 1) continue;
    const x = q * f.w - f.olhar * (3 + d * 0.32) * f.u;
    const n = Math.min(alto * (estreita ? 0.6 : 1), ((f.chao - f.topo) / f.u) * 0.84);
    l.push({ x, pe: campo(f, x, d) + 2 * f.u, alto: n, i });
  }
  /* da frente para o fundo */
  return l.sort((a, b) => b.pe - a.pe);
}
/** Um pinheiro de `n` unidades: andares de galhos caídos, a neve em cima, a sombra embaixo, a lua à direita. */
const feitio = (n: number, i: number) =>
  molde(`p${n}|${i}`, () => {
    const m: number[] = [];
    const passo = n > 150 ? 4.3 : n > 100 ? 3.8 : 3.3;
    const andares = Math.max(4, Math.round(n / 25));
    const largura = n * 0.27;
    for (let y = 0, j = 0; y < n; y += passo * 0.88, j++)
      for (let x = -largura + (j % 2) * passo * 0.5; x <= largura; x += passo) {
        /* cada galho cai para a ponta, e as pontas são dentes: nada de cone listrado */
        const ponta = Math.abs(Math.sin(x * 0.3 + i * 1.3 + Math.floor(y / 25) * 2.1));
        const cai = y - (Math.abs(x) / largura) ** 1.3 * n * 0.1 - ponta * n * 0.016;
        if (cai < 0) continue;
        const q = cai / n;
        const conta = q ** 0.86 * andares;
        const andar = conta % 1;
        const k = Math.floor(conta);
        const galho = acaso(k * 7 + (x < 0 ? 1 : 2) + i * 31);
        const meia = largura * (0.07 + q * 0.93) * (0.42 + 0.58 * andar ** 0.8) * (0.8 + 0.36 * galho);
        if (Math.abs(x) > meia || (q > 0.965 && Math.abs(x) > n * 0.02)) continue;
        /* a neve pesa em cima de cada galho; o miolo e o avesso ficam no escuro */
        const neve = k > 0 ? andar < 0.36 + 0.3 * acaso(Math.round(x / 9) * 13 + k * 5 + i) : cai > n * 0.02;
        const lua = lim(0.52 + (x / meia) * 0.42);
        const luz = neve ? (0.4 + 0.6 * lua) * (1 - andar * 0.45) : 0.13 + 0.3 * lua * (1 - andar * 0.5);
        m.push(x, y - n, luz * (0.86 + 0.28 * acaso(m.length)), neve ? 0 : 1, (1 - q) ** 1.7);
      }
    return m;
  });

function pinheiro(f: Folha, a: Pinheiro) {
  const { u } = f;
  const n = Math.round(a.alto / 4) * 4;
  const m = feitio(n, a.i);
  const forte = rajada(f, a.x);
  const vento =
    (Math.sin(f.t * 0.8 + a.i * 2) * 1.6 + forte * (17 + 3 * Math.sin(f.t * 4 + a.i)) + sopro(f, a.x) * 9) *
    (n / 180) *
    u;
  const longe = 0.55 + 0.45 * lim(n / 170);
  for (let i = 0; i < m.length; i += 5) {
    const X = a.x + m[i] * u + vento * m[i + 4];
    const Y = a.pe + m[i + 1] * u + Math.abs(vento) * m[i + 4] * 0.12;
    const b = tinta(f, m[i + 2]);
    f.p(X, Y, (0.72 + 0.86 * b) * u, m[i + 3] as Cor, (0.16 + 0.84 * b) * longe);
    f.cobre(X, Y, 3 * u);
  }
  /* a neve que a rajada derruba: solta do galho, cai, e levanta pó onde bate */
  const v = passou(f, a.x) - 0.35;
  if (v < 0 || v > 7) return;
  for (let i = 0; i < 24; i++) {
    const t = v - acaso(i + a.i * 40) * 2.2;
    if (t < 0) continue;
    const k = Math.floor(acaso(i * 3 + a.i) * (m.length / 5)) * 5;
    const x0 = a.x + m[k] * u + 12 * u * m[k + 4];
    const y0 = a.pe + m[k + 1] * u;
    const dura = Math.sqrt((a.pe - y0) / (64 * u)) + 0.05;
    if (t < dura)
      for (let j = 0; j < 5; j++) {
        const tj = Math.max(0, t - j * 0.035);
        const abre = (acaso(i + j * 9) - 0.5) * (4 + tj * 9);
        f.p(x0 + (tj * 11 + abre) * u, y0 + 64 * tj * tj * u, (1.5 - j * 0.16) * u, 0, 0.9 - j * 0.13);
      }
    else if (t < dura + 1.9) {
      const e = (t - dura) / 1.9;
      const sobe = Math.sin(Math.min(1, e * 1.25) * Math.PI);
      for (let j = 0; j < 7; j++) {
        const r = acaso(i * 7 + j);
        f.p(
          x0 + (dura * 11 + (j / 3 - 1) * 24 * Math.sqrt(e) + e * 16) * u,
          a.pe + (3 - sobe * (5 + r * 16)) * u,
          (0.8 + r * 0.7) * u,
          0,
          0.75 * (1 - e) ** 1.4,
        );
      }
    }
  }
}

/** Onde mora a cabana, e o tamanho de um tijolo dela. Com alguém no meio do vale, ela se apaga. */
const cabana = (f: Folha) => {
  const x = f.lugar.x + f.w * 0.19 - f.olhar * 5 * f.u;
  return { x, pe: campo(f, x, 11) + 2 * f.u, g: 3.1 * f.u, acesa: 1 - liso(f.ocupado * 1.5) };
};
function casa(f: Folha) {
  const { x, pe, g, acesa } = cabana(f);
  if (acesa < 0.03) return;
  const { u } = f;
  const guardada = f.forca;
  f.forca *= acesa;
  const brasa = 0.93 + 0.07 * Math.sin(f.t * 1.7) * Math.sin(f.t * 0.9);
  /* a frente, em toras; a porta e as duas janelas */
  for (let j = 0; j < 9; j++)
    for (let i = -10; i <= 10; i++) {
      const X = x + (i + (j % 2) * 0.5) * g;
      const janela = j > 3 && j < 7 && ((i > 2 && i < 7) || (i < -3 && i > -8));
      const porta = j < 6 && Math.abs(i + 0.5) < 1.6;
      if (janela) f.p(X, pe - j * g, 1.8 * u, 1, brasa);
      else f.p(X, pe - j * g, (porta ? 0.8 : 1.05) * u, 1, porta ? 0.24 : 0.26 + 0.02 * (i + 10));
    }
  /* o telhado carregado de neve: grosso, com a face da lua acesa */
  for (let j = 0; j < 9; j++) {
    const meia = 13.4 - j * 1.32;
    for (let i = -meia; i <= meia; i++) {
      const b = tinta(f, 0.62 + 0.38 * lim(i / meia + 0.45) - (j ? 0 : 0.25));
      f.p(x + i * g, pe - (8.7 + j * 0.86) * g, (0.95 + 0.75 * b) * u, 0, (f.claro ? 0.12 : 0.3) + 0.7 * b);
    }
  }
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 3; i++)
      f.p(x - (7 - i) * g, pe - (14.4 + j) * g, (j > 3 ? 1.5 : 1) * u, j > 3 ? 0 : 1, j > 3 ? 0.9 : 0.5);
  for (let i = -13; i <= 13; i++) f.cobre(x + i * g, pe - (16.6 - Math.max(0, Math.abs(i) - 2) * 0.64) * g, g);
  f.luz(x + 4.5 * g, pe - 4 * g, 46 * u, 1, 0.34 * brasa);
  f.luz(x - 5.5 * g, pe - 4 * g, 46 * u, 1, 0.34 * brasa);
  /* a fumaça sobe, abre e deita com o vento */
  const deita = 0.5 + rajada(f, x) * 2.6 + sopro(f, x) * 1.6;
  for (let i = 0; i < 90; i++) {
    const v = (i / 90 + f.t * 0.04) % 1;
    const abre = (acaso(i) - 0.5) * v * 28;
    f.p(
      x + (-6 * 3.1 + v * v * 74 * deita + Math.sin(v * 8 - f.t * 0.9) * 6 * v + abre) * u,
      pe - 19 * g - (v * (82 - Math.min(5, deita) * 9) - abre * 0.3) * u,
      (0.8 + v * 0.9) * u,
      0,
      0.66 * (1 - v) ** 1.3 * Math.min(1, v * 9),
    );
  }
  f.forca = guardada;
}

/* ── a raposa ── */
const PASSEIO = 38;
const TRAVESSIA = 21;
/** Cruza o fundo do campo de uma ponta à outra, ora num sentido, ora no outro. */
const raposa = (f: Folha) => {
  const v = (f.t + 1.5) % PASSEIO;
  const de = Math.floor((f.t + 1.5) / PASSEIO) % 2 ? -1 : 1;
  const q = v / TRAVESSIA;
  return { x: f.w * (de > 0 ? mist(0.1, 0.92, q) : mist(0.92, 0.1, q)), de, v };
};
const trilha = (f: Folha, x: number) => campo(f, x, 22 + 5 * Math.sin((x / f.w) * 7));
function bicho(f: Folha) {
  const { x, de, v } = raposa(f);
  const { u } = f;
  const guardada = f.forca;
  f.forca *= 1 - f.ocupado * 0.6;
  /* as pegadas ficam um tempo, e a neve cobre */
  const passo = 7.5 * u;
  for (let X = f.w * 0.1, k = 0; X < f.w * 0.92; X += passo, k++) {
    const ha = (((x - X) * de) / (f.w * 0.82)) * TRAVESSIA;
    const a = ha < 0.4 ? 0 : 0.85 * (1 - lim((ha - 2) / 13));
    if (a > 0.03) f.p(X, trilha(f, X) + (k % 2 ? 1.3 : -0.9) * u, 1.2 * u, 1, a);
  }
  const some = lim(v) * lim(TRAVESSIA - v);
  if (some > 0) {
    const trote = f.t * 9;
    const pe = trilha(f, x);
    const salto = Math.abs(Math.sin(trote)) * 1.1;
    const p = (X: number, Y: number, cor: Cor, k = 1) =>
      f.p(x + X * de * u, pe - (Y + salto) * u, (0.85 + 0.35 * k) * u, cor, some * (0.4 + 0.6 * k));
    for (let j = 0; j < 4; j++)
      for (let i = -5; i <= 5; i++)
        if (Math.abs(i) < 5 || j === 1 || j === 2) p(i * 1.8, 7 + j * 1.75 + (i > 2 ? 0.8 : 0), 1, j > 1 ? 1 : 0.5);
    for (let i = 0; i < 10; i++)
      for (let j = -1; j <= 1; j++) {
        const q = i / 9;
        if (j && (q < 0.15 || q > 0.92)) continue;
        const cauda = 11.5 - q * 2.4 + Math.sin(trote * 0.5 - q * 2) * 1.4 * q;
        p(-9 - i * 1.7, cauda + j * (0.8 + Math.sin(q * Math.PI) * 1.6), q > 0.72 ? 0 : 1, q > 0.72 ? 1 : 0.8);
      }
    for (const [X, Y] of CABECA) p(X, Y, 1, 1);
    for (const [X, fase] of PATAS)
      for (let j = 0; j < 5; j++) p(X + Math.sin(trote + fase) * (1 - j / 5) * 3.4, 0.6 + j * 1.5 - salto, 1, 0.5);
  }
  f.forca = guardada;
}
const CABECA = [
  [9.6, 13],
  [11.2, 13.2],
  [10, 14.8],
  [11.7, 15],
  [13.3, 14.4],
  [15, 13.8],
  [16.6, 13.2],
  [13, 12.8],
  [14.6, 12.5],
  [10, 16.7],
  [10.1, 18.2],
  [12.4, 16.7],
  [12.6, 18.3],
] as const;
const PATAS = [
  [-8, 0],
  [-6, 2.6],
  [6, 1.4],
  [8, 4.2],
] as const;

/* ── a serra ── */
const crista = (x: number, k: number) =>
  k
    ? dente(x / 640 + 0.29) ** 1.25 * 88 + dente(x / 251 + 0.12) * 30 + dente(x / 67) * 6 + 14
    : dente(x / 905 + 0.735) ** 1.2 * 138 + dente(x / 312 + 0.42) * 46 + dente(x / 90 + 0.2) * 9 + 26;
/** Cada serra é um molde: a face da lua cheia de neve, a outra riscada de sombra, e a bruma comendo o pé. */
const serra = (n: number, k: number) =>
  molde(`s${n}|${k}`, () => {
    const m: number[] = [];
    const passo = k ? 5.5 : 5.8;
    for (let x = -40, c = 0; x < n + 40; x += passo, c++) {
      const alto = crista(x, k);
      m.push(x, alto, 0.9, 1);
      /* o que o campo e a serra da frente escondem nem entra no molde */
      const fim = alto - Math.max(24, k ? 0 : crista(x, 1) - 14);
      for (let y = passo * (c % 2 ? 0.95 : 0.55); y < fim; y += passo * 0.9) {
        /* as costelas da montanha descem tortas; quem olha para a lua acende */
        const torto = x - y * 0.42 + Math.sin(y * 0.09 + x * 0.013) * 7;
        const face = crista(torto - 7, k) - crista(torto + 7, k) + Math.sin(torto * 0.16) * 3.2;
        const luz = lim(0.36 + face * 0.062, 0.14);
        m.push(x + (acaso(m.length) - 0.5) * 1.6, alto - y, luz, (1 - y / alto) ** 0.62);
      }
    }
    return m;
  });

/** Num céu baixo a serra abaixa junto: a lua sempre cabe por cima dela. */
const altura = (f: Folha) => lim(((f.chao - f.topo) / f.u - 50) / 235, 0.45, 1);
const lua = (f: Folha) => ({
  x: f.w * 0.79 - f.olhar * 3 * f.u,
  y: f.topo + (18 + 32 * altura(f)) * f.u,
  R: (15 + 10 * altura(f)) * f.u,
});

/** O galho de pinheiro de quem está olhando: muito perto, fora de foco, só nas quinas de cima. */
function galhoPerto(f: Folha) {
  const { u, w } = f;
  for (const lado of [0, 1]) {
    const X = lado ? w : 0;
    const de = lado ? -1 : 1;
    const v = Math.sin(f.t * 0.6 + lado * 2) * 2 + rajada(f, X) * 9;
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 9; i++) {
        const q = i / 8;
        const alcance = (150 - k * 38) * u;
        const x = X + de * (q * alcance - 12 * u) - f.olhar * 26 * u;
        const y = f.topo + (6 + k * 25 + q * q * (24 + k * 9)) * u + v * q * u;
        const a = (f.claro ? 0.15 : 0.13) * (1 - q * 0.55);
        f.luz(x, y, (13 - q * 6) * u, 0, a * 1.5);
        f.luz(x + de * 3 * u, y + (9 - q * 4) * u, (12 - q * 6) * u, 1, a);
      }
  }
}

const cena: CenaViva = {
  chao(f) {
    const { u, w } = f;
    const { nevada, rosa } = clima(f);
    const arvores = pinheiros(f);
    const h = cabana(f);
    const y0 = horizonte(f);
    const m = neveDoChao(Math.round(w / 2 / u / 10) * 10 + 20);
    const l = lua(f);
    const guiza = f.t * 0.9;
    /* o vento muda devagar de um ponto ao outro: uma conta a cada 16 px basta */
    const ventos = Array.from(
      { length: Math.ceil(w / 16) + 2 },
      (_, i) => rajada(f, i * 16) * 0.24 + sopro(f, i * 16) * 0.5,
    );
    for (let i = 0; i < m.length; i += 5) {
      const d = m[i + 3];
      const s = escala(d);
      const x = w / 2 + m[i] * u - f.olhar * d * 0.32 * u;
      if (x < -4 || x > w + 4) continue;
      const y = y0 + m[i + 1] * u;
      const q = m[i + 4];
      let luz = 0.1 + m[i + 2] * (0.86 - nevada * 0.18);
      let cor: Cor = luz < 0.3 && q < 0.6 ? 1 : 0;
      /* a sombra comprida de cada pinheiro, para o lado de lá da lua, e o pé dele enterrado */
      let cala = 1;
      for (const a of arvores) {
        const dx = (x - a.x) / u;
        if (dx > a.alto * 0.26 || dx < -a.alto * 1.05) continue;
        const dy = (y - a.pe) / u;
        const larga = a.alto * 0.26;
        if (dy < 1 && Math.abs(dx) < larga * 0.96 && dy > -larga) cala = 0.12;
        else if (
          dx < 8 &&
          dx > -a.alto * 1.05 &&
          Math.abs(dy + dx * 0.07 - 3) < (5 + a.alto * 0.035) * (1 + dx / a.alto / 1.1)
        )
          luz *= 0.34;
      }
      if (h.acesa > 0.03) {
        const dx = (x - h.x) / u;
        const dy = (y - h.pe) / u;
        if (dy < 0 && Math.abs(dx) < 34) cala = 1 - h.acesa * 0.9;
        else {
          /* a luz das janelas deita na neve */
          const abre = 12 + Math.max(0, dy) * 0.95;
          const cai = Math.exp(-Math.abs(dy) / 24) * h.acesa;
          const c =
            (Math.exp(-(((dx - 15 - dy * 0.12) / abre) ** 2)) + Math.exp(-(((dx + 17 + dy * 0.12) / abre) ** 2))) * cai;
          if (c > 0.2) cor = 1;
          luz = f.claro ? luz - c * 0.7 : luz + c * 0.75;
        }
      }
      /* a lua cintila na neve, mais embaixo dela */
      const perto = 1 / (1 + ((x - l.x) / (170 * u)) ** 2);
      const faisca =
        q > 0.8 ? Math.max(0, Math.sin(guiza * (0.5 + q) + i * 1.7)) ** 10 * (0.35 + 0.65 * perto) * (1 - nevada) : 0;
      luz += perto * 0.14;
      /* a rajada passa e a pele do campo se arrepia; o som também */
      const r = ventos[Math.max(0, Math.round(x / 16))];
      const arrepio = r > 0.01 ? r * (0.5 + 0.5 * Math.sin((x * 0.05) / s - f.t * 7 + d)) : 0;
      const b = lim(tinta(f, lim(luz + (f.claro ? 0 : arrepio))) + (f.claro ? arrepio : 0));
      if (rosa > q * 1.6 && cor === 1) cor = 2;
      f.p(
        x + arrepio * 5 * u,
        y - arrepio * 5 * s * u,
        (0.62 + 0.3 * s + 0.62 * b + faisca * 0.8) * u,
        cor,
        (0.1 + 0.86 * b + faisca * 0.7) * cala * (0.62 + 0.38 * Math.min(1, d / 14)),
      );
    }
    for (let x = 0; x < w; x += 4) f.cobre(x, y0 - relevo((x - w / 2) / (u * 0.2), 5) * 1.4 * u);
    /* os flocos, em três distâncias; os de muito perto fora de foco. A nevada só acorda mais deles */
    const n = Math.round((w * 0.62) / u);
    const quantos = n * (0.3 + 0.7 * nevada);
    const empurra = (vez(f) + liso((passou(f, w / 2) + 1.4) / 4)) * 190 * u;
    for (let i = 0; i < quantos; i++) {
      const z = acaso(i + 3);
      const v = (f.t * (0.022 + z * 0.045) + acaso(i)) % 1;
      const x = (acaso(i + 900) * w + (Math.sin(f.t * 0.7 + i) * 9 + f.t * (5 + z * 9)) * u + empurra * (0.4 + z)) % w;
      const a = Math.min(1, v * 9) * lim(quantos - i);
      if (i % 23 === 0)
        f.luz(x, f.topo + v * (f.chao - f.topo + 40 * u), (7 + z * 7) * u, 0, (f.claro ? 0.13 : 0.17) * a);
      else f.p(x, v * f.h, (0.7 + z * 1.1) * u, i % 6 === 0 ? 1 : 0, (0.28 + z * 0.55) * a);
    }
  },
  lugar(f) {
    const { u, w } = f;
    const { limpa, nevada, rosa } = clima(f);
    galhoPerto(f);
    /* quem está no meio do vale clareia a neve em volta */
    if (f.ocupado > 0.02) f.luz(f.lugar.x, f.chao + 26 * u, 190 * u, 1, 0.2 * f.ocupado);
    for (const a of pinheiros(f)) pinheiro(f, a);
    bicho(f);
    casa(f);
    /* o vento que levanta a neve do campo: rente em silêncio, alto quando há som ou rajada */
    const m = Math.round((w * (0.4 + f.som * 0.3)) / u);
    for (let i = 0; i < m; i++) {
      const s = acaso(i + 40);
      const x = ((acaso(i) * w * 1.1 + f.t * (24 + s * 40) * u) % (w * 1.1)) - w * 0.05;
      const som = sopro(f, x);
      const forte = rajada(f, x);
      const alto =
        8 + 9 * Math.sin(x * 0.006 - f.t * 0.7) + forte * 46 + som * (240 - (Math.abs(x - f.lugar.x) / w) * 200);
      const y = campo(f, x, 4 + s * 40) - Math.max(0, alto) * acaso(i + 77) ** 1.5 * u;
      f.p(x, y, (0.7 + s * 0.6 + som * 0.5) * u, i % 7 === 0 ? 1 : 0, 0.24 + forte * 0.4 + som * 0.5);
    }
    /* a mata ao longe: uma fila de pontas miúdas no pé da serra, meio dentro da bruma */
    const y0 = horizonte(f);
    const nm = Math.round(w / (15 * u));
    for (let i = 0; i < nm; i++) {
      const x = ((i + acaso(i + 5) * 0.8) / nm) * w - f.olhar * 4 * u;
      const mata = Math.sin((i / nm) * 19 + 2) + Math.sin((i / nm) * 7);
      if (mata < -0.2) continue;
      const alto = (12 + acaso(i + 70) * 13 + mata * 5) * u;
      const deita = rajada(f, x) * 2.5 * u;
      for (let y = 0; y < alto; y += 3.2 * u) {
        const q = 1 - y / alto;
        const meia = alto * 0.24 * q;
        for (let k = -meia; k <= meia; k += 3 * u) {
          const X = x + k + deita * (1 - q);
          const Y = y0 + 3 * u - y;
          if (f.escondido(X, Y)) continue;
          const b = tinta(f, k > 0 ? 0.62 : 0.3);
          f.p(X, Y, (0.7 + 0.5 * b) * u, k > 0 ? 0 : 1, (0.22 + 0.5 * b) * (1 - nevada * 0.5));
        }
      }
      f.cobre(x, y0 - alto * 0.7, 3 * u);
    }
    /* a serra, em dois planos, com a bruma entre eles */
    const nb = 13;
    for (let k = 1; k >= 0; k--) {
      const s = serra(Math.round(w / u / 10) * 10, k);
      const longe = (k ? 0.92 : 0.7) * (1 - nevada * (k ? 0.5 : 0.8));
      const anda = f.olhar * (k ? 3 : 1.4) * u;
      const e = altura(f);
      for (let i = 0; i < s.length; i += 4) {
        const X = s[i] * u - anda;
        const Y = f.chao - (s[i + 1] * e + 8) * u;
        if (f.escondido(X, Y)) continue;
        const luz = s[i + 2];
        const b = tinta(f, luz) * s[i + 3];
        const a = b * longe;
        f.p(X, Y, (0.68 + 0.62 * Math.min(1, a)) * u, luz > 0.42 ? 0 : 1, a * 0.95);
      }
      for (let x = 0; x < w; x += 4) f.cobre(x, f.chao - (crista((x + anda) / u, k) * e + 8) * u);
      for (let i = 0; i < nb; i++) {
        const x = (((i + f.t * (0.012 + k * 0.006)) / nb) % 1) * w * 1.2 - w * 0.1;
        const y = f.chao - (k ? 46 : 74) * u + Math.sin(i * 2.4) * 9 * u;
        f.luz(x, y, 190 * u, rosa > 0.5 ? 2 : k ? 0 : 1, (f.claro ? 0.03 : 0.035) + nevada * 0.045 + rosa * 0.025);
      }
    }
    ceu(f, limpa, nevada, rosa);
  },
  objetos: {
    emDia: { gravura: 'palavra:763', tamanho: 1.12 } /* o pinheiro aceso */,
    vazio: { gravura: 'palavra:18', tamanho: 0.8 } /* a lanterna deixada na neve */,
    ouvir: { gravura: 'palavra:11' } /* a coruja, que ouve longe */,
    ler: { gravura: 'palavra:854' } /* a cabana: lugar de ler */,
    jogar: { gravura: 'palavra:366' } /* o pinguim */,
  },
  /* o vento esculpe: a neve vem rente ao campo, do lado de onde ele sopra, e se amontoa */
  materia: (f, a, b) => {
    const x = f.lugar.x - (0.06 + a * a * 0.44) * f.w;
    return [x, campo(f, x, 48) - b ** 3 * 70 * f.u];
  },
  tempos: [2.1, 1.3],
  viaja(f, g, mx, my, e, s) {
    const falta = 1 - e;
    if (f.indo > 0) {
      /* corre rente ao campo, com o vento atrás, e só sobe quando encontra o que já se amontoou */
      const chega = liso(e * 1.45);
      const sobe = liso(e * 1.5 - 0.5);
      const rolo = Math.sin(e * 9 + s * TAU) * 16 * falta * f.u;
      g.x = mist(mx, g.x, chega) + rolo;
      g.y = mist(my, g.y, sobe) - Math.sin(chega * Math.PI) * (8 + s * 34) * f.u + rolo * 0.4;
    } else if (s < 0.62) {
      /* derrete: escorre reto para baixo e se espalha na neve */
      const pe = campo(f, g.x, 52);
      g.x += (s / 0.62 - 0.5) * falta ** 2 * 150 * f.u;
      g.y = mist(g.y, Math.max(g.y, pe), falta ** 1.7);
    } else {
      /* o resto a lufada leva */
      const vai = falta ** 1.6;
      g.x += vai * (0.16 + s * 0.3) * f.w;
      g.y += (Math.sin(falta * 5 + s * 9) * 22 - 34 * s) * vai * f.u;
    }
  },
  mexe(f, g, x, y, s, l) {
    /* pronto, a rajada ainda leva um pouco da pele dele, do lado de sotavento */
    const r = rajada(f, g.x);
    if (s > 0.93 && r > 0.02) {
      const v = (f.t * 0.5 + s * 90) % 1;
      g.x += v * r * l * 0.4;
      g.y -= Math.sin(v * 3) * r * l * 0.05;
      g.a *= 1 - v * r;
    }
    /* as luzes respiram uma de cada vez; a tinta fica quieta, com a face da lua um pouco mais clara */
    if (g.cor === 1) g.a *= 0.72 + 0.28 * Math.sin(f.t * (0.8 + s * 0.8) + s * TAU);
    else g.a *= lim(0.9 + x * 0.3, 0, 1);
  },
};
export default cena;

/** O céu: a aurora nas noites limpas, as estrelas, a lua redonda, e de vez em quando uma estrela que cai. */
function ceu(f: Folha, limpa: number, nevada: number, rosa: number) {
  const { u, w } = f;
  const l = lua(f);
  const acesa = 1 - nevada * 0.75;
  f.luz(l.x, l.y, l.R * 5.4, 1, (f.claro ? 0.13 : 0.2) * acesa);
  f.luz(l.x, l.y, l.R * 2.1, 0, (f.claro ? 0.06 : 0.17) * acesa);
  for (let i = 0; i < 210; i++) {
    const q = Math.sqrt((i + 0.5) / 210);
    const a = Math.cos(i * GIRO) * q;
    const b = Math.sin(i * GIRO) * q;
    const X = l.x + a * l.R;
    const Y = l.y + b * l.R;
    if (f.escondido(X, Y)) continue;
    /* redonda: a luz vem de um lado, e os mares ficam mais fundos */
    const mar = Math.sin(a * 4.2 + 1) * Math.sin(b * 3.6 - a * 2) > 0.34 ? 0.45 : 1;
    const luz = lim(0.5 + a * 0.42 - b * 0.34 + Math.sqrt(1 - q * q) * 0.3) * mar;
    const t = f.claro ? 0.14 + (1 - luz) * 0.5 : luz;
    f.p(X, Y, (0.8 + 0.75 * t) * u, f.claro ? 1 : 0, 0.2 + 0.8 * t);
  }
  const n = Math.round((w * 0.13) / u);
  const fundo = f.chao - f.topo;
  for (let i = 0; i < n; i++) {
    const s = acaso(i + 210);
    const x = acaso(i + 300) * w - f.olhar * u;
    const y = f.topo + acaso(i + 420) ** 1.3 * fundo * 0.75;
    if (f.escondido(x, y) || Math.hypot(x - l.x, y - l.y) < l.R * 1.7) continue;
    const pisca = 0.72 + 0.28 * Math.sin(f.t * (0.3 + s * 0.6) + i);
    f.p(x, y, (0.55 + s ** 4 * 1.1) * u, i % 9 === 0 ? 1 : 0, (0.3 + s * 0.6) * pisca * acesa * (1 - rosa * 0.6));
  }
  /* a aurora: duas cortinas de fios em pé, que dobram devagar */
  const brilho = limpa * (0.85 + 0.38 * Math.sin(f.t * 0.16 + 0.4)) * (1 - f.ocupado * 0.35);
  if (brilho > 0.03)
    for (let k = 0; k < 2; k++) {
      const [de, ate] = k ? [0.3, 0.7] : [0.03, 0.52];
      const nc = Math.round(((ate - de) * w) / (6.2 * u));
      for (let i = 0; i < nc; i++) {
        const q = i / nc;
        const dobra = Math.sin(q * 11 + f.t * 0.13 + k * 2) + 0.5 * Math.sin(q * 23 - f.t * 0.19);
        const x = mist(de, ate, q) * w + dobra * 13 * u - f.olhar * 1.5 * u;
        const pe = f.topo + (112 - k * 34 + Math.sin(q * 6.4 + k * 2 + f.t * 0.07) * 24 + dobra * 5) * u;
        const forca =
          brilho *
          Math.sin(q * Math.PI) ** 0.7 *
          (0.36 + 0.64 * liso(0.5 + 0.5 * Math.sin(q * 34 + dobra * 2 - f.t * 0.3)));
        const alto = (54 + 26 * Math.sin(q * 15 + f.t * 0.1)) * (k ? 0.7 : 1);
        for (let j = 0; j < alto; j += 5.4) {
          const v = j / alto;
          const Y = pe - j * u;
          if (Y < f.topo - 6 * u || f.escondido(x, Y)) continue;
          const a = forca * (j < 6 ? 0.8 : 0.66 * (1 - v) ** 1.2);
          f.p(x + v * 7 * u, Y, (1.1 - v * 0.35) * u, v > 0.45 ? 2 : 1, a);
        }
      }
    }
  /* a madrugada: o céu clareia rente à serra */
  if (rosa > 0.03)
    for (let i = 0; i < 9; i++)
      f.luz(((i + 0.5) / 9) * w, f.chao - 110 * u, 260 * u, 2, rosa * (f.claro ? 0.05 : 0.065));
  /* a estrela cadente: uma a cada 23 segundos, de noite limpa */
  const c = (f.t + 9) % 23;
  if (c < 1.3 && limpa > 0.3) {
    const k = Math.floor((f.t + 9) / 23);
    const x0 = (0.2 + acaso(k) * 0.4) * w;
    const y0 = f.topo + (8 + acaso(k + 9) * 30) * u;
    for (let i = 0; i < 26; i++) {
      const v = c / 1.3 - i * 0.011;
      if (v < 0) continue;
      const x = x0 + v * 230 * u;
      const y = y0 + v * 74 * u;
      if (!f.escondido(x, y))
        f.p(x, y, (1.5 - i * 0.04) * u, 0, (1 - i / 26) * Math.sin(Math.min(1, v) * Math.PI) * 0.85);
    }
  }
}
