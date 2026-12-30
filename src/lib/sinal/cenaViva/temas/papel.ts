import { acaso, GIRO, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha, Grao } from '../tipos';

/**
 * PAPEL: a escrivaninha de quem escreve de madrugada, numa casa à beira do mar. A pena corre a folha sozinha, volta ao tinteiro no fim
 * de cada linha, assina, e a página vai para o maço de cartas; de vez em quando uma delas sai do maço e acha o seu escaninho. A linha
 * de tinta é o próprio som: enquanto alguém fala, a letra cresce e treme como o traço de um sismógrafo.
 *
 * Lá fora, o farol gira e a luz dele atravessa a sala. A noite anda: a chuva no vidro, o luar no mar, e a manhã que entra pela janela.
 */
const hora = (f: Folha, k: number) => {
  const d = Math.abs((((f.t / 60 + 0.22 - k) % 3) + 3) % 3 - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const CHUVA = 0;
const LUAR = 1;
const MANHA = 2;
const tom = (f: Folha, luz: number) => (f.claro ? 0.96 - 0.72 * lim(luz) : 0.09 + 0.91 * lim(luz));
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

/* ── A folha, em perspectiva: `X` de -1 a 1, `Z` de 0 (longe) a 1 (perto) ── */
const mesa = (f: Folha) => f.chao - 84 * f.u;
const folha = (f: Folha) => {
  const s = Math.min(1, f.w / (1000 * f.u));
  const x = f.lugar.x + (estreita(f) ? 0 : 6 * f.u) - f.olhar * 7 * f.u;
  return { x, tras: f.chao - 68 * f.u, frente: f.chao + 58 * f.u, meia: 318 * s * f.u, s };
};
type Lauda = ReturnType<typeof folha>;
const naFolha = (F: Lauda, X: number, Z: number) =>
  [F.x + X * F.meia * mist(0.8, 1.06, Z), mist(F.tras, F.frente, Z ** 1.12)] as const;

/* ── O tempo de quem escreve: quatro linhas e a assinatura, com um mergulho no tinteiro entre uma e outra ── */
const LINHA = 9.6;
const ESCREVE = 7.4;
const PAGINA = LINHA * 4 + 5;
const pagina = (f: Folha) => {
  const t = f.t + LINHA * 2 - 2.6;
  const n = Math.floor(t / PAGINA);
  const v = t - n * PAGINA;
  const k = Math.min(4, Math.floor(v / LINHA));
  return {
    n,
    /** A linha de agora e quanto dela já está escrito. */
    k,
    escrito: k < 4 ? lim((v - k * LINHA) / ESCREVE) : 1,
    /** O mergulho entre uma linha e outra. */
    molha: k < 4 ? lim((v - k * LINHA - ESCREVE) / (LINHA - ESCREVE)) : lim((v - LINHA * 4) / 5),
    /** A página pronta vai embora, e a nova chega. */
    sai: liso((v - LINHA * 4 - 0.2) / 2.2),
    chega: liso((v - LINHA * 4 - 2.4) / 2.2),
  };
};
type Pagina = ReturnType<typeof pagina>;

/** Onde passa a tinta: `q` de 0 a 1 na linha `k`. Laços de caderno de caligrafia, com hastes, pernas e o branco entre as palavras. */
const LACOS = 40;
function traco(f: Folha, P: number, k: number, q: number) {
  const assina = k === 3;
  const fim = assina ? 0.5 : 0.93 + acaso(P * 5 + k) * 0.07;
  const n = q * LACOS * (assina ? 0.42 : 1);
  const i = Math.floor(n);
  const v = n - i;
  const s = acaso(i + k * 57 + P * 131);
  /* de poucas em poucas letras, um branco */
  const branco = !assina && (acaso(Math.floor(i / 1.7) + k * 19 + P * 7) > 0.8 || i === LACOS - 1);
  const alto = assina ? 1.5 + (i % 5 === 0 ? 1.9 : s * 0.7) : s > 0.8 ? 2.25 : s < 0.14 ? -1.35 : 0.72 + s * 0.55;
  const a = v * TAU;
  const som = f.eco((1 - q) * 1.6) * (0.55 + 0.45 * Math.sin(n * 2.3 - f.t * 5));
  const treme = Math.sin(f.t * 0.7 + n * 0.45) * 0.05;
  return {
    X: mist(-0.86, mist(-0.86, 0.86, fim), q) + (Math.sin(a) * 0.017 + alto * 0.008 * (1 - Math.cos(a))) * (assina ? 1.6 : 1) + (assina ? 0.72 : 0),
    Z: 0.235 + k * 0.2 - (((1 - Math.cos(a)) / 2) * alto * 0.054 + (assina ? Math.sin(q * 5) * 0.02 : 0)) * (1 + som * 2.6) - treme * 0.05,
    branco,
    grosso: 0.75 + 0.45 * Math.sin(a + 0.6),
  };
}
/** O voo da página: escorrega para o maço, e a nova vem do lado de cá. */
const voo = (f: Folha, p: Pagina) => {
  const sai = p.sai < 1;
  const v = sai ? p.sai : 1 - p.chega;
  return { dx: (sai ? v * v * 640 : -v * 700) * f.u, dy: (sai ? -v * 26 : v * 8) * f.u, forca: 1 - liso(v * 1.1 - 0.1), nova: !sai };
};

/** A luminária: um foco deitado na folha. De manhã ela descansa. */
const foco = (f: Folha) => 1 - 0.55 * hora(f, MANHA);
const clareia = (f: Folha, x: number, y: number) => {
  const dx = (x - f.lugar.x + 30 * f.u) / (370 * f.u);
  const dy = (y - f.chao + 8 * f.u) / (120 * f.u);
  return foco(f) * Math.exp(-dx * dx - dy * dy);
};
/** O farol: a cada doze segundos a luz dele passa pela janela e corre a sala. */
const FAROL = 12;
const feixe = (f: Folha) => (((f.t + 6.2) % FAROL) / FAROL) * TAU;
const varre = (f: Folha, x: number) => {
  const v = ((f.t + 6.2) % FAROL) / 2.6 - 0.1;
  return v > 1.2 ? 0 : Math.exp(-(((x / f.w - 1.1 + v * 1.2) / 0.09) ** 2)) * 0.5 * (1 - hora(f, MANHA));
};
/** A janela de manhã deita a sombra da esquadria na mesa. */
const sol = (f: Folha, x: number, y: number, manha: number) => {
  if (manha < 0.02) return 0;
  const Z = (y - mesa(f)) / (140 * f.u);
  const X = (x - f.lugar.x - 120 * f.u + Z * 190 * f.u) / (300 * f.u);
  if (X < -1 || X > 1) return 0;
  const vidro = Math.abs(X * 1.5 - Math.round(X * 1.5)) > 0.06 && Math.abs(Z - 0.45) > 0.05;
  return vidro ? manha * 0.62 : 0;
};

/* ── A tinta ── */
function escrita(f: Folha, F: Lauda, p: Pagina) {
  const { u } = f;
  const V = voo(f, p);
  if (V.nova && p.k === 4) return;
  const passos = Math.round(520 * F.s);
  for (let k = 0; k <= Math.min(3, p.k); k++) {
    const ate = k < p.k ? 1 : p.escrito;
    const n = k === 3 ? passos * 0.55 : passos;
    for (let i = 0; i < n * ate; i++) {
      const q = i / n;
      const g = traco(f, p.n, k, q);
      if (g.branco) continue;
      const [x, y] = naFolha(F, g.X, g.Z);
      const X = x + V.dx;
      const Y = y + V.dy;
      if (tapado(X, Y)) continue;
      /* a tinta fresca brilha e é mais cheia; seca, assenta no papel */
      const fresca = k === p.k ? Math.exp(-(ate - q) * 7) : k === p.k - 1 ? 0.25 * (1 - p.escrito) : 0;
      f.p(X, Y, (0.95 + g.grosso * 0.42 + fresca * 0.5) * u, k === 3 ? 2 : 1, V.forca * (0.72 + 0.28 * fresca + varre(f, X) * 0.3));
    }
  }
}
/** A gota que escapou: cai na volta do tinteiro, e a tinta corre pela fibra em raízes. */
function borrao(f: Folha, F: Lauda, p: Pagina) {
  const V = voo(f, p);
  if (p.k < 2 || (p.k === 2 && p.escrito <= 0) || V.nova) return;
  const { u } = f;
  const idade = (p.k - 2) * LINHA + p.escrito * ESCREVE + p.molha * (LINHA - ESCREVE);
  const [X, Z] = [0.66 + acaso(p.n) * 0.12, 0.77];
  const cresce = 1 - Math.exp(-idade * 0.42);
  const [x0, y0] = naFolha(F, X, Z);
  for (let i = 0; i < 210; i++) {
    const r = Math.sqrt((i + 0.5) / 210);
    const a = i * GIRO;
    /* as raízes: em certos rumos a fibra puxa mais */
    const raiz = 0.66 + 0.2 * Math.sin(a * 3 + p.n) + 0.16 * Math.sin(a * 5 + 1) + (i > 196 ? 0.5 : 0);
    const d = r * 27 * cresce * raiz * u;
    const beira = r > 0.8;
    f.p(x0 + V.dx + Math.cos(a) * d * 1.5, y0 + V.dy + Math.sin(a) * d * 0.62, (beira ? 1.5 : 1.25) * u, 1, V.forca * (beira ? 0.95 : 0.5 + 0.3 * Math.exp(-idade)));
  }
}

function papelEMesa(f: Folha, F: Lauda, p: Pagina) {
  const { u, w } = f;
  const V = voo(f, p);
  const manha = hora(f, MANHA);
  const resto = p.k === 4;
  /* as folhas: a de agora por cima, e a de baixo, um pouco torta */
  const lauda = (dx: number, dy: number, torta: number, forca: number, passo: number) => {
    const filas = Math.round((F.frente - F.tras) / (passo * 0.92 * u));
    for (let j = 0; j <= filas; j++) {
      const Z = j / filas;
      const meia = F.meia * mist(0.8, 1.06, Z);
      const n = Math.round((meia * 2) / (passo * u));
      for (let i = 0; i <= n; i++) {
        const X = ((i + (j % 2) * 0.5) / n) * 2 - 1;
        if (X > 1) continue;
        const [x0, y0] = naFolha(F, X, Z);
        const x = x0 + dx + (Z - 0.5) * torta * u;
        const y = y0 + dy + X * torta * 0.16 * u;
        if (tapado(x, y)) continue;
        const beira = i === 0 || i >= n - 1 || j === 0 || j === filas;
        /* a fibra do papel: riscos compridos, quase apagados */
        const fibra = 0.5 + 0.5 * Math.sin(X * 9 + Math.sin(Z * 21 + X * 4) * 2.4);
        const luz = clareia(f, x, y) * (0.5 + 0.2 * fibra) + varre(f, x) * 0.5 + sol(f, x, y, manha) * 0.7;
        f.p(x, y, (beira ? 1.3 : 0.86 + luz * 0.42) * u, 0, forca * (beira ? 0.8 : f.claro ? 0.14 + 0.22 * (1 - luz) + fibra * 0.06 : 0.13 + luz * 1.02));
      }
    }
    tapa(F.tras + dy, F.frente + dy, (y) => {
      const Z = lim((y - dy - F.tras) / (F.frente - F.tras)) ** 0.893;
      const m = F.meia * mist(0.8, 1.06, Z);
      return [F.x + dx - m, F.x + dx + m];
    });
  };
  if (!V.nova || resto) lauda(V.dx, V.dy, 0, V.forca, 6.8);
  if (resto && !V.nova) lauda(-13 * u, 3 * u, -7, 0.5, 7.4);
  /* o clarão da luminária, deitado na folha */
  for (const d of [-150, 0, 150]) f.luz(f.lugar.x + (d - 30) * F.s * u, f.chao - 4 * u, 150 * u, 0, (f.claro ? 0.03 : 0.1) * foco(f));
  /* o tampo: tábuas com veio, a luz da luminária e o sol da manhã */
  const y0 = mesa(f);
  for (let j = 0; j < 20; j++) {
    const q = j / 19;
    const y = y0 + (q * 88 + q * q * 66) * u;
    const passo = (8.2 + q * 2) * u;
    for (let x = ((j % 2) * passo) / 2 - 4; x < w; x += passo) {
      if (tapado(x, y)) continue;
      const X = (x + f.olhar * q * 9 * u) / u;
      const veio = 0.5 + 0.5 * Math.sin(j * 1.7 + Math.sin(X / 150 + j * 0.35) * 2.6 + Math.sin(X / 47) * 0.4);
      const luz = 0.05 + clareia(f, x, y) * 0.5 + veio * 0.17 + varre(f, x) * 0.6 + sol(f, x, y, manha) + (j === 0 ? 0.4 : 0);
      f.p(x, y, (0.9 + q * 0.25 + (j === 0 ? 0.3 : 0)) * u, veio > 0.86 && j ? 1 : 0, tom(f, luz) * (f.claro ? 0.5 : 0.84));
    }
  }
}

/* ── O tinteiro e a pena ── */
const tinteiro = (f: Folha) => {
  const s = caber(f);
  return { x: estreita(f) ? f.w * 0.89 : f.lugar.x + 424 * s - f.olhar * 9 * f.u, pe: f.chao + 26 * f.u, s };
};
function vidro(f: Folha, p: Pagina) {
  const { u } = f;
  const T = tinteiro(f);
  const { s } = T;
  const [meia, alto] = [37 * s, 47 * s];
  const cheio = 0.62 - (p.k + p.escrito) * 0.05;
  const onda = p.molha > 0 && p.molha < 1 ? Math.sin(p.molha * Math.PI) : 0;
  const filas = Math.round(alto / (4.6 * u));
  const larg = (h: number) => (h > 0.86 ? 0.42 : h > 0.66 ? mist(0.42, 1, liso((0.86 - h) / 0.2)) : h < 0.07 ? 0.93 : 1);
  for (let j = 0; j <= filas; j++) {
    const h = j / filas;
    const m = meia * larg(h);
    const n = Math.max(4, Math.round((m * 2) / (4.5 * u)));
    for (let i = 0; i <= n; i++) {
      const k = ((i + (j % 2) * 0.5) / n) * 2 - 1;
      if (k > 1) continue;
      const [x, y] = [T.x + k * m, T.pe - h * alto + Math.sqrt(1 - k * k) * 4 * s];
      const nivel = cheio + Math.sin(k * 5 + f.t * 3) * 0.05 * onda;
      const tinta = h < nivel;
      const faceta = Math.abs(k) < 0.55 ? 0 : k < 0 ? 1 : 2;
      const reflexo = Math.exp(-(((k + 0.62) / 0.13) ** 2)) * 0.6 + (Math.abs(Math.abs(k) - 0.55) < 0.07 ? 0.24 : 0);
      const beira = i === 0 || i >= n - 1 || j === 0;
      const luz = tinta ? 0.42 + reflexo + (faceta === 1 ? 0.16 : faceta === 2 ? -0.16 : 0.04) + (Math.abs(h - nivel) < 0.1 ? 0.4 : 0) : 0.18 + reflexo + (beira ? 0.42 : 0);
      f.p(x, y, 1.35 * u, tinta ? 1 : 0, tinta && f.claro ? 0.95 - reflexo * 0.7 : tom(f, luz));
    }
  }
  /* a boca, vista um pouco de cima */
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    f.p(T.x + Math.cos(a) * meia * 0.5, T.pe - alto - 2 * s + Math.sin(a) * 4.4 * s, 1.35 * u, 0, tom(f, 0.7 - 0.25 * Math.sin(a)));
  }
  tapa(T.pe - alto, T.pe + 3 * s, (y) => {
    const m = meia * larg(lim((T.pe - y) / alto));
    return [T.x - m, T.x + m];
  });
  /* a luz que atravessa a tinta e pinta a mesa */
  f.luz(T.x + 46 * s, T.pe + 7 * s, 62 * s, 1, 0.26 * foco(f));
  f.luz(T.x + 30 * s, T.pe + 6 * s, 28 * s, 1, 0.24 * foco(f));
}

/** A ponta da pena agora: na linha, ou a caminho do tinteiro. Com alguém na folha, ela espera lá dentro. */
function ponta(f: Folha, F: Lauda, p: Pagina) {
  const { u } = f;
  const T = tinteiro(f);
  const dentro = [T.x, T.pe - 27 * T.s] as const;
  const g = traco(f, p.n, Math.min(3, p.k), p.escrito);
  const [ax, ay] = naFolha(F, g.X, g.Z);
  const prox = traco(f, p.k >= 3 ? p.n + 1 : p.n, p.k >= 3 ? 0 : p.k + 1, 0);
  const [bx, by] = naFolha(F, prox.X, prox.Z);
  const espera = p.k === 4 ? 1.9 : 1;
  const ida = liso((p.molha * espera) / 0.4);
  const vem = liso((p.molha - (p.k === 4 ? 0.7 : 0.58)) / (p.k === 4 ? 0.3 : 0.42));
  const salto = Math.sin(ida * Math.PI) * 54 + Math.sin(vem * Math.PI) * 70 + (g.branco && p.molha === 0 ? 7 : 0) + Math.sin(f.troca * Math.PI) * 34;
  let x = mist(mist(ax, dentro[0], ida), bx, vem);
  let y = mist(mist(ay, dentro[1], ida), by, vem);
  const recolhe = liso(f.ocupado * 1.5);
  x = mist(x, dentro[0], recolhe);
  y = mist(y - salto * u, dentro[1], recolhe) - Math.sin(recolhe * Math.PI) * 60 * u;
  return { x, y, anda: (1 - recolhe) * (p.molha > 0 ? 0 : 1), deita: Math.max(recolhe, ida * (1 - vem)) };
}
function pena(f: Folha, F: Lauda, p: Pagina) {
  const { u } = f;
  const P = ponta(f, F, p);
  const L = 214 * caber(f);
  /* escrevendo, ela acompanha a mão; no tinteiro, encosta na boca do vidro */
  const a = -mist(1.02, 1.28, P.deita) + P.anda * 0.05 * Math.sin(f.t * 6.5) + Math.sin(f.t * 0.7) * 0.025 + f.som * 0.08 * Math.sin(f.t * 9);
  const eixo = (q: number) => {
    const b = a + q * q * 0.42;
    return [P.x + Math.cos(mist(a, b, 0.5)) * q * L, P.y + Math.sin(mist(a, b, 0.5)) * q * L, b] as const;
  };
  const n = Math.round(L / (3.5 * u));
  for (let i = 0; i <= n; i++) {
    const q = i / n;
    const [x, y, b] = eixo(q);
    const [nx, ny] = [-Math.sin(b), Math.cos(b)];
    /* o cano */
    for (let j = -1; j <= 1; j++) f.p(x + nx * j * 1.7 * u * (1 - q * 0.7), y + ny * j * 1.7 * u * (1 - q * 0.7), 1.25 * u, q < 0.07 ? 1 : 0, q < 0.07 ? 1 : tom(f, 0.92 - (j + 1) * 0.22));
    if (q < 0.27) continue;
    /* as barbas: abrem rente ao cano, com um rasgo ou outro, e a ponta treme no ar */
    const v = (q - 0.27) / 0.73;
    const largo = 27 * Math.sin(Math.min(1, v * 2.6) * 1.571) * (1 - v ** 3.2) * caber(f);
    for (const lado of [-1, 1]) {
      const m = Math.round((largo * (lado < 0 ? 1 : 0.72)) / (3.7 * u));
      const rasgo = acaso(Math.floor(i / 3) + lado * 40) > 0.86 ? 0.55 : 1;
      for (let j = 1; j <= m * rasgo; j++) {
        const d = (j / m) * largo * (lado < 0 ? 1 : 0.72);
        const treme = Math.sin(f.t * 1.3 + q * 5 + j * 0.3) * d * 0.035;
        const X = x + nx * lado * d + Math.cos(b) * d * 0.85 + treme;
        const Y = y + ny * lado * d + Math.sin(b) * d * 0.85;
        const luz = (lado < 0 ? 0.86 : 0.44) - (j / m) * 0.16 + (i % 3 ? 0 : 0.14) + varre(f, X) * 0.4;
        f.p(X, Y, 1.25 * u, j > m * 0.82 && v > 0.45 ? 1 : 0, tom(f, luz));
      }
    }
  }
  /* o que ela tapa: em passos, ao longo do cano */
  for (let i = 0; i < 40; i++) {
    const q = i / 39;
    const [x, y, b] = eixo(q);
    const v = Math.max(0, (q - 0.27) / 0.73);
    const largo = q < 0.27 ? 2 * u : 24 * Math.sin(Math.min(1, v * 2.6) * 1.571) * (1 - v ** 3.2) * caber(f);
    const cx = x + Math.cos(b) * largo * 0.4;
    const cy = y + Math.sin(b) * largo * 0.4;
    tapa(cy - 4 * u, cy + 4 * u, () => [cx - largo * 0.95, cx + largo * 0.8]);
  }
  /* a gota que ela leva, e a que escapa */
  f.p(P.x, P.y, 2 * u, 1, 1);
  if (!f.claro) f.luz(P.x, P.y, 20 * u, 1, 0.32);
  const cai = p.k === 1 ? lim((p.molha - 0.72) / 0.26) : 0;
  if (cai > 0 && cai < 1 && f.ocupado < 0.1) {
    const [x, y] = naFolha(F, 0.66 + acaso(p.n) * 0.12, 0.77);
    for (let i = 0; i < 4; i++) f.p(x, mist(y - 90 * u, y, cai * cai) - i * 3 * u, (2.4 - i * 0.5) * u, 1, 1 - i * 0.2);
  }
}

/* ── O maço, os escaninhos e a carta que vai para casa ── */
const maco = (f: Folha) => {
  const s = caber(f);
  return { x: f.lugar.x + 555 * s - f.olhar * 10 * f.u, pe: f.chao + 34 * f.u, s };
};
function cartas(f: Folha, p: Pagina) {
  if (estreita(f)) return;
  const { u } = f;
  const M = maco(f);
  const n = 11;
  const gira = Math.sin(f.troca * Math.PI);
  for (let k = n - 1; k >= 0; k--) {
    const y = M.pe - k * 6.4 * M.s - (k > n - 4 ? gira * (k - n + 4) * 5 * u : 0);
    const dx = (acaso(k + 3) - 0.5) * 15 * M.s;
    const meia = (62 + acaso(k + 8) * 6) * M.s;
    const topo = k === n - 1;
    const m = Math.round((meia * 2) / (4.6 * u));
    /* a de cima mostra a frente: o endereço em rabisco e o lacre */
    if (topo)
      for (let j = 0; j < 7; j++)
        for (let i = 0; i <= m; i++) {
          const q = i / m;
          const X = M.x + dx + mist(-meia, meia, q) * (1 - j * 0.035) + j * 1.6 * M.s;
          const Y = y - (3 + j * 4.4) * M.s;
          const lacre = (q - 0.5) ** 2 * 60 + (j - 3) ** 2 * 0.22 < 1.1;
          const aba = Math.abs(j - 3 - (0.5 - Math.abs(q - 0.5)) * -6) < 0.6;
          const beira = i === 0 || i === m || j === 6;
          f.p(X, Y, (lacre ? 1.7 : 1.15) * u, lacre ? 2 : 0, lacre ? 1 : tom(f, beira ? 0.86 : aba ? 0.66 : 0.32));
        }
    for (let i = 0; i <= m; i++) {
      const X = M.x + dx + mist(-meia, meia, i / m);
      const fita = Math.abs(i / m - 0.5) < 0.05;
      const luz = 0.72 - (i / m) * 0.34 + (acaso(k + 20) - 0.5) * 0.3 + clareia(f, X, y) * 0.4 + varre(f, X) * 0.5;
      f.p(X, y, (fita ? 1.6 : 1.2) * u, fita ? 2 : k % 4 === 1 ? 1 : 0, fita ? 0.95 : tom(f, luz));
      f.p(X, y + 2.9 * M.s, u, fita ? 2 : 0, fita ? 0.8 : tom(f, luz - 0.4) * 0.8);
    }
  }
  tapa(M.pe - (n * 6.4 + 24) * M.s, M.pe + 4 * u, () => [M.x - 68 * M.s, M.x + 68 * M.s]);
  /* a página que chega acende o maço */
  if (p.k === 4 && p.sai > 0.7 && p.chega < 1) f.luz(M.x, M.pe - n * 6.4 * M.s, 90 * M.s, 0, 0.2 * (1 - p.chega));
}
const COLUNAS = 5;
const FILAS = 3;
const movel = (f: Folha) => {
  const s = caber(f);
  return { x0: f.w * 0.018 - f.olhar * 4 * f.u, y0: f.topo + 14 * f.u, w: 66 * s, h: (mesa(f) - f.topo - 22 * f.u) / FILAS, s };
};
/** A carta que voa: de quando em quando, do maço para um escaninho. */
const CARTA = 31;
const entrega = (f: Folha) => {
  const n = Math.floor((f.t + 13) / CARTA);
  const v = ((f.t + 13) % CARTA) / 6.5;
  return { v, c: 1 + Math.floor(acaso(n + 2) * (COLUNAS - 1)), l: Math.floor(acaso(n + 7) * 2) };
};
function escaninhos(f: Folha) {
  if (estreita(f)) return;
  const { u } = f;
  const E = movel(f);
  const e = entrega(f);
  const luzDe = (x: number, y: number) =>
    foco(f) * 0.95 * Math.exp(-(((x - f.lugar.x + 300 * u) / (270 * u)) ** 2) - ((y - f.topo - 70 * u) / (170 * u)) ** 2) + varre(f, x) * 0.7;
  const ponto = (x: number, y: number, r: number, cor: Cor, luz: number, k = 1) => {
    if (!tapado(x, y)) f.p(x, y, r * u, cor, tom(f, luz) * k);
  };
  for (let l = 0; l < FILAS; l++)
    for (let c = 0; c < COLUNAS; c++) {
      const [x0, y1] = [E.x0 + c * E.w, E.y0 + (l + 1) * E.h];
      const i = c + l * COLUNAS;
      const recebeu = e.c === c && e.l === l && e.v > 0.97 ? Math.exp(-(e.v - 0.97) * 1.6) : 0;
      if (recebeu > 0.03) f.luz(x0 + E.w / 2, y1 - E.h * 0.4, 58 * u, 2, 0.4 * recebeu);
      /* o que mora em cada um: envelopes de pé, tombados, ou um rolo com fita */
      const tipo = acaso(i + 31);
      if (tipo > 0.8) {
        for (let r = 0; r < 3; r++)
          for (const R of [11.5, 7, 2.6]) {
            const n = Math.round(R * 1.5);
            for (let k = 0; k < n; k++) {
              const a = (k / n) * TAU;
              const X = x0 + (18 + r * 24 - (r === 2 ? 36 : 0)) * E.s + Math.cos(a) * R * E.s;
              const Y = y1 - (r === 2 ? 33 : 12) * E.s + Math.sin(a) * R * E.s;
              ponto(X, Y, 1.15, R < 4 ? 1 : 0, 0.24 + luzDe(X, Y) * 1.2 + (R > 11 ? 0.2 * Math.cos(a + 2) : 0));
            }
          }
      } else {
        const quantas = 3 + Math.floor(acaso(i + 5) * 6);
        const tomba = (acaso(i + 9) - 0.4) * 17 * E.s;
        for (let k = 0; k < quantas; k++) {
          const alto = E.h * (0.5 + acaso(i * 7 + k) * 0.3);
          const cor: Cor = acaso(i * 5 + k) > 0.84 ? 2 : acaso(i * 5 + k) > 0.66 ? 1 : 0;
          for (let y = 3 * u; y < alto; y += 5.1 * u) {
            const X = x0 + (8 + k * 6.4) * E.s + tomba * (y / alto);
            ponto(X, y1 - y, 1.15, cor, 0.1 + luzDe(X, y1 - y) + (acaso(i + k * 3) - 0.4) * 0.3 + recebeu * 0.5, 0.92);
          }
        }
      }
    }
  /* a madeira: montantes e prateleiras, com a beira na luz */
  for (let c = 0; c <= COLUNAS; c++)
    for (let y = E.y0; y < E.y0 + FILAS * E.h; y += 4.8 * u)
      for (const d of [0, 3.6 * u]) ponto(E.x0 + c * E.w + d, y, 1.15, 0, (d ? 0.12 : 0.24) + luzDe(E.x0 + c * E.w, y) * (d ? 0.7 : 1.1));
  for (let l = 0; l <= FILAS; l++)
    for (let x = E.x0; x < E.x0 + COLUNAS * E.w + 4 * u; x += 4.8 * u)
      for (const d of [0, 3.6 * u]) ponto(x, E.y0 + l * E.h + d, 1.15, 0, (d ? 0.12 : 0.28) + luzDe(x, E.y0 + l * E.h) * (d ? 0.7 : 1.15));
}
function cartaNoAr(f: Folha) {
  if (estreita(f)) return;
  const { u } = f;
  const e = entrega(f);
  if (e.v >= 1) return;
  const [M, E] = [maco(f), movel(f)];
  const q = liso(e.v);
  const x = mist(M.x, E.x0 + (e.c + 0.5) * E.w, q);
  const y = mist(M.pe - 100 * M.s, E.y0 + (e.l + 0.55) * E.h, q) - Math.sin(q * Math.PI) * 44 * u + Math.sin(f.t * 2.4) * 5 * u;
  const s = mist(1, 0.62, q) * M.s;
  const giro = Math.sin(e.v * 9) * 0.22 * (1 - q) - 0.1;
  const vira = 0.72 + 0.28 * Math.cos(e.v * 13);
  const some = Math.min(1, e.v * 10, (1 - e.v) * 12);
  const [c, d] = [Math.cos(giro), Math.sin(giro)];
  for (let j = -5; j <= 5; j++)
    for (let i = -8; i <= 8; i++) {
      const [a, b] = [i / 8, j / 5];
      const lacre = i * i * 0.7 + j * j < 4.6;
      const aba = Math.abs(b - (0.1 - Math.abs(a) * 1.05)) < 0.13 || (b > 0.1 && Math.abs(b - Math.abs(a) * 0.9) < 0.12);
      const beira = Math.abs(j) === 5 || Math.abs(i) === 8;
      const [X, Y] = [i * 4.4 * s, j * 4.6 * s * vira];
      f.p(x + X * c - Y * d, y + X * d + Y * c, (lacre ? 1.7 : 1.3) * u * mist(1, 0.8, q), lacre ? 2 : 0, some * (lacre ? 1 : tom(f, beira ? 0.95 : aba ? 0.72 : 0.3 - b * 0.1)));
    }
  tapa(y - 20 * s, y + 20 * s, () => [x - 34 * s, x + 34 * s]);
}

/* ── A luminária de braço ── */
const peDaLuz = (f: Folha) => [estreita(f) ? 22 * f.u : f.lugar.x - 408 * caber(f) - f.olhar * 8 * f.u, f.chao + 4 * f.u] as const;
function luminaria(f: Folha) {
  const { u } = f;
  const s = caber(f);
  const balanca = Math.sin(f.t * 0.4) * 1.5 + Math.sin(f.troca * Math.PI) * 6;
  const [bx, by] = peDaLuz(f);
  const [cx, cy] = [bx + 40 * s, f.topo + 104 * s];
  const [hx, hy] = [bx + 158 * s, f.topo + (34 + balanca) * s];
  const aceso = foco(f);
  /* a cúpula: um cone de metal virado para a folha */
  const a = 0.96;
  const [c, d] = [Math.cos(a), Math.sin(a)];
  const em = (X: number, Y: number) => [hx + (X * c - Y * d) * s, hy + (X * d + Y * c) * s] as const;
  for (let i = 0; i <= 13; i++) {
    const q = i / 13;
    const meia = 11 + 32 * q ** 1.4;
    const m = Math.round((meia * 2 * s) / (4.5 * u));
    for (let j = 0; j <= m; j++) {
      const k = (j / m) * 2 - 1;
      const [x, y] = em(q * 54 + Math.sqrt(1 - k * k) * 7 * q, k * meia);
      f.p(x, y, 1.35 * u, i > 11 ? 0 : 1, tom(f, i > 11 ? 0.95 : 0.2 + 0.62 * Math.exp(-(((k + 0.42) / 0.36) ** 2)) + q * 0.16));
    }
  }
  for (let i = 0; i < 14; i++) {
    const q = i / 13;
    const meia = (9 + 32 * q ** 1.4) * s;
    const [x, y] = em(q * 54, 0);
    tapa(y - meia * 0.6, y + meia * 0.6, (Y) => [x + (Y - y) * -1.2 - 7 * s, x + (Y - y) * -1.2 + 7 * s]);
  }
  const [lx, ly] = em(60, 0);
  f.luz(lx, ly, 46 * s, 0, (f.claro ? 0.1 : 0.5) * aceso);
  f.luz(lx + 20 * s, ly + 40 * s, 190 * s, 0, (f.claro ? 0.04 : 0.13) * aceso);
  /* o braço, em dois tempos, com a mola */
  const haste = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / (4.2 * u));
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    const [nx, ny] = [(-(y1 - y0) / l) * 3.2 * s, ((x1 - x0) / l) * 3.2 * s];
    for (let i = 0; i <= n; i++)
      for (const k of [-1, 1]) {
        const [x, y] = [mist(x0, x1, i / n) + nx * k, mist(y0, y1, i / n) + ny * k];
        if (!tapado(x, y)) f.p(x, y, 1.2 * u, 0, tom(f, k < 0 ? 0.85 : 0.4));
      }
  };
  haste(bx, by - 8 * s, cx, cy);
  haste(cx, cy, hx, hy);
  for (const [x, y, r] of [
    [cx, cy, 7],
    [hx, hy, 6],
  ])
    for (let i = 0; i < 22; i++) {
      const q = Math.sqrt((i + 0.5) / 22);
      f.p(x + Math.cos(i * GIRO) * q * r * s, y + Math.sin(i * GIRO) * q * r * s, 1.3 * u, 0, tom(f, 0.6 - Math.sin(i * GIRO) * q * 0.4));
    }
  for (let j = 0; j < 4; j++)
    for (let i = -8; i <= 8; i++)
      f.p(bx + i * 4.2 * s, by - j * 3.6 * s + Math.sqrt(1 - (i / 8.4) ** 2) * 5 * s, 1.3 * u, j === 3 ? 1 : 0, tom(f, 0.55 - i * 0.05 + j * 0.05));
  /* a poeira dentro do facho */
  if (aceso > 0.3)
    for (let i = 0; i < 90; i++) {
      const v = (acaso(i) + f.t * (0.012 + acaso(i + 4) * 0.012)) % 1;
      const larg = (acaso(i + 8) + acaso(i + 15) - 1) * (34 + v * 190);
      const x = mist(lx, f.lugar.x - 10 * u, v) + larg * s + Math.sin(f.t * 0.4 + i) * 6 * u;
      const y = mist(ly + 10 * s, f.chao - 40 * u, v);
      f.p(x, y, (0.7 + acaso(i + 2) * 0.7) * u, 0, Math.sin(v * Math.PI) * 0.42 * aceso);
    }
}

