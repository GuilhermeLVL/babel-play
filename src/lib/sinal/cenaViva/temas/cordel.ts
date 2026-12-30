import { acaso, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha } from '../tipos';

/**
 * CORDEL: uma xilogravura do sertão, em bolinhas grossas de tinta. Aqui não há bruma, clarão nem meio-tom: tudo é talho de goiva, que
 * começa fino, engorda e acaba fino, e a sombra é hachura. Planos: a macambira enorme da beira da folha, os mandacarus e o varal de
 * folhetos, o casario com as bandeirinhas, a serra e o sol talhado, que risca o céu em arcos à volta dele.
 * Tudo se comunica: o vento anda da esquerda para a direita e balança bandeirinha, folheto e capim quando chega neles; o redemoinho que
 * passa levanta os folhetos; mandacaru fulora quando a chuva vem; a fogueira clareia o casario. O som estica os raios do sol e corre
 * pelas bandeirinhas. O tempo: sol a pino, chuva, noite de São João. A cor é impressa à parte, um fio fora do lugar, como na feira.
 */
const moldes = new Map<string, Float32Array>();
function molde(chave: string, faz: () => number[]) {
  let m = moldes.get(chave);
  if (!m) {
    if (moldes.size > 40) moldes.clear();
    moldes.set(chave, (m = Float32Array.from(faz())));
  }
  return m;
}
const golpe = (f: Folha) => Math.sin(Math.PI * f.troca);
const estreita = (f: Folha) => f.w / f.u < 700;

/** A tinta: a chapa da cor nunca cai exatamente em cima da preta, e na troca de tela ela escorrega mais. */
function tinta(f: Folha, x: number, y: number, r: number, cor: Cor = 0, a = 1) {
  if (!cor) return f.p(x, y, r * f.u, 0, a);
  const fora = (1.1 + golpe(f) * 7) * f.u;
  f.p(x + fora, y - fora * 0.7, r * f.u, cor, a);
}
/** O perfil de um talho: fino, gordo, fino. `q` de 0 a 1. */
const gume = (q: number) => Math.sin(Math.PI * lim(q)) ** 0.55;
/** Um talho de A a B, com `r` no ponto mais gordo. */
function talho(f: Folha, x0: number, y0: number, x1: number, y1: number, r: number, cor: Cor = 0, a = 1, passo = 4) {
  const n = Math.max(2, Math.round(Math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2) / (passo * f.u)));
  for (let i = 0; i <= n; i++) {
    const q = i / n;
    tinta(f, mist(x0, x1, q), mist(y0, y1, q), r * (0.42 + 0.58 * gume(q)), cor, a);
  }
}

/* ── o tempo que faz ── */
const DIA = 150;
const clima = (f: Folha) => {
  const v = f.t % DIA;
  const chuva = liso((v - 46) / 10) * (1 - liso((v - 84) / 12));
  const noite = liso((v - 96) / 14) * (1 - liso((v - 134) / 15));
  return { chuva, noite };
};
/* ── o vento: uma lufada a cada 13 segundos, que leva 5 para atravessar a folha ── */
const vento = (f: Folha, x: number) => {
  const v = ((f.t + 7) % 13) - (x / f.w) * 5;
  const lufada = v < 0 ? 0 : liso(v / 0.8) * Math.exp(-v * 0.55);
  return 0.22 + lufada * 0.9 + golpe(f) * 0.8 + f.eco(Math.abs(x - f.lugar.x) / (560 * f.u)) * 1.1;
};
/** O redemoinho: cruza o terreiro uma vez a cada 37 segundos. */
const redemoinho = (f: Folha) => {
  const v = ((f.t + 14) % 37) / 15;
  return { x: mist(0.2, 1.05, v) * f.w, forca: v < 1 ? liso(v * 6) * liso((1 - v) * 6) * (1 - clima(f).chuva) : 0 };
};

const terra = (f: Folha, x: number) =>
  f.chao - (14 + 4 * Math.sin((x / f.u) * 0.008 + 1) + 2 * Math.sin((x / f.u) * 0.021)) * f.u;
const altura = (f: Folha) => lim(((f.chao - f.topo) / f.u - 40) / 245, 0.5, 1);
/** O astro abre caminho para a direita quando alguém se levanta no meio do terreiro. */
const lugarDoAstro = (f: Folha) => f.w * mist(0.605, estreita(f) ? 0.78 : 0.75, liso(f.ocupado));
const sol = (f: Folha) => {
  const { noite } = clima(f);
  const e = altura(f);
  return { x: lugarDoAstro(f) - f.olhar * 2 * f.u, y: f.topo + (92 * e + noite * 260) * f.u, R: 43 * e };
};

/* ── a serra ── */
const serra = (x: number, k: number) =>
  k
    ? 24 + 13 * Math.sin(x * 0.0062 + 0.4) + 7 * Math.sin(x * 0.017)
    : 44 +
      26 * Math.max(-0.6, Math.sin(x * 0.0047 + 2.2)) +
      (Math.sin(x * 0.0047 + 2.2) > 0.72 ? 8 : 0) +
      4 * Math.sin(x * 0.03);
