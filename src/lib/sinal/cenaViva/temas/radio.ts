import { acaso, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha } from '../tipos';

/**
 * RÁDIO: a mesa de um radioamador, de noite, com a cidade na janela. Planos: o fio desfocado de quem está sentado, a mesa com o
 * receptor e as válvulas, o morro com a torre, a cidade em duas fileiras e o céu, que é um campo de pontos. Tudo se comunica pela ONDA:
 * ela sai da ponta da torre em anéis, empurra os pontos do céu, acende cada janela por onde passa, e quando chega à mesa mexe o
 * ponteiro, o alto-falante e o brilho das válvulas. O som da pessoa engrossa a onda. De vez em quando outra torre, muito longe,
 * responde, ou um avião atravessa. O tempo muda devagar: noite clara, garoa com estática, alvorada.
 */
const moldes = new Map<string, Float32Array>();
function molde(chave: string, faz: () => number[]) {
  let m = moldes.get(chave);
  if (!m) {
    if (moldes.size > 40) moldes.clear();
    moldes.set(chave, (m = Float32Array.from(faz())));
  }
  return m;
}
const dist = (x: number, y: number) => Math.sqrt(x * x + y * y);
const golpe = (f: Folha) => Math.sin(Math.PI * f.troca);
const estreita = (f: Folha) => f.w / f.u < 700;

/* ── o tempo que faz ── */
const DIA = 162;
const clima = (f: Folha) => {
  const v = f.t % DIA;
  const garoa = liso((v - 50) / 12) * (1 - liso((v - 94) / 14));
  const alvorada = liso((v - 104) / 16) * (1 - liso((v - 146) / 15));
  return { garoa, alvorada };
};

/* ── a onda ── */
const morro = (f: Folha, x: number) => {
  const q = (x / f.w - 0.7) / 0.19;
  return f.chao - (14 + 58 * Math.exp(-q * q) + 5 * Math.sin((x / f.u) * 0.021)) * f.u;
};
const torre = (f: Folha) => {
  const x = f.w * 0.7 - f.olhar * 5 * f.u;
  const pe = morro(f, x) + 3 * f.u;
  const alto = Math.min(178, (pe - f.topo) / f.u - 26);
  return { x, pe, alto, ponta: pe - alto * f.u };
};
const RITMO = 3.6;
const PASSO = 165;
/** Quanto da onda há neste ponto agora (0 a 1): `r` é a distância da antena, em unidades. */
const sinal = (f: Folha, r: number) => {
  const fase = ((((r / PASSO - f.t + 1.2) / RITMO) % 1) + 1) % 1;
  const d = (fase - 0.5) * 11;
  /* o anel, e um eco mais fino logo atrás dele */
  const mansa = Math.exp(-d * d) * 0.8 + Math.exp(-((d + 3) ** 2) * 2.5) * 0.34;
  const som = f.eco(r / 620) * (0.55 + 0.45 * Math.sin(r * 0.075 - f.t * 9));
  return Math.min(1, (mansa + som * 1.1 + golpe(f) * 0.35) * (1 - Math.min(0.72, r / 1500)));
};
/** O que chega à mesa: a mesma onda, já do outro lado da cidade. */
const recebe = (f: Folha, r: number) => sinal(f, r);

/** Pontos de A a B. */
function linha(f: Folha, x0: number, y0: number, x1: number, y1: number, r: number, cor: Cor, a: number, passo = 4) {
  const n = Math.max(1, Math.round(dist(x1 - x0, y1 - y0) / (passo * f.u)));
  for (let i = 0; i <= n; i++) f.p(mist(x0, x1, i / n), mist(y0, y1, i / n), r * f.u, cor, a);
}

