import { acaso, GIRO, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha } from '../tipos';

/**
 * FLIPERAMA: o salão depois da aula. Seis gabinetes em meia-lua, cada um com um joguinho nosso rodando em bolinhas grandes, e no fundo a
 * máquina de pegar bolas. Quem ilumina o carpete são as telas; uma ficha rola pelo chão, pula na fenda e o gabinete comemora. O som
 * acende o painel da parede e bate as notas do jogo de ritmo. Tudo aqui anda aos saltos, dez quadros por segundo, como nas telas.
 *
 * A tarde anda, devagar: o salão aceso, a luz negra (o desenho do carpete salta) e a roda de luzes que corre de letreiro em letreiro.
 */
/** Quanto vale agora cada hora do salão (0 a 1): um minuto cada, com a passagem macia. */
const hora = (f: Folha, k: number) => {
  const d = Math.abs(((((f.t / 60 + 0.2 - k) % 3) + 3) % 3) - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const NEGRA = 1;
const RODA = 2;
const estreita = (f: Folha) => f.w < 700 * f.u;
/** No escuro o que está na luz tem mais tinta; no papel, o que está na sombra. */
const tom = (f: Folha, luz: number) => (f.claro ? 0.72 - 0.5 * lim(luz) : 0.05 + 0.95 * lim(luz));
/** O tempo das telas: dez quadros por segundo. */
const passoDoJogo = (f: Folha) => Math.floor(f.t * 10) / 10;

/* ── A sala em metros: X para a direita, Y para cima, Z para o fundo; o olho fica a 1,15 m do chão ─────────────────────── */
const OLHO = 1.15;
const FUNDO = 6;
const foco = (f: Folha) => 410 * f.u;
const horizonte = (f: Folha) => f.chao - 125 * f.u;
let ex = 0;
let ey = 0;
/** O metro, em pixels, naquele fundo; deixa o ponto em `ex`, `ey`. */
function ve(f: Folha, X: number, Y: number, Z: number) {
  const s = foco(f) / Z;
  ex = f.lugar.x + X * s - f.olhar * 34 * f.u * (1 / Z);
  ey = horizonte(f) - (Y - OLHO) * s;
  return s;
}

/* ── Os joguinhos: 16 por 13 casas, cada um diz a luz (0 a 1) de uma casa ──────────────────────────────────────────────── */
const COLUNAS = 16;
const LINHAS = 13;
let corDaCasa: Cor = 0;
type Jogo = (x: number, y: number, T: number, f: Folha) => number;
const pinta = (cor: Cor, luz: number) => {
  corDaCasa = cor;
  return luz;
};

/** A estrada à noite: a pista serpenteia, os outros carros vêm vindo, o nosso desvia. */
const pista: Jogo = (x, y, T) => {
  if (y < 5) {
    const d = Math.hypot(x - 11, y - 4.6);
    if (d < 3.1) return y % 2 === 1 && y > 2 ? 0.12 : pinta(1, 0.9);
    const serra = 4.6 - Math.abs(((x + 1) % 7) - 3) * 0.8;
    return y > serra ? pinta(2, 0.5) : (x * 7 + y * 5) % 23 === 0 ? 0.7 : 0.06;
  }
  const q = y - 5;
  const meio = 7.5 + Math.sin(T * 0.7) * (7 - q) * 0.42;
  const meia = 1.3 + q * 0.82;
  const d = Math.abs(x - meio);
  const corre = Math.floor(18 / (q + 1.6) + T * 5);
  const carro = 7.5 + Math.round(Math.sin(T * 0.9 + 0.4) * 2.4);
  if (y > 9 && Math.abs(x - carro) < 1.6)
    return y === 10 && Math.abs(x - carro) > 0.6 ? 0.1 : y === 11 ? 1 : pinta(1, 1);
  const vem = (T * 0.42) % 1;
  const oy = 5 + vem * vem * 9;
  const ox = meio + (Math.floor(T * 0.42) % 2 ? 0.5 : -0.5) * meia;
  if (Math.abs(y - oy) < 0.6 + vem * 0.7 && Math.abs(x - ox) < 0.6 + vem * 1.1) return pinta(2, 0.95);
  if (d < meia) return d < 0.6 && corre % 3 === 0 ? 0.85 : 0.08;
  if (d < meia + 1) return corre % 2 ? 0.95 : pinta(1, 0.75);
  return corre % 4 < 2 ? pinta(2, 0.3) : pinta(2, 0.16);
};

/** O submarino que recolhe bolhas entre os peixes. */
const submarino: Jogo = (x, y, T) => {
  if (y === 0) return 0.1;
  if (y === 1) return Math.sin(x * 1.2 + T * 2) > 0 ? pinta(2, 0.95) : 0.1;
  const sy = 6 + Math.round(Math.sin(T * 0.8) * 2.4);
  const dx = x - 4;
  const dy = y - sy;
  if (dy === -2 && dx === 1) return 0.95;
  if (dy === -1 && dx > -1 && dx < 3) return pinta(1, 1);
  if (dy === 0 && dx > -3 && dx < 5) return dx === 2 ? 0.1 : pinta(1, 1);
  if (dy === 1 && dx > -2 && dx < 4) return pinta(1, 0.7);
  if (dx === -4 && Math.abs(dy) < 2 && Math.floor(T * 6) % 2 === (dy + 1) % 2) return 0.7;
  for (let i = 0; i < 3; i++) {
    const px = 19 - ((T * (2.2 + i * 0.7) + i * 8) % 23);
    const py = 3 + i * 3 + Math.round(Math.sin(T + i));
    const [a, b] = [x - Math.round(px), y - py];
    if ((b === 0 && a > -2 && a < 3) || (Math.abs(b) === 1 && (a === 0 || a === 3))) return pinta(2, 0.85);
  }
  for (let i = 0; i < 5; i++) {
    const by = 12 - ((T * 1.7 + i * 2.7) % 12);
    if (y === Math.round(by) && x === ((i * 5 + 3) % 15) + Math.round(Math.sin(T * 2 + i) * 0.5)) return 0.8;
  }
  if (y > 10) return y > 11 - (Math.sin(x * 1.1 + T * 0.3) > 0.2 ? 1 : 0) ? pinta(2, 0.42) : 0.06;
  return 0.06;
};

/** A torre: o guindaste balança uma peça, solta, e a pilha cresce (um pouco torta). */
const torre: Jogo = (x, y, T) => {
  const VOLTA = 2.6;
  const n = Math.floor(T / VOLTA);
  const v = (T / VOLTA) % 1;
  const alto = n % 7;
  const de = (i: number) => 6 + Math.round((acaso(i + 40) - 0.5) * 2.6);
  const cor = (i: number): Cor => (i % 3) as Cor;
  if (y === 0) return 0.5;
  /* a pilha: duas casas por andar */
  for (let i = 0; i < alto; i++) {
    const py = 12 - i;
    if (y === py && x >= de(n - alto + i) && x < de(n - alto + i) + 5)
      return pinta(cor(n - alto + i), (x - de(n - alto + i)) % 2 ? 0.7 : 1);
  }
  const alvo = 12 - alto;
  const solta = lim((v - 0.55) / 0.4);
  const px = v < 0.55 ? 6 + Math.round(Math.sin(v * 11) * 4 * (1 - v)) : de(n);
  const py = Math.round(mist(3, alvo, solta * solta));
  if (y === py && x >= px && x < px + 5) return pinta(cor(n), 1);
  if (v < 0.6 && x === px + 2 && y < 3) return 0.8;
  return (x * 5 + y * 11 + Math.floor(T)) % 37 === 0 ? 0.55 : 0.06;
};

/** Quatro raias e as notas que caem: com som, é ele que toca. */
const ritmo: Jogo = (x, y, T, f) => {
  const raia = Math.floor(x / 4);
  if (x % 4 === 3) return 0.22;
  const bate = f.eco(raia * 0.12);
  if (y > 9) {
    const passou = (T * 1.6 + raia * 0.62) % 2;
    const acende = Math.max(passou < 0.35 ? 1 : 0, bate);
    if (y === 10) return pinta(1, 0.45 + acende * 0.55);
    return acende > 0.3 ? pinta(raia % 2 ? 1 : 2, acende * (y === 11 ? 0.8 : 0.5)) : 0.08;
  }
  for (let i = 0; i < 3; i++) {
    const v = (T * 1.6 + raia * 0.62 + i * 2) % 6;
    const ny = (v / 6) * 15 - 5 + (raia % 2);
    if (Math.abs(y - ny) < 0.95) return pinta(raia % 2 ? 1 : 2, 1);
  }
  return y > 9 - bate * 9 ? pinta(raia % 2 ? 1 : 2, 0.34) : 0.05;
};

/** O balão que passa por cima da cidade, entre as nuvens. */
const balao: Jogo = (x, y, T) => {
  const by = 4 + Math.round(Math.sin(T * 0.6) * 1.6);
  const d = Math.hypot((x - 6.5) * 0.92, y - by);
  if (d < 3.1) return Math.abs(x - 6.5) < 1 ? 1 : pinta(1, Math.floor((x + 1) / 2) % 2 ? 1 : 0.62);
  if (y === by + 4 && (x === 5 || x === 8)) return 0.5;
  if (y > by + 4 && y < by + 7 && x > 5 && x < 8) return 0.9;
  for (let i = 0; i < 3; i++) {
    const nx = 20 - ((T * (1.1 + i * 0.5) + i * 9) % 26);
    const ny = 1 + i * 3;
    const a = x - Math.round(nx);
    if ((y === ny && a >= 0 && a < 3) || (y === ny + 1 && a >= -1 && a < 5)) return 0.72;
  }
  const col = Math.floor(x + T * 1.4);
  const casa = Math.floor(col / 3);
  const alto = 1.4 + acaso(casa + 7) * 3.4;
  if (12 - y < alto) return (col % 3 === 1 && y % 2 === 0) || col % 3 === 0 ? pinta(2, 0.8) : pinta(2, 0.34);
  return 0.06;
};

/** A bolinha que pula de plataforma em plataforma até a bandeira. */
const pulos: Jogo = (x, y, T) => {
  const anda = T * 2.2;
  const vao = 5;
  const n = Math.floor((anda + 4) / vao);
  const v = ((anda + 4) / vao) % 1;
  const alto = (i: number) => 11 - Math.floor(acaso(i + 90) * 5);
  const col = Math.round(x + anda) - 0;
  const i = Math.floor(col / vao);
  const dentro = col - i * vao;
  if (dentro < 4 && y >= alto(i)) return y === alto(i) ? pinta(2, 1) : pinta(2, (dentro + y) % 2 ? 0.36 : 0.2);
  if (i % 4 === 3 && dentro === 2 && y < alto(i) && y > alto(i) - 5) return 0.9;
  if (i % 4 === 3 && (dentro === 1 || dentro === 0) && y > alto(i) - 5 && y < alto(i) - 2) return pinta(1, 0.95);
  const by = mist(alto(n), alto(n + 1), v) - 1.4 - Math.sin(v * Math.PI) * 4;
  if (Math.hypot(x - 4.5, y - by) < 1.35) return pinta(1, 1);
  for (let k = 1; k < 4; k++) {
    const w = v - k * 0.13;
    if (
      w > 0 &&
      x === Math.round(4.5 - k * 0.9) &&
      y === Math.round(mist(alto(n), alto(n + 1), w) - 1.4 - Math.sin(w * Math.PI) * 4)
    )
      return pinta(1, 0.5 - k * 0.1);
  }
  return (x * 3 + y * 7 + Math.floor(anda * 0.4)) % 29 === 0 ? 0.6 : 0.05;
};

/* ── Os gabinetes ──────────────────────────────────────────────────────────────────────────────────────────────────────── */
interface Gabinete {
  X: number;
  Z: number;
  /** Para onde ele se vira, em radianos: todos olham um pouco para o meio da sala. */
  vira: number;
  jogo: Jogo;
  cor: Cor;
}
const GABINETES: readonly Gabinete[] = [
  { X: -3.72, Z: 2.95, vira: 0.44, jogo: submarino, cor: 2 },
  { X: 3.72, Z: 2.95, vira: -0.44, jogo: pista, cor: 1 },
  { X: -2.68, Z: 3.42, vira: 0.33, jogo: torre, cor: 1 },
  { X: 2.68, Z: 3.42, vira: -0.33, jogo: balao, cor: 2 },
  { X: -1.82, Z: 4.1, vira: 0.24, jogo: ritmo, cor: 2 },
  { X: 1.82, Z: 4.1, vira: -0.24, jogo: pulos, cor: 1 },
];
const NO_CELULAR: readonly Gabinete[] = [
  { X: -1.16, Z: 3.3, vira: 0.3, jogo: torre, cor: 1 },
  { X: 1.16, Z: 3.3, vira: -0.3, jogo: balao, cor: 2 },
];
const gabinetes = (f: Folha) => (estreita(f) ? NO_CELULAR : GABINETES);
const LARGO = 0.84;
/** A largura da tela. */
const LARGA = 0.72;
/** O perfil, do pé ao alto: quanto avança para a frente, e a altura. */
const PERFIL = [
  [0.34, 0],
  [0.34, 0.8],
  [0.52, 0.86],
  [0.52, 0.93],
  [0.2, 1.04],
  [0.06, 1.66],
  [0.3, 1.7],
  [0.3, 1.94],
  [-0.4, 1.94],
] as const;
const avanca = (y: number) => {
  for (let i = 1; i < PERFIL.length; i++)
    if (y <= PERFIL[i][1]) {
      const [a, b] = [PERFIL[i - 1], PERFIL[i]];
      return b[1] === a[1] ? b[0] : mist(a[0], b[0], (y - a[1]) / (b[1] - a[1]));
    }
  return 0.3;
};
/** Um ponto do gabinete: `a` ao longo da frente, `d` para a frente, `y` de altura. */
const noGabinete = (f: Folha, g: Gabinete, a: number, d: number, y: number) => {
  const [c, s] = [Math.cos(g.vira), Math.sin(g.vira)];
  return ve(f, g.X + a * c + d * s, y, g.Z + a * s - d * c);
};

/* ── A ficha: rola pelo carpete, pula na fenda, e o gabinete comemora ── */
const VOLTA_DA_FICHA = 17;
function ficha(f: Folha) {
  const v = (f.t + 13.4) % VOLTA_DA_FICHA;
  const n = Math.floor((f.t + 13.4) / VOLTA_DA_FICHA);
  const todos = gabinetes(f);
  return { v, quem: todos.length > 2 ? 2 + ((n * 3) % 4) : n % 2 };
}
/** Quanto o gabinete comemora agora (0 a 1). */
const festa = (f: Folha, i: number) => {
  const { v, quem } = ficha(f);
  return i === quem && v > 5 && v < 9 ? liso((v - 5) * 3) * liso((9 - v) / 2) : 0;
};
/** A luz de cada tela: respira com o jogo, cresce com o som e com a festa. */
const brilho = (f: Folha, i: number) =>
  (0.96 + 0.08 * Math.sin(f.t * 0.9 + i * 2)) *
  (1 + f.eco(i * 0.07) * 0.5 + festa(f, i) * 0.5) *
  (1 - 0.6 * Math.sin(f.troca * Math.PI)) *
  (1 - 0.25 * liso(f.ocupado));

/** Até que altura da tela o pé do gabinete tapa o carpete, em cada x. */
function peNaTela(f: Folha, g: Gabinete) {
  const lado = g.X < 0 ? 1 : -1;
  const ponto = (a: number, d: number) => {
    noGabinete(f, g, (a * LARGO) / 2, d, 0);
    return [ex, ey] as const;
  };
  const p = [ponto(-lado, 0.34), ponto(lado, 0.34), ponto(lado, -0.4)];
  if (lado < 0) p.reverse();
  return (x: number) => {
    for (let i = 1; i < 3; i++)
      if (x >= p[i - 1][0] && x <= p[i][0])
        return mist(p[i - 1][1], p[i][1], (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0])) + 2 * f.u;
    return -1;
  };
}
function gabinete(f: Folha, g: Gabinete, i: number) {
  const { u } = f;
  const s = foco(f) / g.Z;
  const passo = 5.5 * u;
  const viva = brilho(f, i);
  const alegre = festa(f, i);
  const T = passoDoJogo(f) + i * 3.7;
  const roda = hora(f, RODA);
  const meia = LARGO / 2;
  const colunas = Math.round((LARGO * s) / passo);
  /* a frente, faixa por faixa: pé, painel, tela e letreiro */
  const linhas = Math.round((1.94 * s) / (passo * 0.9));
  for (let j = 0; j <= linhas; j++) {
    const y = (j / linhas) * 1.94;
    if (y > 1.05 && y < 1.66) continue;
    const d = avanca(y);
    const letreiro = y > 1.7;
    const painel = y > 0.84 && y < 1.05;
    for (let k = 0; k <= colunas; k++) {
      const a = mist(-meia, meia, k / colunas);
      noGabinete(f, g, a, d, y);
      if (f.escondido(ex, ey)) continue;
      const beira = k === 0 || k === colunas || j === 0 || j === linhas;
      let luz: number;
      let cor: Cor = 0;
      let r = 1.1;
      if (letreiro) {
        /* o letreiro: uma onda de losangos, com lâmpadas em volta que correm */
        const q = Math.abs((((a / LARGO) * 6 + 9) % 1) - 0.5) * 2;
        const forma = Math.abs((y - 1.82) / 0.1) + q < 0.95;
        const corre = 0.5 + 0.5 * Math.cos(k * 1.05 - Math.floor(f.t * 5) * 0.9 + i);
        const naVez = roda * Math.exp(-((((f.t * 1.4 + 20) % 8) - i - 0.5) ** 2));
        cor = beira ? 0 : g.cor;
        luz = beira ? 0.4 + corre * 0.5 + alegre * 0.3 : (forma ? 1 : 0.42) * viva + naVez * 0.6;
        r = beira ? 1.45 : 1.6;
      } else if (painel) luz = 0.34 + 0.6 * viva * (y - 0.84) * 5;
      else {
        /* o pé: a pintura em raios, que a luz da tela só alcança de raspão */
        const raio = Math.sin(Math.atan2(a, y + 0.35) * 13) > 0.15;
        cor = raio ? g.cor : 0;
        luz = (raio ? 0.78 : 0.2) * (0.55 + y * 0.6) + (beira ? 0.3 : 0);
        /* a porta da ficha: duas fendas acesas */
        const px = Math.abs(Math.abs(a) - 0.11);
        if (Math.abs(a) < 0.24 && y > 0.3 && y < 0.62) {
          const borda = Math.abs(a) > 0.24 - 0.045 || y < 0.345 || y > 0.575;
          cor = borda ? 0 : 1;
          luz = borda ? 0.44 : px < 0.035 && y > 0.4 ? 0.8 + alegre * 0.2 : 0.06;
        }
      }
      const forte = f.claro && !letreiro ? tom(f, luz) * (cor ? 0.9 : 0.75) : f.claro ? 0.25 + luz * 0.7 : lim(luz);
      if (forte > 0.04) f.p(ex, ey, r * u, cor, forte);
    }
  }
  /* o manche e os botões, no painel */
  const mexe = Math.round(Math.sin(T * 1.7) * 1.3) * 0.03;
  for (let k = 0; k < 6; k++) {
    noGabinete(f, g, -0.22 + mexe * k * 0.35, 0.46, 0.95 + k * 0.024);
    f.p(ex, ey, (k > 4 ? 3.2 : 1.2) * u * (3.4 / g.Z), k > 4 ? 1 : 0, 0.95);
  }
  for (let k = 0; k < 4; k++) {
    noGabinete(f, g, 0.04 + (k % 2) * 0.15 + k * 0.045, 0.42 - (k > 1 ? 0.13 : 0), 0.975 + (k > 1 ? 0.04 : 0));
    const aperta = Math.floor(T * 3 + k * 1.7) % 4 === 0;
    f.p(ex, ey, 2.5 * u * (3.4 / g.Z), k % 2 ? 2 : 1, aperta ? 1 : 0.5);
  }
  /* a tela: casas grandes, e o susto do tubo quando o app muda de tela */
  const aberta = LINHAS * 0.5 * (1 - 0.94 * Math.sin(f.troca * Math.PI) ** 2);
  const casa = (LARGA * s) / COLUNAS;
  for (let y = 0; y < LINHAS; y++) {
    const v = 1 - (y + 0.5) / LINHAS;
    if (Math.abs(y + 0.5 - LINHAS / 2) > aberta + 0.5) continue;
    for (let x = 0; x < COLUNAS; x++) {
      noGabinete(f, g, ((x + 0.5) / COLUNAS - 0.5) * LARGA, mist(0.19, 0.07, v), mist(1.09, 1.635, v));
      if (f.escondido(ex, ey)) continue;
      corDaCasa = 0;
      const luz = g.jogo(x, y, T, f);
      f.p(
        ex,
        ey,
        casa * (luz > 0.3 ? 0.49 : 0.34),
        luz < 0.1 ? g.cor : corDaCasa,
        lim(f.claro ? 0.12 + luz * 0.88 : (0.13 + luz * 1.05) * viva),
      );
    }
  }
  noGabinete(f, g, 0, 0.3, 1.36);
  f.luz(ex, ey, 0.78 * s, g.cor, (f.claro ? 0.12 : 0.26) * viva);
  /* a moldura da tela */
  for (let k = 0; k <= 12; k++)
    for (const a of [-0.385, 0.385]) {
      noGabinete(f, g, a, mist(0.2, 0.06, k / 12), mist(1.06, 1.65, k / 12));
      if (!f.escondido(ex, ey)) f.p(ex, ey, 1.25 * u, 0, tom(f, 0.4 + viva * 0.2));
    }
  /* o lado que dá para o meio da sala: madeira escura com a faixa pintada */
  const lado = g.X < 0 ? meia : -meia;
  const fundos = Math.round((0.75 * s * 0.5) / (passo * 0.8));
  for (let j = 0; j <= linhas; j++) {
    const y = (j / linhas) * 1.94;
    const frente = avanca(y);
    for (let k = 0; k <= fundos; k++) {
      const d = mist(-0.4, frente - 0.02, k / fundos);
      noGabinete(f, g, lado, d, y);
      if (f.escondido(ex, ey)) continue;
      const beira = k === fundos || j === linhas;
      const faixa = Math.abs(((y * 1.6 + d * 1.1) % 0.8) - 0.4) < 0.13;
      const luz = beira ? 0.62 : (faixa ? 0.72 : 0.18) * (0.55 + 0.45 * lim((d + 0.4) * 1.3));
      f.p(ex, ey, (beira ? 1.3 : 1.05) * u, faixa || beira ? g.cor : 0, f.claro ? tom(f, 1 - luz) * 0.8 : luz);
    }
  }
  /* na festa, quadradinhos pulam do letreiro */
  if (alegre > 0.01) {
    const { v } = ficha(f);
    for (let k = 0; k < 34; k++) {
      const q = Math.floor(((v - 5) / 3.4) * 24) / 24 - acaso(k) * 0.25;
      if (q <= 0 || q > 1) continue;
      noGabinete(
        f,
        g,
        (acaso(k + 5) - 0.5) * (0.6 + q * 2.4),
        0.35,
        1.95 + (acaso(k + 9) * 1.3 + 0.4) * q * (1 - q * 0.9),
      );
      f.p(ex, ey, (2.1 - q) * u, (k % 3) as Cor, 1 - q);
    }
  }
  /* o que passa por trás dele some */
  noGabinete(f, g, -meia, 0.3, 1.94);
  const xa = ex;
  const ya = ey;
  noGabinete(f, g, meia, 0.3, 1.94);
  const xb = ex;
  const yb = ey;
  noGabinete(f, g, lado, -0.4, 1.94);
  /* do canto da frente ao do fundo, a beira do alto é uma linha quebrada */
  const [cx, cy, dx, dy] = lado > 0 ? [xb, yb, ex, ey] : [xa, ya, ex, ey];
  for (const [x0, y0, x1, y1] of [
    [xa, ya, xb, yb],
    [cx, cy, dx, dy],
  ])
    for (let q = 0; q <= 1; q += 3 / Math.max(3, Math.abs(x1 - x0))) f.cobre(mist(x0, x1, q), mist(y0, y1, q) + 2 * u);
}

/* ── A máquina de pegar bolas ──────────────────────────────────────────────────────────────────────────────────────────── */
const GARRA = 21;
const Zm = 4.6;
const MEIA_M = 0.74;
/** Onde a garra está (X e Y em metros), quanto fechou, e se leva uma bola. */
function garra(f: Folha) {
  const n = Math.floor((f.t + 6) / GARRA);
  const v = (f.t + 6) % GARRA;
  const alvo = -0.32 + acaso(n + 3) * 0.72;
  const casaDela = -0.5;
  const X =
    v < 6
      ? mist(casaDela, alvo, liso(v / 5.4)) + Math.sin(v * 2) * 0.012
      : v < 12.4
        ? alvo
        : mist(alvo, casaDela, liso((v - 12.4) / 4.4));
  const Y = 1.72 - 0.62 * (v < 7 ? 0 : v < 9.2 ? liso((v - 7) / 2.2) : v < 10.2 ? 1 : 1 - liso((v - 10.2) / 2));
  const fecha = v < 9.4 ? 0 : v < 17.2 ? liso((v - 9.4) / 0.7) : 1 - liso((v - 17.2) / 0.4);
  return { X, Y, fecha, leva: v > 9.8 && v < 19, cai: lim((v - 17.3) / 1), quem: n };
}
function maquina(f: Folha) {
  const { u } = f;
  const quanto = 1 - 0.55 * liso(f.ocupado);
  const guardada = f.forca;
  f.forca = guardada * quanto;
  const s = ve(f, 0, 0, Zm);
  const meia = MEIA_M;
  const passo = 5.4 * u;
  const cx = f.lugar.x - (f.olhar * 34 * u) / Zm;
  const pe = ey;
  const n = Math.round((meia * 2 * s) / passo);
  const X = (x: number) => cx + x * s;
  const Y = (y: number) => pe - y * s;
  const pisca = Math.floor(f.t * 4);
  const ganhou = garra(f).cai;
  /* as bolas: uma pilha funda, cada uma com o seu brilho */
  for (let k = 0; k < 18; k++) {
    const fila = k < 7 ? 0 : k < 13 ? 1 : 2;
    const i = k - [0, 7, 13][fila];
    const bx = mist(-0.62, 0.62, (i + 0.5) / [7, 6, 5][fila]) + (acaso(k) - 0.5) * 0.05 + (fila === 2 ? 0.05 : 0);
    const by = 0.93 + fila * 0.13 + acaso(k + 9) * 0.035;
    if (bx < -0.36 && fila > 0) continue;
    bola(f, X(bx), Y(by), 0.1 * s, (k % 3) as Cor, 1);
  }
  /* a garra, o cabo e o trilho */
  const g = garra(f);
  for (let y = 1.85; y > g.Y + 0.1; y -= 0.045) f.p(X(g.X), Y(y), 0.95 * u, 0, 0.7);
  for (let k = -3; k <= 3; k++) f.p(X(g.X + k * 0.022), Y(1.84), 1.5 * u, 0, 0.9);
  for (let k = 0; k < 9; k++)
    f.p(X(g.X + ((k % 3) - 1) * 0.04), Y(g.Y + 0.1 - Math.floor(k / 3) * 0.04), 1.5 * u, 1, 1);
  for (const l of [-1, 0, 1])
    for (let k = 0; k < 7; k++) {
      const q = k / 6;
      const abre = Math.sin(q * 2.5) * mist(0.15, 0.085, g.fecha);
      f.p(X(g.X + l * abre), Y(g.Y - q * 0.16), 1.25 * u, 0, l ? 1 : 0.55);
    }
  if (g.leva && g.cai < 1) bola(f, X(g.X), Y(g.Y - 0.1 - g.cai * g.cai * 0.5), 0.098 * s, (g.quem % 3) as Cor, 1);
  /* o vidro: a moldura, os cantos e dois riscos de reflexo */
  for (let k = 0; k <= 26; k++) {
    const y = mist(0.82, 1.9, k / 26);
    for (const l of [-1, 1]) f.p(X(l * meia), Y(y), 1.35 * u, 2, 0.85);
    for (const l of [-1, 1]) f.p(X(l * (meia - 0.09)), Y(y - 0.02), 0.9 * u, 0, 0.26);
    if (k > 5 && k < 21) {
      f.p(X(0.2 + k * 0.015), Y(y), 0.85 * u, 0, 0.22);
      f.p(X(0.29 + k * 0.015), Y(y), 0.85 * u, 0, 0.15);
    }
  }
  /* o alto: um chapéu listrado com lâmpadas; o pé: raios, e a boca por onde a bola sai */
  for (let k = 0; k <= n; k++) {
    const x = mist(-meia, meia, k / n);
    for (let j = 0; j < 6; j++) {
      const y = 1.93 + j * 0.052;
      const larga = 1 + j * 0.012;
      const lista = Math.floor((x + 4) / 0.18) % 2;
      const lampada = j === 0 || j === 5;
      const corre = (k + pisca + j) % 4 === 0;
      f.p(
        X(x * larga),
        Y(y),
        (lampada ? 1.5 : 1.45) * u,
        lampada ? 0 : lista ? 1 : 0,
        lampada ? (corre ? 1 : 0.4) : lista ? 0.85 : 0.35,
      );
    }
    for (let j = 0; j < 14; j++) {
      const y = 0.03 + j * 0.056;
      const boca = Math.abs(x + 0.5) < 0.15 && y > 0.2 && y < 0.5;
      if (boca) {
        if (Math.abs(x + 0.5) > 0.1 || y < 0.25 || y > 0.45) f.p(X(x), Y(y), 1.3 * u, 1, 0.6 + ganhou * 0.4);
        continue;
      }
      const raio = Math.sin(x * 21) * (y > 0.7 ? 0 : 1) > 0.2;
      const beira = k === 0 || k === n || j === 13 || j === 0;
      f.p(
        X(x),
        Y(y),
        1.15 * u,
        raio || beira ? 2 : 0,
        f.claro ? (raio || beira ? 0.55 : 0.2) : beira ? 0.8 : raio ? 0.58 : 0.16,
      );
    }
  }
  if (ganhou > 0.5) {
    const v = ((f.t + 6) % GARRA) - 18;
    if (v > 0 && v < 2.6)
      bola(f, X(-0.5 + v * 0.02), Y(0.27 - 0.2 * lim(v)), 0.09 * s, (g.quem % 3) as Cor, lim((2.6 - v) * 2));
  }
  f.luz(X(0), Y(1.35), 0.95 * s, 2, f.claro ? 0.1 : 0.17);
  f.forca = guardada;
  if (f.ocupado < 0.5) for (let x = -meia; x <= meia; x += 0.04) f.cobre(X(x), Y(2.18));
}
/** Uma bolona com volume: clara em cima à esquerda, a beira de baixo na sombra. */
function bola(f: Folha, x: number, y: number, r: number, cor: Cor, forca: number) {
  const n = Math.max(7, Math.round((r * r) / (4.4 * f.u * f.u)));
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n);
    const a = i * GIRO;
    const [dx, dy] = [Math.cos(a) * q, Math.sin(a) * q];
    const luz = lim(0.62 - dx * 0.3 - dy * 0.42);
    f.p(
      x + dx * r,
      y + dy * r,
      1.3 * f.u,
      luz > 0.92 ? 0 : cor,
      forca * (f.claro ? 0.95 - luz * 0.45 : 0.3 + luz * 0.78),
    );
  }
}

