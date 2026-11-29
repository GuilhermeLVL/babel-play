/**
 * O PROVEDOR DO NÍVEL "AO VIVO" (fala→fala simultânea), ABSTRAÍDO (openspec `interprete-ao-vivo`, 2.1). Puro: nenhum
 * WebSocket, nenhuma chave, nenhum provedor real aqui. A interface é a fronteira: o produto fala com `ProvedorAoVivo`,
 * e o provedor de verdade (Gemini Live Translate, Hibiki, Seamless) só entra DEPOIS de o spike de medição passar o portão
 * e de o dono aprovar a chave e o custo (decisão de 02/10/2026). Hoje o único provedor é o de ENSAIO (`provedorDeEnsaio`):
 * simulado, de graça, sem rede.
 *
 * AS REGRAS DO DESENHO (design.md, decisões 3 a 7):
 *   · UM idioma de destino por sessão, então a conversa abre DUAS sessões, uma por sentido (`configsDasSessoes`);
 *   · `echoTargetLanguage: false` (quem já fala o idioma de destino não é repetido) e transcrição de entrada e de saída
 *     ligadas (alimentam o histórico e a exportação sem custo de reconhecimento a mais);
 *   · a versão do modelo é FIXADA na configuração (um modelo em prévia muda; o teste de contrato pega);
 *   · o que não é coberto cai para a cascata ("Precisão"), e a cascata nunca sai do ar.
 */

/** O sentido de uma sessão: o que EU falo para o outro, ou o que o OUTRO fala para mim. */
export type SentidoDaSessao = 'meu-para-outro' | 'outro-para-meu';

/** Por que o "Ao vivo" cai para a cascata ("Precisão"). */
export type MotivoDaQueda = 'rede' | 'credito' | 'cobertura' | 'latencia' | 'teto' | 'provedor';

export interface ConfigDaSessaoAoVivo {
  sentido: SentidoDaSessao;
  /** O idioma de quem fala (ISO-639-1). */
  origem: string;
  /** O idioma de destino (ISO-639-1): um só por sessão. */
  destino: string;
  /** Repetir o que já está no idioma de destino? Sempre `false`. */
  ecoDoDestino: false;
  /** Pedir a transcrição de entrada e a de saída? Sempre `true`. */
  transcricaoDeEntrada: true;
  transcricaoDeSaida: true;
  /** A versão do modelo, fixada (sem versão flutuante). */
  modelo: string;
}

/** O que a sessão avisa. `ms` é o relógio do áudio da sessão (0 = começo do envio). */
export type EventoAoVivo =
  | { tipo: 'entrada'; texto: string; final: boolean; ms: number }
  | { tipo: 'saida'; texto: string; final: boolean; ms: number }
  | { tipo: 'audio'; bytes: number; ms: number }
  /** A fala traduzida terminou de ser dita. `atrasoMs` = do fim da fala original ao fim da tradução (End Offset). */
  | { tipo: 'fim-da-fala'; ms: number; atrasoMs: number }
  | { tipo: 'erro'; motivo: MotivoDaQueda };

export interface SessaoAoVivo {
  /** Entrega um pedaço do microfone. O provedor lê e descarta: nada é guardado. */
  enviarAudio(pcm: Float32Array, taxa: number): void;
  aoEvento(cb: (e: EventoAoVivo) => void): () => void;
  fechar(): void;
}

export interface ProvedorAoVivo {
  readonly id: string;
  /** Gasta dinheiro? O de ensaio nunca. */
  readonly pago: boolean;
  /** O provedor cobre este par, neste sentido? Sem cobertura, o "Ao vivo" nem abre. */
  cobre(origem: string, destino: string): boolean;
  abrir(config: ConfigDaSessaoAoVivo): SessaoAoVivo;
}

/** Os pares do produto no portão (d): pt, en, es e zh, nos dois sentidos. */
export const IDIOMAS_DO_PORTAO = ['pt', 'en', 'es', 'zh'] as const;
export const PARES_DO_PORTAO: ReadonlyArray<readonly [string, string]> = [
  ['pt', 'en'],
  ['pt', 'es'],
  ['pt', 'zh'],
  ['en', 'zh'],
].flatMap(([a, b]) => [[a, b] as const, [b, a] as const]);

const baseDe = (idioma: string): string => idioma.toLowerCase().split(/[-_]/)[0];

/** As duas sessões da conversa: uma por sentido, cada uma com UM idioma de destino. */
export function configsDasSessoes(
  idiomas: { meu: string; outro: string },
  modelo: string,
): [ConfigDaSessaoAoVivo, ConfigDaSessaoAoVivo] {
  const meu = baseDe(idiomas.meu);
  const outro = baseDe(idiomas.outro);
  const base = { ecoDoDestino: false, transcricaoDeEntrada: true, transcricaoDeSaida: true, modelo } as const;
  return [
    { sentido: 'meu-para-outro', origem: meu, destino: outro, ...base },
    { sentido: 'outro-para-meu', origem: outro, destino: meu, ...base },
  ];
}

/** Quanto custa uma hora de "Ao vivo" (referência da memória de planos; o número final só vem do custo MEDIDO). */
export const CUSTO_POR_HORA_DE_REFERENCIA_USD = 0.12;