function desenharTorre(f: Folha) {
  const { u } = f;
  const t = torre(f);
  const meia = (q: number) => (2.4 + 21 * (1 - q) ** 1.55) * u;
  const andares = 11;
  const y = (q: number) => t.pe - q * t.alto * 0.86 * u;
  for (let k = 0; k < andares; k++) {
    const a = k / andares;
    const b = (k + 1) / andares;
    for (const lado of [-1, 1]) {
      /* a perna, e as duas escoras que se cruzam; o lado da lua é o mais claro */
      linha(f, t.x + lado * meia(a), y(a), t.x + lado * meia(b), y(b), 1.25, 0, lado > 0 ? 0.95 : 0.6, 3.2);
      linha(f, t.x + lado * meia(a), y(a), t.x - lado * meia(b), y(b), 0.85, 0, 0.46, 3.6);
    }
    linha(f, t.x - meia(b), y(b), t.x + meia(b), y(b), 0.9, 0, 0.55, 3.4);
  }
  linha(f, t.x, y(1), t.x, t.ponta, 1.3, 0, 0.95, 3);
  for (const [q, l] of [
    [0.92, 9],
    [0.955, 6],
  ] as const)
    linha(f, t.x - l * u, t.pe - q * t.alto * u, t.x + l * u, t.pe - q * t.alto * u, 1, 0, 0.8, 3);
  /* os estais, presos no morro */
  for (const lado of [-1, 1])
    for (const [q, longe] of [
      [0.84, 96],
      [0.52, 62],
    ] as const) {
      const X = t.x + lado * longe * u;
      linha(f, t.x + lado * meia(q), t.pe - q * t.alto * u, X, morro(f, X), 0.6, 0, 0.3, 6);
    }
  /* a luz da ponta respira junto com cada anel que sai */
  const sai = sinal(f, 4);
  f.luz(t.x, t.ponta, (26 + sai * 26) * u, 1, 0.24 + sai * 0.3);
  f.p(t.x, t.ponta, (2.3 + sai * 0.9) * u, 1, 1);
  f.p(t.x, y(0.5), 1.7 * u, 1, 0.5 + 0.4 * Math.sin(f.t * 0.9) ** 2);
}

