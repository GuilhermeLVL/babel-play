import { acaso, GIRO, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha } from '../tipos';

/**
 * LINEAR: um interior vazio e silencioso, de paredes lisas, com duas frestas altas à esquerda. A luz entra por elas em lâmina, atravessa
 * a poeira, deita no chão, quebra nos degraus e sobe a parede do fundo. É só isso, e é conta de verdade: cada bolinha pergunta de que
 * ponto da fresta viria o sol até ela. Lá fora há um galho, e é a sombra dele que se mexe dentro da luz. O som faz a beira da lâmina
 * ondular, como uma corda. Quando há algo para mostrar, o sol gira até a lâmina passar por ele: é ela que o revela.
 *
 * O dia anda, devagar: a manhã nítida, a hora de bruma, com a luz larga e branda, e o fim da tarde, comprido e violeta. Às vezes um
 * pássaro corta a luz; às vezes uma folha entra pela fresta e desce girando.
 */
/** Quanto vale agora cada hora do dia (0 a 1): um minuto cada, com a passagem macia. */
const hora = (f: Folha, k: number) => {
  const d = Math.abs(((((f.t / 60 + 0.2 - k) % 3) + 3) % 3) - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const BRUMA = 1;
const TARDE = 2;
const estreita = (f: Folha) => f.w < 700 * f.u;

/* ── A sala, em metros: X para a direita, Y para cima, Z para o fundo ──────────────────────────────────────────────────── */
const OLHO = 1.5;
const TETO = 5.1;
const FUNDO = 9;
const DEGRAU = { z: 7.1, fundo: 0.5, alto: 0.24, quantos: 3 } as const;
/** Onde pisa o objeto. */
const PALCO = 4.9;

interface Sala {
  x: number;
  y: number;
  F: number;
  W: number;
}
const sala = (f: Folha): Sala => {
  const F = 430 * f.u * Math.min(1.3, (f.chao - f.topo + 20 * f.u) / (240 * f.u));
  const x = f.lugar.x;
  /* no celular a parede da fresta chega mais perto */
  return { F, x, y: f.chao + 40 * f.u - (OLHO * F) / PALCO, W: ((f.w * 0.5) / F) * (estreita(f) ? 5.2 : 4.6) };
};
let ex = 0;
let ey = 0;
function ve(f: Folha, S: Sala, X: number, Y: number, Z: number) {
  const s = S.F / Z;
  ex = S.x + X * s - (f.olhar * 40 * f.u) / Z;
  ey = S.y - (Y - OLHO) * s;
  return s;
}

/* ── O sol e as frestas ── */
/** Onde começa e a largura de cada fresta, na parede da esquerda. */
const FRESTAS = [
  [5, 1.02],
  [7.3, 0.34],
] as const;
interface Sol {
  /** Quanto a luz desce e quanto anda para o fundo a cada metro que atravessa. */
  desce: number;
  vai: number;
  forca: number;
  /** O quanto a beira é macia. */
  brando: number;
}
function sol(f: Folha, S: Sala): Sol {
  const bruma = hora(f, BRUMA);
  const tarde = hora(f, TARDE);
  const k = liso(f.ocupado);
  const anda = 0.36 + 0.16 * Math.sin(f.t * 0.061 - 0.2) + tarde * 0.12;
  const nuvem = 0.93 + 0.07 * Math.sin(f.t * 0.23) * Math.sin(f.t * 0.11 + 1);
  const mira = (PALCO - FRESTAS[0][0] - 0.42) / S.W;
  return {
    desce: mist(0.34 - tarde * 0.09 + 0.05 * Math.sin(f.t * 0.05), 0.25, k),
    vai: mist(anda, mira, k) + Math.sin(f.troca * Math.PI) * 0.05,
    forca: nuvem * (1 - bruma * 0.36),
    brando: 0.028 + bruma * 0.15,
  };
}
/** O pássaro que corta a luz: uma sombra rápida. Quanto da fresta ela tapa agora. */
const VOO = 26;
const voo = (f: Folha) => ((f.t + 12) % VOO) / 1.5;

/** O galho lá de fora, visto no plano da fresta: 1 = passa sol, 0 = folha na frente. */
function galho(f: Folha, z: number, y: number) {
  const vento = f.t * 0.5;
  const a = y * 2.7 + Math.sin(vento) * 0.35;
  const b = z * 4.6 + Math.sin(vento * 0.7 + y) * 0.3;
  const folhas =
    Math.sin(a + Math.sin(b * 1.3) * 1.3) +
    Math.sin(a * 2.3 - b * 1.7 + 1.4) * 0.75 +
    Math.sin(b * 2.1 + a * 0.6) * 0.4;
  /* o alto é mais cheio que o pé */
  return liso(1.05 - folhas * 0.72 - (y / TETO) * 0.28);
}
/** Quanto de sol chega neste ponto da sala. `beira` volta perto de 1 na borda da lâmina. */
let beira = 0;
function luzEm(f: Folha, S: Sala, L: Sol, X: number, Y: number, Z: number) {
  beira = 0;
  const s = X + S.W;
  if (s <= 0) return 0;
  const y = Y + s * L.desce;
  if (y > TETO) return 0;
  /* o som corre pela lâmina, da fresta para longe */
  const longe = s / (S.W * 2);
  const som = f.eco(longe * 1.3);
  const treme = som > 0.004 ? som * 0.34 * Math.sin(s * 5.2 - f.t * 9) * Math.sin(Math.min(1, longe * 4) * 1.57) : 0;
  const z = Z - s * L.vai + treme;
  const macia = L.brando + s * 0.011;
  let luz = 0;
  for (const [z0, g] of FRESTAS) {
    const d = Math.min(z - z0, z0 + g - z);
    if (d < -macia) continue;
    const k = liso((d + macia) / (macia * 2));
    luz = Math.max(luz, k);
    beira = Math.max(beira, 1 - Math.abs(d) / (macia + 0.05));
  }
  if (luz < 0.02) return 0;
  luz *= mist(1, galho(f, z, y), 0.34 + hora(f, TARDE) * 0.5) * lim((TETO - y) * 6);
  const v = voo(f);
  if (v < 1) {
    const [bz, by] = [mist(4.6, 8.2, v), 3.1 + Math.sin(v * 9) * 0.25];
    const asa = 0.16 + 0.3 * Math.abs(Math.sin(v * 17));
    if (Math.abs(y - by - Math.abs(z - bz) * 0.35) < asa && Math.abs(z - bz) < 0.5) luz *= 0.12;
  }
  /* o que está de pé no meio da sala faz sombra */
  if (f.ocupado > 0.02 && X > 0.5 && Math.abs(Z - PALCO) < 0.9)
    luz *= 1 - 0.7 * f.ocupado * lim((X - 0.5) * 2) * lim((2.7 - Y) * 2);
  return luz * L.forca;
}

/** Onde a lâmina bate: é daí que a sala inteira recebe um resto de luz. */
const REBATE = 9;
const rx = new Float32Array(REBATE);
const ry = new Float32Array(REBATE);
const rz = new Float32Array(REBATE);
const rb = new Float32Array(REBATE);
function rebater(f: Folha, S: Sala, L: Sol) {
  for (let i = 0; i < REBATE; i++) {
    let s = ((i + 0.6) / REBATE) * Math.min(S.W * 2, TETO / L.desce);
    let z = FRESTAS[0][0] + 0.4 + s * L.vai;
    let y = 0.1;
    if (z > FUNDO) {
      s = (FUNDO - FRESTAS[0][0] - 0.4) / L.vai;
      z = FUNDO;
      y = mist(0.6, TETO - s * L.desce, acaso(i + 3));
    }
    rx[i] = s - S.W;
    ry[i] = y;
    rz[i] = z;
    rb[i] = luzEm(f, S, L, rx[i], y, z - 0.01) * 0.5 + 0.5 * L.forca;
  }
}

/* ── As superfícies: uma retícula na tela inteira, e cada bolinha descobre onde está ──────────────────────────────────── */
let px = 0;
let py = 0;
let pz = 0;
/** 0 = chão, 1 = espelho do degrau, 2 = fundo, 3 = parede da fresta, 4 = a outra parede, 5 = teto. */
function bate(S: Sala, dx: number, dy: number) {
  let Z = FUNDO;
  let onde = 2;
  const parede = S.W / Math.max(0.0001, Math.abs(dx));
  if (parede < Z) {
    Z = parede;
    onde = dx < 0 ? 3 : 4;
  }
  if (dy < 0) {
    const alto = (TETO - OLHO) / -dy;
    if (alto < Z) {
      Z = alto;
      onde = 5;
    }
  } else if (dy > 0) {
    let piso = 0;
    let z = OLHO / dy;
    if (z < DEGRAU.z && z < Z) {
      Z = z;
      onde = 0;
    } else
      for (let k = 0; k < DEGRAU.quantos; k++) {
        const zk = DEGRAU.z + k * DEGRAU.fundo;
        if (zk > Z) break;
        if (OLHO - dy * zk < piso + DEGRAU.alto) {
          Z = zk;
          onde = 1;
          break;
        }
        piso += DEGRAU.alto;
        z = (OLHO - piso) / dy;
        if (z < Z && (k === DEGRAU.quantos - 1 || z < zk + DEGRAU.fundo)) {
          Z = z;
          onde = 0;
          break;
        }
      }
  }
  px = dx * Z;
  py = OLHO - dy * Z;
  pz = Z;
  return onde;
}
/** O quanto cada superfície guarda da luz que anda solta na sala. */
const CLARA = [0.62, 0.34, 0.5, 0.2, 0.66, 0.26] as const;

function superficies(f: Folha, S: Sala, L: Sol, de: number, ate: number) {
  const { u, w } = f;
  const passo = (estreita(f) ? 6.2 : 7.2) * u;
  const tarde = hora(f, TARDE);
  const bruma = hora(f, BRUMA);
  const linha = passo * 0.87;
  const j0 = Math.ceil(de / linha);
  for (let j = j0; j * linha < ate; j++) {
    const y = j * linha;
    for (let x = (j % 2) * passo * 0.5 - 2; x < w + 3; x += passo) {
      const dx = (x - S.x) / S.F;
      const olhado = dx + (f.olhar * 40 * u) / (S.F * 7);
      const onde = bate(S, olhado, (y - S.y) / S.F);
      const luz = luzEm(f, S, L, px, py, pz - (onde === 2 || onde === 1 ? 0.004 : 0));
      const b = beira;
      let resto = 0;
      for (let i = 0; i < REBATE; i++)
        resto += rb[i] / (1.5 + ((px - rx[i]) ** 2 + (py - ry[i]) ** 2 + (pz - rz[i]) ** 2) * 0.42);
      resto = Math.min(1, resto * 0.36) * CLARA[onde] + bruma * 0.03;
      const cor: Cor = luz > 0.62 ? 0 : tarde > 0.5 && luz < 0.3 && pz > 7 ? 2 : 1;
      if (f.claro) {
        if (onde === 3 && FRESTAS.some(([z0, g]) => pz > z0 && pz < z0 + g))
          continue; /* a fresta é o papel em branco */
        /* no papel a luz é o próprio papel: quem se desenha é a sombra */
        const t =
          (0.74 -
            Math.min(0.42, resto * 1.15) +
            (onde === 0 ? 0.08 : 0) +
            (onde === 3 || onde === 5 ? 0.1 : 0) +
            (onde === 1 ? 0.08 : 0)) *
          (1 - luz * 0.94);
        if (t > 0.03) f.p(x, y, (0.95 + t * 1.5) * u, cor === 0 ? 1 : cor, t);
        if (b > 0.45 && luz > 0.15) f.p(x, y, 1.25 * u, 1, 0.6 * b);
        continue;
      }
      const t = luz * 0.94 + resto * 1.3 + 0.03;
      if (t < 0.05) continue;
      f.p(
        x,
        y,
        (0.78 + 1.35 * Math.sqrt(lim(t)) * (0.4 + 0.6 * lim(luz * 2 + 0.25))) * u,
        cor,
        lim(t * (cor ? 1.25 : 1)),
      );
    }
  }
}

/** As quinas da sala: a única linha que ela tem. */
function quinas(f: Folha, S: Sala, L: Sol) {
  const { u } = f;
  const risca = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, forca: number) => {
    ve(f, S, ax, ay, az);
    const [x0, y0] = [ex, ey];
    ve(f, S, bx, by, bz);
    const n = Math.max(2, Math.round(Math.hypot(ex - x0, ey - y0) / (5.4 * u)));
    for (let i = 0; i <= n; i++) {
      const v = i / n;
      /* em perspectiva o passo é no inverso da distância */
      const q = (v * az) / mist(bz, az, v);
      const [X, Y, Z] = [mist(ax, bx, q), mist(ay, by, q), mist(az, bz, q)];
      ve(f, S, X, Y, Z);
      const luz = luzEm(f, S, L, X, Y, Z - 0.004);
      f.p(ex, ey, (0.95 + luz * 0.8) * u, luz > 0.5 && !f.claro ? 0 : 1, lim(forca + luz * 0.6));
    }
  };
  const { W } = S;
  const alto = DEGRAU.alto * DEGRAU.quantos;
  for (const l of [-1, 1]) {
    risca(l * W, 0, 4.4, l * W, 0, DEGRAU.z, 0.34);
    risca(l * W, TETO, 4.4, l * W, TETO, FUNDO, 0.22);
    risca(l * W, alto, FUNDO, l * W, TETO, FUNDO, 0.3);
  }
  risca(-W, TETO, FUNDO, W, TETO, FUNDO, 0.22);
  for (let k = 0; k < DEGRAU.quantos; k++) {
    const z = DEGRAU.z + k * DEGRAU.fundo;
    risca(-W, (k + 1) * DEGRAU.alto, z, W, (k + 1) * DEGRAU.alto, z, 0.36);
  }
}

/** As frestas acesas: o dia do outro lado. */
function frestas(f: Folha, S: Sala, L: Sol) {
  const { u } = f;
  for (const [z0, g] of FRESTAS) {
    for (let k = 0; k <= 46; k++) {
      const y = (k / 46) * TETO;
      const n = g > 0.5 ? 9 : 3;
      for (let i = 0; i <= n; i++) {
        const z = z0 + (i / n) * g;
        const s = ve(f, S, -S.W, y, z);
        const passa = galho(f, z, y);
        const borda = i === 0 || i === n;
        if (f.claro) f.p(ex, ey, (borda ? 1.5 : 1.2) * u, 1, borda ? 0.9 : 0.12 + (1 - passa) * 0.75);
        else
          f.p(
            ex,
            ey,
            (borda ? 1.5 : 1.35 + 0.006 * s) * u,
            borda ? 1 : 0,
            borda ? 0.95 : (0.35 + passa * 0.65) * L.forca,
          );
      }
    }
    for (let k = 0; k < 6; k++) {
      ve(f, S, -S.W, ((k + 0.5) / 6) * TETO, z0 + g / 2);
      if (!f.claro) f.luz(ex, ey, (46 + g * 60) * u, 1, 0.32 * L.forca);
    }
  }
}

/** O ar dentro da lâmina: a claridade, os fios de luz e a poeira que sobe quando o som passa. */
function ar(f: Folha, S: Sala, L: Sol) {
  const { u } = f;
  const bruma = hora(f, BRUMA);
  const tarde = hora(f, TARDE);
  const alcance = Math.min(S.W * 2, TETO / L.desce);
  /** Põe `ex`, `ey` num ponto da lâmina; devolve falso se a luz já bateu em alguma coisa antes dali. */
  const dentro = (z: number, y: number, s: number) => {
    const [Y, Z] = [y - s * L.desce, z + s * L.vai];
    if (Y < 0 || Z > FUNDO || (Z > DEGRAU.z && Y < DEGRAU.alto * Math.ceil((Z - DEGRAU.z) / DEGRAU.fundo)))
      return false;
    ve(f, S, s - S.W, Y, Z);
    return true;
  };
  const [z0, g] = FRESTAS[0];
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 3; j++)
      if (dentro(z0 + g / 2, 1.1 + j * 1.6, ((i + 0.4) / 7) * alcance * 0.8))
        f.luz(
          ex,
          ey,
          (64 + i * 7 + bruma * 30) * u,
          tarde > 0.5 && i > 3 ? 2 : 1,
          (f.claro ? 0.02 : 0.11) * L.forca * (1 - i * 0.07),
        );
  /* os fios: a luz que passou entre uma folha e outra */
  for (let i = 0; i < 9; i++) {
    const y = 1.3 + (i / 8) * (TETO - 1.4);
    const z = z0 + g * (0.2 + 0.6 * acaso(i + 4));
    const passa = galho(f, z, y);
    if (passa < 0.25) continue;
    for (let k = 0; k < 74; k++) {
      const s = (k / 74) * alcance;
      if (!dentro(z, y, s)) break;
      const som = f.eco((s / (S.W * 2)) * 1.3);
      const vibra = Math.sin(s * 3.4 - f.t * 9 + i) * som * 13 * u;
      f.p(
        ex,
        ey + vibra,
        (0.8 + som * 0.5) * u,
        k % 3 ? 1 : 0,
        passa * L.forca * (0.42 + som * 0.4) * (1 - (k / 74) * 0.72),
      );
    }
  }
  for (let i = 0; i < 330; i++) {
    const a = acaso(i + 11);
    const [zf, gf] = FRESTAS[i % 5 ? 0 : 1];
    const s = acaso(i + 40) ** 1.2 * alcance;
    const sobe = f.t * (0.012 + a * 0.016);
    const y = ((acaso(i + 90) + sobe) % 1) * TETO;
    const z = zf + gf * (0.5 + 0.46 * Math.sin(f.t * 0.13 * (0.5 + a) + i));
    if (!dentro(z, y, s + Math.sin(f.t * 0.17 + i * 2) * 0.12)) continue;
    const som = f.eco((s / (S.W * 2)) * 1.3);
    const cintila = 0.35 + 0.65 * Math.max(0, Math.sin(f.t * (0.5 + a) + i * 2.4)) ** 3;
    f.p(
      ex,
      ey - som * a * 26 * u,
      (0.7 + a * 1.05 + som * 0.5) * u,
      i % 4 ? (f.claro ? 1 : 0) : 2,
      (0.24 + cintila * 0.66) * galho(f, z, y) * L.forca * (1 + bruma * 0.4),
    );
  }
}

