import { acaso, GIRO, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha } from '../tipos';

/**
 * VINIL: uma sala à noite. O toca-discos na frente, uma caixa de som de cada lado, a estante de discos e a janela com a cidade na
 * bruma. Quem acende tudo é o abajur: é dele o reflexo que corre nos sulcos. O som SAI do sulco, sobe do selo para a beira, vira
 * poeira de luz na agulha, atravessa a sala em pauta e empurra o cone das caixas.
 *
 * A noite anda, devagar: o abajur aceso, a chuva no vidro, e a luz da rua entrando com o abajur baixo.
 */
/** Quanto vale agora cada hora da noite (0 a 1): um minuto cada, com a passagem macia. */
const hora = (f: Folha, k: number) => {
  const d = Math.abs((((f.t / 60 + 0.22 - k) % 3) + 3) % 3 - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const CHUVA = 1;
const RUA = 2;

/** Livre, o disco é visto de cima; com alguém no selo, a câmera desce. */
const inclina = (f: Folha) => mist(0.205, 0.16, liso(f.ocupado));
/** As beiras do tampo, em raios do disco. */
const FRENTE = 1.1;
const FUNDO = -1.12;
const ESQ = -1.13;
const DIR = 1.36;
/** No celular cabe menos sala: ficam o disco, o abajur, a janela e a estante. */
const estreita = (f: Folha) => f.w < 700 * f.u;
const disco = (f: Folha) => {
  const I = inclina(f);
  const R = Math.min(f.w * (estreita(f) ? 0.35 : 0.27), f.lugar.w * 0.36, 390 * f.u, (f.chao - f.topo) * 1.22);
  return { x: f.lugar.x - R * 0.08, y: f.chao - 20 * f.u - R * I * FRENTE, R, I };
};
type Disco = ReturnType<typeof disco>;
/** Um ponto do tampo: `X` e `Z` em raios do disco, com a frente um pouco mais larga que o fundo. */
const tampo = (d: Disco, X: number, Z: number) => [d.x + X * d.R * (1 + Z * 0.05), d.y + Z * d.R * d.I] as const;
const giro = (f: Folha) => f.t * 0.35;

/** O abajur: a luz da sala. `forca` baixa quando é a rua que ilumina. */
const lampada = (f: Folha) => ({
  x: f.lugar.x + Math.min(f.w * 0.292, 430 * f.u) - f.olhar * 4 * f.u,
  y: f.topo + 78 * f.u,
  forca: 1 - 0.42 * hora(f, RUA),
});
type Luz = ReturnType<typeof lampada>;
const clareia = (f: Folha, l: Luz, x: number, y: number, alcance = 230) =>
  l.forca / (1 + ((x - l.x) ** 2 + ((y - l.y) * 1.25) ** 2) / (alcance * f.u) ** 2);
/** No escuro o que está na luz tem mais tinta; no papel, o que está na sombra. */
const tom = (f: Folha, luz: number) => (f.claro ? 0.9 - 0.78 * lim(luz) : 0.07 + 0.93 * lim(luz));

/** O quanto o sulco salta neste raio (0 a 1) e neste ângulo. */
const relevo = (f: Folha, q: number, a: number) => {
  const som = f.eco((q - 0.3) * 1.4);
  const calma = 1.1 * Math.sin(q * 20 - f.t * 1.2) * Math.sin(a * 2 + 1);
  if (som < 0.004) return calma * f.u;
  const onda = (0.45 + 0.55 * Math.sin(a * 4 + q * 5 - f.t * 4)) * Math.sin(q * 17 - f.t * 6) ** 2;
  return (calma + som * 42 * (1 - q * 0.45) * onda) * f.u;
};
/** Onde a agulha pousa, em ângulo. */
const AGULHA = 0.46;
const ponta = (f: Folha, d: Disco) => {
  const q = 0.7 + 0.02 * Math.sin(f.t * 0.2);
  return [
    d.x + Math.cos(AGULHA) * d.R * q,
    /* a tela mudou: a agulha levanta, espera e pousa de novo */
    d.y + Math.sin(AGULHA) * d.R * q * d.I - relevo(f, q, AGULHA) - (2 + 26 * liso(f.troca * 1.8)) * f.u,
  ] as const;
};

/* ── A frase: de tempos em tempos a poeira da agulha se junta em pauta e vai até as caixas ── */
const CICLO = 18;
/** Quanto da travessia ela já fez (menos de 0 e mais de 1: não há frase no ar). */
const frase = (f: Folha) => ((f.t % CICLO) - 3.4) / 7.2;
/** O empurrão no cone: o som de verdade, e um sopro quando a frase chega. */
const empurra = (f: Folha) => {
  const chega = frase(f) - 0.86;
  return f.eco(0.3) + (chega > 0 ? 0.42 * Math.exp(-chega * 6) * Math.sin(Math.min(1, chega * 12) * 1.571) : 0);
};
const caixa = (f: Folha, lado: number) => {
  const s = Math.min(1, f.w / (1120 * f.u));
  const alto = Math.min(196 * s, (f.chao - f.topo) / f.u - 104) * f.u;
  const meia = 60 * s * f.u;
  const x = lado < 0 ? Math.max(meia + 34 * s * f.u, f.lugar.x - f.w * 0.392) : f.lugar.x + f.w * 0.43;
  return { x: x - f.olhar * 9 * f.u, pe: f.chao - 30 * f.u, alto, meia, s };
};
type Caixa = ReturnType<typeof caixa>;

function sulcos(f: Folha, d: Disco, l: Luz, paraLuz: number) {
  const { u } = f;
  const rua = hora(f, RUA);
  const voltas = Math.round(lim((d.R / u) * 0.066, 12, 25));
  /* de vez em quando uma volta de luz corre do selo para a beira */
  const pulso = ((f.t + 9) % 23) / 5;
  for (let k = 0; k < voltas; k++) {
    const q = 0.33 + (k / (voltas - 1)) * 0.67;
    const silencio = k % 8 === 6; /* entre uma música e outra */
    const n = Math.round((q * d.R * TAU * 0.6) / (6.5 * u));
    const som = f.eco((q - 0.3) * 1.4);
    const passa = pulso < 1.2 ? Math.exp(-(((q - pulso) / 0.06) ** 2)) * (1.2 - pulso) : 0;
    const corre = 0.07 * Math.sin(q * 11 - f.t * 0.9) + 0.04 * Math.sin(q * 31 + f.t * 1.7);
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) / 2) / n) * TAU + giro(f);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const x = d.x + c * d.R * q;
      const y = d.y + s * d.R * q * d.I;
      const feixe = Math.exp(-(Math.sin(a - paraLuz + corre) ** 2) * 24) * l.forca;
      const daRua = Math.exp(-(Math.sin(a - 1.32 - corre) ** 2) * mist(60, 26, rua)) * mist(0.3, 0.9, rua);
      const brilho =
        0.2 + 0.5 * clareia(f, l, x, y, 210) + feixe * 0.8 + daRua + som * 0.3 - (silencio ? 0.12 : 0);
      const quente =
        (som > 0.3 && k % 3 === 0) || passa > 0.42 || (feixe > 0.3 && feixe < 0.62 && (i + k) % 3 === 0);
      f.p(
        x,
        y - relevo(f, q, a),
        ((f.claro ? 1.02 : 0.88) + Math.max(feixe, daRua * 0.7) * 0.62 + passa * 0.4 + (k === voltas - 1 ? 0.3 : 0)) *
          (0.76 + 0.3 * s) *
          u,
        quente ? 1 : daRua > 0.24 && k % 2 ? 2 : 0,
        quente ? 0.5 + 0.5 * Math.max(feixe, passa) : tom(f, brilho),
      );
    }
  }
}

