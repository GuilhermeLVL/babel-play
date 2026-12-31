import type { Assunto } from '../../core/sinal/assuntos';
import { corDeVerdade, type DesenhoNaHora, ehNaHora } from '../../core/sinal/desenhosNaHora';
import type { ObjetoDoSinal } from './cenas';

/**
 * OS DESENHOS DO SINAL (openspec `visual-sinal`): linóleo preto e laranja, do conjunto próprio do Frasy (ver `docs/FONTES.md`).
 * Uma folha só, com um desenho por jogo (o nome é o id do jogo) e um por tipo de mídia. Viram partículas no palco (`cena`
 * `desenho`) e pontos nas miniaturas (`pontilhar`): a tinta segue a cor do texto e o laranja segue o destaque do tema.
 */
const LADO = 196;
const COLUNAS = 9;
const ORDEM = [
  'memory',
  'wordsearch',
  'blitz',
  'termo',
  'scramble',
  'karaoke',
  'escuta',
  'ditado',
  'conectores',
  'retraducao',
  'ditadoDeFrase',
  'paresMinimos',
  'karuta',
  'choseong',
  'tenis',
  'koffer',
  'bao',
  'vitendawili',
  'shiritori',
  'cadavre',
  'taboo',
  'video',
  'audio',
  'document',
  'livro',
  'estante',
  'diario',
  'corredor',
] as const;
/**
 * Um desenho da folha (jogos e tipos de mídia), um assunto (`core/sinal/assuntos.ts`), uma palavra (`palavras.ts`), um dos
 * objetos do app, que são gravuras grandes: um arquivo cada, com três vezes a resolução dos outros, ou o que é feito na hora
 * (número, mês e cor).
 */
export type NomeDoDesenho =
  | (typeof ORDEM)[number]
  | `assunto:${Assunto}`
  | `palavra:${number}`
  | `objeto:${ObjetoDoSinal}`
  | DesenhoNaHora;
export const desenhoDoAssunto = (a: Assunto): NomeDoDesenho => `assunto:${a}`;

const imagens = new Map<string, Promise<HTMLImageElement>>();
function carregar(arquivo: string): Promise<HTMLImageElement> {
  const pronta = imagens.get(arquivo);
  if (pronta) return pronta;
  const nova = new Promise<HTMLImageElement>((ok, erro) => {
    const m = new Image();
    m.onload = () => ok(m);
    m.onerror = () => {
      imagens.delete(arquivo);
      erro(new Error(`sinal: o desenho ${arquivo} não abriu`));
    };
    m.src = `${import.meta.env.BASE_URL}sinal/${arquivo}.webp`;
  });
  imagens.set(arquivo, nova);
  return nova;
}

const celulas = new Map<NomeDoDesenho, HTMLCanvasElement>();
/** O desenho recortado da folha. */
export async function desenho(nome: NomeDoDesenho): Promise<HTMLCanvasElement> {
  const pronta = celulas.get(nome);
  if (pronta) return pronta;
  const naHora = ehNaHora(nome);
  /* quem pinta só desce quando um número ou um mês aparece: o Início não paga por ele */
  const feito = naHora && !nome.startsWith('cor:') && (await (await import('./pintarNaHora')).pintarNaHora(nome));
  if (feito) {
    celulas.set(nome, feito);
    return feito;
  }
  const assunto = nome.startsWith('assunto:') ? nome.slice(8) : null;
  const palavra = nome.startsWith('palavra:') ? nome.slice(8) : null;
  const objeto = nome.startsWith('objeto:') ? nome.slice(7) : null;
  const f = await carregar(
    naHora
      ? 'mancha'
      : objeto
        ? `objetos/${objeto}`
        : assunto
          ? `assuntos/${assunto}`
          : palavra
            ? `desenhos/${palavra}`
            : 'desenhos',
  );
  const lado = objeto ? f.naturalWidth : LADO;
  const i = naHora || assunto || palavra || objeto ? 0 : (ORDEM as readonly string[]).indexOf(nome);
  const c = document.createElement('canvas');
  c.width = c.height = lado;
  c
    .getContext('2d', { willReadFrequently: true })
    ?.drawImage(f, (i % COLUNAS) * LADO, Math.floor(i / COLUNAS) * LADO, lado, lado, 0, 0, lado, lado);
  celulas.set(nome, c);
  return c;
}

