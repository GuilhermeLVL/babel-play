/**
 * Interfaces de capacidade do AI Gateway (camada de navegador). Podem referenciar
 * tipos web (AbortSignal, MediaStream) — por isso vivem aqui e NÃO no núcleo puro.
 * Cada adapter implementa uma destas para um backend concreto.
 */
import type { AdapterCost, AdapterRuntime, ChatMessage, ChatResult } from '@core';

/** Metadados comuns a todo adapter: onde roda e quanto custa. */
export interface AdapterMeta {
  readonly id: string;
  readonly runtime: AdapterRuntime;
  readonly cost: AdapterCost;
  readonly label: string;
}

// ───────────────────────────── Tradução (MT) ─────────────────────────────

/** Opções de uma tradução. `falada`/`contexto` só importam ao motor de LLM (tradução comunicativa). */
export interface MtOptions {
  signal?: AbortSignal;
  /** O texto é FALA espontânea (transcrição do microfone), não texto escrito. */
  falada?: boolean;
  /**
   * Tentar o Tradutor IA do SERVIDOR antes da cascata local, mesmo para texto escrito (áudio do
   * sistema). Ligado para plano com `managedCloudLlm`; o prompt continua o de texto fiel.
   */
  nuvemPrimeiro?: boolean;
  /**
   * A política de rota valendo (flag `rota_inteligente`) decidiu que a nuvem NÃO vai primeiro para esta pessoa: nem a fala do
   * microfone (`falada`) abre pelo Tradutor IA. A cascata local segue e a nuvem fica de último recurso. Só RESTRINGE a nuvem.
   */
  semNuvemPrimeiro?: boolean;
  /** Últimas falas da conversa, para pronome/tempo/referente. */
  contexto?: ReadonlyArray<string>;
  /**
   * LEGENDA PRONTA: o texto é uma linha de legenda que o vídeo já traz (faixa importada ou legenda do conteúdo), não uma fala
   * captada. O servidor a traduz como texto no nível rápida, fora da franquia, com teto próprio (`legendas_prontas_na_nuvem`).
   * É um PEDIDO: só vale para a conta Grátis com a flag ligada, e nunca com `falada`.
   */
  legendaPronta?: boolean;
  /**
   * Tradução de um PARCIAL da legenda ao vivo: descartável. O tradutor local a põe atrás das
   * traduções de final e a interrompe (`ChamadaCancelada`) quando um final chega.
   */
  parcial?: boolean;
  /**
   * Porta de qualidade do FINAL (harness §5): se a tradução LOCAL parecer ruim, este trecho sobe ao
   * Tradutor IA do servidor (com consentimento). Ligado só para quem tem direito à nuvem.
   */
  escalarSeRuim?: boolean;
  /**
   * SÓ NO APARELHO (modo leve do Ao vivo, openspec `economia-de-uso` 2.6): nenhum motor que mande o texto a terceiro (servidor,
   * MyMemory, BYOK) entra na cadeia, e a nuvem nem é tentada. Sem motor local pronto, a tradução falha como qualquer par sem rota.
   */
  soAparelho?: boolean;
}

export interface MtResult {
  text: string;
  detectedSourceLang?: string;
  engine: string;
  /** Tradução de qualidade não garantida (último recurso público): a UI marca com "≈". */
  approximate?: boolean;
}

export interface TranslationProvider extends AdapterMeta {
  supports(src: string | null, tgt: string): boolean;
  translate(text: string, src: string | null, tgt: string, opts?: MtOptions): Promise<MtResult>;
  /** Aquece o modelo desta direção em background (no-op para adapters de rede/nativos). */
  preload?(
    src: string,
    tgt: string,
    onProgress?: (progress: number, label?: string, bytes?: { loaded: number; total: number }) => void,
  ): void;
  /** Motor LOCAL que carrega modelo: avisa quando um fica pronto (o gateway fecha o disjuntor dele). */
  aoFicarPronto?(fn: (modelo: string) => void): () => void;
  /** Motor LOCAL: o par está carregando (fora da cascata AGORA, mas vai voltar) — pacote do navegador baixando. */
  carregando?(src: string, tgt: string): boolean;
  /** Motor LOCAL: avisa quando um modelo NÃO carrega neste aparelho (WASM, memória) — não vai ficar pronto. */
  aoFalharCarga?(fn: (modelo: string) => void): () => void;
}