function toca(f: Folha, d: Disco, l: Luz) {
  const { u } = f;
  /* a luz do abajur vira dois feixes no disco: um para o lado dele, outro para quem olha */
  const paraLuz = Math.atan2((l.y - d.y) / d.I, l.x - d.x) + 0.16;
  sulcos(f, d, l, paraLuz);
  /* a poeira pousada nele: é por ela que se vê girar */
  for (let i = 0; i < 46; i++) {
    const q = 0.36 + acaso(i + 60) * 0.6;
    const a = acaso(i + 11) * TAU + giro(f);
    f.p(
      d.x + Math.cos(a) * d.R * q,
      d.y + Math.sin(a) * d.R * q * d.I - relevo(f, q, a) - u,
      1.25 * u,
      i % 3 ? 0 : 1,
      0.2 + 0.8 * Math.exp(-(Math.sin(a - paraLuz) ** 2) * 9),
    );
  }
  /* o prato: a beira grossa, com os pontinhos que correm */
  for (let j = 0; j < 3; j++) {
    const n = Math.round((d.R * 2.6) / (j === 1 ? 9 * u : 5 * u));
    const anda = j === 1 ? ((giro(f) * n) / Math.PI) % 1 : 0;
    for (let i = 0; i < n; i++) {
      const a = ((i + anda) / n) * Math.PI;
      f.p(
        d.x + Math.cos(a) * d.R * 1.012,
        d.y + Math.sin(a) * d.R * d.I + (3 + j * 3.6) * u,
        (j === 1 ? 1.5 : 1) * u,
        j === 1 ? 1 : 0,
        (j === 1 ? 0.85 : 0.55) * Math.sin(a) ** 0.7,
      );
    }
  }
  /* o selo: aceso, com o nome da música dando a volta */
  f.luz(d.x, d.y, d.R * 0.42, 1, f.claro ? 0.1 : 0.16);
  const passo = Math.max(0.027, (5 * u) / d.R);
  for (let r = 0.045; r < 0.292; r += passo) {
    const n = Math.max(6, Math.round((r * d.R * TAU * 0.6) / (5.1 * u)));
    for (let i = 0; i < n; i++) {
      const volta = (i / n) * TAU;
      const a = volta + giro(f);
      const letra = (r > 0.19 && r < 0.245 && Math.sin(volta * 17) > 0.1 && Math.sin(volta * 3) > -0.55) || r < 0.06;
      const feixe = Math.exp(-(Math.sin(a - paraLuz) ** 2) * 7);
      f.p(
        d.x + Math.cos(a) * d.R * r,
        d.y + Math.sin(a) * d.R * r * d.I - relevo(f, 0.3, a) * 0.3,
        (1.35 + 0.3 * Math.sin(a) + feixe * 0.25) * u,
        letra ? 0 : 1,
        letra ? 0.95 : 0.56 + 0.44 * feixe,
      );
    }
  }
}

