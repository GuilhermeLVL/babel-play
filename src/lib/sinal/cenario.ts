/**
 * O CENÁRIO DE CADA TEMA: um desenho a traço que mora atrás das partículas, nas cores do próprio tema.
 *
 * É desenhado UMA vez por tema, tamanho de janela e claro/escuro (15 a 60 ms) e vira um bitmap parado: nenhum quadro por
 * segundo é gasto com ele, em aparelho nenhum. O mesmo desenho, em miniatura, é o cartão do tema na tela Estilo: o que a
 * pessoa vê no cartão é o que ela leva.
 *
 * REGRA DE LEITURA: há texto por cima. Traço fino até 16% de força; mancha cheia até 8%. O que for mais forte fica no pé da
 * tela e nos cantos. `tests/cenario-dos-temas.test.ts` mede o que sobra de contraste.
 */
import { ALTURA_DA_FOLHA, CENARIOS_EM_BOLINHAS } from './cenarioEmBolinhas';

export interface CoresDoCenario {
  fundo: string;
  traco: string;
  destaque: string;
  /** A segunda e a terceira cor do tema (violeta da Aurora, verde do Neon). */
  raro: string;
  bom: string;
}
export interface FolhaDoCenario {
  x: CanvasRenderingContext2D;
  w: number;
  h: number;
  c: CoresDoCenario;
  claro: boolean;
  /** 1 na tela; mais no cartão, que não tem texto por cima. */
  forca: number;
  fonte: string;
}

type Pincel = ReturnType<typeof pincel>;
const TAU = Math.PI * 2;

/** Sorteio com semente: o mesmo tema sai sempre igual, na tela e no cartão. */
function sorteio(semente: number) {
  let s = semente;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function pincel(f: FolhaDoCenario) {
  const { x } = f;
  const forca = (a: number) => Math.min(1, a * f.forca);
  const linha = (cor: string, a: number, l = 1) => {
    x.globalAlpha = forca(a);
    x.strokeStyle = cor;
    x.lineWidth = l;
  };
  const cheio = (cor: string | CanvasGradient, a: number) => {
    x.globalAlpha = forca(a);
    x.fillStyle = cor;
  };
  const caminho = (desenha: () => void, preenche = false) => {
    x.beginPath();
    desenha();
    if (preenche) x.fill();
    else x.stroke();
  };
  return {
    ...f,
    forcaDe: forca,
    linha,
    cheio,
    caminho,
    reta: (a: number, b: number, c: number, d: number) =>
      caminho(() => {
        x.moveTo(a, b);
        x.lineTo(c, d);
      }),
    bola: (cx: number, cy: number, r: number) => caminho(() => x.arc(cx, cy, r, 0, TAU), true),
    roda: (cx: number, cy: number, r: number, de = 0, ate = TAU) => caminho(() => x.arc(cx, cy, r, de, ate)),
  };
}

/** Uma cor `#rrggbb` com transparência, para os degradês. */
const com = (cor: string, a: number) =>
  cor +
  Math.round(Math.max(0, Math.min(1, a)) * 255)
    .toString(16)
    .padStart(2, '0');

/* ── ATELIÊ: a torre de arcos, a meio desenho, como na prancheta de quem projeta ──────────────────────────────────────── */
function atelie(p: Pincel) {
  const { x, w, h, c } = p;
  const larg = Math.min(w * 0.62, h * 0.95);
  const cx = w - larg * 0.5;
  const andares = 7;
  const alt = (h * 0.74) / andares;
  for (let a = 0; a < andares; a++) {
    const meia = (larg / 2) * (1 - a * 0.115);
    const y = h - a * alt;
    const topo = y - alt;
    /* a curva do andar: a torre é redonda */
    const curva = meia * 0.09;
    p.linha(c.traco, 0.15, 1);
    p.caminho(() => {
      x.moveTo(cx - meia, topo);
      x.quadraticCurveTo(cx, topo + curva * 2, cx + meia, topo);
      x.moveTo(cx - meia, topo + 5);
      x.quadraticCurveTo(cx, topo + 5 + curva * 2, cx + meia, topo + 5);
      x.moveTo(cx - meia, topo);
      x.lineTo(cx - meia * 1.03, y);
      x.moveTo(cx + meia, topo);
      x.lineTo(cx + meia * 1.03, y);
    });
    const n = 11 - a;
    for (let i = 0; i < n; i++) {
      const g0 = ((i + 0.16) / n) * Math.PI;
      const g1 = ((i + 0.84) / n) * Math.PI;
      const xa = cx - Math.cos(g0) * meia;
      const xb = cx - Math.cos(g1) * meia;
      const m = (xa + xb) / 2;
      const desce = Math.sin(((i + 0.5) / n) * Math.PI) * curva;
      const pe = y - alt * 0.1 + desce;
      const alto = topo + alt * 0.42 + desce;
      const r = Math.abs(xb - xa) / 2;
      const arco = () => {
        x.moveTo(xa, pe);
        x.lineTo(xa, alto);
        x.ellipse(m, alto, r, Math.min(r, alt * 0.26), 0, Math.PI, TAU);
        x.lineTo(xb, pe);
      };
      if ((i * 7 + a * 3) % 5 === 0) {
        p.cheio(c.destaque, 0.15);
        p.caminho(arco, true);
      }
      p.linha(c.traco, 0.13, 1);
      p.caminho(arco);
    }
  }
  /* as linhas de construção */
  p.linha(c.destaque, 0.22, 1);
  x.setLineDash([2, 6]);
  p.reta(cx, h * 0.06, cx, h);
  p.reta(cx - larg * 0.56, h - andares * alt, cx + larg * 0.56, h - andares * alt);
  p.reta(cx - larg * 0.53, h, cx - larg * 0.16, h * 0.08);
  p.reta(cx + larg * 0.53, h, cx + larg * 0.16, h * 0.08);
  x.setLineDash([]);
}

/* ── ÍNDIGO: a luz que entra por uma fresta e se abre em lâminas ──────────────────────────────────────────────────────── */
function indigo(p: Pincel) {
  const { x, w, h, c, claro } = p;
  const fx = w * 0.74;
  const luz = x.createRadialGradient(fx, -h * 0.1, 0, fx, -h * 0.1, h * 1.05);
  luz.addColorStop(0, com(c.destaque, claro ? 0.2 : 0.34));
  luz.addColorStop(0.5, com(c.destaque, 0.07));
  luz.addColorStop(1, com(c.destaque, 0));
  p.cheio(luz, 1);
  x.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) {
    const t = i / 45;
    const alvo = w * (-0.55 + 2.1 * t);
    const forte = i % 5 === 0;
    const d = x.createLinearGradient(fx, 0, alvo, h);
    const cor = forte ? c.destaque : c.traco;
    d.addColorStop(0, com(cor, forte ? 0.36 : 0.2));
    d.addColorStop(0.55, com(cor, forte ? 0.14 : 0.06));
    d.addColorStop(1, com(cor, 0));
    x.globalAlpha = p.forcaDe(0.9);
    x.strokeStyle = d;
    x.lineWidth = 1;
    p.reta(fx + (t - 0.5) * 34, 0, alvo, h);
  }
  p.linha(c.destaque, 0.55, 2);
  p.reta(fx - 34, 1, fx + 34, 1);
}

