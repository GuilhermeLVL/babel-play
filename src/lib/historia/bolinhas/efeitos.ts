import { suave } from './direcao';

/**
 * A VIDA SOLTA DE CADA CENA: folhas, poeira, faíscas, borboletas, vaga-lumes. Cada uma é um punhado de bolinhas, escrito
 * quadro a quadro em `dados` (x, y, raio, profundidade, cor, brilho).
 */
type Cor = readonly [number, number, number];
const hx = (h: string): Cor => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as unknown as Cor;
const FOLHAS = ['#4f8a3f', '#7fa35a', '#b9a23c', '#c9783a', '#3f6f3a'].map(hx);
const [OURO, BRASA, POEIRA, MATO, VAGALUME, SOL] = [
  '#ffe7a0',
  '#ff8a4a',
  '#d9c39a',
  '#4d7a3c',
  '#d8ff8a',
  '#fac45c',
].map(hx);
const BORBOLETAS = ['#f2922a', '#5f9fcf', '#e6c65a'].map(hx);

/**
 * O ar das cenas dos capítulos 2 a 12: o que se mexe solto e onde (retângulo x0, y0, x1, y1 da gravura). `jardim` é ao ar livre:
 * borboletas de dia, vaga-lumes de noite, em volta do ponto dado.
 */
type Ar = 'agua' | 'bolhas' | 'fogo' | 'fumaca' | 'folhas' | 'petalas' | 'pimenta' | 'jardim';
type Lugar = [ar: Ar, x0: number, y0: number, x1: number, y1: number];
const ARES: Record<string, Lugar[]> = {
  d4: [['agua', 450, 330, 780, 490]],
  d5: [['agua', 40, 380, 760, 500]],
  d6: [['agua', 30, 230, 770, 430]],
  d7: [['agua', 60, 340, 740, 460]],
  d8: [['agua', 60, 200, 780, 480]],
  e0: [['agua', 20, 420, 780, 500]],
  e8: [
    ['agua', 500, 330, 790, 500],
    ['folhas', 300, 20, 760, 90],
  ],
  f0: [['folhas', 200, 20, 760, 90]],
  f1: [['jardim', 640, 330, 0, 0]],
  f6: [['fumaca', 215, 235, 285, 250]],
  f7: [['jardim', 640, 70, 0, 0]],
  f8: [['jardim', 300, 90, 0, 0]],
  g0: [['jardim', 640, 200, 0, 0]],
  g6: [['folhas', 420, 20, 640, 90]],
  g7: [['jardim', 610, 160, 0, 0]],
  g8: [['jardim', 200, 330, 0, 0]],
  h1: [['folhas', 420, 10, 760, 80]],
  h2: [
    ['fogo', 520, 330, 660, 385],
    ['fumaca', 560, 190, 640, 215],
  ],
  h3: [['pimenta', 60, 30, 760, 380]],
  h4: [['fumaca', 640, 320, 710, 335]],
  h5: [['folhas', 400, 10, 700, 110]],
  h6: [['jardim', 600, 80, 0, 0]],
  h7: [['jardim', 560, 380, 0, 0]],
  h8: [['folhas', 200, 20, 640, 120]],
  i0: [['jardim', 620, 120, 0, 0]],
  i2: [['fumaca', 460, 395, 510, 410]],
  i5: [['fogo', 385, 130, 420, 150]],
  i8: [
    ['agua', 540, 180, 710, 320],
    ['jardim', 560, 420, 0, 0],
  ],
  j0: [['petalas', 330, 60, 560, 240]],
  j4: [['jardim', 640, 70, 0, 0]],
  k4: [['jardim', 300, 60, 0, 0]],
  k6: [['agua', 430, 260, 790, 480]],
  k7: [['bolhas', 60, 60, 760, 500]],
  l0: [['agua', 10, 320, 780, 370]],
  l1: [['agua', 10, 170, 780, 290]],
  l2: [['agua', 340, 270, 780, 480]],
  l3: [['agua', 10, 170, 780, 290]],
  l6: [['agua', 10, 250, 780, 330]],
  l7: [
    ['agua', 10, 230, 780, 320],
    ['fumaca', 540, 190, 620, 210],
  ],
  l8: [['folhas', 300, 20, 760, 100]],
  m7: [['pimenta', 420, 20, 780, 260]],
  n7: [
    ['agua', 520, 430, 780, 510],
    ['folhas', 200, 40, 640, 140],
  ],
  n8: [
    ['agua', 470, 330, 790, 500],
    ['jardim', 300, 380, 0, 0],
  ],
};
const [FUMACA, PIMENTA, BOLHA, PETALA] = ['#efe9dc', '#8a5a3a', '#e8fbff', '#e04a4a'].map(hx);