/** A folha que entrou pela fresta: desce dentro da luz, girando, e pousa. */
const FOLHA = 35;
function folha(f: Folha, S: Sala, L: Sol) {
  const v = ((f.t + 20) % FOLHA) / 11;
  if (v > 1) return;
  const { u } = f;
  const q = lim(v * 1.12);
  const X = -S.W + 0.4 + q * S.W * 0.95 + Math.sin(q * 13) * 0.3 * (1 - q);
  const Y = Math.max(0.03, 3.6 * (1 - q) ** 1.1 + Math.sin(q * 17) * 0.16 * (1 - q));
  const Z = FRESTAS[0][0] + 0.4 + (X + S.W) * L.vai * 0.6;
  const s = ve(f, S, X, Y, Z);
  const [x0, y0] = [ex, ey];
  const a = q * 15;
  const abre = q >= 1 ? 0.3 : 0.25 + 0.75 * Math.abs(Math.cos(q * 12));
  const some = lim(v * 9) * lim((1 - v) * 9);
  for (let i = 0; i < 26; i++) {
    const r = Math.sqrt((i + 0.5) / 26);
    const [p, t] = [
      Math.cos(i * GIRO) * r * 0.17 * s,
      Math.sin(i * GIRO) * r * 0.075 * s * (1 - 0.4 * Math.cos(i * GIRO)),
    ];
    const [c, d] = [Math.cos(a), Math.sin(a)];
    f.p(x0 + p * c - t * d, y0 + (p * d + t * c) * abre, 1.35 * u, i % 3 ? 2 : f.claro ? 2 : 0, 0.92 * some);
  }
  ve(f, S, X, 0, Z);
  for (let i = -3; i <= 3; i++) f.p(ex + i * 3.2 * u, ey, 1.1 * u, 1, 0.5 * some * (1 - lim(Y / 2.5)));
}

