import { acaso, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Cor, Folha } from '../tipos';

/**
 * AURORA: um fiorde fechado por paredões, com a água virada em espelho de gelo. A protagonista é a cortina de luz: três panos que se
 * dobram sobre si mesmos, com a barra acesa e os raios subindo. Tudo o mais só existe porque ela ilumina: o gelo devolve cada raio, a
 * parede de pedra acende do lado de cima, as rachas brilham por onde a barra passa. O som é o que a faz dançar: sobe pelos raios,
 * do meio para as pontas. De vez em quando o gelo estala e uma luz corre pela racha; ou passa um bando de gansos. Ela muda de forma
 * devagar: o véu que dança, o arco quieto, a coroa que abre no alto. O tema é sempre noite, também no claro.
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
const golpe = (f: Folha) => Math.sin(Math.PI * f.troca);
const horizonte = (f: Folha) => f.chao - (f.chao - f.topo) * 0.31;

/* ── a forma que ela tem agora ── */
const DIA = 150;
const forma = (f: Folha) => {
  const v = f.t % DIA;
  const arco = liso((v - 46) / 16) * (1 - liso((v - 88) / 14));
  const coroa = liso((v - 94) / 16) * (1 - liso((v - 134) / 16));
  return { arco, coroa, danca: (1 - arco) * (1 - coroa) };
};

/** As colunas dos três panos: x, y da barra, altura, força, para onde o raio inclina e se é a volta de trás da dobra. */
const COLUNA = 6;
const CASA = 24;
interface Panos {
  chave: string;
  l: Float32Array;
  n: number;
  /** Quanta luz desce em cada faixa de 24 px: é com isto que a pedra, o gelo e o objeto se acendem. */
  chega: Float32Array;
}
let guardado: Panos | null = null;
function panos(f: Folha): Panos {
  const chave = `${f.t}|${f.w}|${f.chao}|${f.topo}|${f.som}|${f.troca}|${f.lugar.x}`;
  if (guardado?.chave === chave) return guardado;
  const { u, w, t } = f;
  const { arco, coroa } = forma(f);
  const ceu = horizonte(f) - f.topo;
  const por = Math.round(w / u / 6.8);
  const l = new Float32Array(por * 3 * COLUNA);
  const chega = new Float32Array(Math.ceil(w / CASA) + 2);
  const surto = golpe(f);
  let n = 0;
  for (let k = 0; k < 3; k++) {
    const [de, ate] = [
      [-0.06, 0.82],
      [0.2, 1.06],
      [0.02, 0.98],
    ][k];
    /* a dobra: larga o bastante para o pano passar por trás de si mesmo */
    const larga = w * (0.036 + k * 0.006) * (1 - arco * 0.72);
    const voltas = 25 - k * 5;
    let antes = -1e6;
    for (let i = 0; i < por; i++) {
      const q = i / por;
      const a = q * voltas + t * (0.11 + k * 0.03) + k * 2.1;
      const x =
        mist(de, ate, q) * w + (Math.sin(a) + 0.35 * Math.sin(a * 2.3 - t * 0.17)) * larga - f.olhar * (3 - k) * u;
      const atras = x < antes ? 1 : 0;
      antes = x;
      const dentro = Math.max(0, Math.sin(Math.PI * lim(q * 1.04 - 0.02))) ** 0.6;
      const som = f.eco(Math.abs(x - f.lugar.x) / (520 * u));
      const passa = surto * Math.exp(-(((q - (1 - f.troca) * 1.2) / 0.22) ** 2));
      /* os raios: grossos, dentro de ondas mais lentas */
      const raio = 0.46 + 0.54 * liso(0.5 + 0.5 * Math.sin(q * 71 + Math.sin(a) * 2 - t * 0.42));
      const onda = 0.62 + 0.5 * Math.sin(q * 8.5 - t * 0.21 + k * 1.7) ** 2;
      const forca =
        dentro *
        raio *
        onda *
        [1.3, 1.05, 0.62][k] *
        (1 - arco * [0, 0.55, 0.8][k]) *
        (atras ? 0.5 : 1) *
        (1 + som * 0.9 + passa * 0.8);
      const barra =
        f.topo +
        ceu *
          ([0.76, 0.6, 0.4][k] -
            Math.sin(q * Math.PI) * (0.06 + arco * 0.2) +
            0.075 * Math.sin(q * 5.2 + t * 0.09 + k * 2)) +
        Math.cos(a) * 11 * (1 - arco * 0.7) * u;
      const alto = (0.44 + 0.26 * raio + coroa * 0.34 + som * 0.42 + passa * 0.3) * ceu * (1 - arco * 0.35);
      l.set([x, barra, alto, forca, ((x - w * 0.5) / w) * (0.1 + coroa * 0.62), atras], n);
      n += COLUNA;
      const c = Math.round(x / CASA);
      if (c >= 0 && c < chega.length) chega[c] += forca * 0.24;
    }
  }
  /* a luz se espalha na descida */
  for (let v = 0; v < 2; v++)
    for (let i = 1; i < chega.length - 1; i++) chega[i] = chega[i - 1] * 0.32 + chega[i] * 0.36 + chega[i + 1] * 0.32;
  guardado = { chave, l, n, chega };
  return guardado;
}
const luzEm = (p: Panos, x: number) =>
  Math.min(1, p.chega[Math.max(0, Math.min(p.chega.length - 1, Math.round(x / CASA)))]);