/** O reboco da parede: só se vê onde a luz bate. */
function reboco(f: Folha) {
  const { u } = f;
  const s = caber(f);
  const aceso = foco(f);
  const [bx] = peDaLuz(f);
  const [lx, ly] = [bx + 192 * s, f.topo + 83 * s];
  const passo = 9 * u;
  for (let y = f.topo + 8 * u, j = 0; y < mesa(f) - 4 * u; y += passo * 0.86, j++)
    for (let x = bx - 20 * u + ((j % 2) * passo) / 2; x < bx + 390 * s; x += passo) {
      const luz = Math.exp(-(((x - lx - 14 * s) / (112 * s)) ** 2) - ((y - ly - 34 * s) / (80 * s)) ** 2) * aceso;
      if (luz > 0.06 && !tapado(x, y)) f.p(x, y, (0.8 + luz * 0.5) * u, (j * 7 + Math.round(x / passo)) % 11 ? 0 : 1, luz * (f.claro ? 0.3 : 0.46));
    }
}

/* ── A janela: o mar, o farol, a chuva ── */
function janela(f: Folha) {
  const { u, w } = f;
  const cabe = estreita(f);
  const [x0, x1] = [cabe ? w * 0.36 : f.lugar.x - 82 * u, cabe ? w * 0.94 : f.lugar.x + Math.min(w * 0.315, 430 * u)].map((x) => x - f.olhar * 4 * u);
  const [y0, y1] = [f.topo + 8 * u, mesa(f) - 9 * u];
  const [chuva, luar, manha] = [hora(f, CHUVA), hora(f, LUAR), hora(f, MANHA)];
  const vidro = (x: number, y: number, m = 5) => x > x0 + m * u && x < x1 - m * u && y > y0 + m * u && y < y1 - 2 * u && !tapado(x, y);
  /* a esquadria */
  const [mx, my] = [[0, 1 / 3, 2 / 3, 1], mist(y0, y1, 0.4)];
  for (let y = y0; y <= y1; y += 4.7 * u)
    for (const q of mx)
      for (const d of [-2, 2]) {
        const x = mist(x0, x1, q) + d * u;
        if (!tapado(x, y)) f.p(x, y, 1.2 * u, 0, tom(f, (d < 0 ? 0.42 : 0.78) + varre(f, x) * 0.6 + manha * 0.2));
      }
  for (let x = x0; x <= x1; x += 4.7 * u)
    for (const [y, l] of [
      [y0 - 2 * u, 0.5],
      [y0 + 2 * u, 0.3],
      [my, 0.46],
      [my + 4 * u, 0.24],
      [y1, 0.62],
      [y1 + 4.4 * u, 0.42],
      [y1 + 8.8 * u, 0.24],
    ])
      if (!tapado(x, y)) f.p(x, y, 1.2 * u, 0, tom(f, l + varre(f, x) * 0.4));
  /* a chuva: gotas paradas que engordam e escorrem, deixando o rastro */
  if (chuva > 0.02)
    for (let i = 0; i < 74; i++) {
      const v = (f.t * (0.045 + acaso(i + 2) * 0.055) + acaso(i + 70)) % 1;
      const desce = v < 0.35 ? v * 0.1 : mist(0.035, 1, ((v - 0.35) / 0.65) ** 1.5);
      const y = mist(y0, y1, acaso(i + 50) * 0.45 + desce * 0.75);
      const x = mist(x0, x1, acaso(i + 90)) + Math.sin(y / (16 * u) + i) * 2.4 * u;
      for (let k = 0; k < 8; k++) {
        const Y = y - k * k * 0.8 * desce * u - k * 1.5 * u;
        if (vidro(x, Y)) f.p(x + Math.sin(k) * 0.5 * u, Y, (k ? 0.95 : 1.9) * u, i % 4 ? 0 : 1, chuva * (0.85 - k * 0.095));
      }
    }
  /* o farol, na ponta da pedra */
  const hz = mist(y0, y1, 0.63);
  const fx = mist(x0, x1, cabe ? 0.5 : 0.8);
  const pe = hz + 3 * u;
  const alto = (hz - y0) * 0.66;
  const a = feixe(f);
  const clarao = Math.max(0, Math.cos(a)) ** 30;
  const forcaFeixe = (1 - manha * 0.85) * (0.6 + chuva * 0.4);
  for (let y = 0; y < alto; y += 4.4 * u) {
    const q = y / alto;
    const m = mist(9.5, 5.5, q) * u;
    for (let k = -2; k <= 2; k++) if (vidro(fx + (k / 2) * m, pe - y)) f.p(fx + (k / 2) * m, pe - y, 1.2 * u, Math.floor(q * 5) % 2 ? 1 : 0, tom(f, 0.72 - k * 0.16));
  }
  const ly = pe - alto - 6 * u;
  for (let k = -2; k <= 2; k++) for (let j = 0; j < 3; j++) if (vidro(fx + k * 3.6 * u, ly - (j - 1) * 4 * u)) f.p(fx + k * 3.6 * u * (j === 2 ? 0.6 : 1), ly - (j - 1) * 4 * u, 1.4 * u, j === 1 ? 2 : 0, 0.95);
  f.luz(fx, ly, (26 + clarao * 60) * u, 2, (0.42 + clarao * 0.4) * forcaFeixe);
  /* o facho: abre para longe, some quando aponta para trás */
  const larg = Math.cos(a + Math.PI / 2);
  for (let i = 1; i < 46; i++)
    for (let j = -3; j <= 3; j++) {
      const d = i * 7.4 * u;
      const x = fx + larg * d;
      const y = ly + (j / 3) * (1.5 + i * 0.5) * u + d * 0.03;
      if (vidro(x, y)) f.p(x, y, 1.15 * u, 2, forcaFeixe * Math.abs(larg) ** 0.5 * (0.62 - Math.abs(j) * 0.13) * (1 - i / 46));
    }
  /* a pedra */
  for (let x = -52; x < 74; x += 5)
    for (let y = 0; y < 16; y += 4.6) {
      const h = 15 * Math.sqrt(Math.max(0, 1 - ((x - 8) / 62) ** 2)) + Math.sin(x * 0.4) * 2;
      if (y < h && vidro(fx + x * u, pe + (6 - y) * u)) f.p(fx + x * u, pe + (6 - y) * u, 1.15 * u, 0, tom(f, 0.16 + (y / 16) * 0.3));
    }
  /* a lua e o caminho dela no mar; de manhã é o sol */
  const lx = mist(x0, x1, cabe ? 0.2 : 0.42);
  const astro = Math.max(luar, manha);
  const la = mist(y0, hz, manha > luar ? 0.62 : 0.4);
  const R = 19 * u;
  if (astro > 0.03) {
    for (let i = 0; i < 86; i++) {
      const q = Math.sqrt((i + 0.5) / 86);
      const [X, Y] = [lx + Math.cos(i * GIRO) * q * R, la + Math.sin(i * GIRO) * q * R];
      if (vidro(X, Y)) f.p(X, Y, 1.35 * u, manha > luar ? 2 : 0, astro * (f.claro ? 0.3 + 0.6 * q ** 6 : 0.7 + 0.3 * q));
    }
    f.luz(lx, la, 96 * u, manha > luar ? 2 : 0, (f.claro ? 0.09 : 0.2) * astro);
  }
  /* o mar: ondas em fileiras, que apertam no horizonte */
  for (let j = 0; j < 11; j++) {
    const q = j / 10;
    const y = hz + (q ** 1.3 * (y1 - hz) + 1) ;
    for (let x = x0 + ((j % 2) * 3 + 3) * u; x < x1; x += (5.6 + q) * u) {
      const Y = y + Math.sin(x / (24 * u) + f.t * (0.9 + q * 0.4) + j * 1.7) * (0.6 + q * 2.4) * (1 + chuva * 0.6) * u;
      if (!vidro(x, Y)) continue;
      const crista = 0.5 + 0.5 * Math.sin(x / (24 * u) + f.t * (0.9 + q * 0.4) + j * 1.7 + 1.2);
      const caminho = astro * Math.exp(-(((x - lx) / ((9 + q * 26) * u)) ** 2)) * (0.4 + 0.6 * Math.sin(x * 0.4 + f.t * 2 + j * 3) ** 2);
      const daLuz = Math.exp(-(((x - fx) / (16 * u)) ** 2)) * 0.4 * forcaFeixe;
      f.p(x, Y, (0.85 + crista * 0.35 + caminho * 0.4) * u, caminho > 0.4 ? (manha > luar ? 2 : 0) : crista > 0.8 ? 0 : 1, tom(f, 0.12 + crista * 0.34 + caminho + daLuz) * (f.claro ? 0.6 : 0.9));
    }
  }
  /* o céu: nuvem baixa que anda, estrela quando limpa */
  for (let i = 0; i < 150; i++) {
    const x = x0 + ((acaso(i) * (x1 - x0) + f.t * (2 + (i % 3)) * u) % (x1 - x0));
    const faixa = i % 5;
    const y = mist(y0, hz, 0.1 + faixa * 0.16) + (acaso(i + 40) - 0.5) * 13 * u + Math.sin(x / (50 * u) + faixa) * 5 * u;
    if (vidro(x, y)) f.p(x, y, 1.05 * u, faixa % 2 ? 1 : 0, (0.16 + chuva * 0.2 + manha * 0.14) * (0.5 + acaso(i + 9)));
  }
  if (luar > 0.03)
    for (let i = 0; i < 34; i++) {
      const [x, y] = [mist(x0, x1, acaso(i + 120)), mist(y0, hz, acaso(i + 150) * 0.85)];
      if (vidro(x, y)) f.p(x, y, (0.7 + acaso(i) * 0.9) * u, 0, luar * (0.4 + 0.4 * Math.sin(f.t * 0.7 + i * 2)));
    }
}

