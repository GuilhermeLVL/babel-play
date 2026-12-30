import { acaso, GIRO, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha } from '../tipos';

/**
 * CINEMA: a sala, vista da plateia, em seis planos: o ombro desfocado de quem está ao lado, três fileiras com gente (só o vulto da
 * cabeça), a cortina de veludo, e a tela com o mundo dentro. Tudo se comunica pela LUZ DA TELA: o filme clareia e escurece, e com ele a
 * beira de cada poltrona, de cada cabeça e de cada prega. O programa passa devagar: a contagem, um trem no viaduto, um cavalo a
 * galope, um barco de noite; no intervalo a cortina fecha e as arandelas acendem. O som é a trilha: corre pela linha da contagem,
 * engrossa a fumaça do trem, levanta a poeira do cavalo e o mar do barco. Tudo o que o app tem a dizer passa NA TELA.
 */

const moldes = new Map<string, Float32Array>();
function molde(chave: string, faz: () => number[]) {
  let m = moldes.get(chave);
  if (!m) {
    if (moldes.size > 60) moldes.clear();
    moldes.set(chave, (m = Float32Array.from(faz())));
  }
  return m;
}

const quadro = (f: Folha) => {
  const alto = f.chao - f.topo - 46 * f.u;
  const largo = Math.min(alto * 2.15, f.w * 0.66);
  return { x: f.lugar.x, y: f.topo + 14 * f.u + alto / 2, w: largo, h: alto };
};

/** A distância, sem o preço de `Math.hypot`: aqui ela é pedida cem mil vezes por quadro. */
const dist = (x: number, y: number) => Math.sqrt(x * x + y * y);

/** A troca de tela, sem tranco: sobe do zero, passa e volta ao zero. */
const golpe = (f: Folha) => Math.sin(Math.PI * f.troca);

/* ── o programa ── */
const SESSAO = 84;
const [CONTAGEM, TREM, CAVALO, BARCO, INTERVALO] = [0, 7, 27, 46, 67];
/** Onde o programa está: que filme passa, há quanto tempo, quanto a íris abriu e quanto a cortina fechou. */
function programa(f: Folha) {
  const v = (f.t + 5) % SESSAO;
  const filme = v < TREM ? 0 : v < CAVALO ? 1 : v < BARCO ? 2 : v < INTERVALO ? 3 : 4;
  const de = [CONTAGEM, TREM, CAVALO, BARCO, INTERVALO][filme];
  const ate = [TREM, CAVALO, BARCO, INTERVALO, SESSAO][filme];
  /* o filme anda a doze quadros por segundo; a sala, não */
  const T = Math.floor((v - de) * 12) / 12;
  const iris = filme === 4 ? 0 : liso((v - de) / 1.1) * liso((ate - v) / 1.1);
  const fecha = filme === 4 ? liso((v - de - 0.4) / 4.6) * (1 - liso((v - ate + 5) / 4.8)) : 0;
  return { filme, T, iris, fecha: fecha * (1 - liso(f.ocupado * 2)), casa: filme === 4 ? fecha : 0 };
}
/** A luz que a tela joga na sala: a média do quadro, sem sobressalto. */
function clarao(f: Folha) {
  const { filme, iris } = programa(f);
  const base = [
    0.62,
    0.72 - 0.1 * Math.max(0, Math.sin(f.t * 1.5)) ** 6,
    0.84 + 0.04 * Math.sin(f.t * 3.1),
    0.5 + 0.05 * Math.sin(f.t * 0.8),
    0,
  ][filme];
  return (
    mist(base * mist(0.25, 1, iris) + (filme === 4 ? 0.1 : 0), 0.7, liso(f.ocupado)) *
    (1 + f.som * 0.35) *
    (1 - golpe(f) * 0.3)
  );
}

/* ── os filmes: cada um diz a luz (0 a 1) de um ponto da tela. X vai de -forma a forma, Y de -1 (alto) a 1 (pé) ── */
let corDoFilme: Cor = 0;
/** A que distância o ponto está de um risco de A a B. */
const risco = (x: number, y: number, ax: number, ay: number, bx: number, by: number) =>
  -membro(x, y, ax, ay, bx, by, 0, 0);