function morros(f: Folha) {
  const { u, w } = f;
  for (let k = 1; k >= 0; k--) {
    const anda = f.olhar * (k ? 3 : 1.4) * u;
    const passo = 5 * u;
    for (let x = 0, c = 0; x < w; x += passo, c++) {
      const X = (x + anda) / u;
      const y0 = f.chao - (14 + serra(X, k) * altura(f)) * u;
      if (!f.escondido(x, y0)) tinta(f, x, y0, 1.7);
      for (let y = 6 + (c % 2) * 2.4; y < 60; y += 4.8) {
        const Y = y0 + y * u;
        if (Y > f.chao - 10 * u) break;
        if (f.escondido(x, Y)) continue;
        /* o talho acompanha a encosta e deixa a madeira aparecer entre um e outro */
        const linha = (y + (k ? X * 0.42 : -X * 0.3) + Math.sin(X * 0.03) * 5) / (k ? 13 : 16);
        const corte = Math.abs((((linha % 1) + 1) % 1) - 0.5) * 2;
        if (corte < 0.46) continue;
        tinta(f, x, Y, 0.6 + corte * (k ? 1.15 : 0.8), 0, k ? 0.8 : 0.5);
      }
    }
    for (let x = 0; x < w; x += 4) f.cobre(x, f.chao - (14 + serra((x + anda) / u, k) * altura(f)) * u);
  }
}

/* ── o casario ── */
/** `forma` do alto: 0 reta, 1 em bico, 2 em degraus, 3 em curva. */
const CASAS = [
  { x: 0, l: 46, a: 40, forma: 2, cor: 1 },
  { x: 50, l: 40, a: 34, forma: 0, cor: 0 },
  { x: 94, l: 50, a: 44, forma: 3, cor: 2 },
  { x: 214, l: 44, a: 38, forma: 1, cor: 0 },
  { x: 262, l: 52, a: 42, forma: 2, cor: 1 },
  { x: 318, l: 38, a: 35, forma: 0, cor: 2 },
] as const;
const IGREJA = { x: 150, l: 58 };
/** x, y (0 no chão, para cima negativo), tamanho da bolinha e cor. */
const vila = () =>
  molde('vila', () => {
    const m: number[] = [];
    const passo = 3.3;
    for (const c of CASAS) {
      const alto = (x: number) => {
        const q = Math.abs(x / c.l - 0.5) * 2;
        if (c.forma === 1) return c.a + 11 * (1 - q);
        if (c.forma === 2) return c.a + (q < 0.34 ? 12 : q < 0.68 ? 6 : 0);
        if (c.forma === 3) return c.a + 10 * Math.sqrt(Math.max(0, 1 - q * q));
        return c.a;
      };
      for (let y = 0, j = 0; y < 60; y += passo * 0.9, j++)
        for (let x = (j % 2) * passo * 0.5; x <= c.l; x += passo) {
          const H = alto(x);
          if (y > H) continue;
          const beira = y > H - passo * 1.1 || x < passo * 0.7 || x > c.l - passo * 0.8;
          const friso = Math.abs(y - c.a + 5) < 1.9;
          const porta = Math.abs(x - c.l * 0.5) < 5.6 && y < 23;
          const janela = (Math.abs(x - c.l * 0.2) < 4.4 || Math.abs(x - c.l * 0.8) < 4.4) && y > 12 && y < 24;
          if (beira || friso) m.push(c.x + x, -y, 1.55, 0);
          else if (porta) m.push(c.x + x, -y, Math.abs(x - c.l * 0.5) < 1.6 ? 0.8 : 1.75, 0);
          else if (janela) m.push(c.x + x, -y, y > 17 && y < 19.6 ? 0.8 : 1.7, 3);
          /* a parede: cor chapada com riscos de goiva, ou papel com hachura rala do lado da sombra */ else if (c.cor) {
            if (Math.abs(((x * 0.7 + y) % 13) - 6.5) > 1.7) m.push(c.x + x, -y, 1.5, c.cor);
          } else if (x < c.l * 0.4 && (x + y) % 9 < 4.2) m.push(c.x + x, -y, 0.9, 0);
        }
    }
    /* a igreja: o frontão em curva, a torre no meio, o sino e a cruz */
    const { l } = IGREJA;
    for (let y = 0, j = 0; y < 122; y += passo * 0.9, j++)
      for (let x = -l / 2 + (j % 2) * passo * 0.5; x <= l / 2; x += passo) {
        const q = Math.abs(x);
        const corpo = 56 + 16 * Math.sqrt(Math.max(0, 1 - (q / (l / 2)) ** 1.6));
        const torre = q < 11.5 ? 92 : 0;
        const ponta = q < 11.5 ? 92 + (11.5 - q) * 1.5 : 0;
        const H = Math.max(corpo, ponta);
        const cruz = (q < 2 && y < 122) || (Math.abs(y - 115) < 2 && q < 6.5);
        if (y > H) {
          if (y > 106 && cruz) m.push(IGREJA.x + 29 + x, -y, 1.6, 0);
          continue;
        }
        const beira =
          y > H - 4 ||
          (y < corpo ? q > l / 2 - 3.4 : q > 8.4) ||
          Math.abs(y - 56) < 1.9 ||
          (torre && Math.abs(y - 92) < 1.9);
        const porta = q < 7.5 && y < 26 + Math.sqrt(Math.max(0, 56 - q * q));
        const olho = (x * x + (y - 44) ** 2) ** 0.5;
        const sino = q < 5 && y > 74 && y < 84 + Math.sqrt(Math.max(0, 25 - q * q));
        const janela = Math.abs(q - 19) < 3.6 && y > 28 && y < 42;
        if (beira) m.push(IGREJA.x + 29 + x, -y, 1.6, 0);
        else if (porta) m.push(IGREJA.x + 29 + x, -y, q < 1.6 ? 0.8 : 1.75, 0);
        else if (olho < 5.2) m.push(IGREJA.x + 29 + x, -y, 1.7, 1);
        else if (sino || janela) m.push(IGREJA.x + 29 + x, -y, 1.7, 3);
        else if (y > H - 13 && q < 9) m.push(IGREJA.x + 29 + x, -y, 1.4, 1);
        else if (x < -2 && (y * 0.8 - x) % 10 < 3.4) m.push(IGREJA.x + 29 + x, -y, 0.95, 0);
      }
    return m;
  });
