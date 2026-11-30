/**
 * A SAÍDA PARA A CHAMADA (`interprete-conversa-virtual`, tarefa 3.1; chave `babel.interprete.virtualSaida`, desligada).
 * Toca o áudio da voz DO APP (PCM da voz natural) num `AudioContext` com `setSinkId` apontado para o microfone
 * virtual (VB-Cable, BlackHole): na chamada, a pessoa escolhe o lado "Output" do cabo como microfone. A voz nativa
 * do navegador (`speechSynthesis`) NÃO passa por aqui: ela não escolhe o dispositivo.
 *
 * Regra de ouro: qualquer falha volta a leitura para o aparelho sem travar a conversa. Por isso `tocar*` devolve
 * `false` quando NÃO tocou na saída escolhida (o chamador lê no aparelho), e o dispositivo escolhido que some da
 * lista (cabo desplugado) devolve o contexto para a saída padrão.
 *
 * Módulo de chunk sob demanda: quem o usa o importa só com a chave ligada.
 */

/** O pedaço do `AudioContext` que a saída usa (injetável nos testes). */
export interface ContextoDeSaida {
  readonly currentTime: number;
  readonly destination: AudioNode;
  setSinkId?: (id: string | { type: 'none' }) => Promise<void>;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
  createBuffer(canais: number, tamanho: number, taxa: number): AudioBuffer;
  createBufferSource(): AudioBufferSourceNode;
  decodeAudioData(bytes: ArrayBuffer): Promise<AudioBuffer>;
  resume(): Promise<void>;
  close(): Promise<void>;
}

export type MotivoDaQueda = 'sem-suporte' | 'falhou' | 'sumiu';

export interface SaidaParaChamada {
  /** O navegador deixa escolher a saída de um `AudioContext`? (Chrome e Edge; Safari e Firefox não.) */
  suportada(): boolean;
  /** O dispositivo em uso (`''` = a saída padrão do sistema). */
  dispositivo(): string;
  /** Aponta a saída para o dispositivo. `false` = não deu; fica na saída padrão (e `aoCair` é chamado). */
  escolher(deviceId: string): Promise<boolean>;
  /** Toca um tom curto no dispositivo escolhido (o teste do guia). `false` = não tocou na saída escolhida. */
  tocarTom(opcoes?: { hz?: number; ms?: number }): Promise<boolean>;
  /** Toca um áudio PCM mono. `false` = não tocou (o chamador lê no aparelho). */
  tocarPcm(pcm: Float32Array, taxa: number): Promise<boolean>;
  /** Toca um áudio codificado (mp3, wav, ogg). */
  tocarBytes(bytes: ArrayBuffer): Promise<boolean>;
  /** Corta o que está tocando na chamada agora (a pessoa calou a leitura). */
  parar(): void;
  /** A lista de saídas mudou: se o escolhido sumiu, volta à saída padrão. */
  aoMudarAsSaidas(idsPresentes: string[]): void;
  encerrar(): Promise<void>;
}

export interface DepsDaSaida {
  criarContexto?: () => ContextoDeSaida;
  aoCair?: (motivo: MotivoDaQueda) => void;
}

const contextoDoNavegador = (): ContextoDeSaida => new AudioContext() as unknown as ContextoDeSaida;

export function criarSaidaParaChamada(deps: DepsDaSaida = {}): SaidaParaChamada {
  const criar = deps.criarContexto ?? contextoDoNavegador;
  let ctx: ContextoDeSaida | null = null;
  let escolhido = '';
  let tocando: AudioBufferSourceNode | null = null;

  const contexto = (): ContextoDeSaida => (ctx ??= criar());
  const suportada = () => {
    try {
      return typeof contexto().setSinkId === 'function';
    } catch {
      return false;
    }
  };

  /** Falhou: tenta voltar à saída padrão, avisa e deixa o chamador ler no aparelho. */
  const cair = async (motivo: MotivoDaQueda): Promise<false> => {
    escolhido = '';
    try {
      await ctx?.setSinkId?.('');
    } catch {
      /* já estava sem saída boa: o chamador lê no aparelho */
    }
    deps.aoCair?.(motivo);
    return false;
  };

  const preparar = async (): Promise<ContextoDeSaida | null> => {
    if (!escolhido) return null; // sem dispositivo escolhido, não há "saída para a chamada"
    try {
      const c = contexto();
      await c.resume();
      return c;
    } catch {
      await cair('falhou');
      return null;
    }
  };

  const tocarBuffer = (c: ContextoDeSaida, buffer: AudioBuffer): Promise<boolean> =>
    new Promise((resolve) => {
      try {
        const fonte = c.createBufferSource();
        fonte.buffer = buffer;
        fonte.connect(c.destination);
        fonte.onended = () => {
          if (tocando === fonte) tocando = null;
          resolve(true);
        };
        tocando = fonte;
        fonte.start();
      } catch {
        void cair('falhou').then(resolve);
      }
    });

  return {
    suportada,
    dispositivo: () => escolhido,

    async escolher(deviceId) {
      if (!suportada()) return cair('sem-suporte');
      try {
        await contexto().setSinkId!(deviceId);
        escolhido = deviceId;
        return true;
      } catch {
        return cair('falhou');
      }
    },

    async tocarTom({ hz = 440, ms = 600 } = {}) {
      const c = await preparar();
      if (!c) return false;
      try {
        const osc = c.createOscillator();
        const ganho = c.createGain();
        const t0 = c.currentTime;
        osc.frequency.value = hz;
        // Entra e sai suave: um corte seco estala no microfone da chamada.
        ganho.gain.setValueAtTime(0, t0);
        ganho.gain.linearRampToValueAtTime(0.3, t0 + 0.03);
        ganho.gain.setValueAtTime(0.3, t0 + ms / 1000 - 0.05);
        ganho.gain.linearRampToValueAtTime(0, t0 + ms / 1000);
        osc.connect(ganho).connect(c.destination);
        return await new Promise<boolean>((resolve) => {
          osc.onended = () => resolve(true);
          osc.start(t0);
          osc.stop(t0 + ms / 1000);
        });
      } catch {
        return cair('falhou');
      }
    },

    async tocarPcm(pcm, taxa) {
      const c = await preparar();
      if (!c) return false;
      try {
        const buffer = c.createBuffer(1, pcm.length, taxa);
        buffer.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
        return await tocarBuffer(c, buffer);
      } catch {
        return cair('falhou');
      }
    },

    async tocarBytes(bytes) {
      const c = await preparar();
      if (!c) return false;
      try {
        return await tocarBuffer(c, await c.decodeAudioData(bytes));
      } catch {
        return cair('falhou');
      }
    },

    parar() {
      try {
        tocando?.stop();
      } catch {
        /* já tinha acabado */
      }
      tocando = null;
    },

    aoMudarAsSaidas(idsPresentes) {
      if (escolhido && !idsPresentes.includes(escolhido)) void cair('sumiu');
    },

    async encerrar() {
      const c = ctx;
      ctx = null;
      escolhido = '';
      try {
        await c?.close();
      } catch {
        /* já fechado */
      }
    },
  };
}
