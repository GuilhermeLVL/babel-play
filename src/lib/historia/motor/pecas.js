/**
 * AS PEÇAS PRONTAS DAS CENAS: cabeça que acena, asa que bate, água que ondula, bicho que pula. Um capítulo novo descreve
 * cada cena com estas funções, sempre nesta ordem: nome, contorno (em pontos da imagem `cenas.webp`, célula de 800×538),
 * junta (quando há), números do movimento (graus ou pontos, e o período em segundos) e o nome do pai.
 *
 * Cada peça devolve sempre o MESMO objeto, só com os números trocados: são 60 quadros por segundo e nada a recolher.
 */
import { acaso, batida, folego, gesto, mergulho, onda, pulinho, rajada } from './atuacao.js';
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

/* A ponta chega 70 ms depois da junta: o pescoço puxa, o alto da cabeça vem atrás. */
const ATRASO_DA_PONTA = 0.07,
  CURVA = 1.3;
/* De pose em pose. O giro inteiro vai em `o`; o que a ponta ainda deve vai numa onda parada, que cresce ao longo da peça. */
const posar = (r, t, a, T, f) => {
  const g = gesto(t, T, f);
  r.o = a * g;
  r.a = (a * (gesto(t - ATRASO_DA_PONTA, T, f) - g)) / Math.sin(CURVA);
  r.f = 0;
  r.l = -CURVA;
  return r;
};
/* Mão, braço e pescoço apontam e esperam; mais rápido que isto já é aceno ou pincelada, e aí é onda mesmo. */
const FAZ_POSE = /^(mao|braco|dedo|pata|cabeca|pescoco)/,
  POSE_A_PARTIR_DE = 2.2;

/** Vai e volta em torno da junta, com a ponta atrasada: braço, asa, rabo, bandeira. */
export const balanco = (n, p, v, a, T, pai) => {
  const f = fase(n, p),
    r = { a, f: 0, l: 0.7, o: 0 },
    asa = /^asa/.test(n);
  return peca(n, p, pai, {
    ...rumo(p, v),
    bl: 6,
    m:
      FAZ_POSE.test(n) && T >= POSE_A_PARTIR_DE
        ? (t) => posar(r, t, a, T, f)
        : (t) => {
            r.a = a * rajada(t, f);
            r.f = asa ? batida(t, T, f) : on(t, T, f);
            return r;
          },
  });
};
/** A cabeça que olha para um lado, espera, e olha para o outro: vira em arco e gesticula mais quando a voz fala. */
export const cabeca = (n, p, v, a, T, pai) => {
  const f = fase(n, p),
    r = { a: 0, f: 0, l: 0, o: 0, y: 0 };
  return peca(n, p, pai, {
    ...rumo(p, v),
    bl: 8,
    m: (t, R) => {
      const k = a * (R?.animo ?? 1);
      posar(r, t, k, T, f);
      r.y = 0.5 * k * mergulho(t, T, f);
      return r;
    },
  });
};
/** O peito que enche e esvazia: enche mais depressa do que esvazia, e o que sobe na altura afina na largura. */
export const respiro = (n, p, v, a, T, pai) => {
  const r = { sx: 1, sy: 1 };
  return peca(n, p, pai, {
    ...rumo(p, v),
    bl: 8,
    m: (t) => {
      const s = 0.016 * a * folego(t, T);
      r.sy = 1 + s;
      r.sx = 1 - 0.4 * s;
      return r;
    },
  });
};
/** A faixa inteira ondula para o lado e sobe um pouco: água, fumaça, folhagem, fogo. */
export const agua = (n, p, gx, gy, T, pai) => {
  const r = { gx, gy, fo: 0, kx: 0.014, ky: 0.03 };
  return peca(n, p, pai, {
    bl: 12,
    m: (t) => {
      const s = rajada(t, p[0] * 0.01);
      r.gx = gx * s;
      r.gy = gy * s;
      r.fo = on(t, T);
      return r;
    },
  });
};
/** Capim, junco e flores: a base fica parada e a ponta vai com o vento. A rajada atravessa a cena da esquerda para a direita. */
export const mato = (n, p, gx, pai) => {
  const ys = p.filter((_, i) => i % 2),
    b = Math.max(...ys),
    r = { gx, fo: 0, kx: 0.016, ky: 0.01 };
  return peca(n, p, pai, {
    v: [0, b],
    d: [0, -1],
    L: Math.max(20, b - Math.min(...ys)),
    e: 1.4,
    bl: 4,
    m: (t) => {
      r.gx = gx * rajada(t, -p[0] * 0.004);
      r.fo = on(t, 4.4);
      return r;
    },
  });
};
/** Solto no ar: vai e volta nos dois sentidos, inclinado para onde está indo. */
export const voo = (n, p, dx, dy, T, pai) => {
  const f = fase(n, p),
    r = { x: 0, y: 0, o: 0 };
  return peca(n, p, pai, {
    v: [(p[0] + p[4]) / 2, (p[1] + p[5]) / 2],
    bl: 4,
    m: (t) => {
      r.x = dx * sn(t, T, f);
      r.y = dy * sn(t, T * 0.8, f + 1);
      /* a inclinação segue a velocidade (um quarto de volta adiante) e chega um pouco depois dela */
      r.o = 2.8 * sn(t, T, f + 1.2);
      return r;
    },
  });
};
/** Flutua sem sair do lugar. */
export const boia = (n, p, y, o, T, pai) => {
  const r = { y: 0, o: 0 };
  return peca(n, p, pai, {
    v: [(p[0] + p[4]) / 2, (p[1] + p[5]) / 2],
    bl: 6,
    m: (t) => {
      r.y = y * sn(t, T);
      r.o = o * sn(t, T, 1.1);
      return r;
    },
  });
};
/* O corpo amassa o dobro do que pula (medido no desenho, não em porcentagem): sem isto, uma figura alta com um pulinho
   de nada encolhia mais do que subia, e o cabelo chicoteava. O teto é para o traço dos pequenos não engrossar. */