/* ── a cidade ── */
interface Predio {
  x: number;
  largo: number;
  alto: number;
  tipo: number;
}
const fileiras = new Map<string, Predio[]>();
/** As casas de uma fileira, em unidades: sobrados, prédios, uma caixa-d'água, a torre da igreja. */
function fileira(n: number, k: number) {
  const chave = `${n}|${k}`;
  let l = fileiras.get(chave);
  if (!l) {
    l = [];
    for (let x = -30, i = 0; x < n + 30; i++) {
      const s = acaso(i * 3 + k * 90);
      const largo = Math.round((k ? 5 : 4) + s * (k ? 6 : 5)) * 6;
      const centro = 1 - Math.min(1, Math.abs(x / n - 0.36) / 0.42);
      const alto = Math.round((k ? 3 : 5) + acaso(i * 5 + k * 40) * (k ? 4 : 6) + centro * (k ? 3 : 8)) * 8;
      l.push({ x, largo, alto, tipo: Math.floor(acaso(i * 11 + k) * 5) });
      x += largo + (s > 0.7 ? 7 : 2);
    }
    if (fileiras.size > 20) fileiras.clear();
    fileiras.set(chave, l);
  }
  return l;
}
function cidade(f: Folha, k: number) {
  const { u, w } = f;
  const { alvorada, garoa } = clima(f);
  const t = torre(f);
  const anda = f.olhar * (k ? 4 : 2) * u;
  const base = f.chao - (k ? 8 : 24) * u;
  const longe = (k ? 1 : 0.62) * (1 - garoa * (k ? 0.12 : 0.4));
  for (const [i, c] of fileira(Math.round(w / u / 10) * 10, k).entries()) {
    const x0 = c.x * u - anda;
    if (x0 > w || x0 + c.largo * u < 0) continue;
    const sobe = c.alto * u;
    const y0 = base - sobe;
    const bico = c.tipo === 0 && k ? c.largo * 0.32 : 0;
    /* o contorno: o telhado e a quina que a lua pega */
    for (let x = 0; x <= c.largo; x += 3.6) {
      const y = y0 - bico * (1 - Math.abs((x / c.largo) * 2 - 1)) * u;
      if (!f.escondido(x0 + x * u, y)) f.p(x0 + x * u, y, 1.05 * u, 0, 0.72 * longe);
    }
    for (let y = 3; y < c.alto; y += 4) {
      /* a parede que a luz pega: três colunas que se apagam para dentro */
      for (let q = 0; q < 3; q++) {
        const X = x0 + (c.largo - q * 3.4) * u;
        if (!f.escondido(X, y0 + y * u)) f.p(X, y0 + y * u, (1.05 - q * 0.14) * u, 0, (0.62 - q * 0.19) * longe);
      }
    }
    /* as janelas: dormem, e acordam quando a onda passa por elas */
    for (let y = 7; y < c.alto - 3; y += 8)
      for (let x = 5; x < c.largo - 9; x += 6) {
        const X = x0 + x * u;
        const Y = y0 + y * u;
        if (f.escondido(X, Y)) continue;
        const s = acaso(i * 131 + x * 7 + y * 3 + k * 17);
        const onda = sinal(f, dist(X - t.x, Y - t.ponta) / u);
        const mora = s < 0.34 ? (0.5 + 0.12 * Math.sin(f.t * 0.3 + s * 60)) * (1 - alvorada * 0.8) : 0;
        const luz = Math.max(mora, s < 0.8 ? onda * 1.25 : onda * 0.4);
        const b = Math.min(1, 0.13 + luz);
        f.p(X, Y, (0.75 + b * 0.75) * u, luz > 0.22 ? (s < 0.08 ? 2 : 1) : 0, b * longe);
        if (luz > 0.22) f.p(X, Y + 2.4 * u, (0.7 + b * 0.6) * u, s < 0.08 ? 2 : 1, b * longe * 0.8);
      }
    if (c.tipo === 1) {
      /* a antena de telhado, que recebe */
      const X = x0 + c.largo * 0.7 * u;
      const onda = sinal(f, dist(X - t.x, y0 - t.ponta) / u);
      linha(f, X, y0, X, y0 - 13 * u, 0.75, 0, 0.6 * longe, 3);
      for (const [y, l] of [
        [13, 5],
        [9.5, 3.4],
      ] as const)
        linha(
          f,
          X - l * u,
          y0 - y * u,
          X + l * u,
          y0 - y * u,
          0.75 + onda * 0.5,
          onda > 0.25 ? 1 : 0,
          (0.55 + onda) * longe,
          2.6,
        );
    }
    for (let x = 0; x <= c.largo; x += 3) f.cobre(x0 + x * u, y0 - bico * 0.5 * u, 2 * u);
  }
}

/* ── o que fica na mesa ── */
const borda = (f: Folha) => f.chao - 6 * f.u;
const L = 188;
const A = 108;
/** O receptor: x, y (a partir do meio do pé), a luz da madeira e que peça é: 0 madeira, 1 pano, 2 mostrador, 3 botão, 4 friso. */
const receptor = () =>
  molde('receptor', () => {
    const m: number[] = [];
    const passo = 3.9;
    for (let y = -A, j = 0; y <= 0; y += passo * 0.88, j++)
      for (let x = -L / 2 + (j % 2) * passo * 0.5; x <= L / 2; x += passo) {
        /* a caixa de cantos bem redondos, com o topo em arco */
        const cx = Math.max(0, Math.abs(x) - (L / 2 - 26));
        const cy = Math.max(0, -A + 26 - y);
        const d = 26 - dist(cx, cy);
        if (d < 0) continue;
        const pano = dist(x + 46, y + 54);
        const visor = Math.max(Math.abs(x - 38) - 42, Math.abs(y + 72) - 17);
        const botao = Math.min(dist(x - 14, y + 27), dist(x - 62, y + 27));
        let peca = 0;
        let luz = 0.3 + 0.14 * Math.sin(y * 0.5 + Math.sin(x * 0.045) * 3) + lim(-(y + A - 20) * 0.02) * 0.4;
        if (d < 3.4 || y > -3) {
          peca = 4;
          luz = 0.55 + 0.4 * lim((-y - 30) / 60);
        } else if (pano < 37) {
          peca = pano > 33 ? 4 : 1;
          luz = pano > 33 ? 0.7 : pano / 37;
        } else if (visor < 0) {
          peca = visor > -3 ? 4 : 2;
          luz = visor > -3 ? 0.85 : 0.2;
        } else if (botao < 13) {
          peca = 3;
          luz = botao > 9.5 ? 0.95 : 0.34 + 0.4 * lim((-y - 24) / 12);
        } else if (visor < 4 || botao < 16 || pano < 41) continue;
        m.push(x, y, luz, peca);
      }
    return m;
  });
