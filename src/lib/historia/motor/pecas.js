/**
 * AS PEÇAS PRONTAS DAS CENAS: cabeça que acena, asa que bate, água que ondula, bicho que pula. Um capítulo novo descreve
 * cada cena com estas funções, sempre nesta ordem: nome, contorno (em pontos da imagem `cenas.webp`, célula de 800×538),
 * junta (quando há), números do movimento (graus ou pontos, e o período em segundos) e o nome do pai.
 */
import { on, sn, su } from './cenas.js';

/** Contorno retangular a partir de dois cantos. */
export const cx = (x0, y0, x1, y1) => [x0, y0, x1, y0, x1, y1, x0, y1];

/* cada peça começa num ponto diferente da onda: duas cabeças lado a lado nunca acenam juntas */
const fase = (n, p) => (n.length * 1.7 + p[0] * 0.013 + p[1] * 0.007) % 6.28;
/* da junta para o meio da peça, até a ponta mais longe: é o quanto a dobra cresce ao longo dela */
const rumo = (p, v) => {
  let x = 0,
    y = 0,
    L = 1;
  for (let i = 0; i < p.length; i += 2) {
    x += p[i] - v[0];
    y += p[i + 1] - v[1];
    L = Math.max(L, Math.hypot(p[i] - v[0], p[i + 1] - v[1]));
  }
  const m = Math.hypot(x, y) || 1;
  return { v, d: [x / m, y / m], L: L * 0.85 };
};
const peca = (n, p, pai, resto) => (pai ? { n, pai, p, ...resto } : { n, p, ...resto });

/** Vai e volta em torno da junta, com a ponta atrasada: braço, asa, rabo, bandeira. */
export const balanco = (n, p, v, a, T, pai) => {
  const f = fase(n, p);
  return peca(n, p, pai, { ...rumo(p, v), bl: 6, m: (t) => ({ a, f: on(t, T, f), l: 0.7 }) });
};
/** Aceno calmo de cabeça. */
export const cabeca = (n, p, v, a, T, pai) => {
  const f = fase(n, p);
  return peca(n, p, pai, { ...rumo(p, v), bl: 8, m: (t) => ({ a, f: on(t, T, f), l: 0.35 }) });
};
/** O peito que enche e esvazia. */
export const respiro = (n, p, v, a, T, pai) =>
  peca(n, p, pai, { ...rumo(p, v), bl: 8, m: (t) => ({ sy: 1 + 0.016 * a * sn(t, T) }) });
/** A faixa inteira ondula para o lado e sobe um pouco: água, fumaça, folhagem, fogo. */
export const agua = (n, p, gx, gy, T, pai) =>
  peca(n, p, pai, { bl: 12, m: (t) => ({ gx, gy, fo: on(t, T), kx: 0.014, ky: 0.03 }) });
/** Capim, junco e flores: a base fica parada e a ponta vai com o vento. */
export const mato = (n, p, gx, pai) => {
  const ys = p.filter((_, i) => i % 2),
    b = Math.max(...ys);
  return peca(n, p, pai, {
    v: [0, b],
    d: [0, -1],
    L: Math.max(20, b - Math.min(...ys)),
    e: 1.4,
    bl: 4,
    m: (t) => ({ gx, fo: on(t, 4.4), kx: 0.016, ky: 0.01 }),
  });
};
/** Solto no ar: vai e volta nos dois sentidos, girando um pouco. */
export const voo = (n, p, dx, dy, T, pai) => {
  const f = fase(n, p);
  return peca(n, p, pai, {
    v: [(p[0] + p[4]) / 2, (p[1] + p[5]) / 2],
    bl: 4,
    m: (t) => ({ x: dx * sn(t, T, f), y: dy * sn(t, T * 0.8, f + 1), o: 2.4 * sn(t, T, f + 0.6) }),
  });
};
/** Flutua sem sair do lugar. */
export const boia = (n, p, y, o, T, pai) =>
  peca(n, p, pai, {
    v: [(p[0] + p[4]) / 2, (p[1] + p[5]) / 2],
    bl: 6,
    m: (t) => ({ y: y * sn(t, T), o: o * sn(t, T, 1.1) }),
  });
/** Corre ou dança no lugar: sobe, bate no chão e sobe de novo. */
export const pulo = (n, p, h, T, pai) => {
  const f = fase(n, p);
  return peca(n, p, pai, {
    v: [(p[0] + p[4]) / 2, p[5]],
    bl: 5,
    m: (t) => ({ y: h * 0.3 - h * Math.abs(Math.sin(on(t, T * 2, f))), o: 0.16 * h * sn(t, T, f + 0.8) }),
  });
};
/** Treme de medo, de frio ou de raiva. */
export const tremor = (n, p, a, pai) =>
  peca(n, p, pai, { bl: 5, m: (t) => ({ x: a * sn(t, 0.21), y: a * 0.5 * sn(t, 0.29, 1) }) });
/** Cresce e diminui de leve, como o sol. */
export const pulso = (n, p, v, a, T, pai) =>
  peca(n, p, pai, {
    v,
    bl: 6,
    m: (t) => {
      const s = 1 + 0.01 * a * sn(t, T);
      return { sx: s, sy: s };
    },
  });
/** Estica do chão para cima enquanto a cena começa. */
export const cresce = (n, p, v, pai) =>
  peca(n, p, pai, {
    ...rumo(p, v),
    bl: 4,
    m: (t) => {
      const s = 0.78 + 0.22 * su(0.4, 6.5, t);
      return { sy: s + 0.004 * sn(t, 3.4), sx: 0.88 + 0.12 * su(0.4, 5, t) };
    },
  });

/* três jeitos de a câmera chegar perto, alternados para uma cena não repetir a anterior */
const CAMERAS = [
  (t) => ({ z: 10 - 0.9 * su(0, 12, t), x: 0.6 * sn(t, 14) }),
  (t) => ({ z: 10.4 - 1.3 * su(0, 13, t), x: 0.7 * su(0, 13, t) - 0.35 * sn(t, 16) }),
  (t) => ({ z: 9.7 - 0.6 * su(0, 11, t), x: 0.5 * sn(t, 12), y: 0.22 * sn(t, 9) }),
];
/** Uma cena: o lugar na folha escolhe a câmera; o que tem peça fica à frente e o chão se aproxima de quem olha. */
export const cena = (lugar, ps, resto) => ({
  z: (x, y, m) => (m ? 0.4 : -1.5 + 1.8 * su(320, 520, y)),
  cam: CAMERAS[lugar % 3],
  ps,
  ...resto,
});