const ondeFicaAVila = (f: Folha) => ({
  x: f.w * (estreita(f) ? 0.12 : 0.135) - f.olhar * 6 * f.u,
  z: estreita(f) ? 0.86 : 1.32,
});
function casario(f: Folha) {
  const { u } = f;
  const { x: x0, z } = ondeFicaAVila(f);
  const { noite } = clima(f);
  const m = vila();
  const fogo = noite * (0.86 + 0.14 * Math.sin(f.t * 2.2));
  for (let i = 0; i < m.length; i += 4) {
    const X = x0 + m[i] * z * u;
    const cor = m[i + 3];
    /* de noite as janelas se acendem, uma de cada vez */
    const acesa = cor === 3 && noite * 1.6 > acaso(Math.floor(m[i] / 11)) ? 1 : 0;
    const Y = terra(f, X) + (2 + m[i + 1] * z) * u;
    tinta(
      f,
      X,
      Y,
      m[i + 2] * 0.84 * z * (acesa ? 1.12 : 1),
      cor === 3 ? (acesa ? 1 : 0) : (cor as Cor),
      cor && cor < 3 ? 0.82 + fogo * 0.18 : 1,
    );
  }
  for (let x = 0; x < 358; x += 3) {
    const casa = CASAS.find((c) => x >= c.x && x <= c.x + c.l);
    const naIgreja = Math.abs(x - IGREJA.x - 29);
    const H = naIgreja < 29 ? (naIgreja < 12 ? 100 : 60) : (casa?.a ?? 0);
    if (H) f.cobre(x0 + x * z * u, terra(f, x0 + x * z * u) - H * z * u, 2 * u);
  }
}

/** Os cordões de bandeirinhas, do alto da igreja para os mastros. */
function bandeirinhas(f: Folha) {
  const { u } = f;
  const { x: x0, z } = ondeFicaAVila(f);
  const torre = [x0 + (IGREJA.x + 29) * z * u, terra(f, x0) - 104 * z * u] as const;
  const mastros = [x0 - 15 * z * u, x0 + 373 * z * u];
  const cordoes: (readonly [number, number, number, number, number])[] = [];
  for (const [i, mx] of mastros.entries()) {
    const pe = terra(f, mx);
    const alto = pe - 100 * z * u;
    talho(f, mx, pe + 4 * u, mx, alto, 2, 0, 1, 3.6);
    cordoes.push(
      [torre[0], torre[1], mx, alto, 17],
      [torre[0], torre[1] + 18 * z * u, mx, alto + 25 * z * u, 15 + i * 2],
    );
  }
  let k = 0;
  for (const [ax, ay, bx, by, barriga] of cordoes) {
    const n = Math.round(Math.abs(bx - ax) / (12 * u * Math.min(1.1, z)));
    for (let i = 1; i < n; i++, k++) {
      const q = i / n;
      /* a torre fica livre: a primeira bandeira só vem depois dela */
      if (q < 0.075) continue;
      const x = mist(ax, bx, q);
      const v = vento(f, x);
      const balanco = Math.sin(f.t * 2.1 + i * 0.7) * v;
      const y = mist(ay, by, q) + (Math.sin(q * Math.PI) * barriga + balanco * 2.4) * u * z;
      tinta(f, x, y, 0.85);
      tinta(f, x + 6 * u * z, y + 0.6 * u, 0.7);
      /* a bandeirinha: quatro fileiras, com o bico cortado em rabo de andorinha */
      const cor = (k % 3) as Cor;
      const deita = (0.25 + 0.5 * balanco) * 0.9;
      for (let j = 0; j < 4; j++)
        for (let h = -1; h <= 1; h++) {
          if (j === 3 && !h) continue;
          const Y = 2.6 + j * 2.7;
          tinta(f, x + (h * 2.7 + Y * deita) * u * z, y + Y * u * z, 1.35 * z, cor, 0.95);
        }
    }
  }
}

