/**
 * AS FORMAS DO SINAL (openspec `visual-sinal`): a onda, a palavra, o anel que mede, os objetos e a curva da memória, feitos
 * com os pontos do motor ao lado (`motor.js`). Veio do protótipo "Frasy Sinal", já validado; quem chama é o `palcoDoApp.ts`,
 * nenhuma tela fala com este arquivo. A ordem em que os pontos saem daqui não importa: é o motor que casa uma forma com a outra.
 */
import { naOrdem, ordemDosPontos } from './contas';

export function acrescentarFormas(S, THREE, Tema) {
  const N = S.N,
    phone = S.phone,
    R0 = Math.random,
    mk = S.mk,
    set = S.set,
    G = () => (R0() + R0() + R0() - 1.5) * 0.67;
  /* O ACASO QUE NÃO MUDA: o ponto `i` sorteia sempre o mesmo número. Numa FAMÍLIA (o anel que mede, a conversa a dois, a curva
     da memória) a forma nova é quase a de antes, e com isto cada ponto fica no papel dele: só anda quem tem para onde ir. */
  const Q3 = new Float32Array(N * 3).map(() => R0()),
    fixo = (i, k) => Q3[(i * 3 + k * 4001) % (N * 3)],
    fixoG = (i, k) => (fixo(i, k) + fixo(i, k + 1) + fixo(i, k + 2) - 1.5) * 0.67;
  S.wave = ({
    y = -1.6,
    z0 = 1,
    z1 = -8,
    amp = 1,
    w = 1.35,
    rows = phone ? 44 : 74,
    rise = 0.32,
    hot = 0,
    env = 2.2,
  } = {}) => {
    const s = mk();
    for (let i = 0; i < N; i++) {
      const r = (i % rows) / rows,
        z = z0 + (z1 - z0) * r,
        x = (i / N - 0.5) * S.VW * w * (1 + Math.max(0, -z) * 0.1);
      set(
        s,
        i,
        x + R0() * 0.01,
        y - z * rise,
        z,
        amp * (0.22 + Math.exp(-Math.pow((x / S.VW) * env, 2))),
        R0() < hot ? 1 : 0,
      );
    }
    return s;
  };
  S.line = ({ y = 1.4, amp = 0.5, th = 0.05, hot = 0.05, x0 = -0.56, x1 = 0.56 } = {}) => {
    const s = mk();
    for (let i = 0; i < N; i++) {
      const u = i / N,
        q = G();
      set(
        s,
        i,
        (x0 + (x1 - x0) * u) * S.VW,
        y + q * th,
        q * 1.2,
        amp * (0.15 + Math.exp(-Math.pow((u - 0.5) * 3.4, 2))) * (0.35 + R0() * 0.9),
        R0() < hot ? 1 : 0,
      );
    }
    return s;
  };
  S.sample = (lines, W = 2200, H = 900, fn = Tema.fonte) => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true }),
      f = (z) => {
        x.font = `600 ${z}px "${fn}",Geist,"Hiragino Sans","Noto Sans CJK JP","Noto Sans JP","Noto Sans",sans-serif`;
        try {
          x.letterSpacing = -z * (fn == 'Geist' ? 0.03 : 0.01) + 'px';
        } catch {
          /* navegador sem espaçamento de letra no canvas: a palavra sai um pouco mais larga */
        }
      },
      wd = (l) => l.reduce((a, r) => a + x.measureText(r[0]).width, 0);
    f(100);
    const mw = Math.max(...lines.map(wd)),
      z = Math.min(((W - 60) / mw) * 100, (H - 40) / lines.length / 1.14);
    f(z);
    x.textBaseline = 'middle';
    lines.forEach((l, i) => {
      let q = (W - wd(l)) / 2;
      const y = H / 2 + (i - (lines.length - 1) / 2) * z * 1.08;
      for (const r of l) {
        x.fillStyle = r[1] ? '#f00' : '#00f';
        x.fillText(r[0], q, y);
        q += x.measureText(r[0]).width;
      }
    });
    const d = x.getImageData(0, 0, W, H).data,
      o = [];
    for (let i = 0; i < W; i += 2)
      for (let j = 0; j < H; j += 2) {
        const k = (j * W + i) * 4;
        if (d[k + 3] > 130) o.push(i - W / 2, H / 2 - j, d[k] > 128 ? 1 : 0);
      }
    return { o, n: o.length / 3, z, W };
  };
  S.wrap = (t, n) => {
    const o = [''];
    for (const w of t.split(' ')) {
      const k = o.length - 1;
      if (o[k] && (o[k] + ' ' + w).length > n) o.push(w);
      else o[k] += (o[k] ? ' ' : '') + w;
    }
    return o.map((l) => [[l, 0]]);
  };
  const split = (t) => {
    if (!phone) return [[[t, 0]]];
    const a = t.split(' ');
    if (a.length < 2)
      return t.length > 5 && /[\u3040-\u9fff]/.test(t)
        ? [[[t.slice(0, Math.ceil(t.length / 2)), 0]], [[t.slice(Math.ceil(t.length / 2)), 0]]]
        : [[[t, 0]]];
    let b = 1,
      m = 1e9;
    for (let i = 1; i < a.length; i++) {
      const d = Math.abs(a.slice(0, i).join(' ').length - a.slice(i).join(' ').length);
      if (d < m) {
        m = d;
        b = i;
      }
    }
    return [[[a.slice(0, b).join(' '), 0]], [[a.slice(b).join(' '), 0]]];
  };
  S.text = (t, { y = 0.7, w = 0.86, h = 0.36, hot = 0, lines, font } = {}) => {
    const L = lines || split(t),
      q = S.sample(L, 2200, L.length > 2 ? 1300 : 900, font || Tema.fonte),
      s = mk(),
      k = Math.min((S.VW * (phone ? 0.92 : w)) / (q.W - 60), (S.VH * h) / (q.z * 1.1 * L.length));
    for (let i = 0; i < N; i++) {
      const j = Math.min(q.n - 1, Math.floor(((i + R0()) * q.n) / N)) * 3;
      set(
        s,
        i,
        (q.o[j] + R0() * 2) * k,
        (q.o[j + 1] + R0() * 2) * k + y,
        (R0() - 0.5) * 0.1,
        0,
        hot || q.o[j + 2] * (lines ? 1 : 0),
      );
    }
    return s;
  };
  /* duas pessoas, duas ondas lado a lado. `quem`: -1 a da esquerda, 1 a da direita, 0 ninguém em especial (as duas iguais).
     `meu`: o lado de quem segura o aparelho, na cor de destaque */
  S.duo = (quem, { y = 0.9, amp = 1, w = S.VW, meu = -1 } = {}) => {
    const s = mk(),
      cx = w / 4,
      W = w * 0.2;
    s.familia = 'duo';
    s.sd = new Int8Array(N);
    s.cx = cx;
    for (let i = 0; i < N; i++) {
      const base = i / N < 0.5 ? -1 : 1,
        side = quem && (i * 7919) % 100 < 34 ? quem : base,
        u = fixo(i, 0) * 2 - 1,
        q = fixoG(i, 1),
        on = !quem || side == quem,
        e = Math.exp(-u * u * 3),
        f = quem ? 1 : 0.6;
      s.sd[i] = side;
      set(
        s,
        i,
        side * cx + u * W,
        y + q * (on ? (0.1 + 0.45 * e) * f : 0.05),
        q,
        (on ? 0.95 * amp * f : 0.14) * e * (0.4 + fixo(i, 4)),
        side == meu ? 1 : 0,
      );
    }
    return s;
  };
  /* a curva da memória: a linha com as revisões, o que elas seguram (preenchido) e a queda de quem não revisa.
     As contas chegam prontas (`core/learning/curvaDaMemoria.ts`); aqui só se espalham as partículas. */
  S.memoria = ({ linha, com, sem, salto }, { x0 = -4, x1 = 4, y = -0.3, h = 2 } = {}) => {
    const s = mk(),
      M = com.length - 1,
      Wd = x1 - x0,
      L = [0];
    for (let i = 1; i < linha.length; i++)
      L.push(L[i - 1] + Math.hypot((linha[i][0] - linha[i - 1][0]) * Wd, (linha[i][1] - linha[i - 1][1]) * h));
    const T = L[L.length - 1];
    s.familia = 'memoria';
    let j = 1;
    for (let i = 0; i < N; i++) {
      const u = i / N,
        m = Q3[i * 3],
        q = Q3[i * 3 + 1],
        w = Q3[i * 3 + 2] - 0.5,
        k = Math.min(M, Math.round(u * M));
      if (m < 0.4) {
        const l = u * T;
        while (j < L.length - 1 && L[j] < l) j++;
        const f = (l - L[j - 1]) / (L[j] - L[j - 1] || 1),
          X = linha[j - 1][0] + (linha[j][0] - linha[j - 1][0]) * f,
          Y = linha[j - 1][1] + (linha[j][1] - linha[j - 1][1]) * f;
        set(s, i, x0 + X * Wd + w * 0.045, y + Y * h + (q - 0.5) * 0.045, 0, 0, X >= salto - 1e-6 ? 1 : 0);
      } else if (m < 0.72)
        set(s, i, x0 + u * Wd, y + (sem[k] + (com[k] - sem[k]) * q) * h, -0.02, 0, com[k] - sem[k] > 0.01 ? 0.8 : 0);
      else if (m < 0.8) set(s, i, x0 + u * Wd, y + sem[k] * q * h, -0.02, 0, 0);
      else if (m < 0.93) set(s, i, x0 + u * Wd, y + sem[k] * h + w * 0.022, 0, 0, 0);
      else set(s, i, x0 + u * Wd, y + (m < 0.965 ? 0 : 0.5) * h + w * 0.008, 0, 0, 0);
    }
    return s;
  };
  /* O MAPA DAS PALAVRAS: um punhado de pontos por palavra, maior e mais aceso quanto mais firme, ligado ao vizinho mais perto. */
  S.mapa = (L, { y = 0, h = 2.4, w = 0.84 } = {}) => {
    const s = mk(),
      A = L.map(([x, q, f]) => ({ x: (x - 0.5) * S.VW * w, y: y + (0.5 - q) * h, f })).sort((a, b) => a.x - b.x),
      t = A.reduce((q, a) => q + 0.35 + a.f, 0);
    let i = 0;
    A.forEach((a, k) => {
      const n = k === A.length - 1 ? N - i : Math.round((N * (0.35 + a.f)) / t);
      let nb = null,
        m = 1e9;
      A.forEach((b, j) => {
        const d = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
        if (j > k && d < m) {
          m = d;
          nb = b;
        }
      });
      for (let j = 0; j < n && i < N; j++, i++) {
        if (nb && j < n * 0.13) {
          const u = R0();
          set(s, i, a.x + (nb.x - a.x) * u + G() * 0.01, a.y + (nb.y - a.y) * u + G() * 0.01, G() * 0.02, 0, 0);
        } else {
          const r = (0.07 + 0.17 * a.f) * (phone ? 0.7 : 1),
            q = Math.pow(R0(), 0.6) * r,
            th = R0() * 6.283,
            ph = Math.acos(2 * R0() - 1);
          set(
            s,
            i,
            a.x + q * Math.sin(ph) * Math.cos(th),
            a.y + q * Math.sin(ph) * Math.sin(th),
            q * Math.cos(ph),
            0,
            R0() < a.f * 1.15 - 0.12 ? 1 : 0,
          );
        }
      }
    });
    return s;
  };
  S.colunas = (v, { y = -0.6, h = 2.2, w = 0.84, sel = -1, meta = 15 } = {}) => {
    const s = mk(),
      n = (s.n = new Float32Array(N * 3)),
      mx = Math.max(...v, meta),
      bw = (S.VW * w) / v.length,
      a = bw * 0.3,
      dz = 0.3,
      Hh = v.map((q) => Math.max(0.03, (q / mx) * h)),
      ar = Hh.map((q) => 2 * a * q * 2 + 4 * dz * q + 4 * a * dz),
      t = ar.reduce((x, z) => x + z, 0),
      NM = (N * 0.95) | 0;
    let i = 0;
    v.forEach((q, k) => {
      const c = (k + 0.5) * bw - (S.VW * w) / 2,
        H = Hh[k],
        e = k == v.length - 1 ? NM : Math.min(NM, i + Math.round((NM * ar[k]) / t));
      for (; i < e; i++) {
        const f = R0() * ar[k];
        let x = (R0() * 2 - 1) * a,
          z = (R0() * 2 - 1) * dz,
          Y = R0() * H,
          N3;
        if (R0() < 0.16) {
          x = R0() < 0.5 ? -a : a;
          if (R0() < 0.5) z = dz;
          else {
            Y = H;
            z = (R0() * 2 - 1) * dz;
          }
          N3 = [(x / a) * 0.6, 0.35, 0.7];
        } else if (f < 4 * a * H) {
          const r = f < 2 * a * H ? 1 : -1;
          z = r * dz;
          N3 = [0, 0, r];
        } else if (f < 4 * a * H + 4 * dz * H) {
          const r = R0() < 0.5 ? 1 : -1;
          x = r * a;
          N3 = [r, 0, 0];
        } else {
          Y = H;
          N3 = [0, 1, 0];
        }
        set(s, i, c + x, y + Y, z, 0, k == sel ? 1 : 0);
        n.set(N3, i * 3);
      }
    });
    for (; i < N; i++) set(s, i, ((i - NM) / (N - NM) - 0.5) * S.VW * w, y + (meta / mx) * h, dz + 0.04, 0, 1);
    return s;
  };
  S.dust = (y = -1.9) => {
    const s = mk();
    for (let i = 0; i < N; i++)
      set(
        s,
        i,
        (i / N - 0.5) * S.VW * 1.3 + G(),
        y + G() * 0.5 - R0() * R0() * 0.5,
        -R0() * 6,
        0.12,
        R0() < 0.04 ? 1 : 0,
      );
    return s;
  };
  const ic = {};
  /* a conversa: o lado de quem falou vira o objeto que ele disse; o do outro continua onda */
  S.meio = (lado, src, { y = 0.9, w = S.VW, meu = -1, s: esc = 0.6, id } = {}) => {
    const v = S.volume(src, { y: 0, s: esc, id });
    if (!v) return null;
    const d = S.duo(lado, { y, w, meu }),
      cx = lado * d.cx;
    d.n = new Float32Array(N * 3);
    /* os pontos deste lado, na mesma ordem dos do desenho: a onda dele se fecha no objeto em vez de se embaralhar */
    const meus = [];
    for (let i = 0; i < N; i++) if (d.sd[i] == lado) meus.push(i);
    const xy = new Float32Array(meus.length * 2);
    meus.forEach((i, q) => {
      xy[q * 2] = d.p[i * 4];
      xy[q * 2 + 1] = d.p[i * 4 + 1];
    });
    ordemDosPontos(xy, 2).forEach((q, vez) => {
      const i = meus[q],
        j = (((vez + R0()) * N) / meus.length) | 0;
      d.p[i * 4] = v.p[j * 4] + cx;
      d.p[i * 4 + 1] = v.p[j * 4 + 1] + y;
      d.p[i * 4 + 2] = v.p[j * 4 + 2];
      d.p[i * 4 + 3] = 0;
      d.c[i] = v.c[j];
      if (v.n) for (let q = 0; q < 3; q++) d.n[i * 3 + q] = v.n[j * 3 + q];
    });
    return d;
  };
  S.volume = (src, { y = S.VH * (phone ? 0.16 : 0.17), s: esc = 1, id } = {}) => {
    const key = [id, y.toFixed(2), esc, S.VH.toFixed(2)].join(),
      gk = id || '';
    if (gk && ic[key]) return ic[key];
    const G = (gk && geo.get(gk)) || (src.width > 300 ? gravura(src) : forma3(src));
    if (!G) return null;
    if (gk) {
      geo.delete(gk);
      geo.set(gk, G);
      if (geo.size > 70) geo.delete(geo.keys().next().value);
    }
    const s = mk(),
      P = s.p,
      g = G.g,
      k = (S.VH * 0.2 * esc * 2.6) / G.t;
    for (let i = 0, a = 0, b = 0; i < N; i++, a += 3, b += 4) {
      P[b] = g[a] * k;
      P[b + 1] = g[a + 1] * k + y;
      P[b + 2] = g[a + 2] * k;
    }
    s.c = G.c;
    s.n = G.n;
    s.casada = true;
    s.obj = id || 'img';
    s.py = y;
    s.lim = 0.62;
    s.auto = 0.42;
    s.vai = 1;
    const K = Object.keys(ic);
    if (K.length > 14) delete ic[K[0]];
    return gk ? (ic[key] = s) : s;
  };
  const geo = new Map();
  /* a ordem do casamento não muda com o tamanho nem com o lugar: a gravura é ordenada uma vez, e não a cada tela */
  const casada = (g, n, c, t) => {
    const o = ordemDosPontos(g, 3);
    return { g: naOrdem(g, o, 3), n: naOrdem(n, o, 3), c: naOrdem(c, o, 1), t };
  };
  /* a gravura grande (`public/sinal/objetos`): os traços finos ficam na tinta, e a silhueta cheia dá o volume em que eles se
     deitam. Uma face só: de costas ela não se vê, e toda partícula vai para o desenho */
  const gravura = (src) => {
    const Z = phone ? 300 : 460,
      c = document.createElement('canvas');
    c.width = c.height = Z;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, Z, Z);
    const d = x.getImageData(0, 0, Z, Z).data,
      T = Z * Z,
      /* o vazio de fora, a partir das bordas: o que sobra é a silhueta */
      fora = new Uint8Array(T),
      fila = new Int32Array(T);
    let ini = 0,
      fim = 0;
    const entra = (i) => {
      if (!fora[i] && d[i * 4 + 3] < 90) {
        fora[i] = 1;
        fila[fim++] = i;
      }
    };
    for (let i = 0; i < Z; i++) {
      entra(i);
      entra(T - 1 - i);
      entra(i * Z);
      entra(i * Z + Z - 1);
    }
    while (ini < fim) {
      const i = fila[ini++],
        a = i % Z;
      if (a) entra(i - 1);
      if (a < Z - 1) entra(i + 1);
      if (i >= Z) entra(i - Z);
      if (i < T - Z) entra(i + Z);
    }
    const D = new Float32Array(T),
      R = Z * 0.13,
      alto = Z * 0.085;
    for (let i = Z + 1; i < T - Z - 1; i++)
      if (!fora[i]) D[i] = Math.min(D[i - 1] + 1, D[i - Z] + 1, D[i - Z - 1] + 1.41, D[i - Z + 1] + 1.41);
    for (let i = T - Z - 2; i > Z; i--)
      if (!fora[i]) D[i] = Math.min(D[i], D[i + 1] + 1, D[i + Z] + 1, D[i + Z + 1] + 1.41, D[i + Z - 1] + 1.41);
    const L = [],
      W = [];
    let t = 0,
      ax = Z,
      ay = Z,
      bx = 0,
      by = 0;
    for (let i = 0; i < T; i++) {
      const al = d[i * 4 + 3];
      if (al < 70) continue;
      t += al;
      L.push(i);
      W.push(t);
      const a = i % Z,
        b = (i / Z) | 0;
      if (a < ax) ax = a;
      if (a > bx) bx = a;
      if (b < ay) ay = b;
      if (b > by) by = b;
    }
    if (L.length < 60) return null;
    const cx = (ax + bx) / 2,
      cy = (ay + by) / 2,
      g = new Float32Array(N * 3),
      n = new Float32Array(N * 3),
      c1 = new Float32Array(N),
      ordem = new Uint32Array(N);
    /* uma amostra por fatia igual de tinta: cobre o traço por igual, sem buracos nem montes */
    for (let i = 0, j = 0; i < N; i++) {
      const v = ((i + R0()) / N) * t;
      while (W[j] < v) j++;
      ordem[i] = L[j];
    }
    const H = (i) => {
      const q = Math.min(1, D[i] / R);
      return Math.sqrt(1 - (1 - q) * (1 - q)) * alto;
    };
    for (let i = 0, q = 0; i < N; i++, q += 3) {
      const j = ordem[i],
        X = j % Z,
        Y = (j / Z) | 0,
        gx = X && X < Z - 1 ? (H(j + 1) - H(j - 1)) / 2 : 0,
        gy = Y && Y < Z - 1 ? (H(j + Z) - H(j - Z)) / 2 : 0,
        l = Math.sqrt(gx * gx * 0.2 + gy * gy * 0.2 + 1);
      g[q] = X + R0() - 0.5 - cx;
      g[q + 1] = cy - Y + R0() - 0.5;
      g[q + 2] = H(j);
      /* a sombra já está nos traços: a luz do palco só a acompanha de leve */
      n[q] = (-gx * 0.45) / l;
      n[q + 1] = (gy * 0.45) / l;
      n[q + 2] = 1 / l;
      c1[i] = d[j * 4] > 140 ? 1 : 0;
    }
    return casada(g, n, c1, Math.max(by - ay, (bx - ax) * 0.8));
  };
  const forma3 = (src) => {
    const Z = 200,
      fz = Z / 144,
      c = document.createElement('canvas');
    c.width = c.height = Z;
    const x = c.getContext('2d', { willReadFrequently: true });
    {
      const w = src.width,
        h = src.height,
        k = (Z - 10) / Math.max(w, h);
      x.drawImage(src, (Z - w * k) / 2, (Z - h * k) / 2, w * k, h * k);
    }
    const d = x.getImageData(0, 0, Z, Z).data,
      al = (i) => d[i * 4 + 3];
    const m = new Uint8Array(Z * Z);
    for (let i = 0; i < Z * Z; i++) if (al(i) > 120) m[i] = 1;
    const D = new Float32Array(Z * Z).fill(0),
      at = (a, b) => (a < 0 || b < 0 || a >= Z || b >= Z ? 0 : D[b * Z + a]);
    for (let b = 0; b < Z; b++)
      for (let a = 0; a < Z; a++) {
        const i = b * Z + a;
        D[i] = m[i]
          ? Math.min(at(a - 1, b) + 1, at(a, b - 1) + 1, at(a - 1, b - 1) + 1.41, at(a + 1, b - 1) + 1.41)
          : 0;
      }
    for (let b = Z - 1; b >= 0; b--)
      for (let a = Z - 1; a >= 0; a--) {
        const i = b * Z + a;
        if (m[i])
          D[i] = Math.min(D[i], at(a + 1, b) + 1, at(a, b + 1) + 1, at(a + 1, b + 1) + 1.41, at(a - 1, b + 1) + 1.41);
      }
    /* nos nossos desenhos a tinta é preta e o destaque é laranja: o vermelho separa as duas */
    const L = [],
      H = new Uint8Array(Z * Z);
    for (let i = 0; i < Z * Z; i++)
      if (m[i]) {
        L.push(i);
        if (d[i * 4] > 140) H[i] = 1;
      }
    if (L.length < 60) return null;
    const Rr = 17 * fz,
      HZ = new Float32Array(Z * Z);
    for (const i of L) {
      const q = Math.min(1, D[i] / Rr);
      HZ[i] = Math.sqrt(1 - (1 - q) * (1 - q)) * 15 * fz + (H[i] ? 2.2 * fz : 0);
    }
    const lum = (i) => d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11,
      nL = L.length,
      W = new Float32Array(nL);
    let tt = 0;
    for (let q = 0; q < nL; q++) {
      const i = L[q],
        e = Math.abs(lum(i + 1) - lum(i - 1)) + Math.abs(lum(i + Z) - lum(i - Z)),
        bd = D[i] < 1.6;
      tt += 1 + Math.min(6, m[i + 1] && m[i - 1] && m[i + Z] && m[i - Z] ? e / 22 : 0) + (bd ? 1.6 : 0);
      W[q] = tt;
    }
    let ax = Z,
      ay = Z,
      bx = 0,
      by = 0;
    for (const i of L) {
      const a = i % Z,
        b = (i / Z) | 0;
      if (a < ax) ax = a;
      if (a > bx) bx = a;
      if (b < ay) ay = b;
      if (b > by) by = b;
    }
    const cx = (ax + bx) / 2,
      cy = (ay + by) / 2,
      U = new Uint32Array(N),
      J = new Uint32Array(N),
      cnt = new Uint32Array(Z + 2);
    /* sorteia os pontos já por coluna: sem ordenar depois e sem criar um objeto por partícula */
    for (let i = 0; i < N; i++) {
      const f = R0() < 0.68;
      let a = 0;
      if (!f) a = (R0() * nL) | 0;
      else {
        const v = R0() * tt;
        let b = nL - 1;
        while (a < b) {
          const q = (a + b) >> 1;
          if (W[q] < v) a = q + 1;
          else b = q;
        }
      }
      J[i] = f ? L[a] : L[a] + 65536;
      cnt[((J[i] & 65535) % Z) + 1]++;
    }
    for (let i = 1; i <= Z; i++) cnt[i] += cnt[i - 1];
    for (let i = 0; i < N; i++) U[cnt[(J[i] & 65535) % Z]++] = J[i];
    const g = new Float32Array(N * 3),
      n = new Float32Array(N * 3),
      c1 = new Float32Array(N);
    for (let i = 0, q = 0; i < N; i++, q += 3) {
      const f = U[i] < 65536 ? 1 : -1,
        j = U[i] & 65535,
        X = j % Z,
        Y = (j / Z) | 0,
        bd = D[j] < 1.6,
        gx = ((X < Z - 1 ? HZ[j + 1] : 0) - (X ? HZ[j - 1] : 0)) / 2,
        gy = ((Y < Z - 1 ? HZ[j + Z] : 0) - (Y ? HZ[j - Z] : 0)) / 2,
        l = Math.sqrt(gx * gx + gy * gy + 1);
      g[q] = X + R0() - 0.5 - cx;
      g[q + 1] = cy - Y + R0() - 0.5;
      g[q + 2] = bd ? (R0() * 2 - 1) * 5 : f * (HZ[j] - (f < 0 && H[j] ? 2.2 : 0));
      n[q] = -gx / l;
      n[q + 1] = gy / l;
      n[q + 2] = bd ? 0.35 * f : f / l;
      c1[i] = f < 0 && !bd ? 0 : H[j];
    }
    return casada(g, n, c1, Math.max(by - ay, (bx - ax) * 0.8));
  };
  S.medida = (fr, txt, { y = S.VH * 0.17, r = S.VH * 0.15 } = {}) => {
    const s = mk(),
      q = S.sample([[[txt, 1]]], 1200, 600, Tema.fonte),
      k = Math.min((r * 1.15) / (q.W - 60), (r * 0.72) / (q.z * 1.1));
    s.familia = 'medida';
    const doNumero = [];
    for (let i = 0; i < N; i++) {
      if (i % 100 >= 72) {
        doNumero.push(i);
        continue;
      }
      const a = fixo(i, 0) * 6.2832,
        w = fixoG(i, 1) * 0.085 + (fixo(i, 4) < 0.2 ? 0.13 * (fixo(i, 5) < 0.5 ? -1 : 1) : 0),
        m = a / 6.2832,
        /* parte do que sobra do anel engrossa o que já foi feito */
        corre = m >= fr && fixo(i, 6) < 0.62,
        b = corre ? a * fr : a;
      set(
        s,
        i,
        Math.sin(b) * r * (1 + w),
        Math.cos(b) * r * (1 + w) + y,
        fixoG(i, 7) * 0.12,
        0,
        corre || m < fr ? 1 : 0,
      );
    }
    /* o número: os pontos dele também saem em ordem, e um algarismo vira o outro sem sair do meio do anel */
    const xy = new Float32Array(doNumero.length * 2);
    for (let i = 0; i < doNumero.length; i++) {
      const j = Math.min(q.n - 1, (R0() * q.n) | 0) * 3;
      xy[i * 2] = (q.o[j] + R0() * 2) * k;
      xy[i * 2 + 1] = (q.o[j + 1] + R0() * 2) * k + y;
    }
    ordemDosPontos(xy, 2).forEach((q, vez) => set(s, doNumero[vez], xy[q * 2], xy[q * 2 + 1], 0, 0, 0));
    return s;
  };
  S.borra = (st, q) => {
    const s = mk();
    s.p.set(st.p);
    s.c.set(st.c);
    if (q > 0.004)
      for (let i = 0; i < N; i++) {
        const e = Math.pow(R0(), 1.6) * q;
        s.p[i * 4] += G() * e * 2.2;
        s.p[i * 4 + 1] += G() * e * 2.2;
        s.p[i * 4 + 2] += G() * e * 2;
      }
    return s;
  };
  S.forma = (f, { y = S.VH * (phone ? 0.16 : 0.17), r = S.VH * 0.2 } = {}) => {
    const s = mk();
    for (let i = 0; i < N; i++) {
      const a = R0(),
        b = R0(),
        t = a * 6.2832;
      let q;
      if (f == 'anel') {
        const w = G() * 0.16;
        q = [Math.cos(t) * r * (1 + w), Math.sin(t) * r * (1 + w), G() * 0.3, b < 0.3 ? 1 : 0];
      } else if (f == 'helice') {
        const u = a * 2 - 1,
          k = b < 0.42 ? 0 : b < 0.84 ? 1 : 2,
          z = u * 9;
        if (k < 2) {
          const g = z + k * Math.PI;
          q = [u * r * 2.1, Math.sin(g) * r * 0.55 + G() * 0.05, Math.cos(g) * r * 0.55 + G() * 0.05, k];
        } else {
          const c = Math.round(u * 22) / 22,
            g = c * 9,
            v = R0() * 2 - 1;
          q = [c * r * 2.1, Math.sin(g) * r * 0.55 * v, Math.cos(g) * r * 0.55 * v, v > 0 ? 0 : 1];
        }
      } else if (f == 'galaxia') {
        const d = Math.pow(a, 0.6) * r * 1.7,
          g = (d * 2.3) / r + (b < 0.5 ? 0 : Math.PI) + G() * 0.7;
        q = [Math.cos(g) * d, G() * 0.16 * (1.4 - d / r / 1.7), Math.sin(g) * d, d < r * 0.45 ? 1 : 0];
      } else if (f == 'cristal') {
        const n = phone ? 16 : 22,
          c = () => (Math.floor(R0() * n) / (n - 1) - 0.5) * r * 1.5;
        q = [c(), c(), c(), 0];
        if (Math.max(...q.slice(0, 3).map(Math.abs)) > r * 0.74) q[3] = b < 0.35 ? 1 : 0;
      } else if (f == 'esfera') {
        const z = b * 2 - 1,
          c = Math.sqrt(1 - z * z);
        q = [c * Math.cos(t) * r, z * r, c * Math.sin(t) * r, 0];
      } else q = [(a * 2 - 1) * S.VW * 0.6, (b - 0.5) * S.VH, G() * 2, R0() < 0.05 ? 1 : 0];
      set(s, i, q[0], q[1] + y, q[2], 0, q[3]);
    }
    s.py = y;
    if (['helice', 'galaxia', 'cristal', 'esfera'].includes(f)) {
      s.gira = true;
      s.auto = 0.5;
    }
    return s;
  };
  S.com = (st, ...m) => ({ ...st, m: [...m, st.py || 0].slice(0, 4) });
  return S;
}