const AMASSA_POR_PULO = 2,
  AMASSA_ATE = 0.085;
/** Corre ou dança no lugar: amassa, empurra, voa, estica e cai de novo com peso. */
export const pulo = (n, p, h, T, pai) => {
  const f = fase(n, p),
    q = Math.min(AMASSA_ATE, (AMASSA_POR_PULO * h) / Math.max(1, p[5] - p[1])),
    s = { alto: 0, estica: 0 },
    r = { x: 0, y: 0, o: 0, sx: 1, sy: 1 };
  return peca(n, p, pai, {
    v: [(p[0] + p[4]) / 2, p[5]],
    bl: 5,
    m: (t) => {
      const u = onda(t, T, f) / 6.2832,
        i = Math.floor(u);
      pulinho(u, s);
      /* nenhum pulo tem a altura do outro, e cada um cai um pouco mais para um lado */
      r.y = h * (0.22 - (1.5 + 0.4 * acaso(i, f)) * s.alto);
      r.o = 0.2 * h * (i & 1 ? 1 : -1) * s.alto;
      r.sy = 1 + q * s.estica;
      r.sx = 1 / r.sy;
      return r;
    },
  });
};
/** Treme de medo, de frio ou de raiva: em ondas, com um respiro no meio, e não como um motor ligado. */
export const tremor = (n, p, a, pai) => {
  const f = fase(n, p),
    r = { x: 0, y: 0 };
  return peca(n, p, pai, {
    bl: 5,
    m: (t) => {
      const s = a * (0.3 + 0.85 * su(-0.5, 0.6, sn(t, 2.6, f)));
      r.x = s * sn(t, 0.21);
      r.y = s * 0.5 * sn(t, 0.29, 1);
      return r;
    },
  });
};
/** Cresce e diminui de leve, como o sol. */
export const pulso = (n, p, v, a, T, pai) =>
  peca(n, p, pai, {
    v,
    bl: 6,
    m: (t) => {
      const s = 1 + 0.01 * a * folego(t, T);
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