/* ── MONOCROMO: a malha do projetista, com as cruzes nos encontros ────────────────────────────────────────────────────── */
function monocromo(p: Pincel) {
  const { x, w, h, c } = p;
  const m = 88;
  const x0 = (w % m) / 2;
  const y0 = (h % m) / 2;
  const perto = (a: number, b: number) =>
    Math.max(0, 1 - Math.hypot((a - w * 0.82) / (w * 0.7), (b - h * 0.86) / (h * 0.85)));
  for (let a = x0; a <= w; a += m)
    for (let b = y0; b <= h; b += m) {
      const f = perto(a, b);
      if (f <= 0) continue;
      p.linha(c.traco, 0.12 * f, 1);
      p.reta(a, b, a + m, b);
      p.reta(a, b, a, b + m);
      p.linha(c.traco, 0.5 * f, 1);
      p.reta(a - 4, b, a + 4, b);
      p.reta(a, b - 4, a, b + 4);
    }
  /* uma escada de blocos no pé: a mesma malha, cheia */
  const col = Math.floor((w - x0) / m);
  const lin = Math.floor((h - y0) / m);
  [
    [1, 1, 0.09],
    [2, 1, 0.055],
    [1, 2, 0.055],
    [3, 1, 0.03],
    [1, 3, 0.03],
    [2, 2, 0.03],
  ].forEach(([i, j, a]) => {
    p.cheio(c.traco, a);
    x.fillRect(x0 + (col - i) * m + 0.5, y0 + (lin - j) * m + 0.5, m - 1, m - 1);
  });
}

/* ── MOCHI: colinas redondas, árvores de bolinha e um sol baixo ───────────────────────────────────────────────────────── */
function mochi(p: Pincel) {
  const { x, w, h, c, claro } = p;
  const r = sorteio(77);
  p.cheio(c.destaque, claro ? 0.13 : 0.1);
  p.bola(w * 0.8, h * 0.52, Math.min(w, h) * 0.17);
  p.cheio(c.destaque, claro ? 0.09 : 0.07);
  p.bola(w * 0.8, h * 0.52, Math.min(w, h) * 0.24);
  const colina = (k: number) => (a: number) =>
    h * (0.7 + k * 0.1) -
    Math.sin(a / (w * 0.13 + 60) + k * 2.1) * h * 0.045 -
    Math.sin(a / (w * 0.3 + 90) + k) * h * 0.04;
  for (let k = 0; k < 3; k++) {
    const y = colina(k);
    /* as árvores vêm antes da colina da frente, que lhes cobre o pé */
    for (let i = 0; i < Math.max(4, w / 150); i++) {
      const a = r() * w;
      const t = (13 + r() * 17) * (0.8 + k * 0.35);
      const pe = y(a);
      p.linha(c.traco, 0.2, 1.6);
      p.reta(a, pe + 4, a, pe - t * 1.3);
      p.cheio(k === 1 ? c.destaque : c.bom, 0.2);
      p.bola(a, pe - t * 1.7, t * 0.72);
      p.cheio(c.fundo, 0.35 / p.forca);
      p.bola(a - t * 0.2, pe - t * 1.9, t * 0.2);
    }
    p.cheio(k === 2 ? c.destaque : c.bom, 0.09 + k * 0.025);
    p.caminho(() => {
      x.moveTo(0, h);
      for (let a = 0; a <= w + 8; a += 8) x.lineTo(a, y(a));
      x.lineTo(w, h);
    }, true);
  }
}

