/**
 * SIMULAÇÃO OFFLINE da leitura em voz alta com Moonshine (openspec `leitura-ativa-com-moonshine`, 1.2). Réguas e método:
 * `docs/auditoria/2026-11-29-leitura-voz-simulacao-reguas.md` (escrito antes de medir). Sem custo: TTS do macOS (`say`) e
 * modelos locais; nenhuma API de IA paga.
 *
 * O texto é lido FRASE A FRASE (uma pausa de 0,6 s entre frases, como quem lê). Dentro de cada frase (um "trecho" do
 * `motorMoonshine`), a cada cadência de áudio o trecho INTEIRO até agora é decodificado (só se o worker estiver ocioso:
 * a decodificação ocupa tempo de parede, como em `transcribeIfIdle`); ao fim, a decodificação final. Cada texto
 * vira parcial para o `aplicarParcial` do alinhador REAL. Duas condições: texto inteiro e texto pulando uma palavra.
 *
 * O instante de cada palavra vem da duração do prefixo sintetizado (fim da k-ésima palavra = duração, sem silêncio final,
 * da frase com as k primeiras palavras): uma estimativa, melhor que proporção de letras.
 *
 * Uso: `npx tsx scripts/eval-fala/leitura-voz-simulacao.ts [--pasta <dir>] [--textos 0,2,5,8,11] [--modelo moonshine-tiny]
 * [--cadencias '0,5 s;0,7 s']` (as fatias podem rodar em processos paralelos; a tabela sai por fatia).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { aplicarParcial, criarAlinhador, type EstadoDoAlinhador } from '../../src/core/leitura/alinhadorDeLeitura';
import { analisarFala, TAXA_DO_MODELO as FS } from '../../src/core/fala/pcm';
import { filtrarAlucinacao } from '../../src/gateway/alucinacao';

const arg = (nome: string, padrao: string) => {
  const i = process.argv.indexOf(`--${nome}`);
  return i >= 0 ? (process.argv[i + 1] ?? padrao) : padrao;
};
const PASTA = arg('pasta', '/tmp/leitura-sim');
const TEXTOS = arg('textos', '0,2,5,8,11').split(',').map(Number);
const SO_MODELO = arg('modelo', '');
const SO_CADENCIAS = arg('cadencias', '');
mkdirSync(PASTA, { recursive: true });

let semente = 20261129;
const alea = () => {
  semente = (Math.imul(semente, 1664525) + 1013904223) >>> 0;
  return semente / 0x100000000;
};
const gauss = () => Math.sqrt(-2 * Math.log(alea() || 1e-9)) * Math.cos(2 * Math.PI * alea());

// ------------------------------------------------------------------ TTS
function lerWav16k(arquivo: string): Float32Array {
  const b = readFileSync(arquivo);
  let p = 12;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4);
    const tam = b.readUInt32LE(p + 4);
    if (id === 'data') {
      const n = Math.floor(Math.min(tam, b.length - p - 8) / 2);
      const o = new Float32Array(n);
      for (let i = 0; i < n; i++) o[i] = b.readInt16LE(p + 8 + i * 2) / 32768;
      return o;
    }
    p += 8 + tam + (tam % 2);
  }
  throw new Error(`WAV sem data: ${arquivo}`);
}
const chaveArq = (s: string) => Buffer.from(s).toString('base64url').slice(0, 80);
function tts(texto: string, voz = 'Samantha', ritmo = 160): Float32Array {
  const arq = path.join(PASTA, `${voz}-${ritmo}-${chaveArq(texto)}.wav`);
  if (!existsSync(arq)) {
    /* Atômico: fatias em paralelo não podem ler um WAV pela metade. */
    const tmp = `${arq}.${process.pid}.tmp.wav`;
    execFileSync('say', [
      '-v',
      voz,
      '-r',
      String(ritmo),
      '-o',
      tmp,
      '--file-format=WAVE',
      `--data-format=LEI16@${FS}`,
      texto,
    ]);
    renameSync(tmp, arq);
  }
  return lerWav16k(arq);
}
const rmsDe = (x: Float32Array) => {
  let s = 0;
  for (const v of x) s += v * v;
  return Math.sqrt(s / (x.length || 1));
};
/** Duração da fala sem o silêncio das pontas (energia). */
const duracaoUtil = (x: Float32Array): number => {
  const a = analisarFala(x);
  return a.semFala ? 0 : a.duracaoMs / 1000;
};
const comRuido = (x: Float32Array, snrDb: number): Float32Array => {
  const sigma = rmsDe(x) / 10 ** (snrDb / 20);
  const o = new Float32Array(x.length);
  for (let i = 0; i < o.length; i++) o[i] = x[i]! + sigma * gauss();
  return o;
};

