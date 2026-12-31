/**
 * COMPARAÇÃO DE TRADUTORES NO APARELHO, medida onde eles rodam (docs/auditoria/2026-12-30-tradutor-multilingue.md). Só para a bancada.
 *
 * No console do app local, com a pessoa sabendo do download (nada fica no Cache Storage: os modelos vivem só enquanto a aba está aberta):
 *   const m = await import('/scripts/eval-ia/mtNoNavegador.ts'); await m.medir('euronano-base')
 */
import type { MensagemDoWorker } from '../../src/gateway/adapters/bergamotWorker';
import { tradutorLocalDaPreTraducaoDeLegendas } from '../../src/gateway';
import ouro from '../../tests/eval/fixtures/gold-traducao-conversa-v1.jsonl?raw';

type Lingua = 'pt' | 'en' | 'es' | 'fr' | 'de' | 'it';
type Traduz = (texto: string, de: Lingua, para: Lingua) => Promise<string>;
interface Sistema {
  mb: number;
  heapMb?: number;
  traduz: Traduz;
  fim: () => void;
}
export const DIRECOES: readonly (readonly [Lingua, Lingua])[] = (['en', 'es', 'fr', 'de', 'it'] as const).flatMap(
  (x) =>
    [
      ['pt', x],
      [x, 'pt'],
    ] as const,
);
const CASOS = ouro
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l) as Record<Lingua | 'id', string>);

const HF = 'https://huggingface.co/qvac/TranslatePsy-EuroNano/resolve/main';
const MOZ = 'https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data';

const hex = async (b: ArrayBuffer) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');

/** Um modelo no motor Bergamot, no MESMO worker do app. Devolve também os megabytes baixados. */
async function noBergamot(urls: { modelo: string; lex: string; vocab: string }) {
  let bytes = 0;
  const arquivos: { chave: string; url: string; bytes: number; sha256: string; alinhamento: number }[] = [];
  for (const chave of ['modelo', 'lex', 'vocab'] as const) {
    const r = await fetch(urls[chave]);
    if (!r.ok) throw new Error(`${chave}: HTTP ${r.status}`);
    let b = await r.arrayBuffer();
    bytes += b.byteLength;
    if (urls[chave].endsWith('.gz') && new Uint8Array(b, 0, 2)[0] === 0x1f)
      b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    arquivos.push({
      chave,
      url: URL.createObjectURL(new Blob([b])),
      bytes: b.byteLength,
      sha256: await hex(b),
      alinhamento: chave === 'modelo' ? 256 : 64,
    });
  }
  const w = new Worker(new URL('../../src/gateway/adapters/bergamotWorker.ts', import.meta.url), { type: 'module' });
  const espera = new Map<string, (t: string) => void>();
  await new Promise<void>((ok, falha) => {
    w.onmessage = (e: MessageEvent<MensagemDoWorker>) => {
      const m = e.data;
      if (m.type === 'ready') ok();
      else if (m.type === 'loadError') falha(new Error(m.message));
      else if (m.type === 'result') espera.get(m.id)?.(m.textos[0]);
      else if (m.type === 'error') espera.get(m.id)?.(`ERRO ${m.message}`);
    };
    const base = `${location.origin}/modelos/bergamot/motor-0.4.9/`;
    w.postMessage({
      type: 'carregar',
      plano: {
        par: 'pt-en',
        modelId: 'bancada',
        revisao: 'bancada',
        motor: { wasm: `${base}bergamot-translator-worker.wasm`, cola: `${base}bergamot-translator-worker.mjs` },
        arquivos,
        bytesTotais: arquivos.reduce((s, a) => s + a.bytes, 0),
      },
    });
  });
  let n = 0;
  return {
    mb: bytes / 1e6,
    traduz: (texto: string) =>
      new Promise<string>((ok) => {
        const id = String(++n);
        espera.set(id, ok);
        w.postMessage({ type: 'traduzir', id, textos: [texto] });
      }),
    fim: () => w.terminate(),
  };
}

async function euronano(v: 'Base' | 'Tiny'): Promise<Sistema> {
  const de = (dir: 'xx-en' | 'en-xx') =>
    noBergamot({
      modelo: `${HF}/${dir}/${v}/intgemm/model.intgemm.alphas.bin`,
      lex: `${HF}/${dir}/${v}/intgemm/lex.50.50.${dir.replace('-', '')}.s2t.bin`,
      vocab: `${HF}/${dir}/${v}/intgemm/vocab.spm`,
    });
  const [ida, volta] = [await de('xx-en'), await de('en-xx')];
  return {
    mb: ida.mb + volta.mb,
    traduz: async (t, a, b) => {
      const en = a === 'en' ? t : await ida.traduz(t);
      return b === 'en' ? en : (await volta.traduz(`##${b.toUpperCase()} ${en}`)).trim();
    },
    fim: () => (ida.fim(), volta.fim()),
  };
}