/* ── CARVÃO: o estudo de luz e sombra de um caderno de desenho ────────────────────────────────────────────────────────── */
function carvao(p: Pincel) {
  const { x, w, h, c } = p;
  const r = sorteio(1913);
  p.cheio(c.traco, 0.2);
  for (let a = 24; a < w; a += 26) for (let b = 24; b < h; b += 26) x.fillRect(a, b, 1.3, 1.3);
  const R = Math.min(w * 0.2, h * 0.24);
  const cx = w - R * 1.55;
  const cy = h - R * 1.35;
  const risco = (a: number, b: number, comp: number, forca: number, giro = -0.72) => {
    const dx = (Math.cos(giro) * comp) / 2;
    const dy = (Math.sin(giro) * comp) / 2;
    p.linha(c.traco, forca, 0.6 + r() * 1.1);
    p.caminho(() => {
      x.moveTo(a - dx, b - dy);
      x.quadraticCurveTo(a + (r() - 0.5) * 5, b + (r() - 0.5) * 5, a + dx, b + dy);
    });
  };
  /* a sombra no chão e depois a esfera, com o claro no alto à esquerda */
  for (let i = 0; i < 420; i++) {
    const t = r() * TAU;
    const d = Math.sqrt(r());
    risco(
      cx + R * 0.5 + Math.cos(t) * d * R * 1.35,
      cy + R * 1.02 + Math.sin(t) * d * R * 0.16,
      14 + r() * 26,
      0.13,
      -0.06,
    );
  }
  p.cheio(c.fundo, 1);
  p.bola(cx, cy, R);
  for (let i = 0; i < 2100; i++) {
    const t = r() * TAU;
    const d = Math.sqrt(r()) * 0.96;
    const a = Math.cos(t) * d;
    const b = Math.sin(t) * d;
    const luz = -a * 0.55 - b * 0.62 + Math.sqrt(Math.max(0, 1 - a * a - b * b)) * 0.58;
    const escuro = Math.max(0, 0.72 - luz) * (d > 0.86 && a > 0.2 ? 0.55 : 1);
    if (r() < escuro) risco(cx + a * R, cy + b * R, 8 + r() * 14, 0.09 + escuro * 0.2);
  }
  for (let i = 0; i < 3; i++) {
    p.linha(c.traco, 0.16, 1);
    p.roda(cx + (r() - 0.5) * 3, cy + (r() - 0.5) * 3, R + r() * 1.5, r() * 6, r() * 6 + 5.2);
  }
}

/* ── INSTRUMENTO: o guilhochê do mostrador de um relógio, gravado linha a linha ───────────────────────────────────────── */
function instrumento(p: Pincel) {
  const { x, w, h, c } = p;
  const R = Math.min(w * 0.46, h * 0.62);
  const cx = w - R * 0.55;
  const cy = h - R * 0.42;
  for (let k = 0; k < 30; k++) {
    const f = (k / 30) * TAU;
    p.linha(c.destaque, 0.2, 0.7);
    p.caminho(() => {
      for (let i = 0; i <= 360; i++) {
        const t = (i / 360) * TAU;
        const d = R * (0.56 + 0.22 * Math.sin(6 * t + f)) * (0.94 + 0.06 * Math.sin(18 * t));
        x.lineTo(cx + Math.cos(t) * d, cy + Math.sin(t) * d);
      }
    });
  }
  for (const [d, a, l] of [
    [0.82, 0.4, 1],
    [0.845, 0.2, 1],
    [1, 0.4, 1],
    [0.3, 0.4, 1],
    [0.27, 0.2, 1],
  ]) {
    p.linha(c.destaque, a, l);
    p.roda(cx, cy, R * d);
  }
  for (let i = 0; i < 60; i++) {
    const t = (i / 60) * TAU;
    const longo = i % 5 === 0;
    p.linha(longo ? c.destaque : c.traco, longo ? 0.6 : 0.26, longo ? 2 : 1);
    p.reta(
      cx + Math.cos(t) * R * (longo ? 0.885 : 0.93),
      cy + Math.sin(t) * R * (longo ? 0.885 : 0.93),
      cx + Math.cos(t) * R * 0.975,
      cy + Math.sin(t) * R * 0.975,
    );
  }
  /* o fio duplo da moldura */
  p.linha(c.destaque, 0.2, 1);
  x.strokeRect(10.5, 10.5, w - 21, h - 21);
  p.linha(c.destaque, 0.1, 1);
  x.strokeRect(14.5, 14.5, w - 29, h - 29);
}

/* ── AURORA: as cortinas de luz sobre a serra ─────────────────────────────────────────────────────────────────────────── */
function aurora(p: Pincel) {
  const { x, w, h, c, claro } = p;
  const r = sorteio(66);
  p.cheio(c.traco, 0.5);
  for (let i = 0; i < (w * h) / 9000; i++) {
    x.globalAlpha = p.forcaDe(0.12 + r() * 0.4);
    p.bola(r() * w, r() * h * 0.8, 0.4 + r() * 0.8);
  }
  x.globalCompositeOperation = claro ? 'source-over' : 'lighter';
  const passo = Math.max(2, w / 460);
  for (let k = 0; k < 3; k++) {
    const cor = [c.destaque, c.raro, c.bom][k];
    for (let a = -passo; a < w; a += passo) {
      const t = a / w;
      const y = h * (0.3 + k * 0.07) + Math.sin(t * 5.2 + k * 2.3) * h * 0.09 + Math.sin(t * 13 + k) * h * 0.025;
      const v = 0.5 + 0.5 * Math.sin(t * 9 + k * 1.7) * Math.sin(t * 31 + k * 4);
      const alt = h * (0.24 + 0.2 * v);
      const g = x.createLinearGradient(0, y - alt, 0, y + h * 0.05);
      g.addColorStop(0, com(cor, 0));
      g.addColorStop(0.75, com(cor, (k ? 0.07 : 0.1) * (0.45 + v)));
      g.addColorStop(0.94, com(cor, (k ? 0.1 : 0.15) * (0.45 + v)));
      g.addColorStop(1, com(cor, 0));
      p.cheio(g, 1);
      x.fillRect(a, y - alt, passo + 0.6, alt + h * 0.05);
    }
  }
  x.globalCompositeOperation = 'source-over';
  for (let k = 0; k < 2; k++) {
    const base = h * (0.87 + k * 0.06);
    p.cheio(c.fundo, 1);
    const serra = () => {
      const s = sorteio(12 + k * 5);
      x.moveTo(0, h);
      for (let a = 0; a <= w + 26; a += 26) {
        x.lineTo(a, base - (0.2 + 0.8 * s()) * h * (0.09 - k * 0.03) * (1 + Math.sin(a / 190 + k * 2)));
      }
      x.lineTo(w, h);
    };
    p.caminho(serra, true);
    p.cheio(c.raro, 0.05 + k * 0.04);
    p.caminho(serra, true);
  }
}