// ------------------------------------------------------------------ modelos
interface Modelo {
  id: string;
  repo: string;
}
const MODELOS: Modelo[] = [
  { id: 'moonshine-tiny', repo: 'onnx-community/moonshine-tiny-ONNX' },
  { id: 'moonshine-base', repo: 'onnx-community/moonshine-base-ONNX' },
];
type Asr = (a: Float32Array, o: object) => Promise<{ text?: string }>;
async function carregar(m: Modelo): Promise<Asr> {
  const { pipeline, env } = await import('@huggingface/transformers');
  env.allowLocalModels = false;
  return (await pipeline('automatic-speech-recognition', m.repo, { dtype: 'q8', device: 'cpu' })) as unknown as Asr;
}
async function decodificar(asr: Asr, pcm: Float32Array) {
  const dur = pcm.length / FS;
  const t0 = performance.now();
  const out = (await asr(pcm, { max_new_tokens: Math.max(8, Math.round(dur * 15)) })) ?? {};
  const ms = performance.now() - t0;
  return { texto: filtrarAlucinacao((out.text ?? '').trim(), dur, 'en'), ms };
}

// ------------------------------------------------------------------ estatística
const p = (v: number[], q: number) =>
  v.length ? ([...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.ceil(q * v.length) - 1)] ?? 0) : 0;
const media = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

// ------------------------------------------------------------------ cena
interface FraseLida {
  /** Palavras faladas (sem a pulada), com o fim de cada uma em segundos desde o começo do texto. */
  audio: Float32Array;
  inicio: number;
  fimDePalavra: number[];
  /** Índice, no TEXTO inteiro, de cada palavra falada. */
  indiceNoTexto: number[];
}

const PAUSA_ENTRE_FRASES_S = 0.6;
const PAUSA_DO_TRECHO_S = 0.4;

function montarCena(texto: string, pular: number | null): { frases: FraseLida[]; puladaNoTexto: number | null } {
  const frasesTxt = texto.split(/(?<=[.!?])\s+/).filter(Boolean);
  const frases: FraseLida[] = [];
  let relogio = 0;
  let base = 0;
  let puladaNoTexto: number | null = null;
  frasesTxt.forEach((f) => {
    const palavras = f.split(/\s+/);
    const indices = palavras.map((_, k) => base + k);
    let falar = palavras;
    let idx = indices;
    if (pular !== null && pular >= base && pular < base + palavras.length) {
      const k = pular - base;
      falar = palavras.filter((_, j) => j !== k);
      idx = indices.filter((_, j) => j !== k);
      puladaNoTexto = pular;
    }
    base += palavras.length;
    const audio = comRuido(tts(falar.join(' ')), 25);
    const fimDePalavra = falar.map(
      (_, k) => relogio + 0.3 + duracaoUtil(k === falar.length - 1 ? audio : tts(falar.slice(0, k + 1).join(' '))),
    );
    frases.push({ audio, inicio: relogio, fimDePalavra, indiceNoTexto: idx });
    relogio += audio.length / FS + PAUSA_ENTRE_FRASES_S;
  });
  return { frases, puladaNoTexto };
}

interface Resultado {
  lidas: number;
  falaveis: number;
  puladasMarcadas: number;
  puladaMarcadaLida: boolean | null;
  atrasos: number[];
  parciais: number;
  descartados: number;
}

async function rodar(asr: Asr, texto: string, cadenciaS: number | null, pular: number | null): Promise<Resultado> {
  const { frases, puladaNoTexto } = montarCena(texto, pular);
  let estado: EstadoDoAlinhador = criarAlinhador(texto, 'en');
  const atrasos: number[] = [];
  let parciais = 0;
  let descartados = 0;
  const marcar = (novo: EstadoDoAlinhador, f: FraseLida, tAbs: number, msDecod: number) => {
    novo.marcas.forEach((m, i) => {
      if (m === 'lida' && estado.marcas[i] !== 'lida') {
        const k = f.indiceNoTexto.indexOf(i);
        if (k >= 0) atrasos.push(tAbs + msDecod / 1000 - f.fimDePalavra[k]!);
      }
    });
    estado = novo;
  };
  for (const f of frases) {
    const dur = f.audio.length / FS;
    let ocupadoAte = 0;
    if (cadenciaS !== null)
      for (let t = cadenciaS; t < dur - 0.2; t += cadenciaS) {
        if (t < ocupadoAte) {
          descartados++;
          continue;
        }
        const r = await decodificar(asr, f.audio.slice(0, Math.round(t * FS)));
        parciais++;
        ocupadoAte = t + r.ms / 1000;
        if (r.texto) marcar(aplicarParcial(estado, r.texto), f, f.inicio + t, r.ms);
      }
    const an = analisarFala(f.audio);
    if (an.semFala) continue;
    const fim = await decodificar(asr, an.aparado);
    if (fim.texto)
      marcar(aplicarParcial(estado, fim.texto, { final: true }), f, f.inicio + dur + PAUSA_DO_TRECHO_S, fim.ms);
  }
  const lidas = estado.marcas.filter((m) => m === 'lida').length;
  return {
    lidas,
    falaveis: estado.palavras.length - (puladaNoTexto === null ? 0 : 1),
    puladasMarcadas: estado.marcas.filter((m) => m === 'pulada').length,
    puladaMarcadaLida: puladaNoTexto === null ? null : estado.marcas[puladaNoTexto] === 'lida',
    atrasos,
    parciais,
    descartados,
  };
}