/* ── o mandacaru ── */
/** Uma coluna: gomos em pé, com o papel aparecendo entre eles, espinho dos dois lados, topo redondo. */
function coluna(f: Folha, x: number, pe: number, alto: number, larga: number, flor: number) {
  const { u } = f;
  const gomos = Math.max(3, Math.round(larga / 5.4));
  for (let y = 0, j = 0; y < alto; y += 3.9, j++) {
    const falta = alto - y;
    const meia = (larga / 2) * Math.sqrt(Math.min(1, falta / (larga * 0.5))) * (0.93 + 0.07 * Math.sin(y * 0.09));
    for (let i = 0; i < gomos; i++) {
      const v = (i / (gomos - 1)) * 2 - 1;
      /* a luz vem do sol, à direita: os gomos de lá são finos, os de cá são gordos */
      tinta(
        f,
        x + v * meia * u,
        pe - y * u,
        v > 0.95 || v < -0.95 ? 1.75 : 1.75 - (v + 1) * 0.42 - (j % 5 === 0 ? 0.6 : 0),
      );
    }
    if (j % 3 === 1)
      for (const lado of [-1, 1])
        for (let k = 1; k < 3; k++) tinta(f, x + lado * (meia + k * 2.7) * u, pe - (y + k * 0.9) * u, 1 - k * 0.2);
    f.cobre(x, pe - y * u, meia * u);
  }
  if (flor < 0.05) return;
  /* fulorou: a chuva está aí */
  for (let k = 0; k < 9; k++) {
    const a = -Math.PI / 2 + (k / 8 - 0.5) * 2.7;
    for (let r = 2; r < 13 * flor; r += 2.9)
      tinta(f, x + Math.cos(a) * r * u, pe - (alto + 1 - Math.sin(a) * r) * u, 1.5 - r * 0.05, k % 2 ? 2 : 1);
  }
}
function mandacaru(f: Folha, x: number, z: number, flor: number) {
  const { u } = f;
  const pe = f.chao + 26 * z * u;
  coluna(f, x, pe, 172 * z, 27 * z, flor);
  for (const [dx, y, alto, larga] of [
    [-37, 62, 66, 19],
    [36, 88, 62, 18],
    [-20, 118, 0, 0],
  ] as const) {
    if (!alto) continue;
    const X = x + dx * z * u;
    /* o cotovelo, e o braço que sobe */
    for (let i = 0; i <= 7; i++)
      for (let j = -2; j <= 2; j++) {
        const q = i / 7;
        tinta(f, mist(x, X, q), pe - (y + q * q * 9 + j * 3.4) * z * u, j === 0 ? 0.9 : 1.6 * z);
      }
    coluna(f, X, pe - (y + 4) * z * u, alto * z, larga * z, flor);
  }
}

