/**
 * O PIPELINE DE FALA da captura ao vivo: VAD → STT → diarização → emissão das falas na tela,
 * mais a preparação dos modelos locais (Whisper + opus-mt) que o alimenta.
 *
 * Saiu de `views/LiveCapture.tsx` sem mudar comportamento: a fábrica é chamada a cada render,
 * como as closures que substituiu, e tudo que vem da tela (refs, setters, gateway, o par de
 * idiomas do render corrente) entra por PARÂMETRO explícito — nada de contexto novo.
 */
import { avaliarTrechoStt, razaoDeCompressaoAproximada } from '@core/harness/portasDeQualidade';
import type { Dispatch, RefObject, SetStateAction } from 'react';

import type { ModelPrepState } from '../../components/ModelPrepPanel';
import { criarMedidaRecente, ritmoDosParciais, silencioParaAntecipar } from '../../core/legendas/antecipacao';
import { criarMedidorDeParcial, decidirParcial } from '../../core/legendas/cadenciaDoParcial';
import { criarLimitadorDeParcial, type LimitadorDeParcial } from '../../core/legendas/limitadorDeParcial';
import { avancar, type EstadoLocalAgreement, novoLocalAgreement, visualizar } from '../../core/legendas/localAgreement';
import { tokenizar } from '../../core/legendas/medidasDeParcial';
import {
  CHAVE_DA_MASCARA_DE_PARCIAIS,
  CHAVE_DO_MODO_DE_PARCIAIS,
  lerMascaraDeParciais,
  lerModoDeParciais,
  pintaTokens,
  vistaDoDecode,
  vistaDoToken,
} from '../../core/legendas/modoDeParciais';
import {
  aparelhoPedeAlivio,
  gpuRealDaRota,
  type MotivoDaOfertaDeAlivio,
  type SinaisDoAparelhoParaAlivio,
} from '../../core/nuvemDeAlivio';
import {
  FLAG_LEGENDA_ANTECIPADA,
  FLAG_PARCIAIS_PARAKEET,
  FLAG_PARCIAIS_VIVOS,
  FLAG_STT_NUVEM_NORMALIZAR,
  FLAG_TRADUCAO_INCREMENTAL,
} from '../../core/planos';
import {
  avaliarFalaLocal,
  continuarAudioDificil,
  type EstadoDoAudioDificil,
  estadoInicialDoAudioDificil,
  FLAG_STT_APARELHO_PRIMEIRO,
  registrarFalaLocal,
  registrarFalaNaNuvem,
  registrarPausaDaNuvem,
} from '../../core/rota/audioDificil';
import { inglesNuvemVenceAparelho } from '../../core/rota/medicoesDeStt';
import type { DecisaoDeRota } from '../../core/rota/politicaDeRota';
import { getActiveProfile, getProviderMode } from '../../gateway/activeProfile';
import { temAdaptadorWebGpu } from '../../gateway/adaptadorWebGpu';
import { ID_DO_PARAKEET, parakeetAceita } from '../../gateway/adapters/parakeetModelo';
import type { AvisoDeDegradacaoDoStt, SttFinal } from '../../gateway/capabilities';
import { capMetrics, type CapSource } from '../../gateway/capture/captureMetrics';
import type { EspeculacaoDoFinal } from '../../gateway/capture/systemAudio';
import { aoFalharANuvemDoStt, aoResponderANuvemDoStt } from '../../gateway/falhaDaNuvemDoStt';
import { marcar, marcarParcial } from '../../gateway/marcasDeDesempenho';
import { areModelsCached, expectedModelIds } from '../../gateway/modelCache';
import { temCopiaNoAparelho } from '../../gateway/modelManifest';
import { entradaDoParakeet, gravarModeloFixo, lerModeloFixo } from '../../gateway/modeloFixo';
import { definirNormalizacaoDoStt } from '../../gateway/normalizacaoDoStt';
import type { ContextoDoStt } from '../../gateway/promptDeStt';
import {
  getSttQuality,
  nomeLegivelDoModelo,
  outroBackend,
  parakeetProntoNaRota,
  routeStt,
  type SttRouteInput,
  WHISPER_MODELS,
} from '../../gateway/sttRouter';
import { consentiuReconhecimentoDoNavegador, rapidoDoMicPermitido } from '../consentimentoDeNuvem';
import { DominantLangTracker } from '../convoLang';
import { dispositivoDaRota, medirPerfilDoDispositivo, perfilDoDispositivo } from '../dispositivo/perfil';
import { MedidorDeVazao } from '../dispositivo/vazao';
import { edicaoEstatica } from '../edicaoEstatica';
import { getEntitlements } from '../entitlements';
import { consentiuNuvemNaFala, soNoAparelho } from '../escolhaDoProcessamento';
import { contarFalha, contarFalhaDoErro } from '../falhas/contadorDeFalhas';
import { flagLigada } from '../flags';
import { t } from '../i18n';
import { detectLanguage } from '../langDetect';
import { baseLang, langLabel } from '../languages';
import { alivioAceito } from '../nuvemDeAlivio/estado';
import { nuvemDoQuestAtiva, nuvemDoQuestExiste } from '../nuvemDoQuest';
import { creditosAbremANuvem } from '../nuvemPorCreditos';
import { PerfilAdaptativoDeIdioma, pesoDaDeteccao } from '../perfilDeIdioma';
import { perfilProtegido } from '../protecaoDoMenor';
import { SpeakerClusterer } from '../speakerCluster';
import { embedUtterance } from '../speakerId';
import { isTtsActive } from '../tts';
import { classificarVazamento, type Intervalo } from '../vazamento';
import { setterNoQuadro } from './agendarNoQuadro';
import { guardarAudioDaFala } from './audioDasFalas';
import {
  aplicarPoliticaNaRota,
  comPoliticaValendo,
  conferirRotaDoStt,
  type EntradaDaConferencia,
  montarPedidoDeRota,
  prepararSombraDoRoteador,
  rotaInteligenteLigada,
} from './conferenciaDaRota';
import { converterEscritaChinesa, escritaDoIdioma, prepararEscritaChinesa } from './escritaChinesa';
import { CADENCIA_DE_GRAVACAO, gravadorDeHipoteses } from './gravadorDeHipoteses';
import { idiomaForaDoPar } from './idiomaForaDoPar';
import { decidirNaVirtual, ESTADO_DA_VIRTUAL, type EstadoDaVirtual } from './idiomasDaConversaVirtual';
import { idiomasDoModelo } from './idiomasDoModelo';
import { direcaoDoLado as direcaoDeUmLado } from './interprete';
import type { PistasDoIdioma } from './interpreteAutomatico';
import { umModeloDeCadaVez } from './memoriaDosModelos';
import { disponibilidadeDaSondaParaIdioma, escolherMotorDoMic, webSpeechBipaAoReligar } from './motorDoMicrofone';
import { criarCorretorDeNomes } from './nomesDaSessao';
import { oferecerNoFimDaEscada } from './ofertaDoFimDaEscada';
import { nuvemDoSttDisponivel } from './ofertaDoPreciso';
import { preparoConcluido, semPacotePendente } from './pacotesNativos';
import { criarTradutorDeParciais, type TradutorDeParciais } from './parcialEstavel';
import { escreverParcialVivo, limparParcialVivo } from './parcialVivo';
import { type EfeitosDoRegulador, escadaDeModelos, type ReguladorDaCaptura } from './reguladorDaCaptura';
import {
  type EstadoDoParakeetDeReserva,
  parakeetDeReservaNaFalha,
  parakeetDeReservaNaResposta,
  planoDaReservaLocal,
} from './reservaLocal';
import { previstosDoSelo } from './seloDaFala';
import { vetarSeCaiuComOModelo } from './sentinelaDoModelo';
import type { AlimentadorDaSombra } from './sombraDaRota';
import { chaveLigada } from './testesDoInterprete';
import { semRedeAgora, testeSemInternetAtivo } from './testeSemInternet';
import {
  type CaptureScenario,
  clog,
  type DirecaoDaFala,
  type FimDaFala,
  formatTime,
  type GatewayDaCaptura,
  type LadoDoInterprete,
  type SpeakerProfile,
  type SpeechSegment,
  wordsFromText,
} from './tiposDaFala';
import { ehTraducaoParcial, marcadorDeTraducao, type OpcoesDeTraducao, origemDaFala } from './traducaoDaFala';
import { type DecisaoDoMotorDoSistema, resolverMotorDoSistema } from './webSpeechDoSistema';

/** Um preparo NOVO (Whisper/opus-mt) não apaga as linhas dos pacotes do navegador que já baixam. */
const manterPacotes = (s: ModelPrepState | null): Pick<ModelPrepState, 'nativos'> =>
  s?.nativos ? { nativos: s.nativos } : {};

/**
 * Marca, no mapa do último texto parcial, que a fala FECHOU e o final já foi pedido. Não é texto que
 * o Whisper produza (começa com NUL), então não colide com um parcial de verdade. Sai do mapa quando
 * o final responde, como qualquer entrada dele.
 */
export /** Lê uma chave de laboratório do localStorage (nunca lança: sem storage, vale o padrão). */
const lerChaveDeLaboratorio = (chave: string): string | null => {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
};

const FALA_FECHADA = '\u0000fala-fechada';

/**
 * O tradutor de parciais é UM por tela (a fábrica do pipeline roda a cada render e perderia o estado e o
 * teto da sessão), então mora num WeakMap chaveado pelo mapa de parciais da tela, que é estável.
 */
const tradutoresDeParciais = new WeakMap<object, TradutorDeParciais>();
function tradutorDeParciais(chave: { current: Map<number, string> }): TradutorDeParciais {
  let t = tradutoresDeParciais.get(chave);
  if (!t) tradutoresDeParciais.set(chave, (t = criarTradutorDeParciais()));
  return t;
}

/** O espaçamento padrão entre parciais — o mesmo 2 s da captura (`PARTIAL_INTERVAL_MS`, `systemAudio.ts`). */
const INTERVALO_DOS_PARCIAIS_MS = 2000;
/**
 * TETO DE PARCIAIS POR FALA (dono, 22/10/2026): 3 com isolamento (WASM com threads ou GPU), 2 no
 * aparelho leve, 1 onde o WASM roda numa thread só (Safari, Firefox: sem `crossOriginIsolado`), que é
 * onde cada decode mais custa e mais esquenta. Ver `MAX_PARCIAIS_POR_FALA` em `systemAudio.ts`.
 */
const MAX_PARCIAIS_POR_FALA_ISOLADO = 3;
const MAX_PARCIAIS_POR_FALA_LEVE = 2;
const MAX_PARCIAIS_POR_FALA_SEM_ISOLAMENTO = 1;
/**
 * No aparelho LEVE, o dobro ("Grátis sem travar", A5): cada parcial é um decode inteiro do
 * buffer-até-agora, e ali o Whisper mal dá conta dos finais. Metade dos parciais, e o texto ainda cresce
 * durante a fala.
 */
const INTERVALO_DOS_PARCIAIS_LEVE_MS = 2200;

/**
 * O PARCIAL ÚNICO DO MODO DESEMPENHO AUTOMÁTICO ("Grátis sem travar", A6b). O perfil leve liga o modo
 * desempenho de fábrica (`LiveCapture`), e sem nenhum parcial a 1ª legenda passou a esperar o fim da
 * frase: 2,3 → 5,0 s no notebook fraco da bancada A0. No AUTOMÁTICO fica UM parcial por fala, quando ela
 * já tem 1,5 s; no modo que a PESSOA liga, nenhum ("Legenda só no fim de cada frase", como a tela promete).
 *
 * Medido na bancada A0 (`openspec/audits/2026-09-29-bancada-captura/a6b-primeira-legenda.md`), perfil
 * fraco, 6 rodadas intercaladas, mediana [mín–máx], contra (a) sem parcial e (b) o modo desligado
 * (parciais a cada 2,2 s, o regulador corta):
 *   1ª legenda:      (a) 4 942 [4 917–5 026] · (b) 1 210 [1 136–4 965] · este 2 004 [1 936–2 189] ms;
 *   frames > 50 ms:  (a) 3 [2–21] · (b) 5 [2–41] · este 3 [2–34]  (> 100 ms: 2 nos três);
 *   CPU fora da thread principal na fala: 117,6 · 126,9 · 118,1% de um núcleo (~100 são o freio do CDP).
 * O (b) perde duas vezes: o 1º parcial dele, com 0,6 s de fala, volta vazio ou com um pedaço ("the most",
 * ". So."), e os frames longos passam de +20% do (a). Por isso o parcial único espera 1,5 s: com ele o
 * texto já é a frase ("Lions are the most social cat").
 */
const PRIMEIRO_PARCIAL_DO_AUTOMATICO_MS = 1500;

/** O decode especulativo de uma fala: a captura só o cancela; o pipeline usa a promessa como final. */
interface FinalEspeculativo extends EspeculacaoDoFinal {
  promessa: Promise<SttFinal>;
}

/** Como preparar os modelos desta captura. */
export interface OpcoesDaPreparacao {
  /**
   * O áudio da aba/sistema está na Web Speech no aparelho (`webSpeechDoSistema.ts`): o Whisper só
   * carrega se o MICROFONE for usá-lo; o tradutor carrega igual.
   */
  sistemaNoNavegador?: boolean;
}

/** Um enunciado guardado enquanto o modelo ainda carregava. */
export interface EnunciadoPendente {
  pcm: Float32Array;
  sr: number;
  rawSeq: number;
  source: CapSource;
  /**
   * A DIREÇÃO DO INSTANTE EM QUE FOI DITO (conversa-de-verdade, 1.2): o lado, os idiomas e o turno do intérprete.
   * Sem ela, a fala dita durante o download era transcrita com a direção de quando o modelo ficava pronto — o lado
   * errado, traduzida às avessas — e o fim dela fechava o microfone de quem falava agora (CONV-01). `null` = fora do
   * intérprete (ou o automático, que mede o idioma no final).
   */
  direcao?: DirecaoDaFala | null;
}

/** Tudo que o pipeline precisa da tela — por parâmetro, sem contexto novo nem store global. */
export interface DepsDoPipelineDeFala {
  gateway: GatewayDaCaptura;
  /* --- idiomas e modo de captura --- */
  /** Valor do render: fallback do idioma das palavras quando nada foi detectado. */
  sourceLang: string;
  sourceLangRef: RefObject<string>;
  targetLangRef: RefObject<string>;
  autoDetectLangRef: RefObject<boolean>;
  autoDetectMyLangRef: RefObject<boolean>;
  idiomaObservadoRef: RefObject<string>;
  captureScenarioRef: RefObject<CaptureScenario>;
  perfModeRef: RefObject<boolean>;
  /**
   * O modo desempenho foi ESCOLHIDO pela pessoa (interruptor ou ajuste salvo)? `false` = o automático do
   * perfil leve, que guarda um parcial por fala (ver `PRIMEIRO_PARCIAL_DO_AUTOMATICO_MS`). Sem ele, vale
   * a promessa do interruptor: nenhum parcial.
   */
  perfModeEscolhidoRef?: RefObject<boolean>;
  /** Valores do render: o roteador de STT decide o modelo também pelo idioma do MIC. */
  micEnabled: boolean;
  micEngine: 'browser' | 'whisper';
  /* --- relógio e cronômetro da sessão --- */
  timerRef: RefObject<number>;
  nowRel: () => number;
  /* --- estado da transcrição --- */
  setSpeechSegments: Dispatch<SetStateAction<SpeechSegment[]>>;
  seqToSegmentRef: RefObject<Map<number, string>>;
  lastPartialTextRef: RefObject<Map<number, string>>;
  pendingUtterancesRef: RefObject<EnunciadoPendente[]>;
  suppressedSeqsRef: RefObject<Set<number>>;
  modelReadyRef: RefObject<boolean>;
  prepareEmVooRef: RefObject<boolean>;
  /* --- falantes e identificação automática de voz --- */
  speakerProfilesRef: RefObject<SpeakerProfile[]>;
  setSpeakerProfiles: Dispatch<SetStateAction<SpeakerProfile[]>>;
  speakerAutoIdRef: RefObject<boolean>;
  clustererRef: RefObject<SpeakerClusterer>;
  lastVoiceIdRef: RefObject<string | null>;
  provisionalUttsRef: RefObject<Map<number, string[]>>;
  ensureVoiceProfile: (clusterId: number) => string;
  /* --- perfis de idioma observados na sessão --- */
  dominantLangRef: RefObject<DominantLangTracker>;
  perfilIdiomaRef: RefObject<PerfilAdaptativoDeIdioma>;
  perfilMicRef: RefObject<PerfilAdaptativoDeIdioma>;
  avisoIdiomaMicRef: RefObject<boolean>;
  setIdiomaObservado: Dispatch<SetStateAction<string>>;
  /* --- detector de vazamento (a caixa de som entrando pelo microfone) --- */
  sysFalasRef: RefObject<Intervalo[]>;
  sysAbertasRef: RefObject<Map<number, number>>;
  micInicioRef: RefObject<Map<number, number>>;
  avisoVazamentoRef: RefObject<boolean>;
  /* --- tradução --- */
  translateSegment: (segId: string, text: string, srcCode?: string, tgtCode?: string, opts?: OpcoesDeTraducao) => void;
  retraduzirDegradados: () => void;
  /* --- painéis e avisos --- */
  setFeedbackMsg: (msg: string) => void;
  setModelPrep: Dispatch<SetStateAction<ModelPrepState | null>>;
  setSttRouteLabel: Dispatch<SetStateAction<string>>;
  /**
   * O que a política de rota PREVÊ para esta captura, uma decisão por fonte de áudio (`seloDaFala.ts`):
   * o selo o mostra até a primeira fala. Vem junto com o rótulo técnico. Opcional: sem ele, sem previsto.
   */
  setRotaPrevista?: (previstos: DecisaoDeRota[]) => void;
  /* --- contexto do STT de nuvem --- */
  /** Última final de cada fonte (o `prompt` do Whisper de nuvem). Opcional: sem ele, sem prompt. */
  contextoDoSttRef?: RefObject<ContextoDoStt>;
  /* --- regulador de desempenho (harness §4): um por tela, alimentado por final local --- */
  reguladorRef?: RefObject<ReguladorDaCaptura>;
  /** A captura do sistema/aba está aberta (aba escondida = "só ouvir", não pausa). */
  sistemaAtivo?: () => boolean;
  /* --- nuvem de alívio do Grátis (A10) --- */
  /**
   * O aparelho não está dando conta (ou nem deve dar): a tela decide se mostra "Usar a nuvem grátis
   * (restam X)" e devolve `true` quando mostrou. Sem ela (ou com `false`), o aviso de sempre.
   */
  pedirNuvemDeAlivio?: (motivo: MotivoDaOfertaDeAlivio, aparelho: SinaisDoAparelhoParaAlivio) => Promise<boolean>;
  /* --- modo intérprete (Fase E) --- */
  /**
   * A direção da fala do MICROFONE pelo lado tocado (`interprete.ts`, `direcaoAtual`). Só vale no
   * cenário `interprete`: lá as duas pessoas falam no mesmo microfone, e a dica do Whisper, a origem e
   * o destino da tradução são os do lado — não os da configuração. `null` = a direção de sempre.
   */
  direcaoDoMicrofone?: () => DirecaoDaFala | null;
  /** O microfone ouviu o fim de uma fala (o VAD fechou): o intérprete fecha o microfone aqui. */
  aoFimDaFala?: (fim: FimDaFala) => void;
  /**
   * A VOZ POR FALANTE (`interprete_voz_por_falante`): o lado ainda espera a estimativa de tom? Só então o PCM da fala é
   * entregue a `medirFalante`, que o lê na hora e o descarta (nada é guardado nem enviado).
   */
  precisaMedirFalante?: (lado: LadoDoInterprete) => boolean;
  medirFalante?: (lado: LadoDoInterprete, pcm: Float32Array, taxa: number) => void;
  /**
   * O MODO AUTOMÁTICO do intérprete está ouvindo (E7): ninguém tocou em lado. O final é pedido SEM
   * dica — o motor mede o idioma no áudio — e `ladoDaFalaAutomatica` diz de que lado a fala veio e
   * para qual idioma traduzir (`interpreteAutomatico.ts`; o estado da conversa é do controle).
   */
  interpreteAutomatico?: () => boolean;
  ladoDaFalaAutomatica?: (
    segId: string,
    pistas: PistasDoIdioma,
  ) => { lado: LadoDoInterprete; de: string; para: string; palpite?: boolean } | null;
  /**
   * A CONVERSA VIRTUAL do intérprete (Fase 4): o áudio do computador ("Eles") e o microfone ("Você") rodam
   * juntos e a direção é FIXA por fonte — o sistema é o outro (idioma dele → o meu), o microfone sou eu
   * (o meu → o dele) —, sem alternar turnos nem medir idioma. As duas traduções são "faladas", para o
   * intérprete poder lê-las.
   */
  interpreteVirtual?: () => boolean;
  /**
   * Na conversa virtual, o idioma de CADA fala é medido pelo áudio (`idiomasDaConversaVirtual.ts`) em vez de
   * fixo: "Eles" podem falar idiomas diferentes, e a minha resposta vai para o idioma de quem falou por
   * último. Desligado, vale a direção fixa por fonte.
   */
  virtualDetectaIdioma?: () => boolean;
}