/* ── os paredões ── */
/** A altura da pedra (em fração do céu) neste ponto da largura: dois paredões íngremes e, no vão, a serra distante. */
const pedra = (q: number, k: number) => {
  const dente = Math.sin(q * 47) * 0.03 + Math.sin(q * 113 + 1) * 0.018 + Math.sin(q * 239) * 0.009;
  if (!k) return 0.11 + 0.07 * Math.sin(q * 17 + 2) + 0.035 * Math.sin(q * 41) + dente * 0.7;
  const esq = 0.76 * liso((0.235 - q) / 0.13) + 0.3 * liso((0.33 - q) / 0.07) - 0.16 * liso((0.05 - q) / 0.05);
  const dir = 0.92 * liso((q - 0.8) / 0.12) + 0.22 * liso((q - 0.7) / 0.06) - 0.2 * liso((q - 0.955) / 0.05);
  const h = Math.max(esq, dir);
  return h < 0.02 ? 0 : h + dente * (0.6 + h);
};
/** x (0 a `n`), altura, quanto é neve na fenda, quanto falta para o alto. */
const paredao = (n: number, ceu: number, k: number) =>
  molde(`d${n}|${ceu}|${k}`, () => {
    const m: number[] = [];
    const passo = k ? 5.5 : 6.2;
    for (let x = 0, c = 0; x <= n; x += passo, c++) {
      const h = pedra(x / n, k) * ceu;
      if (h < 3) continue;
      m.push(x, h, 0.9, 0);
      for (let alto = 2 + (c % 2) * passo * 0.46; alto < h - 4; alto += passo * 0.92) {
        const y = h - alto;
        /* as fendas descem quase em pé, abrindo leque para baixo; nas prateleiras a neve para */
        const torto = x + Math.sin(y * 0.045 + x * 0.02) * 9;
        const fenda = Math.sin(torto * 0.17 + Math.sin(torto * 0.05) * 2.5);
        const degrau = Math.sin(y * 0.21 + Math.sin(x * 0.06) * 2);
        const neve = lim(fenda * 1.3 - 0.5) + (degrau > 0.86 ? 0.4 : 0);
        /* a rocha nua quase não se vê: só um grão ou outro */
        if (neve > 0.04 || acaso(x * 3 + y) < 0.42) m.push(x + (acaso(m.length) - 0.5) * 1.4, alto, neve, y / h);
      }
    }
    return m;
  });