/* ── o varal de folhetos ── */
/** As capas, talhadas em 7 por 8: estrela, pássaro, peixe, coração, cacto, lua, sol. */
const CAPAS = [
  ['...#...', '...#...', '.#####.', '..###..', '..###..', '.##.##.', '.#...#.', '.......'],
  ['.......', '.##....', '####..#', '.######', '..####.', '...##..', '...#...', '..##...'],
  ['.......', '..###.#', '.######', '#.#####', '.######', '..###.#', '.......', '.......'],
  ['.......', '.##.##.', '#######', '#######', '.#####.', '..###..', '...#...', '.......'],
  ['...#...', '...#.#.', '.#.#.#.', '.#.###.', '.###...', '...#...', '...#...', '.#####.'],
  ['..###..', '.##....', '##.....', '##.....', '##.....', '.##....', '..###..', '.......'],
  ['#..#..#', '.#...#.', '..###..', '#.###.#', '..###..', '.#...#.', '#..#..#', '.......'],
] as const;
function varal(f: Folha) {
  const { u, w } = f;
  const z = 1;
  const de = 0.7 * w - f.olhar * 10 * u;
  const ate = 0.925 * w - f.olhar * 10 * u;
  const pe = f.chao + 14 * u;
  const alto = pe - 104 * z * u;
  for (const x of [de, ate]) {
    for (let k = -1; k <= 1; k += 2) talho(f, x + k * 1.6 * u, pe, x + k * 1.6 * u, alto - 9 * u, 1.8, 0, 1, 3.6);
    talho(f, x - 7 * u, alto - 1 * u, x + 7 * u, alto - 1 * u, 1.6);
  }
  const n = Math.max(3, Math.round((ate - de) / (45 * u * z)));
  const r = redemoinho(f);
  const corda = (q: number) =>
    alto + Math.sin(q * Math.PI) * 13 * u + Math.sin(f.t * 1.7 + q * 5) * vento(f, mist(de, ate, q)) * 1.6 * u;
  for (let i = 0; i <= 60; i++) tinta(f, mist(de, ate, i / 60), corda(i / 60), 0.95);
  for (let k = 0; k < n; k++) {
    const q = (k + 0.5) / n;
    const x = mist(de, ate, q);
    const y = corda(q);
    /* o folheto pende da corda e vira com o vento; quando o redemoinho passa, quase voa */
    const puxa = r.forca * Math.exp(-(((x - r.x) / (90 * u)) ** 2));
    const a =
      Math.sin(f.t * 1.5 + k * 1.3) * vento(f, x) * 0.17 +
      vento(f, x) * -0.1 -
      puxa * (0.9 + 0.2 * Math.sin(f.t * 5 + k));
    const c = Math.cos(a);
    const s = Math.sin(a);
    const capa = CAPAS[k % CAPAS.length];
    const cor = ([1, 0, 2] as const)[k % 3];
    for (let j = 0; j < 12; j++)
      for (let i = 0; i < 9; i++) {
        const beira = !i || i === 8 || !j || j === 11;
        const cheio = j > 0 && j < 9 && i > 0 && i < 8 && capa[j - 1]?.[i - 1] === '#';
        const titulo = j === 9 && i > 0 && i < 8;
        if (!beira && !cheio && !titulo) continue;
        const X = (i - 4) * 3.7 * z;
        const Y = (j * 3.7 + 3) * z;
        tinta(
          f,
          x + (X * c - Y * s) * u,
          y + (X * s + Y * c) * u,
          (cheio ? 1.75 : titulo ? (i % 3 ? 1 : 0.6) : 1.15) * z,
          cheio ? cor : 0,
        );
      }
    for (let i = 0; i < 3; i++) tinta(f, x + Math.sin(-a) * i * 2 * u, y + (i * 2.6 - 3) * u, 1.6, 1);
    for (let i = -17; i <= 17; i += 3) f.cobre(x + i * z * u, y + 4 * u, 2 * u);
  }
}