function mesaDoRadio(f: Folha) {
  const { u } = f;
  const z = estreita(f) ? 0.56 : 1;
  const x0 = (estreita(f) ? 0.1 : 0.135) * f.w - f.olhar * 13 * u;
  const pe = f.chao + 24 * u;
  const t = torre(f);
  const chega = recebe(f, dist(x0 - t.x, pe - t.ponta) / u);
  const treme = chega * 0.7 + f.som * 0.6;
  const m = receptor();
  const agulha = 38 + 33 * Math.sin(f.t * 0.11 + 0.6) + (chega - 0.2) * 5;
  const g = 1.02 * z;
  for (let i = 0; i < m.length; i += 4) {
    const x = m[i];
    const y = m[i + 1];
    const peca = m[i + 3];
    let b = m[i + 2];
    let cor: Cor = 0;
    let r = 0;
    if (peca === 0) {
      cor = 1;
      b = f.claro ? 0.4 + b * 0.55 : 0.12 + b;
    } else if (peca === 1) {
      /* o alto-falante: o pano incha em anéis quando a onda chega */
      const anel = Math.sin(b * 15 - f.t * 7) * treme;
      r = anel * 0.55;
      b = 0.34 + anel * 0.5 + (1 - b) * 0.16;
      cor = anel > 0.18 ? 1 : 0;
    } else if (peca === 2) {
      const perto = Math.abs(x - agulha);
      const risco = Math.abs(((x + 400) % 7.8) - 3.9) < 2 && y < -77 && y > -84;
      cor = 1;
      b = perto < 1.9 ? 1 : risco ? 0.85 : 0.3 + 0.36 * Math.exp(-perto / 16) + chega * 0.2;
      if (perto < 1.9) cor = 0;
    }
    f.p(x0 + x * z * u, pe + y * z * u, (0.82 + 0.72 * b + r) * g * u, cor, lim(0.12 + b * 0.88));
  }
  for (let x = -L / 2; x <= L / 2; x += 3)
    f.cobre(x0 + x * z * u, pe - (A - Math.max(0, Math.abs(x) - 68) ** 2 * 0.03) * z * u, 2.4 * u);
  f.luz(x0 + 38 * z * u, pe - 72 * z * u, 62 * z * u, 1, (f.claro ? 0.12 : 0.24) + chega * 0.14);
  /* o rastro dos botões: um traço que aponta para onde a agulha está */
  for (const [bx, k] of [
    [14, 1],
    [62, -0.6],
  ] as const) {
    const a = (agulha / 36) * k - 2;
    for (let i = 2; i < 9; i += 2.4)
      f.p(x0 + (bx + Math.cos(a) * i) * z * u, pe + (-27 + Math.sin(a) * i) * z * u, 1.3 * z * u, 1, 1);
  }
  /* a antena de puxar, com a ponta que acende */
  const [ax, ay] = [x0 + 74 * z * u, pe - (A - 4) * z * u];
  const vara = 0.55 + Math.sin(f.t * 0.4) * 0.012 + treme * 0.02;
  const bx = ax + Math.sin(vara) * 92 * z * u;
  const by = ay - Math.cos(vara) * 92 * z * u;
  linha(f, ax, ay, bx, by, 1.15 * z, 0, 0.85, 3);
  f.p(bx, by, (2.2 + chega * 1.4) * z * u, 1, 0.6 + chega * 0.4);
  if (chega > 0.1)
    for (let k = 1; k < 4; k++)
      for (let i = -4; i <= 4; i++) {
        const a = i * 0.17 + 0.9;
        const R = (6 + k * 7) * z * u;
        f.p(bx + Math.cos(-a) * R, by + Math.sin(-a) * R, 1.05 * u, 1, chega * (1 - k * 0.24));
      }
}