/** Quanto o ponto está dentro de um membro que afina de `r` para `s`: positivo dentro, negativo fora. */
function membro(x: number, y: number, ax: number, ay: number, bx: number, by: number, r: number, s: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const k = lim(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
  return r + (s - r) * k - dist(x - ax - dx * k, y - ay - dy * k);
}
const morro = (x: number) => Math.sin(x * 1.7) * 0.5 + Math.sin(x * 3.9 + 1) * 0.28 + Math.sin(x * 8.3) * 0.08;

/** 3, 2, 1: o algarismo grande, os dois anéis e o ponteiro que varre. */
function contagem(X: number, Y: number, T: number, f: Folha) {
  const r = dist(X, Y);
  const n = 3 - Math.min(2, Math.floor(T / 2.1));
  const volta = (T % 2.1) / 2.1;
  const angulo = (Math.atan2(X, -Y) / TAU + 1) % 1;
  let traco: number;
  if (n === 1) traco = Math.min(risco(X, Y, 0.02, -0.4, 0.02, 0.4), risco(X, Y, 0.02, -0.4, -0.15, -0.25));
  else {
    const cima = Math.abs(dist(X, Y + 0.19) - 0.21) + (X < -0.02 && Y > -0.24 ? 9 : 0);
    traco =
      n === 3
        ? Math.min(cima, Math.abs(dist(X, Y - 0.2) - 0.22) + (X < -0.02 && Y < 0.24 ? 9 : 0))
        : Math.min(
            Math.abs(dist(X, Y + 0.19) - 0.21) + (Y > -0.16 && X < 0.1 ? 9 : 0),
            risco(X, Y, 0.18, -0.08, -0.2, 0.4),
            risco(X, Y, -0.2, 0.4, 0.24, 0.4),
          );
  }
  if (traco < 0.062) return 1;
  /* a linha deitada é a trilha do som */
  const largo = Math.abs(X) / 2.1;
  const som = f.eco(largo * 0.9) * (1 - largo ** 3);
  const onda =
    (Math.sin(X * 17 - Math.sign(X) * f.t * 9) * 0.7 + Math.sin(X * 10 + f.t * 6) * 0.5) * Math.min(1, som) * 0.46;
  if (r > 0.86 || som > 0.1) {
    if (Math.abs(Y - onda) < 0.024 + som * 0.05) {
      corDoFilme = som > 0.1 ? 1 : 0;
      return 0.7 + som * 0.3;
    }
  }
  if (Math.abs(r - 0.7) < 0.021 || Math.abs(r - 0.82) < 0.021) return 0.95;
  if (r < 0.68) {
    if (angulo < volta) {
      corDoFilme = 1;
      return volta - angulo < 0.012 / (r + 0.05) ? 1 : 0.3 + 0.24 * Math.exp(-(volta - angulo) * 5);
    }
    return 0.13;
  }
  return Math.abs(X) < 0.012 ? 0.5 : 0.24;
}

/** O trem no viaduto, contra o sol baixo: silhueta de beira acesa, janelas quentes, fumaça que fica para trás. */
function trem(X: number, Y: number, T: number, f: Folha) {
  const anda = T * 0.62;
  const Yt = 0.415 + (Y - 0.415 + Math.sin(T * 9) * 0.004) / 1.32;
  /* a locomotiva e os vagões */
  const L = (X + 0.02) / 1.32;
  let dentro = -1;
  if (Yt > -0.42 && Yt < 0.46 && L < 1.16) {
    const caixa = (a: number, b: number, c: number, d: number) => Math.min(L - a, b - L, Yt - c, d - Yt);
    dentro = Math.max(
      caixa(0.12, 0.92, -0.04, 0.24),
      0.142 - dist(L - 0.9, Yt - 0.1),
      caixa(-0.2, 0.14, -0.2, 0.26),
      caixa(-0.25, 0.19, -0.25, -0.19),
      caixa(0.72 - (Yt < -0.2 ? 0.035 : 0), 0.82 + (Yt < -0.2 ? 0.035 : 0), -0.26, 0),
      0.075 - dist(L - 0.47, (Yt + 0.05) * 0.9),
      caixa(-0.2, 0.96, 0.22, 0.29),
      Math.min(L - 0.92, 0.4 - Yt, Yt - 0.24 - (L - 0.92) * 0.6),
    );
    for (const [x, r] of RODAS) {
      const d = dist(L - x, Yt - (0.415 - r));
      if (d < r) {
        const raio = Math.sin((Math.atan2(Yt - 0.415 + r, L - x) - (anda / r) * 0.5) * 3);
        if (d > r - 0.022 || d < 0.022) return 0.8;
        dentro = Math.max(dentro, raio > 0.75 ? -0.2 : 0.02);
      }
    }
    if (L > -0.13 && L < 0.06 && Yt > -0.13 && Yt < 0.02) {
      corDoFilme = 1;
      return 0.95;
    }
    if (L < -0.27) {
      const v = (-L - 0.27) % 0.78;
      const vagao = Math.min(v - 0.03, 0.75 - v, Yt + 0.15, 0.28 - Yt);
      const teto = Math.min(v - 0.01, 0.77 - v, Yt + 0.2, -0.14 - Yt);
      dentro = Math.max(dentro, vagao, teto);
      if (vagao > 0 && Yt > -0.08 && Yt < 0.06) {
        const j = (v - 0.03) % 0.12;
        if (j > 0.03 && j < 0.1) {
          corDoFilme = 1;
          return 0.92;
        }
      }
      for (const x of [0.15, 0.27, 0.52, 0.64]) {
        const d = dist(v - x, Yt - 0.352);
        if (d < 0.062) return d > 0.04 ? 0.62 : 0.05;
      }
    }
  }
  if (dentro > 0) return dentro < 0.024 && Yt < 0.2 ? 0.78 : 0.05;
  /* o farol */
  if (L > 1.02 && Math.abs(Yt - 0.06) < 0.02 + (L - 1.02) * 0.2) {
    corDoFilme = 1;
    return 0.86 - (L - 1.02) * 0.4;
  }
  /* o viaduto: o tabuleiro e os arcos, que passam */
  if (Y > 0.415) {
    if (Y < 0.5) return Y < 0.44 ? 0.72 : 0.12;
    const a = ((((X + anda) % 0.74) + 0.74) % 0.74) - 0.37;
    const vao = Y > 0.86 ? Math.abs(a) < 0.29 : dist(a, (Y - 0.86) * 0.9) < 0.29;
    if (!vao) return a > 0.29 || (Y < 0.86 && a > 0.1) ? 0.3 : 0.09;
  }
  /* a fumaça: bolas que nascem na chaminé, crescem e ficam para trás */
  if (Y < 0 && X < 1.15) {
    const forte = 1 + f.som * 0.7;
    for (let i = 0; i < 11; i++) {
      const v = (i / 11 + T * 0.19) % 1;
      const s = acaso(Math.floor(i / 11 + T * 0.19) * 11 + i);
      const x = 0.98 - v * 3.1;
      const y = -0.52 - Math.sqrt(v) * 0.27 + s * 0.12;
      const r = (0.05 + v * 0.23) * forte;
      const d = dist(X - x, Y - y) / r;
      if (d < 1) return (0.98 - v * 0.46) * (0.6 + 0.4 * lim(0.6 + (X - x) / r - (Y - y) / r)) * (d > 0.8 ? 0.8 : 1);
    }
  }
  /* o fundo: sol, morros em dois planos, a bruma no vale */
  const longe = 0.3 - morro(X * 0.8 + anda * 0.06) * 0.17;
  const meio = 0.5 - morro(X * 1.3 + anda * 0.22 + 4) * 0.13;
  if (Y > meio) return 0.17 + (Y - meio) * 0.42;
  if (Y > longe) return 0.33 + (Y - longe) * 0.4;
  if (dist(X - 1.72, Y + 0.02) < 0.36) return 1;
  return 0.36 + 0.3 * Math.exp(-(((Y - 0.2) / 0.5) ** 2)) + 0.22 * Math.exp(-dist(X - 1.72, Y + 0.02) * 1.6);
}
const RODAS = [
  [0.02, 0.11],
  [0.26, 0.11],
  [0.5, 0.11],
  [0.74, 0.066],
  [0.9, 0.066],
] as const;

/** O cavalo a galope no alto da colina, contra o céu da manhã. As juntas são contas do passo; a silhueta, membros que afinam. */
const pernas = new Float32Array(4 * 6);
let passoDasPernas = NaN;
function dobrar(T: number) {
  if (T === passoDasPernas) return;
  passoDasPernas = T;
  for (let i = 0; i < 4; i++) {
    const frente = i < 2;
    const a = (T * 1.75 + (frente ? 0.46 : 0) + (i % 2) * 0.13) * TAU;
    const balanco = Math.sin(a);
    const vem = Math.max(0, Math.cos(a));
    const coxa = (frente ? 0.12 : -0.04) + balanco * (frente ? 0.86 : 0.8);
    const canela = coxa - (frente ? 0.1 : 0.42) - vem * (frente ? 1.55 : 1.1);
    const [x0, y0] = frente ? [0.24, 0.02] : [-0.33, -0.02];
    const x1 = x0 + Math.sin(coxa) * 0.27;
    const y1 = y0 + Math.cos(coxa) * 0.27;
    pernas.set([x0, y0, x1, y1, x1 + Math.sin(canela) * 0.31, y1 + Math.cos(canela) * 0.31], i * 6);
  }
}
function cavalo(X: number, Y: number, T: number, f: Folha) {
  const anda = T * 1.5;
  const chaoY = 0.6 - Math.sin(X * 0.9 + 0.7) * 0.05 + Math.sin((X + anda) * 3.1) * 0.014;
  const pulo = Math.sin(T * 1.75 * TAU + 0.6);
  const px = X + 0.06;
  const py = Y - 0.03 + pulo * 0.035;
  if (px > -1 && px < 0.95 && py > -0.75 && py < 0.62) {
    dobrar(T);
    /* o corpo empina e abaixa com o galope */
    const c = pulo * 0.07;
    const x = px + py * c;
    const y = py - px * c;
    let d = Math.max(
      membro(x, y, 0.2, -0.09, -0.16, -0.14, 0.205, 0.145),
      membro(x, y, -0.16, -0.12, -0.31, -0.1, 0.15, 0.172),
      membro(x, y, 0.2, -0.17, 0.05, -0.16, 0.15, 0.1),
      membro(x, y, 0.3, -0.14, 0.55, -0.45, 0.15, 0.085),
      membro(x, y, 0.55, -0.47, 0.79, -0.31, 0.085, 0.043),
      membro(x, y, 0.53, -0.53, 0.55, -0.62, 0.03, 0.008),
      membro(x, y, 0.58, -0.52, 0.61, -0.61, 0.026, 0.006),
    );
    const sol = d;
    /* a crina e o rabo, que o vento leva */
    for (let i = 0; i < 6; i++) {
      const a = mist(0.24, 0.52, i / 5);
      const b = mist(-0.26, -0.54, i / 5);
      const v = Math.sin(T * 13 - i * 0.9) * 0.04;
      d = Math.max(d, membro(x, y, a, b, a - 0.17, b - 0.03 + v, 0.036, 0.007));
    }
    const v = Math.sin(T * 11) * 0.05;
    d = Math.max(
      d,
      membro(x, y, -0.44, -0.2, -0.64, -0.23 + v, 0.036, 0.05),
      membro(x, y, -0.64, -0.23 + v, -0.9, -0.1 - v, 0.05, 0.01),
    );
    for (let i = 0; i < 24; i += 6) {
      const p = Math.max(
        membro(px, py, pernas[i], pernas[i + 1], pernas[i + 2], pernas[i + 3], i < 12 ? 0.085 : 0.12, 0.045),
        membro(px, py, pernas[i + 2], pernas[i + 3], pernas[i + 4], pernas[i + 5], 0.042, 0.027),
      );
      d = Math.max(d, i % 12 ? p : p - 0.004);
    }
    if (d > 0) {
      /* escuro, com o lombo e o pescoço acesos pelo sol */
      const lombo = sol > 0 ? lim(1 - sol / 0.05) * lim(-y * 3 + 0.2) : 0;
      return 0.06 + lombo * 0.8 + (sol > 0.05 ? 0.07 * lim(0.5 - y * 2) : 0);
    }
  }
  if (Y > chaoY) {
    /* o capim passa correndo, e a poeira fica */
    const q = (Y - chaoY) / 0.4;
    const capim = Math.sin((X + anda / (0.65 + q * 0.2)) * (31 - q * 13) + Math.sin(Y * 23) * 2);
    return Y - chaoY < 0.026 ? 0.86 : 0.13 + 0.24 * lim(capim * 2 - 0.7);
  }
  const dx = X + 0.35 + ((T * 1.3) % 0.5);
  const dy = Y - 0.55;
  if (dx < 0.3 && dy > -0.3) {
    for (let i = 0; i < 6; i++) {
      const v = (i / 6 + T * 0.8) % 1;
      const r = (0.03 + v * 0.13) * (1 + f.som);
      if (dist(X + 0.4 + v * 1.1, Y - 0.57 + v * 0.1) < r) return 0.9 - v * 0.35;
    }
  }
  /* o sol grande atrás dele, e as nuvens em faixas */
  const s = dist(X - 0.1, Y + 0.12);
  if (s < 0.7) {
    corDoFilme = 1;
    return 0.62 + 0.3 * (1 - s / 0.7);
  }
  const nuvem = Math.sin(X * 2.3 + T * 0.1 + Math.sin(Y * 9) * 1.4) + Math.sin(Y * 13 + X * 0.7);
  return 0.4 + 0.16 * lim(nuvem) + 0.24 * Math.exp(-(s - 0.7) * 2.4) - Y * 0.05;
}

/** O barco à vela de noite: a lua, o caminho dela na água, e o mar que respira (e cresce com o som). */
function barco(X: number, Y: number, T: number, f: Folha) {
  const mar = 0.3;
  const joga = Math.sin(T * 1.1) * 0.055 * (1 + f.som);
  const bx = -0.32 + T * 0.022;
  const x0 = X - bx;
  const y0 = Y - 0.34 + Math.sin(T * 1.1 + 1) * 0.022;
  const x = x0 + y0 * joga;
  const y = y0 - x0 * joga;
  if (y < 0.1 && y > -1.05 && Math.abs(x) < 0.7) {
    /* o casco, o mastro e as duas velas cheias */
    if (y > -0.05 && x > -0.44 + (y + 0.05) * 0.9 && x < 0.5 - (y + 0.05) * 1.5) return y < -0.028 ? 0.95 : 0.4;
    if (Math.abs(x - 0.03) < 0.013 && y > -0.98 && y < 0) return 0.6;
    const a = (y + 0.94) / 0.8;
    if (a > 0 && a < 1) {
      const barriga = Math.sin(a * Math.PI) * 0.05;
      if (x < 0.0 && x > -0.4 * a - barriga)
        return 0.5 + 0.42 * lim(1 + x / (0.4 * a + 0.06)) - (Math.abs((a * 5) % 1) < 0.1 ? 0.2 : 0);
      const b = (y + 0.84) / 0.7;
      if (b > 0 && b < 1 && x > 0.06 && x < 0.06 + 0.4 * b + Math.sin(b * Math.PI) * 0.05) {
        corDoFilme = 1;
        return 0.9 - 0.4 * lim((x - 0.06) / (0.4 * b + 0.05));
      }
    }
  }
  const lx = 1.12;
  if (Y > mar) {
    const q = (Y - mar) / (1 - mar);
    const alta = 1 + f.eco(Math.abs(X) * 0.4) * 2.6;
    const fase =
      Math.sqrt(q) * 32 + Math.sin(X * (7 - q * 3) + T * 0.9) * 1.5 * alta + Math.sin(X * 3.1 - T * 0.6) * 1.2 * alta;
    const crista = lim(Math.sin(fase) * 1.4 - 0.25);
    /* o caminho da lua, e o reflexo do barco */
    const lua = Math.exp(-(((X - lx) / (0.14 + q * 0.42)) ** 2));
    const vela = Math.exp(-(((x0 + 0.04) / 0.25) ** 2)) * Math.exp(-q * 2.6);
    return 0.07 + crista * (0.27 + lua * 0.8 + vela * 0.45);
  }
  if (dist(X - lx, Y + 0.48) < 0.2) return 1;
  const brilho = 0.36 * Math.exp(-dist(X - lx, Y + 0.48) * 1.9);
  const costa = mar - Math.max(0, morro(X * 1.4 + 2.4) * 0.12 - 0.01 + (X + 1) * -0.03);
  if (Y > costa) return 0.13;
  return 0.1 + brilho + (Y > 0.12 ? (Y - 0.12) * 0.5 : 0);
}
const FILMES = [contagem, trem, cavalo, barco];

/** A tela: uma retícula de jornal. Cada bolinha pergunta ao filme quanta luz há ali. */
function tela(f: Folha) {
  const { u } = f;
  const q = quadro(f);
  const { filme, T, iris, fecha } = programa(f);
  const forca = 1 - liso(f.ocupado * 1.5);
  /* umas cinquenta fileiras, em qualquer tamanho de tela */
  const passo = Math.max(5 * u, q.h / 50);
  const gordo = passo / (4.7 * u);
  const forma = q.w / q.h;
  const aberta = q.w * 0.5 * (1 - fecha);
  if (forca > 0.02 && filme < 4) {
    const passa = FILMES[filme];
    /* o filme fica atrás do vidro: anda um nada com o olhar */
    const olha = f.olhar * 0.012;
    /* na troca de tela a película escapa um tanto da janela, e volta */
    const escapa = golpe(f) * 0.16;
    let j = 0;
    for (let y = -q.h / 2 + passo; y < q.h / 2 - passo * 0.4; y += passo * 0.87, j++)
      for (let x = -q.w / 2 + passo * (j % 2 ? 1.5 : 1); x < q.w / 2 - passo * 0.4; x += passo) {
        const px = q.x + x;
        const py = q.y + y;
        if (Math.abs(x) > aberta || f.escondido(px, py)) continue;
        const X = (x / q.h) * 2;
        const Y = (y / q.h) * 2;
        if (dist(X, Y) > iris * (forma + 0.45)) continue;
        corDoFilme = 0;
        const luz = passa(X - olha, Y + escapa, T, f);
        const b = f.claro ? 0.86 * (1 - luz) ** 1.25 : luz;
        if (b > 0.1) f.p(px, py, (0.5 + 1.42 * Math.sqrt(b)) * gordo * u, corDoFilme, (0.2 + 0.72 * b) * forca);
      }
  } else if (forca <= 0.02 || filme === 4) {
    /* tela branca, à espera: só um véu de grão */
    const passo2 = 9.4 * u;
    for (let y = -q.h / 2 + passo2 * 0.7; y < q.h / 2 - 4 * u; y += passo2)
      for (let x = -q.w / 2 + passo2 * 0.7; x < q.w / 2 - 4 * u; x += passo2)
        if (Math.abs(x) < aberta && !f.escondido(q.x + x, q.y + y))
          f.p(q.x + x, q.y + y, 0.75 * u, 0, 0.17 + 0.05 * Math.sin(x * 0.02 + y * 0.03 + f.t * 0.4));
  }
  /* a moldura */
  const fio = 4.6 * u;
  for (let x = -q.w / 2; x <= q.w / 2; x += fio)
    for (const y of [-q.h / 2, q.h / 2])
      if (Math.abs(x) < aberta && !f.escondido(q.x + x, q.y + y)) f.p(q.x + x, q.y + y, 1.3 * u, 0, 0.75);
  for (let y = -q.h / 2; y <= q.h / 2; y += fio)
    for (const x of [-q.w / 2, q.w / 2])
      if (!f.escondido(q.x + x, q.y + y)) f.p(q.x + x, q.y + y, 1.3 * u, 0, 0.75 * (1 - fecha));
}

/* ── a sala ── */
/** O encosto de uma poltrona de largura `n`: x, y, e quanto está na beira de cima. */
const encosto = (n: number, aparece: number) =>
  molde(`e${n}`, () => {
    const m: number[] = [];
    const passo = n > 70 ? 5.2 : 4.5;
    const meia = n * 0.43;
    const alto = n * 0.62;
    for (let y = 0, j = 0; y < aparece; y += passo * 0.88, j++)
      for (let x = -meia + (j % 2) * passo * 0.5; x <= meia; x += passo) {
        const topo = alto * 0.3 * (Math.abs(x) / meia) ** 5;
        if (y < topo) continue;
        /* o capitonê: gomos rasos, com o botão no fundo */
        const gomo = Math.cos((x / meia) * Math.PI * 1.5) * Math.cos((y / alto) * Math.PI * 2.2);
        const beira = Math.max(1 - (y - topo) / (passo * 1.3), Math.abs(x) > meia - passo ? 0.55 : 0);
        m.push(x, y - alto, lim(beira), 0.35 + gomo * 0.3);
      }
    return m;
  });
/** Os vultos: cabelo curto, coque, volumoso, comprido, boné. Raio 1; y cresce para baixo. */
const cabeca = (tipo: number) =>
  molde(`v${tipo}`, () => {
    const m: number[] = [];
    const passo = 0.27;
    for (let y = -2, j = 0; y < 2.4; y += passo * 0.88, j++)
      for (let x = -2.4 + (j % 2) * passo * 0.5; x < 2.4; x += passo) {
        const d = Math.max(
          1 - dist(x / (tipo === 2 ? 1.26 : 0.86), (y + (tipo === 2 ? 0.12 : 0)) / (tipo === 2 ? 1.2 : 1.06)),
          tipo === 1 ? 0.42 - dist(x - 0.1, y + 1.28) : -1,
          tipo === 3 ? Math.min(0.98 + y * 0.06 - Math.abs(x), y + 0.3, 1.5 - y) : -1,
          tipo === 4 ? Math.min(0.94 - Math.abs(x), y + 0.35, 0.02 - y) : -1,
          Math.min(0.4 - Math.abs(x), y - 0.6, 1.7 - y),
          Math.min(1.95 - Math.abs(x) - Math.max(0, 1.6 - y) ** 2 * 1.5, y - 1.25),
        );
        if (d > 0.13) m.push(x, y, 0);
      }
    /* o contorno é uma linha de verdade, para a cabeça ser redonda: é nele que a luz da tela pega */
    const [rx, ry, cy] = tipo === 2 ? [1.26, 1.2, -0.12] : [0.86, 1.06, 0];
    for (let a = -0.62; a < Math.PI + 0.62; a += 0.24 / rx)
      if (tipo !== 1 || Math.abs(a - 1.47) > 0.32)
        m.push(Math.cos(a) * rx, cy - Math.sin(a) * ry, lim(0.72 + Math.sin(a) * 0.4));
    if (tipo === 1)
      for (let a = -0.5; a < Math.PI + 0.5; a += 0.5) m.push(0.1 + Math.cos(a) * 0.42, -1.28 - Math.sin(a) * 0.42, 0.9);
    if (tipo === 3) for (let y = 0.3; y < 1.5; y += 0.25) for (const x of [-1, 1]) m.push(x * (0.9 + y * 0.09), y, 0.6);
    return m;
  });

function plateia(f: Folha) {
  const { u, w } = f;
  const luz = clarao(f);
  const { casa } = programa(f);
  for (const [k, n, pe, aparece] of [
    [2, 82, 44, 70],
    [1, 62, 12, 34],
    [0, 47, -12, 27],
  ] as const) {
    const m = encosto(n, aparece);
    const base = f.chao + pe * u;
    const anda = f.olhar * (4 + k * 8) * u;
    const lugares = Math.ceil(w / (n * u)) + 2;
    const meio = Math.floor(lugares / 2);
    /* a fileira de trás aparece no vão da frente */
    for (let i = 0; i < lugares; i++) {
      const x = f.lugar.x + (i - meio + (k % 2) * 0.5) * n * u - anda;
      if (x < -n * u || x > w + n * u) continue;
      const lado = (x - f.lugar.x) / (w * 0.5);
      const chega = luz * (1 - lim(Math.abs(lado)) ** 1.5 * 0.72);
      const alto = base - n * 0.62 * u;
      for (let j = 0; j < m.length; j += 4) {
        const X = x + m[j] * u;
        const Y = base + m[j + 1] * u;
        if (f.escondido(X, Y - u)) continue;
        /* a beira de cima, e o lado que dá para a tela, recebem a luz dela */
        const vira = lim(0.7 - (m[j] / n) * Math.sign(lado) * 1.5 * Math.min(1, Math.abs(lado) * 3));
        const beira = m[j + 2] * chega * vira;
        const b = beira * 1.5 + 0.06 + m[j + 3] * (0.34 + chega * 0.4 + casa * 0.24);
        const t = f.claro ? 0.22 + m[j + 3] * 0.55 + m[j + 2] * 0.22 : b;
        f.p(X, Y, (0.78 + 0.8 * Math.min(1, t)) * u, beira > 0.42 && !f.claro ? 0 : 2, lim(t) * (0.72 + k * 0.14));
      }
      for (let a = -n * 0.43; a <= n * 0.43; a += 3)
        f.cobre(x + a * u, alto + n * 0.186 * (Math.abs(a) / (n * 0.43)) ** 5 * u);
      const s = acaso(i * 7 + k * 31 + 3);
      if (s > (k === 1 ? 0.46 : 0.36) || (k === 2 && Math.abs(lado) < 0.3)) continue;
      /* quem está sentado: só o vulto, que às vezes pende para o lado */
      const R = n * 0.2 * (0.92 + acaso(i + 90) * 0.16);
      const pende = Math.sin(f.t * 0.17 + i * 2.3 + k) ** 5 * 0.16;
      const respira = Math.sin(f.t * 0.9 + i * 1.7) * 0.4;
      const h = cabeca(Math.floor(s * 97) % 5);
      const hx = x;
      const hy = alto - R * 0.92 * u + respira * u;
      for (let j = 0; j < h.length; j += 3) {
        const Y = hy + h[j + 1] * R * u;
        const X = hx + (h[j] - h[j + 1] * pende) * R * u;
        if (f.escondido(X, Y)) continue;
        const vira = lim(0.72 - h[j] * Math.sign(lado) * 0.75 * Math.min(1, Math.abs(lado) * 3));
        const beira = h[j + 2] * chega * vira;
        const t = f.claro ? (h[j + 2] ? 0.7 : 0.34) : 0.1 + beira * 1.7 + casa * 0.12;
        f.p(X, Y, (0.72 + 0.72 * lim(t)) * u, f.claro ? 2 : 0, lim(t) * (0.76 + k * 0.12));
      }
      for (let a = -0.8; a <= 0.8; a += 0.2) f.cobre(hx + a * R * u, hy - Math.sqrt(1 - a * a) * R * u, 2 * u);
      for (let a = -1.7; a <= 1.7; a += 0.25)
        f.cobre(hx + a * R * u, hy + (1.45 + Math.max(0, Math.abs(a) - 0.9) * 0.5) * R * u, 2 * u);
    }
  }
}

/** A cortina: pregas de veludo que a tela ilumina de lado, presas por um cordão; no intervalo, elas fecham. */
function cortina(f: Folha) {
  const { u, w } = f;
  const q = quadro(f);
  const luz = clarao(f);
  const { fecha, casa } = programa(f);
  const alto = f.chao - f.topo;
  const estreita = w * 0.5 - q.w * 0.5 < 150 * u;
  const pano = estreita ? w * 0.5 - q.w * 0.5 + 20 * u : 178 * u;
  const de = q.w * 0.5 + 9 * u;
  const n = Math.round((pano / (5.4 * u)) * (1 + fecha * 1.1));
  const cordao = 0.63;
  for (const lado of [-1, 1])
    for (let i = 0; i < n; i++) {
      const v = i / n;
      /* onde a prega está: recolhida ao lado da tela, ou esticada até o meio */
      const fase = v * 15 + Math.sin(v * 9) * 0.8;
      const prega = Math.sin(fase * 1.9);
      const frente = liso(prega * 0.5 + 0.5);
      for (let y = f.topo + (i % 2) * 3.4 * u; y < f.chao - 4 * u; y += 7 * u) {
        const cai = (y - f.topo) / alto;
        const aperta = (1 - fecha) * Math.exp(-(((cai - cordao) / 0.2) ** 2)) * 0.34;
        const solta = de + v * pano;
        const presa = de + pano * mist(v, 0.94, aperta);
        const fechada = v * (de + pano);
        const balanca = Math.sin(f.t * 0.5 + cai * 2.2 + v * 8) * (1.6 + fecha * (1 - fecha) * 26) * cai * u;
        const X = f.lugar.x + lado * (mist(aperta ? presa : solta, fechada, fecha) + balanca);
        if (X < -5 || X > w + 5 || f.escondido(X, y)) continue;
        const longe = Math.max(0, Math.abs(X - f.lugar.x) - q.w * 0.42) / (w * 0.5 - q.w * 0.42);
        const chega = luz * (1 - fecha * 0.7) * Math.exp(-longe * 2.1) * (1 - Math.abs(cai - 0.45) * 0.6);
        /* a face que olha para a tela acende; a outra guarda o escuro */
        const face = lim(0.5 - Math.cos(fase * 1.9) * 0.5);
        const b = 0.07 + frente * (0.24 + casa * 0.3) + (face * 0.7 + frente * 0.5) * chega * 1.5;
        const t = f.claro ? 0.26 + (1 - frente) * 0.62 - chega * 0.12 * face : b;
        if (t < 0.045) continue;
        f.p(X, y, (0.74 + 0.86 * Math.min(1, t)) * u, b > 1.12 && !f.claro ? 0 : 2, lim(t * 1.06));
      }
    }
  /* o cordão dourado e o pingente */
  if (!estreita && fecha < 0.5)
    for (const lado of [-1, 1])
      for (let i = 0; i < 34; i++) {
        const v = i / 33;
        const X = f.lugar.x + lado * (de + pano * mist(0.3, 1, v));
        const y = f.topo + (cordao + Math.sin(v * Math.PI) * 0.035 - v * 0.05) * alto;
        for (let k = 0; k < 2; k++)
          if (!f.escondido(X, y))
            f.p(X, y + k * 3.4 * u, 1.35 * u, 1, (0.85 - v * 0.35 - k * 0.2) * (1 - fecha * 2) * (0.5 + luz * 0.5));
      }
  /* o bandô: panos em arco no alto, com a franja */
  const arco = 74 * u;
  for (let x = -5; x < w + 5; x += 5 * u) {
    const a = ((((x - f.lugar.x) / arco + 0.5) % 1) + 1) % 1;
    const fundo = (13 + 15 * Math.sin(a * Math.PI) ** 0.8) * u;
    const chega = luz * Math.exp(-Math.max(0, Math.abs(x - f.lugar.x) - q.w * 0.4) / (170 * u));
    for (let y = 0; y < fundo; y += 5.2 * u) {
      const dobra = 0.5 + 0.5 * Math.sin((y / u) * 0.55 - Math.sin(a * Math.PI) * 6);
      const t = f.claro ? 0.2 + dobra * 0.4 : 0.16 + dobra * (0.3 + chega * 0.6) + casa * 0.2;
      f.p(x, f.topo + y, (0.8 + 0.6 * t) * u, 2, t);
    }
    const Y = f.topo + fundo + Math.sin(f.t * 0.7 + x * 0.02) * 0.8 * u;
    f.p(x, Y, 1.3 * u, 1, 0.5 + chega * 0.4);
    f.p(x, Y + 4 * u, 0.9 * u, 1, 0.34 + chega * 0.3);
  }
}

/** As paredes: pilastras e a arandela, um leque de luz que quase dorme durante o filme. */
function parede(f: Folha) {
  const { u, w } = f;
  const q = quadro(f);
  const beira = q.w * 0.5 + 200 * u;
  if (w * 0.5 - beira < 70 * u) return;
  const { casa } = programa(f);
  const luz = clarao(f);
  const acesa = 0.36 + casa * 0.64;
  for (const lado of [-1, 1]) {
    const cx = f.lugar.x + lado * mist(beira, w * 0.5, 0.5) - f.olhar * 2 * u;
    const cy = f.topo + (f.chao - f.topo) * 0.46;
    for (const d of [-62, -54, 54, 62])
      for (let y = f.topo + 34 * u; y < f.chao; y += 6.4 * u) {
        const X = cx + d * u;
        if (X < 0 || X > w || f.escondido(X, y)) continue;
        const perto2 = Math.exp(-Math.abs(y - cy) / (70 * u)) * acesa;
        f.p(X, y, 1.05 * u, 1, 0.13 + perto2 * 0.5 + luz * 0.1);
      }
    /* o leque: a luz sobe e desce da concha */
    f.luz(cx, cy - 12 * u, 92 * u, 1, (f.claro ? 0.12 : 0.2) * acesa);
    for (let i = 0; i < 250; i++) {
      const s = Math.sqrt((i + 0.5) / 250);
      const a = (i * GIRO) % TAU;
      const cima = a < Math.PI;
      const ang = -Math.PI / 2 + ((a % Math.PI) / Math.PI - 0.5) * (cima ? 1.5 : 1.1);
      const r = s * (cima ? 84 : 52);
      if (r < 11) continue;
      const X = cx + Math.cos(ang) * r * 0.8 * u;
      const Y = cy + Math.sin(ang) * r * (cima ? 1 : -1) * u;
      if (!f.escondido(X, Y)) f.p(X, Y, (1.3 - s * 0.5) * u, 1, (0.9 * (1 - s) ** 0.8 + 0.05) * acesa);
    }
    for (let j = 0; j < 5; j++)
      for (let i = -5 + j; i <= 5 - j; i++)
        f.p(cx + i * 2.9 * u, cy + (j * 2.9 - 5) * u, 1.35 * u, j ? 1 : 0, 0.5 + acesa * 0.45);
  }
}

const cena: CenaViva = {
  chao(f) {
    plateia(f);
  },
  lugar(f) {
    const { u, w } = f;
    const q = quadro(f);
    const luz = clarao(f);
    const { fecha } = programa(f);
    /* muito perto, fora de foco: a cortina do camarote de quem está olhando, nas duas pontas */
    for (const lado of [-1, 1])
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < 9; i++) {
          const v = i / 8;
          const barriga = Math.sin(v * 2.6 + 0.3) * 26 + k * 20 + Math.sin(f.t * 0.4 + v * 3 + k) * 2;
          const x = f.lugar.x + lado * (w * 0.5 + (30 - barriga) * u) - f.olhar * 30 * u;
          f.luz(x, mist(f.topo + 8 * u, f.chao + 26 * u, v), (27 - k * 6) * u, 2, (0.2 - k * 0.06) * (0.6 + luz * 0.5));
        }
    /* o clarão da tela vaza para a sala */
    const vaza = luz * (1 - fecha * 0.85);
    f.luz(q.x, q.y, q.w * 0.78, 0, (f.claro ? 0.045 : 0.1) * vaza);
    f.luz(q.x, f.chao + 4 * u, q.w * 0.6, 0, (f.claro ? 0.03 : 0.07) * vaza);

    /* o facho: nasce no alto, atrás de quem olha, e abre até a tela; a fumaça anda dentro dele e a poeira brilha */
    const some = (1 - f.ocupado * 0.5) * (1 - fecha * 0.8);
    for (let i = 0; i < 12; i++) {
      const v = (i / 12 + f.t * 0.013) % 1;
      const a = Math.sin(i * 2.4 + f.t * 0.11);
      f.luz(
        q.x + a * q.w * 0.5 * mist(0.1, 0.9, v),
        mist(f.topo - 14 * u, q.y, v),
        (30 + v * 52) * u,
        i % 3 ? 0 : 1,
        (f.claro ? 0.035 : 0.06) * Math.sin(v * Math.PI) * luz * some,
      );
    }
    for (let i = 0; i < 230; i++) {
      const s = acaso(i + 7);
      const fora = i % 3 === 0; /* um terço da poeira vaga pela sala, fora do facho */
      const z = (acaso(i) + f.t * 0.013 * (acaso(i + 4) + 0.3)) % 1;
      const a = acaso(i + 50) * 2 - 1;
      const x = fora
        ? (acaso(i + 50) * w + f.t * (s - 0.5) * 9 * u + w) % w
        : q.x + a * q.w * 0.55 * mist(0.12, 1, z) + Math.sin(f.t * 0.4 + i) * 6 * u;
      const y = fora
        ? mist(f.topo + 30 * u, f.chao - 20 * u, (acaso(i + 80) + 1 - z * 0.4) % 1)
        : mist(f.topo - 6 * u, q.y + (acaso(i + 80) - 0.5) * q.h, z);
      const chega = fora ? Math.exp(-Math.abs(x - q.x) / (w * 0.3)) : 1;
      const brilho = 0.35 + 0.65 * Math.sin(f.t * (0.3 + acaso(i) * 0.5) + i) ** 2;
      if (i % 29 === 0) f.luz(x, y, (5 + s * 6) * u, 1, 0.2 * brilho * luz * some);
      else if (!f.escondido(x, y)) f.p(x, y, (0.6 + s * 0.7) * u, i % 5 ? 0 : 1, 0.5 * brilho * luz * chega * some);
    }
    cortina(f);
    tela(f);
    parede(f);
  },
  janela(f) {
    const q = quadro(f);
    return { y: q.y - 8 * f.u, w: q.w * 0.86, h: q.h - 12 * f.u };
  },
  objetos: {
    emDia: { escrita: 'The End', solto: true, tamanho: 0.82 },
    vazio: { gravura: 'palavra:879', solto: true, tamanho: 0.78 } /* a poltrona à espera */,
    ouvir: { gravura: 'palavra:395', solto: true, tamanho: 0.82 } /* a claquete: som, câmera... */,
    ler: { gravura: 'palavra:5', solto: true, tamanho: 0.74 },
    jogar: { gravura: 'palavra:931', solto: true, tamanho: 0.84 } /* a pipoca */,
  },
  /* vem pelo facho: um ponto da boca dele, no alto */
  materia: (f, a, b) => [f.lugar.x + (a - 0.5) * 70 * f.u, f.topo + b * 16 * f.u],
  tempos: [1.9, 1.5],
  viaja(f, g, mx, my, e, s) {
    /* na saída quem age é o fogo (em `mexe`): a imagem não sai do lugar */
    if (f.indo < 0) return;
    if (s < 0.24) {
      /* a poeira que desce pelo facho até a tela */
      const k = liso(e);
      g.x = mist(mx, g.x, k);
      g.y = mist(my, g.y, k);
      return;
    }
    /* a imagem se acende no lugar dela, aos quadros, fora de registro no começo */
    const q = Math.floor(e * 7) / 7;
    g.x += (1 - q) * (s < 0.62 ? 13 : -13) * f.u;
    g.y += (1 - q) * ((s * 53) % 1 > 0.5 ? 4 : -4) * f.u;
    g.a *= q ** 1.5;
    if (q < 0.6) g.cor = 1;
  },
  mexe(f, g, x, y, s) {
    if (f.indo < 0) {
      /* a película queima do meio para fora, com a beira em brasa e um pouco de cinza que sobe */
      const buraco = (1 - f.ocupado) * 1.9;
      const d = dist(x, y * 1.15) + Math.sin(Math.atan2(y, x) * 5) * 0.05 + (s - 0.5) * 0.07;
      const beira = d - buraco;
      if (beira < 0) {
        const cinza = s > 0.86 ? lim(1 + beira * 2.4) : 0;
        g.y += beira * (40 + s * 60) * f.u;
        g.x += Math.sin(beira * 9 + s * TAU) * 9 * f.u;
        g.a *= cinza * 0.8;
        g.cor = 1;
      } else if (beira < 0.1) {
        g.cor = 1;
        g.a = 1;
        g.r *= 1.4;
      }
    }
    /* e a projeção respira, sem piscar */
    g.a = Math.min(1, g.a * (1.16 + 0.05 * Math.sin(f.t * 2.1 + y * 5)));
  },
};
export default cena;