function movel(f: Folha, d: Disco, l: Luz) {
  const { u } = f;
  /* o tampo de madeira em volta do disco: veio comprido, luz do abajur, sombra do prato */
  const linhas = Math.round((d.R * d.I * (FRENTE - FUNDO)) / (5.4 * u));
  const n = Math.round((d.R * (DIR - ESQ)) / (6.2 * u));
  for (let j = 0; j <= linhas; j++) {
    const Z = mist(FUNDO, FRENTE, j / linhas);
    for (let i = 0; i <= n; i++) {
      const X = mist(ESQ, DIR, (i + (j % 2) * 0.5) / n);
      const raio = X * X + Z * Z;
      if (raio < 1.075 || X > DIR) continue;
      const [x, y] = tampo(d, X, Z);
      const veio = 0.5 + 0.5 * Math.sin(Z * 34 + Math.sin(X * 2.3 + j * 0.13) * 2.6 + Math.sin(X * 7) * 0.5);
      const beira = j === 0 || j === linhas || i === 0 || i >= n - 1;
      const sombra = raio < 1.26 && Z > -0.2 ? 0.34 : 1;
      f.p(
        x,
        y,
        (beira ? 1.25 : 0.95) * u,
        veio > 0.8 && !beira ? 1 : 0,
        tom(f, (beira ? 0.34 : 0.05) + clareia(f, l, x, y, 190) * (0.3 + 0.66 * veio) * sombra) *
          (f.claro ? 0.72 : 1),
      );
    }
  }
  /* a frente da caixa: verniz, três botões, a luzinha */
  const [x0, y0] = tampo(d, ESQ, FRENTE);
  const [x1] = tampo(d, DIR, FRENTE);
  const alto = 40 * u;
  for (let j = 1; j <= 8; j++)
    for (let i = 0; i <= n; i++) {
      const x = mist(x0, x1, (i + (j % 2) * 0.5) / n);
      if (x > x1) continue;
      const veio = Math.sin(j * 1.9 + Math.sin(x / (120 * u) + j * 0.4) * 2.8) * 0.5 + 0.5;
      const lustro = Math.exp(-(((x - l.x + 60 * u) / (170 * u)) ** 2)) * 0.45 * l.forca;
      f.p(
        x,
        y0 + (j / 8) * alto,
        1.1 * u,
        veio > 0.55 ? 1 : 0,
        (f.claro ? 0.42 + veio * 0.36 - lustro * 0.5 : 0.17 + veio * 0.3 + lustro) * (1 - j * 0.05),
      );
    }
  for (let k = 0; k < 3; k++) {
    const [bx, by, r] = [x0 + (34 + k * 32) * u, y0 + 18 * u, k ? 8.5 : 11];
    for (let i = 0; i < r * 5; i++) {
      const q = Math.sqrt((i + 0.5) / (r * 5));
      const a = i * GIRO;
      f.p(
        bx + Math.cos(a) * q * r * u,
        by + Math.sin(a) * q * r * u,
        1.35 * u,
        0,
        tom(f, 0.55 + 0.42 * Math.cos(a + 0.7) * q),
      );
    }
    const vira = k ? k - 2.2 + 0.25 * Math.sin(f.t * 0.21 + k) : -1.2;
    for (let i = 4; i < 10; i += 2) f.p(bx + Math.cos(vira) * i * u, by + Math.sin(vira) * i * u, 1.3 * u, 1, 1);
  }
  f.p(x1 - 30 * u, y0 + 18 * u, 2.6 * u, 1, 1);
  f.luz(x1 - 30 * u, y0 + 18 * u, 17 * u, 1, 0.32 + 0.06 * Math.sin(f.t * 0.9) + empurra(f) * 0.2);
  /* o que passa por trás dele some */
  for (let x = x0; x < x1; x += 4) {
    const X = (x - d.x) / d.R;
    let Z = FUNDO;
    if (X < ESQ * 0.944) Z = mist(FRENTE, FUNDO, (X - ESQ * 1.055) / (-ESQ * 0.111));
    else if (X > DIR * 0.944) Z = mist(FUNDO, FRENTE, (X - DIR * 0.944) / (DIR * 0.111));
    f.cobre(x, d.y + Z * d.R * d.I);
  }
  /* o aparador: a madeira que segura tudo, com o clarão do abajur deitado nela */
  for (let j = 0; j < 9; j++) {
    const y = f.chao + (-34 + j * 10 + j * j * 0.35) * u;
    const passo = (7.6 + j * 0.5) * u;
    for (let x = ((j % 2) * passo) / 2 - 4; x < f.w; x += passo) {
      if (y < y0 + alto && f.escondido(x, y)) continue;
      const X = (x + f.olhar * j * u) / u;
      const veio = Math.sin(j * 2.4 + Math.sin(X / 190 + j) * 2.2) * 0.5 + 0.5;
      const luz = 0.08 + veio * 0.14 + clareia(f, l, x, y - 150 * u, 250) * 0.42;
      f.p(x, y, (0.95 + j * 0.05) * u, 0, tom(f, luz) * (f.claro ? 0.4 : 0.8));
    }
  }
}