/** A cortina: pregas que o vento da janela enche, e que a troca de tela sacode. */
function cortina(f: Folha) {
  if (estreita(f)) return;
  const { u, w } = f;
  const x0 = f.lugar.x + Math.min(w * 0.322, 440 * u) - f.olhar * 5 * u;
  const [y0, y1] = [f.topo, mesa(f) + 2 * u];
  const pregas = 6;
  const passo = 5.8 * u;
  const n = Math.round(Math.min(w * 0.15, 200 * u) / passo);
  const chuva = hora(f, CHUVA);
  for (let i = 0; i <= n; i++) {
    const q = i / n;
    const dobra = Math.sin(q * pregas * TAU);
    for (let y = y0; y < y1; y += 5.7 * u) {
      const v = (y - y0) / (y1 - y0);
      const enche = (Math.sin(f.t * 0.55 + v * 2.4 - q * 2) * (5 + chuva * 5) + Math.sin(f.troca * Math.PI) * 26 + f.eco(0.3 + v * 0.4) * 12 * Math.sin(f.t * 3 - v * 4)) * v * v * (1 - q * 0.7);
      const X = x0 + i * passo + dobra * 4.6 * u - enche * u;
      if (tapado(X, y)) continue;
      const luz = 0.07 + 0.85 * Math.max(0, Math.cos(q * pregas * TAU + v * 0.5 + enche * 0.04)) ** 1.6 * (0.55 + 0.45 * v) + varre(f, X) * 0.9 + (1 - q) * 0.2 + hora(f, MANHA) * 0.2 * (1 - q);
      f.p(X, y, (1.05 + luz * 0.3) * u, i % 9 === 0 ? 2 : 0, tom(f, luz) * (f.claro ? 0.6 : 0.95));
    }
  }
}

