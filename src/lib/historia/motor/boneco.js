import { CENAS } from './todasAsCenas.js';

/* ===== boneco: anima um desenho parado =====
   Cada peça tem um contorno (em pontos da imagem), uma junta e um pai. O movimento é contínuo: nada de trocar pose. */
const MA_ = 4,
  GR = Math.PI / 180;
export function boneco(
  { S, THREE, parado: still },
  st,
  ps,
  { z, cena, atras, fora, cam, rel = 0.5, nev, zf, bd } = {},
) {
  if (atras || fora)
    ps = [
      {
        n: '_f',
        chao: 1,
        bl: 0,
        p: [-9, -9, st.mp.sw + 9, -9, st.mp.sw + 9, st.mp.sh + 9, -9, st.mp.sh + 9],
        m: () => ({ oc: 1 }),
      },
      ...ps,
    ];
  const { k, cx, cy, y, sw, sh } = st.mp,
    N = st.N,
    NB = 36,
    gw = Math.ceil(sw / MA_) + 1,
    gh = Math.ceil(sh / MA_) + 1,
    id = {},
    cv = document.createElement('canvas');
  cv.width = gw;
  cv.height = gh;
  const x = cv.getContext('2d', { willReadFrequently: true });
  ps.forEach((b, i) => {
    b.i = i + 1;
    id[b.n] = b;
  });
  ps.forEach((b) => {
    b.f = [];
    for (let q = b.pai; q; q = id[q].pai) b.f.push(id[q]);
  });
  const raster = (L, bl) => {
    x.clearRect(0, 0, gw, gh);
    x.fillStyle = '#fff';
    for (const p of L) {
      if (!p.length) continue;
      x.beginPath();
      for (let i = 0; i < p.length; i += 2) x[i ? 'lineTo' : 'moveTo'](p[i] / MA_, p[i + 1] / MA_);
      x.closePath();
      x.fill();
    }
    const d = x.getImageData(0, 0, gw, gh).data;
    let a = new Float32Array(gw * gh);
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
    const r = Math.round(bl / MA_);
    if (r > 0)
      for (let v = 0; v < 2; v++)
        for (const [n, m, p, q] of [
          [gh, gw, gw, 1],
          [gw, gh, 1, gw],
        ]) {
          const o = new Float32Array(a.length);
          for (let j = 0; j < n; j++) {
            let s = 0;
            const g = (i) => a[j * p + Math.min(m - 1, Math.max(0, i)) * q];
            for (let i = -r; i <= r; i++) s += g(i);
            for (let i = 0; i < m; i++) {
              o[j * p + i * q] = s / (2 * r + 1);
              s += g(i + r + 1) - g(i - r);
            }
          }
          a = o;
        }
    return a;
  };
  const borra = (a, r) => {
    for (let v = 0; v < 2; v++)
      for (const [n, m, p, q] of [
        [gh, gw, gw, 1],
        [gw, gh, 1, gw],
      ]) {
        const o = new Float32Array(a.length);
        for (let j = 0; j < n; j++) {
          let s = 0;
          const g = (i) => (i < 0 || i >= m ? 0 : a[j * p + i * q]);
          for (let i = 0; i <= r; i++) s += g(i);
          for (let i = 0; i < m; i++) {
            o[j * p + i * q] = s;
            s += g(i + r + 1) - g(i - r);
          }
        }
        a = o;
      }
    return a;
  };
  const poli = (b) => (Array.isArray(b.p[0]) ? b.p : [b.p]);
  for (const b of ps) {
    const L = poli(b).slice();
    for (const c of ps) if (c.f.includes(b)) L.push(...poli(c));
    b.LL = L;
    b.m0 = raster(L, b.bl ?? 8);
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
  const at = (a, X, Y) => {
    const u = X / MA_,
      v = Y / MA_,
      i = u | 0,
      j = v | 0,
      f = u - i,
      g = v - j,
      q = j * gw + i;
    return (a[q] * (1 - f) + a[q + 1] * f) * (1 - g) + (a[q + gw] * (1 - f) + a[q + gw + 1] * f) * g;
  };
  /* a figura ganha volume: quanto mais longe do contorno, mais perto de quem olha */
  let inc = null;
  const per = atras && raster(atras, 4);
  if (atras) {
    inc = raster(atras, 0);
    const D = inc,
      R0 = 15;
    for (let i = 0; i < D.length; i++) D[i] = D[i] > 0.5 ? 99 : 0;
    for (let v = 0; v < 2; v++)
      for (let q = 0; q < D.length; q++) {
        const i = v ? D.length - 1 - q : q,
          s = v ? 1 : -1,
          X = i % gw,
          Y = (i / gw) | 0;
        if (!D[i]) continue;
        let a = D[i];
        if (X + s >= 0 && X + s < gw) a = Math.min(a, D[i + s] + 1);
        if (Y + s >= 0 && Y + s < gh) {
          a = Math.min(a, D[i + s * gw] + 1);
          if (X > 0 && X < gw - 1) a = Math.min(a, D[i + s * gw - 1] + 1.41, D[i + s * gw + 1] + 1.41);
        }
        D[i] = a;
      }
    for (let i = 0; i < D.length; i++) D[i] = Math.min(1, D[i] / R0);
  }
  const at1 = (a, X, Y) => Math.min(1, at(a, X, Y)),
    w = new Float32Array(N * 4),
    peso = (b, X, Y) => at1(b.m1, X, Y) * b.d2(X, Y),
    EC = new Uint8Array(N),
    TF = new Uint8Array(gw * gh),
    TC = new Uint8Array(gw * gh),
    TT_ = TC,
    cod = (b, v) => b.i + Math.min(0.998, v);
  const ZZ = new Float32Array(N),
    ZC = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const X = Math.min(sw - 1, st.X[i]),
      Y = Math.min(sh - 1, st.Y[i]);
    let m = null,
      mv = 0.02;
    for (const b of ps) {
      const v = at(b.m0, X, Y);
      if (
        v > 0.02 &&
        (!m ||
          (m.n == '_f' || (m.chao && !b.chao)
            ? v > 0.3
            : b.chao && !m.chao
              ? mv < 0.3
              : b.f.includes(m)
                ? v > 0.04
                : v > mv + (m.f.includes(b) ? 9 : 0)))
      ) {
        m = b;
        mv = v;
      }
    }
    EC[i] = m ? m.i : 0;
    const cg = ((Y / MA_) | 0) * gw + ((X / MA_) | 0);
    (m && m.chao ? TC : TF)[cg] = 1;
  }
  /* a dobra só afrouxa onde uma peça encosta em outra tinta da figura; na beirada do desenho ela vai inteira */
  for (const b of ps) {
    const T = b.chao ? TT_ : TF,
      L = b.LL,
      bl = b.bl ?? 8;
    if (b.chao || !bl) {
      b.m1 = b.m0;
      continue;
    }
    const M = raster(L, 0),
      A = new Float32Array(M.length),
      D = new Float32Array(M.length);
    for (let i = 0; i < M.length; i++) {
      D[i] = T[i] ? 1 : 0;
      A[i] = T[i] ? M[i] : 0;
    }
    const R = Math.max(1, Math.round(bl / MA_)),
      bxa = borra(A, R),
      bxd = borra(D, R);
    for (let i = 0; i < M.length; i++) bxa[i] = bxd[i] > 1e-4 ? bxa[i] / bxd[i] : M[i];
    b.m1 = bxa;
  }
  for (let i = 0; i < N; i++) {
    const X = Math.min(sw - 1, st.X[i]),
      Y = Math.min(sh - 1, st.Y[i]);
    let m = EC[i] ? ps[EC[i] - 1] : null;
    if (per && m && m.n == '_f' && at(per, X, Y) > 0.05) m = null;
    if (m) {
      let c = 0;
      for (const b of [m, ...m.f]) {
        const v = b.chao ? Math.max(0.01, peso(b, X, Y)) : peso(b, X, Y);
        if (v > 0.004 && c < 4) w[i * 4 + c++] = cod(b, v);
      }
    }
    let Z = null;
    for (let q = m; q && Z == null; q = q.pai && id[q.pai]) Z = q.z ?? null;
    Z =
      typeof Z == 'function'
        ? Z(X, Y)
        : (Z ?? (zf != null && per && !(m && (m.chao || m.sr)) && at(per, X, Y) > 0.05 ? zf : z ? z(X, Y, m) : 0));
    let rz = m;
    while (rz && rz.pai) rz = id[rz.pai];
    const den = per && at(per, X, Y) > 0.05,
      ex = m && m.z != null;
    ZC[i] =
      m && m.sr ? 10 + m.i : ex && m.z !== zf ? 60 + m.i : (rz && rz.fig) || (den && !(m && m.chao)) || ex ? 1 : 0;
    const fig = ZC[i] == 1;
    if (inc && fig) {
      const d = Math.min(1, at(inc, X, Y));
      Z += rel * Math.sqrt(1 - (1 - d) * (1 - d));
    }
    ZZ[i] = Z;
    if (m && m.bo) {
      st.p[i * 4] += (Math.random() + Math.random() - 1) * m.bo * k;
      st.p[i * 4 + 1] += (Math.random() + Math.random() - 1) * m.bo * k;
    }
  }
  /* dentro da mesma camada a profundidade muda sem degrau: é o que impede o desenho de se partir quando a câmera anda */
  for (const c of new Set(ZC)) {
    let a = new Float32Array(gw * gh),
      n = new Float32Array(gw * gh);
    for (let i = 0; i < N; i++)
      if (ZC[i] == c) {
        const q = ((Math.min(sh - 1, st.Y[i]) / MA_) | 0) * gw + ((Math.min(sw - 1, st.X[i]) / MA_) | 0);
        a[q] += ZZ[i];
        n[q]++;
      }
    for (let i = 0; i < a.length; i++)
      if (n[i]) {
        a[i] /= n[i];
        n[i] = 1;
      }
    const bx = (v, r) => {
        for (const [A, B, p, q] of [
          [gh, gw, gw, 1],
          [gw, gh, 1, gw],
        ]) {
          const o = new Float32Array(v.length);
          for (let j = 0; j < A; j++) {
            let t = 0;
            const g = (i) => (i < 0 || i >= B ? 0 : v[j * p + i * q]);
            for (let i = 0; i <= r; i++) t += g(i);
            for (let i = 0; i < B; i++) {
              o[j * p + i * q] = t;
              t += g(i + r + 1) - g(i - r);
            }
          }
          v = o;
        }
        return v;
      },
      R1 = c == 1 ? 3 : c ? 1 : 6;
    for (let v = 0; v < 2; v++) {
      a = bx(a, R1);
      n = bx(n, R1);
    }
    for (let i = 0; i < N; i++)
      if (ZC[i] == c) {
        const X = Math.min(sw - 1, st.X[i]),
          Y = Math.min(sh - 1, st.Y[i]),
          u = at(n, X, Y);
        st.p[i * 4 + 2] = (u > 1e-3 ? at(a, X, Y) / u : ZZ[i]) + st.p[i * 4 + 2] * 0.25;
      }
  }
  /* a beirada reta da imagem se desfaz em poeira, em vez de terminar num corte */
  if (bd)
    for (let i = 0; i < N; i++) {
      const X = st.X[i];
      if (ZC[i] || X >= 800) continue;
      const e = X < 400 ? -1 : 1,
        d = Math.max(0, (e < 0 ? X : 800 - X) - 10);
      if (d < 46) {
        const f = 1 - d / 46;
        if (Math.random() < f * 0.75) {
          const q = Math.random();
          st.p[i * 4] += e * q * q * 70 * f * k;
          st.p[i * 4 + 1] += (Math.random() - 0.5) * 16 * f * k;
        }
      }
    }
  /* poeira solta no ar, da frente ao fundo: calma quando a voz é calma, avança quando ela sobe */
  {
    const hh = sh * k,
      W = Math.min(S.VW * 1.02, sw * k * 1.9);
    for (let i = 0; i < N; i += S.phone ? 100 : 120) {
      st.p[i * 4] = (i / N - 0.5) * W;
      st.p[i * 4 + 1] = y + (Math.random() - 0.46) * hh * 1.02;
      st.p[i * 4 + 2] = -5 + 10 * Math.random();
      st.p[i * 4 + 3] = 0.8 + Math.random() * 0.5;
      st.c[i] = Math.random() < 0.3 ? 1 : 0;
      w.fill(0, i * 4, i * 4 + 4);
      ZC[i] = 99;
    }
  }
  st.cls = ZC;
  /* silhueta: o que passa por trás da figura some */
  let tex = null;
  if (atras || fora) {
    const a = raster(atras || [], 4),
      b = raster(fora || [], 2),
      d = new Uint8Array(a.length * 4);
    for (let i = 0; i < a.length; i++) {
      d[i * 4] = a[i] * 255;
      d[i * 4 + 1] = b[i] * 255;
    }
    tex = new THREE.DataTexture(d, gw, gh, THREE.RGBAFormat);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
  }
  const R = {
    w,
    tex,
    t: 0,
    g: 0,
    v: 0,
    vai: 1,
    fase: 0,
    dist: 0,
    rit: 0,
    ritA: 0,
    z0: cam ? cam(0).z : 10,
    o: new Float32Array(NB * 24),
    q: new Float32Array(NB * 24),
    mq: [0, 0, 0, 0],
    nova: 1,
    nev: nev ?? 1,
  };
  const calc = () => {
    const o = R.o,
      g = R.g;
    o.fill(0);
    const M = (i, l, a, b, c, d) => o.set([a, b, c, d], (l * NB + i) * 4);
    let fx = 0,
      fy = 0;
    for (const b of ps) {
      const m = b.m ? b.m(R.t, R, g) || {} : {},
        v = b.v || [0, 0],
        i = b.i;
      if (b.fig) {
        fx = m.x || 0;
        fy = m.y || 0;
      }
      M(i, 0, (v[0] - cx) * k, (cy - v[1]) * k + y, -(m.o || 0) * g * GR, m.al ?? 1);
      M(i, 1, -(m.a || 0) * g * GR, m.f || 0, m.l || 0, m.fo ?? m.f ?? 0);
      M(i, 2, ((m.x || 0) * g + (m.X || 0)) * k, -((m.y || 0) * g + (m.Y || 0)) * k, m.sx ?? 1, m.sy ?? 1);
      if (m.H) M(i, 3, m.H * k, (m.sobe || 0) * k, (m.lado || 0) * k, (cy - (m.y0 || 0)) * k + y);
      if (m.W) M(i, 3, -m.W * k, -(m.anda || 0) * k, 0, ((m.x0 || 0) - cx) * k);
      if (m.gx || m.gy) M(i, 4, (m.gx || 0) * k * g, (m.gy || 0) * k * g, (m.kx ?? 0.03) / k, (m.ky ?? 0) / k);
      M(i, 5, (m.gira || 0) * GR, m.bd ?? 0.11, m.dz || 0, m.oc ?? (b.chao || (b.sr && (b.z || 0) < 0) ? 1 : 0));
    }
    const iw = 1 / (k * (gw - 1) * MA_),
      ih = 1 / (k * (gh - 1) * MA_);
    R.mq = [(cx - fx * g) * k * iw, (cy - fy * g) * k * ih + y * ih, iw, -ih];
  };
  R.passo = (dt) => {
    if (still) {
      dt = 0;
      R.t = 8;
    }
    R.v += (R.vai - R.v) * (1 - Math.exp(-dt * 3));
    R.ritA += (R.rit - R.ritA) * (1 - Math.exp(-dt * 1.4));
    const d = dt * R.v * (0.72 + 0.8 * S.clima);
    R.t += d;
    R.g = still ? 0 : R.t < 2.4 ? Math.pow(Math.min(1, R.t / 2.4), 2) * (3 - 2 * Math.min(1, R.t / 2.4)) : 1;
    cena?.(R, d);
    R.q.set(R.o);
    calc();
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
  st.rig = R;
  return st;
}

/* camadas: recortes de outras cenas viram fundo distante ou primeiro plano, com pouca partícula e foco macio */
export async function montaCena(ctx, k, b) {
  const { S } = ctx,
    hImg = ctx.imagem;
  const C = CENAS[k],
    X = C.mais || [],
    m = await hImg('cenas'),
    n = +k.slice(1),
    B = X.map((e) => {
      const p = e.p,
        xs = p.filter((_, i) => !(i % 2)),
        ys = p.filter((_, i) => i % 2);
      return {
        x: Math.min(...xs) - 4,
        y: Math.min(...ys) - 4,
        w: Math.max(...xs) - Math.min(...xs) + 8,
        h: Math.max(...ys) - Math.min(...ys) + 8,
      };
    }),
    L = B.reduce((a, q) => a + q.w + 12, 800);
  const c = document.createElement('canvas');
  c.width = L;
  c.height = 538;
  const x = c.getContext('2d');
  x.drawImage(m, (n % 3) * 800, ((n / 3) | 0) * 538, 800, 538, 0, 0, 800, 538);
  let u = 806;
  const ps = C.ps.slice();
  X.forEach((e, i) => {
    const q = B[i],
      p = e.p,
      cx = (e.c % 3) * 800,
      cy = ((e.c / 3) | 0) * 538;
    x.save();
    x.beginPath();
    for (let j = 0; j < p.length; j += 2) x[j ? 'lineTo' : 'moveTo'](p[j] - q.x + u, p[j + 1]);
    x.clip();
    x.globalAlpha = e.ds ?? 0.5;
    x.drawImage(m, cx + q.x, cy + q.y, q.w, q.h, u, q.y, q.w, q.h);
    x.restore();
    const v = [e.v[0] - q.x + u, e.v[1]],
      s = e.s,
      f = e.fl ? -1 : 1;
    ps.push({
      n: 'x' + i,
      sr: 1,
      chao: e.z < 0 ? 1 : 0,
      z: e.z,
      bo: e.bo,
      bl: 0,
      p: [u - 3, q.y - 3, u + q.w + 3, q.y - 3, u + q.w + 3, q.y + q.h + 3, u - 3, q.y + q.h + 3],
      v,
      m: (t, R) => ({ X: e.x - v[0], Y: e.y - v[1], sx: s * f, sy: s, ...e.m?.(t, R) }),
    });
    u += q.w + 12;
  });
  const e = S.tinta(c, 0, 0, L, 538, { ...b, h: b.h * 1.05, pose: 1, larg: 800 });
  return e && boneco(ctx, e, ps, C);
}
