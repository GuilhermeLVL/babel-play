import { acaso, lim, liso, mist } from '../contas';
import type { CenaViva, Cor, Folha } from '../tipos';

/**
 * VERCEL: uma planície geométrica à noite. O chão é feito de placas iguais, que sobem e descem devagar, como quem respira; em cima dele,
 * uns poucos monólitos lisos, e atrás de tudo um horizonte nítido. Quem dá vida ao lugar são as linhas de luz: retas e depressa, elas
 * correm pelas juntas das placas, acendem o que encontram, sobem pela face do monólito e somem no alto. O som levanta as placas em onda,
 * do meio para longe. O que o app mostra é montado por uma varredura reta, de baixo para cima.
 *
 * A noite anda, devagar: a planície que respira, a maré dos monólitos, que trocam de altura, e a luz que nasce atrás do horizonte. De
 * vez em quando uma varredura vem do fundo e ergue as placas, fila por fila; e um ponto de luz atravessa o céu em linha reta.
 */
/** Quanto vale agora cada hora da noite (0 a 1): um minuto cada, com a passagem macia. */
const hora = (f: Folha, k: number) => {
  const d = Math.abs(((((f.t / 60 + 0.2 - k) % 3) + 3) % 3) - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const MARE = 1;
const ALVORADA = 2;
const estreita = (f: Folha) => f.w < 700 * f.u;

/* ── A planície, em metros: X para a direita, Y para cima, Z para o fundo ──────────────────────────────────────────────── */
const OLHO = 1.75;
const PALCO = 5;
const ULTIMA = 25;
interface Plano {
  x: number;
  y: number;
  F: number;
  /** Quanto a câmera deslizou com o olhar. */
  d: number;
}
const plano = (f: Folha): Plano => {
  const F = 430 * f.u * Math.min(1.35, (f.chao - f.topo + 20 * f.u) / (250 * f.u)) * (estreita(f) ? 0.78 : 1);
  return { F, x: f.lugar.x, y: f.chao + 40 * f.u - (OLHO * F) / PALCO, d: f.olhar * 0.1 };
};
let ex = 0;
let ey = 0;
function ve(P: Plano, X: number, Y: number, Z: number) {
  const s = P.F / Z;
  ex = P.x + (X - P.d) * s;
  ey = P.y - (Y - OLHO) * s;
  return s;
}

/* ── Os monólitos: onde estão, a largura, o fundo e o alto ── */
interface Monolito {
  X: number;
  Z: number;
  l: number;
  p: number;
  h: number;
}
const MONOLITOS: readonly Monolito[] = [
  { X: 4, Z: 6, l: 1, p: 1, h: 3.4 },
  { X: -7, Z: 8, l: 2, p: 1, h: 2.3 },
  { X: -5, Z: 11, l: 1, p: 1, h: 5.2 },
  { X: 13, Z: 13, l: 2, p: 2, h: 5.2 },
  { X: 3, Z: 17, l: 2, p: 1, h: 3.6 },
];
const NO_CELULAR: readonly Monolito[] = [
  { X: -3, Z: 9, l: 1, p: 1, h: 4.6 },
  { X: 2, Z: 11, l: 2, p: 1, h: 5.4 },
  { X: -5, Z: 16, l: 2, p: 1, h: 6 },
];
const todos = (f: Folha) => (estreita(f) ? NO_CELULAR : MONOLITOS);
/** A maré: cada um sobe e desce no seu tempo, sem nunca sumir. */
const altoDe = (f: Folha, m: Monolito, i: number) =>
  m.h * (1 + hora(f, MARE) * 0.42 * Math.sin(f.t * 0.16 + i * 2.1)) * (1 - 0.1 * Math.sin(f.troca * Math.PI));

/** As caixas na tela, da mais perto para a mais longe: o que está atrás delas não se vê. */
const CAIXA = 5;
const caixas = new Float32Array(8 * CAIXA);
let quantas = 0;
function encaixar(f: Folha, P: Plano) {
  quantas = 0;
  todos(f).forEach((m, i) => {
    const h = altoDe(f, m, i);
    ve(P, m.X, h, m.Z);
    const [x0, y0] = [ex, ey];
    ve(P, m.X + m.l, 0, m.Z);
    const o = quantas++ * CAIXA;
    caixas[o] = x0;
    caixas[o + 1] = ex;
    caixas[o + 2] = y0;
    caixas[o + 3] = ey;
    caixas[o + 4] = m.Z;
  });
}
const tapado = (x: number, y: number, Z: number) => {
  for (let o = 0; o < quantas * CAIXA; o += CAIXA)
    if (Z > caixas[o + 4] + 0.02 && x > caixas[o] && x < caixas[o + 1] && y > caixas[o + 2] && y < caixas[o + 3])
      return true;
  return false;
};

/* ── As linhas de luz ── */
/** 0 = atravessa a planície de lado; 1 = vai para o fundo e sobe num monólito. */
const LINHAS = 5;
const RASTRO = 5.5;
interface Linha {
  tipo: 0 | 1;
  /** A junta por onde corre: Z, se atravessa; X, se vai para o fundo. */
  junta: number;
  /** A ponta, em metros ao longo do caminho. */
  onde: number;
  sentido: 1 | -1;
  alvo: number;
  cor: Cor;
  forca: number;
}
const linhas: Linha[] = Array.from({ length: LINHAS }, () => ({
  tipo: 0,
  junta: 0,
  onde: -99,
  sentido: 1,
  alvo: 0,
  cor: 0,
  forca: 0,
}));
function correr(f: Folha) {
  const m = todos(f);
  for (let i = 0; i < LINHAS; i++) {
    const L = linhas[i];
    const volta = 4.6 + i * 0.7;
    const v = f.t / volta + [0.75, 0.9, 0.12, 0.45, 0.2][i];
    const n = Math.floor(v);
    const q = (v - n) * volta;
    const s = acaso(n * 7 + i * 31);
    L.tipo = i % 2 ? 1 : 0;
    L.sentido = s > 0.5 ? 1 : -1;
    L.cor = i === 1 || i === 4 ? 2 : 0;
    L.alvo = Math.floor(s * m.length * 0.999);
    if (L.tipo) {
      L.junta = m[L.alvo].X + m[L.alvo].l / 2;
      L.onde = 2.6 + (q / volta) * (m[L.alvo].Z + m[L.alvo].h + RASTRO);
    } else {
      /* perto ou longe, ela leva o mesmo tempo para cruzar a janela */
      L.junta = 5 + Math.floor(acaso(n * 13 + i * 5) * 7);
      const meia = (f.w * 0.5 * L.junta) / plano(f).F;
      L.onde = -meia + (q / volta) * (meia * 2 + RASTRO);
    }
    L.forca = 1;
  }
}
/** Quanto de luz chega das linhas a um ponto do chão. */
let corDaLuz: Cor = 0;
function clarao(X: number, Z: number) {
  let soma = 0;
  let maior = 0.05;
  corDaLuz = 0;
  for (const L of linhas) {
    const [longe, perto] = L.tipo ? [L.onde - Z, X - L.junta] : [L.onde - X * L.sentido, Z - L.junta];
    if (longe < -1.2 || longe > RASTRO || perto > 2.4 || perto < -2.4) continue;
    if (L.tipo && Z > todosZ[L.alvo]) continue;
    const b = Math.exp(-perto * perto * 1.7) * (longe < 0 ? 1 + longe / 1.2 : 1 - longe / RASTRO) ** 1.4;
    soma += b;
    if (b > maior) {
      maior = b;
      corDaLuz = L.cor;
    }
  }
  return soma;
}
const todosZ = new Float32Array(8);

/* ── O chão ── */
/** A varredura que vem do horizonte: em que Z ela está (fora de 2 a 25, não há varredura). */
const VARRE = 24;
const varredura = (f: Folha) => {
  const v = ((f.t + 13) % VARRE) / 4.2;
  return v < 1 ? ULTIMA - v * (ULTIMA - 1.5) : -9;
};
function placa(f: Folha, i: number, j: number, onda: number) {
  const [X, Z] = [i + 0.5, j + 0.5];
  const r = Math.sqrt(X * X + (Z - 7) ** 2);
  const calma =
    Math.sin(X * 0.33 + f.t * 0.42) * Math.sin(Z * 0.41 - f.t * 0.33) * 0.085 + 0.05 * Math.sin(r * 0.6 - f.t * 0.7);
  const som = f.eco(Math.min(2.6, r * 0.12));
  const pulo = som > 0.004 ? som * (0.22 + 0.5 * acaso(i * 17 + j * 5) * Math.abs(Math.sin(f.t * 5 - r * 0.9))) : 0;
  const d = Z - onda;
  return calma + pulo + (d > -1.6 && d < 1.6 ? 0.34 * Math.cos((d / 1.6) * 1.571) ** 2 : 0);
}
function chaoDePlacas(f: Folha, P: Plano) {
  const { u, w } = f;
  const onda = varredura(f);
  const alvorada = hora(f, ALVORADA);
  const vao = 0.045;
  const fino = f.claro ? 1.12 : 1;
  for (let j = 3; j < ULTIMA; j++) {
    const s = P.F / (j + 0.5);
    const meia = (w * 0.5) / s + 1;
    const nevoa = 1 - liso((j - 9) / 17) * 0.62;
    /* perto, a placa é um retângulo de pontos; longe, só a beira da frente dela */
    const passo = Math.max(5.6 * u, 6.6 * u - j * 0.05 * u);
    for (let i = Math.floor(-meia + P.d); i <= meia + P.d; i++) {
      const h = placa(f, i, j, onda);
      const b = clarao(i + 0.5, j + 0.5);
      const cor: Cor = b > 0.12 ? corDaLuz : alvorada > 0.5 && j > 13 ? 2 : 0;
      const d = Math.abs(j + 0.5 - onda);
      const erguida = lim(h * 1.9 + 0.12) + (d < 1.6 ? (1 - d / 1.6) * 0.5 : 0);
      const contraluz = alvorada * lim((j - 4) / 16) * 0.35;
      const base = (0.29 + erguida * 0.46 + contraluz) * nevoa;
      const [x0, x1] = [i + vao, i + 1 - vao];
      const risca = (ax: number, az: number, bx: number, bz: number, forca: number) => {
        const sa = ve(P, ax, h, az);
        const [xa, ya] = [ex, ey];
        ve(P, bx, h, bz);
        const n = Math.max(1, Math.round(Math.max(Math.abs(ex - xa), Math.abs(ey - ya) * 1.4) / passo));
        const [dx, dy] = [(ex - xa) / n, (ey - ya) / n];
        for (let k = 0; k < n; k++) {
          const [x, y] = [xa + dx * k, ya + dy * k];
          if (tapado(x, y, az)) continue;
          const canto = k === 0 ? 0.3 : 0;
          f.p(
            x,
            y,
            (0.72 + canto + b * 0.75 + sa * 0.0022) * u * fino,
            cor,
            lim((base + canto * nevoa) * forca + b * 0.85),
          );
        }
      };
      risca(x0, j + vao, x1, j + vao, 1);
      if (j < 17) risca(x0, j + 1 - vao, x0, j + vao, 0.72);
      if (j < 9) {
        risca(x1, j + 1 - vao, x1, j + vao, 0.5);
        risca(x0, j + 1 - vao, x1, j + 1 - vao, 0.5);
      }
      /* a luz deita no tampo da placa */
      if (b > 0.16 && j < 14) {
        const m = j < 8 ? 4 : 2;
        for (let p = 1; p <= m; p++)
          for (let q = 1; q <= m; q++) {
            ve(P, mist(x0, x1, p / (m + 1)), h, mist(j + vao, j + 1 - vao, q / (m + 1)));
            if (!tapado(ex, ey, j + 0.5)) f.p(ex, ey, 0.95 * u, cor, b * 0.62);
          }
      }
    }
  }
}

/** As pontas das linhas: um traço contínuo, que afina para trás, com um clarão na frente. */
function riscos(f: Folha, P: Plano) {
  const { u } = f;
  const m = todos(f);
  for (const L of linhas) {
    const alvo = m[L.alvo];
    const alto = altoDe(f, alvo, L.alvo);
    const em = (d: number) => {
      if (!L.tipo) {
        ve(P, d * L.sentido, 0.03, L.junta);
        return !tapado(ex, ey, L.junta);
      }
      if (d < alvo.Z) {
        if (d < 2.6) return false;
        ve(P, L.junta, 0.03, d);
        return !tapado(ex, ey, d);
      }
      /* bateu: sobe pela face, e no alto acaba */
      const y = d - alvo.Z;
      if (y > alto) return false;
      ve(P, L.junta, y, alvo.Z);
      return !tapado(ex, ey, alvo.Z);
    };
    let antes = NaN;
    let cima = NaN;
    for (let k = 0; k < 150; k++) {
      const q = k / 149;
      if (!em(L.onde - q * RASTRO)) continue;
      if (Math.abs(ex - antes) + Math.abs(ey - cima) < 2.6 * u) continue;
      antes = ex;
      cima = ey;
      const b = (1 - q) ** 1.5;
      f.p(ex, ey, (0.9 + b * 1.35) * u, q < 0.12 ? 0 : L.cor, lim(0.12 + b));
    }
    if (em(L.onde)) {
      f.luz(ex, ey, 44 * u, L.cor, f.claro ? 0.16 : 0.42);
      f.luz(ex, ey, 13 * u, 0, f.claro ? 0.2 : 0.7);
    }
  }
}

/** Os monólitos: a face lisa numa retícula fina, o lado mais escuro, e a aresta que pega a luz. */
function erguidos(f: Folha, P: Plano) {
  const { u } = f;
  const alvorada = hora(f, ALVORADA);
  todos(f).forEach((m, i) => {
    const h = altoDe(f, m, i);
    const s = P.F / m.Z;
    const longe = 1 - lim((m.Z - 6) / 22) * 0.55;
    /* a linha que sobe por ele agora, e o brilho que ela deixa */
    let sobe = -9;
    let quem: Cor = 0;
    for (const L of linhas)
      if (L.tipo && L.alvo === i && L.onde > m.Z - 1 && L.onde - m.Z < h + RASTRO) {
        sobe = L.onde - m.Z;
        quem = L.cor;
      }
    let passa = 0;
    let lado = 0;
    for (const L of linhas)
      if (!L.tipo && L.junta <= m.Z && L.junta > m.Z - 3) {
        const x = L.onde * L.sentido;
        const b = Math.exp(-(((x - m.X - m.l / 2) / 2) ** 2)) * (1 - (m.Z - L.junta) / 3.5);
        if (b > passa) {
          passa = b;
          lado = x;
        }
      }
    const passo = Math.max(5.2, 6.6 - m.Z * 0.05) * u;
    const colunas = Math.max(2, Math.round((m.l * s) / passo));
    const fileiras = Math.max(3, Math.round((h * s) / (passo * 0.9)));
    const luzEm = (X: number, Y: number) => {
      const daQueSobe =
        sobe > -2
          ? Math.exp(-(((X - m.X - m.l / 2) / 0.42) ** 2)) *
            (Y < sobe ? lim(1 - (sobe - Y) / RASTRO) : Math.exp(-((Y - sobe) ** 2) * 5))
          : 0;
      const daQuePassa = passa > 0.02 ? passa * Math.exp(-Y * 0.95 - ((X - lado) / 1.6) ** 2) : 0;
      return daQueSobe * 0.7 + daQuePassa;
    };
    for (let j = 0; j <= fileiras; j++) {
      const Y = (j / fileiras) * h;
      for (let k = 0; k <= colunas; k++) {
        const X = m.X + (k / colunas) * m.l;
        ve(P, X, Y, m.Z);
        if (tapado(ex, ey, m.Z)) continue;
        const aresta = k === 0 || k === colunas || j === fileiras;
        const b = luzEm(X, Y);
        /* lisa, a face só tem um degradê: mais clara no alto, onde vê o céu */
        const liso_ = 0.09 + 0.27 * (Y / h) ** 2 * (1 - alvorada * 0.6);
        const t = aresta ? 0.66 + alvorada * 0.3 + b * 0.5 : liso_ + b * 0.8;
        f.p(
          ex,
          ey,
          (aresta ? 1.25 : 0.82 + b * 0.7) * u,
          b > 0.2 ? quem : alvorada > 0.55 && aresta ? 2 : 0,
          lim(t * longe * (f.claro ? 1.25 : 1)),
        );
      }
    }
    /* o lado que se vê: o que dá para o meio */
    const meio = m.X + m.l < P.d ? m.X + m.l : m.X > P.d ? m.X : NaN;
    if (!Number.isNaN(meio)) {
      const n = Math.max(1, Math.round(Math.abs((meio - P.d) * (s - P.F / (m.Z + m.p))) / (passo * 0.92)));
      for (let k = 1; k <= n; k++) {
        const Z = 1 / mist(1 / m.Z, 1 / (m.Z + m.p), k / n);
        for (let j = 0; j <= fileiras; j++) {
          const Y = (j / fileiras) * h;
          ve(P, meio, Y, Z);
          if (tapado(ex, ey, Z)) continue;
          const aresta = k === n || j === fileiras;
          const b = luzEm(meio, Y) * 0.7;
          f.p(
            ex,
            ey,
            (aresta ? 1.05 : 0.95) * u,
            alvorada > 0.55 ? 2 : 0,
            lim(((aresta ? 0.56 : 0.34) + alvorada * 0.24 + b) * longe),
          );
        }
      }
    }
    /* o chão é polido: guarda um resto dele de cabeça para baixo */
    const fundo = Math.min(h, 1.5);
    const R = Math.round((fundo * s) / (passo * 1.15));
    for (let j = 1; j <= R; j++)
      for (let k = 0; k <= colunas; k++) {
        const Y = (j / R) * fundo;
        ve(P, m.X + (k / colunas) * m.l, -Y, m.Z);
        if (tapado(ex, ey, m.Z - 0.1)) continue;
        const aresta = k === 0 || k === colunas;
        const b = luzEm(m.X + (k / colunas) * m.l, Y);
        f.p(ex, ey, 0.85 * u, b > 0.2 ? quem : 0, (1 - j / R) * ((aresta ? 0.42 : 0.11) + b * 0.45) * longe);
      }
  });
}

/** O horizonte: um fio nítido, com a luz que ainda não nasceu por trás; e o céu quase vazio. */
function horizonte(f: Folha, P: Plano) {
  const { u, w } = f;
  const alvorada = hora(f, ALVORADA);
  const y = P.y + (OLHO * P.F) / (ULTIMA + 4);
  const cx = P.x - P.d * 12 * u;
  const respira = 0.86 + 0.14 * Math.sin(f.t * 0.3);
  f.luz(cx, y, 330 * u, 2, (f.claro ? 0.12 : 0.2) * (0.5 + alvorada) * respira);
  f.luz(cx, y, 130 * u, 0, (f.claro ? 0.05 : 0.13) * (0.4 + alvorada) * respira);
  for (let x = -3; x < w + 3; x += 3.9 * u) {
    if (tapado(x, y, ULTIMA + 4)) continue;
    const q = Math.abs(x - cx) / (w * 0.5);
    const b = Math.exp(-q * q * 3.4);
    const som = f.eco(q * 1.6) * 0.5;
    f.p(x, y, (0.85 + b * 0.75 + som) * u, 0, lim(0.24 + b * 0.76 + som));
    /* acima dele, camadas de ar cada vez mais ralas */
    for (let k = 1; k < 9; k++) {
      if (Math.round(x / (3.9 * u)) % (2 + (k >> 1)) !== (k >> 1) % 2) continue;
      const Y = y - (k * 6.2 + k * k * 0.75) * u;
      const t = Math.exp(-k * 0.42) * b * (0.34 + alvorada * 0.66) * respira;
      if (t > 0.03 && !tapado(x, Y, ULTIMA + 4)) f.p(x, Y, (1.15 - k * 0.05) * u, 2, t);
    }
  }
  for (let i = 0; i < 74; i++) {
    const x = (((acaso(i + 5) * w - P.d * 6 * u) % w) + w) % w;
    const Y = mist(f.topo, y - 34 * u, acaso(i + 90));
    if (tapado(x, Y, 99)) continue;
    const b = 0.22 + 0.5 * Math.max(0, Math.sin(f.t * (0.3 + acaso(i) * 0.4) + i * 2)) ** 3;
    f.p(x, Y, (0.65 + acaso(i + 40) ** 3 * 0.8) * u, 0, b * (1 - alvorada * 0.5));
  }
  /* um ponto de luz que cruza o céu, sem curva */
  const v = ((f.t + 17) % 33) / 9;
  if (v < 1)
    for (let k = 0; k < 46; k++) {
      const q = v - k * 0.0042;
      if (q < 0) break;
      const [x, Y] = [mist(-20 * u, w + 60 * u, q), mist(f.topo + 92 * u, f.topo + 22 * u, q)];
      if (!tapado(x, Y, 99)) f.p(x, Y, (k ? 0.95 : 2) * u, k ? 2 : 0, (1 - k / 46) ** 1.6 * 0.9);
    }
}

/** Muito perto, fora de foco: a quina de dois monólitos, um de cada lado de quem olha. */
function perto(f: Folha) {
  const { u, w } = f;
  const anda = -f.olhar * 28 * u;
  for (const lado of [0, 1])
    for (let i = 0; i < 9; i++) {
      const y = mist(f.topo + (lado ? 60 : 6) * u, f.chao + 50 * u, i / 8);
      f.luz((lado ? w + 6 * u : -6 * u) + anda, y, 34 * u, lado ? 2 : 0, f.claro ? 0.09 : 0.11);
    }
}

/* ── O objeto: varrido em linhas retas ── */
/** O andamento de verdade (0 a 1): o contrário da passagem macia. */
const andamento = (f: Folha) => 0.5 - Math.sin(Math.asin(1 - 2 * lim(f.ocupado)) / 3);
/** A que altura a varredura está (0 = pé, 1 = alto). */
const altura = (f: Folha) => mist(-0.12, 1.12, liso(lim((andamento(f) - 0.08) / 0.84)));
function regua(f: Folha) {
  if (f.ocupado < 0.01 || f.ocupado > 0.99) return;
  const { u } = f;
  const pe = f.chao + 40 * u;
  const alto = Math.min((pe - f.topo - 6 * u) * 0.96, Math.max(f.lugar.h, 230 * u));
  const v = altura(f);
  const y = pe - v * alto;
  const forca = lim(v * 8 + 1) * lim((1.12 - v) * 9);
  const meia = Math.min(f.w * 0.42, 330 * u);
  for (let x = -meia; x <= meia; x += 3.4 * u) {
    const q = Math.abs(x) / meia;
    f.p(f.lugar.x + x, y, (1.55 - q * 0.7) * u, q > 0.45 ? 2 : 0, (1 - q) ** 0.8 * forca);
  }
  f.luz(f.lugar.x, y, 150 * u, 2, (f.claro ? 0.1 : 0.2) * forca);
}

const cena: CenaViva = {
  chao(f) {
    const P = plano(f);
    todos(f).forEach((m, i) => (todosZ[i] = m.Z));
    encaixar(f, P);
    correr(f);
    chaoDePlacas(f, P);
  },
  lugar(f) {
    const P = plano(f);
    horizonte(f, P);
    erguidos(f, P);
    riscos(f, P);
    regua(f);
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'palavra:415', solto: true, tamanho: 0.98 } /* o avião: já decolou */,
    vazio: { gravura: 'palavra:23', tamanho: 1.02 } /* a porta entreaberta, no meio do nada */,
    ouvir: { gravura: 'palavra:902', solto: true, tamanho: 0.98 } /* o satélite à escuta */,
    ler: { gravura: 'palavra:733', tamanho: 0.96 } /* a bússola */,
    jogar: { gravura: 'palavra:623', tamanho: 0.92 } /* os dados */,
  },
  pe: (f) => f.chao + 40 * f.u,
  /* vem das juntas do chão */
  materia: (f, a, b) => [f.lugar.x + (Math.round(a * 14) - 7) * 60 * f.u, f.chao + b * 30 * f.u],
  tempos: [1.9, 1],
  /* o desenho é todo da varredura (`mexe`): aqui a bolinha só fica onde está */
  viaja() {},
  mexe(f, g, x, y, s, l) {
    /* linhas de varredura: uma cheia, uma fina */
    const fila = Math.round(((0.5 - y) * l) / (3.4 * f.u));
    const cheia = g.a > 0.7;
    g.r *= (fila % 2 ? 0.86 : 1.08) * (cheia ? 1 : 0.92);
    g.a = lim((cheia ? 0.94 : 0.5) * (0.82 + 0.18 * (0.5 - y)));
    if (g.cor === 1) g.cor = 2;
    const daqui = 0.5 - y;
    if (f.ocupado > 0.996) {
      /* pousado, uma linha de luz o percorre de tempos em tempos, e o som desloca as filas */
      const passa = Math.exp(-(((daqui + 0.3 - ((f.t * 0.36) % 3.1)) / 0.028) ** 2));
      g.a = lim(g.a + passa * 0.5);
      g.r *= 1 + passa * 0.35;
      const som = f.eco(Math.abs(daqui - 0.5) * 0.8);
      g.x += (fila % 2 ? 1 : -1) * som * 9 * f.u * Math.sin(f.t * 8 + fila * 0.7);
      return;
    }
    const v = altura(f) - daqui;
    if (f.indo > 0) {
      /* a fila entra de lado, reta, uma de cada lado, e trava no lugar quando a linha passa */
      const falta = 1 - lim((v + 0.16) / 0.2);
      if (falta >= 1) g.a = 0;
      g.x += (fila % 2 ? 1 : -1) * falta * falta * (230 + s * 60) * f.u;
      g.a *= 1 - falta * 0.8;
      const trava = Math.exp(-((v / 0.045) ** 2));
      g.a = lim(g.a + trava * 0.5);
      g.r *= 1 + trava * 0.3;
      if (falta > 0.25) g.cor = 2;
      return;
    }
    /* e sai do mesmo jeito, de cima para baixo: cada fila vira um risco e corre para fora */
    if (v < 0) {
      const foi = lim(-v / 0.3);
      g.x += (fila % 2 ? 1 : -1) * foi * foi * (380 + Math.abs(x) * 200) * f.u;
      g.r *= 1 - foi * 0.4;
      g.a *= (1 - foi) ** 1.2;
      g.cor = 2;
    }
  },
};
export default cena;