function braco(f: Folha, d: Disco) {
  const { u } = f;
  const [px, py] = ponta(f, d);
  const [bx, pe] = tampo(d, 1.19, -0.6);
  const by = pe - 26 * u;
  /* a base: três degraus redondos, claros do lado da luz */
  for (let k = 0; k < 9; k++) {
    const r = k < 2 ? 27 : k < 7 ? 13 : 18;
    for (let i = 0; i <= r + 5; i++) {
      const a = (i / (r + 5)) * Math.PI;
      f.p(
        bx + Math.cos(a) * r * u,
        pe + (Math.sin(a) * r * 0.3 - k * 3.3) * u,
        1.3 * u,
        0,
        tom(f, 0.34 + 0.6 * Math.cos(a - 0.6) ** 3),
      );
    }
  }
  /* o tubo, em curva suave, e o contrapeso atrás */
  const dx = px - bx;
  const dy = py - 9 * u - by;
  const n = Math.round(Math.hypot(dx, dy) / (3.3 * u));
  for (let i = -9; i <= n; i++) {
    const k = i / n;
    const curva = (Math.sin(lim(k) * Math.PI) * 13 + Math.sin(lim(k) * TAU) * 5) * u;
    const grosso = i < -2 ? 3 : 1;
    for (let j = -grosso; j <= grosso; j++)
      f.p(
        bx + dx * k + curva * 0.8 + j * 0.9 * u,
        by + dy * k - Math.sin(lim(k) * Math.PI) * 9 * u + curva * 0.25 + j * 2.1 * u,
        1.4 * u,
        0,
        tom(f, 0.86 - ((j + grosso) / (grosso * 2)) * 0.62),
      );
  }
  /* a cabeça, com a agulha acesa */
  const a = Math.atan2(dy, dx) + 0.25;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  for (let i = 0; i < 7; i++)
    for (let j = -2; j <= 2; j++)
      f.p(
        px + (c * (i - 5.5) * 3.2 - s * j * 2.9) * u,
        py + (s * (i - 5.5) * 3.2 + c * j * 2.6 - 8) * u,
        1.5 * u,
        i === 5 ? 1 : 0,
        tom(f, 0.92 - (j + 2) * 0.16),
      );
  for (let i = 0; i < 4; i++) f.p(px, py - i * 2 * u, 1.2 * u, 1, 1);
  f.luz(px, py, (34 + f.som * 46) * u, 1, 0.34 + 0.05 * Math.sin(f.t * 1.4) + f.som * 0.4);
}

/** O caminho da agulha até o cone de uma caixa: um arco por cima do disco. */
const caminho = (f: Folha, d: Disco, lado: number) => {
  const [px, py] = ponta(f, d);
  const c = caixa(f, lado);
  const cy = c.pe - c.alto * 0.34;
  const mx = (px + c.x) / 2;
  const my = Math.max(f.topo - 60 * f.u, Math.min(py, cy) - (lado < 0 ? 230 : 70) * f.u);
  return (v: number) => {
    const w = 1 - v;
    return [
      w * w * px + 2 * w * v * mx + v * v * c.x,
      w * w * (py - 12 * f.u) + 2 * w * v * my + v * v * cy,
    ] as const;
  };
};
/** Uma nota: a cabeça cheia e deitada, a haste e a bandeira (ou a barra, se são duas). */
function nota(f: Folha, x: number, y: number, t: number, dupla: boolean, cor: Cor, forca: number) {
  for (let g = 0; g < (dupla ? 2 : 1); g++) {
    const X = x + g * t * 0.72;
    const Y = y - g * t * 0.1;
    for (let i = 0; i < 20; i++) {
      const q = Math.sqrt((i + 0.5) / 20) * t * 0.19;
      const a = Math.cos(i * GIRO) * q * 1.3;
      f.p(X + a, Y + Math.sin(i * GIRO) * q * 0.9 - a * 0.35, 1.35 * f.u, cor, forca);
    }
    for (let i = 0; i < 10; i++) f.p(X + t * 0.25, Y - i * t * 0.095, 1.15 * f.u, cor, forca * 0.95);
  }
  for (let i = 0; i < 9; i++) {
    const q = i / 8;
    if (dupla)
      for (const g of [0, 0.1])
        f.p(x + t * (0.25 + q * 0.72), y - t * (0.9 + q * 0.1 - g), 1.25 * f.u, cor, forca * 0.95);
    else f.p(x + t * (0.25 + Math.sin(q * 2.4) * 0.26), y - t * (0.9 - q * 0.55), 1.15 * f.u, cor, forca * 0.85);
  }
}
function musica(f: Folha, d: Disco) {
  const { u } = f;
  const v0 = frase(f);
  const livre = 1 - 0.55 * liso(f.ocupado);
  for (const lado of [-1, 1]) {
    const onde = caminho(f, d, lado);
    /* a poeira de luz que a agulha solta o tempo todo, e que o som engrossa */
    const n = lado < 0 ? 130 : 80;
    for (let i = 0; i < n; i++) {
      const s = acaso(i + 31 * lado + 40);
      const v = (f.t * (0.05 + s * 0.045) + acaso(i + 7)) % 1;
      const som = f.eco(v * 0.7);
      const [x, y] = onde(v);
      const largo = Math.sin(v * Math.PI) * (26 + som * 34);
      f.p(
        x + Math.sin(f.t * 0.8 + i * 2) * 5 * u,
        y + ((acaso(i + 77) - 0.5) * 2 + Math.sin(v * 13 - f.t * 1.5) * 0.4) * largo * u,
        (0.75 + s * 0.7 + som * 0.6) * u,
        i % 3 ? 1 : 0,
        Math.sin(v * Math.PI) ** 0.6 * (0.36 + 0.5 * som) * livre,
      );
    }
    /* a pauta: cinco linhas que se acendem só onde a frase passa, e as notas em cima delas */
    if (v0 < -0.1 || v0 > 1.15) continue;
    const passos = lado < 0 ? 150 : 84;
    for (let i = 0; i <= passos; i++) {
      const v = i / passos;
      const perto = Math.exp(-(((v - v0) / 0.15) ** 2));
      if (perto < 0.06) continue;
      const [x, y] = onde(v);
      const abre = Math.sin(v * Math.PI) ** 0.6 * 6.4 * u;
      for (let k = -2; k <= 2; k++)
        f.p(x, y + (k + Math.sin(v * 11 - f.t * 1.4) * 0.9) * abre, 0.95 * u, 0, perto * 0.5 * livre);
    }
    for (let i = 0; i < 4; i++) {
      const v = v0 + 0.13 - i * 0.085;
      if (v < 0.04 || v > 0.97) continue;
      const [x, y] = onde(v);
      const abre = Math.sin(v * Math.PI) ** 0.6;
      nota(
        f,
        x,
        y + (((i * 7) % 5) - 1.5 + Math.sin(v * 11 - f.t * 1.4) * 0.9) * 6.4 * abre * u,
        mist(12, 34, abre) * (estreita(f) ? 0.62 : 1) * u,
        i % 3 === 1,
        i % 2 ? 0 : 1,
        lim(Math.sin(v * Math.PI) * 2.6) * livre,
      );
    }
  }
}