const cena: CenaViva = {
  /* o terreiro: talhos deitados, curtos ao longe e compridos perto, que o vento penteia */
  chao(f) {
    const { u, w } = f;
    const s = sol(f);
    const { noite } = clima(f);
    const v = ondeFicaAVila(f);
    for (let k = 0, d = 0; d < 76; k++, d += 5.6 + k * 0.62) {
      const passo = 4.1 + k * 0.16;
      const vao = 44 + k * 13;
      for (let x = -((acaso(k) * vao) % vao), c = 0; x * u < w; x += passo, c++) {
        const X = x * u - f.olhar * d * 0.16 * u;
        const onde = (x + k * 31 + Math.sin(x * 0.012 + k) * 12) / vao;
        const q = (((onde % 1) + 1) % 1) / (0.62 + 0.22 * acaso(Math.floor(onde) + k * 50));
        const y = terra(f, X) + (d + Math.sin(x * 0.02 + k * 1.7) * (1 + k * 0.3)) * u;
        if (!k) {
          tinta(f, X, y, 1.7);
          continue;
        }
        if (q > 1) continue;
        const sopra = f.eco(Math.abs(X - f.lugar.x) / (560 * u)) * 5 * Math.sin(x * 0.05 - f.t * 6);
        tinta(f, X, y - sopra * u, 0.55 + (1.05 + k * 0.05) * gume(q), k % 4 === 2 ? 1 : 0, 0.82 - k * 0.03);
      }
    }
    /* a sombra do casario e dos postes: hachura que foge do sol */
    if (noite < 0.9)
      for (const [x0, larga] of [
        [v.x, 145 * v.z],
        [v.x + 150 * v.z * u, 58 * v.z],
        [v.x + 214 * v.z * u, 142 * v.z],
      ] as const)
        for (let d = 6; d < 26; d += 5.2) {
          const foge = ((x0 + larga * 0.5 * u - s.x) / (260 * u)) * d;
          talho(
            f,
            x0 + foge * u,
            terra(f, x0) + d * u,
            x0 + (larga + foge) * u,
            terra(f, x0 + larga * u) + d * u,
            1.7 * (1 - noite),
            0,
            1 - d / 40,
            4.2,
          );
        }
    for (let x = 0; x < w; x += 4) f.cobre(x, terra(f, x));
  },
  lugar(f) {
    const { u, w } = f;
    const { chuva, noite } = clima(f);
    const z = estreita(f) ? 0.62 : 1;
    /* muito perto: a macambira, em talhos enormes, nas duas quinas de baixo */
    for (const lado of [0, 1])
      for (let k = 0; k < 6; k++) {
        const a =
          -Math.PI / 2 + (lado ? -1 : 1) * (k * 0.27 - 0.34) + Math.sin(f.t * 0.7 + k) * vento(f, lado ? w : 0) * 0.03;
        const x0 = (lado ? w : 0) + (lado ? -1 : 1) * (k * 7 - 14) * u - f.olhar * 24 * u;
        const l = (104 - Math.abs(k - 2) * 13) * z;
        for (let i = 0; i < 17; i++) {
          const q = i / 16;
          const cai = q * q * 15 * (lado ? -1 : 1) * (k - 1) * 0.5;
          tinta(
            f,
            x0 + (Math.cos(a) * l * q + cai) * u,
            f.chao + (42 + Math.sin(a) * l * q + q * q * 10) * u,
            3.3 * (1 - q) ** 0.7 + 0.6,
            k % 3 === 1 ? 1 : 0,
          );
        }
      }
    const flor = liso(chuva * 1.3);
    mandacaru(f, w * 0.066 - f.olhar * 13 * u, z, flor);
    mandacaru(f, w * 0.968 - f.olhar * 13 * u, z * 0.8, flor);
    /* na tela estreita o casario já ocupa tudo: o varal fica para quem tem lado */
    if (!estreita(f)) varal(f);
    bandeirinhas(f);
    casario(f);
    if (noite > 0.03) fogueira(f, noite);
    const r = redemoinho(f);
    if (r.forca > 0.02)
      for (let i = 0; i < 90; i++) {
        /* a poeira sobe em espiral, larga em cima */
        const q = (i / 90 + f.t * 0.16) % 1;
        const a = i * 2.4 + f.t * 5;
        const R = 4 + q * 21;
        tinta(
          f,
          r.x + (Math.cos(a) * R + Math.sin(q * 5 + f.t * 2) * 6) * u,
          terra(f, r.x) + (12 - q * 92 + Math.sin(a) * R * 0.2) * u,
          1.5 - q * 0.6,
          i % 4 ? 0 : 1,
          r.forca * (1 - q * 0.7),
        );
      }
    morros(f);
    ceu(f, chuva, noite);
  },
  objetos: {
    emDia: { gravura: 'palavra:345', tamanho: 1 } /* o galo: cantou, está em dia */,
    vazio: { gravura: 'palavra:1050', tamanho: 0.76 } /* o tamborete, à espera de quem conte */,
    ouvir: { gravura: 'palavra:9', tamanho: 1.04 } /* a viola do cantador */,
    ler: { gravura: 'palavra:5', tamanho: 0.8 } /* o folheto aberto */,
    jogar: { gravura: 'palavra:344', tamanho: 0.94 } /* a cabra, da cabra-cega */,
  },
  /* as lascas saltam de onde a goiva está */
  materia: (f, a, b) => [f.lugar.x + (a - 0.5) * 300 * f.u, f.chao + (44 - b * 24) * f.u],
  tempos: [2.6, 1.2],
  viaja(f, g, mx, _my, e, s) {
    const falta = 1 - e;
    if (f.indo > 0) {
      /* quem ainda não foi talhado não aparece (ver `mexe`); um em cada oito é lasca, que pula e cai */
      if (s > 0.12) return;
      const pulo = Math.sin(e * Math.PI);
      g.x = mist(mx, g.x, e) + (s * 8.3 - 0.5) * 120 * pulo * f.u;
      g.y -= (pulo * 60 - falta * 40) * f.u;
      g.r *= 1.5;
      g.cor = 1;
      g.a = Math.max(g.a, 0.9) * falta ** 0.3;
      return;
    }
    /* a folha é rasgada em tiras, e cada tira sai para um lado */
    const tira = Math.floor(g.y / (13 * f.u));
    const vai = falta ** 2;
    g.x += (tira % 2 ? 1 : -1) * vai * f.w * 0.42;
    g.y += Math.sin(g.x * 0.03 + tira) * vai * 9 * f.u;
    g.a *= 1 - falta * 0.6;
  },
  mexe(f, g, x, y, s, l) {
    if (f.indo > 0 && f.ocupado < 0.999) {
      /* o entalhe: riscos inclinados, abertos um a um, de baixo para cima; a ponta da goiva vai acesa */
      const risco = Math.floor((x * 0.8 + y) * 21);
      const anda = (((x - y * 0.8) * 1.1 + 2) % 1) * 0.14;
      const vezDele = 0.03 + (0.5 - y) * 0.42 + acaso(risco) * 0.36 + (risco % 2 ? anda : 0.14 - anda);
      const passou = f.ocupado - vezDele;
      if (passou < 0) g.a = s < 0.12 ? 0.01 : 0;
      else if (passou < 0.05) {
        g.cor = 1;
        g.r *= 1.6;
        g.a = 1;
      }
    }
    /* tinta de gravura: mais grossa que a do resto, e a cor um fio fora do lugar */
    g.r *= 1.12;
    if (g.cor) {
      const fora = 1.1 * f.u + golpe(f) * l * 0.02;
      g.x += fora;
      g.y -= fora * 0.7;
    } else g.a = Math.min(1, g.a * 1.12);
  },
};
export default cena;