/* ── o gelo ── */
/** As rachas: x e d (unidades), o quanto já correu desde o começo (0 a 1) e a grossura. */
const rachas = (meia: number, fundo: number) =>
  molde(`r${meia}|${fundo}`, () => {
    const m: number[] = [];
    const corre = (x: number, d: number, a: number, l: number, g: number, q0: number, q1: number) => {
      let X = x;
      let D = d;
      let A = a;
      const n = Math.round(l / 3.4);
      for (let i = 0; i < n; i++) {
        const s = 0.16 + (D / fundo) * 0.84;
        if (i % 7 === 0) A += (acaso(m.length + i) - 0.5) * 0.9;
        X += Math.cos(A) * 3.6 * (0.5 + s * 0.6);
        D += Math.sin(A) * 3.6 * s * 0.6;
        if (D < 1 || D > fundo || Math.abs(X) > meia + 20) return;
        m.push(X, D, mist(q0, q1, i / n), g * (1 - (i / n) * 0.5));
        if (g > 0.7 && i % 19 === 11)
          corre(X, D, A + (acaso(i + m.length) > 0.5 ? 0.9 : -0.9), l * 0.32, g * 0.6, mist(q0, q1, i / n), q1);
      }
    };
    corre(-meia, fundo * 0.5, -0.02, meia * 1.35, 0.9, 0, 0.62);
    corre(meia, fundo * 0.34, Math.PI + 0.09, meia * 1.2, 1, 0.1, 0.8);
    corre(-meia * 0.34, fundo * 0.98, -0.8, meia * 0.7, 1, 0.3, 1);
    corre(meia * 0.46, fundo * 0.96, -2.3, meia * 0.5, 0.9, 0.35, 0.95);
    corre(-meia * 0.72, fundo * 0.14, 0.12, meia * 0.6, 0.7, 0.2, 0.7);
    return m;
  });
const ESTALO = 31;

/** Uma lasca de gelo empurrada para cima: pico torto, a face da luz, a da sombra, e a aresta entre as duas. */
function bloco(f: Folha, p: Panos, x: number, y: number, l: number, h: number, torto: number) {
  const { u } = f;
  const passo = 4;
  const acende = 0.45 + luzEm(p, x) * 0.6;
  const pico = torto * 2.3;
  const teto = (i: number) =>
    (i < pico ? ((i + l) / (pico + l)) ** 0.8 : 1 - ((i - pico) / (l - pico)) ** 1.25 * 0.94) * h;
  for (let j = 0; j * passo * 0.88 < h; j++)
    for (let i = -l + (j % 2) * passo * 0.5; i <= l; i += passo) {
      const alto = j * passo * 0.88;
      const falta = teto(i) - alto;
      if (falta < 0) continue;
      const aresta = pico + (h - alto) * 0.16 * Math.sign(torto) + Math.sin(alto * 0.2) * 2;
      const luz = torto > 0 ? i > aresta : i < aresta;
      const quina = falta < 4.4 || Math.abs(i - aresta) < 2;
      const veio = Math.sin(alto * 0.24 + i * 0.1) * 0.12;
      const b = quina ? 0.92 : luz ? 0.66 + veio + (alto / h) * 0.2 : 0.36 + veio * 0.6;
      f.p(
        x + i * u,
        y - alto * u,
        (0.75 + b * 0.8) * u,
        quina || (luz && (i + j) % 3 < 1) ? 0 : luz ? 1 : 2,
        lim(b * acende * 1.15),
      );
    }
  for (let i = -l; i <= l; i += 3) f.cobre(x + i * u, y - teto(i) * u, 2.4 * u);
}
const BLOCOS = [
  [0.02, 100, 46, 74, 10],
  [0.082, 90, 33, 44, -9],
  [0.128, 98, 20, 22, 6],
  [0.98, 102, 50, 88, -12],
  [0.918, 90, 34, 50, 9],
  [0.868, 97, 19, 21, -5],
] as const;
const blocos = (f: Folha) => {
  const z = f.w / f.u < 700 ? 0.62 : 1;
  return BLOCOS.map(([q, d, l, h, torto]) => ({
    x: q * f.w - f.olhar * d * 0.13 * f.u,
    y: horizonte(f) + d * 0.0092 * (f.chao - horizonte(f) + 34 * f.u),
    l: l * z,
    h: h * z,
    torto: torto * z,
  }));
};