/* ── SUAS CORES: o leque de amostras, com as cores que a pessoa escolheu ──────────────────────────────────────────────── */
function leque(p: Pincel) {
  const { x, w, h, c } = p;
  const comp = Math.min(w * 0.55, h * 0.72);
  const larg = comp * 0.24;
  const n = 11;
  for (let i = 0; i < n; i++) {
    x.save();
    x.translate(w - larg * 0.55, h - larg * 0.55);
    x.rotate(-Math.PI + (i / (n - 1)) * (Math.PI * 0.5) - 0.02);
    const amostra = () => x.roundRect(0, -larg / 2, comp, larg, 10);
    p.cheio(c.fundo, 1);
    p.caminho(amostra, true);
    p.cheio(c.destaque, 0.02 + (i / n) * 0.12);
    p.caminho(amostra, true);
    p.linha(c.traco, 0.16, 1);
    p.caminho(amostra);
    p.reta(comp * 0.76, -larg / 2, comp * 0.76, larg / 2);
    x.restore();
  }
  p.linha(c.traco, 0.35, 1.5);
  p.roda(w - larg * 0.55, h - larg * 0.55, 7);
}

/* ── RÁDIO: o mostrador iluminado, o ponteiro na estação e a tela do alto-falante ─────────────────────────────────────── */
function radio(p: Pincel) {
  const { x, w, h, c, claro } = p;
  const passo = w < 700 ? 8 : 13;
  for (let i = 0; i < 26; i++)
    for (let j = 0; j < 26; j++) {
      const a = w - 10 - i * passo;
      const b = 84 + j * passo;
      const d = Math.hypot(i - 11, j - 12) / 12;
      if (d > 1) continue;
      p.cheio(c.traco, 0.17 * (1 - d * 0.55));
      p.bola(a + (j % 2) * (passo / 2), b, passo * 0.19);
    }
  const R = Math.max(w * 0.62, h * 0.7);
  const cx = w * 0.5;
  const cy = h + R * 0.72;
  const topo = cy - R;
  const luz = x.createRadialGradient(cx, topo + 40, 0, cx, topo + 40, w * 0.5);
  luz.addColorStop(0, com(c.destaque, claro ? 0.2 : 0.24));
  luz.addColorStop(1, com(c.destaque, 0));
  p.cheio(luz, 1);
  x.fillRect(0, 0, w, h);
  p.linha(c.traco, 0.32, 1.4);
  p.roda(cx, cy, R, Math.PI, TAU);
  p.linha(c.traco, 0.14, 1);
  p.roda(cx, cy, R - 46, Math.PI, TAU);
  const de = -Math.PI / 2 - 0.62;
  const ate = -Math.PI / 2 + 0.62;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `600 17px ${p.fonte}`;
  for (let i = 0; i <= 100; i++) {
    const t = de + (i / 100) * (ate - de);
    const g = i % 10 === 0 ? 20 : i % 5 === 0 ? 13 : 7;
    p.linha(c.traco, i % 10 === 0 ? 0.42 : 0.22, i % 10 === 0 ? 1.6 : 1);
    p.reta(cx + Math.cos(t) * R, cy + Math.sin(t) * R, cx + Math.cos(t) * (R - g), cy + Math.sin(t) * (R - g));
    if (i % 10) continue;
    x.save();
    x.translate(cx + Math.cos(t) * (R - 33), cy + Math.sin(t) * (R - 33));
    x.rotate(t + Math.PI / 2);
    p.cheio(c.traco, 0.42);
    x.fillText(String(88 + i / 5), 0, 0);
    x.restore();
  }
  const n = de + 0.68 * (ate - de);
  p.linha(c.destaque, 0.8, 2.4);
  p.reta(
    cx + Math.cos(n) * (R + 10),
    cy + Math.sin(n) * (R + 10),
    cx + Math.cos(n) * (R - 150),
    cy + Math.sin(n) * (R - 150),
  );
}

