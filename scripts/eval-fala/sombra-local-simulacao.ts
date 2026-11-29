/**
 * SIMULAÇÃO OFFLINE da sombra local (openspec `sombra-sem-web-speech` 1.2 e 5.1). Método e réguas:
 * `docs/auditoria/2026-11-29-sombra-local-simulacao-reguas.md` (escrito antes de medir). Sem custo: TTS do macOS (`say`)
 * e modelos locais (transformers.js em Node); nenhuma API de IA paga.
 *
 * Uso: `npx tsx scripts/eval-fala/sombra-local-simulacao.ts [--pasta <dir>] [--n 100] [--idiomas en,pt,es,fr] [--so-tts]`
 * Determinístico no corpus e no ruído (PRNG com semente fixa); o TTS e os modelos são os da máquina.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { scorePronunciation } from '../../src/core';
import { wer } from '../../src/core/eval/wer';
import { analisarFala, TAXA_DO_MODELO as FS } from '../../src/core/fala/pcm';
import { filtrarAlucinacao } from '../../src/gateway/alucinacao';

const arg = (nome: string, padrao: string) => {
  const i = process.argv.indexOf(`--${nome}`);
  return i >= 0 ? (process.argv[i + 1] ?? padrao) : padrao;
};
const PASTA = arg('pasta', '/tmp/sombra-sim');
const N_EN = Number(arg('n', '100'));
const IDIOMAS = arg('idiomas', 'en,pt,es,fr').split(',');
const SO_TTS = process.argv.includes('--so-tts');
mkdirSync(PASTA, { recursive: true });

let semente = 20261129;
const alea = () => {
  semente = (Math.imul(semente, 1664525) + 1013904223) >>> 0;
  return semente / 0x100000000;
};
const gauss = () => Math.sqrt(-2 * Math.log(alea() || 1e-9)) * Math.cos(2 * Math.PI * alea());

// ------------------------------------------------------------------ corpus
const FRASES_EXTRA: Record<string, string[]> = {
  pt: [
    'Eu vou ao mercado comprar pão e leite.',
    'Hoje o dia está muito bonito e ensolarado.',
    'Minha irmã trabalha em um hospital grande.',
    'Você pode me dizer onde fica a estação de trem?',
    'Eles moram numa casa perto da praia.',
    'Eu gosto de ler um livro antes de dormir.',
    'A reunião começa às nove horas da manhã.',
    'Nós vamos viajar para o Rio de Janeiro no fim do mês.',
    'Meu pai sempre toma café sem açúcar.',
    'Ela perdeu a chave de casa ontem à noite.',
    'O professor explicou a lição com muita paciência.',
    'Quanto custa esse casaco azul na vitrine?',
    'Preciso estudar para a prova de amanhã.',
    'A cidade fica cheia de gente nas férias.',
    'Ele esqueceu o guarda-chuva no ônibus.',
    'Vamos jantar juntos no sábado à noite.',
    'O cachorro dorme no sofá da sala.',
    'Eu aprendo inglês assistindo séries e filmes.',
    'A loja fecha mais cedo aos domingos.',
    'Ela falou baixinho para não acordar o bebê.',
    'Meus amigos chegaram atrasados por causa do trânsito.',
    'Posso pagar com cartão ou só em dinheiro?',
    'O jogo de ontem foi muito emocionante.',
    'Eu preciso de ajuda para encontrar essa rua.',
    'A comida estava deliciosa e o atendimento foi ótimo.',
    'Ela costuma acordar cedo para correr no parque.',
    'Vou ligar para você assim que chegar em casa.',
    'O filme começou, mas ainda cabem mais pessoas na sala.',
    'Nossa professora de música é muito simpática.',
    'Amanhã vai chover forte em quase todo o país.',
  ],
  es: [
    'Voy al mercado a comprar pan y leche.',
    'Hoy hace un día muy bonito y soleado.',
    'Mi hermana trabaja en un hospital grande.',
    '¿Puedes decirme dónde está la estación de tren?',
    'Ellos viven en una casa cerca de la playa.',
    'Me gusta leer un libro antes de dormir.',
    'La reunión empieza a las nueve de la mañana.',
    'Vamos a viajar a Barcelona a finales de mes.',
    'Mi padre siempre toma el café sin azúcar.',
    'Ella perdió la llave de casa anoche.',
    'El profesor explicó la lección con mucha paciencia.',
    '¿Cuánto cuesta ese abrigo azul del escaparate?',
    'Necesito estudiar para el examen de mañana.',
    'La ciudad se llena de gente en vacaciones.',
    'Él olvidó el paraguas en el autobús.',
    'Vamos a cenar juntos el sábado por la noche.',
    'El perro duerme en el sofá del salón.',
    'Aprendo inglés viendo series y películas.',
    'La tienda cierra más temprano los domingos.',
    'Habló bajito para no despertar al bebé.',
    'Mis amigos llegaron tarde por el tráfico.',
    '¿Puedo pagar con tarjeta o solo en efectivo?',
    'El partido de ayer fue muy emocionante.',
    'Necesito ayuda para encontrar esta calle.',
    'La comida estaba deliciosa y el servicio fue excelente.',
    'Ella suele despertarse temprano para correr en el parque.',
    'Te llamo en cuanto llegue a casa.',
    'La película ya empezó, pero todavía caben más personas.',
    'Nuestra profesora de música es muy simpática.',
    'Mañana lloverá fuerte en casi todo el país.',
  ],
  fr: [
    'Je vais au marché acheter du pain et du lait.',
    "Aujourd'hui il fait très beau et il y a du soleil.",
    'Ma soeur travaille dans un grand hôpital.',
    'Pouvez-vous me dire où est la gare ?',
    'Ils habitent dans une maison près de la plage.',
    "J'aime lire un livre avant de dormir.",
    'La réunion commence à neuf heures du matin.',
    'Nous allons voyager à Lyon à la fin du mois.',
    'Mon père prend toujours son café sans sucre.',
    'Elle a perdu la clé de la maison hier soir.',
    'Le professeur a expliqué la leçon avec beaucoup de patience.',
    'Combien coûte ce manteau bleu dans la vitrine ?',
    "Je dois étudier pour l'examen de demain.",
    'La ville se remplit de monde pendant les vacances.',
    "Il a oublié son parapluie dans l'autobus.",
    'Nous allons dîner ensemble samedi soir.',
    'Le chien dort sur le canapé du salon.',
    "J'apprends l'anglais en regardant des séries et des films.",
    'Le magasin ferme plus tôt le dimanche.',
    'Elle a parlé doucement pour ne pas réveiller le bébé.',
    'Mes amis sont arrivés en retard à cause des embouteillages.',
    'Puis-je payer par carte ou seulement en espèces ?',
    "Le match d'hier était très passionnant.",
    "J'ai besoin d'aide pour trouver cette rue.",
    'Le repas était délicieux et le service excellent.',
    'Elle se lève tôt pour courir dans le parc.',
    "Je vous appelle dès que j'arrive à la maison.",
    'Le film a commencé, mais il reste encore des places.',
    'Notre professeure de musique est très sympathique.',
    'Demain il pleuvra fort presque partout dans le pays.',
  ],
};

function frasesEn(n: number): string[] {
  const textos = JSON.parse(readFileSync('src/data/leitura/textos.json', 'utf8')) as Array<{ texto: string }>;
  const todas = textos.flatMap((t) => t.texto.split(/(?<=[.!?])\s+/)).filter((f) => f.split(/\s+/).length >= 4);
  const unicas = [...new Set(todas)];
  const passo = Math.max(1, Math.floor(unicas.length / n));
  return Array.from({ length: Math.min(n, unicas.length) }, (_, i) => unicas[(i * passo) % unicas.length]!);
}

const VOZES: Record<string, string[]> = {
  en: ['Samantha', 'Daniel'],
  pt: ['Luciana'],
  es: ['Paulina'],
  fr: ['Thomas'],
};
const RITMOS = [150, 180, 210];
const SNRS = [25, 15, 10];

// ------------------------------------------------------------------ TTS e ruído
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

function tts(texto: string, voz: string, ritmo: number, id: string): Float32Array {
  const arq = path.join(PASTA, `${id}.wav`);
  if (!existsSync(arq))
    execFileSync('say', [
      '-v',
      voz,
      '-r',
      String(ritmo),
      '-o',
      arq,
      '--file-format=WAVE',
      `--data-format=LEI16@${FS}`,
      texto,
    ]);
  return lerWav16k(arq);
}

function rmsDe(x: Float32Array): number {
  let s = 0;
  for (const v of x) s += v * v;
  return Math.sqrt(s / (x.length || 1));
}

/** Soma ruído branco no SNR pedido (dB) e uma folga de silêncio de sala antes e depois (como a captura ao vivo). */
function comRuido(x: Float32Array, snrDb: number): Float32Array {
  const folga = Math.round(0.4 * FS);
  const sigma = rmsDe(x) / 10 ** (snrDb / 20);
  const o = new Float32Array(x.length + 2 * folga);
  for (let i = 0; i < o.length; i++) o[i] = (x[i - folga] ?? 0) + sigma * gauss();
  return o;
}