/** A fogueira de São João, no terreiro: línguas de fogo talhadas e faísca que sobe. */
function fogueira(f: Folha, noite: number) {
  const { u, w } = f;
  const x = w * (estreita(f) ? 0.6 : 0.555) - f.olhar * 8 * u;
  const pe = f.chao + 6 * u;
  for (const k of [-1, 1])
    for (let j = 0; j < 3; j++)
      talho(f, x - k * 21 * u, pe - j * 5 * u, x + k * 19 * u, pe - (9 + j * 5) * u, 2.1 * noite, 0, noite);
  for (let k = -3; k <= 3; k++) {
    const alto = (52 - Math.abs(k) * 11) * noite * (0.88 + 0.12 * Math.sin(f.t * 3 + k * 1.9) + f.som * 0.4);
    for (let i = 0; i < 12; i++) {
      const q = i / 11;
      const X = x + (k * 5.6 * (1 - q * 0.55) + Math.sin(q * 4 - f.t * 2.6 + k) * 4 * q) * u;
      tinta(f, X, pe - (12 + q * alto) * u, (2.3 - q * 1.5) * noite, Math.abs(k) === 1 && q < 0.4 ? 0 : 1, noite);
    }
  }
  for (let i = 0; i < 22; i++) {
    const v = (f.t * (0.16 + acaso(i) * 0.1) + acaso(i + 9)) % 1;
    tinta(
      f,
      x + (Math.sin(v * 8 + i) * 15 + v * vento(f, x) * 40) * u,
      pe - (40 + v * 130) * u,
      1.3 * (1 - v),
      1,
      noite * (1 - v),
    );
  }
}