/** As válvulas: vidro redondo, o fio em brasa dentro, e o brilho que vai para a mesa. */
function valvulas(f: Folha) {
  const { u } = f;
  const z = estreita(f) ? 0.56 : 1;
  const x0 = (estreita(f) ? 0.9 : 0.875) * f.w - f.olhar * 13 * u;
  const pe = f.chao + 22 * u;
  const t = torre(f);
  const chega = recebe(f, dist(x0 - t.x, pe - t.ponta) / u + 60);
  /* o chassi */
  for (let j = 0; j < 7; j++)
    for (let x = -82 + (j % 2) * 2; x <= 82; x += 4) {
      const quina = j === 6 || j === 0 || Math.abs(x) > 78;
      const luz = quina ? 0.85 : 0.24 + (Math.abs(((x + 200) % 40) - 20) < 5 && j > 1 && j < 5 ? 0.5 : 0);
      f.p(x0 + x * z * u, pe - j * 3.6 * z * u, (0.8 + luz * 0.6) * z * u, quina ? 0 : 1, 0.12 + luz * 0.8);
    }
  for (let x = -82; x <= 82; x += 3) f.cobre(x0 + x * z * u, pe - 22 * z * u, 3 * u);
  for (let k = 0; k < 4; k++) {
    const X = x0 + (-60 + k * 40) * z * u;
    const alto = [62, 78, 78, 56][k];
    const R = [12, 14, 14, 11][k];
    const base = pe - 24 * z * u;
    const brasa = 0.62 + 0.12 * Math.sin(f.t * (0.5 + k * 0.13) + k * 2) + chega * 0.5;
    f.luz(X, base - alto * 0.42 * z * u, (34 + brasa * 16) * z * u, 1, (f.claro ? 0.16 : 0.3) * brasa);
    /* o soquete, o vidro (dois perfis e o brilho de um lado) */
    for (let i = -3; i <= 3; i++)
      for (let j = 0; j < 3; j++) f.p(X + i * 3.2 * z * u, base - j * 3 * z * u, 1.1 * z * u, 0, 0.6);
    for (let y = 9; y < alto; y += 3) {
      const q = (y - 9) / (alto - 9);
      const meia =
        R * (q > 0.72 ? Math.sqrt(Math.max(0, 1 - ((q - 0.72) / 0.28) ** 2)) : 1) * (0.86 + 0.14 * Math.sin(q * 3));
      f.p(X - meia * z * u, base - y * z * u, 1 * z * u, 0, 0.5);
      f.p(X + meia * z * u, base - y * z * u, 1.2 * z * u, 0, 0.85);
      if (q > 0.12 && q < 0.8 && meia > 6) f.p(X + (meia - 4) * z * u, base - y * z * u, 0.8 * z * u, 0, 0.35);
      /* a placa e o fio em zigue-zague */
      if (q > 0.08 && q < 0.7) {
        for (const lado of [-1, 1]) f.p(X + lado * 5.4 * z * u, base - y * z * u, 0.95 * z * u, 1, 0.42);
        f.p(
          X + Math.sin(y * 1.1) * 2.6 * z * u,
          base - y * z * u,
          (1.2 + brasa * 0.7) * z * u,
          1,
          Math.min(1, brasa * 1.1),
        );
      }
    }
    for (let i = -2; i <= 2; i++) f.p(X + i * 2.6 * z * u, base - (alto + (i ? 0 : 2.5)) * z * u, 1.1 * z * u, 0, 0.8);
    for (let a = -R; a <= R; a += 3) f.cobre(X + a * z * u, base - alto * z * u, 2 * u);
  }
}