// ───────────────────────────────── LLM ─────────────────────────────────

export interface LlmOptions {
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
}

export interface LlmProvider extends AdapterMeta {
  chat(system: string, messages: ChatMessage[], opts?: LlmOptions): Promise<ChatResult>;
  chatStream(
    system: string,
    messages: ChatMessage[],
    onDelta: (delta: string) => void,
    opts?: LlmOptions,
  ): Promise<ChatResult>;
}

// ───────────────────────────────── STT ─────────────────────────────────

export interface SttFinal {
  text: string;
  language?: string;
  /**
   * Probabilidade do `language` detectado pelo áudio (0..1), quando o motor a conhece (Whisper local
   * no "Detectar"). Ausente = o motor não informa (nuvem) — não é "confiança baixa".
   */
  confiancaDoIdioma?: number;
  /**
   * O idioma MEDIDO no áudio quando a dica foi dada e o chamador pediu a conferência (`conferirIdioma`). À parte do
   * `language` (que segue sendo "o que o motor identificou sem dica"): a fala foi transcrita na dica, e isto só diz
   * se ela parecia mesmo daquele idioma. Ausente = não conferido (trecho curto, motor que não mede).
   */
  idiomaConferido?: { idioma: string; confianca: number };
  confidence?: number;
  /**
   * Tempo de DECODE no motor, em ms, SEM a espera na fila (o Parakeet mede no worker). Ausente = o motor
   * não informa. É o sinal `lento` do áudio difícil (`core/rota/audioDificil.ts`).
   */
  decodeMs?: number;
  /** Adapter que de fato transcreveu (preenchido pelo wrapper do gateway) — procedência honesta. */
  engine?: string;
  /**
   * O motor OUVIU texto e o filtro de alucinação (`alucinacao.ts`) o esvaziou. Só para a telemetria
   * contar descartes: `text` já vem vazio, e quem exibe não precisa olhar isto.
   */
  alucinacaoDescartada?: boolean;
}

/** Sessão de transcrição ao vivo (chame `stop()` para encerrar). */
export interface SttSession {
  stop(): void;
}

export interface SttCallbacks {
  onPartial(text: string): void;
  onFinal(result: SttFinal): void;
  onError?(error: Error): void;
}

// ─────────────────────── STT streaming (áudio contínuo) ───────────────────────

/**
 * Sessão de STT com STREAMING: você alimenta PCM continuamente (`feed`) e o provedor
 * emite `onPartial` (texto que refina) e `onFinal` por endpoint. É o contrato que faz
 * o áudio do sistema parecer "tempo real como o microfone".
 *
 * Duas implementações sob o MESMO contrato:
 *  - **Whisper local** (grátis/offline): partials via re-decode do buffer, com idle-gating.
 *  - **Nuvem WebSocket** (Deepgram/AssemblyAI/Gladia — futuro): partials token-a-token reais.
 */
export interface StreamingSttSession {
  /** Alimenta um trecho de PCM (Float32 mono @ sampleRate). */
  feed(pcm: Float32Array, sampleRate: number): void;
  /** Encerra a sessão e resolve após o último `onFinal`. */
  end(): Promise<void>;
}

export interface StreamingSttOptions {
  languageHint?: string;
  onPartial(text: string): void;
  onFinal(result: SttFinal): void;
  onError?(error: Error): void;
}

/**
 * O motor de STT local trocou SOZINHO por um mais modesto (a GPU não serviu). A tela avisa: a
 * legenda continua, mais lenta ou menos precisa, e a pessoa precisa saber por quê.
 */
