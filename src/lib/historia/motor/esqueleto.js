import { andaMola, passoDaMola } from './atuacao.js';

/**
 * O ESQUELETO: a cada quadro, a conta de onde está cada peça do desenho. Sem tela e sem placa de vídeo (é por isso que dá
 * para testar); `boneco.js` diz quais partículas pertencem a cada peça e o motor lê a tabela `o` que sai daqui.
 *
 * O que é da peça (`m`) é a atuação: a pose que ela quer. O que é daqui é a física: o que está solto (cabelo, orelha,
 * rabo, saia, mão) fica para trás quando o corpo sai, passa do ponto quando ele para e se acomoda. Vale para todas as
 * cenas de uma vez, inclusive as que ainda serão desenhadas.
 */

/** Peças por cena e linhas por peça na textura que a placa lê (ver `osso` em `motor.js`). */
export const PECAS = 36,
  LINHAS = 24;
const GR = Math.PI / 180;

/* Quanto cada parte é solta: oscilações por segundo, amortecimento, e quanto o tranco do corpo a puxa. */
const SOLTAS = [
  [/^orelha/, [2.5, 0.34, 1.7]],
  [/^(cabelo|crina|barba|juba)/, [1.6, 0.46, 1.1]],
  [/^(rabo|cauda)/, [1.7, 0.36, 1.3]],
  [/^(saia|vestido|aba|veu|lenco|avental|capa)/, [1.3, 0.55, 1]],
  [/^(fita|laco|etiqueta|corrente|antena|pena|luva)/, [2.7, 0.32, 1.4]],
  [/^(mao|pata|pe|bota|dedo)[A-Z0-9]?$/, [2.4, 0.5, 0.9]],
  [/^(braco|bE|bD|perna|asa|leque)/, [2.3, 0.6, 0.7]],
  [/^(cabeca|pescoco)/, [2.6, 0.7, 0.35]],
];
/** Peça curtinha não vira chicote: o tranco é dividido por pelo menos isto (pontos da imagem). */
const MENOR_BRACO = 60;
/** Mais que isto e o traço se rasga na emenda. */
const TETO_DA_MOLA = 13;

export const folga = (b) => {
  if (b.solto !== undefined) return b.solto || null;
  if (!b.pai || !b.v || b.sr) return null;
  const s = SOLTAS.find(([nome]) => nome.test(b.n));
  return s ? s[1] : null;
};

/** Para onde a peça aponta a partir da junta (unitário) e até onde vai. */
const membro = (b) => {
  const p = Array.isArray(b.p[0]) ? b.p[0] : b.p;
  let x = 0,
    y = 0;
  if (b.d) [x, y] = b.d;
  else
    for (let i = 0; i < p.length; i += 2) {
      x += p[i] - b.v[0];
      y += p[i + 1] - b.v[1];
    }
  const m = Math.hypot(x, y) || 1;
  return [x / m, y / m, Math.max(MENOR_BRACO, b.L || b.r || 60)];
};

/** Numera as peças, acha os pais e a função que diz quanto cada ponto acompanha a dobra (0 na junta, 1 na ponta). */
export function prepararPecas(ps) {
  const id = {};
  ps.forEach((b, i) => {
    b.i = i + 1;
    id[b.n] = b;
  });
  for (const b of ps) {
    b.f = [];
    for (let q = b.pai; q; q = id[q].pai) b.f.push(id[q]);
    const [vx, vy] = b.v || [0, 0],
      e = b.e || 1,
      L0 = b.L0 || 0;
    b.d2 = b.d
      ? (X, Y) =>
          Math.pow(Math.min(1, Math.max(0, ((X - vx) * b.d[0] + (Y - vy) * b.d[1]) / Math.hypot(...b.d) - L0) / b.L), e)
      : b.r
        ? (X, Y) => Math.pow(Math.min(1, Math.max(0, Math.hypot(X - vx, Y - vy) - L0) / b.r), e)
        : () => 1;
  }
  return id;
}

