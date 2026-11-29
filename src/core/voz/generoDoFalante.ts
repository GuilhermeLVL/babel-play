/**
 * O TOM DE QUEM FALA, ESTIMADO NO APARELHO — só uma DICA para a "voz parecida" do intérprete
 * (openspec `interprete-vozes-por-falante`, 3.1). Puro: recebe o PCM mono e devolve um rótulo; não grava, não envia, não
 * guarda o áudio. O rótulo vive na memória da sessão e some com ela.
 *
 * O MÉTODO. YIN (de Cheveigné e Kawahara, 2002): a diferença de cada quadro consigo mesmo deslocado (`tau`), normalizada
 * pela média acumulada; o primeiro vale abaixo do limiar é o período. O F0 de cada quadro com voz entra numa lista, e o
 * resultado é a MEDIANA (um quadro errado, de oitava, não puxa o resultado). Só vale com pelo menos 1,5 s de fala com voz.
 *
 * AS FAIXAS (a zona de sobreposição entre vozes graves de mulher e agudas de homem é real): abaixo de 155 Hz, grave
 * ("masculino"); acima de 185 Hz, aguda ("feminino"); entre os dois, INDETERMINADO. Indeterminado nunca decide a voz.
 * A palavra "gênero" aqui é do TOM da voz, não da pessoa: a tela nunca afirma o gênero de ninguém.
 */

export type FaixaDoTom = 'grave' | 'media' | 'aguda' | 'indeterminada';
export type GeneroEstimado = 'masculino' | 'feminino' | 'indeterminado';

export interface EstimativaDoFalante {
  /** Mediana do F0 dos quadros com voz, em Hz; `null` quando não houve fala com voz suficiente. */
  f0Hz: number | null;
  faixa: FaixaDoTom;
  genero: GeneroEstimado;
  /** 0 a 1: quanta fala com voz sustenta a estimativa (1 = 3 s ou mais). */
  confianca: number;
  /** Quadros com voz usados. */
  quadros: number;
}

/** Abaixo disto o tom é grave; acima de `LIMITE_AGUDO_HZ`, agudo; entre os dois, indeterminado. */
export const LIMITE_GRAVE_HZ = 155;
export const LIMITE_AGUDO_HZ = 185;
/** Fala com voz mínima para estimar (1,5 s) e a que dá confiança total (3 s). */
export const FALA_MINIMA_S = 1.5;
export const FALA_PLENA_S = 3;
/** Só os primeiros segundos da fala são analisados: custo fixo no fio principal. */
export const TETO_ANALISADO_S = 6;

const F0_MIN_HZ = 60;
const F0_MAX_HZ = 400;
const QUADRO_S = 0.04;
const PASSO_S = 0.02;
const LIMIAR_YIN = 0.15;
const ENERGIA_MINIMA = 0.008;

export const SEM_ESTIMATIVA: EstimativaDoFalante = {
  f0Hz: null,
  faixa: 'indeterminada',
  genero: 'indeterminado',
  confianca: 0,
  quadros: 0,
};