// ------------------------------------------------------------------ modelos (as opções do whisperWorker.ts)
interface Modelo {
  id: string;
  repo: string;
  moonshine: boolean;
}
const MODELOS: Record<string, Modelo> = {
  'moonshine-tiny': { id: 'moonshine-tiny', repo: 'onnx-community/moonshine-tiny-ONNX', moonshine: true },
  'moonshine-base': { id: 'moonshine-base', repo: 'onnx-community/moonshine-base-ONNX', moonshine: true },
  'whisper-base': { id: 'whisper-base', repo: 'onnx-community/whisper-base', moonshine: false },
};

type Asr = (a: Float32Array, o: object) => Promise<{ text?: string }>;

async function carregar(m: Modelo): Promise<Asr> {
  const { pipeline, env } = await import('@huggingface/transformers');
  env.allowLocalModels = false;
  const dtype = m.moonshine ? 'q8' : { encoder_model: 'fp32', decoder_model_merged: 'q4' };
  return (await pipeline('automatic-speech-recognition', m.repo, {
    dtype: dtype as never,
    device: 'cpu',
  })) as unknown as Asr;
}

async function decodificar(asr: Asr, m: Modelo, pcm: Float32Array, lang: string) {
  const dur = pcm.length / FS;
  const t0 = performance.now();
  const opts = m.moonshine
    ? { max_new_tokens: Math.max(8, Math.round(dur * 15)) }
    : {
        language: lang,
        task: 'transcribe',
        return_timestamps: false,
        num_beams: 1,
        do_sample: false,
        max_new_tokens: Math.max(8, Math.min(lang === 'en' ? 128 : 160, Math.round(dur * (lang === 'en' ? 15 : 22)))),
        no_repeat_ngram_size: 3,
        repetition_penalty: 1.15,
      };
  const out = (await asr(pcm, opts)) ?? {};
  return { texto: (out.text ?? '').trim(), ms: performance.now() - t0 };
}