/** Uma caixa de som: madeira, e dois cones fundos que o som empurra. */
function som(f: Folha, c: Caixa, l: Luz) {
  const { u } = f;
  const daLuz = Math.sign(l.x - c.x) || 1;
  const vai = empurra(f);
  const passo = 5.7 * u;
  const topo = c.pe - c.alto;
  const cy = c.pe - c.alto * 0.34;
  const ty = c.pe - c.alto * 0.79;
  const R = 45 * c.s * u;
  const r = 20 * c.s * u;
  const perto = clareia(f, l, c.x, c.pe - c.alto * 0.6, 300);
  for (let y = topo, j = 0; y < c.pe; y += passo, j++)
    for (let x = -c.meia + (j % 2) * passo * 0.5; x <= c.meia; x += passo) {
      if (x * x + (y - cy) ** 2 < R * R * 1.2 || x * x + (y - ty) ** 2 < r * r * 1.44 || f.escondido(c.x + x, y)) continue;
      const beira = Math.abs(x) > c.meia - passo * 0.7 || j === 0;
      const veio = 0.5 + 0.5 * Math.sin((x * 0.5 + Math.sin((y * 0.03) / u) * 4) / u);
      const luz = (beira ? 0.3 : 0.06) + perto * (0.42 + (0.4 * x * daLuz) / c.meia + veio * 0.14);
      f.p(c.x + x, y, (beira ? 1.3 : 1) * u, veio > 0.72 && !beira ? 1 : 0, tom(f, luz) * (f.claro ? 0.8 : 1));
    }
  for (let x = -c.meia; x <= c.meia; x += 4) f.cobre(c.x + x, topo);
  for (const [y0, raio, forca] of [
    [cy, R, vai],
    [ty, r, vai * 0.6],
  ]) {
    const aneis = Math.max(3, Math.round(raio / (4.6 * u)));
    for (let k = 0; k <= aneis; k++) {
      const q = k / aneis;
      const rr = raio * q * (1 + (1 - q) * forca * 0.42);
      const n = Math.max(1, Math.round((rr * TAU) / (4.9 * u)));
      /* a tampa e a borda saltam, o cone afunda: a luz bate do lado de lá */
      const cheio = q < 0.3 || q > 0.86 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + k * 0.4;
        const lado = (Math.cos(a) * daLuz * 0.8 - Math.sin(a) * 0.6) * cheio;
        f.p(
          c.x + Math.cos(a) * rr,
          y0 + Math.sin(a) * rr,
          (1.15 + (q > 0.86 ? 0.35 : 0) + forca * (1 - q) * 0.5) * u,
          q < 0.3 || (forca > 0.25 && k % 2 === 1) ? 1 : 0,
          tom(f, 0.16 + perto * 0.3 + 0.34 * lado * (0.5 + perto) + forca * 0.4 + (q > 0.86 ? 0.22 : 0)),
        );
      }
    }
  }
  /* o ar que ele empurra */
  if (vai > 0.03)
    for (let k = 0; k < 3; k++) {
      const v = (f.t * 0.7 + k / 3) % 1;
      const rr = R * (1.15 + v * 1.5);
      const n = Math.round((rr * TAU) / (9 * u));
      for (let i = 0; i < n; i++)
        f.p(
          c.x + Math.cos((i / n) * TAU) * rr,
          cy + Math.sin((i / n) * TAU) * rr,
          1.05 * u,
          1,
          vai * (1 - v) * 0.7 * lim(v * 6),
        );
    }
}

