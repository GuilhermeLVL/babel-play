/**
 * AS BOLINHAS DE UMA CENA (`public/historias/<pacote>/pontos/<cena>-<fina|grande>.pts`). O arquivo é gerado por
 * `scripts/historia/assar.mjs`: gzip de um cabeçalho e de um plano de bytes por medida, com o lugar escrito como diferença
 * da bolinha anterior. Aqui ele vira o que a placa de vídeo lê, 36 bytes por bolinha:
 * lugar (2 float), cor e raio (4 u8), tipo e camada (2 u8), lado (2 i8), peças do corpo (4 float), profundidade (float).
 */
export const PASSO = 36;
/** Cabem doze camadas por cena: é o tamanho das tabelas nas sombras (`sombras.ts`). */
export const CAMADAS = 12;

/** O que a bolinha é no desenho: muda como ela pega luz e se mexe. */
export const TIPO = { tinta: 0, cor: 1, cheio: 2, chao: 3, agua: 4, fundo: 5 } as const;

export interface Pontos {
  n: number;
  /** `[primeira, quantas]` de cada camada, de trás para a frente. */
  faixas: [number, number][];
  dados: Uint8Array;
}

const MAGICA = 0x31425246; /* FRB1 */

export function lerPontos(b: Uint8Array): Pontos {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.byteLength < 16 || v.getUint32(0, true) !== MAGICA) throw new Error('bolinhas: arquivo desconhecido');
  const n = v.getUint32(4, true);
  const comOssos = v.getUint32(8, true) === 1;
  const quantas = v.getUint32(12, true);
  let o = 16 + quantas * 4;
  if (quantas > 256 || b.byteLength !== o + n * (comOssos ? 20 : 11)) throw new Error('bolinhas: arquivo incompleto');
  const plano = () => {
    const p = b.subarray(o, o + n);
    o += n;
    return p;
  };
  const [xb, xa, yb, ya] = [plano(), plano(), plano(), plano()];
  const bytes = [plano(), plano(), plano(), plano(), plano(), plano(), plano()];
  const ossos = comOssos ? Array.from({ length: 8 }, plano) : null;
  const fundo = comOssos ? plano() : null;

  const dados = new Uint8Array(n * PASSO);
  const f = new Float32Array(dados.buffer);
  const faixas: [number, number][] = [];
  let x = 0;
  let y = 0;
  let i = 0;
  for (let c = 0; c < quantas; c++) {
    const m = v.getUint32(16 + c * 4, true);
    faixas.push([i, m]);
    for (const fim = i + m; i < fim; i++) {
      x = ((x + (xb[i] | (xa[i] << 8))) << 16) >> 16;
      y = ((y + (yb[i] | (ya[i] << 8))) << 16) >> 16;
      const w = i * 9;
      const k = i * PASSO;
      f[w] = x / 16;
      f[w + 1] = y / 16;
      for (let j = 0; j < 4; j++) dados[k + 8 + j] = bytes[j][i];
      dados[k + 12] = bytes[4][i];
      dados[k + 13] = c;
      dados[k + 14] = bytes[5][i];
      dados[k + 15] = bytes[6][i];
      if (!ossos || !fundo) continue;
      for (let j = 0; j < 4; j++) {
        const peca = ossos[j * 2][i];
        if (peca) f[w + 4 + j] = peca + (ossos[j * 2 + 1][i] / 255) * 0.998;
      }
      f[w + 8] = ((fundo[i] << 24) >> 24) / 20;
    }
  }
  return { n, faixas, dados };
}

/** Baixa e abre. O `gzip` é do arquivo, não da rede: o servidor não precisa comprimir nada. */
export async function baixarPontos(url: string): Promise<Pontos> {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`bolinhas ${r.status}`);
  const b = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return lerPontos(b);
}

/** Junta pedaços de outros conjuntos num só, cada um na sua camada: é assim que os desenhos soltos viram uma cena. */
export function juntarPontos(partes: { de: Pontos; faixa: number }[]): Pontos {
  const n = partes.reduce((s, p) => s + p.de.faixas[p.faixa][1], 0);
  const dados = new Uint8Array(n * PASSO);
  const faixas: [number, number][] = [];
  let i = 0;
  partes.forEach(({ de, faixa }, camada) => {
    const [a, m] = de.faixas[faixa];
    dados.set(de.dados.subarray(a * PASSO, (a + m) * PASSO), i * PASSO);
    for (let j = 0; j < m; j++) dados[(i + j) * PASSO + 13] = camada;
    faixas.push([i, m]);
    i += m;
  });
  return { n, faixas, dados };
}

