/**
 * DUCKING DO ORIGINAL E PAUSA DE "ELES" DURANTE A LEITURA (`interprete-conversa-virtual`, tarefa 1.5).
 * Puros e injetáveis: nenhum dos dois toca em `AudioContext` ou VAD sozinho, quem os usa passa o que mexe.
 *
 *  - `criarDuckingDoOriginal`: com a captura de ABA (original tocado por um `GainNode` do app), o volume cai quando
 *    a tradução começa a ser lida e volta ao fim. Leituras sobrepostas contam: só volta quando a última acaba.
 *  - `criarPausaDeEles`: captura de SISTEMA sem `restrictOwnAudio`: a escuta de "Eles" pausa durante a leitura e a
 *    cauda de eco, e retoma depois (o buffer do VAD guardado é processado na retomada, no limite de 12 s de sempre).
 *
 * A fiação com a captura real depende do spike [R] (`interprete-conversa-virtual`, 2.1): hoje o original toca
 * nativamente e o anti-eco é o de sempre (a fala que começa durante a voz é pulada).
 */

/** O pedaço de um `GainNode` que o ducking usa. */
export interface GanhoDoOriginal {
  gain: {
    value: number;
    setTargetAtTime?: (alvo: number, quando: number, constante: number) => unknown;
  };
}

export interface OpcoesDoDucking {
  ganho: GanhoDoOriginal;
  /** O volume (0–1) durante a leitura. Padrão 0,15: ainda se ouve que há conversa, sem cobrir a tradução. */
  nivelAbaixado?: number;
  /** O relógio do `AudioContext`, para a rampa suave. Sem ele, o volume muda de uma vez. */
  agora?: () => number;
}

export interface DuckingDoOriginal {
  aoComecarALeitura(): void;
  aoTerminarALeitura(): void;
  /** Encerra a conversa: volta ao volume de antes, qualquer que seja o estado. */
  parar(): void;
  abaixado(): boolean;
}

const CONSTANTE_DA_RAMPA_S = 0.05;

export function criarDuckingDoOriginal({ ganho, nivelAbaixado = 0.15, agora }: OpcoesDoDucking): DuckingDoOriginal {
  let leituras = 0;
  let volumeDeAntes = ganho.gain.value;

  const ir = (alvo: number) => {
    if (ganho.gain.setTargetAtTime && agora) ganho.gain.setTargetAtTime(alvo, agora(), CONSTANTE_DA_RAMPA_S);
    else ganho.gain.value = alvo;
  };

  return {
    aoComecarALeitura() {
      if (leituras++ > 0) return;
      volumeDeAntes = ganho.gain.value;
      ir(Math.min(nivelAbaixado, volumeDeAntes));
    },
    aoTerminarALeitura() {
      if (leituras === 0) return;
      if (--leituras === 0) ir(volumeDeAntes);
    },
    parar() {
      if (leituras > 0) ir(volumeDeAntes);
      leituras = 0;
    },
    abaixado: () => leituras > 0,
  };
}

export interface OpcoesDaPausaDeEles {
  pausar: () => void;
  retomar: () => void;
  /** `restrictOwnAudio` ativo no trilho: o navegador já tira o áudio do app, sem laço, então não há o que pausar. */
  semLaco: () => boolean;
  /** A cauda de eco depois da voz (ms). Padrão 800, como o guarda da fala. */
  caudaMs?: number;
  agendar?: (fn: () => void, ms: number) => unknown;
  cancelar?: (id: unknown) => void;
}

export interface PausaDeEles {
  aoComecarALeitura(): void;
  aoTerminarALeitura(): void;
  parar(): void;
  pausada(): boolean;
}

export function criarPausaDeEles({
  pausar,
  retomar,
  semLaco,
  caudaMs = 800,
  agendar = (fn, ms) => setTimeout(fn, ms),
  cancelar = (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
}: OpcoesDaPausaDeEles): PausaDeEles {
  let leituras = 0;
  let pausada = false;
  let espera: unknown = null;

  const limparEspera = () => {
    if (espera !== null) cancelar(espera);
    espera = null;
  };
  const retomarAgora = () => {
    espera = null;
    if (!pausada) return;
    pausada = false;
    retomar();
  };

  return {
    aoComecarALeitura() {
      if (semLaco()) return;
      leituras++;
      limparEspera(); // uma leitura nova antes de a cauda acabar mantém a pausa
      if (!pausada) {
        pausada = true;
        pausar();
      }
    },
    aoTerminarALeitura() {
      if (leituras === 0) return;
      if (--leituras === 0 && pausada) espera = agendar(retomarAgora, caudaMs);
    },
    parar() {
      limparEspera();
      leituras = 0;
      if (pausada) {
        pausada = false;
        retomar();
      }
    },
    pausada: () => pausada,
  };
}