/** A planta em cima da caixa da esquerda: ramos que caem, folhas cheias, e o som mexe com ela. */
function planta(f: Folha, c: Caixa) {
  const { u } = f;
  const s = c.s * u;
  const pe = c.pe - c.alto;
  const x0 = c.x - 16 * s;
  for (let j = 0; j < 6; j++)
    for (let i = -5; i <= 5; i++)
      f.p(
        x0 + (i / 5) * (13 + j * 1.3) * s,
        pe - (j * 4 + 2) * s + Math.sqrt(1 - (i / 5) ** 2) * 2 * s,
        1.4 * u,
        1,
        0.3 + 0.066 * (i + 5),
      );
  for (let g = 0; g < 9; g++) {
    const lado = g % 2 ? 1 : -1;
    const longe = (20 + acaso(g + 3) * 54) * (lado > 0 ? 1.25 : 0.95);
    const cai = g < 3 ? -14 : 22 + acaso(g + 9) * 78;
    const n = (5 + (g % 3)) * 4;
    for (let k = 1; k <= n; k++) {
      const q = k / n;
      const treme = (Math.sin(f.t * 0.7 + g * 1.7 + q * 2) * 3 + empurra(f) * Math.sin(f.t * 4 + g) * 6) * q;
      const x = x0 + (lado * longe * Math.sin(q * 1.6) + treme) * s;
      const y = pe + (cai * q * q - 24 - Math.sin(q * 2.3) * 24) * s;
      if (k % 4) {
        f.p(x, y, u, 0, 0.42);
        continue;
      }
      const l = (12.5 - q * 4) * s;
      const a = lado * (0.5 + q * 0.7) + (k % 8 ? 0.5 : -0.4) + 1.2;
      for (let i = 0; i < 14; i++) {
        const r = Math.sqrt((i + 0.5) / 14);
        const X = Math.cos(i * GIRO) * r * l * 0.95 + l * 0.6;
        const Y = Math.sin(i * GIRO) * r * l * 0.52 * (1 - 0.35 * Math.cos(i * GIRO) * r);
        f.p(
          x + X * Math.cos(a) - Y * Math.sin(a),
          y + X * Math.sin(a) + Y * Math.cos(a),
          1.3 * u,
          0,
          tom(f, Y > 0 ? 0.3 : 0.62) * 0.87,
        );
      }
    }
  }
}

function abajur(f: Folha, l: Luz) {
  const { u } = f;
  const forca = l.forca * (1 + 0.025 * Math.sin(f.t * 0.8) + 0.12 * f.eco(0.2));
  f.luz(l.x, l.y, 250 * u, 1, (f.claro ? 0.12 : 0.17) * forca);
  f.luz(l.x, l.y + 6 * u, 92 * u, 1, (f.claro ? 0.2 : 0.4) * forca);
  /* a cúpula: tecido aceso por dentro */
  for (let j = 0; j <= 12; j++) {
    const q = j / 12;
    const meia = mist(29, 57, q);
    const y = l.y - (1 - q) * 56 * u;
    const n = Math.round((meia * 2) / 4.7);
    for (let i = 0; i <= n; i++) {
      const v = (i + (j % 2) * 0.5) / n;
      const k = v * 2 - 1;
      const x = l.x + k * meia * u;
      if (v > 1 || f.escondido(x, y)) continue;
      const aceso = 0.42 + 0.58 * Math.exp(-((k * 1.25) ** 2 + ((q - 0.72) * 1.7) ** 2) * 1.5);
      f.p(
        x,
        y + Math.sqrt(1 - k * k) * 4.5 * q * u,
        (1.35 + 0.35 * q) * u,
        j === 0 || j === 12 ? 0 : 1,
        aceso * (Math.sin(v * 44) > 0.7 ? 0.7 : 1) * (0.5 + 0.5 * l.forca),
      );
    }
  }
  /* o pé, de louça, com a base pousada no aparador */
  const alto = (f.chao - 30 * u - l.y) / u;
  for (let y = 6; y < alto && !f.escondido(l.x, l.y + y * u); y += 4.4) {
    const q = y / alto;
    const barriga = q > 0.9 ? 22 : y < 16 ? 4 : 5 + 19 * Math.exp(-(((q - 0.58) / 0.2) ** 2));
    const n = Math.max(1, Math.round(barriga / 2.4));
    for (let i = -n; i <= n; i++)
      f.p(
        l.x + (i / n) * barriga * u,
        l.y + y * u,
        1.25 * u,
        0,
        tom(f, 0.22 + 0.62 * Math.exp(-(((i / n + 0.3) / 0.45) ** 2))),
      );
  }
}

/** Os discos guardados: só os que estão perto do abajur se veem de verdade. */
function estante(f: Folha, l: Luz, x0: number, x1: number) {
  const { u } = f;
  const some = (x: number, y: number) => (Math.abs(x - l.x) < 62 * u && y < l.y + 8 * u) || f.escondido(x, y);
  for (let k = 0; k < 3; k++) {
    const pe = f.topo + (70 + k * 78) * u;
    let x = x0 + k * 5 * u;
    for (let i = 0; x < x1; i++) {
      const s = acaso(i * 3 + k * 71);
      if (s > 0.955) {
        x += 26 * u; /* um vão */
        continue;
      }
      const h = (54 + acaso(i + k * 40) * 6) * u;
      const tomba = s < 0.06 ? 9 * u : 0;
      const cor: Cor = s > 0.8 ? 1 : s > 0.68 ? 2 : 0;
      for (let y = 0; y < h; y += 5.4 * u) {
        const X = x + tomba * (y / h);
        const Y = pe - y;
        if (some(X, Y)) continue;
        const luz = clareia(f, l, X, Y, 165);
        const rotulo = y > h * 0.62 && y < h * 0.8;
        f.p(
          X,
          Y,
          (0.95 + luz * 0.3) * u,
          rotulo ? 0 : cor,
          (0.1 + luz * 0.78) * (0.55 + acaso(i + k * 9) * 0.45),
        );
      }
      x += tomba + (5.2 + (i % 4) * 0.7) * u;
    }
    for (let X = x0; X < x1; X += 4.8 * u)
      for (let g = 0; g < 2; g++) {
        const Y = pe + (5 + g * 4) * u;
        if (!some(X, Y)) f.p(X, Y, 1.1 * u, 0, (g ? 0.1 : 0.2) + clareia(f, l, X, Y, 190) * (g ? 0.4 : 0.75));
      }
  }
}