/* ── PAPEL E TINTA: a folha pautada, a margem, os furos do fichário e o arabesco da pena ─────────────────────────────── */
function papel(p: Pincel) {
  const { x, w, h, c } = p;
  const r = sorteio(1851);
  for (let i = 0; i < (w * h) / 5200; i++) {
    const a = r() * w;
    const b = r() * h;
    const g = r() * 3;
    p.linha(c.traco, 0.09, 0.7);
    p.reta(a, b, a + Math.cos(g) * 6, b + Math.sin(g) * 6);
  }
  p.linha(c.destaque, 0.13, 1);
  for (let y = 100.5; y < h; y += 32) p.reta(0, y, w, y);
  const m = Math.max(9, Math.min(w * 0.022, 34));
  p.linha('#c2413a', 0.3, 1);
  p.reta(m + 0.5, 0, m + 0.5, h);
  /* o arabesco: a mesma curva, com a pena abrindo e fechando */
  const L = Math.min(w * 0.42, 560);
  const x0 = w - L * 1.04;
  const y0 = h - L * 0.17;
  const pena = (t: number) => {
    const a = t * TAU * 6.5;
    const r = L * 0.085 * (1 - t * 0.62) * Math.min(1, t * 6);
    return [x0 + L * t - Math.sin(a) * r * 1.15, y0 - t * L * 0.05 + Math.cos(a) * r * (t > 0.92 ? (1 - t) / 0.08 : 1)];
  };
  x.lineCap = 'round';
  let [px, py] = pena(0);
  for (let i = 1; i <= 700; i++) {
    const [qx, qy] = pena(i / 700);
    p.linha(c.destaque, 0.34, 0.8 + Math.max(0, qy - py) * 1.1);
    p.reta(px, py, qx, qy);
    [px, py] = [qx, qy];
  }
  x.lineCap = 'butt';
  /* e o borrão que caiu da pena */
  const bx = x0 + L * 0.1;
  const by = y0 - L * 0.24;
  p.cheio(c.destaque, 0.2);
  p.caminho(() => {
    for (let i = 0; i <= 40; i++) {
      const t = (i / 40) * TAU;
      const d = L * 0.028 * (1 + 0.14 * Math.sin(t * 3 + 1) + 0.1 * Math.sin(t * 7));
      x.lineTo(bx + Math.cos(t) * d, by + Math.sin(t) * d);
    }
  }, true);
  for (let i = 0; i < 9; i++) p.bola(bx + (r() - 0.4) * L * 0.17, by + (r() - 0.3) * L * 0.12, 0.8 + r() * 2.6);
}

/* ── JARDIM: ramos de herbário subindo pelos cantos, com lavanda no meio ──────────────────────────────────────────────── */
function jardim(p: Pincel) {
  const { x, w, h, c } = p;
  const r = sorteio(404);
  const folha = (a: number, b: number, giro: number, t: number, cor: string) => {
    x.save();
    x.translate(a, b);
    x.rotate(giro);
    const forma = () => {
      x.moveTo(0, 0);
      x.bezierCurveTo(t * 0.28, -t * 0.34, t * 0.72, -t * 0.28, t, 0);
      x.bezierCurveTo(t * 0.72, t * 0.2, t * 0.28, t * 0.28, 0, 0);
    };
    p.cheio(cor, 0.13);
    p.caminho(forma, true);
    p.linha(cor, 0.34, 1);
    p.caminho(forma);
    p.linha(cor, 0.2, 0.7);
    p.reta(0, 0, t * 0.94, 0);
    for (let i = 1; i < 5; i++) {
      p.reta(t * i * 0.17, 0, t * (i * 0.17 + 0.12), -t * 0.16);
      p.reta(t * i * 0.17, 0, t * (i * 0.17 + 0.12), t * 0.13);
    }
    x.restore();
  };
  const ramo = (a: number, b: number, giro: number, comp: number, vira: number, t: number) => {
    let g = giro;
    let ax = a;
    let ay = b;
    const n = 26;
    for (let i = 0; i < n; i++) {
      const bx = ax + (Math.cos(g) * comp) / n;
      const by = ay + (Math.sin(g) * comp) / n;
      p.linha(c.destaque, 0.38, 2.2 - (i / n) * 1.4);
      p.reta(ax, ay, bx, by);
      [ax, ay] = [bx, by];
      g += vira / n;
      if (i > 2 && i % 3 === 0) {
        const lado = i % 2 ? 1 : -1;
        folha(ax, ay, g + lado * (0.75 + r() * 0.25), t * (1.05 - (i / n) * 0.6), c.destaque);
      }
    }
    folha(ax, ay, g, t * 0.5, c.destaque);
  };
  const lavanda = (a: number, giro: number, comp: number) => {
    const fx = a + Math.cos(giro) * comp;
    const fy = h + Math.sin(giro) * comp;
    p.linha(c.bom, 0.32, 1.2);
    p.reta(a, h + 6, fx, fy);
    for (let i = 0; i < 9; i++) {
      const t = 0.62 + i * 0.045;
      const y = h + Math.sin(giro) * comp * t;
      const q = a + Math.cos(giro) * comp * t;
      const l = 5.5 - i * 0.35;
      p.cheio(c.raro, 0.34);
      for (const s of [-1, 1])
        p.caminho(() => x.ellipse(q + s * l * 0.8, y, l * 0.85, l * 0.5, s * -0.6, 0, TAU), true);
    }
  };
  const L = Math.min(w * 0.5, h * 0.72);
  ramo(w - L * 0.05, h + 8, -1.95, L * 0.98, -0.75, L * 0.23);
  ramo(w - L * 0.42, h + 8, -1.45, L * 0.6, 0.8, L * 0.17);
  ramo(w + 6, h * 0.42, -2.75, L * 0.42, 1.1, L * 0.14);
  for (let i = 0; i < 7; i++) lavanda(w - L * (0.62 + i * 0.075), -1.75 + i * 0.07, L * (0.3 + r() * 0.16));
  if (w > 700) {
    ramo(-8, h - L * 0.02, -0.75, L * 0.46, -0.9, L * 0.14);
    for (let i = 0; i < 3; i++) lavanda(L * (0.05 + i * 0.07), -1.5 + i * 0.1, L * (0.2 + r() * 0.1));
  }
  /* sementes no ar */
  for (let i = 0; i < w / 46; i++) {
    p.cheio(i % 3 ? c.destaque : c.raro, 0.22);
    const a = r() * w;
    const b = r() * h * 0.8;
    p.caminho(() => x.ellipse(a, b, 2.6, 1.1, r() * 3, 0, TAU), true);
  }
}