/** O céu: o sol e os arcos que ele risca; a chuva, em talhos inclinados; a lua e as estrelas de São João; as asas-brancas. */
function ceu(f: Folha, chuva: number, noite: number) {
  const { u, w } = f;
  const s = sol(f);
  const dia = Math.max(1 - Math.max(chuva * 0.94, noite * 2), noite * 1.6 - 1);
  const centro = noite > 0.5 ? { x: lugarDoAstro(f), y: f.topo + 64 * u, R: 34 } : s;
  const p = (x: number, y: number, r: number, cor: Cor = 0, a = 1) => {
    if (x > 0 && !f.escondido(x, y)) tinta(f, x, y, r, cor, a);
  };
  /* as asas-brancas: um bando pequeno, a cada 34 segundos */
  const v = ((f.t + 4) % 34) / 20;
  if (v < 1)
    for (let k = 0; k < 7; k++) {
      const x = mist(-0.06, 1.1, v) * w - (k * 27 + acaso(k) * 14) * u;
      const y = f.topo + (54 + Math.sin(k * 2.3) * 17 - v * 24 + Math.sin(f.t * 0.9 + k) * 3) * u;
      const asa = Math.sin(f.t * 4.6 + k * 1.4);
      for (let i = -4; i <= 4; i++) {
        const m = Math.abs(i);
        p(x + i * 2.5 * u, y - (m * asa * 1.5 - (m > 2 ? (m - 2) * 1.6 : 0)) * u, 1.85 - m * 0.26);
      }
      p(x + 3.4 * u, y + 1 * u, 1.2);
      p(x - 4 * u, y + 1.6 * u, 1);
    }
  /* o sol: um miolo em anéis, dentes na beira, e raios de dois tamanhos que giram sem pressa */
  if (noite < 0.98) {
    const forte = 1 - chuva * 0.7;
    for (let r = 0; r < s.R; r += 4.5) {
      const n = Math.max(1, Math.round((r * TAU) / 4.6));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + r * 0.21;
        /* o talho em espiral deixa um fio de papel */
        if (Math.abs((((a * 4) / TAU + r * 0.055) % 1) - 0.5) < 0.09 && r > 9) continue;
        p(s.x + Math.cos(a) * r * u, s.y + Math.sin(a) * r * u, 1.95 * forte, 1);
      }
    }
    const nb = Math.round((s.R * TAU) / 3.8);
    for (let i = 0; i < nb; i++)
      p(
        s.x + Math.cos((i / nb) * TAU) * (s.R + 3.5) * u,
        s.y + Math.sin((i / nb) * TAU) * (s.R + 3.5) * u,
        1.45 * forte,
      );
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * TAU + f.t * 0.018;
      const longo = (k % 2 ? 24 : 46) * (s.R / 43) * (1 - chuva * 0.5) + f.eco((k % 7) * 0.07) * 40;
      const torto = k % 2 ? 0 : Math.sin(f.t * 0.5 + k) * 0.05;
      for (let r = 0; r < longo; r += 3.7) {
        const q = r / longo;
        const meia = (1 - q) * (k % 2 ? 2.6 : 4.4);
        for (let j = -1; j <= 1; j++) {
          const A = a + torto * q + (j * meia) / (s.R + 10 + r);
          if (j && meia < 1.5) continue;
          p(
            s.x + Math.cos(A) * (s.R + 9 + r) * u,
            s.y + Math.sin(A) * (s.R + 9 + r) * u,
            (1.9 - q * 0.9) * (0.4 + forte * 0.6),
            k % 2 ? 0 : 1,
          );
        }
      }
    }
  }
  /* os arcos que riscam o céu em volta dele: talhos compridos, mais ralos ao longe */
  if (dia > 0.03)
    for (let k = 0, r = centro.R + 74; r < 980; k++, r += 15 + k * 0.5) {
      const n = Math.round((r * TAU) / 5);
      const vao = 0.3 + 0.12 * acaso(k);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const x = centro.x + Math.cos(a) * r * u;
        const y = centro.y + Math.sin(a) * r * u;
        if (x < 0 || x > w || y < f.topo || y > f.chao) continue;
        const onde = (a * r) / (62 + 24 * acaso(k + 40)) + k * 0.37 + f.t * 0.02 * (k % 2 ? 1 : -1);
        const q = (((onde % 1) + 1) % 1) / (1 - vao);
        if (q < 1) p(x, y, (0.35 + 0.85 * gume(q)) * (1 - k * 0.012), 0, dia * (0.62 - k * 0.008));
      }
    }
  /* a chuva: o mesmo talho, agora de cima para baixo, com a nuvem em caracol */
  if (chuva > 0.03) {
    const n = Math.round((w / u) * 0.17);
    for (let i = 0; i < n; i++) {
      const q = (f.t * (0.42 + acaso(i) * 0.2) + acaso(i + 70)) % 1;
      const x = acaso(i + 140) * w * 1.12 - q * 60 * u;
      const y = mist(f.topo + 30 * u, f.chao + 6 * u, q);
      for (let k = 0; k < 6; k++)
        p(x + k * 1.35 * u, y - k * 4.2 * u, 0.5 + 0.8 * gume(k / 5), i % 3 ? 0 : 2, chuva * 0.85);
    }
    /* as nuvens: lombos redondos em cima, e três talhos deitados por baixo */
    for (let c = 0; c < 6; c++) {
      const cx = ((c + 0.5) / 6) * w + Math.sin(f.t * 0.1 + c) * 12 * u;
      const larga = 72 + acaso(c + 5) * 34;
      const cy = f.topo + (44 + (c % 2) * 15) * u;
      for (let x = -larga; x <= larga; x += 3.4) {
        const q = x / larga;
        const lombo = Math.abs(Math.sin((q + 1) * Math.PI * 2 + c)) ** 0.6 * 11 + Math.sqrt(1 - q * q) * 22;
        p(cx + x * u, cy - lombo * u, 1.75, 0, chuva);
        for (let k = 0; k < 4; k++)
          if (Math.abs(q) < 0.94 - k * 0.17 && Math.sin(x * 0.11 + k * 2 + c) > -0.72)
            p(cx + (x + k * 5) * u, cy - (15 - k * 6) * u, 0.7 + 1.1 * gume((q + 1) / 2), k % 2 ? 2 : 0, chuva);
      }
    }
  }
  /* a noite: a lua talhada em gomos e as estrelas de quatro pontas */
  if (noite > 0.03) {
    const [lx, ly, R] = [lugarDoAstro(f), f.topo + (64 + (1 - noite) * 190) * u, 32];
    for (let y = -R; y <= R; y += 3.9)
      for (let x = -R; x <= R; x += 4.1) {
        if (x * x + y * y > R * R || (x + 14) ** 2 + (y + 5) ** 2 < (R * 0.78) ** 2) continue;
        if (Math.abs((((x + y * 0.5) % 13) + 13) % 13) < 2.2) continue;
        p(lx + x * u, ly + y * u, 1.9, 1, noite);
      }
    for (let i = 0; i < 34; i++) {
      const x = acaso(i + 800) * w;
      const y = f.topo + (6 + acaso(i + 850) * 150) * u;
      const l = 3 + acaso(i + 900) * 6;
      const r = 1.5 * noite * (0.85 + 0.15 * Math.sin(f.t * 0.8 + i));
      p(x, y, r, i % 3 ? 0 : 1, noite);
      for (let k = 1; k * 2.7 < l; k++)
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const)
          p(x + dx * k * 2.7 * u, y + dy * k * 2.7 * u, r * (1 - (k * 2.7) / (l + 3)), i % 3 ? 0 : 1, noite);
    }
  }
}