function janela(f: Folha, x0: number, x1: number, pe: number) {
  const { u } = f;
  /* o parapeito some atrás do toca-discos */
  const [y0, y1] = [f.topo + 6 * u, pe];
  const anda = f.olhar * 5 * u;
  const chuva = hora(f, CHUVA);
  const rua = hora(f, RUA);
  const dentro = (x: number, y: number, m: number) =>
    x > x0 + m && x < x1 - m && y > y0 + m && y < y1 && !f.escondido(x, y);
  /* a esquadria, com a luz da sala na beira */
  const beira = 4.6 * u;
  for (let y = y0; y < y1; y += beira)
    for (const [x, g] of [
      [x0, 0.34],
      [x0 + beira, 0.2],
      [(x0 + x1) / 2, 0.3],
      [x1 - beira, 0.26],
      [x1, 0.5],
    ])
      if (!f.escondido(x, y)) f.p(x, y, 1.15 * u, 0, g);
  for (let x = x0; x < x1; x += beira)
    for (const [y, g] of [
      [y0, 0.4],
      [y0 + beira, 0.22],
      [mist(y0, y1, 0.36), 0.28],
    ])
      if (!f.escondido(x, y)) f.p(x, y, 1.1 * u, 0, g);
  /* os prédios: uma sombra pontilhada, com janelas que se acendem e se apagam sem pressa */
  for (let x = x0 - 20 * u, i = 0; x < x1 + 20 * u; i++) {
    const w = (20 + acaso(i + 2) * 26) * u;
    const h = (0.28 + acaso(i + 5) * 0.55) * (y1 - y0);
    for (let y = y1 - h; y < y1; y += 7 * u)
      for (let X = x + 3 * u; X < x + w; X += 7 * u) {
        if (!dentro(X + anda, y, 6 * u)) continue;
        const s = acaso(Math.round((X - x) / u) * 3 + Math.round((y1 - y) / u) * 7 + i * 13);
        const acesa = s > 0.72 ? liso(Math.sin(f.t * 0.07 + s * 90) * 2 + 1.6) : 0;
        f.p(X + anda, y, (0.95 + acesa * 0.55) * u, acesa > 0.3 ? (s > 0.86 ? 2 : 1) : 0, 0.17 + acesa * 0.48);
      }
    for (let X = x; X < x + w; X += 4.4 * u)
      if (dentro(X + anda, y1 - h - 4 * u, 6 * u)) f.p(X + anda, y1 - h - 4 * u, u, 0, 0.26);
    x += w + 3 * u;
  }
  /* as luzes perto do vidro, fora de foco; quando é a rua que ilumina, elas crescem */
  for (let i = 0; i < 17; i++) {
    const x = mist(x0, x1, acaso(i + 14)) + anda * 1.8;
    const y = mist(y0 + 0.3 * (y1 - y0), y1 - 16 * u, acaso(i + 33));
    const r = (6 + acaso(i + 8) * 9) * u * (1 + rua * 0.25);
    if (!dentro(x, y, r)) continue;
    const cor = i % 3 ? 1 : 2;
    f.p(x, y, r, cor, 0.1 + rua * 0.05 + 0.04 * Math.sin(f.t * 0.4 + i * 2));
    f.p(x, y, r * 0.72, cor, 0.08);
  }
  if (rua > 0.02) f.luz(mist(x0, x1, 0.5), mist(y0, y1, 0.5), 190 * u, 2, 0.15 * rua);
  /* a chuva no vidro: a gota para, engorda e escorre, deixando o rastro */
  if (chuva > 0.02)
    for (let i = 0; i < 62; i++) {
      const v = (f.t * (0.05 + acaso(i + 2) * 0.06) + acaso(i + 70)) % 1;
      const desce = v < 0.35 ? v * 0.1 : mist(0.035, 1, ((v - 0.35) / 0.65) ** 1.5);
      const y = mist(y0, y1, acaso(i + 50) * 0.4 + desce * 0.75);
      const x = mist(x0, x1, acaso(i + 90)) + Math.sin(y / (16 * u) + i) * 2.4 * u;
      for (let k = 0; k < 9; k++) {
        const Y = y - k * k * 0.75 * desce * u - k * 1.4 * u;
        if (dentro(x, Y, 6 * u))
          f.p(x + Math.sin(k) * 0.5 * u, Y, (k ? 0.95 : 1.8) * u, i % 5 ? 0 : 2, chuva * (0.85 - k * 0.085));
      }
    }
  /* de vez em quando, um avião muito longe */
  const v = ((f.t + 12) % 34) / 13;
  if (v < 1)
    for (let i = 0; i < 9; i++) {
      const x = mist(x0, x1, v) - i * 5 * u;
      const y = y0 + (44 - v * 16 + i * 0.7) * u;
      if (dentro(x, y, 7 * u)) f.p(x, y, (i ? 0.8 : 1.8) * u, i ? 0 : 1, i ? 0.42 * (1 - i / 9) : 0.95);
    }
}