// ------------------------------------------------------------------ estatística
const media = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const mediana = (v: number[]) => {
  const o = [...v].sort((a, b) => a - b);
  return o.length ? (o[Math.floor((o.length - 1) / 2)]! + o[Math.ceil((o.length - 1) / 2)]!) / 2 : 0;
};
const p95 = (v: number[]) => [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.ceil(0.95 * v.length) - 1)] ?? 0;
const temLetra = (s: string) => /\p{L}/u.test(s);

interface Caso {
  idioma: string;
  modelo: string;
  snr: number;
  ritmo: number;
  ref: string;
  texto: string;
  wer: number;
  nota: number;
  semFala: boolean;
  ms: number;
}

async function main() {
  const corpus: Record<string, string[]> = { en: frasesEn(N_EN), ...FRASES_EXTRA };
  const planos: Array<{ idioma: string; modelo: string }> = [];
  for (const idioma of IDIOMAS) {
    if (idioma === 'en')
      for (const m of ['moonshine-tiny', 'moonshine-base', 'whisper-base']) planos.push({ idioma, modelo: m });
    else planos.push({ idioma, modelo: 'whisper-base' });
  }

  // Áudio (igual para todos os modelos do idioma).
  const audios: Record<string, Array<{ ref: string; pcm: Float32Array; snr: number; ritmo: number }>> = {};
  for (const idioma of IDIOMAS) {
    audios[idioma] = (corpus[idioma] ?? []).map((ref, i) => {
      const voz = VOZES[idioma]![i % VOZES[idioma]!.length]!;
      const ritmo = RITMOS[i % RITMOS.length]!;
      const snr = SNRS[Math.floor(i / RITMOS.length) % SNRS.length]!;
      return { ref, pcm: comRuido(tts(ref, voz, ritmo, `${idioma}-${i}-${ritmo}`), snr), snr, ritmo };
    });
  }
  // Silêncio e ruído de sala (40 trechos).
  const silencios = Array.from({ length: 40 }, (_, i) => {
    const seg = 0.8 + alea() * 2.2;
    const rms = i % 4 === 0 ? 0 : [0.0005, 0.002, 0.005][i % 3]!;
    const x = new Float32Array(Math.round(seg * FS));
    for (let k = 0; k < x.length; k++) x[k] = rms * gauss();
    return x;
  });
  console.error(
    `áudio pronto: ${Object.entries(audios)
      .map(([k, v]) => `${k}=${v.length}`)
      .join(' ')}; silêncios=${silencios.length}`,
  );
  if (SO_TTS) return;

  const casos: Caso[] = [];
  const alucinacao: Array<{
    idioma: string;
    modelo: string;
    cru: number;
    pipeline: number;
    n: number;
    passouNoVad: number;
  }> = [];
  const carregados = new Map<string, Asr>();
  for (const { idioma, modelo } of planos) {
    const m = MODELOS[modelo]!;
    if (!carregados.has(modelo)) {
      console.error(`carregando ${modelo}...`);
      carregados.set(modelo, await carregar(m));
    }
    const asr = carregados.get(modelo)!;
    console.error(`${idioma} ${modelo}: ${audios[idioma]!.length} frases`);
    for (const a of audios[idioma]!) {
      const analise = analisarFala(a.pcm);
      let texto = '';
      let ms = 0;
      if (!analise.semFala) {
        const r = await decodificar(asr, m, analise.aparado, idioma);
        ms = r.ms;
        texto = filtrarAlucinacao(r.texto, analise.duracaoMs / 1000, idioma);
      }
      const nota = analise.semFala
        ? 0
        : Math.round(scorePronunciation(a.ref, texto, { durationMs: analise.duracaoMs }).fluency);
      casos.push({
        idioma,
        modelo,
        snr: a.snr,
        ritmo: a.ritmo,
        ref: a.ref,
        texto,
        wer: wer(a.ref, texto).taxa,
        nota,
        semFala: analise.semFala,
        ms,
      });
    }
    // Alucinação: o modelo cru (sem VAD nem filtro) e o pipeline completo (VAD + filtro).
    let cru = 0;
    let pipe = 0;
    let passou = 0;
    for (const s of silencios) {
      const r = await decodificar(asr, m, s, idioma);
      if (temLetra(r.texto)) cru++;
      const an = analisarFala(s);
      if (!an.semFala) {
        passou++;
        const r2 = await decodificar(asr, m, an.aparado, idioma);
        if (temLetra(filtrarAlucinacao(r2.texto, an.duracaoMs / 1000, idioma))) pipe++;
      }
    }
    alucinacao.push({ idioma, modelo, cru, pipeline: pipe, n: silencios.length, passouNoVad: passou });
  }

  // ---------------------------------------------------------------- relatório
  const linhas: string[] = [];
  linhas.push(
    '| idioma | modelo | n | WER médio | WER mediana | WER p95 | nota média | semFala (VAD) | ms mediana | WER SNR25 | WER SNR15 | WER SNR10 |',
  );
  linhas.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const { idioma, modelo } of planos) {
    const c = casos.filter((x) => x.idioma === idioma && x.modelo === modelo);
    const w = c.map((x) => x.wer * 100);
    const porSnr = (s: number) => media(c.filter((x) => x.snr === s).map((x) => x.wer * 100)).toFixed(1);
    linhas.push(
      `| ${idioma} | ${modelo} | ${c.length} | ${media(w).toFixed(1)}% | ${mediana(w).toFixed(1)}% | ${p95(w).toFixed(1)}% | ${media(c.map((x) => x.nota)).toFixed(0)} | ${c.filter((x) => x.semFala).length} | ${mediana(c.filter((x) => !x.semFala).map((x) => x.ms)).toFixed(0)} | ${porSnr(25)}% | ${porSnr(15)}% | ${porSnr(10)}% |`,
    );
  }
  linhas.push('');
  linhas.push(
    '| idioma | modelo | trechos sem fala | alucinação do modelo cru | passaram no VAD | alucinação do pipeline (VAD + filtro) |',
  );
  linhas.push('| --- | --- | --- | --- | --- | --- |');
  for (const a of alucinacao)
    linhas.push(
      `| ${a.idioma} | ${a.modelo} | ${a.n} | ${a.cru} (${((a.cru / a.n) * 100).toFixed(1)}%) | ${a.passouNoVad} | ${a.pipeline} (${((a.pipeline / a.n) * 100).toFixed(1)}%) |`,
    );
  console.log(linhas.join('\n'));
  writeFileSync(path.join(PASTA, 'resultado.json'), JSON.stringify({ casos, alucinacao }, null, 1));
}

await main();