const cena: CenaViva = {
  chao(f) {
    const { u, w } = f;
    const p = panos(f);
    const hz = horizonte(f);
    const fundo = Math.round((f.chao - hz) / u + 60);
    const bs = blocos(f);
    const tampa = (x: number, y: number) => {
      for (const b of bs) if (Math.abs(x - b.x) < b.l * u * 1.05 && y < b.y + 2 * u && y > b.y - b.h * u) return true;
      return false;
    };
    /* o gelo liso: fileiras muito abertas, só geada; quem o enche é o reflexo */
    for (let k = 0, d = 0; d < fundo; k++, d += 3.6 + d * 0.066) {
      const s = 0.16 + (d / fundo) * 0.84;
      const passo = (7.4 + s * 3.4) * u;
      for (let x = (k % 2) * passo * 0.5; x < w; x += passo) {
        const X = (x - w / 2) / u / s;
        const geada = lim(Math.sin(X * 0.011 + d * 0.16) + Math.sin(X * 0.027 - d * 0.23) * 0.7 - 0.35);
        const b = k ? geada * 0.4 + luzEm(p, x) * 0.07 : 0.55 + luzEm(p, x) * 0.4;
        const y = hz + d * u;
        if (b < 0.09 || tampa(x, y)) continue;
        f.p(x - f.olhar * d * 0.13 * u, y, (0.7 + 0.45 * s + b * 0.3) * u, k ? 0 : 1, b);
      }
    }
    /* cada raio da cortina, devolvido: achatado, quebrado em tracinhos deitados, tremendo de leve */
    for (let i = 0, c = 0; i < p.n; i += COLUNA, c++) {
      const x = p.l[i];
      const forca = p.l[i + 3];
      if (forca < 0.14 || p.l[i + 5] || x < 0 || x > w) continue;
      const pe = hz + (hz - p.l[i + 1]) * 0.6;
      const alto = p.l[i + 2] * 0.62;
      for (let j = 0; j < 7; j++) {
        const v = (j + (c % 2) * 0.5) / 7;
        const y = pe - alto * 0.16 + v * alto;
        const d = (y - hz) / u;
        if (d < 2 || d > fundo) continue;
        const treme = Math.sin(d * 0.5 + f.t * 0.7 + c * 0.05) * (1 + d * 0.035) * u;
        const X = x + treme - p.l[i + 4] * v * alto;
        if (tampa(X, y)) continue;
        f.p(
          X,
          y,
          (1.15 + d * 0.005) * u,
          v > 0.6 ? 2 : 1,
          Math.min(0.9, forca * 1.05) * (1 - v) ** 0.75 * (1 - d / fundo / 1.5),
        );
      }
    }
    /* as rachas, brancas; de tempos em tempos o gelo estala e uma luz corre por elas */
    const v = (f.t + 12) % ESTALO;
    const frente = v / 3.4;
    const m = rachas(Math.round(w / 2 / u / 10) * 10, fundo);
    for (let i = 0; i < m.length; i += 4) {
      const x = w / 2 + m[i] * u - f.olhar * m[i + 1] * 0.13 * u;
      const y = hz + m[i + 1] * u;
      if (x < 0 || x > w || tampa(x, y)) continue;
      const corre = frente < 1.4 ? Math.exp(-(((m[i + 2] - frente) / 0.07) ** 2)) : 0;
      const som = f.eco(m[i + 2] * 0.9) * 0.5;
      const b = 0.18 + luzEm(p, x) * 0.42 + corre + som;
      f.p(
        x,
        y,
        (0.75 + m[i + 3] * 0.4 + corre * 0.9) * u,
        corre > 0.3 || som > 0.2 ? 1 : 0,
        lim(b * (0.5 + m[i + 3] * 0.5)),
      );
    }
    for (let x = 0; x < w; x += 4) f.cobre(x, hz);
  },
  lugar(f) {
    const { u, w } = f;
    const p = panos(f);
    const hz = horizonte(f);
    const ceu = hz - f.topo;
    /* muito perto, fora de foco: a beira de neve de onde se olha */
    for (const lado of [0, 1])
      for (let i = 0; i < 10; i++) {
        const q = i / 9;
        const x = (lado ? w : 0) + (lado ? -1 : 1) * (q * 190 - 24) * u - f.olhar * 30 * u;
        f.luz(
          x,
          f.chao + (34 + q * q * 26) * u,
          (26 - q * 12) * u,
          i % 3 ? 0 : 1,
          0.17 * (1 - q * 0.6) * (0.5 + luzEm(p, x) * 0.7),
        );
      }
    for (const b of blocos(f)) bloco(f, p, b.x, b.y, b.l, b.h, b.torto);

    /* os paredões: a neve das fendas devolve a cor que vem de cima */
    const n = Math.round(w / u / 10) * 10;
    for (let k = 1; k >= 0; k--) {
      const m = paredao(n, Math.round(ceu / u), k);
      const z = w / n;
      const anda = f.olhar * (k ? 4 : 1.5) * u;
      for (let i = 0; i < m.length; i += 4) {
        const x = m[i] * z - anda;
        const y = hz - m[i + 1] * u;
        if (f.escondido(x, y)) continue;
        const cai = m[i + 3];
        const luz = luzEm(p, x) * (1 - cai * 0.55);
        const neve = m[i + 2];
        const b = (0.08 + neve * 0.36 + luz * (0.2 + neve * 0.6)) * (k ? 1 : 0.62);
        const verde = neve < 0.3 || acaso(i) < luz * 0.45;
        f.p(x, y, (0.72 + b * 0.75) * u, verde ? (neve < 0.12 && i % 3 === 0 ? 2 : 1) : 0, lim(b));
      }
      for (let x = 0; x < w; x += 4) {
        const h = pedra((x + anda) / w, k) * ceu;
        if (h > 3) f.cobre(x, hz - h);
      }
      /* a névoa parada no pé da pedra */
      for (let i = 0; i < 9; i++) {
        const x = ((i + 0.5 + Math.sin(f.t * 0.05 + i) * 0.3) / 9) * w;
        f.luz(x, hz - 5 * u, 118 * u, k ? 1 : 2, 0.012 + luzEm(p, x) * 0.05);
      }
    }

    /* a cortina, da frente para o fundo */
    for (let i = 0; i < p.n; i += COLUNA) {
      const x = p.l[i];
      const forca = p.l[i + 3];
      if (forca < 0.05 || x < -30 * u || x > w + 30 * u) continue;
      const barra = p.l[i + 1];
      const alto = p.l[i + 2];
      const torto = p.l[i + 4];
      for (let y = 0, j = 0; y < alto; j++, y += (3.9 + j * 0.62) * u) {
        const v = y / alto;
        /* coluna sim, coluna não, meio passo acima: sem isto a trama vira grade */
        const Y = barra - y - (j ? (i / COLUNA) % 2 : 0) * 2.3 * u;
        if (Y < f.topo - 24 * u) break;
        const X = x + torto * y;
        if (f.escondido(X, Y)) continue;
        /* a barra é quase branca; o corpo é verde; a ponta do raio esfria no violeta */
        const a = j < 2 ? forca * 1.15 : forca * (1 - v) ** 0.95;
        if (a < 0.03) break;
        const cor: Cor = j === 0 && forca > 0.5 ? 0 : v > 0.52 ? 2 : 1;
        f.p(X, Y, (1.62 - v * 0.7 + forca * 0.22) * u, cor, Math.min(0.96, a));
      }
    }
    /* e o clarão dela, que enche o céu sem desenhar nada */
    for (let i = 0; i < 12; i++) {
      const x = ((i + 0.5) / 12) * w;
      f.luz(x, f.topo + ceu * 0.5, 130 * u, 1, luzEm(p, x) * 0.2);
      f.luz(x, f.topo + ceu * 0.14, 150 * u, 2, luzEm(p, x) * 0.15);
    }
    noite(f, p, ceu);
  },
  objetos: {
    emDia: { gravura: 'palavra:313', tamanho: 0.86 } /* a fogueira acesa no gelo */,
    vazio: { gravura: 'palavra:16', tamanho: 0.94 } /* o barco que espera o degelo */,
    ouvir: { gravura: 'palavra:350', tamanho: 0.96 } /* o lobo que chama */,
    ler: { gravura: 'palavra:769', tamanho: 0.94 } /* a barraca debaixo do céu */,
    jogar: { gravura: 'palavra:1030', tamanho: 0.8 } /* a foca */,
  },
  /* sai da barra da cortina */
  materia(f, a, b) {
    const p = panos(f);
    const i = Math.floor(lim(0.12 + a * 0.76, 0, 0.99) * (p.n / COLUNA / 3)) * COLUNA;
    return [p.l[i], p.l[i + 1] - b * 26 * f.u];
  },
  tempos: [2.4, 1.6],
  viaja(f, g, mx, my, e, s) {
    const falta = 1 - e;
    if (f.indo > 0) {
      /* desce em fios, que balançam como o pano de onde vieram, e só no fim deixa de ser luz */
      const fio = Math.round(mx / (9 * f.u)) * 9 * f.u;
      const k = liso(e * 1.35 - 0.35);
      g.x = mist(fio + Math.sin(e * 6 + fio * 0.02 + f.t) * 12 * f.u, g.x, k);
      g.y = mist(my, g.y, liso(e * 1.08));
      if (e < 0.8) g.cor = e < 0.35 ? 2 : 1;
      return;
    }
    /* vai embora como raio: estica para cima, cada coluna no seu passo, e esfria no violeta */
    const col = Math.floor(g.x / (7 * f.u));
    const sobe = falta ** 1.8 * (0.55 + acaso(col) * 0.75);
    g.y -= sobe * (f.chao - f.topo) * 1.15;
    g.x += Math.sin(falta * 4 + col * 0.4) * sobe * 34 * f.u;
    if (falta > 0.12) g.cor = falta > 0.55 || s > 0.8 ? 2 : 1;
    g.a *= 1 - falta * 0.3;
  },
  mexe(f, g, x, y, s) {
    /* a luz do céu escorre por ele: mais na parte de cima, e do lado em que a cortina está */
    const p = panos(f);
    const luz = luzEm(p, g.x) * lim(0.9 - y);
    g.a = Math.min(1, g.a * (0.84 + luz * 0.34));
    if (g.cor === 0 && s < luz * 0.34 - 0.08) g.cor = 1;
    else if (g.cor === 1) g.a *= 0.9 + 0.1 * Math.sin(f.t * 1.1 + s * TAU + x);
  },
};
export default cena;