/* ── O carpete: confete, raios e argolas; a luz de cada tela deita nele ────────────────────────────────────────────────── */
/** O desenho do carpete num ponto da sala: 0 = liso, 1 a 3 = a cor da figura mais um. */
function estampa(X: number, Z: number) {
  const A = 0.62;
  const i = Math.floor(X / A);
  const j = Math.floor(Z / A);
  const s = acaso(i * 31 + j * 17 + 400);
  const x = (X / A - i - 0.5) * 2;
  const z = (Z / A - j - 0.5) * 2;
  const g = s * TAU * 3;
  const [a, b] = [x * Math.cos(g) - z * Math.sin(g), x * Math.sin(g) + z * Math.cos(g)];
  const cor = 1 + (Math.floor(s * 97) % 3);
  if (s < 0.28)
    return Math.abs(b - (Math.abs(((((a * 2.2) % 1) + 1) % 1) - 0.5) - 0.25) * 0.9) < 0.2 && Math.abs(a) < 0.85
      ? cor
      : 0;
  if (s < 0.52) return Math.abs(Math.hypot(a, b) - 0.52) < 0.17 ? cor : 0;
  if (s < 0.78) return b > -0.45 && Math.abs(a) < (0.5 - b) * 0.62 ? cor : 0;
  return Math.hypot(a - 0.3, b) < 0.24 || Math.hypot(a + 0.42, b - 0.3) < 0.16 ? cor : 0;
}
function carpete(f: Folha) {
  const { u, w } = f;
  const hz = horizonte(f);
  const negra = hora(f, NEGRA);
  const todos = gabinetes(f);
  const F = foco(f);
  const luzes = todos.map((g, i) => ({
    X: g.X + Math.sin(g.vira) * 1.05,
    Z: g.Z - Math.cos(g.vira) * 1.05,
    cor: g.cor,
    b: brilho(f, i),
  }));
  const sombras = todos.map((g) => peNaTela(f, g));
  let y = hz + (F * OLHO) / FUNDO;
  for (let j = 0; y < f.chao + 66 * u && j < 40; j++) {
    const Z = (F * OLHO) / (y - hz);
    const passo = mist(5.4, 8.2, lim((6 - Z) / 3.8)) * u;
    const x0 = f.lugar.x - (f.olhar * 34 * u) / Z;
    for (let x = ((j % 2) * passo) / 2 - 2; x < w + 2; x += passo) {
      const X = ((x - x0) * Z) / F;
      if (sombras.some((p) => y < p(x)) || (Z > Zm && Math.abs(X * (Zm / Z)) < MEIA_M)) continue;
      let luz = 0;
      let maior = 0.12;
      let cor: Cor = 0;
      for (const l of luzes) {
        const d = ((X - l.X) ** 2 + (Z - l.Z) ** 2) / 0.62;
        if (d > 7) continue;
        const b = l.b * Math.exp(-d);
        luz += b;
        if (b > maior) {
          maior = b;
          cor = l.cor;
        }
      }
      /* a luz da máquina, no meio; e o foco que recebe o objeto */
      luz += 0.34 * Math.exp(-((X * X) / 0.9 + (Z - 3.7) ** 2 / 0.5)) * (1 + f.ocupado);
      const figura = estampa(X, Z);
      const forca = figura ? 0.3 + negra * 0.42 + luz * 0.62 : 0.07 + luz * 0.44;
      f.p(
        x,
        y,
        (figura ? 1.35 + negra * 0.25 : 0.95 + luz * 0.3) * u * mist(0.9, 1.15, lim((6 - Z) / 3)),
        figura ? ((figura - 1) as Cor) : cor,
        f.claro ? (figura ? 0.34 + luz * 0.4 + negra * 0.2 : 0.12 + luz * 0.3) : lim(forca),
      );
    }
    y += passo * 0.8;
  }
  /* a poça de luz de cada tela, macia */
  for (const l of luzes) {
    const s = ve(f, l.X, 0, l.Z);
    f.luz(ex, ey, s * 0.72, l.cor, (f.claro ? 0.09 : 0.13) * l.b);
  }
}