/**
 * OS OUVINTES DA NUVEM QUE A PREPARAÇÃO REGISTRA (a reserva preguiçosa, o ciclo do Parakeet de reserva e
 * a pausa da histerese). Moram no MÓDULO: a fábrica do pipeline roda a cada render, e quem para a
 * captura é outro render — sem isto, um ouvinte de uma captura encerrada continuaria vivo (um
 * `reservaParakeet(false)` atrasado recarregaria o Whisper depois da saída).
 */
const ouvintesDaCaptura = new Set<() => void>();
const registrarOuvinteDaCaptura = (soltar: () => void): (() => void) => {
  const solta = () => {
    ouvintesDaCaptura.delete(solta);
    soltar();
  };
  ouvintesDaCaptura.add(solta);
  return solta;
};

/** Solta todos os ouvintes da nuvem da captura (a captura parou, ou uma nova preparação começa). */
export function soltarOuvintesDaCaptura(): void {
  for (const solta of [...ouvintesDaCaptura]) solta();
}

/**
 * As SAÍDAS DA REDE LENTA em curso (carga-rapida-no-celular, 4.3). No módulo, como os ouvintes acima: a fábrica roda
 * a cada render, e o toque na saída chega por outra fábrica que a preparação em voo.
 */
const trocaDoModelo: { trocando: boolean; tradutorAdiado: boolean; tradutorEmVoo: Promise<void> | null } = {
  trocando: false,
  tradutorAdiado: false,
  tradutorEmVoo: null,
};