interface NoRegistro {
  architecture?: string;
  releaseStatus?: string;
  files: Record<string, { path: string }>;
}
/** O modelo que o Firefox publica para o par (o "Release" do registro da Mozilla). */
async function firefox(): Promise<Sistema> {
  const { models } = (await (await fetch(`${MOZ}/db/models.json`)).json()) as { models: Record<string, NoRegistro[]> };
  const prontos = new Map<string, Awaited<ReturnType<typeof noBergamot>>>();
  let mb = 0;
  const de = async (par: string) => {
    const feito = prontos.get(par);
    if (feito) return feito;
    const m = models[par].find((x) => /^Release/.test(x.releaseStatus ?? '')) ?? models[par][0];
    const arq = (k: RegExp) => `${MOZ}/${Object.entries(m.files).find(([n]) => k.test(n))![1].path}`;
    const novo = await noBergamot({ modelo: arq(/^model$/), lex: arq(/lex/i), vocab: arq(/^vocab/i) });
    mb = Math.max(mb, novo.mb);
    prontos.set(par, novo);
    return novo;
  };
  return {
    get mb() {
      return mb;
    },
    traduz: async (t, a, b) => {
      const en = a === 'en' ? t : await (await de(`${a}-en`)).traduz(t);
      return b === 'en' ? en : (await de(`en-${b}`)).traduz(en);
    },
    fim: () => prontos.forEach((x) => x.fim()),
  };
}

/** A biblioteca do projeto (4.2) ainda não conhece o versorMT: a bancada usa a versão nova, da CDN. */
async function versor(dtype: 'q8' | 'q4f16', device: 'wasm' | 'webgpu'): Promise<Sistema> {
  const biblioteca = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0/dist/transformers.min.js';
  const T = await import(/* @vite-ignore */ biblioteca);
  T.env.useBrowserCache = false;
  const p = await T.pipeline('translation', 'onnx-community/versorMT-EU10-ONNX', { dtype, device });
  return {
    mb: dtype === 'q8' ? 69 : 50,
    traduz: async (t, a, b) => (await p(t, { src_lang: a, tgt_lang: b }))[0].translation_text,
    fim: () => void p.dispose(),
  };
}

/** O que o app escolhe hoje em cada par. */
function hoje(): Sistema {
  return {
    mb: 0,
    traduz: async (t, a, b) => {
      const tradutor = tradutorLocalDaPreTraducaoDeLegendas(a, b);
      for (const ate = Date.now() + 180_000; ; ) {
        try {
          return await tradutor.traduzir(t);
        } catch (e) {
          if ((e as Error).name !== 'MotorAindaCarregando' || Date.now() > ate) throw e;
          tradutor.aquecer();
          await new Promise((r) => setTimeout(r, 250));
        }
      }
    },
    fim: () => undefined,
  };
}

export const SISTEMAS = {
  hoje: async () => hoje(),
  'euronano-base': () => euronano('Base'),
  'euronano-tiny': () => euronano('Tiny'),
  firefox,
  'versor-q8': () => versor('q8', 'wasm'),
  'versor-gpu': () => versor('q4f16', 'webgpu'),
};

export async function medir(nome: keyof typeof SISTEMAS, casos = CASOS.length, direcoes = DIRECOES) {
  const t0 = performance.now();
  const s = await SISTEMAS[nome]();
  const abriuMs = Math.round(performance.now() - t0);
  const linhas: { de: Lingua; para: Lingua; id: string; saida: string; ms: number }[] = [];
  for (const [de, para] of direcoes) {
    await s.traduz(CASOS[0][de], de, para); /* a primeira paga a abertura: fica fora do tempo */
    for (const c of CASOS.slice(0, casos)) {
      const t = performance.now();
      const saida = await s.traduz(c[de], de, para).catch((e: unknown) => `ERRO ${String(e)}`);
      linhas.push({ de, para, id: c.id, saida, ms: Math.round((performance.now() - t) * 10) / 10 });
    }
  }
  s.fim();
  return { nome, mb: Math.round(s.mb * 10) / 10, abriuMs, linhas };
}