/** Muito perto, fora de foco: as folhas de um canto e a xícara quente do outro. */
function perto(f: Folha) {
  const { u, w } = f;
  const anda = -f.olhar * 26 * u;
  for (let g = 0; g < 5; g++) {
    const a = -1.35 + g * 0.34 + Math.sin(f.t * 0.45 + g) * 0.03;
    const L = (150 - g * 12) * u;
    for (let i = 0; i < 9; i++) {
      const q = i / 8;
      f.luz(
        anda - 34 * u + Math.cos(a) * q * L,
        f.chao + 58 * u + Math.sin(a) * q * L + q * q * 26 * u,
        (9 + Math.sin(q * 3.1) * 17) * u,
        0,
        f.claro ? 0.13 : 0.1,
      );
    }
  }
  const [x, y] = [w - 52 * u + anda, f.chao + 16 * u];
  for (let i = -4; i <= 4; i++)
    for (let j = 0; j < 4; j++)
      f.luz(x + i * (8 - j * 0.8) * u, y + (j * 10 + 5 * Math.sqrt(1 - (i / 4.2) ** 2)) * u, 15 * u, 0, 0.1);
  for (let i = 0; i < 12; i++) {
    const v = (f.t * 0.06 + i / 12) % 1;
    f.luz(
      x + (Math.sin(v * 7 + f.t * 0.5 + (i % 2) * 2) * 13 * v + (i % 2 ? 6 : -6)) * u,
      y - (12 + v * 120) * u,
      (8 + v * 20) * u,
      0,
      0.13 * Math.sin(v * Math.PI) ** 0.7,
    );
  }
}

const cena: CenaViva = {
  chao(f) {
    const d = disco(f);
    const l = lampada(f);
    movel(f, d, l);
    toca(f, d, l);
  },
  lugar(f) {
    const { u, w } = f;
    const d = disco(f);
    const l = lampada(f);
    const esquerda = caixa(f, -1);
    /* da frente para o fundo: cada um esconde o que vem depois */
    if (!estreita(f)) {
      som(f, esquerda, l);
      som(f, caixa(f, 1), l);
      planta(f, esquerda);
    }
    abajur(f, l);
    const cabe = !estreita(f);
    estante(f, l, f.lugar.x + w * (cabe ? 0.1 : 0.04), w);
    janela(f, cabe ? esquerda.x + esquerda.meia + 62 * u : 16 * u, f.lugar.x + (cabe ? w * 0.055 : 0), d.y + (FUNDO * d.R * d.I + 12 * u));
    /* a poeira parada no clarão do abajur */
    for (let i = 0; i < 90; i++) {
      const v = (f.t * (0.012 + acaso(i) * 0.012) + acaso(i + 3)) % 1;
      const x = l.x + ((acaso(i + 20) - 0.5) * 420 + Math.sin(f.t * 0.3 + i) * 12) * u;
      const y = l.y + mist(190, -30, v) * u;
      const forca = Math.sin(v * Math.PI) * clareia(f, l, x, y, 150) * 0.8;
      f.p(x, y, (0.7 + acaso(i + 5) * 0.8) * u, i % 3 ? 0 : 1, forca);
    }
    braco(f, d);
    musica(f, d);
    perto(f);
  },
  objetos: {
    emDia: { gravura: 'palavra:664' } /* as notas: a música tocou inteira */,
    vazio: { gravura: 'palavra:1172', tamanho: 0.92 } /* a caixa de som, à espera */,
    ouvir: { gravura: 'palavra:756' },
    ler: { gravura: 'palavra:1115', tamanho: 0.82 } /* o álbum */,
    jogar: { gravura: 'palavra:894', tamanho: 0.92 } /* a bateria */,
  },
  pe: (f) => {
    const d = disco(f);
    return d.y + d.R * d.I * 0.16;
  },
  /* sai do sulco: a volta inteira gira mais depressa enquanto o objeto se forma */
  materia: (f, a, b) => {
    const d = disco(f);
    const g = a * TAU + giro(f) + (1 - f.ocupado) * 5;
    return [d.x + Math.cos(g) * d.R * (0.3 + b * 0.6), d.y + Math.sin(g) * d.R * (0.3 + b * 0.6) * d.I];
  },
  tempos: [1.9, 0.9],
  /* em espiral: dá a volta no prato, cada vez mais perto do eixo, e sobe girando */
  viaja(f, g, mx, my, e, s) {
    const d = disco(f);
    const raio = Math.hypot(mx - d.x, (my - d.y) / d.I) * (1 - e * 0.72);
    const a = Math.atan2((my - d.y) / d.I, mx - d.x) + e * (4.4 + s * 1.6) * f.indo;
    const k = liso(e * 1.25 - 0.25);
    g.x = mist(d.x + Math.cos(a) * raio, g.x, k);
    g.y = mist(d.y + Math.sin(a) * raio * d.I - e * e * 70 * f.u, g.y, k);
  },
  mexe(f, g, x, y, s, l) {
    /* nasce e se desfaz rodando em volta do eixo, como quem é torneado no prato */
    const solto = 1 - f.ocupado;
    if (solto > 0.001) {
      const a = solto * (4.2 + (0.5 - y) * 3);
      g.x += (x * Math.cos(a) - x) * l + Math.sin(a) * solto * (s - 0.5) * l * 0.5;
      g.y += Math.sin(a) * x * l * 0.22;
    }
    /* formado, pulsa no compasso, do pé para a cabeça: um tempo por segundo */
    const bate = Math.exp(-((f.t * 1.05 + (y - 0.5) * 0.16 + 1) % 1) * 5);
    g.y -= bate * (0.5 - y) * l * 0.017;
    g.x += bate * x * l * 0.012;
    /* e o reflexo do disco passa por ele, da esquerda para a direita */
    const brilho = Math.exp(-((((x + y * 0.3 + 0.7 - ((f.t * 0.16) % 2.2)) / 0.13)) ** 2));
    g.a = Math.min(1, g.a * (g.cor === 1 ? 0.84 + 0.16 * bate : 1) + brilho * 0.3);
    g.r *= 1 + brilho * 0.22;
  },
};
export default cena;