/** A parede do fundo: o painel de luz (a onda da sala; com som, a dele), o rodapé e as lâmpadas do teto que fogem para o fundo. */
function parede(f: Folha) {
  const { u, w } = f;
  const s = foco(f) / FUNDO;
  const passo = 6.6 * u;
  const cx = f.lugar.x - (f.olhar * 34 * u) / FUNDO;
  ve(f, 0, 0, FUNDO);
  const chao = ey;
  const negra = hora(f, NEGRA);
  for (let i = Math.floor((-cx - 4) / passo); cx + i * passo < w + 4; i++) {
    const x = cx + i * passo;
    const longe = Math.abs(i * passo) / (w * 0.5);
    const som = f.eco(longe * 1.1);
    const onda = 0.34 + 0.2 * Math.sin(i * 0.21 - f.t * 0.8) + 0.14 * Math.sin(i * 0.47 + f.t * 0.5);
    const nivel = Math.max(onda, som * (0.6 + 0.4 * Math.sin(i * 1.9 + f.t * 7)));
    for (let j = 0; j < 11; j++) {
      const y = chao - (2.12 + j * 0.092) * s;
      if (y < f.topo - 4 || f.escondido(x, y)) continue;
      const acesa = j / 11 < nivel;
      const ponta = acesa && (j + 1) / 11 >= nivel;
      f.p(
        x,
        y,
        (acesa ? 1.75 : 0.85) * u,
        ponta ? 0 : j > 5 ? 1 : 2,
        (acesa ? (ponta ? 0.95 : 0.62) : 0.16) * (1 - longe * 0.25),
      );
    }
    /* a parede de baixo: lambris, quase no escuro */
    for (let j = 0; j < 14; j++) {
      const y = chao - (0.05 + j * 0.14) * s;
      if (f.escondido(x, y)) continue;
      const friso = j === 0 || j === 8;
      f.p(
        x,
        y,
        0.95 * u,
        friso && negra > 0.4 ? 2 : 0,
        f.claro ? (friso ? 0.4 : 0.15) : friso ? 0.34 : i % 4 === 0 ? 0.13 : 0.07,
      );
    }
  }
  /* o teto: trilhos de lâmpadas que correm para o fundo */
  for (const X of [-4.2, -2.5, -0.85, 0.85, 2.5, 4.2])
    for (let k = 0; k < 24; k++) {
      const Z = 2.6 + (k / 23) ** 1.5 * (FUNDO - 2.6);
      const m = ve(f, X, 2.95, Z);
      if (ey < f.topo - 6 || f.escondido(ex, ey)) continue;
      const corre = Math.max(0, Math.cos((k / 6 + Math.floor(f.t * 6) / 14) * TAU)) ** 3;
      f.p(ex, ey, 0.011 * m + corre * 0.8 * u, corre > 0.4 ? 1 : 0, 0.28 + corre * 0.65);
    }
}