type Forma = 'folha' | 'poeira' | 'brilho' | 'grao' | 'risco' | 'capim';
interface Efeito {
  forma: Forma;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Peso e ar que freia. */
  g: number;
  ar: number;
  s: number;
  s1: number;
  rot: number;
  vr: number;
  z: number;
  cor: Cor;
  a: number;
  vida: number;
  id: number;
  sem: number;
  /** Quanto acompanha o campo que passa. */
  chao: number;
  onda: number;
}
const FOLHA = [
  [-1, 0, 0.5],
  [-0.72, 0, 0.8],
  [-0.4, -0.16, 1],
  [-0.4, 0.16, 1],
  [-0.08, -0.26, 1.05],
  [-0.08, 0.02, 0.9],
  [-0.08, 0.28, 1.05],
  [0.26, -0.18, 1],
  [0.26, 0.16, 1],
  [0.58, 0, 0.95],
  [0.86, 0, 0.6],
  [1.15, 0.03, 0.38],
];
const ASA = [
  [0.16, -0.12, 0.8],
  [0.34, -0.34, 1],
  [0.56, -0.52, 1.05],
  [0.78, -0.56, 0.95],
  [0.6, -0.26, 1.1],
  [0.84, -0.32, 0.95],
  [0.36, -0.08, 0.95],
  [0.2, 0.16, 0.85],
  [0.42, 0.22, 1],
  [0.32, 0.46, 0.95],
  [0.54, 0.42, 0.9],
  [0.44, 0.64, 0.7],
];
const LIMITE = 420;
const BOLINHAS = 7000;
const sorte = (a: number, b: number) => a + (b - a) * Math.random();
const fixo = (v: number) => {
  const x = Math.sin(v * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

export interface QuadroDosEfeitos {
  cena: string;
  dt: number;
  t: number;
  noite: boolean;
  /** Quanto o chão andou neste quadro, a fase da passada e o quanto corre. */
  andou: number;
  fase: number;
  corre: number;
  luz: readonly number[];
}

export function criarEfeitos() {
  const dados = new Float32Array(BOLINHAS * 8);
  const vivos: Efeito[] = [];
  const relogio: Record<string, number> = {};
  let n = 0;
  let passo = 0;

  const solta = (forma: Forma, o: Partial<Efeito>) => {
    if (vivos.length >= LIMITE) return;
    const s = o.s ?? 20;
    vivos.push({
      forma,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      g: 0,
      ar: 0,
      s,
      s1: o.s1 ?? s,
      rot: 0,
      vr: 0,
      z: 0.4,
      cor: OURO,
      a: 1,
      vida: 1,
      id: 0,
      sem: Math.random(),
      chao: 0,
      onda: 0,
      ...o,
    });
  };
  const acada = (nome: string, s: number, dt: number) => {
    relogio[nome] = (relogio[nome] ?? 0) + dt;
    if (relogio[nome] <= s) return false;
    relogio[nome] = 0;
    return true;
  };
  const folha = (x: number, y: number, o: Partial<Efeito> = {}) =>
    solta('folha', {
      x,
      y,
      s: sorte(13, 24),
      rot: sorte(0, 6),
      vr: sorte(-2.4, 2.4),
      vx: sorte(-26, -6),
      vy: sorte(16, 34),
      onda: sorte(18, 40),
      vida: sorte(5, 8),
      cor: FOLHAS[Math.floor(Math.random() * 5)],
      z: sorte(-0.5, 2),
      ...o,
    });
  const poeiraNoAr = (x0: number, x1: number, y0: number, y1: number) =>
    solta('grao', {
      x: sorte(x0, x1),
      y: sorte(y0, y1),
      vx: sorte(3, 14),
      vy: sorte(-9, 3),
      s: sorte(4, 11),
      vida: sorte(3, 6),
      a: 0.55,
      onda: 9,
      z: sorte(-1, 2.4),
    });

  function viver(q: QuadroDosEfeitos) {
    const { cena, dt, luz } = q;
    if (cena === 'c0' || cena === 'c2') {
      if (acada('ar', 0.16, dt)) poeiraNoAr(80, 780, 90, 420);
      if (acada('folha', 1.6, dt)) folha(sorte(cena === 'c0' ? 60 : 420, 760), sorte(40, 140));
      if (cena === 'c0' && acada('agua', 0.13, dt))
        solta('brilho', {
          x: sorte(560, 790),
          y: sorte(300, 500),
          s: sorte(6, 17),
          s1: 0,
          vida: sorte(0.4, 0.9),
          z: -0.6,
        });
    } else if (cena === 'c1') {
      const v = 0.4 + q.corre;
      const f = Math.floor((q.fase / (Math.PI * 2)) * 2);
      if (f !== passo) {
        passo = f;
        const x = f % 2 ? 262 : 500;
        for (let i = 0; i < 4 + v * 4; i++)
          solta('poeira', {
            x: x + sorte(-10, 10),
            y: 446,
            vx: sorte(-90, -10) * (0.7 + v * 0.5),
            vy: sorte(-46, -8) * (0.7 + v * 0.5),
            ar: 2.4,
            s: sorte(16, 30),
            s1: sorte(44, 84),
            vida: sorte(0.55, 1.05),
            a: 0.8,
            cor: POEIRA,
            z: 0.3,
            chao: 0.85,
          });
        for (let i = 0; i < 5; i++)
          solta('capim', {
            x,
            y: 442,
            vx: sorte(-170, 20),
            vy: sorte(-190, -60),
            g: 520,
            s: sorte(12, 22),
            rot: sorte(0, 6),
            vr: sorte(-9, 9),
            vida: 0.8,
            cor: MATO,
            chao: 0.6,
          });
      }
      if (acada('risco', 0.2 / (0.3 + v), dt))
        solta('risco', {
          x: 980,
          y: sorte(40, 420),
          vx: -sorte(900, 1500) * (0.5 + v * 0.5),
          s: sorte(110, 260),
          a: 0.1 + 0.14 * v,
          cor: q.noite ? [0.4, 0.5, 0.75] : [0.62, 0.74, 0.78],
          z: sorte(-2, 1.5),
          sem: 0.1,
        });
      if (acada('folha', 0.5, dt))
        folha(900, sorte(60, 380), { vx: -sorte(260, 420) * (0.6 + v * 0.4), vy: sorte(-10, 40), vida: 4, onda: 30 });
      if (acada('tique', 1, dt)) solta('brilho', { x: 588, y: 206, s: 34, s1: 4, vida: 0.4, z: 0.5 });
    } else if (cena === 'c3') {
      if (acada('po', 0.06, dt))
        solta('grao', {
          x: sorte(20, 780),
          y: 620,
          vy: -sorte(130, 330),
          s: sorte(4, 12),
          vida: 4,
          a: 0.6,
          onda: 8,
          z: sorte(-3, 2.5),
        });
      if (acada('risco', 0.18, dt))
        solta('risco', {
          x: sorte(20, 780),
          y: 700,
          vy: -sorte(500, 900),
          s: sorte(70, 170),
          rot: 1.571,
          vida: 1.6,
          a: 0.2,
          cor: [1, 0.95, 0.85],
          z: sorte(-3, 2),
        });
      if (acada('brasa', 0.12, dt)) brasa(luz[0], luz[1] + 20);
    } else if (cena === 'c4') {
      if (acada('brasa', 0.22, dt)) brasa(400, 120);
      if (acada('ar', 0.2, dt)) poeiraNoAr(180, 620, 120, 480);
    } else if (cena === 'c6') {
      if (acada('petala', 0.7, dt))
        folha(sorte(640, 720), sorte(130, 200), {
          vx: sorte(-70, -30),
          vy: sorte(8, 26),
          cor: hx('#f28c8c'),
          s: sorte(9, 15),
        });
      if (acada('ar', 0.12, dt)) poeiraNoAr(380, 740, 160, 440);
    } else if (cena === 'c5' || cena === 'c8') {
      if (acada('chave', 0.5, dt))
        solta('brilho', {
          x: (cena === 'c5' ? 400 : 480) + sorte(-60, 60),
          y: (cena === 'c5' ? 54 : 32) + sorte(-16, 16),
          s: sorte(12, 30),
          s1: 0,
          vida: sorte(0.5, 1),
          z: 0.6,
        });
      if (acada('ar', 0.2, dt)) poeiraNoAr(60, 740, 60, 460);
    } else {
      if (acada('ar', 0.2, dt)) poeiraNoAr(40, 760, 40, 480);
      for (const lugar of ARES[cena] ?? []) soprar(lugar, dt);
    }

    for (let i = vivos.length; i--; ) {
      const e = vivos[i];
      e.id += dt;
      if (e.id > e.vida) {
        vivos.splice(i, 1);
        continue;
      }
      const freio = Math.exp(-e.ar * dt);
      e.vx *= freio;
      e.vy = e.vy * freio + e.g * dt;
      e.x += (e.vx + e.onda * Math.sin(e.id * 1.7 + e.sem * 9)) * dt - q.andou * e.chao;
      e.y += e.vy * dt;
      e.rot += e.vr * dt;
    }
  }
  /** Um lugar que solta alguma coisa: o ritmo é de cada tipo, e tudo sai de dentro do retângulo. */
  function soprar([ar, x0, y0, x1, y1]: Lugar, dt: number) {
    const [x, y] = [sorte(x0, x1), sorte(y0, y1)];
    if (ar === 'agua') {
      if (acada(ar, 0.11, dt)) solta('brilho', { x, y, s: sorte(6, 17), s1: 0, vida: sorte(0.4, 0.9), z: 0.4 });
    } else if (ar === 'bolhas') {
      if (acada(ar, 0.09, dt))
        solta('grao', {
          x,
          y,
          vy: -sorte(26, 70),
          s: sorte(6, 18),
          vida: sorte(2, 4),
          a: 0.8,
          onda: 16,
          cor: BOLHA,
          z: sorte(-0.5, 2),
        });
    } else if (ar === 'fogo') {
      if (acada(ar, 0.05, dt)) brasa(x, y);
    } else if (ar === 'fumaca') {
      if (acada(ar, 0.24, dt))
        solta('poeira', {
          x,
          y,
          vx: sorte(-6, 10),
          vy: -sorte(26, 50),
          s: sorte(12, 20),
          s1: sorte(46, 76),
          vida: sorte(1.6, 2.6),
          a: 0.45,
          cor: FUMACA,
          z: 0.3,
          onda: 12,
        });
    } else if (ar === 'folhas') {
      if (acada(ar, 1.3, dt)) folha(x, y);
    } else if (ar === 'petalas') {
      if (acada(ar, 0.6, dt)) folha(x, y, { cor: PETALA, s: sorte(9, 15), vx: sorte(-20, 20) });
    } else if (ar === 'pimenta' && acada(ar, 0.05, dt))
      solta('grao', {
        x,
        y,
        vx: sorte(-50, 50),
        vy: sorte(-20, 60),
        s: sorte(5, 13),
        vida: sorte(0.8, 1.6),
        a: 0.9,
        onda: 20,
        cor: PIMENTA,
        z: sorte(0, 1.6),
      });
  }
  const brasa = (x: number, y: number) =>
    solta('grao', {
      x: x + sorte(-14, 14),
      y,
      vx: sorte(-20, 20),
      vy: -sorte(60, 150),
      s: sorte(5, 10),
      s1: 1,
      vida: 0.9,
      cor: BRASA,
      z: 0.3,
    });

  const bola = (x: number, y: number, r: number, c: Cor, a = 1, z = 0.4) => {
    if (n >= BOLINHAS || r <= 0) return;
    const o = n++ * 8;
    dados[o] = x;
    dados[o + 1] = y;
    dados[o + 2] = r;
    dados[o + 3] = z;
    dados[o + 4] = c[0];
    dados[o + 5] = c[1];
    dados[o + 6] = c[2];
    dados[o + 7] = a;
  };
  /** De noite o que é opaco escurece; o que brilha fica. De dia o brilho amarelo ganha corpo para aparecer no papel claro. */
  const naLuz = (c: Cor, noite: boolean, brilha: boolean): Cor =>
    brilha ? (noite ? c : [c[0] * 0.98, c[1] * 0.74, c[2] * 0.36]) : noite ? [c[0] * 0.5, c[1] * 0.56, c[2] * 0.74] : c;

  function punhado(e: Efeito, noite: boolean) {
    const u = e.id / e.vida;
    const s = e.s + (e.s1 - e.s) * (1 - (1 - u) ** 2);
    const a = Math.min(1, e.a * 1.25) * suave(0, 0.12, u) * (1 - suave(0.6, 1, u));
    const C = Math.cos(e.rot) * s * 0.5;
    const S = Math.sin(e.rot) * s * 0.5;
    const poe = (x: number, y: number, r: number, c: Cor, k = 1) =>
      bola(e.x + C * x - S * y, e.y + S * x + C * y, r, c, a * k, e.z);
    const c = naLuz(e.cor, noite, e.forma === 'brilho' || e.forma === 'grao');
    if (e.forma === 'folha') {
      const vira = Math.cos(e.id * 3 + e.sem * 9) * 0.6 + 0.4;
      for (const [x, y, r] of FOLHA) {
        const k = y > 0 ? 0.86 : 1.06;
        poe(x, y * vira, s * 0.085 * r, [c[0] * k, c[1] * k, c[2] * k]);
      }
    } else if (e.forma === 'poeira')
      for (let i = 0; i < 11; i++) {
        const an = fixo(e.sem + i) * 6.28;
        const d = 0.35 + Math.sqrt(fixo(e.sem * 3 + i)) * 1.25;
        const k = 0.82 + 0.26 * fixo(i + e.sem * 5);
        poe(Math.cos(an) * d, Math.sin(an) * d * 0.62, (0.8 + 1.7 * fixo(e.sem * 7 + i)) * (1 - 0.6 * u), [
          c[0] * k,
          c[1] * k,
          c[2] * k,
        ]);
      }
    else if (e.forma === 'brilho') {
      poe(0, 0, s * 0.1, c);
      for (let i = 0; i < 4; i++)
        for (let j = 1; j < 4; j++)
          poe(Math.cos(i * 1.571) * j * 0.3, Math.sin(i * 1.571) * j * 0.3, s * 0.085 * (1 - j * 0.24), c);
    } else if (e.forma === 'grao') poe(0, 0, Math.min(3.2, s * 0.16 + 0.25), c);
    else if (e.forma === 'risco') {
      const quantas = Math.round(s / 9);
      for (let i = 0; i < quantas; i++)
        poe((i / quantas) * 2 - 1, 0, 1.7 * Math.sin(((i + 0.5) / quantas) * Math.PI), c, 0.4 + (i / quantas) * 1.2);
    } else
      for (let i = 0; i < 5; i++) {
        const x = i / 2 - 1;
        poe(x, 0.35 * x * x - 0.15, 1.25 - Math.abs(x) * 0.4, c);
      }
  }
  function borboleta(i: number, x0: number, y0: number, t: number) {
    const w = t * (0.5 + i * 0.13) + i * 4;
    const x = x0 + 120 * Math.sin(w * 0.7) + 30 * Math.sin(w * 3.1);
    const y = y0 + 42 * Math.sin(w * 1.1) + 14 * Math.sin(w * 5);
    const s = 15 - i * 2;
    const giro = 0.4 * Math.cos(w * 0.7);
    const abre = 0.25 + 0.75 * Math.abs(Math.cos(t * 10 + i * 2));
    const [C, S] = [Math.cos(giro) * s, Math.sin(giro) * s];
    const escura: Cor = [0.13, 0.1, 0.1];
    const poe = (a: number, b: number, r: number, c: Cor) =>
      bola(x + C * a - S * b, y + S * a + C * b, r * s, c, 1, 0.9);
    for (const l of [-1, 1])
      for (const [a, b, r] of ASA) poe(a * l * abre, b, 0.125 * r, a > 0.7 || b > 0.55 ? escura : BORBOLETAS[i]);
    for (let j = 0; j < 5; j++) poe(0, -0.3 + j * 0.15, 0.07, escura);
  }

  return {
    dados,
    viver,
    limpar() {
      vivos.length = 0;
    },
    /** Uma chuva de brilhos num ponto (o acerto, o fim do episódio). */
    faiscas(x: number, y: number, quantas: number, raio: number) {
      for (let i = 0; i < quantas; i++) {
        const a = (i / quantas) * 6.28 + sorte(-0.2, 0.2);
        const v = sorte(0.5, 1) * raio * 2.4;
        solta('brilho', {
          x,
          y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          ar: 2.6,
          s: sorte(12, 30),
          s1: 0,
          rot: sorte(0, 1.5),
          vida: sorte(0.5, 1),
          z: 0.6,
        });
      }
    },
    /** Um punhado de folhas sai voando de um ponto. */
    folhas(x: number, y: number, quantas: number) {
      for (let i = 0; i < quantas; i++)
        folha(x, y, {
          vx: sorte(-240, 60),
          vy: sorte(-230, -40),
          g: 190,
          ar: 0.8,
          vr: sorte(-7, 7),
          vida: sorte(1.4, 2.4),
          onda: 0,
          z: 1,
        });
    },
    /** Escreve o quadro e devolve quantas bolinhas saíram. `atras`: só o que passa por trás do desenho. */
    escrever(cena: string, t: number, noite: boolean, atras: boolean): number {
      n = 0;
      for (const e of vivos) if (e.z < -0.8 === atras) punhado(e, noite);
      if (atras) return n;
      const jardim = ARES[cena]?.find(([ar]) => ar === 'jardim');
      if (cena === 'c0' && !noite) {
        borboleta(0, 640, 130, t);
        borboleta(1, 610, 60, t);
        borboleta(2, 640, 215, t);
      } else if (cena === 'c2' && !noite) {
        borboleta(0, 250, 40, t);
        borboleta(2, 200, 90, t);
      } else if (jardim && !noite) {
        borboleta(0, jardim[1], jardim[2], t);
        borboleta(2, jardim[1] - 30, jardim[2] + 60, t);
      } else if (cena === 'c0' || cena === 'c2' || jardim)
        for (let i = 0; i < 16; i++) {
          const x = 400 + 370 * Math.sin(i * 2.4 + t * 0.13 * (1 + (i % 3)));
          const y = 300 + 170 * Math.sin(i * 1.7 + t * 0.19);
          const a = Math.max(0, Math.sin(t * 1.4 + i * 1.9));
          bola(x, y, 2.6 * a + 0.4, VAGALUME, a);
          for (let j = 0; j < 7; j++)
            bola(x + Math.cos(j * 0.9 + t) * 7, y + Math.sin(j * 0.9 + t) * 7, 0.9 * a, VAGALUME, a * 0.5);
        }
      return n;
    },
    /** O halo de um lampião: bolinhas que pulsam, mais densas perto da chama. */
    halo(x: number, y: number, t: number, raio: number): number {
      n = 0;
      for (let i = 0; i < 360; i++) {
        const a = i * 2.39996 + t * 0.05;
        const d = Math.sqrt((i + 0.5) / 360);
        const p = 0.75 + 0.25 * Math.sin(t * 5 + i * 1.7);
        bola(
          x + Math.cos(a) * d * raio,
          y + Math.sin(a) * d * raio,
          3 * (1 - d) ** 1.25 * p + 0.12,
          SOL,
          0.72 * (1 - d * 0.55),
          -0.2,
        );
      }
      return n;
    },
    /** A sombra redonda no chão, embaixo do coelho. */
    sombra(x: number, y: number, rx: number, ry: number, noite: boolean): number {
      n = 0;
      const c: Cor = noite ? [0.02, 0.04, 0.07] : [0.17, 0.3, 0.16];
      for (let i = 0; i < 230; i++) {
        const a = i * 2.39996;
        const d = Math.sqrt((i + 0.5) / 230);
        bola(x + Math.cos(a) * d * rx, y + Math.sin(a) * d * ry, 2 * (1.12 - d), c, 0.85, 0);
      }
      return n;
    },
  };
}