/* ── ÁGUA: os raios que descem da superfície, a rede de luz e as ondas do fundo ───────────────────────────────────────── */
function agua(p: Pincel) {
  const { x, w, h, c, claro } = p;
  const r = sorteio(9);
  const prof = x.createLinearGradient(0, 0, 0, h);
  prof.addColorStop(0, com(claro ? '#ffffff' : c.destaque, claro ? 0.5 : 0.17));
  prof.addColorStop(0.5, com(c.destaque, claro ? 0.05 : 0.05));
  prof.addColorStop(1, com(c.destaque, claro ? 0.24 : 0.02));
  x.globalAlpha = 1;
  x.fillStyle = prof;
  x.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) {
    const a = w * (0.1 + 0.11 * i) + (r() - 0.5) * 60;
    const l = 18 + r() * 60;
    const desce = h * (0.55 + r() * 0.4);
    const g = x.createLinearGradient(0, 0, 0, desce);
    const cor = claro ? '#ffffff' : c.destaque;
    g.addColorStop(0, com(cor, claro ? 0.5 : 0.13));
    g.addColorStop(1, com(cor, 0));
    p.cheio(g, 1);
    p.caminho(() => {
      x.moveTo(a, 0);
      x.lineTo(a + l, 0);
      x.lineTo(a + l * 2.1 - h * 0.18, desce);
      x.lineTo(a - l * 0.8 - h * 0.18, desce);
    }, true);
  }
  /* a rede de luz no alto */
  for (let k = 0; k < 8; k++) {
    p.linha(claro ? c.destaque : c.traco, claro ? 0.12 : 0.1, 1.2);
    p.caminho(() => {
      for (let a = 0; a <= w; a += 10)
        x.lineTo(a, 74 + k * 9 * (1 + k * 0.1) + Math.sin(a / 46 + k * 1.9) * 9 + Math.sin(a / 19 + k * 3.7) * 4);
    });
  }
  for (let k = 0; k < 4; k++) {
    p.cheio(c.destaque, claro ? 0.09 : 0.075);
    const onda = (a: number) =>
      h * (0.78 + k * 0.055) + Math.sin(a / (130 + k * 34) + k * 1.8) * h * 0.022 + Math.sin(a / 57 + k) * h * 0.008;
    p.caminho(() => {
      x.moveTo(0, h);
      for (let a = 0; a <= w + 8; a += 8) x.lineTo(a, onda(a));
      x.lineTo(w, h);
    }, true);
    p.linha(claro ? '#ffffff' : c.destaque, claro ? 0.6 : 0.24, 1);
    p.caminho(() => {
      for (let a = 0; a <= w + 8; a += 8) x.lineTo(a, onda(a));
    });
  }
  for (let i = 0; i < w / 34; i++) {
    const t = 2 + r() * r() * 11;
    const a = r() * w;
    const b = h * (0.35 + r() * 0.65);
    p.linha(claro ? c.destaque : c.traco, 0.24, 1);
    p.roda(a, b, t);
    p.roda(a, b, t * 0.66, 3.5, 4.6);
  }
}

/* ── NEON NOTURNO: a avenida em perspectiva, os prédios acesos e o sol cortado ────────────────────────────────────────── */
function neon(p: Pincel) {
  const { x, w, h, c, claro } = p;
  const r = sorteio(1984);
  const hz = h * 0.7;
  const cx = w * 0.72;
  const R = Math.min(w * 0.2, h * 0.24);
  const luz = x.createRadialGradient(cx, hz, 0, cx, hz, Math.max(w, h) * 0.55);
  luz.addColorStop(0, com(c.destaque, claro ? 0.17 : 0.27));
  luz.addColorStop(1, com(c.destaque, 0));
  p.cheio(luz, 1);
  x.fillRect(0, 0, w, h);
  const sol = x.createLinearGradient(0, hz - R, 0, hz);
  sol.addColorStop(0, com(c.raro, claro ? 0.24 : 0.36));
  sol.addColorStop(1, com(c.destaque, claro ? 0.36 : 0.5));
  p.cheio(sol, 1);
  for (let i = 0; i < 12; i++) {
    const y = hz - R + (i / 12) * R;
    const alt = (R / 12) * (1 - i * 0.055);
    x.save();
    x.beginPath();
    x.rect(0, y, w, alt);
    x.clip();
    p.bola(cx, hz, R);
    x.restore();
  }
  let a = -10;
  while (a < w) {
    const l = 26 + r() * 54;
    const perto = Math.abs(a + l / 2 - cx) < R * 1.1;
    const alt = h * (perto ? 0.02 + r() * 0.03 : 0.05 + r() * 0.17);
    p.cheio(c.fundo, 0.94 / Math.min(1, p.forca));
    x.fillRect(a, hz - alt, l, alt);
    p.linha(c.raro, 0.34, 1);
    p.caminho(() => {
      x.moveTo(a, hz);
      x.lineTo(a, hz - alt);
      x.lineTo(a + l, hz - alt);
      x.lineTo(a + l, hz);
    });
    for (let i = a + 6; i < a + l - 5; i += 8)
      for (let y = hz - alt + 7; y < hz - 5; y += 9)
        if (r() > 0.66) {
          p.cheio(r() > 0.5 ? c.bom : c.destaque, 0.4);
          x.fillRect(i, y, 3, 3.6);
        }
    a += l + r() * 5;
  }
  x.save();
  x.beginPath();
  x.rect(0, hz, w, h - hz);
  x.clip();
  for (let i = -26; i <= 26; i++) {
    const g = x.createLinearGradient(0, hz, 0, h);
    g.addColorStop(0.02, com(c.destaque, 0));
    g.addColorStop(0.5, com(c.destaque, 0.34));
    x.globalAlpha = p.forcaDe(0.9);
    x.strokeStyle = g;
    x.lineWidth = 1;
    p.reta(cx + i * 16, hz, cx + i * w * 0.13, h);
  }
  for (let i = 0; i < 13; i++) {
    const y = hz + (h - hz) * Math.pow(i / 12, 2.1);
    p.linha(c.destaque, 0.16 + i * 0.016, 1);
    p.reta(0, y, w, y);
  }
  x.restore();
  p.linha(c.bom, 0.6, 1.6);
  p.reta(0, hz, w, hz);
}