const QUANTOS = 5200;
/** Os pontos de cada desenho: [x, y, contorno?, destaque?] em fração do lado. Sorteados uma vez. */
const nuvens = new Map<NomeDoDesenho, Float32Array>();
function nuvem(nome: NomeDoDesenho, c: HTMLCanvasElement): Float32Array {
  const pronta = nuvens.get(nome);
  if (pronta) return pronta;
  const LADO = c.width;
  const d = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, LADO, LADO).data;
  const cheio = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < LADO && y < LADO && d[(y * LADO + x) * 4 + 3] > 120 ? 1 : 0;
  const lugares: number[] = [];
  const bordas: number[] = [];
  for (let y = 0; y < LADO; y++)
    for (let x = 0; x < LADO; x++) {
      if (!cheio(x, y)) continue;
      const i = y * LADO + x;
      lugares.push(i);
      if (!(cheio(x - 2, y) && cheio(x + 2, y) && cheio(x, y - 2) && cheio(x, y + 2))) bordas.push(i);
    }
  const o = new Float32Array(QUANTOS * 4);
  if (!lugares.length) return o;
  for (let i = 0; i < QUANTOS; i++) {
    const borda = bordas.length > 0 && Math.random() < 0.55;
    const l = borda ? bordas : lugares;
    const j = l[(Math.random() * l.length) | 0];
    o[i * 4] = ((j % LADO) + Math.random()) / LADO;
    o[i * 4 + 1] = (Math.floor(j / LADO) + Math.random()) / LADO;
    o[i * 4 + 2] = borda ? 1 : 0;
    o[i * 4 + 3] = d[j * 4] > 140 ? 1 : 0;
  }
  nuvens.set(nome, o);
  return o;
}

/** Desenha a miniatura em pontos, no tamanho em que o canvas está na tela. */
export async function pontilhar(cv: HTMLCanvasElement, nome: NomeDoDesenho, traco: string, destaque: string) {
  const o = nuvem(nome, await desenho(nome));
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  if (!w || !h) return;
  const k = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(w * k);
  cv.height = Math.round(h * k);
  const x = cv.getContext('2d');
  if (!x) return;
  x.setTransform(k, 0, 0, k, 0, 0);
  const lado = Math.min(w, h);
  const ax = (w - lado) / 2;
  const ay = (h - lado) / 2;
  const ponto = lado < 70 ? 0.9 : Math.max(1.1, Math.min(1.9, lado / 95));
  const n = Math.min(QUANTOS, Math.round((lado * lado) / 3.1));
  for (const forte of [0, 1])
    for (const cor of [0, 1]) {
      x.fillStyle = cor ? (corDeVerdade(nome) ?? destaque) : traco;
      x.globalAlpha = forte ? 0.95 : cor ? 0.85 : 0.5;
      for (let i = 0; i < n; i++) {
        if (o[i * 4 + 2] !== forte || o[i * 4 + 3] !== cor) continue;
        x.fillRect(ax + o[i * 4] * lado, ay + o[i * 4 + 1] * lado, ponto, ponto);
      }
    }
}

/** Desenha a gravura inteira, com o traço nítido e nas cores do tema (a tinta na cor da letra, o laranja na do destaque). */
export async function gravar(cv: HTMLCanvasElement, nome: NomeDoDesenho, traco: string, destaque: string) {
  const f = await desenho(nome);
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  if (!w || !h) return;
  /* Nunca maior que a gravura: ampliar só gastaria memória. */
  const lado = Math.min(f.width, Math.round(Math.min(w, h) * Math.min(2, window.devicePixelRatio || 1)));
  cv.width = cv.height = lado;
  const x = cv.getContext('2d', { willReadFrequently: true });
  if (!x) return;
  x.imageSmoothingQuality = 'high';
  x.drawImage(f, 0, 0, lado, lado);
  const p = x.getImageData(0, 0, lado, lado);
  const canais = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const a = canais(traco);
  const b = canais(corDeVerdade(nome) ?? destaque);
  for (let i = 0; i < p.data.length; i += 4) {
    if (!p.data[i + 3]) continue;
    const c = p.data[i] > 140 ? b : a;
    p.data[i] = c[0];
    p.data[i + 1] = c[1];
    p.data[i + 2] = c[2];
  }
  x.putImageData(p, 0, 0);
}
