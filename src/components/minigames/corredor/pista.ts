import type { CoresDoSinal } from '../../../lib/sinal/coresDoTema';

/**
 * A PISTA DO CORREDOR em pontos de tinta, no traço do Sinal: chão, três portas que chegam e a bola de partículas que corre.
 * Canvas 2D de propósito: roda em qualquer aparelho e não disputa a placa de vídeo com o palco do app. Só desenha; quem
 * decide faixa, tempo e resposta é o jogo.
 */
export interface QuadroDaPista {
  /** Segundos de pista andada: move o chão. */
  andado: number;
  /** 1 longe, 0 na porta; depois da resposta segue negativa, e a porta passa por quem corre. */
  distancia: number;
  /** A faixa em que a bola está agora, com fração enquanto muda. */
  faixa: number;
  escolhida: number;
  palavras: readonly string[];
  fechadas: readonly number[];
  /** Depois da resposta: a porta certa e se passou por ela. */
  resposta: { certa: number; acertou: boolean; ha: number } | null;
}

const LONGE = 26;
/** Onde a porta aparece. */
const CHEGADA = 10;
const FOCO = 3.1;
const OLHO = 2.05;
const VAO = 1.72;

const ruido = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
/** Os grãos do chão e das margens: [x, y, z] num trecho que se repete a cada `LONGE`. */
const GRAOS = Array.from({ length: 1700 }, (_, i) => {
  const margem = i % 3 === 0;
  const lado = ruido(i + 7) < 0.5 ? -1 : 1;
  return [
    margem ? lado * (2.9 + ruido(i) ** 1.6 * 8) : (ruido(i) - 0.5) * 5.2,
    0,
    ruido(i + 13) * LONGE,
  ] as const;
});
/** As colunas que passam dos dois lados: é por elas que se sente a velocidade. */
const PARES = 6;
const COLUNA = Array.from({ length: 150 }, (_, i) => {
  const topo = i % 5 === 0;
  return [(ruido(i + 2) - 0.5) * (topo ? 0.62 : 0.34), topo ? 2.7 + ruido(i + 21) * 0.18 : ruido(i + 21) * 2.75] as const;
});
/** A bola: pontos numa esfera (espiral de Fibonacci). */
const BOLA = Array.from({ length: 460 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 460;
  const r = Math.sqrt(1 - y * y);
  const a = i * 2.39996;
  return [r * Math.cos(a), y, r * Math.sin(a)] as const;
});
/** A moldura de uma porta: dois batentes e o arco, com grão. [x, y, destaque?] */
const PORTA = Array.from({ length: 420 }, (_, i) => {
  const t = ruido(i + 3);
  const g = (ruido(i + 91) - 0.5) * 0.13;
  const h = 1.75;
  const m = 0.72;
  if (t < 0.36) return [-m + g, ruido(i + 17) * h] as const;
  if (t < 0.72) return [m + g, ruido(i + 17) * h] as const;
  const a = ruido(i + 17) * Math.PI;
  return [Math.cos(a) * (m + g), h + Math.sin(a) * (0.42 + g)] as const;
});
/** A folha de uma porta fechada. */
const FOLHA = Array.from({ length: 300 }, (_, i) => [(ruido(i) - 0.5) * 1.36, ruido(i + 55) * 1.95] as const);