/* ── FLIPERAMA: a fase inteira em quadradinhos, com as linhas do tubo ─────────────────────────────────────────────────── */
function fliperama(p: Pincel) {
  const { x, w, h, c } = p;
  const r = sorteio(8);
  const q = w < 700 ? 6 : 8;
  const W = Math.ceil(w / q);
  const H = Math.ceil(h / q);
  const bloco = (a: number, b: number, l: number, t: number, cor: string, f: number) => {
    p.cheio(cor, f);
    x.fillRect(a * q, b * q, l * q, t * q);
  };
  for (let i = 0; i < (W * H) / 420; i++)
    bloco(Math.floor(r() * W), Math.floor(r() * H * 0.72), 1, 1, i % 4 ? c.traco : c.destaque, 0.2);
  /* as serras em degraus */
  for (let k = 0; k < 2; k++) {
    let alt = 9 + k * -2;
    for (let i = 0; i < W; i++) {
      if (r() > 0.45) alt += r() > 0.5 ? 1 : -1;
      alt = Math.max(3, Math.min(H * 0.2 - k * 4, alt));
      bloco(i, H - 6 - alt, 1, alt, k ? c.bom : c.raro, k ? 0.17 : 0.13);
    }
  }
  /* o chão: a grama e os tijolos */
  bloco(0, H - 6, W, 1, c.bom, 0.4);
  for (let j = 0; j < 5; j++)
    for (let i = -1; i < W; i += 6) {
      p.cheio(c.destaque, 0.15);
      x.fillRect((i + (j % 2) * 3) * q + 1, (H - 5 + j) * q + 1, 6 * q - 2, q - 2);
    }
  const pinta = (mapa: readonly string[], a: number, b: number, cor: string, f: number) =>
    mapa.forEach((l, j) => [...l].forEach((v, i) => v === '#' && bloco(a + i, b + j, 1, 1, cor, f)));
  const NUVEM = ['...####...', '.########.', '##########', '.########.'];
  const NAVE = ['....#....', '...###...', '...#.#...', '.#######.', '##.###.##', '#..#.#..#'];
  const GEMA = ['..####..', '.######.', '##.#####', '########', '.######.', '..####..', '...##...'];
  pinta(NUVEM, Math.floor(W * 0.14), Math.floor(H * 0.3), c.traco, 0.09);
  pinta(NUVEM, Math.floor(W * 0.66), Math.floor(H * 0.22), c.traco, 0.09);
  for (let i = 0; i < 4; i++)
    pinta(
      GEMA,
      Math.floor(W * 0.62) + i * 11,
      Math.floor(H * (w < 700 ? 0.12 : 0.44)) + (i % 2) * 3,
      i % 2 ? c.raro : c.destaque,
      0.26,
    );
  pinta(NAVE, Math.floor(W * 0.74), H - 25, c.bom, 0.36);
  for (let i = 0; i < 3; i++) bloco(Math.floor(W * 0.74) + 4, H - 29 - i * 4, 1, 2, c.destaque, 0.5);
  p.cheio(c.traco, 0.035);
  for (let y = 0; y < h; y += 4) x.fillRect(0, y, w, 1);
}

