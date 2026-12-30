import type { CenaDoSinal, ObjetoDoSinal } from '../cenas';
import type { Momento } from './tipos';

/** As contas da cena viva: puras, sem tela, sem relógio. */
export const TAU = Math.PI * 2;
/** O ângulo do girassol: enche um disco por igual. */
export const GIRO = 2.39996;
export const mist = (a: number, b: number, k: number) => a + (b - a) * k;
export const lim = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const liso = (v: number) => {
  const k = lim(v);
  return k * k * (3 - 2 * k);
};
/** Sorteio fixo: o mesmo número sai sempre igual. */
export const acaso = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** Onda em dente, de 0 a 1: o perfil de uma serra. */
export const dente = (x: number) => Math.abs((x - Math.floor(x)) * 2 - 1);

/** O que cada objeto genérico quer dizer. Os outros (relógio, mala...) continuam sendo eles mesmos, no palco de sempre. */
const DIZ: Partial<Record<ObjetoDoSinal, Momento>> = {
  trofeu: 'emDia',
  fone: 'ouvir',
  microfone: 'ouvir',
  livro: 'ler',
  controle: 'jogar',
  baloes: 'som',
};
/**
 * O momento que esta cena pede ao tema, ou `null` quando a partícula tem função (palavra, gráfico, mapa, conversa, desenho): aí ela
 * é a única protagonista e o lugar recua.
 */
export function momentoDe(cena: CenaDoSinal | null | undefined): Momento | null {
  if (!cena) return null;
  if (cena.tipo === 'onda' || cena.tipo === 'som') return 'som';
  if ((cena.tipo === 'medida' || cena.tipo === 'texto') && cena.cedeAoLugar) return 'som';
  if (cena.tipo === 'objeto') return cena.momento ?? DIZ[cena.nome] ?? null;
  return null;
}

/* ── O SILÊNCIO: nenhuma bolinha passa por trás de título, parágrafo ou botão ─────────────────────────────────────────── */
export const CELULA = 12;
export interface Caixa {
  x: number;
  y: number;
  w: number;
  h: number;
}
/**
 * Um campo do tamanho da janela, em células de 12 px: 0 em cima e perto do que se lê, 1 longe. A subida é suave (`alcance`, em células), e as
 * frestas entre uma linha e outra ficam mudas também: bolinha espremida entre dois textos é sujeira.
 */
export function campoDeSilencio(w: number, h: number, caixas: readonly Caixa[], alcance = 3.6): Float32Array {
  const n = Math.ceil(w / CELULA) + 1;
  const m = Math.ceil(h / CELULA) + 1;
  const d = new Float32Array(n * m).fill(99);
  for (const c of caixas) {
    const x0 = Math.max(0, Math.floor(c.x / CELULA));
    const x1 = Math.min(n - 1, Math.floor((c.x + c.w) / CELULA));
    const y0 = Math.max(0, Math.floor(c.y / CELULA));
    const y1 = Math.min(m - 1, Math.floor((c.y + c.h) / CELULA));
    for (let y = y0; y <= y1; y++) d.fill(0, y * n + x0, y * n + x1 + 1);
  }
  /* a distância até o texto mais perto, em duas passadas */
  const D = Math.SQRT2;
  for (let y = 0; y < m; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (x) d[i] = Math.min(d[i], d[i - 1] + 1);
      if (y) d[i] = Math.min(d[i], d[i - n] + 1, x ? d[i - n - 1] + D : 99, x < n - 1 ? d[i - n + 1] + D : 99);
    }
  for (let y = m - 1; y >= 0; y--)
    for (let x = n - 1; x >= 0; x--) {
      const i = y * n + x;
      if (x < n - 1) d[i] = Math.min(d[i], d[i + 1] + 1);
      if (y < m - 1) d[i] = Math.min(d[i], d[i + n] + 1, x ? d[i + n - 1] + D : 99, x < n - 1 ? d[i + n + 1] + D : 99);
    }
  for (let i = 0; i < d.length; i++) d[i] = liso((d[i] - 1) / alcance);
  return d;
}
/** Quanto uma bolinha aparece neste ponto da janela. */
export const nestePonto = (campo: Float32Array, w: number, x: number, y: number) =>
  campo[Math.round(y / CELULA) * (Math.ceil(w / CELULA) + 1) + Math.round(x / CELULA)] ?? 1;

/** Quanto da viagem a bolinha `s` já fez: as que estão embaixo saem primeiro, e nenhuma chega junto com outra. */
export const viagem = (e: number, y: number, s: number) => liso((e * 1.7 - (0.5 - y) * 0.45 - s * 0.25) / 1);