const VAZIO = {};

/**
 * A articulação de uma cena. `medidas` são as do desenho na tela (`k`, `cx`, `cy`, `y`, `sw`, `sh`); `clima()` acelera ou
 * acalma o tempo da cena e `voz()` é o volume da narração agora.
 */
export function criarEsqueleto(ps, medidas, { cena, z0 = 10, nev = 1, parado = false, clima, voz, malha } = {}) {
  const { k, cx, cy, y } = medidas,
    N = PECAS;
  /* o movimento de cada peça neste quadro, num lugar só: os filhos leem os pais daqui */
  const ang = new Float32Array(N),
    onA = new Float32Array(N),
    onF = new Float32Array(N),
    onL = new Float32Array(N),
    dx = new Float32Array(N),
    dy = new Float32Array(N),
    ex = new Float32Array(N).fill(1),
    ey = new Float32Array(N).fill(1),
    mola = new Float64Array(N * 6),
    P = { xx: 1, xv: 0, vx: 0, vv: 1 };
  const soltas = ps.map((b) => {
    const s = folga(b);
    if (!s || !b.f.length) return null;
    const [ux, uy, L] = membro(b);
    return { f: s[0], z: s[1], g: s[2], ux, uy, L, peso: b.f.map((q) => q.d2(b.v[0], b.v[1])) };
  });
  const R = {
    t: 0,
    g: 0,
    v: 0,
    vai: 1,
    fase: 0,
    dist: 0,
    rit: 0,
    ritA: 0,
    /** Quem conta uma história gesticula mais enquanto fala: perto de 0,85 no silêncio, até 1,25 na voz cheia. */
    animo: 1,
    z0,
    o: new Float32Array(N * LINHAS),
    q: new Float32Array(N * LINHAS),
    mq: [0, 0, 0, 0],
    nova: 1,
    nev,
  };

  /* Onde o corpo levou a junta desta peça, e quanto a girou: os pais, da ponta para a raiz, como na placa. */
  let jx = 0,
    jy = 0,
    ja = 0;
  const levar = (b, s) => {
    jx = b.v[0];
    jy = b.v[1];
    ja = 0;
    for (let j = 0; j < b.f.length; j++) {
      const q = b.f[j],
        i = q.i,
        w = s.peso[j],
        a = (ang[i] + onA[i] * Math.sin(onF[i] - onL[i] * w)) * w * GR,
        vx = q.v ? q.v[0] : 0,
        vy = q.v ? q.v[1] : 0,
        c = Math.cos(a),
        n = Math.sin(a),
        X = (jx - vx) * (1 + (ex[i] - 1) * w),
        Y = (jy - vy) * (1 + (ey[i] - 1) * w);
      jx = vx + c * X - n * Y + dx[i] * w;
      jy = vy + n * X + c * Y + dy[i] * w;
      ja += a;
    }
  };

  const calc = (dt, comeca) => {
    const o = R.o,
      g = R.g;
    o.fill(0);
    let fx = 0,
      fy = 0;
    for (let n = 0; n < ps.length; n++) {
      const b = ps[n],
        m = (b.m && b.m(R.t, R, g)) || VAZIO,
        v0 = b.v ? b.v[0] : 0,
        v1 = b.v ? b.v[1] : 0,
        i = b.i,
        s = soltas[n];
      if (b.fig) {
        fx = m.x || 0;
        fy = m.y || 0;
      }
      let a = (m.o || 0) * g;
      if (s) {
        levar(b, s);
        const j = i * 6;
        if (comeca) {
          mola[j] = ja;
          mola[j + 2] = jx;
          mola[j + 4] = jy;
          mola[j + 1] = mola[j + 3] = mola[j + 5] = 0;
        } else if (dt) {
          passoDaMola(s.f, s.z, dt, P);
          andaMola(mola, j, ja, P);
          andaMola(mola, j + 2, jx, P);
          andaMola(mola, j + 4, jy, P);
        }
        /* o atraso da ponta: o que a junta girou e ainda não chegou, mais o tranco de lado sobre o comprimento */
        const lado = (s.ux * (mola[j + 4] - jy) - s.uy * (mola[j + 2] - jx)) / s.L,
          d = (mola[j] - ja + s.g * lado) / GR;
        a += TETO_DA_MOLA * Math.tanh(d / TETO_DA_MOLA);
      }
      ang[i] = a;
      onA[i] = (m.a || 0) * g;
      onF[i] = m.f || 0;
      onL[i] = m.l || 0;
      dx[i] = (m.x || 0) * g + (m.X || 0);
      dy[i] = (m.y || 0) * g + (m.Y || 0);
      ex[i] = m.sx ?? 1;
      ey[i] = m.sy ?? 1;

      let q = i * 4;
      o[q] = (v0 - cx) * k;
      o[q + 1] = (cy - v1) * k + y;
      o[q + 2] = -a * GR;
      o[q + 3] = m.al ?? 1;
      q += N * 4;
      o[q] = -onA[i] * GR;
      o[q + 1] = onF[i];
      o[q + 2] = onL[i];
      o[q + 3] = m.fo ?? m.f ?? 0;
      q += N * 4;
      o[q] = dx[i] * k;
      o[q + 1] = -dy[i] * k;
      o[q + 2] = ex[i];
      o[q + 3] = ey[i];
      q += N * 4;
      if (m.W) {
        o[q] = -m.W * k;
        o[q + 1] = -(m.anda || 0) * k;
        o[q + 3] = ((m.x0 || 0) - cx) * k;
      } else if (m.H) {
        o[q] = m.H * k;
        o[q + 1] = (m.sobe || 0) * k;
        o[q + 2] = (m.lado || 0) * k;
        o[q + 3] = (cy - (m.y0 || 0)) * k + y;
      }
      q += N * 4;
      if (m.gx || m.gy) {
        o[q] = (m.gx || 0) * k * g;
        o[q + 1] = (m.gy || 0) * k * g;
        o[q + 2] = (m.kx ?? 0.03) / k;
        o[q + 3] = (m.ky ?? 0) / k;
      }
      q += N * 4;
      o[q] = (m.gira || 0) * GR;
      o[q + 1] = m.bd ?? 0.11;
      o[q + 2] = m.dz || 0;
      o[q + 3] = m.oc ?? (b.chao || (b.sr && (b.z || 0) < 0) ? 1 : 0);
    }
    if (malha) {
      const iw = 1 / (k * malha[0]),
        ih = 1 / (k * malha[1]),
        r = R.mq;
      r[0] = (cx - fx * g) * k * iw;
      r[1] = (cy - fy * g) * k * ih + y * ih;
      r[2] = iw;
      r[3] = -ih;
    }
  };

  R.passo = (dt) => {
    if (parado) {
      dt = 0;
      R.t = 8;
    }
    /* pausar e retomar freiam e aceleram o tempo da cena; as molas seguem no tempo de verdade e se acomodam */
    R.v += (R.vai - R.v) * (1 - Math.exp(-dt * 3));
    R.ritA += (R.rit - R.ritA) * (1 - Math.exp(-dt * 1.4));
    R.animo += (0.85 + 0.55 * Math.min(0.72, voz ? voz() : 0.27) - R.animo) * (1 - Math.exp(-dt * 2.2));
    const d = dt * R.v * (0.72 + 0.8 * (clima ? clima() : 0.35));
    R.t += d;
    const u = Math.min(1, R.t / 2.4);
    R.g = parado ? 0 : u * u * (3 - 2 * u);
    if (cena) cena(R, d);
    R.q.set(R.o);
    calc(dt, R.nova);
    if (R.nova) {
      R.q.set(R.o);
      R.nova = 0;
    }
  };
  R.zera = () => {
    R.t = R.g = R.fase = R.dist = R.v = R.ritA = 0;
    R.vai = 1;
    R.nova = 1;
  };
  return R;
}