/** As estrelas (que a cortina apaga), os gansos e o satélite. */
function noite(f: Folha, p: Panos, ceu: number) {
  const { u, w } = f;
  const n = Math.round((w * 0.17) / u);
  for (let i = 0; i < n; i++) {
    const s = acaso(i + 510);
    const x = acaso(i + 600) * w;
    const y = f.topo + acaso(i + 720) * ceu;
    if (f.escondido(x, y)) continue;
    const pisca = 0.8 + 0.2 * Math.sin(f.t * (0.25 + s * 0.4) + i);
    f.p(x, y, (0.5 + s ** 5 * 1.1) * u, i % 11 === 0 ? 2 : 0, (0.22 + s * 0.55) * pisca * (1 - luzEm(p, x) * 0.6));
  }
  /* os gansos: um V de asas que batem devagar, a cada 38 segundos */
  const v = ((f.t + 21) % 38) / 22;
  if (v < 1) {
    const de = Math.floor((f.t + 21) / 38) % 2 ? -1 : 1;
    const x0 = (de > 0 ? mist(-0.08, 1.08, v) : mist(1.08, -0.08, v)) * w;
    const y0 = f.topo + ceu * (0.8 - v * 0.3);
    const some = liso(v * 9) * liso((1 - v) * 9);
    for (let k = -4; k <= 5; k++) {
      const X = x0 - de * Math.abs(k) * 15 * u;
      const Y = y0 + (k * 6.5 + Math.sin(f.t * 0.8 + k) * 1.6) * u;
      const asa = Math.sin(f.t * 4.4 - Math.abs(k) * 0.7);
      for (let i = -3; i <= 3; i++) {
        const m = Math.abs(i);
        f.p(
          X + de * (m ? -m * 0.9 : 2.4) * u + i * 0.3 * u,
          Y - m * asa * 1.7 * u,
          (1.15 - m * 0.14) * u,
          0,
          some * 0.85,
        );
      }
    }
  }
}