/** Uma palavra de conteúdo (>= 4 letras) que não reaparece nas 6 palavras seguintes, em duas frases diferentes. */
function palavrasParaPular(texto: string): number[] {
  const palavras = texto.split(/\s+/);
  const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const fimDeFrase = palavras.map((w) => /[.!?]$/.test(w));
  const escolhidas: number[] = [];
  let frase = 0;
  const fraseDe = palavras.map((_, i) => {
    const f = frase;
    if (fimDeFrase[i]) frase++;
    return f;
  });
  for (let i = 2; i < palavras.length - 2 && escolhidas.length < 2; i++) {
    const w = norm(palavras[i]!);
    if (w.length < 4 || fimDeFrase[i]) continue;
    if (escolhidas.length && fraseDe[i] - fraseDe[escolhidas[0]!]! < 3) continue;
    if (i < 8) continue;
    const repete = palavras.slice(i + 1, i + 8).some((x) => norm(x).slice(0, 4) === w.slice(0, 4));
    if (!repete) escolhidas.push(i);
  }
  return escolhidas;
}

async function main() {
  const todos = JSON.parse(readFileSync('src/data/leitura/textos.json', 'utf8')) as Array<{
    id: string;
    texto: string;
  }>;
  const textos = TEXTOS.map((i) => todos[i]!).filter(Boolean);
  const cadencias: Array<{ rotulo: string; s: number | null }> = [
    { rotulo: '0,5 s', s: 0.5 },
    { rotulo: '0,7 s', s: 0.7 },
    { rotulo: '1,0 s', s: 1.0 },
    { rotulo: 'por pausa', s: null },
  ];
  const linhas: string[] = [];
  linhas.push(
    '| modelo | cadência | textos | sensibilidade | falso positivo | atraso p50 | atraso p95 | "pulada" em texto inteiro (por texto) | parciais descartados (worker ocupado) |',
  );
  linhas.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  const bruto: unknown[] = [];
  for (const m of MODELOS.filter((x) => !SO_MODELO || x.id === SO_MODELO)) {
    console.error(`carregando ${m.id}...`);
    const asr = await carregar(m);
    for (const c of cadencias.filter((x) => !SO_CADENCIAS || SO_CADENCIAS.split(';').includes(x.rotulo))) {
      const inteiros: Resultado[] = [];
      const pulados: Resultado[] = [];
      for (const t of textos) {
        console.error(`${m.id} ${c.rotulo} ${t.id}`);
        inteiros.push(await rodar(asr, t.texto, c.s, null));
        for (const w of palavrasParaPular(t.texto)) pulados.push(await rodar(asr, t.texto, c.s, w));
      }
      const sens = media(inteiros.map((r) => r.lidas / r.falaveis));
      const fp = pulados.filter((r) => r.puladaMarcadaLida).length / Math.max(1, pulados.length);
      const atrasos = inteiros.flatMap((r) => r.atrasos);
      const descart = inteiros.reduce((a, r) => a + r.descartados, 0);
      const parc = inteiros.reduce((a, r) => a + r.parciais + r.descartados, 0);
      linhas.push(
        `| ${m.id} | ${c.rotulo} | ${inteiros.length} (+${pulados.length} puladas) | ${(sens * 100).toFixed(1)}% | ${(fp * 100).toFixed(1)}% (${pulados.filter((r) => r.puladaMarcadaLida).length}/${pulados.length}) | ${p(atrasos, 0.5).toFixed(2)} s | ${p(atrasos, 0.95).toFixed(2)} s | ${media(inteiros.map((r) => r.puladasMarcadas)).toFixed(1)} | ${c.s === null ? 'n/a' : `${descart}/${parc}`} |`,
      );
      bruto.push({ modelo: m.id, cadencia: c.rotulo, inteiros, pulados });
    }
  }
  console.log(linhas.join('\n'));
  writeFileSync(
    path.join(PASTA, `resultado-${SO_MODELO || 'todos'}-${SO_CADENCIAS || 'todas'}.json`),
    JSON.stringify(bruto, null, 1),
  );
}

await main();