function rolaFicha(f: Folha) {
  const { u } = f;
  const { v, quem } = ficha(f);
  if (v > 5) return;
  const g = gabinetes(f)[quem];
  const lado = Math.sign(g.X);
  /* o caminho: entra pela frente, faz a curva no meio do carpete e chega na fenda */
  const fx = g.X + Math.sin(g.vira) * 0.36;
  const fz = g.Z - Math.cos(g.vira) * 0.36;
  const q = lim(v / 4.1);
  const pula = lim((v - 4.1) / 0.8);
  const X = mist(-lado * 2.3, fx - lado * 0.42, q) + Math.sin(q * Math.PI) * lado * 0.25;
  const Z = mist(2.75, fz - 0.42, q) - Math.sin(q * Math.PI) * 0.2;
  const y = 0.13 + Math.abs(Math.sin(v * 5)) * 0.05 * (1 - q) + Math.sin(pula * Math.PI) * 0.42 + pula * 0.36;
  const s = ve(f, mist(X, fx, pula), y, mist(Z, fz, pula));
  const R = 0.13 * s * (1 - pula * 0.45);
  const gira = Math.abs(Math.cos(v * 3.1)) * 0.75 + 0.25;
  const [x0, y0] = [ex, ey];
  for (let i = 0; i < 46; i++) {
    const r = i < 20 ? 1 : Math.sqrt((i - 19.5) / 26) * 0.78;
    const a = i < 20 ? (i / 20) * TAU : i * GIRO;
    const [dx, dy] = [Math.cos(a) * r, Math.sin(a) * r];
    f.p(x0 + dx * R * gira, y0 + dy * R, 1.45 * u, i < 20 && dy < 0.2 ? 0 : 1, 0.62 + 0.38 * lim(0.5 - dy));
  }
  f.luz(x0, y0, R * 2.6, 1, 0.3);
  ve(f, mist(X, fx, pula), 0, mist(Z, fz, pula));
  for (let i = -3; i <= 3; i++) f.p(ex + i * 3 * u * gira, ey, 1.2 * u, f.claro ? 0 : 1, 0.4 * (1 - pula));
}

