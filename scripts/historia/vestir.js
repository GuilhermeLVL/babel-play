/* global document */
/**
 * VESTIR (roda numa página, chamado por `assar.mjs`): diz a que peças do corpo cada bolinha pertence e o quanto. É a mesma
 * conta de `src/lib/historia/motor/boneco.js`, feita uma vez só aqui, para o app não gastar esse tempo na troca de cena.
 */
import { CENAS } from '/motor/todasAsCenas.js';
import { prepararPecas } from '/motor/esqueleto.js';

const M = 4;
const suave = (a, b, x) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const poligonos = (b) => (Array.isArray(b.p[0]) ? b.p : [b.p]);

function malha(LW, LH) {
  const W = Math.ceil(LW / M) + 1;
  const H = Math.ceil(LH / M) + 1;
  const tela = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', {
    willReadFrequently: true,
  });
  const passadas = [
    [H, W, W, 1],
    [W, H, 1, W],
  ];
  /** Média numa janela de `r` casas, duas vezes. `aberta`: fora da folha conta zero e a soma não é dividida. */
  function borra(a, r, aberta) {
    for (let v = 0; v < 2; v++)
      for (const [n, m, p, q] of passadas) {
        const o = new Float32Array(a.length);
        for (let j = 0; j < n; j++) {
          const g = (i) =>
            aberta ? (i < 0 || i >= m ? 0 : a[j * p + i * q]) : a[j * p + Math.min(m - 1, Math.max(0, i)) * q];
          let s = 0;
          for (let i = -r; i <= r; i++) s += g(i);
          for (let i = 0; i < m; i++) {
            o[j * p + i * q] = aberta ? s : s / (2 * r + 1);
            s += g(i + r + 1) - g(i - r);
          }
        }
        a = o;
      }
    return a;
  }
  function pinta(lista, bl) {
    tela.clearRect(0, 0, W, H);
    tela.fillStyle = '#fff';
    for (const p of lista) {
      tela.beginPath();
      for (let i = 0; i < p.length; i += 2) tela[i ? 'lineTo' : 'moveTo'](p[i] / M, p[i + 1] / M);
      tela.closePath();
      tela.fill();
    }
    const d = tela.getImageData(0, 0, W, H).data;
    const a = Float32Array.from({ length: W * H }, (_, i) => d[i * 4 + 3] / 255);
    const r = Math.round(bl / M);
    return r > 0 ? borra(a, r, false) : a;
  }
  const le = (a, X, Y) => {
    const u = Math.min(W - 1.001, Math.max(0, X / M));
    const v = Math.min(H - 1.001, Math.max(0, Y / M));
    const i = u | 0;
    const j = v | 0;
    const f = u - i;
    const g = v - j;
    const q = j * W + i;
    return (a[q] * (1 - f) + a[q + 1] * f) * (1 - g) + (a[q + W] * (1 - f) + a[q + W + 1] * f) * g;
  };
  return { W, H, borra, pinta, le };
}

/**
 * `camadas[i]` é a camada da bolinha `i`; `ossos[camada]` diz quais peças valem nela: 'tudo', 'chao' ou 'figura'.
 * Devolve quatro pesos por bolinha (`peça + quanto`, 0 = nenhuma), a profundidade e a lista das peças.
 */
globalThis.vestir = (nome, medida, pts, camadas, ossos) => {
  const C = CENAS[nome];
  const [LW, LH] = medida;
  const G = malha(LW, LH);
  const ps = C.ps.map((b) => ({ ...b }));
  prepararPecas(ps);
  /* Só o que tem desenho conta: na beirada a peça vai inteira; só afrouxa onde encosta em outra. */
  const tem = new Float32Array(G.W * G.H);
  const n = pts.length / 2;
  for (let i = 0; i < n; i++)
    if (ossos[camadas[i]]) {
      const x = Math.min(G.W - 1, Math.max(0, Math.round(pts[i * 2] / M)));
      const y = Math.min(G.H - 1, Math.max(0, Math.round(pts[i * 2 + 1] / M)));
      tem[y * G.W + x] = 1;
    }
  for (const b of ps) {
    const L = poligonos(b).slice();
    for (const c of ps) if (c.f.includes(b)) L.push(...poligonos(c));
    b.m0 = G.pinta(L, b.chao ? 2 : Math.max(8, b.bl ?? 8));
    b.m1 = b.m0;
    if (b.chao) continue;
    const duro = G.pinta(L, 0);
    const r = Math.max(2, Math.round((b.bl ?? 8) / M));
    const em = G.borra(
      duro.map((v, i) => v * tem[i]),
      r,
      true,
    );
    const todo = G.borra(tem, r, true);
    b.m1 = duro.map((v, i) => (todo[i] > 1e-4 ? em[i] / todo[i] : v));
  }
  /* A profundidade sem degrau: o cenário é alisado e a figura fica inteira no mesmo plano (`zf`). */
  let z = () => 0;
  if (C.z && C.atras && C.zf !== undefined) {
    let g = new Float32Array(G.W * G.H);
    for (let j = 0; j < G.H; j++)
      for (let i = 0; i < G.W; i++) g[j * G.W + i] = Math.max(-6, Math.min(2.6, C.z(i * M, j * M)));
    const um = G.borra(new Float32Array(G.W * G.H).fill(1), 7, true);
    g = G.borra(g, 7, true).map((v, i) => v / um[i]);
    const f = G.pinta(C.atras, 20);
    z = (x, y) => {
      const u = suave(0.06, 0.42, G.le(f, x, y));
      return G.le(g, x, y) * (1 - u) + C.zf * u;
    };
  }
  const pesos = new Float32Array(n * 4);
  const fundo = new Float32Array(n);
  const conjuntos = {
    tudo: ps,
    chao: ps.filter((b) => b.chao),
    figura: ps.filter((b) => !b.chao),
  };
  for (let i = 0; i < n; i++) {
    const quais = conjuntos[ossos[camadas[i]]];
    if (!quais) continue;
    const X = pts[i * 2];
    const Y = pts[i * 2 + 1];
    let m = null;
    let mv = 0.02;
    for (const b of quais) {
      const v = G.le(b.m0, X, Y);
      if (v <= 0.02) continue;
      const troca = !m
        ? true
        : m.chao && !b.chao
          ? v > 0.3
          : b.chao && !m.chao
            ? mv < 0.3
            : b.f.includes(m)
              ? v > 0.04
              : v > mv + (m.f.includes(b) ? 9 : 0);
      if (troca) {
        m = b;
        mv = v;
      }
    }
    let c = 0;
    if (m)
      for (const b of [m, ...m.f]) {
        const v = Math.min(1, G.le(b.m1, X, Y)) * b.d2(X, Y);
        if (v > 0.004 && c < 4) pesos[i * 4 + c++] = b.i + Math.min(0.998, v);
      }
    fundo[i] = z(X, Y);
  }
  return { pesos, fundo, pecas: ps.map((b) => b.n) };
};
globalThis.pronto = true;