/** Muito perto, fora de foco: o batente por onde se olha, e um ramo que entra por ele. */
function perto(f: Folha) {
  const { u, w } = f;
  const anda = -f.olhar * 28 * u;
  for (let i = 0; i < 8; i++) {
    const y = mist(f.topo + 10 * u, f.chao + 40 * u, i / 7);
    f.luz(w + 18 * u + anda, y, 54 * u, 1, f.claro ? 0.1 : 0.12);
  }
  for (let g = 0; g < 7; g++) {
    const a = 2.5 + g * 0.2 + Math.sin(f.t * 0.4 + g) * 0.03;
    const x = w + (10 - g * 21) * u + anda;
    const y = f.topo + (26 + g * g * 2.6) * u + Math.sin(f.t * 0.5 + g * 0.6) * 3 * u;
    for (let i = 0; i < 4; i++)
      f.luz(
        x + Math.cos(a) * i * 10 * u,
        y + Math.sin(a) * i * 13 * u,
        (17 - Math.abs(i - 1.5) * 4) * u,
        g % 3 ? 1 : 2,
        f.claro ? 0.13 : 0.17,
      );
  }
}

/** O andamento de verdade (0 a 1): o contrário da passagem macia. */
const andamento = (f: Folha) => 0.5 - Math.sin(Math.asin(1 - 2 * lim(f.ocupado)) / 3);
/** Onde está a frente de luz que atravessa o objeto (em fração dele, de -0,5 a 0,5, com folga dos lados). */
const frente = (f: Folha) => mist(-0.95, 1.05, andamento(f));