export function desenharPista(cv: HTMLCanvasElement, q: QuadroDaPista, cores: CoresDoSinal, fonte: string): void {
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  const x = cv.getContext('2d');
  if (!x || !w || !h) return;
  const k = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) {
    cv.width = Math.round(w * k);
    cv.height = Math.round(h * k);
  }
  x.setTransform(k, 0, 0, k, 0, 0);
  x.clearRect(0, 0, w, h);
  const horizonte = h * 0.24;
  /* A faixa inteira cabe na largura: em tela estreita a câmera "abre". */
  const u = Math.min(h * 0.62, w * 0.22);
  const proj = (X: number, Y: number, Z: number): [number, number, number] | null => {
    const d = Z + FOCO;
    if (d < 0.7) return null;
    const s = (FOCO / d) * u;
    return [w / 2 + X * s, horizonte + (OLHO - Y) * s * ((h * 0.68) / (OLHO * u)), s];
  };
  const grao = (p: [number, number, number] | null, tamanho: number) => {
    if (!p) return;
    const t = Math.max(0.8, Math.min(3.2, p[2] * tamanho));
    x.fillRect(p[0] - t / 2, p[1] - t / 2, t, t);
  };

  /* chão e margens */
  x.fillStyle = cores.traco;
  const anda = (q.andado * 5.2) % LONGE;
  for (const [X, Y, z] of GRAOS) {
    const Z = ((z - anda + LONGE) % LONGE) - FOCO + 0.9;
    x.globalAlpha = 0.6 * Math.min(1, (LONGE - Z) / 9);
    grao(proj(X, Y, Z), 0.013);
  }
  for (const X of [-2.6, -VAO / 2, VAO / 2, 2.6]) {
    const borda = Math.abs(X) > 2;
    for (let i = 0; i < (borda ? 150 : 60); i++) {
      const passo = LONGE / (borda ? 150 : 60);
      const Z = ((i * passo - anda + LONGE) % LONGE) - FOCO + 0.9;
      x.globalAlpha = (borda ? 0.9 : 0.5) * Math.min(1, (LONGE - Z) / 9);
      grao(proj(X, 0, Z), borda ? 0.02 : 0.014);
    }
  }

  for (let c = 0; c < PARES; c++) {
    const Z = ((c * (LONGE / PARES) - anda + LONGE) % LONGE) - FOCO + 0.9;
    x.globalAlpha = 0.8 * Math.min(1, (LONGE - Z) / 9);
    for (const lado of [-1, 1]) for (const [X, Y] of COLUNA) grao(proj(lado * 3.5 + X, Y, Z), 0.017);
  }

  /* as portas */
  const zp = q.distancia * CHEGADA + 0.2;
  const some = Math.min(1, (1.02 - q.distancia) * 9);
  const letra = Math.max(12, Math.min(30, u * 0.17));
  for (let i = 0; i < q.palavras.length; i++) {
    const cx = (i - (q.palavras.length - 1) / 2) * VAO;
    const fechada = q.fechadas.includes(i);
    const certa = q.resposta?.certa === i;
    const apagada = fechada || (q.resposta && !certa);
    x.fillStyle = certa || (!q.resposta && i === q.escolhida) ? cores.destaque : cores.traco;
    x.globalAlpha = some * (apagada ? 0.28 : 0.95);
    for (const [X, Y] of PORTA) grao(proj(cx + X, Y, zp), 0.02);
    if (fechada) for (const [X, Y] of FOLHA) grao(proj(cx + X, Y, zp), 0.018);
    const p = proj(cx, 2.32, zp);
    if (!p || p[2] > u * 1.35) continue;
    /* a palavra cabe na porta: a comprida encolhe, e a versão grande está sempre no botão de baixo */
    let t = Math.max(12, Math.min(34, letra * (0.55 + (p[2] / u) * 0.75)));
    x.font = `600 ${t}px ${fonte}`;
    const largura = x.measureText(q.palavras[i]).width;
    const separa = Math.min(w / 3.3, 128);
    const cabe = Math.max(p[2] * VAO, separa) * 0.92;
    if (largura > cabe) t *= cabe / largura;
    x.font = `600 ${t}px ${fonte}`;
    x.textAlign = 'center';
    x.textBaseline = 'alphabetic';
    x.fillText(q.palavras[i], w / 2 + (i - (q.palavras.length - 1) / 2) * Math.max(p[2] * VAO, separa), p[1] - 6);
  }

  /* quem corre */
  const ha = q.resposta?.ha ?? 0;
  const estouro = q.resposta?.acertou ? Math.sin(Math.min(1, ha / 0.7) * Math.PI) * 0.55 : 0;
  const murcha = q.resposta && !q.resposta.acertou ? Math.sin(Math.min(1, ha / 0.7) * Math.PI) * 0.45 : 0;
  const bx = (q.faixa - (q.palavras.length - 1) / 2) * VAO;
  const quica = Math.abs(Math.sin(q.andado * 5)) * 0.12;
  const r = 0.31;
  const giro = q.andado * 6;
  const [co, se] = [Math.cos(giro), Math.sin(giro)];
  x.fillStyle = cores.destaque;
  /* A bola é redonda na tela: só o centro passa pela perspectiva. */
  const centro = proj(bx, r + 0.04 + quica, 0);
  if (centro) {
    const raio = r * centro[2];
    for (let i = 0; i < BOLA.length; i++) {
      const [X, Y0, Z0] = BOLA[i];
      const Y = Y0 * co - Z0 * se;
      const Z = Y0 * se + Z0 * co;
      const R = raio * (1 + estouro * (0.6 + ruido(i) * 1.8));
      const t = Math.max(1.4, Math.min(3, raio * 0.055));
      x.globalAlpha = Z > 0.15 ? 0.3 : 0.95;
      x.fillRect(centro[0] + X * R * (1 + murcha) - t / 2, centro[1] - Y * R * (1 - murcha) - t / 2, t, t);
    }
  }
  for (let i = 0; i < 46; i++) {
    const t = (ruido(i) + q.andado * 1.7) % 1;
    x.globalAlpha = 0.6 * (1 - t);
    grao(proj(bx + (ruido(i + 5) - 0.5) * 0.4, 0.15 + ruido(i + 9) * 0.4, -t * 1.6), 0.02);
  }
  x.globalAlpha = 1;
}