export function criarPipelineDeFala(deps: DepsDoPipelineDeFala) {
  const {
    gateway,
    sourceLang,
    sourceLangRef,
    targetLangRef,
    autoDetectLangRef,
    autoDetectMyLangRef,
    idiomaObservadoRef,
    captureScenarioRef,
    perfModeRef,
    perfModeEscolhidoRef,
    micEnabled,
    micEngine,
    timerRef,
    nowRel,
    setSpeechSegments: setSpeechSegmentsDaTela,
    seqToSegmentRef,
    lastPartialTextRef,
    pendingUtterancesRef,
    suppressedSeqsRef,
    modelReadyRef,
    prepareEmVooRef,
    speakerProfilesRef,
    setSpeakerProfiles,
    speakerAutoIdRef,
    clustererRef,
    lastVoiceIdRef,
    provisionalUttsRef,
    ensureVoiceProfile,
    dominantLangRef,
    perfilIdiomaRef,
    perfilMicRef,
    avisoIdiomaMicRef,
    setIdiomaObservado,
    sysFalasRef,
    sysAbertasRef,
    micInicioRef,
    avisoVazamentoRef,
    translateSegment,
    retraduzirDegradados,
    setFeedbackMsg,
    setModelPrep: setModelPrepDaTela,
    setSttRouteLabel,
    setRotaPrevista,
    contextoDoSttRef,
    reguladorRef,
    sistemaAtivo,
    pedirNuvemDeAlivio,
    direcaoDoMicrofone,
    aoFimDaFala,
    precisaMedirFalante,
    medirFalante,
    interpreteAutomatico,
    ladoDaFalaAutomatica,
    interpreteVirtual,
    virtualDetectaIdioma,
  } = deps;

  /* UM SETSTATE POR QUADRO ("Grátis sem travar", A1; ver `agendarNoQuadro.ts`). O que chega em
     rajada — os tokens do streaming e o progresso dos modelos — vai por `falasNoQuadro` e
     `prepNoQuadro`, e só é aplicado no quadro seguinte, junto. Todo o resto usa os `set…` abaixo, que
     são os `agora` dos mesmos agendadores: aplicam o que estava pendente ANTES e na mesma chamada, então
     a ordem é a de sempre e um parcial velho nunca cai por cima de um final. */
  const falasNoQuadro = setterNoQuadro(setSpeechSegmentsDaTela);
  const prepNoQuadro = setterNoQuadro(setModelPrepDaTela);
  const setSpeechSegments = falasNoQuadro.agora;
  const setModelPrep = prepNoQuadro.agora;

  /* O aparelho é LEVE (`perfil.ts`: Quest, celular fraco, desktop de 2 núcleos ou 2 GB)? Lido uma vez
     por fábrica, na primeira pergunta: é síncrono, mas lê navigator e matchMedia, e a captura pergunta a
     cada parcial e a cada final especulativo. */
  let leve: boolean | undefined;
  const aparelhoLeve = (): boolean => (leve ??= perfilDoDispositivo().leve);
  /* É o Quest? Lá não sai parcial nenhum: cada parcial é um decode inteiro a mais do Whisper, numa
     thread só (`orcamentoDeThreads.ts`), e o final é quem a pessoa espera. */
  let quest: boolean | undefined;
  const noQuest = (): boolean => (quest ??= perfilDoDispositivo().tipo === 'quest');

  /* Quanto o decode leva NESTE aparelho: é o que decide o ritmo da `legenda_antecipada`. */
  const decodeDosFinais = criarMedidaRecente();
  const decodeDosParciais = criarMedidaRecente();

  /** Os efeitos das ações do regulador, com o gateway/setters deste render. */
  const efeitosDoRegulador: EfeitosDoRegulador = {
    trocarModelo: (modelo, opcoes) => {
      clog('regulador: modelo local →', modelo, opcoes?.dtype ?? '', opcoes?.device ?? '');
      gateway.stt.trocarModeloLocal(modelo, opcoes);
      setSttRouteLabel(`local · ${nomeLegivelDoModelo(modelo)} (ajustado ao aparelho)`);
      // Desceu do Parakeet a um Whisper no "aparelho primeiro": a nuvem volta à frente.
      conferirParakeetDoAparelhoPrimeiro();
      // Carrega já (do cache, se houver): a próxima fala não paga a carga inteira.
      void gateway.stt.preloadModel(undefined, { aoDegradar: avisarDegradacao }).catch((e: unknown) => {
        clog('regulador: carga do modelo menor falhou:', String(e));
      });
    },
    proibirModelo: (modelo, motivo) => {
      clog('regulador: modelo', modelo, 'proibido neste aparelho (', motivo, ')');
      void import('../dispositivo/sonda')
        .then((m) => m.proibirModelo(modelo, motivo))
        .catch(() => {
          /* sem armazenamento: o veto vale só nesta página (o worker já degradou) */
        });
    },
    oferecerNativoOuNuvem: () => {
      /* A NUVEM DE ALÍVIO (A10): no Grátis, o chão da escada é exatamente o caso dela. A tela pergunta
         ao servidor se há franquia; sem ela (ou fora do Grátis), o aviso de sempre. O log sai junto com o
         que a tela mostra (`ofertaDoFimDaEscada.ts`). */
      void oferecerNoFimDaEscada({
        clog,
        avisar: (msg) => {
          setFeedbackMsg(msg);
          setTimeout(() => setFeedbackMsg(''), 10000);
        },
        pedirNuvemDeAlivio: pedirNuvemDeAlivio
          ? () => pedirNuvemDeAlivio('travamento', { leve: aparelhoLeve(), travamento: true, gpuReal: null })
          : undefined,
      });
    },
  };

  // Handlers de captura por FONTE (sistema/mic). Um único pipeline VAD→Whisper serve as duas
  // fontes; muda a direção da tradução, o prefixo do id e o falante conforme a fonte.
  // Direção — SISTEMA: conteúdo estrangeiro no idioma-ALVO → transcreve com hint do ALVO e
  // traduz PARA o idioma-FONTE (você lê no seu idioma). MIC: sua voz no idioma-FONTE →
  // transcreve no FONTE e traduz PARA o ALVO (você lê como se diz). São inversas.
  // O `seq` do VAD começa em 1 em CADA fonte; deslocamos o do mic (+MIC_SEQ_OFFSET) para que
  // as chaves (seqToSegment/capMetrics) nunca colidam quando as duas fontes rodam juntas.
  const MIC_SEQ_OFFSET = 1_000_000;
  /** Quanto custa um parcial neste aparelho (RTF e CPU recente), para a cadência adaptativa (`parciais_vivos`). As duas fontes dividem o worker. */
  const medidorDeParcial = criarMedidorDeParcial(() => performance.now());
  /** CONVERSA VIRTUAL com detecção: os idiomas já ouvidos de "Eles" (as duas fontes o compartilham). */
  let idiomasDaVirtual: EstadoDaVirtual = ESTADO_DA_VIRTUAL;
  /** A reserva local desta captura (`reservaLocal.ts`): parciais locais ligados? Quem solta o ouvinte da falha? */
  const reservaLocal: { parciaisLocais: boolean; soltar: (() => void) | null } = { parciaisLocais: true, soltar: null };
  /**
   * "APARELHO PRIMEIRO" desta captura (flag `stt_aparelho_primeiro`, `core/rota/audioDificil.ts`): a rota
   * pôs o Parakeet como motor e a nuvem para o áudio difícil. `estado` é a histerese; `previstos`, o que
   * o selo mostra em cada modo; `rotulo`, o rótulo da rota no modo aparelho.
   */
  const audioDificil: {
    ativo: boolean;
    estado: EstadoDoAudioDificil;
    previstos: { aparelho: DecisaoDeRota[]; nuvem: DecisaoDeRota[]; semParakeet: DecisaoDeRota[] };
    rotulo: string;
    /** O Parakeet saiu da cadeia nesta preparação: a nuvem voltou à frente, o Whisper é a reserva. */
    semParakeet: boolean;
    /** Solta o ouvinte da pausa da nuvem desta preparação. */
    soltar: (() => void) | null;
  } = {
    ativo: false,
    estado: estadoInicialDoAudioDificil(),
    previstos: { aparelho: [], nuvem: [], semParakeet: [] },
    rotulo: '',
    semParakeet: false,
    soltar: null,
  };
  /**
   * A SOMBRA DO ROTEADOR ADAPTATIVO desta captura (flag `roteador_adaptativo_sombra`, `conferenciaDaRota.ts`): `null` com a
   * flag desligada. Só REGISTRA o que o roteador decidiria; nada na captura lê o resultado, a rota real não muda.
   */
  const sombraDoRoteador: { alimentar: AlimentadorDaSombra | null } = { alimentar: null };
  /** Os nomes que a conversa escreveu (`nomesDaSessao.ts`): corrigem a grafia da fala final só com a flag `rota_inteligente`. */
  const nomesDaConversa = criarCorretorDeNomes();
  /** O modo da histerese mudou: o gateway troca quem vai primeiro, e o selo e o rótulo acompanham. */
  const aplicarModoDoAudio = (): void => {
    const modo = audioDificil.estado.modo;
    gateway.stt.setRoute({ preferCloud: modo === 'nuvem' });
    setSttRouteLabel(
      modo === 'nuvem' ? 'nuvem (large-v3-turbo) · áudio difícil · reserva local (Parakeet v3)' : audioDificil.rotulo,
    );
    setRotaPrevista?.(modo === 'nuvem' ? audioDificil.previstos.nuvem : audioDificil.previstos.aparelho);
    clog(
      modo === 'nuvem'
        ? `áudio difícil → a nuvem vai primeiro (pelo menos ${audioDificil.estado.minimoNaNuvem} falas)`
        : 'a nuvem voltou ao fundo → o aparelho vai primeiro',
    );
  };
  /**
   * O PARAKEET SAIU DA CADEIA (não carregou — rede, integridade, WASM, memória — ou o regulador desceu a
   * um Whisper): o "aparelho primeiro" acaba nesta preparação. A nuvem volta à frente, como sem a flag, e
   * o Whisper fica de reserva — quem paga nunca fica preso no Whisper base.
   */
  const conferirParakeetDoAparelhoPrimeiro = (): void => {
    if (!audioDificil.ativo || gateway.stt.parakeetAtivo?.() !== false) return;
    audioDificil.ativo = false;
    audioDificil.semParakeet = true;
    audioDificil.soltar?.();
    audioDificil.soltar = null;
    gateway.stt.setRoute({ preferCloud: true });
    setSttRouteLabel('nuvem (large-v3-turbo) · reserva local');
    setRotaPrevista?.(audioDificil.previstos.semParakeet);
    clog('aparelho primeiro: o Parakeet saiu da cadeia → a nuvem volta à frente (Whisper de reserva)');
  };
  /**
   * Uma fala final chegou: a histerese do áudio difícil conta (a da nuvem pelo mínimo na nuvem; a local
   * pelo sinal objetivo) e, se o modo mudou, o gateway troca quem vai primeiro, e o selo e o rótulo
   * acompanham. Fora do "aparelho primeiro", não faz nada.
   */
  const contarAudioDificil = (r: SttFinal, audioMs: number): void => {
    if (!audioDificil.ativo) return;
    const antes = audioDificil.estado.modo;
    if (r.engine === 'groq-whisper') audioDificil.estado = registrarFalaNaNuvem(audioDificil.estado);
    else {
      const texto = (r.text ?? '').trim();
      if (!texto) return;
      const sinal = avaliarFalaLocal({
        texto,
        confianca: r.confidence,
        // Só o DECODE no motor (`decodeMs`, sem a fila): a captura dupla enfileira sem o aparelho ser lento.
        fatorDeTempoReal: r.decodeMs !== undefined && audioMs > 0 ? r.decodeMs / audioMs : undefined,
      });
      if (sinal.dificil) clog('áudio difícil: fala local', sinal.motivos.join(','), '| confiança', r.confidence);
      audioDificil.estado = registrarFalaLocal(audioDificil.estado, sinal.dificil);
    }
    if (audioDificil.estado.modo !== antes) aplicarModoDoAudio();
  };
  const makeCaptureHandlers = (source: CapSource) => {
    const isSys = source === 'system';
    const idPrefix = isSys ? 'sys' : 'mic';
    const offset = isSys ? 0 : MIC_SEQ_OFFSET;
    // MIC = você → orador ativo (se houver) ou 'user'. SISTEMA = 'system' (eles).
    const speakerIdFor = (): string =>
      isSys ? 'system' : (speakerProfilesRef.current.find((p) => p.isActive && p.id !== 'system')?.id ?? 'user');
    /* O LADO DE CADA FALA no modo intérprete: a direção de quando ela COMEÇOU. Tocar o outro lado no
       meio de uma fala não a vira — a dica do final e a tradução seguem o idioma de quem começou. */
    const direcoesPorSeq = new Map<number, DirecaoDaFala>();
    /** LocalAgreement-2 por fala (`parciais_vivos`): o prefixo confirmado do parcial. Sai no final, no erro e no misfire. */
    const agreementPorSeq = new Map<number, EstadoLocalAgreement>();
    /** O texto que a tela mostrou do parcial de cada fala (só os modos de laboratório `parciaisModo` o usam). */
    const exibidoPorSeq = new Map<number, string>();
    /** Limitador da TELA do parcial vivo por fala (V4, só com `parciais_vivos`): no máximo 1 atualização a cada 125 ms; o final nunca passa por ele. */
    const limitadoresPorSeq = new Map<
      number,
      { lim: LimitadorDeParcial<ParcialNaTela>; timer?: ReturnType<typeof setTimeout> }
    >();
    type ParcialNaTela = { originalText: string; textoConfirmado?: string };
    const pintarParcial = (uttId: string, v: ParcialNaTela): void =>
      falasNoQuadro((prev) => prev.map((s) => (s.id === uttId && s.isPartial ? { ...s, ...v } : s)));
    /**
     * O PARCIAL VIVO BARATO (V6, só com `parciais_vivos`): o 1º texto de cada fala entra no estado das falas (a linha passa a existir
     * nas listas que ignoram fala vazia); os seguintes vão ao armazém `parcialVivo`, lido só pela linha que os mostra. Assim a
     * atualização do parcial não re-renderiza a tela de captura nem o App (ver `parcialVivo.ts`). O final escreve no estado como sempre.
     */
    const uttDoParcialVivoPorSeq = new Map<number, string>();
    const pintarParcialVivo = (seq: number, uttId: string, v: ParcialNaTela): void => {
      escreverParcialVivo(uttId, v);
      if (uttDoParcialVivoPorSeq.has(seq)) return;
      uttDoParcialVivoPorSeq.set(seq, uttId);
      pintarParcial(uttId, v);
    };
    /** A fala fechou de vez (final, erro ou ruído): o armazém a esquece; o estado já traz (ou vai trazer, no mesmo quadro) o texto dela. */
    const encerrarParcialVivo = (seq: number): void => {
      const uttId = uttDoParcialVivoPorSeq.get(seq);
      if (uttId === undefined) return;
      uttDoParcialVivoPorSeq.delete(seq);
      limparParcialVivo(uttId);
    };
    /** Pinta o parcial vivo respeitando o limitador (hipóteses dentro do intervalo se juntam; fica a última). */
    const pintarParcialLimitado = (seq: number, uttId: string, v: ParcialNaTela): void => {
      let e = limitadoresPorSeq.get(seq);
      if (!e) limitadoresPorSeq.set(seq, (e = { lim: criarLimitadorDeParcial<ParcialNaTela>() }));
      const entrada = e;
      const r = entrada.lim.oferecer(v, performance.now());
      if (r.tipo === 'aplicar') pintarParcialVivo(seq, uttId, r.valor);
      /* Aba escondida: o relógio dela vai a 1 s, e a janela flutuante está à vista. Não segura. */ else if (
        typeof document !== 'undefined' &&
        document.hidden
      ) {
        const ultimo = entrada.lim.liberar(performance.now()) ?? v;
        pintarParcialVivo(seq, uttId, ultimo);
      } else if (r.tipo === 'agendar')
        entrada.timer = setTimeout(() => {
          entrada.timer = undefined;
          const ultimo = entrada.lim.liberar(performance.now());
          if (ultimo && seqToSegmentRef.current.has(seq) && lastPartialTextRef.current.get(seq) !== FALA_FECHADA)
            pintarParcialVivo(seq, uttId, ultimo);
        }, r.aguardarMs);
    };
    /** O final chegou, a fala fechou ou foi descartada: o que o limitador segurava não vale mais. */
    const soltarLimitador = (seq: number): void => {
      const e = limitadoresPorSeq.get(seq);
      if (!e) return;
      e.lim.cancelar();
      if (e.timer !== undefined) clearTimeout(e.timer);
      limitadoresPorSeq.delete(seq);
    };
    const virtual = (): boolean => captureScenarioRef.current === 'interprete' && !!interpreteVirtual?.();
    const virtualDetecta = (): boolean => !!virtualDetectaIdioma?.();
    const direcaoDoLado = (seq?: number): DirecaoDaFala | null => {
      if (captureScenarioRef.current !== 'interprete') return null;
      /* CONVERSA VIRTUAL: a fonte diz o lado (o sistema é o outro, o microfone sou eu). */
      if (virtual()) {
        const par = { meu: sourceLangRef.current, outro: targetLangRef.current };
        if (virtualDetecta()) {
          /* DETECÇÃO: "Eles" não têm idioma fixo (o motor mede, fala a fala); a minha fala vai para o idioma
             de quem falou por último. */
          if (isSys) return { ...direcaoDeUmLado('outro', par), de: '' };
          return direcaoDeUmLado('meu', { meu: par.meu, outro: idiomasDaVirtual.ultimoDeles ?? par.outro });
        }
        return direcaoDeUmLado(isSys ? 'outro' : 'meu', par);
      }
      if (isSys) return null;
      return (seq !== undefined ? direcoesPorSeq.get(seq) : undefined) ?? direcaoDoMicrofone?.() ?? null;
    };
    /** A tradução desta fonte é "falada" (o intérprete pode lê-la)? O microfone sempre; o sistema, na conversa virtual. */
    const faladaDaFonte = (): boolean => !isSys || virtual();
    /** A tradução parcial estável vale agora? Só o microfone do intérprete, com a chave ligada. */
    const parcialEstavelLigado = (): boolean =>
      !isSys && captureScenarioRef.current === 'interprete' && chaveLigada('parcialTraduzido');
    /** O automático do intérprete vale para esta fonte agora? (Só o microfone, e só sem lado tocado.) */
    const automaticoDoInterprete = (): boolean =>
      !isSys && captureScenarioRef.current === 'interprete' && !!interpreteAutomatico?.();
    const langs = (seq?: number) => {
      /* MODO INTÉRPRETE: as duas pessoas falam no mesmo microfone; o idioma é o do LADO tocado. */
      const doLado = direcaoDoLado(seq);
      if (doLado) return { hint: doLado.de, from: doLado.de, to: doLado.para };
      /* AUTOMÁTICO: sem lado e sem dica — o motor MEDE o idioma, e o final decide a direção. */
      if (automaticoDoInterprete()) return { hint: '', from: '', to: '' };
      // MULTI-IDIOMA: hint vazio → Whisper detecta o idioma da fala; origem vazia → o
      // Tradutor IA do servidor detecta e traduz para o alvo. Sistema traduz para o idioma
      // do usuário; mic traduz para o idioma de estudo (mesmo alvo do modo fixo).
      if (isSys && autoDetectLangRef.current) {
        /* A DICA DE IDIOMA PASSA A VIR DO PERFIL — e isto conserta um defeito com sintoma feio.
           Sem dica, o Whisper LOCAL (fallback, `whisper-base`) não recebe idioma fixo. O
           comentário no worker já avisava por quê: "idioma FIXO pula a auto-detecção e evita
           traduzir sozinho". Sem ele, o modelo pequeno TRADUZIA para inglês em vez de
           transcrever, num vídeo em espanhol o log alternava entre `groq-whisper` devolvendo
           "le pillamos desprevenido por detrás" e `whisper-local` devolvendo "Let's continue.
           Now we can do it". Texto inglês entrava no detector, o perfil via inglês, e o rótulo
           mentia.

           Também é latência de verdade: sem dica, o modelo gasta uma passada só para descobrir
           o idioma, a cada fala. Com o perfil convergido, essa passada some.

           As primeiras falas seguem sem dica (o perfil ainda ouve), é o único jeito de
           descobrir o idioma sem pedir ao usuário. A partir da convergência, fixa. */
        return { hint: idiomaObservadoRef.current || '', from: '', to: sourceLangRef.current.split('-')[0] };
      }
      if (!isSys && autoDetectMyLangRef.current) {
        // Sua fala vai para o IDIOMA DOMINANTE da conversa (o que os outros de fato falam,
        // detectado ao vivo) — num lobby misto não existe "o idioma deles" fixo. Sem falas
        // deles ainda, cai no idioma de estudo configurado.
        const convoLang = captureScenarioRef.current === 'conversation' ? dominantLangRef.current.dominant() : '';
        return { hint: '', from: '', to: convoLang || targetLangRef.current.split('-')[0] };
      }
      return isSys
        ? {
            hint: targetLangRef.current.split('-')[0],
            from: targetLangRef.current.split('-')[0],
            to: sourceLangRef.current.split('-')[0],
          }
        : {
            hint: sourceLangRef.current.split('-')[0],
            from: sourceLangRef.current.split('-')[0],
            to: targetLangRef.current.split('-')[0],
          };
    };

    /**
     * A ESCRITA DO CHINÊS (`escritaChinesa.ts`): o Whisper devolve 简体 ou 繁體 conforme o provedor, e a dica não muda isso. O texto de um
     * trecho em chinês vai para a variante que a pessoa escolheu. A dica corta a região (`zh-TW` vira `zh`), então a variante vem do idioma
     * configurado desta fonte (o sistema ouve o idioma-alvo; o microfone fala o da pessoa). Só converte se o idioma do trecho é chinês: o
     * detectado pelo motor, ou a dica quando ele não disse. Outro idioma, ou nenhum dos dois, passa como veio.
     */
    const naEscritaEscolhida = (texto: string, detectado: string | undefined, dica: string): string => {
      if (baseLang(detectado || dica) !== 'zh') return texto;
      const configurado = isSys ? targetLangRef.current : sourceLangRef.current;
      return converterEscritaChinesa(texto, escritaDoIdioma(configurado) ? configurado : 'zh');
    };

    /** "…" (tradução a caminho) ou '' quando a origem já conhecida é o próprio idioma da legenda. */
    const marcadorPrevisto = (origemDoMotor = '', idiomas = langs()): string => {
      const { from, to } = idiomas;
      return marcadorDeTraducao(origemDaFala(from || origemDoMotor, idiomaObservadoRef.current, !isSys), to);
    };

    // Início de fala (seq monotônico): cria o balão, ainda sem texto. A tela nova o desenha já como a
    // linha de escuta (`HistoricoDoPrototipo`); o texto real entra nela no 1º parcial ou no final.
    const onSpeechStart = (rawSeq: number) => {
      const seq = rawSeq + offset;
      // ANTI-ECO: se o próprio app está falando (TTS de pronúncia/frase), o que a captura
      // "ouviu" é o NOSSO áudio voltando pelos alto-falantes — descarta o enunciado inteiro
      // (senão cada clique em palavra virava uma fala nova transcrita e traduzida).
      if (isTtsActive()) {
        suppressedSeqsRef.current.add(seq);
        clog('anti-eco: fala', seq, source, 'iniciada durante TTS, suprimida');
        return;
      }
      if (!modelReadyRef.current) return; // modelo ainda baixando → não cria balão vazio
      const uttId = `${idPrefix}-${seq}`;
      seqToSegmentRef.current.set(seq, uttId);
      if (!virtual()) idiomasDaVirtual = ESTADO_DA_VIRTUAL; // sessão nova: não herda os idiomas da anterior
      const doLado = direcaoDoLado();
      if (doLado) direcoesPorSeq.set(seq, doLado);
      capMetrics.start(seq, source);
      if (isSys) sysAbertasRef.current.set(seq, Date.now());
      else micInicioRef.current.set(seq, Date.now());
      setSpeechSegments((prev) =>
        prev.some((s) => s.id === uttId)
          ? prev
          : [
              ...prev,
              {
                id: uttId,
                speakerId: speakerIdFor(),
                source,
                timestamp: formatTime(timerRef.current),
                originalText: '',
                translatedText: marcadorPrevisto('', langs(seq)),
                words: [],
                isPartial: true,
                tStartMs: nowRel(),
                ...(doLado ? { lado: doLado.lado, ...(doLado.dono ? { dono: doLado.dono } : {}) } : {}),
              },
            ],
      );
    };

    /* O ÚLTIMO QUADRO DE VOZ da fala: é daqui que o laboratório de latência conta o tempo até a legenda traduzida
       (`frasy:fala:fim`, com o id do balão e o instante do quadro, não o da decisão do VAD). Só instrumentação. */
    const onFimDaVoz = (rawSeq: number, t: number) => {
      const id = `${idPrefix}-${rawSeq + offset}`;
      marcar('fala:fim', { id }, t);
      capMetrics.fimDaVoz(id, t);
    };

    // Ruído curto (misfire): remove o balão provisório para não deixar bloco órfão.
    const onMisfire = (rawSeq: number) => {
      const seq = rawSeq + offset;
      suppressedSeqsRef.current.delete(seq); // anti-eco: não deixa entrada órfã no set
      direcoesPorSeq.delete(seq);
      const id = seqToSegmentRef.current.get(seq);
      seqToSegmentRef.current.delete(seq);
      lastPartialTextRef.current.delete(seq);
      agreementPorSeq.delete(seq);
      exibidoPorSeq.delete(seq);
      soltarLimitador(seq);
      encerrarParcialVivo(seq);
      if (id) tradutorDeParciais(lastPartialTextRef).encerrar(id);
      capMetrics.drop(seq);
      if (id) setSpeechSegments((prev) => prev.filter((s) => s.id !== id));
    };

    /**
     * ESTE PARCIAL SERIA DECODIFICADO? ("Grátis sem travar", A5.) A captura pergunta ANTES de montar o
     * buffer-até-agora (`SystemAudioCallbacks.querParcial`), então o "não" poupa também a cópia do áudio,
     * não só o decode. O `onPartialAudio` confere o mesmo na chegada: uma função só, para as duas portas
     * não divergirem.
     */
    /** O modo desempenho está ligado SÓ pelo perfil leve (a pessoa não escolheu): um parcial por fala. */
    const perfModeAutomatico = (): boolean => perfModeRef.current && perfModeEscolhidoRef?.current === false;
    const querParcial = (): boolean => {
      // O modo que a PESSOA ligou: "legenda só no fim de cada frase", nenhum parcial.
      if (perfModeRef.current && !perfModeAutomatico()) return false;
      if (noQuest()) return false; // nem o parcial único do automático: ver `noQuest`
      if (!reservaLocal.parciaisLocais) return false; // celular/Quest na nuvem: o local é só reserva
      /* Automático do intérprete: o idioma só é conhecido no final; um parcial sem dica custaria uma
         detecção por trecho e mostraria texto na metade errada. */
      if (automaticoDoInterprete()) return false;
      // Regulador: o aparelho não acompanha (parciais cortados) ou a aba do mic está escondida.
      if (reguladorRef?.current.parciaisCortados) return false;
      if (!isSys && reguladorRef?.current.parciaisDoMicPausados) return false;
      return true;
    };
    /**
     * Espaçamento entre parciais que a captura usa (ver `INTERVALO_DOS_PARCIAIS_LEVE_MS`). No modo
     * desempenho automático, infinito: depois do parcial único, nada até o final.
     */
    const intervaloDosParciais = (): number => {
      if (perfModeAutomatico()) return Infinity;
      return aparelhoLeve() ? INTERVALO_DOS_PARCIAIS_LEVE_MS : ritmo().intervaloMs;
    };
    /** O ritmo do texto durante a fala: o de sempre, ou mais curto onde o decode medido é rápido (`legenda_antecipada`). */
    const ritmo = () => {
      const deSempre = { intervaloMs: INTERVALO_DOS_PARCIAIS_MS, porFala: MAX_PARCIAIS_POR_FALA_ISOLADO };
      return flagLigada(FLAG_LEGENDA_ANTECIPADA)
        ? ritmoDosParciais(decodeDosParciais.mediana(), perfilDoDispositivo().sinais.nucleos ?? 4, deSempre)
        : deSempre;
    };
    /** Quanto de fala o 1º parcial espera: 1,5 s no automático; 0 = o mínimo da própria captura (0,6 s). */
    const primeiroParcialComMs = (): number => (perfModeAutomatico() ? PRIMEIRO_PARCIAL_DO_AUTOMATICO_MS : 0);
    /** A dica de idioma com que o parcial desta fala vai ao motor (a mesma regra do `onPartialAudio`; '' = ainda sem dica). */
    const dicaDoParcial = (seq: number | undefined): string => {
      const { hint, from } = langs(seq);
      return !from && !hint ? (contextoDoSttRef?.current.idiomaDe(source) ?? '') : hint;
    };
    /**
     * ESCOPO DOS PARCIAIS VIVOS: SÓ a rota do Parakeet (pt/es, com `parciais_parakeet` e o Parakeet ativo na cadeia). Em qualquer outra
     * (inglês, Whisper, Moonshine, Web Speech, nuvem) o parcial é o de flag desligada, sem cadência, limitador, LocalAgreement nem armazém.
     * Decidido a cada parcial, porque o idioma e o motor podem mudar no meio da sessão. Aprovado só no pt/Parakeet (A/B da V7).
     */
    const rotaDoParakeet = (dica: string): boolean =>
      flagLigada(FLAG_PARCIAIS_VIVOS) &&
      flagLigada(FLAG_PARCIAIS_PARAKEET) &&
      gateway.stt.parakeetAtivo?.() === true &&
      parakeetAceita(dica);
    /* LABORATÓRIO (`babel.lab.gravarHipoteses=1`): a gravação vale em QUALQUER rota (inglês/Whisper) com `parciais_vivos` ligada, para o
       simulador cobrir o que a produção não liga. Sem a chave, o escopo é o de sempre. */
    const parcialVivoNaRota = (dica: string): boolean =>
      rotaDoParakeet(dica) || (flagLigada(FLAG_PARCIAIS_VIVOS) && gravadorDeHipoteses().ligado);
    /**
     * CADÊNCIA ADAPTATIVA (flag `parciais_vivos`, só na rota do Parakeet): a captura pergunta, a cada tique, se pede um parcial agora. `undefined`
     * = flag desligada (ou o parcial único do modo desempenho automático): a captura segue o tique fixo de 2 s e o teto
     * por fala de sempre, sem mudança. O worker ocupado nunca pede: o parcial não enfileira, e o final cancela o parcial.
     */
    const cadenciaDoParcial = (e: {
      seq?: number;
      janelaS: number;
      msDesdeUltimo: number;
      amostrasNovas: number;
      silencioMs: number;
    }): boolean | undefined => {
      if (!parcialVivoNaRota(dicaDoParcial(e.seq === undefined ? undefined : e.seq + offset)) || perfModeAutomatico())
        return undefined;
      return decidirParcial(
        {
          rtf: medidorDeParcial.rtf(),
          janelaS: e.janelaS,
          workerOcupado: gateway.stt.pendingCount() > 0,
          msDesdeUltimo: e.msDesdeUltimo,
          amostrasNovas: e.amostrasNovas,
          cpuRecente: medidorDeParcial.cpu(),
          silencioMs: e.silencioMs,
        },
        // Gravação de laboratório (`babel.lab.gravarHipoteses=1`): a cadência mais rápida permitida (ver `gravadorDeHipoteses.ts`).
        gravadorDeHipoteses().ligado ? CADENCIA_DE_GRAVACAO : undefined,
      ).pedir;
    };
    /** Teto de parciais por fala (ver as constantes acima). */
    const maxParciaisPorFala = (): number => {
      const p = perfilDoDispositivo();
      if (!p.sinais.isolado) return MAX_PARCIAIS_POR_FALA_SEM_ISOLAMENTO;
      return p.leve ? MAX_PARCIAIS_POR_FALA_LEVE : ritmo().porFala;
    };

    // PARCIAL: transcreve o buffer-até-agora SÓ SE o Whisper estiver ocioso (idle-gating →
    // nunca enfileira → sem backlog). O texto aparece e refina em tempo real; a tradução acompanha.
    /* Devolve `false` quando o parcial é descartado sem decode (ou a promessa resolve `false` quando o
       worker estava ocupado): a captura devolve a cota do teto por fala (`maxParciaisPorFala`). */
    const onPartialAudio = (pcm: Float32Array, sr: number, rawSeq: number): false | void | Promise<boolean | void> => {
      if (!querParcial()) return false;
      const seq = rawSeq + offset;
      if (suppressedSeqsRef.current.has(seq)) return false; // anti-eco: enunciado é o nosso TTS
      const uttId = seqToSegmentRef.current.get(seq);
      if (!uttId) return false; // enunciado já finalizado/descartado
      // A fala já fechou e o final está a caminho: um parcial agora só atrasaria o final.
      if (lastPartialTextRef.current.get(seq) === FALA_FECHADA) return false;
      // O parcial único do automático já foi pedido para esta fala (a marca é posta no pedido, abaixo).
      if (perfModeAutomatico() && lastPartialTextRef.current.has(seq)) return false;
      const idiomas = langs(seq);
      const { to } = idiomas;
      let { hint, from } = idiomas;
      /* ENQUANTO NÃO SABEMOS O IDIOMA, O PARCIAL ATRAPALHA MAIS DO QUE AJUDA.
         Parcial roda SEMPRE no Whisper local, e o Whisper local sem dica de idioma às vezes
         traduz para inglês em vez de transcrever. Resultado visível: num vídeo em espanhol, o
         balão piscava um texto em inglês antes de o final trazer o espanhol.

         Pior, ele cobra por isso: o decode do parcial ocupa o worker, e o final da fala seguinte
         espera, justo nas primeiras falas, que são as que fazem o perfil convergir. Pular o
         parcial aqui ACELERA a convergência e apaga o flash em inglês; assim que o perfil conclui,
         `hint` deixa de ser vazio e os parciais voltam pelo resto da sessão.

         Vale para as DUAS fontes: o mic em modo automático também mandava parcial sem dica e o
         balão de "você" piscava inglês antes do final em português.

         MAS NÃO PRECISA ESPERAR O PERFIL CONVERGIR (auditoria de latência 2026-09-26: ~9 falas,
         ~96 s sem nenhum parcial no "Detectar"). Desde que o worker mede o idioma pelo áudio, cada
         FINAL volta com o idioma da fala inteira (20/20 em pt e en na bancada). É a dica provisória
         dos parciais da fala SEGUINTE da mesma fonte; só a primeira fala de cada fonte fica sem
         parcial. Se a pessoa trocar de idioma, o parcial erra por uma fala e o final, que mede de
         novo, corrige. */
      if (!from && !hint) {
        const provisorio = contextoDoSttRef?.current.idiomaDe(source) ?? '';
        if (!provisorio) return false;
        hint = provisorio;
        from = provisorio;
      }
      /* A marca do parcial único: '' = pedido, sem texto ainda. Posta no PEDIDO, e não na resposta, para
         que nem um segundo em voo nem um retorno vazio abram espaço para outro decode desta fala. */
      if (perfModeAutomatico()) lastPartialTextRef.current.set(seq, '');
      const t0Parcial = performance.now();
      /* PARCIAIS VIVOS (flag `parciais_vivos`): o texto do decode em curso (`onUpdate`) é pintado na hora, como cauda
         provisória; a concordância (LocalAgreement-2) só avança com o decode COMPLETO. Desligada, nada disto existe. */
      const vivos = parcialVivoNaRota(hint);
      /* Chave de LABORATÓRIO (`babel.lab.parciaisModo`): override de laboratório; ausente = `acrescenta-decode`, o aprovado na V7. */
      const modoDeParciais = vivos
        ? lerModoDeParciais(lerChaveDeLaboratorio(CHAVE_DO_MODO_DE_PARCIAIS))
        : 'cauda-token';
      /* Chave de LABORATÓRIO (`babel.lab.parciaisMascara`): máscara dos modos `acrescenta-*`; ausente = 2. */
      const mascaraDeParciais = vivos ? lerMascaraDeParciais(lerChaveDeLaboratorio(CHAVE_DA_MASCARA_DE_PARCIAIS)) : 0;
      const viaParakeet = vivos && rotaDoParakeet(hint); // fora da rota do Parakeet só com a gravação de laboratório
      const audioMs = (pcm.length / sr) * 1000; // antes do envio: o buffer é transferido ao worker
      /* GRAVAÇÃO DE LABORATÓRIO (`babel.lab.gravarHipoteses=1`, só nesta rota): cada hipótese do worker vai para a memória da página. */
      const gravacao = vivos ? gravadorDeHipoteses().decode(seq, audioMs) : null;
      const aoAtualizar =
        vivos && (pintaTokens(modoDeParciais) || gravacao)
          ? (parcial: string) => {
              const texto = naEscritaEscolhida((parcial ?? '').trim(), undefined, hint);
              if (texto) gravacao?.token(texto);
              if (!pintaTokens(modoDeParciais)) return;
              if (!seqToSegmentRef.current.has(seq) || lastPartialTextRef.current.get(seq) === FALA_FECHADA) return;
              if (!texto) return;
              const v = vistaDoToken(
                modoDeParciais,
                visualizar(agreementPorSeq.get(seq) ?? novoLocalAgreement(), texto),
                exibidoPorSeq.get(seq) ?? '',
                mascaraDeParciais,
              );
              if (!v.texto) return; // `acrescenta-token`: máscara ainda cobre tudo
              exibidoPorSeq.set(seq, v.texto);
              pintarParcialLimitado(seq, uttId, { originalText: v.texto, textoConfirmado: v.confirmado });
            }
          : undefined;
      return gateway.stt
        .transcribePartial(pcm, sr, {
          languageHint: hint,
          ...(aoAtualizar ? { onUpdate: aoAtualizar } : {}),
          ...(viaParakeet ? { parakeet: true } : {}),
        })
        .then((res) => {
          if (!res) {
            capMetrics.saturated(seq);
            return false;
          } // worker ocupado → parcial descartado
          if (vivos) medidorDeParcial.registrar(performance.now() - t0Parcial, audioMs);
          decodeDosParciais.registrar(performance.now() - t0Parcial);
          // Regulador: o parcial chega bem mais vezes que o final — a latência dele avisa antes.
          reguladorRef?.current.aoParcial(Math.round(performance.now() - t0Parcial), efeitosDoRegulador);
          if (!seqToSegmentRef.current.has(seq)) return; // já finalizou → o final é autoritativo
          /* A fala fechou enquanto este parcial decodificava: o final (que já está no worker, na
             frente) é quem escreve e quem traduz. Traduzir este texto agora só disputaria o tradutor
             com a tradução do final. */
          if (lastPartialTextRef.current.get(seq) === FALA_FECHADA) return;
          const limpo = naEscritaEscolhida((res.text ?? '').trim(), undefined, hint);
          gravacao?.fim(limpo);
          /* LocalAgreement-2: o prefixo que duas hipóteses seguidas confirmam nunca regride; `clean` é o que se pinta. */
          const la = vivos && limpo ? avancar(agreementPorSeq.get(seq) ?? novoLocalAgreement(), limpo) : null;
          if (la) agreementPorSeq.set(seq, la.estado);
          /* Modos de laboratório (`sem-cauda`, `cauda-decode`): a tela mostra a vista deles, não a do `cauda-token`. */
          const vistaEscolhida = la
            ? vistaDoDecode(modoDeParciais, la, exibidoPorSeq.get(seq) ?? '', mascaraDeParciais)
            : null;
          if (vistaEscolhida) exibidoPorSeq.set(seq, vistaEscolhida.texto);
          const clean = vistaEscolhida ? vistaEscolhida.texto : limpo;
          /* Sem texto: a captura libera o próximo parcial sem esperar os 2 s (`systemAudio.ts`, 5.2). */
          if (!limpo) return false;
          // `sem-cauda` antes de qualquer confirmação: há decode, mas nada a mostrar nem a traduzir (a cota do parcial fica gasta).
          if (!clean) return;
          const indiceDoParcial = capMetrics.partial(seq);
          // Só números (`frasy:parcial`): quantas palavras, nunca o texto. Sem LocalAgreement ainda, nada confirmado.
          marcarParcial({
            motor: viaParakeet ? 'parakeet' : 'local',
            indice: indiceDoParcial,
            palavras: tokenizar(clean).length,
            confirmadas: la ? tokenizar(la.confirmado).length : 0,
          });
          // No quadro seguinte, junto com o que mais chegar nele (ver `falasNoQuadro`). Com `parciais_vivos`, também pelo limitador (V4).
          const naTela: ParcialNaTela = { originalText: clean, ...(la ? { textoConfirmado: la.confirmado } : {}) };
          if (vivos) pintarParcialLimitado(seq, uttId, naTela);
          else pintarParcial(uttId, naTela);
          /* TRADUÇÃO INCREMENTAL (flags `traducao_incremental` + `parciais_vivos`): só o texto CONFIRMADO vai ao tradutor,
             NO LUGAR do caminho abaixo (os dois dividem o ordenador; o segundo seria descartado). A cadência (janela
             de 1,2 s, teto da sessão, sem repetir) é do `lerConfirmado`. Só motor local, no `traducaoDaFala`. */
          const incremental = !!la && flagLigada(FLAG_TRADUCAO_INCREMENTAL);
          /* TRADUÇÃO PARCIAL ESTÁVEL (chave `parcialTraduzido`, só no intérprete): traduz o trecho só
             quando duas leituras seguidas coincidem numa fronteira de oração, 1 vez por 1,2 s. Desligada, o
             caminho abaixo é o de sempre. O parcial segue `descartarSeOcupado` (local, nunca à nuvem) e
             nunca avisa o final: a voz só lê o que o final traduz. */
          const estavel =
            !incremental && parcialEstavelLigado()
              ? tradutorDeParciais(lastPartialTextRef).ler(uttId, clean, performance.now())
              : undefined;
          if (incremental) {
            lastPartialTextRef.current.set(seq, clean);
            const confirmado = tradutorDeParciais(lastPartialTextRef).lerConfirmado(
              uttId,
              la.confirmado,
              performance.now(),
            );
            if (confirmado !== null)
              translateSegment(uttId, confirmado, from, to, {
                falada: faladaDaFonte(),
                incremental: true,
                textoConfirmado: confirmado,
              });
          } else if (estavel !== undefined) {
            lastPartialTextRef.current.set(seq, clean);
            if (estavel !== null)
              translateSegment(uttId, estavel, from, to, { descartarSeOcupado: true, falada: !isSys });
          } else if (lastPartialTextRef.current.get(seq) !== clean) {
            lastPartialTextRef.current.set(seq, clean);
            // `descartarSeOcupado`: já há tradução em voo para este balão → não pede outra. Cada
            // refinamento do parcial custava uma chamada de MT que o refinamento seguinte jogava
            // fora; o final sempre traduz, então nenhuma legenda deixa de existir por causa disto.
            translateSegment(uttId, clean, from, to, { descartarSeOcupado: true, falada: faladaDaFonte() });
          }
        })
        .catch(() => {
          capMetrics.saturated(seq);
        });
    };

    /**
     * FINAL ESPECULATIVO (~450 ms de silêncio, VAD ainda aberto): o decode do final começa já, sobre a
     * janela que o VAD vai entregar. Só no STT LOCAL — na nuvem cada pedido custa (mínimo de 10 s), e
     * uma respiração no meio da frase viraria uma cobrança. Sem streaming na tela: a pessoa pode ainda
     * estar falando; o texto aparece quando o VAD confirmar o fim, ou, com `legenda_antecipada`, assim que o decode acaba
     * (`mostrarAntecipado`).
     */
    const onFinalEspeculativo = (pcm: Float32Array, sr: number, rawSeq: number): FinalEspeculativo | null => {
      const seq = rawSeq + offset;
      if (!modelReadyRef.current || suppressedSeqsRef.current.has(seq)) return null;
      if (gateway.stt.finalNaNuvem()) {
        /* O final é da nuvem, e ela só ouve a fala inteira. O aparelho mostra a leitura dele enquanto ela não responde. */
        if (flagLigada(FLAG_LEGENDA_ANTECIPADA) && querParcial() && !perfModeRef.current && !aparelhoLeve())
          void gateway.stt
            .transcribePartial(pcm, sr, { languageHint: dicaDoParcial(seq) })
            .then((r) => r && mostrarAntecipado(seq, r))
            .catch(() => {});
        return null;
      }
      /* ONDE O APARELHO NÃO ACOMPANHA, NÃO ESPECULA ("Grátis sem travar", A5). A especulação é um decode
         a mais toda vez que a pessoa só respirou (a fala volta e ele vai fora). No aparelho leve, com os
         parciais cortados pelo regulador ou no modo desempenho, esse decode é o que falta para o final
         chegar a tempo; o final continua saindo quando o VAD fecha a fala, ~0,38 s depois. */
      if (perfModeRef.current || reguladorRef?.current.parciaisCortados || aparelhoLeve()) return null;
      const { hint } = langs(seq);
      const ctl = new AbortController();
      const t0 = performance.now();
      const promessa = gateway.stt.transcribePcm(pcm, sr, {
        languageHint: hint,
        signal: ctl.signal,
        ...(confereOIdioma(seq) ? { conferirIdioma: true } : {}),
      });
      void promessa.then(
        (r) => {
          decodeDosFinais.registrar(performance.now() - t0);
          if (!ctl.signal.aborted) mostrarAntecipado(seq, r);
        },
        () => {},
      );
      promessa.catch(() => {
        /* cancelado (a fala continuou) ou falhou: quem usar a promessa trata */
      });
      return { promessa, cancelar: () => ctl.abort() };
    };

    /**
     * O TEXTO DO FIM VAI À TELA JÁ (flag `legenda_antecipada`): é o mesmo decode que o final vai usar, então, se a pessoa parou mesmo, nada muda
     * quando o VAD fecha a fala; se ela voltou a falar, foi só mais um parcial. A tradução também começa agora, só no aparelho, e o final a
     * aproveita (`adiantadas`, em `traducaoDaFala`). O que o final pode recusar fica de fora: turno do intérprete (confere o idioma do lado),
     * idioma ainda desconhecido e texto que parece laço de repetição.
     */
    const mostrarAntecipado = (seq: number, r: SttFinal): void => {
      if (!flagLigada(FLAG_LEGENDA_ANTECIPADA)) return;
      const uttId = seqToSegmentRef.current.get(seq);
      if (!uttId || lastPartialTextRef.current.get(seq) === FALA_FECHADA || suppressedSeqsRef.current.has(seq)) return;
      if (confereOIdioma(seq) || automaticoDoInterprete() || (virtual() && virtualDetecta())) return;
      const { hint, from, to } = langs(seq);
      const texto = textoDoFinal(r, hint);
      if (!texto) return;
      if (avaliarTrechoStt({ compressionRatio: razaoDeCompressaoAproximada(texto) }).veredicto !== 'ok') return;
      soltarLimitador(seq);
      const vivos = parcialVivoNaRota(hint);
      const naTela: ParcialNaTela = { originalText: texto, ...(vivos ? { textoConfirmado: texto } : {}) };
      if (vivos) pintarParcialVivo(seq, uttId, naTela);
      else pintarParcial(uttId, naTela);
      lastPartialTextRef.current.set(seq, texto);
      const origem = from || baseLang(r.language || '') || idiomaObservadoRef.current || hint;
      if (origem)
        translateSegment(uttId, texto, origem, to, {
          descartarSeOcupado: true,
          antecipada: true,
          falada: faladaDaFonte(),
        });
    };
    /** O texto de um decode final como ele vai à tela: a escrita escolhida e, na rota inteligente, os nomes da conversa. */
    const textoDoFinal = ({ text, language }: Pick<SttFinal, 'text' | 'language'>, hint: string): string => {
      const dita = naEscritaEscolhida((text ?? '').trim(), language, hint);
      return rotaInteligenteLigada() ? nomesDaConversa.corrigir(dita) : dita;
    };

    /** O turno por toque do Intérprete: o idioma do lado é conferido no áudio (conversa-de-verdade, 3.1). */
    const confereOIdioma = (seq: number): boolean =>
      !isSys && !virtual() && !automaticoDoInterprete() && !!direcaoDoLado(seq);

    // Fim da fala → decode FINAL (autoritativo) → commit do texto + tradução.
    const onUtterance = (
      pcm: Float32Array,
      sr: number,
      rawSeq: number,
      especulacao?: EspeculacaoDoFinal,
      /** O trecho guardado durante o download, com a direção de quando foi dito (`flushPendingUtterances`). */
      guardado?: Pick<EnunciadoPendente, 'direcao'>,
    ) => {
      // O decode especulativo feito sobre ESTE pcm (conferido pela captura) é o final.
      const especulativo = (especulacao as FinalEspeculativo | undefined)?.promessa;
      // anti-eco: o enunciado inteiro era o NOSSO TTS voltando — descarta e limpa.
      if (suppressedSeqsRef.current.has(rawSeq + offset)) {
        suppressedSeqsRef.current.delete(rawSeq + offset);
        clog('anti-eco: enunciado', rawSeq + offset, source, 'descartado (era o TTS do app)');
        return;
      }
      if (!modelReadyRef.current) {
        /* A direção (e o turno) de AGORA, que é o instante em que a pessoa falou. */
        const direcao = direcaoDoLado(rawSeq + offset);
        direcoesPorSeq.delete(rawSeq + offset);
        // NÃO descarta: guarda o enunciado e transcreve assim que o modelo ficar pronto.
        // Limite de ~24 trechos (~2 min de fala) para não crescer sem fim se a carga travar.
        const guardou = pendingUtterancesRef.current.length < 24;
        if (guardou) {
          pendingUtterancesRef.current.push({ pcm: pcm.slice(), sr, rawSeq, source, direcao });
          /* A tela conta as falas guardadas enquanto baixa (carga-rapida-no-celular, 4.1). */
          const guardadas = pendingUtterancesRef.current.length;
          setModelPrep((s) => (s ? { ...s, trechosGuardados: guardadas } : s));
          clog(
            'modelo ainda carregando, trecho',
            rawSeq,
            source,
            'GUARDADO p/ transcrever depois (',
            pendingUtterancesRef.current.length,
            'na fila)',
          );
          if (pendingUtterancesRef.current.length === 1) {
            setFeedbackMsg(
              'O modelo ainda está carregando, sua fala está sendo GUARDADA e será transcrita assim que ele ficar pronto.',
            );
            setTimeout(() => setFeedbackMsg(''), 5000);
          }
        } else {
          clog('modelo ainda carregando, fila cheia, trecho', rawSeq, source, 'descartado');
        }
        /* O TURNO DO INTÉRPRETE ACABA AQUI, com ou sem modelo (conversa-de-verdade, 4.1): o mesmo silêncio que
           fecha a fala fecha o microfone, e a fala fica guardada. Sem isto o microfone seguia aberto até um toque
           a mais (CONV-09). A tradução vem quando o reconhecimento ficar pronto; o trecho que não coube na fila
           não terá tradução, e o intérprete devolve a vez. */
        if (direcao && !isSys && captureScenarioRef.current === 'interprete')
          aoFimDaFala?.({
            segId: `${idPrefix}-${rawSeq + offset}`,
            source,
            lado: direcao.lado,
            ...(direcao.turno !== undefined ? { turno: direcao.turno } : {}),
            ...(guardou ? {} : { semTexto: true }),
          });
        return;
      }
      const seq = rawSeq + offset;
      const uttId = seqToSegmentRef.current.get(seq) ?? `${idPrefix}-${seq}`;
      /* O trecho guardado vale a direção de quando foi dito, não a de agora. */
      if (guardado?.direcao) direcoesPorSeq.set(seq, guardado.direcao);
      /* O lado desta fala (o do começo, se o VAD o viu; senão o de agora) — e ele sai do mapa: daqui
         em diante a direção vai nas variáveis deste final. */
      const doLado = direcaoDoLado(seq);
      const idiomasDaFala = langs(seq);
      const conferir = confereOIdioma(seq);
      /* Esta fala é do automático: o lado e a direção saem do idioma medido, no final. */
      const falaAutomatica = !doLado && automaticoDoInterprete() && !!ladoDaFalaAutomatica;
      direcoesPorSeq.delete(seq);
      capMetrics.speechEnd(seq);
      /** O que a tela já mostra desta fala: o decode do final não a encolhe para crescer de novo. */
      const jaNaTela = lastPartialTextRef.current.get(seq) ?? '';
      // Daqui até o resultado do final, nenhum parcial desta fala decodifica nem traduz.
      lastPartialTextRef.current.set(seq, FALA_FECHADA);
      soltarLimitador(seq);
      gravadorDeHipoteses().fechada(seq);
      clog('enunciado', source, '(seq', seq, ') →', pcm.length, 'amostras @', sr, 'Hz, decode final');
      // O áudio real da fala, para "Ouvir" onde não há voz de leitura (só guarda quando ligado).
      guardarAudioDaFala(uttId, pcm, sr);
      setSpeechSegments((prev) =>
        prev.some((s) => s.id === uttId)
          ? prev
          : [
              ...prev,
              {
                id: uttId,
                speakerId: speakerIdFor(),
                source,
                timestamp: formatTime(timerRef.current),
                originalText: '',
                translatedText: marcadorPrevisto('', idiomasDaFala),
                words: [],
                isPartial: true,
                tStartMs: nowRel(),
                ...(doLado ? { lado: doLado.lado, ...(doLado.dono ? { dono: doLado.dono } : {}) } : {}),
              },
            ],
      );
      /* A fala ACABOU (o VAD fechou): no intérprete é aqui que o microfone fecha — a voz que lê a
         tradução vem depois, e o guarda de eco cobre a cauda. */
      aoFimDaFala?.({
        segId: uttId,
        source,
        ...(doLado ? { lado: doLado.lado, ...(doLado.turno !== undefined ? { turno: doLado.turno } : {}) } : {}),
      });
      /* A DICA DE TOM do falante (voz por falante): síncrona, só se o lado ainda espera, e o PCM não sai daqui. */
      if (doLado && precisaMedirFalante?.(doLado.lado)) {
        try {
          medirFalante?.(doLado.lado, pcm, sr);
        } catch {
          /* sem estimativa, a voz de sempre lê */
        }
      }

      // IDENTIFICAÇÃO DE VOZ (paralela ao decode; nunca atrasa a legenda): quem falou?
      // Só nas vozes do SISTEMA em Conversa — a sua voz já é "Você" por definição.
      if (isSys && captureScenarioRef.current === 'conversation' && speakerAutoIdRef.current) {
        void embedUtterance(pcm, sr).then((emb) => {
          if (!emb) {
            // Curto demais p/ identificar → herda a última voz (é quase sempre a mesma pessoa
            // terminando a frase). Sem voz anterior, fica no genérico "Outros".
            const inherit = lastVoiceIdRef.current;
            if (inherit)
              setSpeechSegments((prev) =>
                prev.map((s) => (s.id === uttId && s.speakerId === 'system' ? { ...s, speakerId: inherit } : s)),
              );
            return;
          }
          const { clusterId, isNew, provisional, promoted, uncertain, similarity, merged } =
            clustererRef.current.assign(emb);

          // VOZ PROVISÓRIA: ainda não é uma pessoa na tela. A fala fica com a voz anterior (ou no
          // genérico) e é GUARDADA sob este id; se uma segunda fala confirmar, ela é reetiquetada.
          // É o que impede um trecho ruidoso isolado de virar "Pessoa 5" para sempre.
          if (provisional) {
            clog('voz nova PROVISÓRIA', clusterId, '(sim', similarity.toFixed(2), '), aguarda confirmação');
            const pendentes = provisionalUttsRef.current.get(clusterId) ?? [];
            pendentes.push(uttId);
            provisionalUttsRef.current.set(clusterId, pendentes);
            const heranca = lastVoiceIdRef.current;
            if (heranca)
              setSpeechSegments((prev) =>
                prev.map((s) => (s.id === uttId && s.speakerId === 'system' ? { ...s, speakerId: heranca } : s)),
              );
            return;
          }

          const vid = ensureVoiceProfile(clusterId);
          lastVoiceIdRef.current = vid;
          if (isNew) clog('voz NOVA identificada → Pessoa', clusterId, '(sim', similarity.toFixed(2), ')');
          else if (uncertain)
            clog(
              'voz em DÚVIDA (sim',
              similarity.toFixed(2),
              ') → atribuída a Pessoa',
              clusterId,
              'sem alterar a referência',
            );
          if (promoted) clog('voz provisória CONFIRMADA → Pessoa', promoted);

          // Falas guardadas enquanto a voz era provisória agora passam a ser dela.
          const guardadas = promoted ? (provisionalUttsRef.current.get(promoted) ?? []) : [];
          if (promoted) provisionalUttsRef.current.delete(promoted);

          setSpeechSegments((prev) => {
            let next = prev.map((s) => (s.id === uttId || guardadas.includes(s.id) ? { ...s, speakerId: vid } : s));
            // FUSÃO: pessoas que se revelaram a mesma voz. Reetiqueta o que já está na tela —
            // é assim que os fantasmas do começo da conversa desaparecem sozinhos.
            for (const { from, into } of merged) {
              next = next.map((s) => (s.speakerId === `voice_${from}` ? { ...s, speakerId: `voice_${into}` } : s));
            }
            return next;
          });

          if (merged.length) {
            for (const { from, into } of merged) {
              clog('vozes fundidas: Pessoa', from, '→ Pessoa', into, '(eram a mesma pessoa)');
              if (lastVoiceIdRef.current === `voice_${from}`) lastVoiceIdRef.current = `voice_${into}`;
            }
            const mortos = new Set(merged.map((m) => `voice_${m.from}`));
            setSpeakerProfiles((prev) => prev.filter((p) => !mortos.has(p.id)));
            setFeedbackMsg(`Vozes parecidas foram unidas, agora são ${clustererRef.current.count} pessoa(s).`);
            setTimeout(() => setFeedbackMsg(''), 4000);
          }
        });
      }

      const { hint, from, to } = idiomasDaFala;
      const t0 = performance.now();
      const audioMs = Math.round((pcm.length / sr) * 1000);
      const queueDepth = gateway.stt.pendingCount();
      /* CONTEXTO para a nuvem: a última final DESTA fonte, se foi no idioma que estamos pedindo
         agora (sem dica = idioma desconhecido = sem prompt; ver `promptDeStt.ts`). */
      const prompt = contextoDoSttRef?.current.promptPara(source, hint);
      if (especulativo) clog('final', source, '(seq', seq, ') aproveita o decode especulativo');
      (
        especulativo ??
        gateway.stt.transcribePcm(pcm, sr, {
          languageHint: hint,
          prompt,
          // A nuvem do site devolve a tradução na mesma viagem (o aparelho fraco não traduz sozinho).
          traduzirPara: to || undefined,
          ...(conferir ? { conferirIdioma: true } : {}),
          // STREAMING: mostra os tokens do decode final crescendo no balão em tempo real — um
          // setState por quadro, não um por token (ver `falasNoQuadro`); o final vem por `agora`.
          onUpdate: (streamed) => {
            const partial = (streamed ?? '').trim();
            if (!partial || partial.length < jaNaTela.length || !seqToSegmentRef.current.has(seq)) return;
            /* O decode final passa a mandar no texto: o parcial vivo (V6) sai do armazém para não cobri-lo. */
            limparParcialVivo(uttId);
            falasNoQuadro((prev) =>
              prev.map((s) => (s.id === uttId && s.isPartial ? { ...s, originalText: partial } : s)),
            );
          },
        })
      )
        /* PORTA DE QUALIDADE DO STT (harness §5, leve): o worker não devolve logprobs, então o sinal
           é a razão de compressão aproximada do TEXTO (laço de repetição). Final LOCAL que parece
           ruim sobe à nuvem SÓ ESTE trecho — para quem tem transcrição de nuvem no plano e consentiu
           (o gateway confere). Grátis fica com o local; 'silencio' (sem logprob, hoje não ocorre) sai. */
        .then(async (r): Promise<SttFinal> => {
          // "Aparelho primeiro": a histerese do áudio difícil conta esta fala ANTES da porta subir o trecho.
          contarAudioDificil(r, audioMs);
          sombraDoRoteador.alimentar?.({
            engine: r.engine,
            // Só o final LOCAL mede o aparelho (como o regulador); o da nuvem mede a rede.
            rtf: r.engine !== 'groq-whisper' && r.decodeMs !== undefined && audioMs > 0 ? r.decodeMs / audioMs : null,
            fila: queueDepth,
            confianca: r.confidence ?? null,
          });
          const texto = (r.text ?? '').trim();
          if (!texto || r.engine === 'groq-whisper') return r;
          const porta = avaliarTrechoStt({ compressionRatio: razaoDeCompressaoAproximada(texto) });
          if (porta.veredicto === 'silencio') return { ...r, text: '' };
          if (porta.veredicto !== 'subir' || !(getEntitlements().managedCloudStt || creditosAbremANuvem())) return r;
          const nuvem = await gateway.stt
            .transcribePcmNaNuvem(pcm, sr, { languageHint: hint, prompt })
            .catch(() => null);
          if (!nuvem?.text?.trim()) return r;
          capMetrics.escalada('stt');
          clog('porta do STT: trecho', seq, 'subiu à nuvem (', porta.motivos.join(','), ')');
          return nuvem;
        })
        .then(({ text, engine, language, confiancaDoIdioma, alucinacaoDescartada, idiomaConferido }) => {
          const clean = textoDoFinal({ text, language }, hint);
          if (!clean && alucinacaoDescartada) {
            capMetrics.alucinacao();
            capMetrics.falhaDaLegenda(uttId); // descartada pelo filtro: fora do percentil, conta em `falhas`
          }
          const decodeMs = Math.round(performance.now() - t0);
          clog(
            'Whisper final',
            source,
            '(seq',
            seq,
            ',',
            decodeMs,
            'ms,',
            engine ?? '?',
            ') →',
            clean ? JSON.stringify(clean).slice(0, 80) : '(vazio)',
          );
          gravadorDeHipoteses().final(seq, clean);
          seqToSegmentRef.current.delete(seq);
          lastPartialTextRef.current.delete(seq);
          agreementPorSeq.delete(seq);
          exibidoPorSeq.delete(seq);
          soltarLimitador(seq);
          encerrarParcialVivo(seq);
          tradutorDeParciais(lastPartialTextRef).encerrar(uttId);
          /* REGULADOR: só o final LOCAL mede o aparelho (o da nuvem mede a rede). A latência é a
             do fim da fala ao texto — o decode mais a espera na fila, como no `capMetrics`. */
          if (reguladorRef && engine !== 'groq-whisper' && audioMs > 0) {
            reguladorRef.current.aoFinal(
              {
                rtf: decodeMs / audioMs,
                filaPendente: queueDepth,
                latenciaMs: decodeMs,
                modoSoOuvir: sistemaAtivo?.() ?? isSys,
              },
              efeitosDoRegulador,
            );
          }
          if (!clean) {
            /* Final vazio: o decode COMPLETO do trecho não achou fala. Antes, se um parcial já tinha
               mostrado texto, ele era COMMITADO "para evitar flicker", e era assim que uma frase
               inventada sobre ruído ficava na tela para sempre. O final é a leitura melhor; se ele
               diz vazio, o parcial era alucinação e sai. */
            capMetrics.final(seq, { decodeMs, queueDepth, text: '', audioMs, engine });
            clog('Whisper final vazio → parcial descartado (seq', seq, ')');
            setSpeechSegments((prev) => prev.filter((s) => s.id !== uttId));
            /* O fim desta fala já foi anunciado (o intérprete fechou o microfone e espera a tradução):
               sem texto não há tradução, e ele precisa saber para devolver a vez. */
            aoFimDaFala?.({ segId: uttId, source, semTexto: true });
            return;
          }
          /* FORA DO PAR (conversa-de-verdade, 3.2): a fala do turno saiu noutro idioma. Ela fica na tela com o pedido
             para repetir, sem tradução e sem leitura; a tradução que sairia dela seria inventada (CONV-03). */
          const foraDoPar = conferir ? idiomaForaDoPar({ esperado: from, conferido: idiomaConferido, audioMs }) : null;
          if (foraDoPar) {
            capMetrics.semTraducaoDaLegenda(uttId);
            capMetrics.final(seq, { decodeMs, queueDepth, text: clean, audioMs, engine });
            clog(
              'intérprete: fala',
              seq,
              'fora do par: o lado é',
              from,
              ', o áudio parece',
              foraDoPar,
              `(${Math.round((idiomaConferido?.confianca ?? 0) * 100)}%)`,
            );
            setSpeechSegments((prev) =>
              prev.map((s) =>
                s.id === uttId
                  ? {
                      ...s,
                      originalText: clean,
                      translatedText: '',
                      semTraducao: true,
                      foraDoPar: { detectado: foraDoPar },
                      words: [],
                      isPartial: false,
                      tEndMs: nowRel(),
                      lang: foraDoPar,
                      engine,
                    }
                  : s,
              ),
            );
            aoFimDaFala?.({ segId: uttId, source, semTexto: true });
            return;
          }
          /* O IDIOMA DEIXOU DE FICAR NA FRENTE DO TEXTO.
             Antes, `await detectLanguage(clean)` acontecia ANTES de commitar a legenda e de pedir
             a tradução: toda fala esperava a detecção, e a PRIMEIRA esperava também a criação do
             detector on-device do navegador. Agora o texto vai para a tela imediatamente.

             E há uma fonte melhor que o detector de texto: o `language` que o motor devolve. O
             Whisper de nuvem identifica o idioma dentro do decode, a partir do ÁUDIO, não do
             texto. Fala curta ("Vale, vamos") não dá sinal para palavras-função, e era exatamente
             onde a identificação falhava. Medido pelo áudio, dá. */
          const idiomaDoMotor = baseLang(language || '');
          // Janela desta fala, para o detector de vazamento (sistema fecha a sua; mic lê a sua).
          const agora = Date.now();
          if (isSys) {
            const ini = sysAbertasRef.current.get(seq) ?? agora - audioMs;
            sysAbertasRef.current.delete(seq);
            sysFalasRef.current.push({ inicioMs: ini, fimMs: agora });
            if (sysFalasRef.current.length > 40) sysFalasRef.current.splice(0, sysFalasRef.current.length - 40);
          }
          const micJanela: Intervalo = { inicioMs: micInicioRef.current.get(seq) ?? agora - audioMs, fimMs: agora };
          micInicioRef.current.delete(seq);
          capMetrics.final(seq, { decodeMs, queueDepth, text: clean, audioMs, engine });
          /* Vira o contexto do próximo trecho desta fonte. A fala do MIC no cenário conversa espera
             o veredicto de vazamento: se era a caixa de som entrando pelo microfone, não é a SUA
             fala e não pode virar o contexto dela. */
          const registrarContexto = () =>
            contextoDoSttRef?.current.registrar(source, clean, from || idiomaDoMotor || hint);
          if (isSys || captureScenarioRef.current !== 'conversation') registrarContexto();
          /* A TRADUÇÃO PARCIAL NÃO SOME NO FINAL. O balão volta a "…" (é o que diz a todo o resto que a
             tradução do final está a caminho: degradar, ficar pendente, retraduzir), mas a tradução parcial
             que estava na tela vai junto, à parte: a legenda a mantém até a do final chegar. Antes a tela
             voltava ao original e trocava de novo, três trocas por fala. */
          const marcador = marcadorPrevisto(idiomaDoMotor, idiomasDaFala);
          setSpeechSegments((prev) =>
            prev.map((s) =>
              s.id === uttId
                ? {
                    ...s,
                    originalText: clean,
                    translatedText: marcador,
                    ...(marcador === '…' && s.isPartial && ehTraducaoParcial(s.translatedText)
                      ? { traducaoProvisoria: s.translatedText }
                      : {}),
                    words: wordsFromText(clean, from || idiomaDoMotor || sourceLang),
                    isPartial: false,
                    tEndMs: nowRel(),
                    lang: from || idiomaDoMotor || undefined,
                    engine,
                  }
                : s,
            ),
          );

          /** Alimenta o perfil da sessão e devolve o idioma desta fala ('' = não descobrimos). */
          const observarIdioma = async (): Promise<string> => {
            // Idioma medido pelo motor dispensa o detector de texto — é medição, não palpite.
            let detectado = idiomaDoMotor;
            if (!detectado) {
              try {
                detectado = baseLang((await detectLanguage(clean))?.lang || '');
              } catch {
                /* '' = desconhecido */
              }
            }
            if (!isSys || !detectado) return detectado;
            // Alimenta o "idioma dominante da conversa" (destino da SUA fala no multi-idioma).
            dominantLangRef.current.push(detectado);
            // E o PERFIL ADAPTATIVO, que é quem transforma detecções soltas em conclusão: ele
            // resiste ao tropeço isolado (histerese) e é lido pela interface e pela tradução.
            const antes = perfilIdiomaRef.current.observado();
            /* QUANTO ESTA DETECÇÃO PESA (`pesoDaDeteccao`): o Whisper local agora mede o idioma
               pelo áudio no "Detectar", mas em trecho curto ou com pouca confiança ele erra; aí a
               fala entra como evidência fraca e não decide o perfil sozinha. Texto do whisper-local
               sem dica e sem idioma medido segue suspeito, como antes. Quando o perfil converge, a
               dica fica travada no idioma observado (histerese) e a detecção por trecho some. */
            const peso = pesoDaDeteccao({ idiomaDoMotor, confiancaDoIdioma, audioMs, engine, hint });
            perfilIdiomaRef.current.observar(detectado, peso);
            const leitura = perfilIdiomaRef.current.ler();
            /* O ESTADO DO PERFIL VAI PARA O LOG SEMPRE, não só quando muda o destino da tradução.
               Antes ele só aparecia no caso "redirecionado", num vídeo em espanhol com usuário em
               português não há redirecionamento, então o perfil trabalhava em silêncio absoluto. */
            if (leitura.idioma !== antes) {
              clog(
                'perfil de idioma:',
                antes || '(ouvindo)',
                '→',
                leitura.idioma,
                `(${Math.round(leitura.confianca * 100)}% de ${leitura.amostras} falas)`,
              );
            }
            if (leitura.estado === 'convergido' && leitura.idioma !== idiomaObservadoRef.current) {
              setIdiomaObservado(leitura.idioma);
            }
            return detectado;
          };

          /** SUA VOZ no cenário conversa: é vazamento da caixa de som? E você fala mesmo o idioma configurado? */
          const avaliarFalaDoMic = async (): Promise<boolean> => {
            let det = idiomaDoMotor;
            if (!det) {
              try {
                det = baseLang((await detectLanguage(clean))?.lang || '');
              } catch {
                /* '' */
              }
            }
            const idiomaDoSistema = idiomaObservadoRef.current || baseLang(targetLangRef.current);
            const abertas = [...sysAbertasRef.current.values()].map((ini) => ({ inicioMs: ini, fimMs: Date.now() }));
            const { veredicto, fracao } = classificarVazamento({
              idiomaDetectado: det || null,
              idiomaDoMic: from || baseLang(sourceLangRef.current),
              idiomaDoSistema,
              mic: micJanela,
              falasDoSistema: [...sysFalasRef.current, ...abertas],
            });
            if (veredicto === 'vazamento') {
              clog(
                'vazamento: fala do mic soa como',
                det,
                'com',
                Math.round(fracao * 100) + '% sobre o sistema → descartada (seq',
                seq,
                ')',
              );
              capMetrics.drop(seq);
              setSpeechSegments((prev) => prev.filter((s) => s.id !== uttId));
              aoFimDaFala?.({ segId: uttId, source, semTexto: true });
              if (!avisoVazamentoRef.current) {
                avisoVazamentoRef.current = true;
                setFeedbackMsg(
                  'O microfone está captando o áudio da chamada. Use fone de ouvido para a sua fala sair limpa.',
                );
                setTimeout(() => setFeedbackMsg(''), 9000);
              }
              return false;
            }
            if (det) {
              perfilMicRef.current.observar(det, 1);
              const leitura = perfilMicRef.current.ler();
              const configurado = baseLang(sourceLangRef.current);
              if (leitura.estado === 'convergido' && leitura.idioma !== configurado && !avisoIdiomaMicRef.current) {
                avisoIdiomaMicRef.current = true;
                clog('perfil do mic convergiu em', leitura.idioma, 'mas "eu falo" está', configurado);
                setFeedbackMsg(
                  `Você parece falar ${langLabel(leitura.idioma)}, mas "Eu falo" está em ${langLabel(configurado)}. Ajuste no seletor de idiomas para a transcrição melhorar.`,
                );
                setTimeout(() => setFeedbackMsg(''), 9000);
              }
            }
            return true;
          };

          if (virtual() && virtualDetecta()) {
            /* CONVERSA VIRTUAL COM DETECÇÃO: o idioma medido nesta fala diz de onde traduzir; "Eles" podem
               trocar de idioma de uma fala para outra, e a minha resposta segue o último. */
            const idiomas = { meu: baseLang(sourceLangRef.current), outro: baseLang(targetLangRef.current) };
            void (async () => {
              let idiomaDoTexto = '';
              const conhecidos = [idiomas.meu, idiomas.outro, ...idiomasDaVirtual.ouvidos];
              if (!idiomaDoMotor || !conhecidos.includes(idiomaDoMotor)) {
                try {
                  idiomaDoTexto = baseLang((await detectLanguage(clean))?.lang || '');
                } catch {
                  /* '' = o detector não soube */
                }
              }
              const d = decidirNaVirtual(
                isSys ? 'eles' : 'voce',
                {
                  idiomaDoMotor,
                  ...(confiancaDoIdioma !== undefined ? { confianca: confiancaDoIdioma } : {}),
                  idiomaDoTexto,
                  audioMs,
                },
                idiomas,
                idiomasDaVirtual,
              );
              idiomasDaVirtual = d.estado;
              clog('conversa virtual:', isSys ? 'Eles' : 'Você', 'em', d.de, '→', d.para, d.palpite ? '(palpite)' : '');
              setSpeechSegments((prev) =>
                prev.map((s) =>
                  s.id === uttId
                    ? {
                        ...s,
                        lang: d.de,
                        paraLang: d.para,
                        semTraducao: d.semTraducao,
                        words: wordsFromText(clean, d.de),
                        translatedText: d.semTraducao ? '' : marcadorDeTraducao(d.de, d.para),
                      }
                    : s,
                ),
              );
              translateSegment(uttId, clean, d.de, d.para, { falada: true });
            })();
            return;
          }
          if (falaAutomatica && ladoDaFalaAutomatica) {
            /* AUTOMÁTICO DO INTÉRPRETE: o idioma medido diz o lado. O detector de TEXTO só entra quando
               o do motor não é um dos dois da conversa (fala curta: o Whisper troca idiomas vizinhos). */
            const doPar = [baseLang(sourceLangRef.current), baseLang(targetLangRef.current)];
            void (async () => {
              let idiomaDoTexto = '';
              if (!idiomaDoMotor || !doPar.includes(idiomaDoMotor)) {
                try {
                  idiomaDoTexto = baseLang((await detectLanguage(clean))?.lang || '');
                } catch {
                  /* '' = o detector não soube */
                }
              }
              const d = ladoDaFalaAutomatica(uttId, {
                idiomaDoMotor,
                ...(confiancaDoIdioma !== undefined ? { confianca: confiancaDoIdioma } : {}),
                idiomaDoTexto,
                audioMs,
              });
              if (!d) return;
              clog('intérprete automático: fala', seq, 'em', d.de, '→ lado', d.lado, ', traduz para', d.para);
              setSpeechSegments((prev) =>
                prev.map((s) =>
                  s.id === uttId
                    ? {
                        ...s,
                        lado: d.lado,
                        ...(d.palpite ? { ladoPalpite: true } : {}),
                        lang: d.de,
                        words: wordsFromText(clean, d.de),
                        translatedText: marcadorDeTraducao(d.de, d.para),
                      }
                    : s,
                ),
              );
              translateSegment(uttId, clean, d.de, d.para, { falada: true });
            })();
            return;
          }
          if (from) {
            // Idioma FIXO: não há o que observar nem por que esperar.
            if (!isSys && captureScenarioRef.current === 'conversation') {
              void avaliarFalaDoMic().then((ok) => {
                if (!ok) return;
                registrarContexto();
                translateSegment(uttId, clean, from, to, { falada: true });
              });
              return;
            }
            translateSegment(uttId, clean, from, to, { falada: faladaDaFonte() });
            return;
          }
          /* SUA fala no "Detectar" também vira contexto: é o idioma MEDIDO desta fala que os parciais da
             sua próxima fala usam como dica provisória (ver `onPartialAudio`). */
          if (!isSys && captureScenarioRef.current === 'conversation') registrarContexto();
          /* A detecção só volta a SEGURAR a tradução no caso frio em que ela é a única fonte de
             origem, nem o motor informou, nem o perfil convergiu. Sem origem, três dos quatro
             tradutores se recusam a atuar (`supports()` exige o par), e sobra só o LLM do
             servidor: esperar alguns milissegundos ali compra a cascata inteira. Fora desse caso,
             a tradução parte na hora e a observação corre por fora. */
          const origemConhecida = idiomaDoMotor || idiomaObservadoRef.current;
          if (origemConhecida) {
            translateSegment(uttId, clean, origemConhecida, to, { falada: faladaDaFonte() });
            void observarIdioma().then((d) => {
              if (d && d !== idiomaDoMotor) {
                setSpeechSegments((prev) => prev.map((s) => (s.id === uttId ? { ...s, lang: d } : s)));
              }
            });
            return;
          }
          void observarIdioma().then((d) => {
            if (d) setSpeechSegments((prev) => prev.map((s) => (s.id === uttId ? { ...s, lang: d } : s)));
            translateSegment(uttId, clean, d, to, { falada: faladaDaFonte() });
          });
        })
        .catch((err) => {
          clog('Whisper final', source, '(seq', seq, ') ERRO:', String(err));
          // A transcrição falhou: o intérprete não fica esperando uma tradução que não vem.
          aoFimDaFala?.({ segId: uttId, source, semTexto: true });
          seqToSegmentRef.current.delete(seq);
          lastPartialTextRef.current.delete(seq);
          agreementPorSeq.delete(seq);
          exibidoPorSeq.delete(seq);
          soltarLimitador(seq);
          encerrarParcialVivo(seq);
          capMetrics.final(seq, { queueDepth });
          setSpeechSegments((prev) =>
            prev.map((s) =>
              s.id === uttId
                ? {
                    ...s,
                    originalText: s.originalText || '(falha na transcrição)',
                    translatedText: s.originalText ? s.translatedText : `(${String(err).slice(0, 80)})`,
                    isPartial: false,
                  }
                : s,
            ),
          );
        });
    };

    return {
      onSpeechStart,
      onFimDaVoz,
      onMisfire,
      onPartialAudio,
      onUtterance,
      onFinalEspeculativo,
      silencioParaAntecipar: () =>
        flagLigada(FLAG_LEGENDA_ANTECIPADA) ? silencioParaAntecipar(decodeDosFinais.mediana()) : undefined,
      querParcial,
      cadenciaDoParcial,
      intervaloDosParciais,
      primeiroParcialComMs,
      maxParciaisPorFala,
    };
  };

  const sysHandlers = makeCaptureHandlers('system');
  const micHandlers = makeCaptureHandlers('mic');

  const flushPendingUtterances = () => {
    const pending = pendingUtterancesRef.current;
    if (!pending.length) return;
    pendingUtterancesRef.current = [];
    setModelPrep((s) => (s?.trechosGuardados ? { ...s, trechosGuardados: 0 } : s));
    clog('modelo pronto, transcrevendo', pending.length, 'trecho(s) guardado(s) durante a carga');
    for (const u of pending) {
      (u.source === 'system' ? sysHandlers : micHandlers).onUtterance(u.pcm, u.sr, u.rawSeq, undefined, {
        direcao: u.direcao ?? null,
      });
    }
  };

  // Prepara os modelos locais (Whisper + opus-mt) com barras honestas, detecção de cache e retry.
  // Nuvem: NÃO baixa modelo nenhum (a transcrição/tradução vai pela chave do usuário).
  const prepareModels = async (opcoes: OpcoesDaPreparacao = {}) => {
    if (getProviderMode() === 'cloud') {
      modelReadyRef.current = true;
      setModelPrep(null);
      return;
    }
    // A-P3-14: na captura dupla (mic + sistema) esta função era chamada DUAS vezes sem guard —
    // as duas resetavam `modelPrep` e sobrescreviam o `onProgress` do adapter, e a barra zerava
    // no meio. O guard é liberado no fim (sucesso ou erro) para o retry continuar possível.
    if (prepareEmVooRef.current) {
      clog('preparação já em andamento, ignorando chamada duplicada');
      return;
    }
    prepareEmVooRef.current = true;
    try {
      await prepareModelsInterno(opcoes);
    } finally {
      prepareEmVooRef.current = false;
    }
  };

  /**
   * O STT local trocou de motor sozinho (a GPU não serviu): a legenda segue, e a pessoa fica sabendo
   * por quê — e o selo passa a dizer o modelo que está de fato rodando.
   */
  const avisarDegradacao = (aviso: AvisoDeDegradacaoDoStt) => {
    clog('STT local degradou:', aviso.motivo, aviso.modeloAntes, '→', aviso.modelo, 'em', aviso.device, aviso.detalhe);
    /* A GPU caiu EM USO (device lost / falta de memória): o modelo de antes vira proibido neste
       aparelho (no próximo trecho medido, pelo regulador) e a escada recomeça do modelo que ficou. */
    const regulador = reguladorRef?.current;
    if (regulador) {
      regulador.reiniciar({ modelo: aviso.modelo, backend: aviso.device }); // `soIngles` fica o da rota
      if (aviso.motivo === 'falha-gpu') regulador.registrarFalha('device-lost', aviso.modeloAntes);
    }
    /* O modelo veio com defeito e a cura do cache não resolveu: o menor assumiu (`whisperLocal.rebaixarModelo`).
       Conta para o time (anônimo) e diz em pt-BR, sem falar de GPU. */
    if (aviso.motivo === 'modelo-corrompido') {
      contarFalha('modelo-corrompido', aviso.modeloAntes);
      setSttRouteLabel(`local · ${aviso.modelo.split('-').pop()}`);
      setFeedbackMsg(
        t('O modelo {antes} veio com defeito e não abriu. A legenda segue com o {modelo}, menor.', {
          antes: nomeLegivelDoModelo(aviso.modeloAntes),
          modelo: nomeLegivelDoModelo(aviso.modelo),
        }),
      );
      setTimeout(() => setFeedbackMsg(''), 9000);
      return;
    }
    setSttRouteLabel(`local · modo compatível (${aviso.modelo.split('-').pop()})`);
    setFeedbackMsg(
      t(
        'A placa de vídeo não pôde ser usada na transcrição. Seguindo no modo compatível ({modelo}): a legenda continua, um pouco mais lenta.',
        {
          modelo: nomeLegivelDoModelo(aviso.modelo),
        },
      ),
    );
    setTimeout(() => setFeedbackMsg(''), 9000);
  };

  /** A rota de STT desta captura (a mesma conta para preparar e para pré-aquecer). */
  const rotaDaCaptura = async () => {
    const listenLang = targetLangRef.current.split('-')[0]; // você OUVE o idioma-alvo
    const myLang = sourceLangRef.current.split('-')[0];

    // ROTEADOR DE MODELO STT: escolhe o motor pela QUALIDADE exigida pelo idioma do
    // conteúdo (inglês → moonshine, que é SÓ inglês; fora dele, Whisper) — nuvem-primeiro quando disponível, senão o
    // melhor modelo local viável no dispositivo. O selo da UI reflete a rota.
    // Pelo funil: sem conta responde 501 → `cloudAvailable=false` → rota local, que é o correto.
    const perfil = await medirPerfilDoDispositivo();
    /* SONDA DO APARELHO (harness adaptativo §2): a rota leva a sonda GUARDADA, se houver (não espera
       medir), e a medida completa + microbenchmark ficam agendadas para o ocioso. Por `import()`:
       a sonda e o benchmark não entram no JS inicial, e nada disso roda na abertura do site. */
    let modSonda: typeof import('../dispositivo/sonda') | null = null;
    const sonda = await import('../dispositivo/sonda')
      .then((m) => {
        modSonda = m;
        /* SEM O MICROBENCHMARK DURANTE A CAPTURA (dono, 22/10/2026): ele (CPU + GPU, segundos de carga)
           disputava os núcleos com o modelo logo no primeiro Iniciar. Fica para o ocioso DEPOIS de sair da
           captura (`agendarBenchmarkDoAparelho`, chamado pela tela ao desmontar); no Quest nunca (lá quem
           mede é a página de diagnóstico, a pedido). Sem benchmark a rota segue pelas outras provas. */
        void m.agendarSondaDoAparelho(undefined, { semBenchmark: true });
        return m.sondaGuardada();
      })
      .catch((erro: unknown) => {
        console.warn('[captura] sonda do aparelho indisponível; rota sem ela', erro);
        return null;
      });
    /* A nuvem do STT responde? (cabeçalho do alívio aceito; no Quest, a função do site) — a MESMA
       pergunta que a oferta do modelo preciso faz na tela (`ofertaDoPreciso.ts`). */
    const cloudAvailable = await nuvemDoSttDisponivel();
    /* O MIC VAI AO WHISPER? Não é mais só a escolha do seletor: sem consentimento (ou no perfil
       Privado) e sem reconhecimento no aparelho, o "navegador" cai no Whisper (`motorDoMicrofone.ts`).
       A sonda guardada responde pelo "no aparelho"; sem ela, conta como indisponível — errar para o
       lado do Whisper só troca o Moonshine pelo Whisper, errar para o outro daria inglês à sua voz. */
    const micVaiAoWhisper =
      micEnabled &&
      escolherMotorDoMic({
        preferido: micEngine,
        webSpeechSuportado:
          typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window),
        noAparelho: disponibilidadeDaSondaParaIdioma(sourceLangRef.current, sonda?.sinais?.sttNoAparelho),
        bipaAoReligar: webSpeechBipaAoReligar(),
        consentiuNavegador: consentiuReconhecimentoDoNavegador(),
        rapidoPermitido: rapidoDoMicPermitido(),
        perfilId: getActiveProfile().id,
      }).motor === 'whisper';
    const autoDetect = autoDetectLangRef.current || autoDetectMyLangRef.current;
    /* O que o modelo vai ouvir (`idiomasDoModelo.ts`): no intérprete, os dois idiomas pelo microfone —
       nunca o modelo só de inglês, mesmo com inglês de um dos lados. */
    const doModelo = idiomasDoModelo({
      cenario: captureScenarioRef.current,
      virtual: !!interpreteVirtual?.(),
      ouve: listenLang,
      falo: myLang,
      micVaiAoModelo: micVaiAoWhisper,
      detectar: autoDetect,
    });
    /** O modelo local só decodifica inglês: a escada do regulador pode descer ao Moonshine. */
    const soIngles = doModelo.soIngles;
    const hasWebGpu = await temAdaptadorWebGpu();
    const dispositivo = dispositivoDaRota(perfil, sonda);
    /* O PARAKEET VETADO NESTE APARELHO: a aba anterior caiu com ele carregado (sentinela) ou a sonda já o
       proibiu. O roteador não consulta vetos; aqui ele sai da conta (nem o automático nem o fixado). */
    const parakeetVetado = modSonda
      ? await (async () => {
          const m = modSonda as typeof import('../dispositivo/sonda');
          try {
            await vetarSeCaiuComOModelo(ID_DO_PARAKEET, m.proibirModelo);
            return await m.modeloProibido(ID_DO_PARAKEET);
          } catch {
            return false; // sem sonda legível, o Parakeet segue o caminho normal
          }
        })()
      : false;
    const modeloFixoLido = lerModeloFixo();
    const normalizarNuvem = flagLigada(FLAG_STT_NUVEM_NORMALIZAR);
    definirNormalizacaoDoStt(normalizarNuvem);
    const entradaDoRoteador: SttRouteInput = {
      contentLang: listenLang,
      // O mesmo modelo decodifica o MIC: se você fala PT enquanto ouve EN, o moonshine (só inglês) não serve.
      micLang: doModelo.idiomaDoMicrofone,
      // Sem áudio do sistema, o único áudio decodificado é o do microfone: o idioma dele decide.
      soMicrofone: captureScenarioRef.current === 'mic',
      // No intérprete o idioma de cada fala muda de lado para lado (e é medido, no automático).
      autoDetect: doModelo.detectar,
      quality: getSttQuality(),
      /* O ADAPTADOR, não a API: `navigator.gpu` existe no headless sem GPU nenhuma, e o small no
         WebGPU sem adaptador era captura sem legenda (auditoria de latência 2026-09-26). */
      hasWebGpu,
      cloudAvailable,
      profileId: getActiveProfile().id,
      // O APARELHO (Quest/celular: base q8 em WASM, ou na GPU provada; small só no desktop com GPU).
      dispositivo,
      ...entradaDoParakeet(parakeetVetado, temCopiaNoAparelho(ID_DO_PARAKEET), modeloFixoLido),
      /* APARELHO PRIMEIRO (flag `stt_aparelho_primeiro`, Fase B, item 6): o Parakeet pronto transcreve
         primeiro e a nuvem fica para o áudio difícil. A chave própria (provedor "nuvem") fica fora: ali
         a pessoa escolheu a nuvem dela. */
      aparelhoPrimeiro: flagLigada(FLAG_STT_APARELHO_PRIMEIRO) && getProviderMode() !== 'cloud',
      /* VOLUME DA NUVEM (flag `stt_nuvem_normalizar`): o adaptador de nuvem normaliza o áudio enviado, e o roteador só
         manda o inglês à nuvem primeiro com ela ligada e a medição vencendo o aparelho (`medicoesDeStt`). */
      sttNuvemNormalizar: normalizarNuvem,
    };
    let route = routeStt(entradaDoRoteador);
    /* A POLÍTICA DE ROTA (`core/rota/politicaDeRota.ts`) responde à mesma pergunta, DESLIGADA (modo
       sombra). Não muda a rota. Serve a duas coisas: */
    const entradaDaPolitica: EntradaDaConferencia = {
      idiomaDoConteudo: listenLang,
      idiomaDoMicrofone: myLang,
      micVaiAoModelo: micVaiAoWhisper,
      soMicrofone: captureScenarioRef.current === 'mic',
      detectarIdioma: autoDetect,
      qualidade: getSttQuality(),
      temWebGpu: hasWebGpu,
      nuvemDisponivel: cloudAvailable,
      perfilId: getActiveProfile().id,
      dispositivo,
      leve: perfil.leve,
      parakeetPronto: parakeetProntoNaRota(entradaDoRoteador),
      aparelhoPrimeiro: entradaDoRoteador.aparelhoPrimeiro,
      inglesNaNuvem: normalizarNuvem && inglesNuvemVenceAparelho(),
    };
    // (1) só em desenvolvimento, a diferença para a rota efetiva vai para o console (`conferenciaDaRota.ts`);
    if (import.meta.env?.DEV) void conferirRotaDoStt(entradaDaPolitica, route);
    /* (2) O SELO DA FALA (etapa 5, `seloDaFala.ts`): o PREVISTO que a tela mostra até a primeira fala,
       e o motivo. Uma decisão por fonte: o microfone pelo navegador vai a outro lugar que o modelo.
       Nunca lança: sem o previsto, o selo vale pelo motor real de cada fala. */
    let previstos: DecisaoDeRota[] = [];
    /** O previsto com a histerese do áudio difícil em cima (só serve ao "aparelho primeiro"). */
    let previstosNaNuvem: DecisaoDeRota[] = [];
    /** O previsto se o Parakeet sair da cadeia no "aparelho primeiro": a nuvem primeiro, como sem a flag. */
    let previstosSemParakeet: DecisaoDeRota[] = [];
    try {
      const protegido = perfilProtegido();
      let pedidoDoSelo = montarPedidoDeRota(entradaDaPolitica, {
        /* "Aparelho" (`lib/escolhaDoProcessamento`) vale como sem nuvem: o selo diz o aparelho. */
        consentiuNuvem: consentiuNuvemNaFala(),
        consentiuNavegador: consentiuReconhecimentoDoNavegador(),
        protegido,
        // `rapidoDoMicPermitido` é a régua do responsável: adulto, ou protegido com o vínculo aceito.
        responsavelAutorizou: protegido && rapidoDoMicPermitido(),
        edicaoEstatica: edicaoEstatica(),
        nuvemDoSite: nuvemDoQuestExiste(),
        capacidades: getEntitlements(),
        alivioAceito: alivioAceito() || creditosAbremANuvem(),
      });
      const opcoesDoSelo = {
        soMicrofone: entradaDaPolitica.soMicrofone,
        semRede: semRedeAgora(),
        micNoNavegador:
          micEnabled && !micVaiAoWhisper
            ? {
                idioma: myLang,
                falaNoAparelho: disponibilidadeDaSondaParaIdioma(sourceLangRef.current, sonda?.sinais?.sttNoAparelho),
                bipaAoReligar: webSpeechBipaAoReligar(),
              }
            : null,
      };
      /* A ROTA INTELIGENTE VALENDO (flag `rota_inteligente`, desligada por padrão): a política decide a transcrição e o
         selo. Desligada, nada disto roda e a rota é a do `routeStt`, como sempre. */
      const pedidoDaSombra = pedidoDoSelo; // a sombra do roteador mede a política DESLIGADA, com a flag como estiver
      if (rotaInteligenteLigada()) {
        pedidoDoSelo = comPoliticaValendo(pedidoDoSelo);
        route = aplicarPoliticaNaRota(route, pedidoDoSelo);
      }
      previstos = previstosDoSelo(pedidoDoSelo, opcoesDoSelo);
      // Sombra do roteador adaptativo: assíncrona e à parte; falhar não muda a rota nem a captura.
      sombraDoRoteador.alimentar = null;
      void prepararSombraDoRoteador(pedidoDaSombra).then((f) => {
        sombraDoRoteador.alimentar = f;
      });
      if (route.nuvemNoAudioDificil) {
        previstosNaNuvem = previstosDoSelo(
          { ...pedidoDoSelo, estado: { ...pedidoDoSelo.estado, audioDificil: true } },
          opcoesDoSelo,
        );
        previstosSemParakeet = previstosDoSelo(
          {
            ...pedidoDoSelo,
            aparelho: { ...pedidoDoSelo.aparelho, parakeet: false },
            estado: { ...pedidoDoSelo.estado, aparelhoPrimeiro: false },
          },
          opcoesDoSelo,
        );
      }
    } catch (erro) {
      clog('selo da fala: previsto indisponível', String(erro));
    }
    /* "TESTAR SEM INTERNET" (`testeSemInternet.ts`): a nuvem não é preferida. Só restringe a rota. */
    if (testeSemInternetAtivo()) {
      const { nuvemNoAudioDificil: _nuvem, ...semNuvem } = route;
      void _nuvem;
      route = { ...semNuvem, preferCloud: false };
    }
    /* MODELO PROIBIDO NESTE APARELHO (a GPU caiu com ele — `proibirModelo`, pelo regulador): a rota
       desce a escada até um que não foi vetado. Sem nenhum livre, fica o menor. */
    const sondaMod = modSonda as typeof import('../dispositivo/sonda') | null;
    if (sondaMod) {
      let modelo = route.localModel;
      for (const menor of escadaDeModelos(route.localModel, soIngles)) {
        if (!(await sondaMod.modeloProibido(modelo).catch(() => false))) break;
        modelo = menor;
      }
      if (modelo !== route.localModel) {
        clog('rota: modelo', route.localModel, 'proibido neste aparelho →', modelo);
        route = { ...route, localModel: modelo, label: `${route.label} · ${nomeLegivelDoModelo(modelo)}` };
      }
    }
    /* O SENTIDO DO TRADUTOR QUE A PREPARAÇÃO CARREGA. Mídia/conversa: o que você ouve → o seu idioma.
       SÓ MICROFONE (o cenário dos aparelhos sem áudio do sistema — Quest, celular): a SUA fala →
       "Traduzir para". Medido no Quest emulado (2026-09-26): carregava o en→pt (sem uso), e o pt→en
       só chegava 45 s depois, na primeira tradução — ~113 MB a mais na rede e na memória. */
    const [mtDe, mtPara] = captureScenarioRef.current === 'mic' ? [myLang, listenLang] : [listenLang, myLang];
    /** Para o regulador: onde o modelo roda e para onde ele pode trocar (`trocar-backend`). */
    const backend: 'wasm' | 'webgpu' = route.device ?? (hasWebGpu ? 'webgpu' : 'wasm');
    const outro = outroBackend(route, dispositivo, hasWebGpu);
    /** O que a nuvem de alívio (A10) precisa saber do aparelho nesta rota. */
    const sinaisDoAlivio: SinaisDoAparelhoParaAlivio = {
      leve: perfil.leve,
      travamento: false,
      gpuReal: gpuRealDaRota(hasWebGpu, dispositivo.adaptadorReal),
    };
    return {
      listenLang,
      myLang,
      route,
      previstos,
      previstosNaNuvem,
      previstosSemParakeet,
      perfil,
      mtDe,
      mtPara,
      soIngles,
      micVaiAoWhisper,
      backend,
      outro,
      sinaisDoAlivio,
    };
  };

  /** A decisão do motor do sistema, com a detecção de idioma e a pergunta da nuvem dadas por quem chama. */
  const motorDoSistema = async (
    multiIdioma: boolean,
    nuvemPrimeiro: () => Promise<boolean>,
  ): Promise<DecisaoDoMotorDoSistema> => {
    const perfil = await medirPerfilDoDispositivo();
    return resolverMotorDoSistema({
      lang: targetLangRef.current, // você OUVE o idioma-alvo
      desktop: perfil.tipo.startsWith('desktop'),
      qualidade: getSttQuality(),
      multiIdioma,
      nuvemPrimeiro,
      lembrado: () => import('../dispositivo/sonda').then((m) => m.webSpeechComTrilhaLembrada()),
    });
  };

  /**
   * O áudio da aba/sistema vai à Web Speech NO APARELHO ou ao caminho de sempre (degrau T2,
   * `webSpeechDoSistema.ts`)? Pergunta a rota (nuvem primeiro?) só se o resto permitir. Nunca lança.
   *
   * `multiIdioma: false` é a pergunta da oferta "Legenda sem baixar nada" (A9a): com a detecção
   * automática ligada, e se a pessoa escolhesse o idioma do vídeo, o navegador transcreveria? É a MESMA
   * decisão que a captura toma no clique — a tela só oferece o que vai acontecer de verdade.
   */
  const decidirMotorDoSistema = (opcoes: { multiIdioma?: boolean } = {}): Promise<DecisaoDoMotorDoSistema> =>
    motorDoSistema(opcoes.multiIdioma ?? autoDetectLangRef.current, async () => {
      if (getProviderMode() === 'cloud') return true;
      const { route } = await rotaDaCaptura();
      // "Aparelho primeiro": a fala vai ao nosso pipeline (Parakeet + nuvem do áudio difícil), não ao navegador.
      return route.preferCloud || route.nuvemNoAudioDificil === true;
    });

  /**
   * PRÉ-AQUECER AO ABRIR A TELA (auditoria de latência 2026-09-26, item 6). "STT pronto" levava de
   * 3,4 s (Moonshine) a 5,7–13,1 s (small no WebGPU) depois do clique em "Iniciar captura", mesmo com
   * o modelo em cache — e as falas desse intervalo esperavam. Aqui a carga começa quando a tela abre
   * (ou os idiomas mudam), e o `ensurePipeline` do worker já faz o decode curto de aquecimento.
   *
   * Só o que JÁ ESTÁ NO NAVEGADOR: baixar é decisão da pessoa, tomada no "Iniciar". Rota de nuvem
   * também não aquece nada (o modelo local ali é só reserva). Nunca lança.
   *
   * O PREVISTO DO SELO sai daqui em TODO caso (com a nuvem primeiro, com o modelo já pronto, sem nada
   * em cache): a marca da tela pronta diz onde a fala VAI ser processada antes de qualquer captura, e
   * acompanha a troca de idioma, de nível e de conexão. É só a resposta da política; nada aquece por isso.
   *
   * `aquecer: false` — O QUE A TELA FAZ AO ABRIR (correção G do diagnóstico do Safari, 22/10/2026): só o
   * previsto. Aquecer do cache ao abrir subia o worker do Whisper e o tradutor (~320 MB no WebKit) em
   * quem só passava pela Capturar, e eles seguiam vivos nas outras telas; a carga fica para o "Iniciar".
   */
  const preaquecerModelos = async (opcoes: { aquecer?: boolean } = {}): Promise<void> => {
    try {
      if (prepareEmVooRef.current) return;
      const { route, previstos, previstosNaNuvem, previstosSemParakeet, perfil, mtDe, mtPara, micVaiAoWhisper } =
        await rotaDaCaptura();
      // Uma preparação que começou enquanto a rota era lida publica o previsto dela.
      if (prepareEmVooRef.current) return;
      /* Com a histerese do áudio difícil em cima (a nuvem vai primeiro nesta captura), o previsto é o
         da nuvem: o selo nunca volta a prometer "não sai daqui" enquanto o gateway tenta a nuvem antes. */
      const aparelhoPrimeiro = route.nuvemNoAudioDificil === true;
      setRotaPrevista?.(
        aparelhoPrimeiro && audioDificil.semParakeet
          ? previstosSemParakeet
          : aparelhoPrimeiro && audioDificil.ativo && audioDificil.estado.modo === 'nuvem'
            ? previstosNaNuvem
            : previstos,
      );
      if (opcoes.aquecer === false) return;
      if (getProviderMode() === 'cloud' || modelReadyRef.current) return;
      if (route.preferCloud) return;
      /* NATIVO PRIMEIRO (plano "Grátis sem travar", A9a): o áudio da aba vai ao reconhecedor do
         navegador, no aparelho, e a sua voz não passa pelo Whisper → aquecê-lo seria memória e CPU à
         toa, justo no desktop que mais sofre com isso. A pergunta é a mesma que a captura faz no
         clique (a nuvem já está descartada acima). Se a Web Speech cair na sessão, o Whisper vem pelo
         caminho de sempre. */
      const whisperSemUso =
        captureScenarioRef.current !== 'mic' &&
        !micVaiAoWhisper &&
        (await motorDoSistema(autoDetectLangRef.current, async () => false)).motor === 'web-speech-local';
      if (whisperSemUso) clog('pré-aquecimento: áudio da aba no reconhecedor do navegador; Whisper não aquece');
      let sttAquecendo: Promise<unknown> = Promise.resolve();
      if (!whisperSemUso && (await areModelsCached([route.localModel]))) {
        gateway.stt.setRoute({
          preferCloud: false,
          localModel: route.localModel,
          dtype: route.dtype,
          device: route.device,
        });
        setSttRouteLabel(route.label);
        clog('pré-aquecendo o STT local (em cache):', route.localModel, route.dtype);
        sttAquecendo = gateway.stt
          .preloadModel(undefined, { aoDegradar: avisarDegradacao })
          .then(() => clog('STT local pré-aquecido ✓'))
          .catch((e) => clog('pré-aquecimento do STT falhou (a captura tenta de novo):', String(e)));
      }
      /* UM MODELO GRANDE DE CADA VEZ (`umModeloDeCadaVez`): o tradutor espera o STT em todo aparelho
         que não seja desktop com GPU e ≥ 8 GB — antes só no de pouca memória (Quest/celular). */
      if (umModeloDeCadaVez(perfil, route.localModel === ID_DO_PARAKEET)) await sttAquecendo;
      /* UM SENTIDO SÓ: o par que a preparação carrega (`mtDe → mtPara`), se já baixado. Antes eram os
         dois sentidos — ~113 MB a mais na memória antes de a pessoa apertar Iniciar. O outro sentido
         carrega quando é pedido (o microfone da conversa). */
      const mt = expectedModelIds(mtDe, mtPara, route.localModel, { nuvemConsentida: consentiuNuvemNaFala() }).slice(1);
      if (mt.length && (await areModelsCached(mt))) gateway.mt.warmup([[mtDe, mtPara]]);
    } catch (e) {
      clog('pré-aquecimento ignorado:', String(e));
    }
  };

  const prepareModelsInterno = async (opcoes: OpcoesDaPreparacao) => {
    /* Chinês na sessão: o conversor de escrita (simplificada ou tradicional) carrega agora, antes da 1ª fala (`escritaChinesa.ts`). */
    if (escritaDoIdioma(targetLangRef.current) || escritaDoIdioma(sourceLangRef.current)) void prepararEscritaChinesa();
    const {
      route,
      previstos,
      previstosNaNuvem,
      previstosSemParakeet,
      perfil,
      mtDe,
      mtPara,
      soIngles,
      micVaiAoWhisper,
      backend,
      outro,
      sinaisDoAlivio,
    } = await rotaDaCaptura();
    /* "APARELHO PRIMEIRO" (Fase B, item 6): cada preparação começa no aparelho; a memória da histerese
       (o mínimo dobrado) continua na mesma sessão (`continuarAudioDificil`). */
    // Os ouvintes de uma preparação anterior (de qualquer render) saem antes dos novos.
    soltarOuvintesDaCaptura();
    audioDificil.soltar = null;
    audioDificil.ativo = route.nuvemNoAudioDificil === true;
    audioDificil.semParakeet = false;
    audioDificil.estado = audioDificil.ativo
      ? continuarAudioDificil(audioDificil.estado)
      : estadoInicialDoAudioDificil();
    audioDificil.previstos = { aparelho: previstos, nuvem: previstosNaNuvem, semParakeet: previstosSemParakeet };
    audioDificil.rotulo = route.label;
    /* A NUVEM PAROU (pausa: 402/429/503 ou 5xx seguidos) com a histerese em cima: desce ao aparelho na
       hora — a cadeia já cai no Parakeet, e o selo não pode seguir dizendo "nuvem". */
    if (audioDificil.ativo)
      audioDificil.soltar = registrarOuvinteDaCaptura(
        aoFalharANuvemDoStt((falha) => {
          if (!falha.pausou || !audioDificil.ativo) return;
          const antes = audioDificil.estado.modo;
          audioDificil.estado = registrarPausaDaNuvem(audioDificil.estado);
          if (audioDificil.estado.modo !== antes) aplicarModoDoAudio();
        }),
      );
    /* RESERVA PREGUIÇOSA no celular e no Quest com nuvem primeiro (`reservaLocal.ts`, auditoria de
       eficiência 2026-09-28, achado 4), e o PARAKEET DE RESERVA só na falha (Fase B, item 5). */
    const plano = planoDaReservaLocal({
      preferCloud: route.preferCloud,
      tipo: perfil.tipo,
      localModel: route.localModel,
    });
    /* Com o Parakeet de reserva, o que carrega agora é o Whisper base de sempre (o mesmo dtype do
       computador): o Parakeet entra na cadeia na primeira falha da nuvem, logo abaixo. */
    const rotaAgora = plano.parakeetNaFalha
      ? { ...route, localModel: WHISPER_MODELS.base, dtype: 'hybrid' as const, device: undefined }
      : route;
    /* Sessão nova: o regulador começa no máximo, com a escada do modelo desta rota — o backend e o
       dtype dizem se o português pode descer ao tiny (só híbrido, só na GPU), e o manifesto diz que
       degrau já está no aparelho (o Moonshine é sempre q8). */
    reguladorRef?.current.reiniciar({
      modelo: rotaAgora.localModel,
      soIngles,
      backend,
      dtype: rotaAgora.dtype,
      outro,
      emCache: (m, d) => temCopiaNoAparelho(m, /moonshine/i.test(m) ? 'q8' : d),
    });
    gateway.stt.setRoute({
      preferCloud: rotaAgora.preferCloud,
      localModel: rotaAgora.localModel,
      dtype: rotaAgora.dtype,
      device: rotaAgora.device,
    });
    setSttRouteLabel(route.label);
    setRotaPrevista?.(previstos);
    clog(
      'roteador STT:',
      route.label,
      '| modelo local:',
      route.localModel,
      route.dtype,
      '| nuvem primeiro:',
      route.preferCloud,
      '| aparelho:',
      perfil.tipo,
    );
    /* A NUVEM DE ALÍVIO (A10): a rota ficou no aparelho, e ele é fraco de saída (perfil leve, sem GPU
       real). A tela pergunta ao servidor se há franquia e, se houver, oferece "Usar a nuvem grátis" —
       a preparação local segue enquanto isso, e vira a reserva se a pessoa aceitar. Com o áudio da aba
       no reconhecedor do navegador (A9a, logo abaixo) e o microfone fora do Whisper, o aparelho não
       roda modelo de fala nenhum: oferecer nuvem ali seria gastar franquia (e dinheiro) sem ganho. */
    const falaNoNavegador = !!opcoes.sistemaNoNavegador && !micVaiAoWhisper;
    /* Quem escolheu "Aparelho" não recebe a oferta: nada de fala vai à nuvem até escolher Nuvem. */
    if (
      !route.preferCloud &&
      !route.nuvemNoAudioDificil &&
      !falaNoNavegador &&
      !soNoAparelho() &&
      pedirNuvemDeAlivio &&
      aparelhoPedeAlivio(sinaisDoAlivio)
    ) {
      void pedirNuvemDeAlivio('aparelho', sinaisDoAlivio).catch(() => undefined);
    }
    /** STT e tradutor UM DE CADA VEZ, fora do desktop com GPU e ≥ 8 GB (`memoriaDosModelos.ts`). */
    const umDeCadaVez = umModeloDeCadaVez(perfil, rotaAgora.localModel === ID_DO_PARAKEET);

    /* O ÁUDIO DA ABA NA WEB SPEECH NO APARELHO (`webSpeechDoSistema.ts`): o Whisper não baixa nem
       carrega — é o ponto do degrau. Só o MICROFONE no Whisper ainda o pede (aí segue o caminho de
       sempre). O tradutor carrega em segundo plano (o nativo, se cobre o par, dispensa o opus-mt), sem
       o painel: a barra dele é a do Whisper. Se a Web Speech cair, a captura chama `prepareModels()`
       de novo, sem opção, e o Whisper vem pelo caminho normal. */
    if (opcoes.sistemaNoNavegador && !route.preferCloud && !micVaiAoWhisper) {
      clog('roteador STT: áudio da aba no reconhecedor do navegador (no aparelho); Whisper não carrega');
      setSttRouteLabel(t('navegador · reconhecimento no aparelho'));
      setModelPrep(null);
      void gateway.mt
        .preload(mtDe, mtPara)
        .then(() => retraduzirDegradados())
        .catch((e: unknown) => clog('tradutor local indisponível (a cascata segue):', String(e)));
      return;
    }

    /* O CACHE É POR PEÇA (dono, 23/10/2026: "toda vez que abro parece que baixa de novo"). Antes, um
       `areModelsCached` da lista inteira: o tradutor local que nunca baixa no Chrome (lá traduz a
       Translator API) deixava a resposta em "não" para sempre, e a tela dizia "Baixando modelo (uma vez
       só)" a cada abertura, com o Whisper vindo do cache. Agora o título segue o Whisper, e o tradutor
       tem a resposta dele. */
    const idsEsperados = expectedModelIds(mtDe, mtPara, rotaAgora.localModel, {
      nuvemConsentida: consentiuNuvemNaFala(),
    });
    const cached = await areModelsCached(idsEsperados.slice(0, 1));
    const mtCached = idsEsperados.length < 2 || (await areModelsCached(idsEsperados.slice(1)));

    /* RESERVA PREGUIÇOSA (o `plano`, lá em cima): no celular e no Quest nada baixa agora, a primeira
       falha da nuvem dispara a carga, e o parcial local não roda. Uma nova preparação (troca de
       idioma/rota) solta o ouvinte antigo. */
    reservaLocal.soltar?.();
    reservaLocal.soltar = null;
    reservaLocal.parciaisLocais = plano.parciaisLocais;

    // NUVEM-PRIMEIRO: o motor principal é o Groq — a captura NÃO espera o download do
    // modelo local (que é só a RESERVA). Libera o pipeline já e baixa a reserva em
    // background; se a nuvem falhar num trecho, o adapter local aguarda o próprio load.
    if (route.preferCloud) {
      modelReadyRef.current = true;
      flushPendingUtterances();
      const carregarReserva = () => {
        setModelPrep((s) => ({
          whisper: 0,
          mt: null,
          fromCache: cached,
          mtFromCache: mtCached,
          error: null,
          done: false,
          ...manterPacotes(s),
        }));
        const tradutorDaReserva = () =>
          gateway.mt.preload(mtDe, mtPara, (p, _l, bytes) =>
            prepNoQuadro((s) => (s ? { ...s, mt: p >= 1 ? 1 : p, mtBytes: bytes ?? s.mtBytes } : s)),
          );
        if (!umDeCadaVez) tradutorDaReserva();
        gateway.stt
          .preloadModel(
            (p, _l, bytes) =>
              prepNoQuadro((s) => (s ? { ...s, whisper: p >= 1 ? 1 : p, whisperBytes: bytes ?? s.whisperBytes } : s)),
            { aoDegradar: avisarDegradacao },
          )
          .finally(() => {
            if (umDeCadaVez) tradutorDaReserva();
          })
          .then(() => {
            clog('reserva local pronta ✓ (nuvem segue como principal)');
            setModelPrep((s) => (s ? { ...s, whisper: 1, done: true } : s));
            setTimeout(() => setModelPrep((s) => (s?.done && semPacotePendente(s) ? null : s)), 1800);
          })
          .catch((e) => {
            // A-P1-5: aqui só havia um clog(). Com a nuvem como principal, a falha do modelo local
            // é degradação — não é fatal — mas ficava INVISÍVEL: medido, 150 s com a rede caída e
            // o painel ainda dizendo "Baixando modelo", sem erro algum e sem botão de retry.
            // Agora o estado de erro do ModelPrepPanel é alcançável nesta rota também.
            clog('reserva local falhou (nuvem segue como principal):', String(e));
            const msg = String((e as Error)?.message ?? e);
            contarFalhaDoErro(e);
            setModelPrep((s) => (s ? { ...s, error: msg } : s));
          });
      };
      if (plano.carregarAgora) {
        carregarReserva();
        /* O PARAKEET DE RESERVA (Fase B, item 5; rodada de correção 1): entra só quando a nuvem PAUSA
           (num soluço, o Whisper quente atende), uma vez, e o gateway LIBERA o Whisper enquanto ele
           atende — sem empilhar três modelos (`reservaLocal.ts`). O modelo do Whisper não é tocado (o
           regulador pode tê-lo descido). Sai depois de respostas boas seguidas da nuvem, e o Whisper
           volta. Se o Parakeet não carregar, o gateway o tira da cadeia e recarrega o Whisper. */
        if (plano.parakeetNaFalha) {
          let ciclo: EstadoDoParakeetDeReserva = { ativo: false, respostasSeguidas: 0, jaEntrou: false };
          const soltarFalha = aoFalharANuvemDoStt((falha) => {
            const passo = parakeetDeReservaNaFalha(ciclo, falha);
            ciclo = passo.estado;
            if (passo.acao !== 'ligar') return;
            clog('a nuvem do STT pausou → o Parakeet entra como reserva local (o Whisper sai da memória)');
            void gateway.stt.reservaParakeet(true).catch(() => undefined);
          });
          const soltarVolta = aoResponderANuvemDoStt(() => {
            const passo = parakeetDeReservaNaResposta(ciclo);
            ciclo = passo.estado;
            if (passo.acao !== 'desligar') return;
            clog('a nuvem do STT voltou estável → o Parakeet de reserva sai, o Whisper volta');
            void gateway.stt.reservaParakeet(false).catch(() => undefined);
          });
          reservaLocal.soltar = registrarOuvinteDaCaptura(() => {
            soltarFalha();
            soltarVolta();
          });
        }
        return;
      }
      clog('reserva local preguiçosa: só carrega na primeira falha da nuvem | aparelho:', perfil.tipo);
      setModelPrep(null);
      const soltar = registrarOuvinteDaCaptura(
        aoFalharANuvemDoStt(() => {
          soltar();
          if (reservaLocal.soltar === soltar) reservaLocal.soltar = null;
          clog('nuvem do STT falhou → carregando a reserva local');
          carregarReserva();
        }),
      );
      reservaLocal.soltar = soltar;
      return;
    }

    modelReadyRef.current = false;
    /* O tradutor que vai baixar DEPOIS da transcrição aparece desde já, "na fila" (carga-rapida-no-celular, 4.2). */
    const tradutorDepois = umDeCadaVez && idsEsperados.length >= 2 && !mtCached;
    trocaDoModelo.tradutorAdiado = false;
    setModelPrep((s) => ({
      whisper: 0,
      mt: null,
      mtNaFila: tradutorDepois,
      fromCache: cached,
      mtFromCache: mtCached,
      error: null,
      done: false,
      ...manterPacotes(s),
    }));
    /* A vazão medida no download da transcrição: a estimativa da tela e a guardada para a próxima confirmação. */
    const medidor = new MedidorDeVazao();
    try {
      // Tradutor local (best-effort; direção "ouço → meu idioma"). Emite barra própria.
      const iniciarTradutor = () => {
        setModelPrep((s) => (s?.mtNaFila ? { ...s, mtNaFila: false } : s));
        return gateway.mt.preload(mtDe, mtPara, (p, _l, bytes) => {
          prepNoQuadro((s) => (s ? { ...s, mt: p >= 1 ? 1 : p, mtBytes: bytes ?? s.mtBytes } : s));
          if (p >= 1) {
            /* O tradutor local (113 MB) fica pronto DEPOIS do Whisper. Tudo que foi falado nesse
               intervalo já tinha degradado para "(texto original)" e ficava assim para sempre,
               medido no teste do dono (2026-08-26): legenda certa, tradução nenhuma. Retraduz. */
            retraduzirDegradados();
            setTimeout(() => setModelPrep((s) => (s?.done && semPacotePendente(s) ? null : s)), 1800);
          }
        });
      };
      /* Aparelho com pouca memória: o tradutor só começa DEPOIS do Whisper pronto (pico menor). Junto, ele pode
         ser ADIADO pela pessoa na rede lenta ("Começar só com a transcrição"): aí o download dele é cancelado e
         recomeça quando a transcrição terminar. */
      if (!umDeCadaVez)
        trocaDoModelo.tradutorEmVoo = iniciarTradutor().catch((e: unknown) => {
          if (!trocaDoModelo.tradutorAdiado) clog('tradutor local indisponível (a cascata segue):', String(e));
        });
      // Whisper (obrigatório para transcrever o áudio do sistema/aba).
      await gateway.stt.preloadModel(
        (p, _l, bytes) => {
          if (bytes) medidor.registrar(bytes.loaded, performance.now());
          prepNoQuadro((s) =>
            s
              ? {
                  ...s,
                  whisper: p >= 1 ? 1 : p,
                  whisperBytes: bytes ?? s.whisperBytes,
                  vazaoMbps: medidor.vazao() ?? s.vazaoMbps ?? null,
                }
              : s,
          );
        },
        { aoDegradar: avisarDegradacao },
      );
      // O Parakeet não carregou e o gateway o tirou da cadeia: no "aparelho primeiro", a nuvem volta à frente.
      conferirParakeetDoAparelhoPrimeiro();
      /* Pouca memória: o tradutor logo DEPOIS do Whisper pronto — não depois da primeira legenda
         (relato do dono no celular, 2026-09-29: as primeiras falas saíam sem tradução enquanto ele
         nem tinha começado a baixar). */
      if (umDeCadaVez || trocaDoModelo.tradutorAdiado)
        void iniciarTradutor().catch((e: unknown) => clog('tradutor local indisponível (a cascata segue):', String(e)));
      clog('modelos locais prontos ✓');
      modelReadyRef.current = true;
      flushPendingUtterances();
      setModelPrep((s) => (s ? { ...s, whisper: 1, done: true } : s));
      // O painel só some quando o tradutor (e o pacote do navegador) também acabou (ou não existe).
      setTimeout(() => setModelPrep((s) => (s && preparoConcluido(s) ? null : s)), 1800);
    } catch (e) {
      /* A pessoa trocou para o modelo menor no meio do download: o worker foi encerrado de propósito. */
      if (trocaDoModelo.trocando) {
        clog('download da transcrição interrompido: trocando para o modelo menor');
        return;
      }
      clog('preparação do modelo FALHOU:', String(e));
      const msg = String((e as Error)?.message ?? e);
      contarFalhaDoErro(e);
      setModelPrep((s) =>
        s ? { ...s, error: msg } : { whisper: null, mt: null, fromCache: cached, error: msg, done: false },
      );
    }
  };

  /**
   * O TRADUTOR DA SUA FALA NO "RÁPIDO" (relato do dono no celular, 2026-09-29: "a tradução não
   * funciona"). A Web Speech não passa por `prepareModels` — não há modelo de transcrição —, então o
   * opus-mt só começava a baixar (sem barra) no primeiro final, e todo final até lá ficava sem
   * tradução. A captura chama isto quando o microfone ABRE: o tradutor da SUA fala (o seu idioma →
   * "Traduzir para") carrega já, sem nada a esperar (a regra de um modelo de cada vez não se aplica:
   * não há outro). O download foi confirmado na folha do início (`inicioDaCaptura.ts`); o nativo do
   * navegador, quando cobre o par, dispensa-o (`mt.preload` decide) — e aí nenhuma barra aparece,
   * porque o painel só nasce com o primeiro progresso. No 100%, as falas pendentes são traduzidas.
   */
  const prepararTradutorDaFala = () => {
    const de = baseLang(sourceLangRef.current || '');
    const para = baseLang(targetLangRef.current || '');
    if (!de || !para || de === para || getProviderMode() === 'cloud') return;
    /* Na nuvem do site (aparelho leve) a tradução volta junto com a transcrição: o tradutor local (os
       DOIS sentidos, no intérprete: ~550 MB de memória) não carrega. Se a nuvem falhar, a cascata o
       busca na hora, como reserva. */
    if (nuvemDoQuestAtiva()) return;
    /* NO INTÉRPRETE, OS DOIS SENTIDOS: a fala do outro lado volta traduzida para o seu idioma, e sem a
       volta pronta a primeira frase dele esperava o download do tradutor em silêncio ("tocando o outro
       lado e falando, não aconteceu nada", relato do dono, 30/09). Um de cada vez (memória), a ida
       primeiro; a barra de preparo mostra os dois como um só. */
    const pares: Array<[string, string]> =
      captureScenarioRef.current === 'interprete'
        ? [
            [de, para],
            [para, de],
          ]
        : [[de, para]];
    const preparar = async () => {
      for (let i = 0; i < pares.length; i++) {
        const [a, b] = pares[i];
        clog('tradutor da fala: carregando', `${a}→${b}`);
        try {
          await gateway.mt.preload(a, b, (p, _l, bytes) => {
            const total = (i + Math.min(1, p)) / pares.length;
            const pronto = total >= 1;
            prepNoQuadro((s) => {
              const base = s ?? { whisper: null, mt: 0, fromCache: false, error: null, done: false };
              return {
                ...base,
                mt: pronto ? 1 : total,
                mtBytes: bytes ?? base.mtBytes,
                done: base.whisper === null ? pronto : base.done,
              };
            });
            if (pronto) {
              retraduzirDegradados();
              setTimeout(() => setModelPrep((s) => (s && preparoConcluido(s) ? null : s)), 1800);
            }
          });
        } catch (e: unknown) {
          clog('tradutor da fala indisponível (a cascata segue):', `${a}→${b}`, String(e));
        }
      }
    };
    void preparar();
  };

  /**
   * A PESSOA ACEITOU A NUVEM GRÁTIS (A10): a rota é refeita — agora o `/api/ai/stt/available` leva o
   * cabeçalho do alívio — e, se a nuvem responder, a transcrição vai a ela primeiro, com o modelo local
   * que já está carregado (ou carregando) como reserva: nada é trocado nem baixado de novo, e a sessão
   * em curso não para. Se o servidor recusar, nada muda e a legenda segue no aparelho. Devolve se ligou.
   */
  const ligarNuvemDeAlivio = async (): Promise<boolean> => {
    const { route } = await rotaDaCaptura();
    if (!route.preferCloud) return false;
    gateway.stt.setRoute({ preferCloud: true });
    setSttRouteLabel(t('nuvem grátis · reserva no aparelho'));
    clog('nuvem de alívio ligada: a transcrição vai à nuvem primeiro, o modelo local fica de reserva');
    if (!modelReadyRef.current) {
      modelReadyRef.current = true;
      flushPendingUtterances();
    }
    return true;
  };

  /**
   * "USAR UM MODELO MENOR" (rede lenta, 4.3): o whisper-tiny fica fixado (a tela de modelos mostra e desfaz), o
   * download em curso é cancelado (o worker sai) e a preparação recomeça com ele. As falas guardadas continuam na
   * fila e viram legenda quando o menor chegar.
   */
  const usarModeloMenor = async (): Promise<void> => {
    gravarModeloFixo('whisper-tiny');
    trocaDoModelo.trocando = true;
    try {
      gateway.stt.liberarModelo();
      for (let i = 0; i < 50 && prepareEmVooRef.current; i++) await new Promise((r) => setTimeout(r, 100));
    } finally {
      trocaDoModelo.trocando = false;
    }
    setModelPrep((s) => (s ? { ...s, whisper: 0, whisperBytes: null, vazaoMbps: s.vazaoMbps } : s));
    await prepareModels();
  };

  /**
   * "COMEÇAR SÓ COM A TRANSCRIÇÃO" (rede lenta, 4.3): o tradutor que baixava junto para (o worker sai) e recomeça
   * quando a transcrição terminar; a banda toda vai para ela. As falas são traduzidas quando ele chegar
   * (`retraduzirDegradados`).
   */
  const adiarTradutor = (): void => {
    trocaDoModelo.tradutorAdiado = true;
    gateway.mt.liberarModelos();
    setModelPrep((s) => (s ? { ...s, mt: null, mtBytes: null, mtNaFila: true } : s));
  };

  return {
    sysHandlers,
    micHandlers,
    prepareModels,
    preaquecerModelos,
    decidirMotorDoSistema,
    prepararTradutorDaFala,
    ligarNuvemDeAlivio,
    usarModeloMenor,
    adiarTradutor,
  };
}