const cena: CenaViva = {
  /* o tampo da mesa: veios de madeira que fogem, e a luz do que está em cima dele */
  chao(f) {
    const { u, w } = f;
    const t = torre(f);
    const y0 = borda(f);
    const xr = (estreita(f) ? 0.1 : 0.135) * w + 38 * u;
    const xv = (estreita(f) ? 0.9 : 0.875) * w;
    const chega = recebe(f, dist(w * 0.5 - t.x, y0 - t.ponta) / u);
    for (let k = 0, d = 0; d < 70; k++, d += 3.4 + k * 0.42) {
      const s = 0.55 + d / 110;
      const passo = (4.6 + k * 0.22) * u;
      for (let x = (k % 2) * passo * 0.5; x < w; x += passo) {
        const X = (x - w / 2) / u / s;
        const no =
          Math.exp(-(((X - 150) / 60) ** 2) - ((d - 30) / 16) ** 2) +
          Math.exp(-(((X + 260) / 70) ** 2) - ((d - 42) / 18) ** 2);
        const veio = Math.sin(d * 0.62 + Math.sin(X * 0.007 + 1) * 2.6 + no * 9 + X * 0.004);
        const quente =
          Math.exp(-(((x - xr) / (150 * u)) ** 2)) * 0.5 +
          Math.exp(-(((x - xv) / (130 * u)) ** 2)) * (0.6 + chega * 0.3);
        const b = k ? 0.2 + 0.32 * lim(veio * 0.8 + 0.4) + quente * (0.3 + 0.3 * lim(veio)) : 0.8;
        const y = y0 + d * u + veio * 0.5 * u;
        /* o que está em cima da mesa tapa a mesa */
        const z = estreita(f) ? 0.56 : 1;
        if (d < 28 && (Math.abs(x - xr + 38 * u) < 96 * z * u || Math.abs(x - xv) < 84 * z * u)) continue;
        f.p(
          x - f.olhar * d * 0.16 * u,
          y,
          (0.85 + b * 0.75) * u,
          k && (quente > 0.2 || veio > 0.3) ? 1 : 0,
          lim(b) * (f.claro ? 1.15 : 1),
        );
      }
    }
    for (let x = 0; x < w; x += 4) f.cobre(x, y0);
  },
  lugar(f) {
    const { u, w } = f;
    const { garoa, alvorada } = clima(f);
    /* muito perto, fora de foco: o fio do fone, caído na mesa */
    for (const lado of [0, 1])
      for (let i = 0; i < 13; i++) {
        const q = i / 12;
        const x = (lado ? w : 0) + (lado ? -1 : 1) * (q * 150 - 20) * u - f.olhar * 30 * u;
        f.luz(x, f.chao + (54 - Math.sin(q * 2.6) * 34) * u, (11 - q * 4) * u, lado ? 0 : 1, 0.22 * (1 - q * 0.6));
      }
    mesaDoRadio(f);
    valvulas(f);
    desenharTorre(f);
    /* o morro: mato em riscos, mais aceso perto da torre */
    const anda = f.olhar * 5 * u;
    const de = w * 0.42;
    for (let x = de, c = 0; x < w; x += 5.4 * u, c++) {
      const y1 = morro(f, x + anda);
      for (let y = y1, j = 0; y < borda(f) - 2 * u; y += 5.6 * u, j++) {
        const X = x + (j % 2) * 2.7 * u;
        if (f.escondido(X, y)) continue;
        const s = Math.sin(X * 0.09 - y * 0.16) * Math.sin(X * 0.031 + y * 0.05);
        const b = j ? 0.12 + 0.24 * lim(s + 0.3) : 0.6;
        f.p(X, y, (0.8 + b * 0.6) * u, j && s > 0.2 ? 1 : 0, b * (1 - j * 0.05) * liso((x - de) / (90 * u)));
      }
    }
    for (let x = de + 40 * u; x < w; x += 4) f.cobre(x, morro(f, x + anda) + 2 * u);
    cidade(f, 1);
    /* a bruma entre as duas fileiras */
    for (let i = 0; i < 9; i++)
      f.luz(
        ((i + 0.5) / 9) * w,
        f.chao - 40 * u,
        120 * u,
        alvorada > 0.4 ? 1 : 0,
        (f.claro ? 0.03 : 0.045) + alvorada * 0.05 + garoa * 0.03,
      );
    cidade(f, 0);
    ceu(f, garoa, alvorada);
    /* a outra torre, muito longe: responde uma vez a cada 34 segundos */
    const v = f.t % 34;
    const tx = w * 0.075 - f.olhar * 1.5 * u;
    const ty = f.chao - 128 * u;
    if (!f.escondido(tx, ty)) {
      for (let y = 0; y < 56; y += 3.4) {
        const meia = (y / 56) * 6;
        for (const lado of [-1, 1])
          if (!f.escondido(tx, ty + y * u)) f.p(tx + lado * meia * u, ty + y * u, 0.85 * u, 0, 0.55);
      }
      const forca = Math.max(0, Math.sin(lim((v - 14) / 6) * Math.PI));
      f.p(tx, ty, (1.7 + forca) * u, 2, 0.6 + forca * 0.4);
      if (forca > 0.02)
        for (let k = 0; k < 4; k++) {
          const R = (((v * 0.5 + k / 4) % 1) * 170 + 8) * u;
          const n = Math.round(R / (3.4 * u));
          for (let i = 0; i < n; i++) {
            const a = -Math.PI * 0.5 + (i / n - 0.5) * 2.6;
            const X = tx + Math.cos(a) * R;
            const Y = ty + Math.sin(a) * R;
            if (!f.escondido(X, Y)) f.p(X, Y, 1.05 * u, 2, forca * 0.8 * (1 - R / (180 * u)));
          }
        }
    }
  },
  objetos: {
    emDia: { gravura: 'palavra:899', tamanho: 0.98 } /* o microfone: está no ar */,
    vazio: { gravura: 'palavra:446', tamanho: 0.76 } /* o telefone, que ainda não tocou */,
    ouvir: { gravura: 'palavra:756', tamanho: 0.92 } /* o fone do radioamador: o rádio já está na mesa */,
    ler: { gravura: 'palavra:455', tamanho: 0.84 } /* o jornal da noite */,
    jogar: { gravura: 'palavra:674', tamanho: 0.78 } /* o megafone do narrador */,
  },
  /* vem do ar: chiado espalhado pelo céu inteiro */
  materia: (f, a, b) => [f.lugar.x + (a - 0.5) * f.w * 0.7, mist(f.topo, f.chao, b)],
  tempos: [1.9, 1.1],
  viaja(f, g, mx, my, e, s) {
    const falta = 1 - e;
    const faixa = Math.floor(g.y / (6 * f.u));
    if (f.indo > 0) {
      /* sintoniza: do chiado para faixas tortas, e as faixas vão encaixando até a imagem parar */
      const k = liso(e * 1.9);
      const torta =
        (acaso(faixa + Math.floor(f.t * 9) * 31) - 0.5) * 190 * falta ** 1.8 +
        Math.sin(faixa * 0.7 + f.t * 8) * 26 * falta;
      g.x = mist(mx, g.x + torta * f.u, k);
      g.y = mist(my, g.y, k);
      if (falta > 0.55 && s > 0.6) g.cor = 1;
      return;
    }
    /* sai do ar: achata numa linha só, que vira onda e corre para os lados */
    const meio = f.chao - 70 * f.u;
    const lado = g.x < f.lugar.x ? -1 : 1;
    const k = liso(falta * 1.7);
    const foge = Math.max(0, falta - 0.4) ** 1.4 * f.w * 0.9;
    g.x += lado * foge;
    g.y = mist(g.y, meio + Math.sin(g.x * 0.045 - lado * f.t * 14) * 24 * falta * f.u, k);
    if (falta > 0.35) g.cor = 1;
  },
  mexe(f, g, x, y, s, l) {
    /* no ar: quando o anel passa, a imagem ondula um fio, de um lado para o outro */
    const t = torre(f);
    const v = sinal(f, dist(g.x - t.x, g.y - t.ponta) / f.u);
    g.x += Math.sin(y * 22 - f.t * 6) * v * l * 0.006;
    g.a = Math.min(1, g.a * (0.95 + v * 0.2));
    if (g.cor === 1) g.r *= 1 + v * 0.22 + 0.04 * Math.sin(f.t * 1.3 + s * TAU + x);
  },
};
export default cena;