/** Um número que parece sorteado, sempre o mesmo para a mesma semente. */
export function sorteio(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** As bolinhas da esquerda para a direita, em colunas estreitas: vizinhas numa cena viram vizinhas na outra. */
export function ordemDaViagem(p: Pontos): Uint32Array {
  const f = new Float32Array(p.dados.buffer, p.dados.byteOffset, p.n * 9);
  const s = sorteio(p.n);
  const chaves = new Float64Array(p.n);
  const VAGAS = 2 ** 20;
  for (let i = 0; i < p.n; i++) {
    const coluna = Math.floor((f[i * 9] + 4000) / 34);
    chaves[i] = Math.floor((coluna * 4000 + f[i * 9 + 1] + 1000 + s() * 90) * 8) * VAGAS + i;
  }
  chaves.sort();
  return Uint32Array.from(chaves, (c) => c % VAGAS);
}

/** Os tamanhos da viagem: as duas cenas usam o mesmo, o menor que cabe a maior delas. */
const TAMANHOS = [12_000, 26_000, 44_000, 64_000, 92_000, 140_000];
export const tamanhoDaViagem = (a: number, b: number): number =>
  TAMANHOS.find((t) => t >= Math.max(a, b)) ?? Math.max(a, b);

const embaralhadas = new Map<number, Uint32Array>();
function embaralhada(m: number): Uint32Array {
  let e = embaralhadas.get(m);
  if (!e) {
    e = Uint32Array.from({ length: m }, (_, i) => i);
    const s = sorteio(m);
    for (let i = m; i-- > 1; ) {
      const j = Math.floor(s() * (i + 1));
      [e[i], e[j]] = [e[j], e[i]];
    }
    embaralhadas.set(m, e);
  }
  return e;
}

/**
 * A cena no tamanho `m` da viagem. O embaralhado é o mesmo para toda cena desse tamanho, então a bolinha `i` de uma e a
 * `i` da outra ocupam a mesma fatia do desenho: qualquer par de cenas combina sem conta nova na hora da troca.
 */
export function paraViagem(p: Pontos, ordem: Uint32Array, m: number): Uint8Array {
  const e = embaralhada(m);
  const de = new Uint32Array(p.dados.buffer, p.dados.byteOffset, p.n * 9);
  const para = new Uint32Array(m * 9);
  for (let i = 0; i < m; i++) {
    const a = ordem[Math.floor((e[i] / m) * p.n)] * 9;
    for (let j = 0; j < 9; j++) para[i * 9 + j] = de[a + j];
  }
  return new Uint8Array(para.buffer);
}

/** O fundo dos desenhos soltos: uma névoa de bolinhas claras, sem arquivo. */
export function fundoDosDesenhos(passo: number): Pontos {
  const s = sorteio(7);
  const L: number[][] = [];
  const A = 660;
  for (let y = 0, linha = 0; y < A; y += passo * 0.88, linha++)
    for (let x = (linha % 2) * passo * 0.5; x < 1040; x += passo) {
      const v = y / A;
      const nuvem =
        Math.sin(x * 0.011 + Math.sin(y * 0.013) * 1.7) +
        Math.sin(y * 0.019 - x * 0.006 + 2) +
        0.5 * Math.sin(x * 0.03 + y * 0.02);
      if (nuvem > 0.9) continue;
      const r = passo * (0.15 + 0.13 * v + 0.09 * Math.max(0, -nuvem)) * (0.75 + 0.5 * s());
      L.push([
        x - 120 + (s() - 0.5) * passo * 0.5,
        y - 60 + (s() - 0.5) * passo * 0.5,
        150 + 88 * v,
        196 + 26 * v,
        214 - 30 * v,
        r,
      ]);
    }
  const dados = new Uint8Array(L.length * PASSO);
  const f = new Float32Array(dados.buffer);
  L.forEach(([x, y, vm, vd, az, r], i) => {
    f[i * 9] = x;
    f[i * 9 + 1] = y;
    dados.set([vm, vd, az, Math.min(255, r * 50), TIPO.fundo, 0], i * PASSO + 8);
  });
  return { n: L.length, faixas: [[0, L.length]], dados };
}