/* ── OBSERVATÓRIO: a carta do céu, com os círculos graduados e as constelações ────────────────────────────────────────── */
function observatorio(p: Pincel) {
  const { x, w, h, c } = p;
  const r = sorteio(1609);
  const R = Math.max(w * 0.42, h * 0.72);
  const cx = w * 0.84;
  const cy = h * 0.82;
  for (let i = 1; i <= 5; i++) {
    p.linha(c.destaque, i === 5 ? 0.4 : 0.17, 1);
    p.roda(cx, cy, (R * i) / 5);
  }
  p.linha(c.destaque, 0.2, 1);
  p.roda(cx, cy, R * 1.035);
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * TAU;
    p.linha(c.destaque, 0.11, 1);
    p.reta(cx + Math.cos(t) * R * 0.2, cy + Math.sin(t) * R * 0.2, cx + Math.cos(t) * R, cy + Math.sin(t) * R);
  }
  for (let i = 0; i < 360; i += 2) {
    const t = (i / 360) * TAU;
    const d = i % 10 === 0 ? 0.06 : 0.035;
    p.linha(c.destaque, i % 10 === 0 ? 0.42 : 0.22, 1);
    p.reta(cx + Math.cos(t) * R, cy + Math.sin(t) * R, cx + Math.cos(t) * R * (1 + d), cy + Math.sin(t) * R * (1 + d));
  }
  /* a eclíptica, fora do centro */
  p.linha(c.raro, 0.34, 1);
  x.setLineDash([7, 5]);
  p.roda(cx - R * 0.13, cy + R * 0.07, R * 0.66);
  x.setLineDash([]);
  /* a faixa de estrelas miúdas */
  for (let i = 0; i < 900; i++) {
    const t = r();
    const espalha = (r() + r() + r() - 1.5) * h * 0.2;
    p.cheio(i % 5 ? c.traco : c.raro, 0.14 + r() * 0.24);
    p.bola(t * w, h * (0.98 - t * 0.86) + espalha, 0.35 + r() * 0.75);
  }
  const estrela = (a: number, b: number, t: number) => {
    p.cheio(c.traco, 0.75);
    p.caminho(() => {
      for (let i = 0; i < 8; i++) {
        const g = (i / 8) * TAU - Math.PI / 2;
        const d = i % 2 ? t * 0.34 : t;
        x.lineTo(a + Math.cos(g) * d, b + Math.sin(g) * d);
      }
    }, true);
  };
  const GRUPOS = [
    [0.6, 0.26, [0, 0, 0.05, -0.05, 0.11, -0.03, 0.15, 0.04, 0.22, 0.05, 0.25, 0.13]],
    [0.83, 0.62, [0, 0, 0.04, 0.09, -0.03, 0.14, -0.09, 0.06, 0, 0]],
    [0.47, 0.8, [0, 0, 0.06, -0.04, 0.1, 0.05, 0.17, 0.02]],
    [0.05, 0.36, [0, 0, 0.03, 0.08, 0.08, 0.05, 0.1, 0.14]],
  ] as const;
  for (const [gx, gy, pts] of GRUPOS) {
    const lugar = (i: number) => [gx * w + pts[i] * Math.min(w, h * 1.7), gy * h + pts[i + 1] * h] as const;
    p.linha(c.traco, 0.26, 1);
    p.caminho(() => {
      for (let i = 0; i < pts.length; i += 2) x.lineTo(...lugar(i));
    });
    for (let i = 0; i < pts.length; i += 2) estrela(...lugar(i), 3.4 + ((i * 5) % 7) * 0.7);
  }
}

/* ── SINAL: papel cru. Só a régua do som no pé: o resto do palco é das partículas ─────────────────────────────────────── */
function sinal(p: Pincel) {
  const { w, h, c } = p;
  for (let i = 0, a = 0.5; a < w; i++, a += 12) {
    const t = a / w;
    const v = Math.abs(Math.sin(t * 9.4) * Math.sin(t * 23 + 1) * Math.sin(t * 3.1 + 0.4));
    const alt = 5 + v * 30;
    p.linha(i % 12 === 7 ? c.destaque : c.traco, i % 12 === 7 ? 0.4 : 0.13, 1);
    p.reta(a, h, a, h - alt);
  }
}

/** Os cenários só de bolinhas foram feitos numa folha de altura fixa (e 460 de largura no mínimo): aqui ela cresce até a tela. */
function emBolinhas(cena: (typeof CENARIOS_EM_BOLINHAS)[string]) {
  return ({ x, w, h, c, forcaDe }: Pincel) => {
    const e = Math.min(h / ALTURA_DA_FOLHA, w / 460);
    const cores = [c.traco, c.destaque, c.raro];
    cena({
      w: w / e,
      h: h / e,
      p: (px, py, r, cor = 0, f = 1) => {
        x.globalAlpha = forcaDe(f * (cor ? 0.26 : 0.19));
        x.fillStyle = cores[cor];
        x.beginPath();
        x.arc(px * e, py * e, r * e, 0, TAU);
        x.fill();
      },
    });
  };
}

const CENARIOS: Readonly<Record<string, (p: Pincel) => void>> = {
  babel: atelie,
  linear: indigo,
  vercel: monocromo,
  mochi,
  notion: carvao,
  premium: instrumento,
  aurora,
  custom: leque,
  radio,
  papel,
  jardim,
  agua,
  neon,
  fliperama,
  observatorio,
  sinal,
  ...Object.fromEntries(Object.entries(CENARIOS_EM_BOLINHAS).map(([id, cena]) => [id, emBolinhas(cena)])),
};
export const TEMAS_COM_CENARIO: readonly string[] = Object.keys(CENARIOS);

/** O que sobra de contraste manda na força: [claro, escuro] dos cenários de mancha cheia. Quem não está aqui é traço fino. */
const FORCA: Readonly<Record<string, readonly [number, number]>> = {
  mochi: [0.9, 0.4],
  agua: [0.7, 0.85],
  neon: [0.62, 0.62],
  fliperama: [0.62, 0.62],
  custom: [0.55, 0.45],
};

/** Desenha o cenário do tema na folha, que já está na medida e na escala certas. */
export function desenharCenario(tema: string, f: FolhaDoCenario): void {
  const desenha = CENARIOS[tema];
  if (!desenha || f.w < 8 || f.h < 8) return;
  f.x.save();
  desenha(pincel({ ...f, forca: f.forca * (FORCA[tema]?.[f.claro ? 0 : 1] ?? 1) }));
  f.x.restore();
}