/** O céu é um campo de pontos: em repouso, estrelas miúdas; quando o anel passa, cada um é empurrado, cresce e acende. */
function ceu(f: Folha, garoa: number, alvorada: number) {
  const { u, w } = f;
  const t = torre(f);
  const passo = 10.6 * u;
  const pe = f.chao - 30 * u;
  for (let y = f.topo + 5 * u, j = 0; y < pe; y += passo * 0.86, j++)
    for (let x = (j % 2) * passo * 0.5; x < w; x += passo) {
      if (f.escondido(x, y)) continue;
      const dx = x - t.x;
      const dy = y - t.ponta;
      const r = dist(dx, dy) + 0.01;
      const s = acaso(j * 211 + Math.round(x / passo) * 7);
      /* a estática da garoa quebra o anel em pedaços */
      const v = sinal(f, r / u) * (1 - garoa * 0.55 * acaso(Math.round(s * 900) + Math.floor(f.t * 3 + s * 5)));
      const empurra = v * 7 * u;
      const estrela = s > 0.9 ? 0.5 + 0.3 * Math.sin(f.t * 0.7 + s * 90) : 0.1 + s * 0.12;
      const b = Math.min(1, estrela * (1 - alvorada * 0.5) + v * 1.15);
      f.p(
        x + (dx / r) * empurra,
        y + (dy / r) * empurra,
        (0.62 + (s > 0.9 ? 0.4 : 0) + v * 1.5) * u,
        v > 0.16 ? 1 : 0,
        b,
      );
    }
  /* a lua baixa, ou o sol que ainda não saiu */
  const lx = w * 0.33 - f.olhar * u;
  if (alvorada > 0.02)
    for (let i = 0; i < 190; i++) {
      const q = Math.sqrt((i + 0.5) / 190) * 46 * u;
      const x = lx + Math.cos(i * 2.39996) * q;
      const y = f.chao - (66 + alvorada * 112) * u + Math.sin(i * 2.39996) * q;
      if (!f.escondido(x, y)) f.p(x, y, 1.5 * u, 1, alvorada * 0.9);
    }
  if (alvorada > 0.02)
    for (let i = 0; i < 7; i++)
      f.luz(lx + (i - 3) * 100 * u, f.chao - 60 * u, 210 * u, 1, alvorada * (f.claro ? 0.07 : 0.1));
  /* a garoa: riscos finos, todos na mesma inclinação */
  if (garoa > 0.03) {
    const n = Math.round((w / u) * 0.13);
    for (let i = 0; i < n; i++) {
      const v = (f.t * (0.5 + acaso(i) * 0.25) + acaso(i + 50)) % 1;
      const x = acaso(i + 90) * w * 1.1 - v * 40 * u;
      const y = mist(f.topo, f.chao - 8 * u, v);
      for (let k = 0; k < 4; k++) f.p(x + k * 1.1 * u, y - k * 4 * u, 0.75 * u, i % 4 ? 0 : 2, garoa * (0.5 - k * 0.1));
    }
  }
  /* o avião: uma luz que atravessa devagar, a cada 40 segundos, em noite sem chuva */
  const v = ((f.t + 16) % 40) / 19;
  if (v < 1 && garoa < 0.5) {
    const x = mist(-0.03, 1.03, v) * w;
    const y = f.topo + (34 - v * 18) * u;
    const some = liso(v * 8) * liso((1 - v) * 8);
    if (!f.escondido(x, y)) {
      for (let k = 0; k < 5; k++) f.p(x - k * 2.6 * u, y + k * 0.35 * u, (1.2 - k * 0.12) * u, 0, some * 0.8);
      f.p(x - 5 * u, y + 2.4 * u, 1.5 * u, 2, some * (0.45 + 0.4 * Math.sin(f.t * 2.4)));
    }
  }
}