/** Muito perto, fora de foco: o manche e os botões do gabinete em que a pessoa está. */
function perto(f: Folha) {
  const { u, w } = f;
  const anda = -f.olhar * 28 * u;
  const y = f.chao + 34 * u;
  const pende = Math.sin(f.t * 0.6) * 5 * u;
  const x = 26 * u + anda;
  for (let i = 0; i < 6; i++) f.luz(x + (pende * i) / 6, y - i * 13 * u, 13 * u, 0, f.claro ? 0.12 : 0.16);
  f.luz(x + pende, y - 84 * u, 38 * u, 1, f.claro ? 0.34 : 0.42);
  f.luz(x + pende - 7 * u, y - 92 * u, 14 * u, 0, 0.24);
  for (let i = 0; i < 3; i++) {
    const aperta = Math.sin(f.t * 0.9 + i * 2.1) > 0.8 ? 1 : 0;
    f.luz(
      w - (22 + i * 50) * u + anda,
      y - (22 - i * 13 - aperta * 5) * u,
      31 * u,
      i % 2 ? 1 : 2,
      (f.claro ? 0.26 : 0.3) + aperta * 0.1,
    );
  }
}

/* ── O objeto: montado bloco por bloco, linha por linha ────────────────────────────────────────────────────────────────── */
const BLOCO = 1 / 17;
/** O bloco da bolinha da vez (`mexe` diz, `viaja` usa): coluna, linha, e o tamanho dele em pixels. */
let coluna = 0;
let linha = 0;
let tam = 1;
/** O andamento de verdade (0 a 1) de quem se forma: o contrário da passagem macia. */
const andamento = (f: Folha) => 0.5 - Math.sin(Math.asin(1 - 2 * lim(f.ocupado)) / 3);