/** F0 (Hz) de um quadro pelo YIN, ou `null` se o quadro não tem voz (silêncio, ruído, sem vale claro). */
export function f0DoQuadro(pcm: Float32Array, inicio: number, tamanho: number, taxa: number): number | null {
  const tauMin = Math.floor(taxa / F0_MAX_HZ);
  const tauMax = Math.min(Math.ceil(taxa / F0_MIN_HZ), Math.floor(tamanho / 2));
  const janela = tamanho - tauMax;
  if (janela <= 0 || tauMax <= tauMin + 2) return null;
  let energia = 0;
  for (let i = 0; i < tamanho; i++) energia += pcm[inicio + i] * pcm[inicio + i];
  if (Math.sqrt(energia / tamanho) < ENERGIA_MINIMA) return null;
  const d = new Float32Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let soma = 0;
    for (let i = 0; i < janela; i++) {
      const x = pcm[inicio + i] - pcm[inicio + i + tau];
      soma += x * x;
    }
    d[tau] = soma;
  }
  /* A diferença normalizada pela média acumulada (CMND): tira o vale falso de `tau` pequeno. */
  const cmnd = new Float32Array(tauMax + 1);
  cmnd[0] = 1;
  let acumulado = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    acumulado += d[tau];
    cmnd[tau] = acumulado > 0 ? (d[tau] * tau) / acumulado : 1;
  }
  let achado = -1;
  for (let tau = tauMin; tau <= tauMax; tau++) {
    if (cmnd[tau] < LIMIAR_YIN) {
      while (tau + 1 <= tauMax && cmnd[tau + 1] < cmnd[tau]) tau++; // desce até o fundo do vale
      achado = tau;
      break;
    }
  }
  if (achado < 0) return null;
  /* Interpolação parabólica do fundo do vale: o F0 não cai só em múltiplos inteiros de amostra. */
  let tauFino = achado;
  if (achado > 1 && achado < tauMax) {
    const a = cmnd[achado - 1];
    const b = cmnd[achado];
    const c = cmnd[achado + 1];
    const den = a - 2 * b + c;
    if (den !== 0) tauFino = achado + (a - c) / (2 * den);
  }
  const f0 = taxa / tauFino;
  return f0 >= F0_MIN_HZ && f0 <= F0_MAX_HZ ? f0 : null;
}

const mediana = (xs: number[]): number => {
  const o = [...xs].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
};

/** A faixa e o rótulo do tom para um F0. */
export function faixaDoF0(f0Hz: number): { faixa: FaixaDoTom; genero: GeneroEstimado } {
  if (f0Hz < LIMITE_GRAVE_HZ) return { faixa: 'grave', genero: 'masculino' };
  if (f0Hz > LIMITE_AGUDO_HZ) return { faixa: 'aguda', genero: 'feminino' };
  return { faixa: 'media', genero: 'indeterminado' };
}

/** Reduz a taxa por média de blocos (fator inteiro) até o mais perto de 16 kHz; abaixo disso não mexe. */
function reduzirPara16k(pcm: Float32Array, taxa: number): { pcm: Float32Array; taxa: number } {
  const fator = Math.floor(taxa / 16000);
  if (fator <= 1) return { pcm, taxa };
  const saida = new Float32Array(Math.floor(pcm.length / fator));
  for (let i = 0; i < saida.length; i++) {
    let soma = 0;
    for (let k = 0; k < fator; k++) soma += pcm[i * fator + k];
    saida[i] = soma / fator;
  }
  return { pcm: saida, taxa: taxa / fator };
}

/** Estima o tom de quem falou no `pcm` (mono, `taxa` Hz). Sem fala com voz bastante, `SEM_ESTIMATIVA` com a confiança parcial. */
export function estimarFalante(pcmOriginal: Float32Array, taxaOriginal: number): EstimativaDoFalante {
  if (!pcmOriginal.length || !(taxaOriginal > 0)) return SEM_ESTIMATIVA;
  /* O custo do YIN cresce com o quadrado da taxa: acima de 16 kHz (microfone a 44,1/48 kHz) reduz por média de blocos. */
  const { pcm, taxa } = reduzirPara16k(pcmOriginal, taxaOriginal);
  const tamanho = Math.round(QUADRO_S * taxa);
  const passo = Math.round(PASSO_S * taxa);
  const fim = Math.min(pcm.length, Math.round(TETO_ANALISADO_S * taxa));
  const f0s: number[] = [];
  for (let i = 0; i + tamanho <= fim; i += passo) {
    const f0 = f0DoQuadro(pcm, i, tamanho, taxa);
    if (f0 !== null) f0s.push(f0);
  }
  const falaS = f0s.length * PASSO_S;
  const confianca = Math.min(1, falaS / FALA_PLENA_S);
  if (falaS < FALA_MINIMA_S) return { ...SEM_ESTIMATIVA, confianca, quadros: f0s.length };
  const f0Hz = mediana(f0s);
  return { f0Hz, ...faixaDoF0(f0Hz), confianca, quadros: f0s.length };
}