/** Muito perto, fora de foco: a quina de um livro de um lado, um lápis e papéis do outro. */
function perto(f: Folha) {
  const { u, w } = f;
  const anda = -f.olhar * 28 * u;
  const forca = f.claro ? 0.15 : 0.11;
  for (let j = 0; j < 6; j++)
    for (let i = 0; i < 8 - j * 0.8; i++) f.luz(anda + (-24 + i * 17 + j * 6) * u, f.chao + (70 - j * 15 - i * 2.2) * u, 17 * u, j === 5 ? 1 : 0, forca * (j === 5 ? 1.4 : 0.75));
  for (let i = 0; i < 15; i++) f.luz(w + anda - (12 + i * 11) * u, f.chao + (-26 + i * 6.6) * u, (i > 12 ? 9 : 13) * u, i > 12 ? 0 : i < 2 ? 2 : 1, forca * 1.5);
}

/** O último ponto pedido, em fração do objeto: quem viaja precisa saber a que altura ele está. */
const agora = { x: 0, y: 0, l: 1 };

const cena: CenaViva = {
  chao(f) {
    limpa(f);
    const F = folha(f);
    const p = pagina(f);
    cartaNoAr(f);
    pena(f, F, p);
    vidro(f, p);
    cartas(f, p);
    escrita(f, F, p);
    borrao(f, F, p);
    papelEMesa(f, F, p);
  },
  lugar(f) {
    luminaria(f);
    escaninhos(f);
    cortina(f);
    janela(f);
    reboco(f);
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'palavra:24', tamanho: 0.7, solto: true } /* a carta lacrada, pronta para ir */,
    vazio: { gravura: 'palavra:458', tamanho: 0.98 } /* a caneta à espera */,
    ouvir: { gravura: 'palavra:678', solto: true } /* o pombo que traz notícia */,
    ler: { gravura: 'palavra:5', tamanho: 0.96 },
    jogar: { gravura: 'palavra:761', tamanho: 1.04 } /* o cavalo do xadrez */,
  },
  pe: (f) => f.chao + 38 * f.u,
  /* sai das linhas escritas */
  materia: (f, a, b) => {
    const [x, y] = naFolha(folha(f), a * 1.7 - 0.85, 0.235 + Math.floor(b * 4) * 0.2);
    return [x, y];
  },
  tempos: [2.3, 1.2],
  /**
   * A tinta corre pela fibra: primeiro deitada na folha, em fios que se dividem, até embaixo de onde vai ficar; daí sobe por
   * capilaridade. Ao sair, escorre de volta e se abre em mancha, que o papel bebe.
   */
  viaja(f, g, mx, my, e, s) {
    const { u } = f;
    if (f.indo > 0) {
      const corre = liso(e / 0.5);
      const sobe = liso((e - 0.34) / 0.66);
      const fio = Math.round(g.x / (9 * u)) * 9 * u; /* os fios por onde ela sobe */
      const x = mist(mist(mx, fio, corre), g.x, liso((e - 0.7) / 0.3));
      const desvia = Math.sin(e * 16 + Math.floor(s * 9) * 2) * 6 * (1 - corre);
      g.x = x + Math.sin(g.y * 0.09 + s * 5) * 3.4 * u * (1 - sobe);
      g.y = mist(my + desvia * u, g.y, sobe);
      if (g.cor === 0 && e < 0.7) g.cor = 1;
      return;
    }
    const v = 1 - e;
    const { x, l } = agora;
    const chao = f.chao + (s - 0.4) * 58 * u;
    const cai = liso(v * 1.7);
    const abre = liso((v - 0.42) / 0.58);
    g.y = mist(g.y, chao, cai);
    g.x += Math.sin(g.y * 0.08 + s * 6) * 5 * u * cai * (1 - abre) + abre * (x * l * 0.9 + (s - 0.5) * 210 * u);
    g.cor = v > 0.25 ? 1 : g.cor;
    g.a *= 1 - abre * 0.7;
  },
  mexe(f, g: Grao, x, y, s, l) {
    agora.x = x;
    agora.y = y;
    agora.l = l;
    /* traço de bico de pena: o miolo é hachura, e a hachura anda devagar, como quem ainda está desenhando */
    const risca = 0.5 + 0.5 * Math.sin(((x + y) * l) / (3.1 * f.u) + f.t * 0.5);
    if (g.a < 0.8) {
      g.a *= 0.84 + 0.36 * risca;
      g.r *= 0.88 + 0.24 * risca;
    }
    /* a folha respira por baixo dele, e o som o faz tremer como treme a linha */
    g.x += (Math.sin(f.t * 0.7 + y * 3) * 1.2 + f.eco((0.5 - y) * 0.5) * Math.sin(y * 26 - f.t * 9) * 7) * f.u;
    g.y += Math.sin(f.t * 0.7) * 1.4 * f.u;
    /* o farol passa por ele também */
    const v = varre(f, g.x) * 1.4;
    g.a = Math.min(1, g.a + v * 0.5);
    g.r *= 1 + v * 0.25;
    /* e a tinta ainda molhada: uma gota ou outra escorre um pouco e seca */
    if (s > 0.988) {
      const k = (f.t * 0.09 + s * 311) % 1;
      g.y += k * k * 24 * f.u;
      g.cor = 1;
      g.a *= 1 - k * k;
    }
  },
};
export default cena;