const cena: CenaViva = {
  chao(f) {
    const S = sala(f);
    const L = sol(f, S);
    rebater(f, S, L);
    superficies(f, S, L, S.y + (OLHO * S.F) / DEGRAU.z, f.chao + 66 * f.u);
  },
  lugar(f) {
    const S = sala(f);
    const L = sol(f, S);
    superficies(f, S, L, f.topo - 4 * f.u, S.y + (OLHO * S.F) / DEGRAU.z);
    quinas(f, S, L);
    frestas(f, S, L);
    ar(f, S, L);
    folha(f, S, L);
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'palavra:21', tamanho: 1.04 } /* a rosa: um instante bonito */,
    vazio: { gravura: 'palavra:1164', tamanho: 0.96 } /* a ânfora vazia, no meio da sala vazia */,
    ouvir: { gravura: 'palavra:15', tamanho: 0.98 } /* o gato, que ouve antes de todo mundo */,
    ler: { gravura: 'palavra:204', tamanho: 0.98 } /* a lâmpada de ler */,
    jogar: { gravura: 'palavra:516', tamanho: 0.84, sobe: 16 } /* o diamante, que brinca com a luz */,
  },
  pe: (f) => f.chao + 40 * f.u,
  /* é a poeira que já estava no ar, um pouco antes dele, na direção da fresta */
  materia: (f, a, b) => [f.lugar.x - (60 + a * 210) * f.u, mist(f.topo + 30 * f.u, f.chao, b)],
  tempos: [2.6, 1.6],
  viaja(f, g, mx, my, e, s) {
    /* quase não viaja: a poeira para no ar quando a luz a encontra, e toma forma */
    const v = 1 - e;
    if (f.indo > 0) {
      g.x -= v * v * (18 + s * 46) * f.u;
      g.y += Math.sin(s * TAU + v * 3) * v * 13 * f.u + (my - g.y) * v * v * v * 0.12;
      if (mx > g.x) g.a *= 0.6;
      return;
    }
    /* a luz seguiu adiante: o que sobra boia e se apaga */
    g.x += v * v * (30 + s * 60) * f.u;
    g.y -= v * (6 + s * 34) * f.u;
  },
  mexe(f, g, x, y, s, l) {
    const claridade = f.claro;
    /* a luz vem da esquerda e de cima: o lado de lá do objeto fica na sombra, em índigo */
    const naLuz = liso(0.62 - x * 0.95 - y * 0.35);
    const folhas = Math.sin(y * 9 + x * 5 + Math.sin(f.t * 0.5) * 1.2) + Math.sin(y * 15 - x * 8 + f.t * 0.31);
    const sombra = 1 - 0.34 * liso(folhas - 0.35);
    const som = f.eco(0.35 + x * 0.3);
    g.x += Math.sin(y * 24 - f.t * 9) * som * l * 0.02;
    const forte = g.a > 0.7;
    const luz = (forte ? 0.5 : 0.3) + naLuz * (forte ? 0.55 : 0.5) * sombra;
    if (g.cor === 0 && !claridade && luz < 0.58) g.cor = 1;
    if (claridade) g.a = lim((forte ? 0.98 : 0.62) * (1.12 - naLuz * sombra * 0.42));
    else g.a = lim(luz + (g.cor === 1 ? 0.22 : 0) + som * 0.2);
    g.r *= 0.92 + naLuz * 0.2;
    if (f.ocupado > 0.996) {
      /* pousado, a lâmina ainda volta de vez em quando e passa por ele, estreita */
      const passa = Math.exp(-(((x + y * 0.28 + 0.9 - ((f.t * 0.11) % 2.6)) / 0.075) ** 2));
      g.a = lim(g.a + passa * 0.42);
      g.r *= 1 + passa * 0.24;
      if (passa > 0.5 && !claridade) g.cor = 0;
      return;
    }
    const d = frente(f) - x - y * 0.28 - (s - 0.5) * 0.09;
    const naFrente = Math.exp(-((d / 0.085) ** 2));
    if (f.indo > 0) {
      if (d < -0.08) g.a = 0;
      else g.a = lim(g.a * liso((d + 0.08) / 0.16) + naFrente * 0.7);
    } else {
      /* ao sair, é a sombra que o atravessa, do mesmo lado */
      const v = mist(-0.95, 1.05, 1 - andamento(f)) - x - y * 0.28;
      if (v > 0) g.a *= lim(1 - v * 5);
    }
    g.r *= 1 + naFrente * 0.4;
    if (naFrente > 0.4 && !claridade) g.cor = 0;
  },
};
export default cena;
