/**
 * A LEGENDA QUE NÃO ESPERA O SILÊNCIO (flag `legenda_antecipada`, openspec do mesmo nome).
 *
 * O VAD só fecha a fala depois de 800 ms de silêncio: baixar isso parte a frase a cada respiração e piora a transcrição (bancada de 2026-09). Mas o
 * decode do final já começava antes, e o texto pronto ficava guardado até os 800 ms. Aqui ele vai à tela assim que existe, traduzido: se a pessoa
 * voltar a falar, vira só mais um parcial; se não, o final é ele mesmo, sem trocar nada.
 *
 * O quanto antes depende do APARELHO, medido nele: decode rápido pode tentar a cada respiro; decode lento gastaria o que falta para o final.
 * Puro.
 */

/** Até aqui (ms, mediana recente) o decode cabe entre um respiro e outro. */
const RAPIDO_MS = 600;
/** Quanto do tempo de fala o decode dos parciais pode ocupar: mais onde há núcleo sobrando. */
const OCUPACAO = 0.12;
const OCUPACAO_COM_FOLGA = 0.25;

/** Silêncio a partir do qual vale transcrever o final. Os quadros do VAD têm 96 ms: 288 = 3 quadros, 384 = 4. */
export function silencioParaAntecipar(decodeMs: number | null): number {
  return decodeMs !== null && decodeMs <= RAPIDO_MS ? 300 : 450;
}

export interface RitmoDosParciais {
  intervaloMs: number;
  porFala: number;
}

/**
 * De quanto em quanto tempo o texto cresce DURANTE a fala. O parcial re-transcreve a fala desde o começo, então o espaço entre eles é o que segura
 * o uso do computador: o decode ocupa no máximo 12% do tempo (25% com 8 núcleos ou mais). Sem medida ainda, ou lento, vale o ritmo de sempre
 * (2 s, 3 por fala).
 */
export function ritmoDosParciais(
  decodeMs: number | null,
  nucleos: number,
  deSempre: RitmoDosParciais,
): RitmoDosParciais {
  if (decodeMs === null || decodeMs > RAPIDO_MS) return deSempre;
  const ocupacao = nucleos >= 8 ? OCUPACAO_COM_FOLGA : OCUPACAO;
  const intervaloMs = Math.max(900, Math.min(deSempre.intervaloMs, Math.round(decodeMs / ocupacao)));
  return { intervaloMs, porFala: Math.max(deSempre.porFala, Math.ceil(6000 / intervaloMs)) };
}

/** Uma respiração curta (2 quadros de 96 ms): o bastante para não cortar no meio de uma palavra. */
const RESPIRO_MS = 190;
/** Sem respiro nenhum, a fala corre até aqui além do teto antes do corte. */
const FOLGA_DO_CORTE = 1.6;

/**
 * A FALA SEM PAUSA PASSOU DO TETO: corta agora? O corte cego partia a frase no meio da palavra ("beginning to get ve|ry tired"), e cada pedaço era
 * transcrito e traduzido sozinho. Na respiração, ele espera o próximo respiro, até um limite; o texto da fala segue crescendo na tela enquanto isso.
 */
export function deveCortar(e: {
  decorridoMs: number;
  tetoMs: number;
  silencioMs: number;
  naRespiracao: boolean;
}): boolean {
  if (e.decorridoMs < e.tetoMs) return false;
  return !e.naRespiracao || e.silencioMs >= RESPIRO_MS || e.decorridoMs >= e.tetoMs * FOLGA_DO_CORTE;
}

/** A mediana das últimas medidas (o decode varia com o tamanho da fala; uma medida só enganaria). */
export function criarMedidaRecente(quantas = 7): { registrar(ms: number): void; mediana(): number | null } {
  const v: number[] = [];
  return {
    registrar(ms) {
      if (!Number.isFinite(ms) || ms < 0) return;
      v.push(ms);
      if (v.length > quantas) v.shift();
    },
    mediana: () => (v.length < 2 ? null : [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]),
  };
}