const cena: CenaViva = {
  chao(f) {
    carpete(f);
  },
  lugar(f) {
    /* da frente para o fundo */
    const todos = gabinetes(f);
    for (let i = 0; i < todos.length; i++) gabinete(f, todos[i], i);
    if (!estreita(f) || f.ocupado < 0.5) maquina(f);
    parede(f);
    rolaFicha(f);
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'objeto:trofeu', tamanho: 1.04 } /* a taça da casa */,
    vazio: { gravura: 'palavra:504', tamanho: 0.86 } /* as fichas, à espera de quem jogue */,
    ouvir: { gravura: 'palavra:474', tamanho: 1.04 } /* o robô, de antena em pé */,
    ler: { gravura: 'palavra:406', tamanho: 0.84 } /* o mapa da fase */,
    jogar: { gravura: 'palavra:760', tamanho: 0.92 } /* as peças que se encaixam */,
  },
  pe: (f) => f.chao + 34 * f.u,
  /* cai do alto, na coluna dela */
  materia: (f, a, b) => [f.lugar.x + (Math.round(a * 16) - 8) * 16 * f.u, f.topo + b * 20 * f.u],
  tempos: [2.2, 1.1],
  viaja(f, g, mx, my) {
    /* os blocos inteiros viajam juntos: quem decide é o bloco, não a bolinha */
    const k = andamento(f);
    const s = acaso(linha * 31 + coluna * 7 + 500);
    const h = lim(linha * BLOCO);
    if (f.indo > 0) {
      const v = lim((k - 0.1 - h * 0.27 - s * 0.12) / 0.34);
      const salta = Math.floor(v * 9) / 9;
      g.y -= Math.round(((1 - salta) * (g.y - my)) / tam) * tam;
      g.x += Math.round((1 - salta) * (s - 0.5) * 7) * tam;
      if (v < 0.95) g.cor = s > 0.5 ? 1 : 2;
      if (v <= 0) g.a = 0;
      return;
    }
    /* a linha completa acende e se abre do meio para fora */
    const v = lim((0.78 - k - (1 - h) * 0.3) / 0.36);
    const abre = Math.floor(v * 8) / 8;
    g.x += Math.sign(g.x - f.lugar.x || 1) * abre * abre * 210 * f.u;
    if (v > 0.02) g.cor = v < 0.25 ? 0 : linha % 2 ? 1 : 2;
    g.a *= 1 - abre * 0.9;
    if (mx < 0) g.a = 0;
  },
  mexe(f, g, x, y, s, l) {
    /* cada bloco tem um vão em volta e o chanfro: claro em cima, escuro embaixo */
    const [i, j] = [Math.floor(x / BLOCO), Math.floor((0.5 - y) / BLOCO)];
    [coluna, linha, tam] = [i, j, BLOCO * l];
    const dx = x / BLOCO - i - 0.5;
    const dy = 0.5 - ((0.5 - y) / BLOCO - j);
    g.x -= dx * BLOCO * l * 0.15;
    g.y -= dy * BLOCO * l * 0.15;
    const chanfro = 0.86 - dy * 0.42 - dx * 0.2;
    const passou = Math.floor(f.t * 9) % 46;
    const varre = passou - (17 - j) - i * 0.5 - 6;
    const lustro = varre > -1 && varre < 1.6 ? 0.32 : 0;
    const cheio = g.a < 0.7 ? 1.42 : 1.06;
    g.a = lim((g.a * 0.3 + 0.68) * (f.claro ? 1.24 - chanfro * 0.42 : chanfro) + lustro);
    /* bloco é cheio: o miolo tem o mesmo tamanho da beira */
    g.r *= cheio;
    /* parado, ele respira em dois quadros, como nos jogos antigos */
    if (Math.floor(f.t * 1.6) % 2) g.y += (0.5 - y) * l * 0.016;
    if (s > 0.985 && f.som > 0.2) g.cor = 1;
  },
};
export default cena;