export interface AvisoDeDegradacaoDoStt {
  /**
   * 'sem-gpu': não há adaptador / a sessão WebGPU não abriu; 'gpu-travada': watchdog; 'falha-gpu': caiu em uso;
   * 'modelo-corrompido': a sessão não abriu nem depois de apagar o cache e baixar de novo (`cacheDePesos.ts`),
   * e o motor seguiu com o modelo menor, no mesmo backend.
   */
  motivo: 'sem-gpu' | 'gpu-travada' | 'falha-gpu' | 'modelo-corrompido';
  modeloAntes: string;
  modelo: string;
  device: 'wasm' | 'webgpu';
  detalhe: string;
}

export interface SttProvider extends AdapterMeta {
  /** Feature-detection (WebGPU, Web Speech, alcance de localhost…). */
  isAvailable(): boolean;
  /** Consome o microfone e emite partials/finais (ex.: Web Speech). */
  supportsLiveMic: boolean;
  /** Transcreve um enunciado já capturado (ex.: aba via getDisplayMedia → Whisper/Groq). */
  supportsBlob: boolean;
  startLive?(lang: string, cb: SttCallbacks): SttSession;
  transcribeBlob?(audio: Blob, opts?: { languageHint?: string }): Promise<SttFinal>;
  /**
   * Transcreve um enunciado PCM (Float32 mono @ sampleRate, tipicamente 16 kHz) —
   * o caminho VAD→Whisper/Groq para áudio do sistema/aba. Espelha o whisper-server
   * do desktop, mas web-nativo.
   */
  transcribePcm?(
    pcm: Float32Array,
    sampleRate: number,
    opts?: {
      languageHint?: string;
      signal?: AbortSignal;
      onUpdate?: (text: string) => void;
      /** Contexto (última final da mesma fonte, mesmo idioma). Só a nuvem usa; ver `promptDeStt.ts`. */
      prompt?: string;
      /** Idioma para o qual a fala será traduzida: a nuvem do site devolve a tradução junto. */
      traduzirPara?: string;
      /**
       * CONFERIR O IDIOMA mesmo com a dica (o turno por toque do Intérprete, conversa-de-verdade 3.1): o motor mede o
       * idioma do áudio e devolve em `idiomaConferido`, sem deixar de transcrever na dica. Quem não sabe medir ignora.
       */
      conferirIdioma?: boolean;
    },
  ): Promise<SttFinal>;
  /**
   * `true` enquanto há transcrição em andamento (worker ocupado). Usado para o
   * idle-gating dos partials: um parcial best-effort nunca deve enfileirar atrás de
   * outro trabalho — é isso que impede o backlog crescente em áudio denso.
   */
  readonly busy?: boolean;
  /** Profundidade atual da fila de decode (enunciados pendentes) — para métrica. */
  readonly queueDepth?: number;
  /**
   * Transcreve um PARTIAL apenas se o adapter estiver ocioso; resolve `null` quando
   * ocupado (o parcial é descartado em vez de enfileirar). Base do "rolling partial".
   */
  transcribeIfIdle?(
    pcm: Float32Array,
    sampleRate: number,
    opts?: {
      languageHint?: string;
      /** Texto do decode em curso (token a token, cumulativo). Só com `parciais_vivos`; sem ele, nada é pedido ao worker. */
      onUpdate?: (text: string) => void;
    },
  ): Promise<SttFinal | null>;
  /** Suporta STREAMING contínuo real (nuvem WebSocket)? Whisper local aproxima via partials. */
  supportsStreaming?: boolean;
  /** Abre uma sessão de streaming (contrato para plugar STT de nuvem — futuro). */
  startStream?(opts: StreamingSttOptions): StreamingSttSession;
  /**
   * Pré-carrega o modelo (ex.: Whisper WebGPU), reportando progresso 0..1. No-op para
   * adapters sem download (Web Speech, proxy de nuvem). Resolve quando pronto p/ transcrever.
   */
  preload?(
    onProgress?: (progress: number, label?: string, bytes?: { loaded: number; total: number }) => void,
    opts?: { aoDegradar?: (aviso: AvisoDeDegradacaoDoStt) => void },
  ): Promise<void>;
}
