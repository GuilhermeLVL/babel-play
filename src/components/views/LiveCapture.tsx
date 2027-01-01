import {
  Activity,
  AlertCircle,
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  AudioLines,
  Check,
  CircleCheck,
  Cpu,
  Download,
  Headphones,
  Info,
  Loader2,
  Mic,
  MicOff,
  Minimize2,
  MonitorSpeaker,
  PictureInPicture2,
  RefreshCw,
  SlidersHorizontal,
  Square,
  TriangleAlert,
  Type,
  VolumeX,
  WandSparkles,
  X,
} from 'lucide-react';
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { falaEmModoLeve } from '../../core/economia/minutosAoVivo';
import type { TipoDeAcao } from '../../core/falhas/mensagemDeFalha';
import { configDoReguladorPara } from '../../core/harness/reguladorDeDesempenho';
import type { MotivoDaOfertaDeAlivio, SinaisDoAparelhoParaAlivio } from '../../core/nuvemDeAlivio';
import type { DecisaoDeRota } from '../../core/rota/politicaDeRota';
import { estadoDoTeto } from '../../core/tetoAnonimo';
import { chaveAtiva } from '../../core/texto/chaveAtiva';
import { coberturaNoAparelho } from '../../core/traducao/coberturaNoAparelho';
import { FLAG_VOZ_NATURAL } from '../../core/vozNatural';
import { deleteSession, fetchSessionTranscript, fetchSettings, patchUiSettings } from '../../data/api';
import { buildGateway } from '../../gateway';
import { getActiveProfile, getProviderMode } from '../../gateway/activeProfile';
import { temAdaptadorWebGpu, webGpuProvavel } from '../../gateway/adaptadorWebGpu';
import { ambienteRodaBergamot, bergamotCdnNoBuild, bergamotOferecido } from '../../gateway/adapters/bergamotModelo';
import { ChromeTranslatorMt } from '../../gateway/adapters/chromeTranslator';
import { ID_DO_PARAKEET, MB_DO_PARAKEET } from '../../gateway/adapters/parakeetModelo';
import { baixarModelo } from '../../gateway/baixarModelo';
import type { SttSession } from '../../gateway/capabilities';
import { capMetrics, MOTOR_DA_NUVEM } from '../../gateway/capture/captureMetrics';
import {
  type AudioCapture,
  audioDaTelaFalhouNesteAparelho,
  haQuadroParaTirar,
  probeLoopback,
  probeServerLoopback,
  probeSystemAudio,
  serverLoopbackSupported,
  superficieCompartilhada,
  type SystemAudioProbe,
  tirarQuadro,
} from '../../gateway/capture/systemAudio';
import { expectedModelIds } from '../../gateway/modelCache';
import { temCopiaNoAparelho } from '../../gateway/modelManifest';
import { entradaDoParakeet, lerModeloFixo } from '../../gateway/modeloFixo';
import { ContextoDoStt } from '../../gateway/promptDeStt';
import { comPoliticaDoHub } from '../../gateway/semReferer';
import {
  getSttQuality,
  routeStt,
  setSttQualityMirror,
  type SttQuality,
  tamanhoDoDownloadMb,
} from '../../gateway/sttRouter';
import type { PalavraDaCaptura } from '../../hooks/usePalavrasDaCaptura';
import {
  type AudioDevice,
  filterLoopbackDevices,
  listDevices,
  onDeviceChange,
  supportsSinkId,
} from '../../lib/audioDevices';
import { abrirMeuAvatar } from '../../lib/avatar/descoberta';
// Fontes de áudio: som do sistema/aba, microfone (Whisper ou Web Speech) e o mudo/ativo do mic.
import {
  type AjudaDoMic,
  ajudaDoMic,
  classificarFalhaDoMic,
  plataformaDoNavegador,
} from '../../lib/captura/ajudaDoMicrofone';
import { useAquecerNaIntencao } from '../../lib/captura/aquecerNaIntencao';
import {
  ligarAnelDoCartao,
  ligarAudioDasFalas,
  limparAudioDasFalas,
  pararAudioDasFalas,
  temAudioDaFala,
  tocarAudioDaFala,
} from '../../lib/captura/audioDasFalas';
import { avisoDoPreparo, preparoDoInterprete } from '../../lib/captura/avisoDoPreparo';
// Ciclo da sessão: começar, retomar, parar e salvar (falas, áudio e vocabulário).
import { baixarCaptura } from '../../lib/captura/baixarCaptura';
import { conferirAntesDeLer } from '../../lib/captura/conferenciaDaTranscricao';
import { abrirContextoDoClique } from '../../lib/captura/contextoDoClique';
import type { PonteDoInterprete } from '../../lib/captura/controleDoInterprete';
// Callbacks estáveis e o texto da conversa para o App, sem re-renderizar a conversa à toa.
import { useFuncaoEstavel, useTextoDaConversa } from '../../lib/captura/conversaEstavel';
import {
  downloadConfirmadoAntes,
  jaLegendouOSistema,
  lembrarDownloadConfirmado,
  podeLegendarAgora,
} from '../../lib/captura/dicasDoSeletor';
import { carregarAoEntrarNoInterprete } from '../../lib/captura/downloadDoInterprete';
import { assinarSalvamento, capturaEmRisco, lerSalvamento } from '../../lib/captura/estadoDoSalvamento';
import { criarFontesDeAudio } from '../../lib/captura/fontesDeAudio';
import { type PassoDoInicio, planejarInicio } from '../../lib/captura/inicioDaCaptura';
import { idiomasDaConversa } from '../../lib/captura/interprete';
import { comLegendaSegura, finalParaAVoz, semMarcador } from '../../lib/captura/legendaSeguraDasFalas';
import {
  desktopFraco,
  podePerguntarLegendaSemBaixar,
  transcricaoNoNavegadorAntesDeGravar,
  useMotorComIdiomaEscolhido,
} from '../../lib/captura/legendaSemBaixar';
import { useMarcaDaLegenda } from '../../lib/captura/marcaDaLegenda';
import { cancelarLiberacaoDosModelos, liberarAoSairDaCaptura } from '../../lib/captura/memoriaDosModelos';
import { type EscolhaDoMic, webSpeechBipaAoReligar } from '../../lib/captura/motorDoMicrofone';
import { baixarSemEmpilhar, nuvemDoSttDisponivel, ofereceOPreciso } from '../../lib/captura/ofertaDoPreciso';
import type { PacotesNativos } from '../../lib/captura/pacotesNativos';
import { preparoConcluido } from '../../lib/captura/pacotesNativos';
import { linhaDaTraducao, linhaDaTranscricao } from '../../lib/captura/painelDoProcessamento';
// Vocabulário dentro da captura: examinar a palavra, fichar no deck, mandar praticar.
import { criarPalavraDaFala } from '../../lib/captura/palavraDaFala';
import { temParcialVivo } from '../../lib/captura/parcialVivo';
// Pipeline de fala: VAD → STT → diarização → emissão, e a preparação dos modelos locais.
import { criarPipelineDeFala, type EnunciadoPendente, soltarOuvintesDaCaptura } from '../../lib/captura/pipelineDeFala';
import { preCarregarACaptura } from '../../lib/captura/preCargaDaCaptura';
import { lerRascunhos } from '../../lib/captura/rascunhoDaCaptura';
import { criarReguladorDaCaptura, type ReguladorDaCaptura } from '../../lib/captura/reguladorDaCaptura';
import { criarSalvarSessao, type EstadoDaIdentificacaoDeVoz } from '../../lib/captura/salvarSessao';
import { motorDaUltimaFala, seloDaFala } from '../../lib/captura/seloDaFala';
import { vetarSeCaiuComOModelo } from '../../lib/captura/sentinelaDoModelo';
// Produtor ÚNICO de palavra/cartão: o idioma vem da FRASE de onde a palavra saiu e a direção da
// tradução é decidida pelo idioma DA PALAVRA (não pelo par da sessão).
import { telaAcesaSuportada, usePreferenciaDeTelaAcesa, useTelaAcesa } from '../../lib/captura/telaAcesa';
// Relógio da sessão + pipeline de MT (retradução de degradados incluída).
import { chaveLigada, detectarIdiomaNaVirtual, saidaParaChamadaLigada } from '../../lib/captura/testesDoInterprete';
// Tipos e helpers de fala + o logger da captura (`lib/captura/tiposDaFala.ts`).
import {
  type CaptureScenario,
  clog,
  formatTime,
  SPEAKER_COLORS,
  type SpeakerProfile,
  type SpeechSegment,
  UNKNOWN_VOICE_COLOR,
  USER_COLOR,
  wordsFromText,
} from '../../lib/captura/tiposDaFala';
import { descartarRascunho, tentarDeNovo } from '../../lib/captura/trabalhoDeSalvar';
import { criarRelogioDaSessao, criarTraducaoDaFala, traducaoNaLegenda } from '../../lib/captura/traducaoDaFala';
import { modoDeTraducao, type PedidoSobDemanda } from '../../lib/captura/traducaoSobDemanda';
import { segurarTravaDaGravacao } from '../../lib/captura/travaDaGravacao';
import { usePalavrasConhecidas } from '../../lib/captura/usePalavrasConhecidas';
import { usePreparoDoInicio } from '../../lib/captura/usePreparoDoInicio';
import { useSemRede } from '../../lib/captura/useSemRede';
import { cenarioDasFontes, type CenarioDeCaptura } from '../../lib/cenarioDeCaptura';
import {
  consentiuNuvem,
  protegidoSemResponsavel,
  rapidoDoMicPermitido,
  useConsentimentoDeNuvem,
  useEscolhaDoMic,
} from '../../lib/consentimentoDeNuvem';
import { DominantLangTracker } from '../../lib/convoLang';
import {
  classificarDispositivo,
  dispositivoDaRota,
  lerSinaisDoDispositivo,
  perfilDoDispositivo,
} from '../../lib/dispositivo/perfil';
import {
  ESCALAS_DA_LEGENDA,
  lerEscalaDaLegenda,
  lerFonteDoQuest,
  mudarEscalaDaLegenda,
} from '../../lib/dispositivo/preferenciasDoQuest';
import { recursosDoAparelho } from '../../lib/dispositivo/recursos';
import { useSondaGuardada } from '../../lib/dispositivo/useSondaGuardada';
import { edicaoEstatica } from '../../lib/edicaoEstatica';
import { getEntitlements, temVozDaNuvem } from '../../lib/entitlements';
import { consentiuNuvemNaFala, EVENTO_DO_PROCESSAMENTO } from '../../lib/escolhaDoProcessamento';
import {
  estaNoCaderno,
  marcarSalva,
  renovarVistas,
  useEtiquetador,
  useSnapshotDasEtiquetas,
} from '../../lib/etiquetas/indiceDeEtiquetas';
import type { FalhaNaTela } from '../../lib/falhas/falhaNaTela';
import { flagLigada } from '../../lib/flagsCache';
import { t } from '../../lib/i18n';
import { estaAnonimo } from '../../lib/identidade';
// Configuração de idioma: fonte ÚNICA (`mine` = o que VOCÊ fala no mic; `studying` = o que você
// ESTUDA, o áudio estrangeiro). Antes os defaults nasciam aqui, em `useState`.
import {
  DEFAULT_LANG_CONFIG,
  fetchLangConfig,
  type LangConfig,
  onLangConfigChange,
  saveLangConfig,
} from '../../lib/langConfig';
import { baseLang, langLabel, langLabelNaUI, mtCoverage, toBcp47 } from '../../lib/languages';
import { lazyComRecarga } from '../../lib/lazyComRecarga';
import { guardarAbrirAoComecar, lerAbrirAoComecar } from '../../lib/legendas/janelaDoNavegador';
import { setNavGuard } from '../../lib/navGuard';
import { nuvemDoQuestAtiva, nuvemDoQuestExiste } from '../../lib/nuvemDoQuest';
import { creditosAbremANuvem } from '../../lib/nuvemPorCreditos';
import { pedirDestaqueEmPlanos } from '../../lib/ofertas/destaque';
import { OrdemDasTraducoes } from '../../lib/ordemDaTraducao';
import { usePalavrasAprendidas } from '../../lib/palavrasAprendidas';
import { PerfilAdaptativoDeIdioma } from '../../lib/perfilDeIdioma';
import { telasEnxutas } from '../../lib/polimento/base';
import { sentir } from '../../lib/polimento/sentidos';
import { politicaDaLegendaAtual } from '../../lib/politicaDaLegenda';
import { coreOnly } from '../../lib/profile';
import { perfilProtegido } from '../../lib/protecaoDoMenor';
import { informarNivelDoSom } from '../../lib/sinal/cenas';
import { play } from '../../lib/soundFx';
// Identificação automática de voz (diarização leve): embedding WeSpeaker por enunciado
// (worker WASM, 6,7MB) + agrupamento online → "Pessoa 1/2/3" com cor própria.
import { SpeakerClusterer } from '../../lib/speakerCluster';
import { disposeSpeakerId } from '../../lib/speakerId';
import { DEFAULT_TRANSCRIPT_SETTINGS, permiteSuperficieEscura, TranscriptSettings } from '../../lib/transcriptUtils';
import { speak as ttsSpeak } from '../../lib/tts';
// Cenário conversa sem fone: a caixa de som entra pelo mic — detecta e descarta.
import { aoUsoJustoDoDia } from '../../lib/usoJustoDoDia';
import { type Intervalo } from '../../lib/vazamento';
import { Recording, type VocabWord } from '../../types';
import AvisoDeNuvemSemConsentimento, { AvisoDeNuvemDoSinal } from '../AvisoDeNuvemSemConsentimento';
// A conversa em balões (lados opostos, agrupamento por pessoa, estado vazio que ensina).
// Um componente só serve a tela embutida E o Modo Foco — antes eram dois blocos que divergiam.
import AvisoDaExtensao from './captura/AvisoDaExtensao';
import { useAvatarDaLegenda } from './captura/legendas/AvatarDaLegenda';
import AoVivoSinal, { EncerrarSinal, FimDaCapturaSinal } from './sinal/AoVivoSinal';

/** O benchmark do aparelho agendado pela última saída da captura (cancelado por uma captura nova). */
let benchmarkPendente: AbortController | null = null;
import { correcaoNaPratica, praticaPossivel } from '../../core/assistente/praticaDaConversa';
import type { FalaDoAssistente, MarcaNaLinha } from '../../core/assistente/telaDoAssistente';
import {
  FLAG_ASSISTENTE_AO_VIVO,
  FLAG_CARTAO_COM_AUDIO,
  FLAG_CARTAO_COM_CENA,
  FLAG_CENA_VIVA,
  FLAG_LEGENDA_FLUTUANTE_V2,
  FLAG_TRADUTOR_MULTILINGUE,
  FLAG_VISUAL_SINAL,
} from '../../core/planos';
import { usePaginaVisivel } from '../../hooks/usePaginaVisivel';
import {
  contextoDasFalas,
  falasDoAssistente as falasParaOAssistente,
  paginaMostraOAssistente,
} from '../../lib/assistente/falasDoAssistente';
import { esperaDaLegenda, mioloDoPreparo } from '../../lib/captura/esperaDoPreparo';
import { useCapturaDaExtensao } from '../../lib/captura/useCapturaDaExtensao';
import { guardarClipeDaFraseSalva } from '../../lib/cartoes/audioDoCartao/daFala';
import { cenaDoCartaoAtiva, guardarCenaDoCartao } from '../../lib/cartoes/cenaDoCartao';
import { useFlag } from '../../lib/flags';
import { estabilizarFalas } from '../../lib/legendas/estabilizarFalas';
import { useMedicaoDoAoVivo } from '../../lib/medicao/useMedicaoDoAoVivo';
import { useMinutosAoVivo } from '../../lib/minutosAoVivo/useMinutosAoVivo';
import { aoMudarEstadoDaTela, estadoDaTela, mudarEstadoDaTela } from '../../lib/polimento/interprete';
import GuidePanel from '../GuidePanel';
// Bandeira SVG do idioma (nunca emoji: o Windows renderiza 🇧🇷 como "BR") + o rótulo curto.
import { LangFlag } from '../LangFlag';
import ModelPrepPanel, { LinhaDaOfertaDoPreciso, type ModelPrepState } from '../ModelPrepPanel';
import { toast } from '../Toast';
import { Dialogo, fecharDialogoDe } from '../ui';
import AjudaDoMicrofone from './captura/AjudaDoMicrofone';
import { ComoRespondoNaPagina } from './captura/assistente/AssistenteNaPagina';
import { rotuloDaMarca } from './captura/assistente/TextoComMarcas';
import { useAssistenteAoVivo } from './captura/assistente/useAssistenteAoVivo';
import AvisoDaCoberturaDoPar from './captura/AvisoDaCoberturaDoPar';
import AvisoDaFranquia from './captura/AvisoDaFranquia';
import AvisoDaRedeNoDownload from './captura/AvisoDaRedeNoDownload';
import AvisoDeFalha from './captura/AvisoDeFalha';
import AvisoDoTradutorLocal from './captura/AvisoDoTradutorLocal';
import AvisoDoUsoDoDia from './captura/AvisoDoUsoDoDia';
import CapturaNaoSalva from './captura/CapturaNaoSalva';
import CapturaDoPrototipo from './captura/celular/CapturaDoPrototipo';
import type { FalaTocada, NuanceNaFolhaDaFrase } from './captura/celular/FolhaDaFrase';
import FolhaDeOpcoes from './captura/celular/FolhaDeOpcoes';
import type { RealceDaPalavra } from './captura/celular/FolhasDoPrototipo';
// Subcomponentes locais da captura (um arquivo por componente, em `views/captura/`).
import EncerrarSessao from './captura/EncerrarSessao';
import { AjudaNoPainel } from './captura/enxuta/pecas';
import type { Lado } from './captura/IdiomasDaSessao';
import { JANELA_FECHADA, useJanelaFlutuante, type VistaDaJanela } from './captura/legendas/useJanelaFlutuante';
import type { LegendaAoVivo } from './captura/LegendasFlutuantes';
import { useVezNaPagina } from './captura/minhaVez/useVezNaPagina';
import type { ModeloDaCaptura } from './captura/ModeloNoDispositivo';
import { modelosDaCaptura as listarModelosDaCaptura } from './captura/modelosDaCaptura';
import ModoDesempenho from './captura/ModoDesempenho';
import NuvemDoQuest from './captura/NuvemDoQuest';
import NuvemPremiadaNaCaptura from './captura/NuvemPremiadaNaCaptura';
import PainelDoModoLeve from './captura/PainelDoModoLeve';
import PerguntaDeCreditos from './captura/PerguntaDeCreditos';
import EncerrarNoQuest from './captura/quest/EncerrarNoQuest';
import HistoricoDoPrototipo from './captura/quest/HistoricoDoPrototipo';
import { resumoDaDirecao as resumoDaDirecaoPuro } from './captura/resumoDaDirecao';
import TranscriptVisualSettings, { TEMA } from './captura/TranscriptVisualSettings';
import { CampoLinha, Interruptor, Segmentos } from './vocab/Dialogo';

/* A oferta "Legenda sem baixar nada" só existe no desktop fraco, antes de começar: fora do JS da tela
   para todo o resto (`lib/captura/legendaSemBaixar.ts`). */
/* A oferta da nuvem grátis para aparelho fraco (A10): só existe no aparelho que precisa dela. */
/* A FOLHA DA CENA (flag `cartao_com_cena`): só chega quando a pessoa pede "Guardar a cena". */
const FolhaDaCena = lazyComRecarga(() => import('./captura/FolhaDaCena'));
const OfertaDaNuvemDeAlivio = lazyComRecarga(() => import('./captura/OfertaDaNuvemDeAlivio'));
/* O MODO INTÉRPRETE (E3 da Fase E): a tela, o controle e a fila de voz chegam só quando alguém entra nele. */
import { detectarOutroGuardado, guardarDetectarOutro } from './captura/interprete/modoDaConversa';
import type { AutomaticoNoPlano } from './captura/interprete/ModoInterprete';
import { PaginaDoInterprete } from './captura/interprete/paginaSobDemanda';
import type { PraticaNaConversa } from './captura/interprete/praticaNaConversa';

const ModoInterprete = lazyComRecarga(() => import('./captura/interprete/ModoInterprete'));
const ConversaVirtual = lazyComRecarga(() => import('./captura/interprete/ConversaVirtual'));
/* O QUE SÓ APARECE QUANDO A PESSOA TOCA EM ALGO: fora do JS que a tela precisa para abrir, e baixado logo depois, com o navegador à toa
   (`aquecerOQueAbreDepois`). Assim abre na hora e, no meio de uma captura, nada depende de um arquivo que ainda não chegou. */
const ChatTranscript = lazyComRecarga(() => import('../ChatTranscript'));
const AjustesDoAssistente = lazyComRecarga(() => import('./captura/assistente/AjustesDoAssistente'));
const FolhasDoPrototipo = lazyComRecarga(() => import('./captura/celular/FolhasDoPrototipo'));
const EscolhaDoMicrofone = lazyComRecarga(() => import('./captura/EscolhaDoMicrofone'));
const GuiaDoAudioDaTela = lazyComRecarga(() => import('./captura/GuiaDoAudioDaTela'));
const IdiomasDaSessao = lazyComRecarga(() => import('./captura/IdiomasDaSessao'));
const ModeloNoDispositivo = lazyComRecarga(() => import('./captura/ModeloNoDispositivo'));
const ResumoDaSessaoNoQuest = lazyComRecarga(() => import('./captura/quest/ResumoDaSessaoNoQuest'));
const MinhaVezNaPagina = lazyComRecarga(() => import('./captura/minhaVez/MinhaVezNaPagina'));
const aquecerOQueAbreDepois = (noQuest: boolean) => {
  for (const tela of [
    FolhasDoPrototipo,
    IdiomasDaSessao,
    ModeloNoDispositivo,
    EscolhaDoMicrofone,
    GuiaDoAudioDaTela,
    AjustesDoAssistente,
    MinhaVezNaPagina,
    ChatTranscript,
    ...(noQuest ? [ResumoDaSessaoNoQuest] : []),
  ])
    void tela.carregar().catch(() => undefined);
};

export default function LiveCapture({
  onSave,
  onTranscriptChange,
  resumingRecordingId,
  recordings,
  onRecordingsChange,
  onChangeView,
  onEntrar,
  ageProfile = 'pro',
  entrada = 'captura',
}: {
  /**
   * Por onde a pessoa entrou: a Captura de sempre, ou o INTÉRPRETE do menu (a mesma captura, aberta na
   * tela de começar a conversa, `PaginaDoInterprete`). Sair do intérprete volta a essa tela.
   */
  entrada?: 'captura' | 'interprete';
  onSave: (recording: Recording, shouldRedirect?: boolean) => void;
  onTranscriptChange?: (text: string) => void;
  resumingRecordingId?: string | null;
  recordings?: Recording[];
  /** A lista do App: o áudio que sobe depois de salvar e a gravação antiga apagada no aviso do teto. */
  onRecordingsChange?: React.Dispatch<React.SetStateAction<Recording[]>>;
  /** Entrar ou criar conta (o login do App) — a saída do teto sem conta na edição completa. */
  onEntrar?: () => void;
  /** Navegação entre telas (ex.: "praticar esta frase" a partir da captura ao vivo). */
  onChangeView?: (view: string, data?: any) => void;
  ageProfile?: 'kids' | 'pro' | 'senior';
}) {
  /* AVISOS DA TELA pelo toast global do app (o `.toast` do protótipo). A captura tinha um balão
     próprio no topo; as chamadas de "apagar" (`setFeedbackMsg('')`) viram nada. */
  const setFeedbackMsg = useCallback((msg: string) => {
    if (msg) toast.info(msg);
  }, []);
  useEffect(() => {
    const aquecer = () => aquecerOQueAbreDepois(perfilDoDispositivo().tipo === 'quest');
    const ocioso = 'requestIdleCallback' in window;
    const id = ocioso ? window.requestIdleCallback(aquecer, { timeout: 4000 }) : window.setTimeout(aquecer, 1500);
    return () => (ocioso ? window.cancelIdleCallback(id) : window.clearTimeout(id));
  }, []);
  /* O USO JUSTO DO DIA (matriz v2, ADR 0011): a nuvem recusou com 429 `uso_justo_do_dia`, o adaptador
     já pausou e o aparelho assumiu a legenda; a tela só dá o recado FUNCIONAL, uma vez por dia
     (`lib/usoJustoDoDia`). Nada de oferta: quem chega aqui já assina. */
  useEffect(
    () => aoUsoJustoDoDia(() => setFeedbackMsg(t('A nuvem descansa até amanhã; a legenda segue no aparelho.'))),
    [setFeedbackMsg],
  );
  /* PRÉ-CARGA DOS CHUNKS da captura (modelos-confiaveis-e-offline 4.1): com a tela aberta e internet, o que o "Iniciar" pede
     já fica no cache; no ocioso, para não disputar a banda com a tela. */
  useEffect(() => {
    const iniciar = () => void preCarregarACaptura();
    const ocioso = 'requestIdleCallback' in window;
    const id = ocioso ? window.requestIdleCallback(iniciar, { timeout: 5000 }) : window.setTimeout(iniciar, 2000);
    return () => {
      if (ocioso) window.cancelIdleCallback(id);
      else window.clearTimeout(id);
    };
  }, []);
  // Diagnóstico de captura do áudio do sistema (botão "Testar").
  const [probe, setProbe] = useState<SystemAudioProbe | null>(null);
  const [probing, setProbing] = useState(false);
  const handleProbeSystem = async () => {
    setProbing(true);
    setProbe(null);
    try {
      setProbe(
        systemSource === 'server'
          ? await probeServerLoopback()
          : systemSource === 'loopback'
            ? await probeLoopback(loopbackDeviceId || undefined)
            : await probeSystemAudio(),
      );
    } catch (e) {
      // O Windows recusou o áudio da janela/tela: o mesmo guia da captura, com as saídas que funcionam.
      if ((e as Error & { code?: string }).code === 'AUDIO_DA_TELA_INDISPONIVEL')
        setGuiaDeAudio('AUDIO_DA_TELA_INDISPONIVEL');
      else {
        setFeedbackMsg('Teste cancelado/bloqueado: ' + (e as Error).message);
        setTimeout(() => setFeedbackMsg(''), 5000);
      }
    } finally {
      setProbing(false);
      setAudioDaTelaFalhou(audioDaTelaFalhouNesteAparelho());
    }
  };

  // --- MODAL DE ENCERRAMENTO DA SESSÃO ---
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [customSessionTitle, setCustomSessionTitle] = useState('');
  const [customSessionImage, setCustomSessionImage] = useState(''); // capa escolhida (URL ou data URL)
  const [imgQuery, setImgQuery] = useState('');
  const coverFileRef = useRef<HTMLInputElement>(null);
  // Áudio real gravado nesta sessão — guardado até o usuário confirmar o save no modal.
  const recordedAudioRef = useRef<Blob | null>(null);

  // --- MODO RETOMAR ---
  // Espelho LOCAL do id em retomada: começa com a prop e pode ser limpo pelo botão
  // "sair do modo retomar" (o App só zera a prop DEPOIS de salvar). Toda a lógica de
  // persistência olha para `resumeId`, não para a prop.
  const [resumeId, setResumeId] = useState<string | null>(resumingRecordingId ?? null);

  // --- TRANSCRIPT CUSTOM CUSTOMIZATION SETTINGS ---
  const [tsSettings, setTsSettings] = useState<TranscriptSettings>(() => {
    const saved = localStorage.getItem('transcriptSettings');
    if (saved) {
      try {
        // Os padrões por baixo: ajuste salvo antes de um campo existir (o `estilo`, na onda 4) não
        // chega vazio à tela.
        return { ...DEFAULT_TRANSCRIPT_SETTINGS, ...JSON.parse(saved) };
      } catch {
        /* leitura opcional: sem ajustes salvos, segue o padrão */
      }
    }
    return DEFAULT_TRANSCRIPT_SETTINGS;
  });
  /**
   * Painel de leitura escuro (o do design). Cede a vez para os presets de leitura escolhidos à
   * mão (Sépia/Oceano/Neon/Alto Contraste), que pintam o próprio fundo claro.
   */
  const transcricaoEscura = permiteSuperficieEscura(tsSettings);

  const updateSetting = <K extends keyof TranscriptSettings>(key: K, value: TranscriptSettings[K]) => {
    setTsSettings((prev) => {
      const updated = { ...prev, [key]: value };
      localStorage.setItem('transcriptSettings', JSON.stringify(updated));
      window.dispatchEvent(new Event('transcriptSettingsChanged'));
      return updated;
    });
  };

  useEffect(() => {
    const handleSettingsChange = () => {
      const saved = localStorage.getItem('transcriptSettings');
      if (saved) {
        try {
          setTsSettings({ ...DEFAULT_TRANSCRIPT_SETTINGS, ...JSON.parse(saved) });
        } catch {
          /* idem: ausência de ajuste não é erro */
        }
      }
    };
    window.addEventListener('transcriptSettingsChanged', handleSettingsChange);
    window.addEventListener('storage', handleSettingsChange);
    return () => {
      window.removeEventListener('transcriptSettingsChanged', handleSettingsChange);
      window.removeEventListener('storage', handleSettingsChange);
    };
  }, []);

  const [isFocusMode, setIsFocusMode] = useState(false);
  /** Guia pós-erro do compartilhamento ('JANELA_SEM_AUDIO' | 'SEM_AUDIO_COMPARTILHADO' |
   *  'AUDIO_DA_TELA_INDISPONIVEL' | 'NAVEGADOR_SEM_AUDIO_DA_TELA'). */
  const [guiaDeAudio, setGuiaDeAudio] = useState<string | null>(null);
  /** O Windows já recusou o áudio da janela/tela NESTE navegador (lembrado pela captura): a dica da
   *  rota "Compartilhar" passa a recomendar a aba ou o loopback antes do próximo clique. */
  const [audioDaTelaFalhou, setAudioDaTelaFalhou] = useState(audioDaTelaFalhouNesteAparelho);
  useEffect(() => {
    if (guiaDeAudio) setAudioDaTelaFalhou(audioDaTelaFalhouNesteAparelho());
  }, [guiaDeAudio]);
  /** O diálogo "Modelo no dispositivo" (C9), aberto pelo selo do cabeçalho. */
  const [modeloAberto, setModeloAberto] = useState(false);

  // --- PERSISTENT SESSION CONFIGURATIONS ---
  // Dispositivos de áudio REAIS (enumerados via enumerateDevices). '' = padrão do SO.
  const [inputDeviceId, setInputDeviceId] = useState('');
  const [outputDeviceId, setOutputDeviceId] = useState('');
  const [audioInputs, setAudioInputs] = useState<AudioDevice[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<AudioDevice[]>([]);
  const [deviceLabelsReady, setDeviceLabelsReady] = useState(false);
  // Motor de transcrição do MICROFONE: 'browser' = Web Speech (rápido, leve, ótimo p/ PT — PADRÃO)
  // ou 'whisper' = getUserMedia+VAD+Whisper local (offline, escolhe dispositivo). Persistido.
  const [micEngine, setMicEngine] = useState<'browser' | 'whisper'>('browser');
  const webSpeechSupported =
    typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  /* "RÁPIDO" OU "PRIVADO" (`lib/captura/motorDoMicrofone.ts`): sem o reconhecimento no aparelho, a
     primeira abertura do mic pergunta; `startMic` espera a resposta por esta promessa. A resposta
     fica nas preferências (consentimento próprio, com data) e muda no painel de ajustes. */
  const [pedidoDaEscolhaDoMic, setPedidoDaEscolhaDoMic] = useState<((e: EscolhaDoMic | null) => void) | null>(null);
  /** O "Privado" desta pergunta é o reconhecimento do próprio navegador (pacote a instalar)? */
  const [privadoPeloNavegador, setPrivadoPeloNavegador] = useState(false);
  const { escolha: escolhaDoMic, escolher: escolherNoMic } = useEscolhaDoMic();
  const perguntarEscolhaDoMic = ({ pacoteDoNavegador }: { pacoteDoNavegador: boolean }) =>
    new Promise<EscolhaDoMic | null>((responder) => {
      setPrivadoPeloNavegador(pacoteDoNavegador);
      setPedidoDaEscolhaDoMic(() => responder);
    });
  /** Guarda ANTES de responder: o `startMic` que espera já lê a escolha gravada. */
  const trocarEscolhaDoMic = (e: EscolhaDoMic) =>
    void escolherNoMic(e).then((ok) => {
      if (!ok) toast.warn(t('Não consegui registrar a escolha. Verifique a conexão e tente de novo.'));
    });
  const responderEscolhaDoMic = (e: EscolhaDoMic | null) => {
    if (e) trocarEscolhaDoMic(e);
    pedidoDaEscolhaDoMic?.(e);
    setPedidoDaEscolhaDoMic(null);
  };
  // Velocidade do TTS (escutar tradução/palavra). Persistida em settings.ui.
  const [ttsSpeed, setTtsSpeed] = useState(1.0);
  /* Waveform REAL: o pico do nível (0..1) que segue o áudio capturado, não animação falsa. As fontes
     escrevem aqui; quem amostra e desenha é `OndasDoNivel`, uma folha com o próprio laço. Antes era um
     `setLevels` a cada 50 ms AQUI, e esta tela inteira re-renderizava 20 vezes por segundo. */
  const currentLevelRef = useRef(0); // peak-hold do nível instantâneo (as fontes escrevem aqui)
  const meterRef = useRef<{ stop: () => void } | null>(null); // medidor de mic p/ o motor navegador
  const pushLevel = (v: number) => {
    if (v > currentLevelRef.current) currentLevelRef.current = v;
    if (v > nivelDaOndaRef.current) nivelDaOndaRef.current = v;
  };
  /* A onda do Sinal lê o MESMO som por uma ref só dela: a janela flutuante zera a de cima quando amostra. */
  const nivelDaOndaRef = useRef(0);
  const lerNivelDaOnda = React.useCallback(() => {
    const v = nivelDaOndaRef.current;
    nivelDaOndaRef.current = v < 0.01 ? 0 : v * 0.86;
    return v;
  }, []);
  /* O Conversar mostra o mesmo som em duas ondas, e pega o volume por aqui. */
  useEffect(() => {
    informarNivelDoSom(lerNivelDaOnda);
    return () => informarNivelDoSom(null);
  }, [lerNivelDaOnda]);
  // Nome do perfil que de fato roda no gateway (Configurações → Perfil de IA).
  const activeProfileName = getActiveProfile().name;
  const [showConfigPanel, setShowConfigPanel] = useState(false);
  /** Gaveta do passo-a-passo de setup (Stereo Mix / VB-Cable). Ver o efeito logo abaixo. */
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  /** Em Kids/Sênior, a escolha de ROTA técnica começa recolhida (`coreOnly`). */
  const [showAdvancedRoutes, setShowAdvancedRoutes] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  // Rota STT ativa (selo honesto do header) + preferência de qualidade (roteador).
  /* A rota do STT (ex.: "Whisper small · local") — o selo do protótipo mostra o tamanho do modelo, e
     a rota aparece no diálogo "Modelo no dispositivo". */
  const [sttRouteLabel, setSttRouteLabel] = useState('');
  /** O que a política de rota prevê para esta captura (uma decisão por fonte): o selo da fala o lê. */
  const [rotaPrevista, setRotaPrevista] = useState<DecisaoDeRota[]>([]);
  /** O áudio da aba está no reconhecedor do navegador, no aparelho (`webSpeechDoSistema.ts`). */
  const [sistemaNoNavegador, setSistemaNoNavegador] = useState(false);
  const [sttQuality, setSttQuality] = useState<SttQuality>(() => getSttQuality());
  /** A pessoa já escolheu a qualidade (ou Aparelho | Nuvem) nesta montagem: a carga assíncrona dos ajustes não a desfaz. */
  const qualidadeTocadaRef = useRef(false);
  /* A escolha Aparelho | Nuvem (painel de processamento, Ajustes) grava a qualidade no espelho local e
     avisa: a Captura aberta passa a valer com ela. */
  useEffect(() => {
    const aoMudar = () => {
      qualidadeTocadaRef.current = true;
      setSttQuality(getSttQuality());
    };
    window.addEventListener(EVENTO_DO_PROCESSAMENTO, aoMudar);
    return () => window.removeEventListener(EVENTO_DO_PROCESSAMENTO, aoMudar);
  }, []);
  /* Há um ADAPTADOR WebGPU? (não só `navigator.gpu`). Começa com o palpite síncrono e vira a medida
     assim que o navegador responde — o selo e o tamanho do download mudam junto. */
  const [temGpu, setTemGpu] = useState<boolean>(() => webGpuProvavel());
  useEffect(() => {
    let vivo = true;
    void temAdaptadorWebGpu().then((v) => vivo && setTemGpu(v));
    return () => {
      vivo = false;
    };
  }, []);
  /* O PERFIL DO APARELHO (`lib/dispositivo/perfil.ts`): Quest/celular não têm áudio do sistema,
     baixam modelos menores (q8) e liberam a memória ao sair da tela. */
  const perfilDoAparelho = useMemo(() => classificarDispositivo(lerSinaisDoDispositivo(temGpu)), [temGpu]);
  const perfilDoAparelhoRef = useRef(perfilDoAparelho);
  /* A sonda GUARDADA, para as estimativas de download baterem com a rota real (`useSondaGuardada`). */
  const sondaGuardada = useSondaGuardada();
  /* O Parakeet vetado neste aparelho (a aba caiu com ele) sai das estimativas, como sai da rota real
     (`entradaDoParakeet`): senão a folha de início mostra o tamanho dele e ~0 MB a baixar. */
  const [parakeetVetado, setParakeetVetado] = useState(false);
  useEffect(() => {
    let vivo = true;
    void import('../../lib/dispositivo/sonda')
      .then(async (m) => {
        await vetarSeCaiuComOModelo(ID_DO_PARAKEET, m.proibirModelo);
        return m.modeloProibido(ID_DO_PARAKEET);
      })
      .then((v) => vivo && setParakeetVetado(v))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [sondaGuardada]);
  perfilDoAparelhoRef.current = perfilDoAparelho;

  // --- SPEAKER DIARIZATION STATE ---
  // Só os dois falantes REAIS por origem de áudio (você = mic, sistema = aba/loopback). Nada de
  // perfis pré-populados com estatísticas inventadas — % de fala é derivado dos segmentos reais
  const [speakerProfiles, setSpeakerProfiles] = useState<SpeakerProfile[]>([
    { id: 'user', name: 'Você', color: USER_COLOR, isActive: true },
    { id: 'system', name: 'Outros', color: UNKNOWN_VOICE_COLOR, isActive: false },
  ]);
  /** A sessão que acabou de ser salva ficando na tela: o "Abrir a sessão salva" do protótipo. */
  const [sessaoSalva, setSessaoSalva] = useState<{ id: string; palavras: number | null } | null>(null);
  /* O foco do teclado acompanha o Foco cheio: ao entrar, vai para "Tela normal". */
  const sairDoFocoRef = useRef<HTMLButtonElement>(null);

  // ── IDENTIFICAÇÃO AUTOMÁTICA DE VOZ (cenário Conversa) ─────────────────────────────
  // Cada enunciado do SISTEMA ganha um embedding de voz (worker WASM) e cai num cluster:
  // cluster N ↔ perfil 'voice_N' ("Pessoa N", cor própria, renomeável no painel Falantes).
  // Best-effort de ponta a ponta: sem modelo (offline/1º uso) a captura segue com "Outros".
  const [speakerAutoId, setSpeakerAutoId] = useState(true);
  const speakerAutoIdRef = useRef(true);
  useEffect(() => {
    speakerAutoIdRef.current = speakerAutoId;
  }, [speakerAutoId]);
  /** O estado do separador de vozes (off | loading | ready | unavailable): o motor o escreve; nenhuma tela o lê hoje. */
  const [, setSpeakerIdStatus] = useState<EstadoDaIdentificacaoDeVoz>('off');
  const clustererRef = useRef(new SpeakerClusterer());
  /** Última voz identificada — enunciados curtos demais para identificar herdam esta. */
  const lastVoiceIdRef = useRef<string | null>(null);
  /** Falas de vozes AINDA provisórias (id do cluster → ids das falas), reetiquetadas na promoção. */
  const provisionalUttsRef = useRef<Map<number, string[]>>(new Map());
  /** Idioma dominante das falas DELES (multi-idioma: é para ele que a SUA fala é verta). */
  const dominantLangRef = useRef(new DominantLangTracker());
  /**
   * PERFIL ADAPTATIVO — o idioma que está sendo falado DE VERDADE, aprendido ao longo da sessão.
   *
   * Diferente do `DominantLangTracker`, que responde "para onde mando a MINHA fala", este
   * responde "o que eles estão falando" e CONVERGE: uma vez concluído, resiste a detecções
   * isoladas erradas (uma sessão real em português teve um trecho detectado como russo e um
   * "Thank you." como inglês). Sem ele, a decisão de destino era refeita a cada fala e a
   * interface nunca refletia o que o sistema já sabia.
   */
  const perfilIdiomaRef = useRef(new PerfilAdaptativoDeIdioma());
  /** O que o perfil concluiu, para a interface exibir. Vazio = ainda ouvindo. */
  const [idiomaObservado, setIdiomaObservado] = useState('');
  const idiomaObservadoRef = useRef('');
  useEffect(() => {
    idiomaObservadoRef.current = idiomaObservado;
  }, [idiomaObservado]);
  /**
   * PERFIL DO MICROFONE — o mic nunca alimentava o perfil acima (que é do SISTEMA), então o app
   * jamais aprendia que "eu falo" estava configurado errado. Este ouve só a sua voz; ao
   * convergir num idioma diferente do configurado, AVISA uma vez (não troca sozinho).
   */
  const perfilMicRef = useRef(new PerfilAdaptativoDeIdioma());
  const avisoIdiomaMicRef = useRef(false);
  /** Janelas de fala do SISTEMA (fechadas) e as em curso — base do detector de vazamento. */
  const sysFalasRef = useRef<Intervalo[]>([]);
  const sysAbertasRef = useRef<Map<number, number>>(new Map());
  /** Início (ms) de cada enunciado do MIC, por seq. */
  const micInicioRef = useRef<Map<number, number>>(new Map());
  const avisoVazamentoRef = useRef(false);

  /** Garante o perfil 'voice_N' (criado na 1ª fala daquela voz; nome/cor padrão renomeáveis). */
  const ensureVoiceProfile = (clusterId: number) => {
    const vid = `voice_${clusterId}`;
    setSpeakerProfiles((prev) =>
      prev.some((p) => p.id === vid)
        ? prev
        : [
            ...prev,
            {
              id: vid,
              name: `Pessoa ${clusterId}`,
              color: SPEAKER_COLORS[(clusterId - 1) % SPEAKER_COLORS.length],
              isActive: false,
            },
          ],
    );
    return vid;
  };

  // --- REAL-TIME VOICE TRANSCRIPTION STREAM ---
  const [isRecording, setIsRecording] = useState(false);
  /** Gravação PAUSADA pelo Parar enquanto o Encerrar está aberto (fontes vivas, relógio parado). */
  const [pausado, setPausado] = useState(false);
  const pausaInicioRef = useRef(0);
  const [timer, setTimer] = useState(0);
  // `sourceLang` ≡ config.mine (o idioma que VOCÊ fala) e `targetLang` ≡ config.studying (o que você
  // ESTUDA). Os valores iniciais vêm de `langConfig.ts` — este arquivo não é mais o dono do padrão de
  // idioma da app; a config real é carregada logo abaixo (fetchLangConfig) e gravada com saveLangConfig.
  const [sourceLang, setSourceLang] = useState(DEFAULT_LANG_CONFIG.mine);
  const [targetLang, setTargetLang] = useState(DEFAULT_LANG_CONFIG.studying);

  // Segmentos de fala capturados AO VIVO (começa vazio; sem simulação).
  const [speechSegments, setSpeechSegmentsCru] = useState<SpeechSegment[]>([]);
  /* LEGENDA SEGURA (change `legenda-segura-para-menores`): TODA escrita das falas passa pela política do perfil, e só
     esta versão envolvida sai da tela (pipeline, tradução, Web Speech, intérprete). O setter cru fica nestas duas linhas;
     `tests/legendaSeguraArquitetura.test.ts` falha se ele for usado em outro lugar. */
  const setSpeechSegments = useMemo(
    () =>
      comLegendaSegura(setSpeechSegmentsCru, politicaDaLegendaAtual, () =>
        setFeedbackMsg(
          t('Uma palavra foi ocultada pela proteção. O reconhecimento automático às vezes entende errado.'),
        ),
      ),
    [setFeedbackMsg],
  );
  // Espelho para os handlers assíncronos lerem as últimas falas (contexto da tradução comunicativa).
  const speechSegmentsRef = useRef<SpeechSegment[]>([]);
  useEffect(() => {
    speechSegmentsRef.current = speechSegments;
  }, [speechSegments]);

  // As falas das LEGENDAS FLUTUANTES, derivadas das falas REAIS (sem parciais vazios). 'system' =
  // eles (áudio da aba/sistema), o resto = você (microfone).
  // As últimas são procuradas DE TRÁS PARA FRENTE: filtrar a sessão inteira era O(n) por parcial.
  // 24, não 2 (ei/leg): a janela tem ritmo de leitura e histórico (até 5 à vista, ← → para voltar),
  // e é ela quem decide quais e quando aparecem.
  /* Identidade estável: a fala que não mudou continua o MESMO objeto, e a linha dela não é repintada a cada parcial. */
  const legendasAnteriores = useRef(new Map<string, LegendaAoVivo>());
  const legendasAoVivo: LegendaAoVivo[] = useMemo(() => {
    const nomeDe = (id: string) => speakerProfiles.find((p) => p.id === id)?.name ?? id;
    const ultimas: SpeechSegment[] = [];
    for (let i = speechSegments.length - 1; i >= 0 && ultimas.length < 24; i--) {
      const s = speechSegments[i];
      if (s.originalText && s.originalText.trim()) ultimas.unshift(s);
    }
    const novas = ultimas.map((s) => ({
      id: s.id,
      quem: nomeDe(s.speakerId),
      // Sem os espaços das pontas: as marcas do assistente vêm em posições desse mesmo texto (`falasDoAssistente`).
      original: s.originalText.trim(),
      // O "…" é o marcador de tradução a caminho: na legenda, some até a tradução chegar.
      traducao: s.translatedText === '…' ? '' : s.translatedText,
      lado: s.source === 'system' ? ('eles' as const) : ('voce' as const),
      lang: s.lang || undefined,
      parcial: !!s.isPartial,
      // Parciais vivos: o prefixo confirmado (a cauda depois dele é provisória). Sem a flag, `undefined`.
      confirmado: s.isPartial ? s.textoConfirmado : undefined,
      // Deixada sem tradução pela preferência "Tradução": a legenda oferece "Mostrar tradução".
      sobDemanda: !!s.traducaoSobDemanda && !s.isPartial,
    }));
    return estabilizarFalas(legendasAnteriores.current, novas);
  }, [speechSegments, speakerProfiles]);

  // Dispositivos de loopback candidatos (Stereo Mix / VB-Cable) entre os inputs enumerados.
  // `detected` = casou por heurística; se false, é o fallback com todos os inputs.
  const { devices: loopbackDevices, detected: loopbackDetected } = useMemo(
    () => filterLoopbackDevices(audioInputs),
    [audioInputs],
  );

  // Captura DUPLA e simultânea (como o desktop): microfone (sua voz) + sistema/aba (outros falantes).
  // AMBAS ligadas por PADRÃO: o caso de uso real é conversa/aula/chamada — você fala E ouve o outro
  // lado. Vir só com o mic marcado obrigava o usuário a descobrir e ligar o sistema toda vez (atrito
  // desnecessário). Quem quiser só uma das fontes desmarca a outra com um clique no hero card.
  // Padrão casa com o cenário inicial 'media' (assistir mídia): só o sistema ligado.
  /* SEM áudio do sistema (Android, iOS; e o Quest, que tem getDisplayMedia mas não o usa — `perfil.ts`)
     o microfone é a ÚNICA fonte: ele já nasce ligado, senão o "Iniciar" nasceria desabilitado sem motivo
     aparente. Clicar em Iniciar continua sendo o gesto deliberado que abre o microfone. Pelo PERFIL, e
     não pela API: no Quest de verdade a API existe, e o microfone nascia desligado. */
  /* NO QUEST a fonte é uma escolha de três (som do headset, microfone, os dois), guardada no aparelho
     e com "os dois" de fábrica: o microfone nasce conforme ela. */
  const [micEnabled, setMicEnabled] = useState(() =>
    perfilDoAparelho.tipo === 'quest' ? lerFonteDoQuest() !== 'headset' : !perfilDoAparelho.capturaDoSistema,
  );
  /** Ligou o mic no meio da sessão e o navegador ainda está perguntando pela permissão. */
  const [micAbrindo, setMicAbrindo] = useState(false);
  /**
   * Tocou em Iniciar e nenhuma fonte abriu ainda (a permissão, o `onaudiostart` da Web Speech, o
   * seletor da aba). O relógio e o "Ouvindo…" esperam (`aoAbrirFonte`); o botão diz "Abrindo…".
   */
  const [abrindoCaptura, setAbrindoCaptura] = useState(false);
  /** A folha do início (`inicioDaCaptura.ts`): a pergunta do motor e/ou o download, antes da sessão. */
  const [folhaDoInicio, setFolhaDoInicio] = useState<Extract<PassoDoInicio, { tipo: 'folha' }> | null>(null);
  /** O microfone não abriu: a ajuda daquele aparelho (`ajudaDoMicrofone.ts`). */
  const [falhaDoMic, setFalhaDoMic] = useState<AjudaDoMic | null>(null);
  /** A captura não começou: o aviso em pt-BR, com a ação, até a próxima tentativa (DISP-04). */
  const [falhaDoInicio, setFalhaDoInicio] = useState<FalhaNaTela | null>(null);
  /** Fechou (ou já aceitou) o aviso do bipe do Android nesta tela. */
  const [dispensouBipe, setDispensouBipe] = useState(false);
  /* AS FOLHAS DA CAPTURA (`captura/celular/*`): a fala e a palavra tocadas (as folhas de baixo), as
     opções e a troca de modo antes de gravar. */
  const [falaTocada, setFalaTocada] = useState<FalaTocada | null>(null);
  const [palavraTocada, setPalavraTocada] = useState<{
    palavra: string;
    frase: string;
    lang: string;
    daFrase: FalaTocada | null;
    /** Veio de um destaque do assistente ao vivo: o cartão traz o tipo e o sentido. */
    realce?: RealceDaPalavra;
  } | null>(null);
  const [opcoesAbertas, setOpcoesAbertas] = useState(false);
  const [trocandoModo, setTrocandoModo] = useState(false);
  /** A prática (Repetir eu / Falar eu) emudeceu a captura: as folhas devolvem o microfone ao fechar. */
  const mutouParaPraticarRef = useRef(false);

  /* OS IDIOMAS DA SESSÃO. O par virou um chip; os campos, a busca e a explicação da direção moram
     no diálogo que ele abre (`IdiomasDaSessao`, o C7 do protótipo) — antes ocupavam três linhas
     permanentes de uma tela cujo único gesto é gravar. `<dialog>` nativo: Esc e foco de graça. */
  const [idiomasAbertos, setIdiomasAbertos] = useState(false);
  // O Foco Cheio sai com Esc — a não ser que haja um diálogo aberto por cima (ele é quem fecha).
  useEffect(() => {
    if (!isFocusMode) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      setIsFocusMode(false);
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [isFocusMode]);
  // O teclado vai junto: entrar põe o foco em "Tela normal".
  useEffect(() => {
    if (isFocusMode) requestAnimationFrame(() => sairDoFocoRef.current?.focus());
  }, [isFocusMode]);
  /**
   * O SOM DO COMPUTADOR ENTRA SEMPRE — deixou de ser estado porque deixou de ser escolha.
   *
   * Continua existindo como variável, e não como `true` espalhado pelo arquivo, porque os
   * caminhos de ERRO dependem dela: quando a captura do sistema falha (a pessoa fecha a caixa de
   * compartilhamento), é `systemEnabled` que decide se a sessão morre ou segue só com o microfone.
   * Anotado como `boolean` de propósito: sem isso o TypeScript estreita para o literal `true` e
   * passa a tratar esses ramos de erro como inalcançáveis.
   */
  /* A FONTE NO QUEST: "Som do headset" compartilha a visão com o áudio; "Microfone" capta a voz, sem
     compartilhar nada; "Os dois" faz as duas coisas (conversa sobre um vídeo, aula com perguntas). */
  const [fonteDoQuest] = useState(lerFonteDoQuest);
  /* "Usar o microfone" no guia do navegador que não entrega o som da tela (Safari, Firefox): o som do
     computador sai desta sessão da tela, e a captura segue só pelo microfone. */
  const [somDaTelaDispensado, setSomDaTelaDispensado] = useState(false);
  const systemEnabled: boolean =
    perfilDoAparelho.capturaDoSistema &&
    !(perfilDoAparelho.tipo === 'quest' && fonteDoQuest === 'mic') &&
    !somDaTelaDispensado;
  // COMO capturar o áudio do sistema: 'display' = compartilhar aba/tela (getDisplayMedia; zero
  // setup, mas o áudio de TELA sofre a limitação NotReadableError no Windows) ou 'loopback' =
  // dispositivo de entrada de loopback (Stereo Mix / VB-Cable via getUserMedia; à prova de falhas,
  // capta o sistema INTEIRO incl. Discord/jogos, com setup único). Persistido em settings.ui.
  const [systemSource, setSystemSource] = useState<'display' | 'loopback' | 'server'>('display');
  /* A extensão do Frasy (flag `captura_da_extensao` + `?fonte=extensao`): sem os dois, estado `null` e nenhum ouvinte. */
  const { estado: estadoDaExtensao, receptorRef: extensaoRef } = useCapturaDaExtensao();
  // MODO DESEMPENHO (jogos): pula os decodes PARCIAIS (a legenda só aparece no fim de cada frase).
  // Corta a maior fatia de GPU/CPU da captura contínua — o decode final continua intacto.
  /* Começa LIGADO no aparelho leve (Quest, celular fraco, desktop de 2 núcleos): ali o parcial é o
     que mais trava a aba, e esperar o regulador descobrir isso custa as primeiras falas. A escolha
     salva em `ui.perfMode` (o interruptor abaixo) vence assim que os ajustes carregam.
     O AUTOMÁTICO não é o modo inteiro: guarda UM parcial por fala, com 1,5 s dela, senão a 1ª legenda
     espera o fim da frase (5,0 s contra 2,0 s na bancada; `PRIMEIRO_PARCIAL_DO_AUTOMATICO_MS`). O pipeline
     sabe qual é pelo `perfModeEscolhidoRef`; o que a pessoa liga cumpre "só no fim de cada frase". */
  const [perfMode, setPerfMode] = useState(() => perfilDoAparelho.leve);
  const perfModeRef = useRef(perfMode);
  /* O modo leve AUTOMÁTICO não é escolha da pessoa: só vira preferência salva quando ela mexe no
     interruptor (ou quando já havia uma salva). Sem isto, o primeiro ajuste salvo por qualquer outro
     motivo gravava o valor automático em `ui.perfMode`, e ele passava a valer como manual para
     sempre — até num aparelho que depois se mostrasse forte. */
  const perfModeEscolhidoRef = useRef(false);
  /* O mesmo "escolhido", como estado: a descrição do interruptor muda com ele (`ModoDesempenho`), e o
     ajuste salvo pode chegar com o mesmo valor do automático — só o ref não faria a tela renderizar. */
  const [perfModeEscolhido, setPerfModeEscolhido] = useState(false);
  useEffect(() => {
    perfModeRef.current = perfMode;
  }, [perfMode]);
  // MULTI-IDIOMA: em vez de fixar "Eles falam = X", o Whisper detecta o idioma de CADA fala do
  // sistema (lobby com gente de vários países, chamadas mistas) e o Tradutor IA do servidor
  // (que dispensa origem declarada) traduz tudo para o SEU idioma.
  // LIGADO por padrão (decisão de atrito): o usuário novo não precisa saber de antemão o
  // idioma do que vai ouvir — cada fala é detectada e traduzida para o idioma dele. Quem
  // escolher um idioma fixo no seletor desliga isto na hora (a escolha fica persistida).
  const [autoDetectLang, setAutoDetectLang] = useState(true);
  const autoDetectLangRef = useRef(true);
  useEffect(() => {
    autoDetectLangRef.current = autoDetectLang;
  }, [autoDetectLang]);
  // O MESMO para "Eu falo": conteúdo no idioma nativo, fala misturada, ou o usuário alternando
  // idiomas — o Whisper detecta cada fala do MIC e traduz para o idioma de estudo. (A Web Speech
  // não autodetecta; nesse motor a escolha vale só para o Whisper do mic.)
  const [autoDetectMyLang, setAutoDetectMyLang] = useState(false);
  const autoDetectMyLangRef = useRef(false);
  useEffect(() => {
    autoDetectMyLangRef.current = autoDetectMyLang;
  }, [autoDetectMyLang]);

  // CENÁRIO DE CAPTURA — a intenção do usuário decide fontes, rótulos e painéis.
  // 'media' = assistir vídeo/aula/podcast (só sistema) · 'conversation' = chamada/reunião
  // (mic+sistema) · 'mic' = praticar a própria voz (só mic). Trocar de cenário só ajusta as
  // FONTES; os idiomas escolhidos permanecem. (O tipo vive em `lib/captura/tiposDaFala.ts`.)
  // Nunca o `interprete` (Fase E): o intérprete tem a tela própria, que põe o cenário no ref do pipeline.
  const [captureScenario, setCaptureScenario] = useState<CenarioDeCaptura>(() =>
    cenarioDasFontes(micEnabled, systemEnabled),
  );
  // Espelho p/ os handlers assíncronos (a identificação de voz só roda no cenário Conversa).
  const captureScenarioRef = useRef<CaptureScenario>(captureScenario);
  /* O MODO INTÉRPRETE (E3 da Fase E): a tela própria (`ModoInterprete`, por `import()`) fica por cima
     da captura. Aberto, o cenário do pipeline é `interprete` (a direção vem do lado tocado). A SESSÃO
     do intérprete dura além da tela: o Encerrar que abre ao sair salva com `scenario: interprete`, e
     "Continuar gravando" devolve a tela. A ponte liga o pipeline, as fontes e a tradução ao controle
     da tela aberta; sem tela, ela é `null` e nada muda. */
  const [interpreteAberto, setInterpreteAberto] = useState(false);
  /* "DETECTAR" O IDIOMA DA OUTRA PESSOA (pedido do dono, 17/10): só com o automático no plano, que é quem
     mede o idioma de cada fala. Com ele, o idioma dela chega VAZIO à conversa e é descoberto na primeira
     fala (`interpreteAutomatico.ts`). A escolha é do intérprete, à parte do "Detectar" da captura. */
  const [detectarOutroEscolhido, setDetectarOutro] = useState(detectarOutroGuardado);
  const detectarOutro = detectarOutroEscolhido && !!getEntitlements().interpreteAutomatico;
  const detectarOutroRef = useRef(detectarOutro);
  detectarOutroRef.current = detectarOutro;
  /** O idioma da outra pessoa como a conversa o recebe: vazio no "Detectar". */
  const outroDoInterprete = detectarOutro ? '' : targetLang;
  const sessaoDoInterpreteRef = useRef(false);
  /* A CONVERSA VIRTUAL (Intérprete v3, Fase 4): em vez da tela dividida, a lista em bolhas com o áudio do
     computador ("Eles") e o microfone ("Você") juntos, direção fixa por fonte. `virtualComMicRef`: de fone,
     o microfone também traduz; sem fone, só o computador. */
  const [virtualAberta, setVirtualAberta] = useState(false);
  const interpreteVirtualRef = useRef(false);
  const virtualComMicRef = useRef(false);
  /** A saída da chamada que a pessoa confirmou na folha (`''` = nenhuma; só vale com a chave `virtualSaida`). */
  const [saidaDaChamada, setSaidaDaChamada] = useState('');
  /* "Detectar idioma" na conversa virtual (a tela o liga e desliga; o pipeline lê a cada fala). */
  const virtualDetectaRef = useRef(detectarIdiomaNaVirtual());
  const ponteDoInterpreteRef = useRef<PonteDoInterprete | null>(null);
  const registrarPonteDoInterprete = useCallback((p: PonteDoInterprete | null) => {
    ponteDoInterpreteRef.current = p;
  }, []);
  useEffect(() => {
    captureScenarioRef.current = interpreteAberto ? 'interprete' : captureScenario;
  }, [captureScenario, interpreteAberto]);
  /** Escolha de IDIOMA feita antes de a carga assíncrona chegar não pode ser desfeita por ela. */
  const langTouchedRef = useRef(false);
  /*
   * O CENÁRIO NÃO É MAIS RESTAURADO DA VISITA ANTERIOR — e `applyScenario` foi embora com ele.
   *
   * Enquanto o cenário decidia as fontes, guardá-lo fazia sentido. Agora o som do computador
   * entra SEMPRE e o microfone é um mudo/ativo alternável durante a sessão: o cenário virou
   * consequência de um interruptor, não uma preferência.
   *
   * E restaurá-lo seria pior que inútil. Um `'conversation'` salvo religaria o microfone na
   * abertura da tela, sem nenhum gesto da pessoa — a gravação começaria captando o barulho da
   * casa porque numa terça-feira alguém praticou pronúncia. Toda sessão começa MUDA; falar custa
   * um clique, e é um clique deliberado.
   */

  /**
   * A ÚNICA FONTE QUE A PESSOA ESCOLHE é o microfone: o som do computador entra sempre, então
   * `systemEnabled` não tem mais quem o desligue, e o cenário continua sendo a consequência
   * das fontes (`cenarioDeCaptura.ts`), não uma escolha à parte.
   *
   * Aqui só a PREFERÊNCIA muda. Abrir a captura, mutar a faixa e cuidar do motor navegador é
   * trabalho de `alternarMicrofone`, que chama isto e segue adiante quando há sessão no ar.
   */
  const marcarMicrofone = (ligado: boolean) => {
    setMicEnabled(ligado);
    setCaptureScenario(cenarioDasFontes(ligado, systemEnabled));
  };
  // A rota "servidor local" (WASAPI loopback no Node) só existe quando o backend roda no
  // Windows com o módulo nativo — sondamos uma vez e só então mostramos a opção.
  const [serverCaptureAvailable, setServerCaptureAvailable] = useState(false);
  useEffect(() => {
    void serverLoopbackSupported().then(setServerCaptureAvailable);
  }, []);
  // Dispositivo de loopback escolhido ('' = padrão do SO — útil só se o default já for loopback).
  const [loopbackDeviceId, setLoopbackDeviceId] = useState('');

  /**
   * RESGATE DE UMA ESCOLHA QUE FICOU IMPOSSÍVEL.
   *
   * `systemSource` é PERSISTIDO. Quem escolheu "Dispositivo de loopback" um dia — numa máquina com
   * VB-Cable, ou só experimentando — fica com essa escolha gravada para sempre. Se o dispositivo
   * não existe mais (ou nunca existiu), a rota não tem de onde ler o som: a captura simplesmente
   * não funciona, e a tela não diz o porquê. Foi exatamente o que aconteceu numa demonstração.
   *
   * Aqui a escolha salva é trocada por "Som do computador" QUANDO, e só quando, as três coisas
   * valem: a rota do servidor existe, os rótulos dos dispositivos estão visíveis, e nenhum dos
   * inputs é de loopback.
   *
   * A CONDIÇÃO DOS RÓTULOS É O QUE IMPEDE UM FALSO NEGATIVO. Sem permissão de microfone concedida,
   * o navegador esconde os rótulos e `filterLoopbackDevices` devolve `detected: false` mesmo com um
   * VB-Cable instalado. Trocar aí seria passar por cima de uma escolha legítima por falta de
   * informação — pior que o problema que isto conserta.
   *
   * Roda UMA vez (o ref), e avisa na tela: silenciosamente mudar o que a pessoa configurou é o tipo
   * de "ajuda" que faz alguém desconfiar do app inteiro.
   */
  const resgatouRotaRef = useRef(false);
  useEffect(() => {
    if (resgatouRotaRef.current) return;
    if (!serverCaptureAvailable || systemSource !== 'loopback') return;
    resgatouRotaRef.current = true;
    void (async () => {
      const { inputs, hasLabels } = await listDevices();
      if (!hasLabels) return; // sem rótulos não dá para concluir nada
      if (filterLoopbackDevices(inputs).detected) return; // existe dispositivo: a escolha vale
      setSystemSource('server');
      setFeedbackMsg(
        'Nenhum dispositivo de loopback (Stereo Mix / VB-Cable) foi encontrado, mudei para "Som do computador", que não precisa de configuração.',
      );
      setTimeout(() => setFeedbackMsg(''), 8000);
    })();
  }, [serverCaptureAvailable, systemSource, setFeedbackMsg]);
  // Preparação do modelo local (Whisper + opus-mt) — cache-aware, com barras e erro/retry.
  // null = ocioso; caso contrário, o painel ModelPrepPanel é exibido.
  const [modelPrep, setModelPrep] = useState<ModelPrepState | null>(null);

  // AI Gateway do perfil ativo — tradução ao vivo provider-agnóstica.
  const gateway = useMemo(
    () =>
      buildGateway({
        profile: getActiveProfile(),
        /* "Aparelho" no painel de processamento ou nos Ajustes vale como "sem nuvem" para a fala
           (`lib/escolhaDoProcessamento`): nenhum trecho, nenhuma tradução sai do aparelho. */
        cloudConsent: consentiuNuvemNaFala,
      }),
    [],
  );

  // Expõe o gateway no console para diagnóstico/testes (ex.: window.__babelGateway.stt.transcribePcm).
  useEffect(() => {
    (window as any).__babelGateway = gateway;
  }, [gateway]);

  /* SAIR DA CAPTURA: encerra os workers do Whisper e do tradutor. O heap do WASM só volta ao sistema
     com o `terminate()`; sem isso os modelos (67–589 MB de pesos do Whisper e ~113 MB por tradutor,
     mais o heap da inferência) ficam presos na aba enquanto a pessoa joga ou lê. POUCA MEMÓRIA (Quest/celular — no iOS a aba morre perto de
     0,5–1,5 GB): na hora. No resto, 20 s depois (`memoriaDosModelos.ts`): quem sai para conferir algo
     e volta antes disso encontra o modelo quente — a volta cancela a liberação. A próxima captura
     recarrega do cache (sem baixar de novo). O microbenchmark do aparelho, que não roda mais durante a
     captura, fica agendado para o ocioso daqui (`agendarBenchmarkDoAparelho`). */
  const liberarModelosDaCaptura = useCallback(() => {
    gateway.stt.liberarModelo();
    gateway.mt.liberarModelos();
  }, [gateway]);
  useEffect(() => {
    cancelarLiberacaoDosModelos();
    return () => {
      liberarAoSairDaCaptura(perfilDoAparelhoRef.current, liberarModelosDaCaptura);
      /* O microbenchmark só depois de uma captura de verdade nesta montagem (abrir a tela e sair não
         conta), no ocioso, e cancelado se outra captura chegar antes (`benchmarkPendente`). */
      if (capturouNestaMontagemRef.current && perfilDoAparelhoRef.current.tipo !== 'quest') {
        benchmarkPendente?.abort();
        const controle = new AbortController();
        benchmarkPendente = controle;
        void import('../../lib/dispositivo/sonda')
          .then((m) => m.agendarBenchmarkDoAparelho({}, controle.signal))
          .catch(() => {});
      }
    };
  }, [liberarModelosDaCaptura]);
  const capturouNestaMontagemRef = useRef(false);
  useEffect(() => {
    if (!isRecording) return;
    capturouNestaMontagemRef.current = true;
    // Gravando de novo: um benchmark agendado pela saída anterior não disputa a máquina com o modelo.
    benchmarkPendente?.abort();
    benchmarkPendente = null;
  }, [isRecording]);

  /* O texto da conversa sobe ao App (contexto do iChat) no máximo a cada 500 ms, só quando muda:
     antes era um `join` de TODAS as falas e um render do App inteiro a cada parcial do streaming. */
  useTextoDaConversa(speechSegments, onTranscriptChange, 500, (s) => temParcialVivo(s.id));
  // O quadro em que cada tradução FINAL aparece vira a marca `frasy:legenda:traduzida` (só instrumentação).
  useMarcaDaLegenda(speechSegments);

  // Ref espelhando isRecording (usado pelos fluxos de start/stop das capturas).
  const isRecordingRef = useRef(false);
  // Id do bloco parcial em andamento (streaming ao vivo); null quando não há enunciado aberto.
  const partialIdRef = useRef<string | null>(null);
  // Cache de traduções por (src|tgt|texto) para não re-traduzir repetições (espelha o LRU do desktop).
  const translationCacheRef = useRef<Map<string, string>>(new Map());
  const focusScrollRef = useRef<HTMLDivElement>(null);

  // ACOMPANHAMENTO INTELIGENTE da conversa (mesma UX do overlay): segue o fim
  // automaticamente ENQUANTO o usuário está lá; se ele rolar para cima para reler,
  // paramos de puxar e um botão "Ir para a fala atual" volta num clique.
  const focusPinnedRef = useRef(true);
  const [showJumpFocus, setShowJumpFocus] = useState(false);
  const NEAR_BOTTOM_PX = 72;
  const handleFocusScroll = () => {
    const el = focusScrollRef.current;
    if (!el) return;
    const pinned = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    focusPinnedRef.current = pinned;
    if (pinned) setShowJumpFocus(false);
  };
  const jumpToCurrent = () => {
    const el = focusScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    focusPinnedRef.current = true;
    setShowJumpFocus(false);
  };
  /* SEGUIR O FIM SEM FORÇAR LAYOUT A CADA MUDANÇA ("Grátis sem travar", A2). Ler `scrollHeight` força
     um layout síncrono, e este efeito rodava a cada nova versão de `speechSegments` — cada parcial,
     cada palavra, cada marcação — mesmo quando a conversa não crescia. Agora:
       · só quando ela CRESCE: muda o número de falas ou o tamanho do texto das duas últimas (a que
         está sendo falada e a anterior, cuja tradução costuma chegar depois de a seguinte começar);
       · a leitura vai para um rAF, junto do layout que o quadro já faria, e se junta à do quadro;
       · só enquanto a pessoa está no fim. Rolada para cima, basta mostrar "Ir para a fala atual". */
  const tamanhoDaFala = (s: SpeechSegment | undefined) =>
    s ? `${s.originalText.length}/${s.translatedText?.length ?? 0}` : '';
  const crescimentoDaConversa = [
    speechSegments.length,
    tamanhoDaFala(speechSegments[speechSegments.length - 2]),
    tamanhoDaFala(speechSegments[speechSegments.length - 1]),
  ].join(':');
  useEffect(() => {
    if (focusScrollRef.current && !focusPinnedRef.current) setShowJumpFocus(true);
    if (!focusPinnedRef.current) return;
    const quadro = requestAnimationFrame(() => {
      const f = focusScrollRef.current;
      if (f && focusPinnedRef.current) f.scrollTop = f.scrollHeight;
    });
    return () => cancelAnimationFrame(quadro);
  }, [crescimentoDaConversa, isRecording]);

  // Timer run loop
  useEffect(() => {
    let interval: any;
    if (isRecording && !pausado) {
      interval = setInterval(() => {
        setTimer((t) => t + 1);
      }, 1000);
    } else {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [isRecording, pausado]);
  /* A medição de uso (economia de uso, Fase 0): só com a flag `medicao_de_uso`; desligada, não conta nem envia nada. */
  useMedicaoDoAoVivo(isRecording && !pausado);
  /* O AO VIVO DO DIA (economia de uso, 2.5 e 2.6): só com a flag `minutos_ao_vivo`. Atingido o teto do dia, a captura NÃO para: só a
     tradução automática para (modo leve) e a que a pessoa pedir vai ao tradutor do aparelho. A troca é entre falas: as que já
     existiam no instante do teto terminam traduzidas (`falaEmModoLeve`). O intérprete traduz tudo, sempre. */
  const congeladasDoTetoRef = useRef<ReadonlySet<string> | null>(null);
  const aoVivoDoDia = useMinutosAoVivo(isRecording && !pausado, {
    aoAtingirOTeto: () => {
      congeladasDoTetoRef.current = new Set(speechSegmentsRef.current.map((seg) => seg.id));
    },
  });
  const modoLeveRef = useRef(false);
  modoLeveRef.current = aoVivoDoDia.modoLeve && !interpreteAberto;
  useEffect(() => {
    if (!aoVivoDoDia.modoLeve) congeladasDoTetoRef.current = null;
  }, [aoVivoDoDia.modoLeve]);

  // Stable tracking refs to avoid rapid Web Speech API restarts
  const timerRef = useRef(timer);
  const speakerProfilesRef = useRef(speakerProfiles);
  const sourceLangRef = useRef(sourceLang);
  const targetLangRef = useRef(targetLang);
  // A config no formato que `vocabWord.ts` consome. Espelhada em ref porque os caminhos que resolvem
  // idioma de palavra são assíncronos (clique → detecção → MT) e não podem ler estado obsoleto.
  const langConfigRef = useRef<Pick<LangConfig, 'mine' | 'studying'>>({ mine: sourceLang, studying: targetLang });

  useEffect(() => {
    timerRef.current = timer;
  }, [timer]);

  useEffect(() => {
    speakerProfilesRef.current = speakerProfiles;
  }, [speakerProfiles]);

  useEffect(() => {
    sourceLangRef.current = sourceLang;
  }, [sourceLang]);

  useEffect(() => {
    targetLangRef.current = targetLang;
  }, [targetLang]);

  useEffect(() => {
    langConfigRef.current = { mine: sourceLang, studying: targetLang };
  }, [sourceLang, targetLang]);

  useEffect(() => {
    inputDeviceIdRef.current = inputDeviceId;
  }, [inputDeviceId]);

  useEffect(() => {
    systemSourceRef.current = systemSource;
  }, [systemSource]);
  useEffect(() => {
    loopbackDeviceIdRef.current = loopbackDeviceId;
  }, [loopbackDeviceId]);

  // Enumera os dispositivos de áudio REAIS e reage a plugar/desplugar. Os rótulos só
  // aparecem depois que a permissão de mic é concedida — a UI trata o estado sem rótulo.
  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      const { inputs, outputs, hasLabels } = await listDevices();
      if (cancelled) return;
      setAudioInputs(inputs);
      setAudioOutputs(outputs);
      setDeviceLabelsReady(hasLabels);
    };
    void refresh();
    const off = onDeviceChange(() => {
      void refresh();
    });
    return () => {
      cancelled = true;
      off();
    };
  }, []);

  // Carrega as preferências persistidas (idiomas, dispositivos, velocidade do TTS) do
  // blob `settings.ui` na montagem. Antes essas prefs eram efêmeras (perdiam ao recarregar).
  const settingsLoadedRef = useRef(false);
  useEffect(() => {
    (async () => {
      // Idiomas: SEMPRE pelo leitor único. Reidratar `ui.captureSourceLang`/`ui.captureTargetLang` na
      // mão aqui era o que permitia a cada tela interpretar o par com um significado diferente.
      const cfg = await fetchLangConfig();
      // Mesma regra do cenário: se a pessoa já escolheu um idioma enquanto isto carregava,
      // a escolha dela vence (senão o seletor "voltava sozinho" segundos depois).
      if (!langTouchedRef.current) {
        setSourceLang(cfg.mine);
        setTargetLang(cfg.studying);
      }

      const s = await fetchSettings();
      let ui: Record<string, any>;
      try {
        ui = s?.ui ? JSON.parse(s.ui) : {};
      } catch {
        ui = {};
      }
      if (ui.audioInputId) setInputDeviceId(ui.audioInputId);
      if (ui.audioOutputId) setOutputDeviceId(ui.audioOutputId);
      if (ui.systemSource === 'display' || ui.systemSource === 'loopback' || ui.systemSource === 'server')
        setSystemSource(ui.systemSource);
      if (ui.loopbackDeviceId) setLoopbackDeviceId(ui.loopbackDeviceId);
      if (typeof ui.ttsSpeed === 'number') setTtsSpeed(ui.ttsSpeed);
      if (ui.micEngine === 'browser' || ui.micEngine === 'whisper') setMicEngine(ui.micEngine);
      if (typeof ui.perfMode === 'boolean') {
        perfModeEscolhidoRef.current = true;
        setPerfModeEscolhido(true);
        setPerfMode(ui.perfMode);
      }
      if (!langTouchedRef.current && typeof ui.autoDetectLang === 'boolean') setAutoDetectLang(ui.autoDetectLang);
      if (!langTouchedRef.current && typeof ui.autoDetectMyLang === 'boolean') setAutoDetectMyLang(ui.autoDetectMyLang);
      if (typeof ui.speakerAutoId === 'boolean') setSpeakerAutoId(ui.speakerAutoId);
      // `ui.captureScenario` NÃO é restaurado: toda sessão começa com o microfone mudo.
      // O porquê está no bloco de comentário sobre o cenário, junto de `marcarMicrofone`.
      /* Esta linha estava DUPLICADA, caractere por caractere. Sem efeito visível — atribuir o mesmo
         valor duas vezes é idempotente, mas quem lesse depois ficaria procurando a diferença. */
      if (
        !qualidadeTocadaRef.current &&
        (ui.sttQuality === 'auto' ||
          ui.sttQuality === 'fast' ||
          ui.sttQuality === 'accurate' ||
          ui.sttQuality === 'cloud')
      ) {
        setSttQuality(ui.sttQuality);
        setSttQualityMirror(ui.sttQuality);
      }
      settingsLoadedRef.current = true;
    })();
    /* Deps VAZIAS de propósito: isto carrega os ajustes salvos UMA vez, na montagem. */
  }, []);

  // Outra tela mudou o idioma (Configurações, por exemplo)? Reflete aqui — a config é uma só.
  useEffect(() => {
    return onLangConfigChange(() => {
      void (async () => {
        const cfg = await fetchLangConfig();
        setSourceLang((prev) => (prev === cfg.mine ? prev : cfg.mine));
        setTargetLang((prev) => (prev === cfg.studying ? prev : cfg.studying));
      })();
    });
  }, []);

  // Persiste os IDIOMAS pelo escritor único (que mantém `settings.targetLanguage` e o blob `ui` em
  // sincronia — é o que evita a próxima geração do bug de idioma trocado entre telas).
  useEffect(() => {
    if (!settingsLoadedRef.current) return;
    const t = setTimeout(() => {
      void saveLangConfig({ mine: sourceLang, studying: targetLang });
    }, 500);
    return () => clearTimeout(t);
  }, [sourceLang, targetLang]);

  // Persiste as demais prefs (debounce 500ms; serializado por patchUiSettings ser read-modify-write).
  // Só depois do load inicial (para não sobrescrever o que veio do servidor com os defaults).
  useEffect(() => {
    if (!settingsLoadedRef.current) return;
    const t = setTimeout(() => {
      void patchUiSettings({
        audioInputId: inputDeviceId,
        audioOutputId: outputDeviceId,
        ttsSpeed,
        micEngine,
        systemSource,
        loopbackDeviceId,
        ...(perfModeEscolhidoRef.current ? { perfMode } : {}),
        autoDetectLang,
        autoDetectMyLang,
        captureScenario,
        speakerAutoId,
      });
    }, 500);
    return () => clearTimeout(t);
  }, [
    inputDeviceId,
    outputDeviceId,
    ttsSpeed,
    micEngine,
    systemSource,
    loopbackDeviceId,
    perfMode,
    autoDetectLang,
    autoDetectMyLang,
    captureScenario,
    speakerAutoId,
  ]);

  // Sessões de captura (getDisplayMedia/getUserMedia + VAD); null quando não ativas.
  const systemCaptureRef = useRef<AudioCapture | null>(null);
  const micCaptureRef = useRef<AudioCapture | null>(null);
  // Sessão de reconhecimento do MICROFONE via Web Speech (quando micEngine === 'browser').
  const webSpeechRef = useRef<SttSession | null>(null);
  const webSpeechPartialIdRef = useRef<string | null>(null);
  // Espelho do dispositivo de entrada escolhido (lido no momento de abrir o mic).
  const inputDeviceIdRef = useRef('');
  // Espelhos da fonte de sistema e do device de loopback (lidos ao abrir a captura de sistema).
  const systemSourceRef = useRef<'display' | 'loopback' | 'server'>('display');
  const loopbackDeviceIdRef = useRef('');
  // Mapa seq→id do segmento do sistema. Cada enunciado tem um `seq` monotônico (do VAD);
  // isso garante que parciais e final atualizem SEMPRE o balão certo e na ordem certa,
  // mesmo que os decodes assíncronos do Whisper resolvam fora de ordem.
  const seqToSegmentRef = useRef<Map<number, string>>(new Map());
  // Último texto parcial traduzido por seq — evita re-traduzir o mesmo parcial repetido.
  const lastPartialTextRef = useRef<Map<number, string>>(new Map());
  // Última final de cada fonte: o `prompt` de contexto do Whisper de nuvem (ver `promptDeStt.ts`).
  const contextoDoSttRef = useRef(new ContextoDoStt());
  // O modelo Whisper terminou de carregar? (false enquanto baixa). Enquanto false, os trechos
  // do sistema são DESCARTADOS — só a barra de progresso aparece; a transcrição ao vivo começa
  // quando o modelo fica pronto (evita balões vazios e uma fila gigante de áudio já velho).
  const modelReadyRef = useRef(false);
  /** Guard da preparação de modelo: a captura dupla chama `prepareModels` 2× (A-P3-14). */
  const prepareEmVooRef = useRef(false);

  // Relógio da sessão (epoch ms do START). tStart/tEnd de cada enunciado são medidos
  // RELATIVOS a isso → habilita WPM real e sincronização do player (o áudio grava a
  // partir do mesmo instante). 0 quando não há gravação em curso.
  const sessionStartMsRef = useRef<number>(0);

  // ── Ancoragem do relógio ao recorder (alinha LEGENDA × ÁUDIO na página da sessão) ──
  // O relógio zera no CLIQUE em START, mas o MediaRecorder do áudio salvo só começa depois (após a
  // caixa de compartilhamento do getDisplayMedia). Esse GAP variável fazia a legenda descolar. Aqui
  // re-ancoramos sessionStartMsRef ao t=0 REAL do recorder quando a captura fica ativa.
  const shouldAnchorClockRef = useRef<boolean>(false); // só em sessão NOVA (retomada mantém o recuo)
  const micStartedAtRef = useRef<number>(0); // t=0 do recorder do mic (fallback se o sistema falhar)

  // Tradução DESACOPLADA, deduplicada e com cache — nunca bloqueia a exibição do texto.
  // Compartilhada pelas DUAS fontes (mic Web Speech + sistema Whisper). Espelha o LRU do desktop.
  // Aviso único por sessão quando a tradução degrada (nunca silencioso).
  const mtFailNotifiedRef = useRef(false);
  /** O tradutor do aparelho não carregou (`AvisoDoTradutorLocal`): a faixa com a oferta da internet. */
  const [tradutorLocalFalhou, setTradutorLocalFalhou] = useState(false);
  /**
   * A NUVEM DE ALÍVIO (A10): a oferta "Usar a nuvem grátis (restam X)" desta captura, quando o aparelho
   * não aguenta e o servidor tem franquia para a conta Grátis. `null` = nada a oferecer.
   */
  const [ofertaDeAlivio, setOfertaDeAlivio] = useState<{
    motivo: MotivoDaOfertaDeAlivio;
    restanteSegundos: number;
  } | null>(null);
  /* A oferta já na tela responde "mostrei" sem perguntar ao servidor de novo (o regulador pode chegar ao
     chão mais de uma vez na sessão). */
  const ofertaDeAlivioRef = useRef(ofertaDeAlivio);
  ofertaDeAlivioRef.current = ofertaDeAlivio;
  /** O pipeline pergunta; a regra e a consulta ao servidor moram em `lib/nuvemDeAlivio/consulta.ts`. */
  const pedirNuvemDeAlivio = useCallback(
    async (motivo: MotivoDaOfertaDeAlivio, aparelho: SinaisDoAparelhoParaAlivio): Promise<boolean> => {
      if (ofertaDeAlivioRef.current) return true;
      const { ofertaDoAlivio } = await import('../../lib/nuvemDeAlivio/consulta');
      const oferta = await ofertaDoAlivio(aparelho);
      if (!oferta) return false;
      setOfertaDeAlivio((atual) => atual ?? { motivo, restanteSegundos: oferta.restanteSegundos });
      return true;
    },
    [],
  );

  /** Avisa UMA vez por sessão que o destino da tradução foi redirecionado (ver traducaoDaFala). */
  const altTargetNotifiedRef = useRef(false);

  /**
   * Um balão recebe várias traduções (uma por parcial + a do final) e todas escrevem no MESMO
   * lugar. Sem ordenação, a resposta atrasada de um parcial sobrescrevia a tradução do final —
   * o texto pela metade ficava na tela porque nada mais escreve ali depois.
   */
  const ordemMtRef = useRef(new OrdemDasTraducoes());

  /** Aviso único de sessão: a nuvem que o plano promete caiu e a tradução voltou ao motor local. */
  const degradacaoAvisadaRef = useRef(false);

  /* O RELÓGIO e o PIPELINE DE MT vivem em `lib/captura/traducaoDaFala.ts`. As fábricas são
     chamadas a cada render, como as closures que substituíram — nada de useMemo aqui, senão
     elas congelariam `systemEnabled`/setters de um render antigo. */
  const { nowRel, anchorSessionClock } = criarRelogioDaSessao({
    sessionStartMsRef,
    shouldAnchorClockRef,
    systemEnabled,
  });
  /* TRADUÇÃO SOB DEMANDA (harness §1.2, M0): a preferência "Tradução" dos ajustes da legenda. Em
     `sempre` (padrão) nada muda; as refs deixam a troca valer já na fala seguinte. O predicado de
     palavras conhecidas só é montado no modo `novas`, no idioma estudado (o observado, se houver). */
  const modoTraducao = modoDeTraducao(tsSettings.traducao);
  const modoDeTraducaoRef = useRef(modoTraducao);
  /* No intérprete, toda fala é traduzida (e lida): a tradução sob demanda deixaria o outro sem nada. */
  modoDeTraducaoRef.current = interpreteAberto ? 'sempre' : modoTraducao;
  const conhecidas = usePalavrasConhecidas(idiomaObservado || targetLang, modoTraducao === 'novas');
  const conhecidasRef = useRef(conhecidas);
  conhecidasRef.current = conhecidas;
  const pedidosSobDemandaRef = useRef(new Map<string, PedidoSobDemanda>());
  const { translateSegment, retraduzirDegradados, revelarTraducao, tentarTraduzirDeNovo } = criarTraducaoDaFala({
    gateway,
    ordemMtRef,
    sourceLangRef,
    targetLangRef,
    idiomaObservadoRef,
    perfilIdiomaRef,
    speechSegmentsRef,
    translationCacheRef,
    mtFailNotifiedRef,
    altTargetNotifiedRef,
    degradacaoAvisadaRef,
    setSpeechSegments,
    setFeedbackMsg,
    modoDeTraducaoRef,
    conhecidasRef,
    pedidosSobDemandaRef,
    modoLeveDaFala: (segId) => falaEmModoLeve(modoLeveRef.current, congeladasDoTetoRef.current, segId),
    aoFalharOTradutorLocal: () => setTradutorLocalFalhou(true),
    aoTraduzirNoAparelho: () => pacotesNativosRef.current?.tradutor.localAssumiu(),
    nuvemConsentida: consentiuNuvemNaFala,
    aoTraduzirFinal: (f) => ponteDoInterpreteRef.current?.aoTraduzirFinal(finalParaAVoz(f, politicaDaLegendaAtual())),
  });

  /** Os ouvintes do cartão dos pacotes do navegador da sessão atual (`salvarSessao` os cria no Iniciar). */
  const pacotesNativosRef = useRef<PacotesNativos | null>(null);
  // Enunciados que chegaram ENQUANTO o modelo carregava — transcritos no flush (nada se perde).
  const pendingUtterancesRef = useRef<EnunciadoPendente[]>([]);
  // ANTI-ECO: seqs cuja fala começou enquanto o TTS do app tocava (é o nosso áudio voltando).
  const suppressedSeqsRef = useRef<Set<number>>(new Set());
  /* REGULADOR DE DESEMPENHO (harness §4): o estado vive aqui, uma vez por tela; o pipeline o
     alimenta a cada final (e parcial) local e lê dele se os parciais estão cortados. A config é lida
     do perfil CORRENTE a cada medida: o aparelho leve desce mais cedo, e o perfil muda quando o
     `requestAdapter()` responde (o celular sem adaptador só se revela fraco aí). */
  const [regulador] = useState<ReguladorDaCaptura>(() =>
    criarReguladorDaCaptura({ config: () => configDoReguladorPara(perfilDoAparelhoRef.current) }),
  );
  const reguladorRef = useRef(regulador);

  /* O PIPELINE DE FALA (VAD → STT → diarização → emissão) e a preparação dos modelos moram em
     `lib/captura/pipelineDeFala.ts`. A fábrica roda a cada render, como as closures que
     substituiu: os handlers precisam do `micEnabled`/`micEngine` do render corrente. */
  const {
    sysHandlers,
    micHandlers,
    prepareModels,
    preaquecerModelos,
    decidirMotorDoSistema,
    prepararTradutorDaFala,
    ligarNuvemDeAlivio,
    usarModeloMenor,
    adiarTradutor,
  } = criarPipelineDeFala({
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
    setSpeechSegments,
    seqToSegmentRef,
    lastPartialTextRef,
    contextoDoSttRef,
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
    setModelPrep,
    setSttRouteLabel,
    setRotaPrevista,
    reguladorRef,
    sistemaAtivo: () => !!systemCaptureRef.current,
    pedirNuvemDeAlivio,
    direcaoDoMicrofone: () => ponteDoInterpreteRef.current?.direcao() ?? null,
    aoFimDaFala: (fim) => ponteDoInterpreteRef.current?.aoFimDaFala(fim),
    precisaMedirFalante: (lado) => ponteDoInterpreteRef.current?.precisaMedirFalante?.(lado) ?? false,
    medirFalante: (lado, pcm, taxa) => ponteDoInterpreteRef.current?.medirFalante?.(lado, pcm, taxa),
    /* O AUTOMÁTICO do intérprete: sem lado tocado, o final vem sem dica e o idioma medido diz o lado. */
    interpreteAutomatico: () => ponteDoInterpreteRef.current?.automatico() ?? false,
    ladoDaFalaAutomatica: (segId, pistas) => ponteDoInterpreteRef.current?.ladoDaFala(segId, pistas) ?? null,
    interpreteVirtual: () => interpreteVirtualRef.current,
    virtualDetectaIdioma: () => virtualDetectaRef.current,
  });

  /* A faixa da nuvem de alívio, a mesma no celular e no desktop. Aceita, a rota passa à nuvem na hora
     (o modelo local fica de reserva); se o servidor recusar agora, a legenda segue no aparelho. */
  const faixaDaNuvemDeAlivio = ofertaDeAlivio ? (
    <React.Suspense fallback={null}>
      <OfertaDaNuvemDeAlivio
        motivo={ofertaDeAlivio.motivo}
        restanteSegundos={ofertaDeAlivio.restanteSegundos}
        aoAceitar={() => {
          setOfertaDeAlivio(null);
          void ligarNuvemDeAlivio().then((ligou) => {
            if (ligou) return;
            setFeedbackMsg(t('A nuvem grátis não respondeu agora; a legenda segue no aparelho.'));
          });
        }}
        aoFechar={() => setOfertaDeAlivio(null)}
      />
    </React.Suspense>
  ) : null;

  /* AO ABRIR A TELA (e quando o par, a qualidade ou a conexão mudam): só o PREVISTO do selo, a resposta
     da política. Nenhum modelo sobe aqui (correção G do diagnóstico do Safari, 22/10/2026): aquecer do
     cache ao abrir carregava ~320 MB e deixava os workers vivos em quem só passava pela Capturar; a carga
     é do "Iniciar" (`prepareModels`). Com um respiro, para não disputar a renderização da tela; a
     gravação em curso não é tocada. */
  const preaquecerRef = useRef(preaquecerModelos);
  preaquecerRef.current = preaquecerModelos;
  /* AQUECER NA INTENÇÃO (flag `aquecer_stt_na_intencao`, desligada): foco/ponteiro 200 ms em "Iniciar" ou a
     confirmação dos idiomas chamam o pré-aquecimento em modo padrão; sem a flag os handlers não fazem nada. */
  const aquecimento = useAquecerNaIntencao(() => {
    if (!isRecordingRef.current) return preaquecerRef.current();
  });
  /* A conexão entra na lista: o previsto do selo da fala (e a marca da tela) muda quando ela cai ou volta. */
  const semRede = useSemRede();
  useEffect(() => {
    if (isRecordingRef.current) return;
    const relogio = setTimeout(() => void preaquecerRef.current({ aquecer: false }), 400);
    return () => clearTimeout(relogio);
  }, [sourceLang, targetLang, autoDetectLang, autoDetectMyLang, micEnabled, micEngine, sttQuality, semRede]);

  /* AS FONTES DE ÁUDIO (sistema/aba, microfone, medidor e o interruptor do mic) moram em
     `lib/captura/fontesDeAudio.ts`. Fábrica por render, como as closures que substituiu: elas
     leem `micEnabled`/`micEngine`/`systemEnabled` do render corrente nos caminhos de erro. */
  const { handleStartSystemCapture, startMic, alternarMicrofone, abrirMicrofoneNoLado, fecharMicrofoneDoLado } =
    criarFontesDeAudio({
      sysHandlers,
      micHandlers,
      prepareModels,
      systemSourceRef,
      extensaoRef,
      loopbackDeviceIdRef,
      inputDeviceIdRef,
      systemCaptureRef,
      micCaptureRef,
      webSpeechRef,
      webSpeechPartialIdRef,
      meterRef,
      isRecordingRef,
      micStartedAtRef,
      timerRef,
      sourceLang,
      sourceLangRef,
      targetLangRef,
      micEnabled,
      systemEnabled,
      micEngine,
      webSpeechSupported,
      pushLevel,
      nowRel,
      anchorSessionClock,
      translateSegment,
      marcarMicrofone,
      setSpeechSegments,
      setFeedbackMsg,
      setIsFocusMode,
      setGuiaDeAudio,
      setModelPrep,
      setFalhaDoInicio,
      // Uma fonte que falha e encerra a gravação também encerra o "Abrindo…".
      setIsRecording: (v) => {
        if (v === false) setAbrindoCaptura(false);
        setIsRecording(v);
      },
      setMicAbrindo,
      /* O INÍCIO DE VERDADE: o relógio e o "Ouvindo…" ligam quando a primeira fonte abre, não no toque. */
      aoAbrirFonte: () => {
        if (!isRecordingRef.current) return;
        setAbrindoCaptura(false);
        setIsRecording(true);
      },
      aoFalharMicrofone: (erro, { motorRapido }) => {
        /* No intérprete, quem ouvia volta a "parado": sem isto o lado ficava em "Ouvindo…" com o
           microfone já morto, e parecia que nada acontecia. */
        ponteDoInterpreteRef.current?.microfoneFalhou();
        setFalhaDoMic(
          ajudaDoMic(
            classificarFalhaDoMic(erro),
            plataformaDoNavegador(navigator.userAgent, navigator.maxTouchPoints ?? 0),
            { motorRapido },
          ),
        );
      },
      // Sem áudio do sistema (celular, Quest): nada de segundo getUserMedia ao lado da Web Speech.
      semMedidorParalelo: !perfilDoAparelho.capturaDoSistema || perfilDoAparelho.tipo.startsWith('celular'),
      finalNaNuvem: () => gateway.stt.finalNaNuvem(),
      perguntarEscolhaDoMic,
      decidirMotorDoSistema,
      aoMudarMotorDoSistema: (motor) => setSistemaNoNavegador(motor === 'web-speech-local'),
      prepararTradutorDaFala,
      direcaoDoMicrofone: () => ponteDoInterpreteRef.current?.direcao() ?? null,
      aoFimDaFala: (fim) => ponteDoInterpreteRef.current?.aoFimDaFala(fim),
      /* O motor do microfone serve aos DOIS idiomas da conversa (e não só ao "Eu falo"). */
      idiomasDaConversa: () =>
        captureScenarioRef.current === 'interprete'
          ? idiomasDaConversa({
              meu: sourceLangRef.current,
              outro: detectarOutroRef.current ? '' : targetLangRef.current,
            })
          : null,
      /* No automático o microfone vai ao Whisper, que mede o idioma (a Web Speech não detecta). */
      interpreteAutomatico: () => ponteDoInterpreteRef.current?.automatico() ?? false,
      /* Pausada (o botão Pausar, ou o Encerrar aberto), nenhuma fonte nova abre. */
      pausada: () => pausaInicioRef.current !== 0,
    });

  // Harness OFFLINE de teste (dev): injeta um PCM conhecido pelo MESMO caminho do sistema
  // (speechStart → parciais crescentes → utterance final), sem precisar de um compartilhamento
  // real. Permite testar ordem/parciais/latência via chrome-devtools MCP `evaluate_script`.
  // Uso no console: await window.__simSystem()            → 1 enunciado (JFK)
  //                 await window.__simSystem('jfk', 3)      → 3 sobrepostos (testa ordem por seq)
  useEffect(() => {
    let simSeq = 10000; // faixa própria p/ não colidir com o seq real do VAD
    const JFK_URL = 'https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/jfk.wav';
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    const loadPcm = async (input?: Float32Array | 'jfk'): Promise<Float32Array> => {
      if (input instanceof Float32Array) return input;
      const buf = await (await fetch(JFK_URL, comPoliticaDoHub(JFK_URL))).arrayBuffer();
      const ac = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const decoded = await ac.decodeAudioData(buf);
      await ac.close();
      return decoded.getChannelData(0);
    };

    const runOne = async (pcm: Float32Array) => {
      const seq = ++simSeq;
      sysHandlers.onSpeechStart(seq);
      const stepSamples = 16000; // ~1s de novo áudio por parcial
      for (let end = stepSamples; end < pcm.length; end += stepSamples) {
        sysHandlers.onPartialAudio(pcm.slice(0, end), 16000, seq);
        await sleep(900); // deixa o parcial decodificar antes do próximo (idle-gating)
      }
      sysHandlers.onUtterance(pcm.slice(), 16000, seq);
    };

    (window as any).__simSystem = async (input?: Float32Array | 'jfk', count = 1) => {
      modelReadyRef.current = true; // harness assume modelo já pré-carregado
      const pcm = await loadPcm(input ?? 'jfk');
      clog(`__simSystem: ${count} enunciado(s), ${pcm.length} amostras cada`);
      // count>1: dispara em paralelo (com pequeno atraso) para testar a ORDEM por seq.
      const runs: Promise<void>[] = [];
      for (let i = 0; i < count; i++) {
        runs.push(runOne(pcm));
        await sleep(120);
      }
      await Promise.all(runs);
      clog('__simSystem concluído, window.__capSummary():', capMetrics.summary());
      return capMetrics.summary();
    };

    /* FALAS PRONTAS, sem STT nem MT (bancada do fim da captura, 2026-09-28): acrescenta finais já
       transcritas e traduzidas, pelo MESMO estado que o pipeline escreve. É o que deixa o e2e
       medir Parar → Salvar → sair sem modelo de fala, rede nem áudio de verdade.
       Uso no console: window.__simFalas(['primeira frase', 'segunda frase'])
       O terceiro argumento é o idioma das falas (o que o pipeline declara): 'ar', 'zh'…; o quarto, as
       traduções (sem ele, o texto entre parênteses). */
    /* O que a tela tem agora, para a bancada de latência no Chrome (`scripts/perf/latencia-legenda/noChrome.ts`). */
    (window as any).__falasDaTela = () =>
      speechSegmentsRef.current
        .slice(-4)
        .map((f) => ({ id: f.id, original: f.originalText, traducao: traducaoNaLegenda(f).texto }));
    (window as any).__simFalas = (
      textos: string[],
      fonte: 'system' | 'mic' = 'system',
      lang = 'en',
      traducoes?: string[],
    ) => {
      const agora = Date.now();
      setSpeechSegments((prev) => [
        ...prev,
        ...textos.map((texto, i) => ({
          id: `sim-${agora}-${i}`,
          speakerId: fonte === 'system' ? 'system' : 'user',
          source: fonte,
          timestamp: formatTime(Math.round((prev.length + i) * 2)),
          originalText: texto,
          translatedText: traducoes?.[i] ?? `(${texto})`,
          words: wordsFromText(texto, lang),
          isPartial: false,
          tStartMs: (prev.length + i) * 2000,
          tEndMs: (prev.length + i) * 2000 + 1500,
          lang,
        })),
      ]);
      return textos.length;
    };

    // BENCHMARK (#0): mede o custo RAW e STEADY-STATE de decode (Whisper) e de tradução (MT),
    // SEQUENCIALMENTE (await em cada passo) — sem contenção auto-infligida de fila. É o número
    // que os wins #1–#3 (warmup/dtype/knobs) e #4 (MT local) devem melhorar. Reflete o "acompanha
    // o tempo real?": se decodeMs < chunkSec*1000, a fila drena. Uso: await window.__simBench(6, 6)
    (window as any).__simBench = async (chunkSec = 6, n = 6) => {
      const full = await loadPcm('jfk');
      const chunk = full.slice(0, Math.min(full.length, Math.round(16000 * chunkSec)));
      const audioMs = Math.round((chunk.length / 16000) * 1000);
      const g = (window as any).__babelGateway;
      const dec: number[] = [],
        mt: number[] = [];
      const pctl = (xs: number[], p: number) => {
        if (!xs.length) return 0;
        const s = [...xs].sort((a, b) => a - b);
        return Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]);
      };
      const st = (xs: number[]) => ({
        p50: pctl(xs, 50),
        p95: pctl(xs, 95),
        avg: Math.round(xs.reduce((a, b) => a + b, 0) / (xs.length || 1)),
      });
      // O benchmark mede o caminho REAL do usuário: áudio no idioma ESTUDADO → traduzido para o DELE.
      // Fixar 'en'→'pt' aqui media um par que talvez ele nem use.
      const studying = baseLang(langConfigRef.current.studying);
      const mine = baseLang(langConfigRef.current.mine);
      clog(`__simBench: ${n}× trechos de ${chunkSec}s (raw/sequencial, ${studying}→${mine}), aquecendo…`);
      await g.stt.transcribePcm(chunk.slice(), 16000, { languageHint: studying }); // warmup 1×
      let engine = 'mt';
      for (let i = 0; i < n; i++) {
        const t0 = performance.now();
        const { text } = await g.stt.transcribePcm(chunk.slice(), 16000, { languageHint: studying });
        dec.push(Math.round(performance.now() - t0));
        // MT com texto levemente variado p/ furar cache do servidor e medir custo real
        const t1 = performance.now();
        const r = await g.mt.translate(`${text} #${i}`, studying, mine);
        mt.push(Math.round(performance.now() - t1));
        engine = r.engine || engine;
      }
      const result = {
        model: localStorage.getItem('babel.whisperModel') ?? 'default',
        chunkSec,
        n,
        audioMs,
        decodeMs: st(dec),
        rtf: +(st(dec).p50 / audioMs).toFixed(3), // < 1 = acompanha tempo real
        keepsUp: st(dec).p50 < audioMs,
        mtMs: st(mt),
        mtEngine: engine,
        endToEndMs: st(dec).p50 + st(mt).p50, // decode + tradução (latência sentida)
      };
      clog('__simBench concluído:', result);
      return result;
    };
    /* `sysHandlers` fica fora: é uma FÁBRICA de handlers recriada a cada render, e este efeito só
       publica utilitários de bancada (`__simBench`) no `window` para depuração. Incluí-la faria o
       efeito reinstalar tudo em cada render sem nenhum ganho, e é `gateway` que decide o resultado
       da medição. O `sysHandlers` usado aqui dentro é lido no momento da CHAMADA, não no da
       instalação, então a versão nova sempre vale. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gateway]);

  // (O microfone agora usa o MESMO pipeline VAD+Whisper do sistema — ver handleStartMicCapture
  // e makeCaptureHandlers('mic'). A antiga Web Speech API foi removida: não deixava escolher o
  // dispositivo de entrada nem funcionava offline.)

  // Ao parar a gravação, desmarca o orador ativo (sem simulação de falas).
  useEffect(() => {
    if (!isRecording) {
      setSpeakerProfiles((prev) => prev.map((p) => ({ ...p, isActive: false })));
    }
  }, [isRecording]);

  // Sair da tela derruba o worker de voz (libera o modelo da memória).
  useEffect(() => () => disposeSpeakerId(), []);

  /**
   * NÃO PERDER A SESSÃO AO TROCAR DE TELA (bug relatado). Um clique no menu lateral durante a
   * captura trocava de tela na hora, descartando a gravação e a chance de salvá-la. Agora a
   * navegação é suspensa e o usuário decide: continuar, parar e salvar, ou sair descartando.
   */
  const [pendingNav, setPendingNav] = useState<(() => void) | null>(null);
  /* O FIM DA CAPTURA SEM PORTA TRANCADA (relato do dono, 2026-09-28). A chave de idempotência da
     captura, o salvamento em segundo plano (módulo, sobrevive a sair da tela) e os rascunhos que
     o navegador guardou quando o salvamento não deu certo. */
  const origemLocalIdRef = useRef('');
  const salvamento = useSyncExternalStore(assinarSalvamento, lerSalvamento, lerSalvamento);
  const [rascunhos, setRascunhos] = useState(lerRascunhos);
  useEffect(() => setRascunhos(lerRascunhos()), [salvamento]);
  // A trava só vale para o que se perderia (`capturaEmRisco`): salva, salvando ou no rascunho, não.
  const temTrabalhoEmRisco = capturaEmRisco({
    gravando: isRecording,
    falas: speechSegments.length,
    salva: !!sessaoSalva,
    salvando: salvamento.fase === 'salvando',
    noRascunho: !!origemLocalIdRef.current && rascunhos.some((r) => r.origemLocalId === origemLocalIdRef.current),
  });
  /* O TETO SEM CONTA ANTES DE GRAVAR: o mesmo número que o espelho confere (`tetoAnonimoDa`, 20 na
     edição estática, 5 na completa). Cheio, começar uma captura nova só terminaria num salvamento
     recusado, então a tela avisa antes e dá as saídas. Retomar uma sessão existente não conta. */
  const estatica = edicaoEstatica();
  const estadoDoAcervo = estaAnonimo()
    ? estadoDoTeto('sessoes', recordings?.length ?? 0, { edicaoEstatica: estatica })
    : null;
  const tetoAtingido = !!estadoDoAcervo && !estadoDoAcervo.cabe;
  /** Iniciar no teto: o aviso (com as saídas) em vez de uma captura, e antes de qualquer download. */
  const avisarTeto = () => {
    setFeedbackMsg(t('O limite de gravações deste navegador foi atingido'));
    document.querySelector('[data-testid="captura-nao-salva"]')?.scrollIntoView({ block: 'center' });
  };
  /* A CAPTURA PAROU (ou a tela saiu): os ouvintes da nuvem da preparação (a reserva preguiçosa, o ciclo
     do Parakeet de reserva, a pausa da histerese) saem já — nada deles age depois da saída. */
  useEffect(() => {
    if (!isRecording) soltarOuvintesDaCaptura();
  }, [isRecording]);
  useEffect(() => () => soltarOuvintesDaCaptura(), []);
  // A recusa aparece na tela normal, onde estão as saídas: o Foco cheio a esconderia.
  useEffect(() => {
    if (salvamento.fase === 'falhou') setIsFocusMode(false);
  }, [salvamento.fase]);
  useEffect(() => {
    if (!temTrabalhoEmRisco) {
      setNavGuard(null);
      return;
    }
    setNavGuard((proceed) => {
      // `() => proceed` porque `setState` com função a EXECUTARIA em vez de guardá-la.
      setPendingNav(() => proceed);
      return true; // navegação suspensa: quem decide agora é o modal
    });
    // Fechar a aba/janela no meio da captura também avisa (mesma classe de perda).
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      setNavGuard(null);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [temTrabalhoEmRisco]);

  /** Sair mesmo assim: encerra as capturas em curso e libera a navegação suspensa. */
  const descartarESair = async () => {
    const proceed = pendingNav;
    setPendingNav(null);
    setIsRecording(false);
    isRecordingRef.current = false;
    try {
      webSpeechRef.current?.stop();
    } catch {
      /* já parado */
    }
    webSpeechRef.current = null;
    if (meterRef.current) {
      meterRef.current.stop();
      meterRef.current = null;
    }
    try {
      await systemCaptureRef.current?.stop();
    } catch {
      /* já parado */
    }
    try {
      await micCaptureRef.current?.stop();
    } catch {
      /* já parado */
    }
    systemCaptureRef.current = null;
    micCaptureRef.current = null;
    setSpeechSegments([]);
    setTimer(0);
    setNavGuard(null); // senão o próprio proceed() cairia na trava de novo
    proceed?.();
  };

  /** "Voltar ao padrão" dos ajustes da captura: a rota, o microfone, a saída, a qualidade, o
   *  desempenho e a aparência da legenda voltam ao que um app recém-instalado usa. */
  const voltarAoPadrao = () => {
    setSystemSource(serverCaptureAvailable ? 'server' : 'display');
    setLoopbackDeviceId('');
    setMicEngine(webSpeechSupported ? 'browser' : 'whisper');
    setInputDeviceId('');
    setOutputDeviceId('');
    qualidadeTocadaRef.current = true;
    setSttQuality('auto');
    setSttQualityMirror('auto');
    void patchUiSettings({ sttQuality: 'auto' });
    setPerfMode(false);
    (Object.keys(DEFAULT_TRANSCRIPT_SETTINGS) as Array<keyof TranscriptSettings>).forEach((k) =>
      updateSetting(k, DEFAULT_TRANSCRIPT_SETTINGS[k]),
    );
  };

  /**
   * A gaveta de setup abre SOZINHA quando há um problema de verdade — e só então.
   *
   * Antes, o passo-a-passo do Stereo Mix e do VB-Audio Cable ficava permanentemente aberto na
   * rota de loopback: uma parede de texto de 10px que quem já está funcionando nunca precisou ler.
   * Agora aparece quando não há dispositivo detectado, ou depois de um teste que falhou.
   */
  useEffect(() => {
    if (systemSource !== 'loopback') {
      setShowSetupGuide(false);
      return;
    }
    const testeFalhou = probe != null && probe.verdict !== 'ok';
    if (!loopbackDetected || testeFalhou) setShowSetupGuide(true);
  }, [systemSource, loopbackDetected, probe]);

  /* O CICLO DA SESSÃO — começar, retomar, parar e SALVAR — mora em `lib/captura/salvarSessao.ts`.
     Fábrica por render, como as closures que substituiu: `handleStartRecording` e
     `handleFinalizeSave` leem `timer`, `speechSegments` e o par de idiomas do render corrente. */
  const {
    handleStartOrResume,
    handleExitResume,
    handleStopRecording,
    handleCancelStop,
    handleFinalizeSave,
    encerrarFontes,
    pausarCaptura,
    retomarCaptura,
  } = criarSalvarSessao({
    gateway,
    onSave,
    recordings,
    speechSegments,
    timer,
    sourceLang,
    targetLang,
    micEnabled,
    systemEnabled,
    micEngine,
    captureScenario,
    speakerAutoId,
    resumeId,
    customSessionTitle,
    customSessionImage,
    startMic,
    handleStartSystemCapture,
    systemCaptureRef,
    micCaptureRef,
    webSpeechRef,
    webSpeechPartialIdRef,
    meterRef,
    recordedAudioRef,
    isRecordingRef,
    sessionStartMsRef,
    shouldAnchorClockRef,
    micStartedAtRef,
    partialIdRef,
    seqToSegmentRef,
    lastPartialTextRef,
    ordemMtRef,
    contextoDoSttRef,
    clustererRef,
    dominantLangRef,
    perfilIdiomaRef,
    altTargetNotifiedRef,
    lastVoiceIdRef,
    provisionalUttsRef,
    speakerProfilesRef,
    setIsRecording,
    setTimer,
    setSpeechSegments,
    setIdiomaObservado,
    setSpeakerIdStatus,
    setModelPrep,
    setResumeId,
    setShowSaveModal,
    setCustomSessionTitle,
    setCustomSessionImage,
    setImgQuery,
    setFeedbackMsg,
    setSessaoSalva,
    setPausado,
    pausaInicioRef,
    lerFalas: () => speechSegmentsRef.current,
    origemLocalIdRef,
    aoAtualizarGravacao: (r) => onRecordingsChange?.((lista) => lista.map((x) => (x.id === r.id ? r : x))),
    tetoAtingido,
    aoTetoAtingido: avisarTeto,
    soNoToque: () => sessaoDoInterpreteRef.current && !interpreteVirtualRef.current,
    micNoInicio: () => (interpreteVirtualRef.current ? virtualComMicRef.current : undefined),
    pacotesNativosRef,
    cenarioDaSessao: () => (sessaoDoInterpreteRef.current ? 'interprete' : undefined),
  });

  /* As falas da tela foram TROCADAS de uma vez (a sessão retomada): o assistente ao vivo as recebe como já vistas, e
     nenhuma linha velha vai à nuvem. */
  const [geracaoDasFalas, setGeracaoDasFalas] = useState(0);
  // --- RETOMAR SESSÃO: reidrata o transcript REAL do backend (não usa mock) ---
  useEffect(() => {
    setResumeId(resumingRecordingId ?? null);
    if (!resumingRecordingId) return;
    let cancelled = false;
    (async () => {
      try {
        const { session, utterances } = await fetchSessionTranscript(resumingRecordingId);
        if (cancelled) return;
        const segs: SpeechSegment[] = utterances.map((u) => ({
          id: u.id,
          speakerId: u.source === 'system' ? 'system' : 'user',
          source: (u.source === 'system' ? 'system' : 'mic') as 'system' | 'mic',
          timestamp: formatTime(Math.round((u.tStartMs ?? 0) / 1000)),
          originalText: u.sourceText ?? '',
          translatedText: u.translatedText ?? '',
          words: wordsFromText(u.sourceText ?? '', u.sourceLang ?? (u.source === 'system' ? targetLang : sourceLang)),
          isPartial: false,
          tStartMs: u.tStartMs ?? undefined,
          tEndMs: u.tEndMs ?? undefined,
          // O idioma gravado da fala volta com ela: sem isto, salvar a retomada reetiquetava tudo
          // com o idioma do seletor (a mesma causa da sessão em português virar prática em inglês).
          lang: u.sourceLang ?? undefined,
        }));
        setSpeechSegments(segs);
        setGeracaoDasFalas((g) => g + 1);
        // Semeia o relógio a partir da duração salva; o START continua a linha do tempo.
        const durMs = session.durationMs ?? 0;
        setTimer(Math.round(durMs / 1000));
        sessionStartMsRef.current = Date.now() - durMs;
        if (session.title) setCustomSessionTitle(session.title);
        /* O par da SESSÃO não é mais restaurado no seletor: desde 2026-09-26 `sessions.source_lang` é o
           idioma do CONTEÚDO (o dominante das falas), não o "eu falo" de quem gravou. Copiá-lo para o
           seletor trocaria o par da pessoa ao retomar um vídeo em inglês. Cada fala já traz o seu idioma. */
        setFeedbackMsg(`Retomando sessão: ${session.title ?? 'sem título'}`);
        setTimeout(() => setFeedbackMsg(''), 4000);
      } catch {
        if (!cancelled) {
          setFeedbackMsg('Não foi possível carregar a sessão para retomar.');
          setTimeout(() => setFeedbackMsg(''), 4000);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    /* `sourceLang` e `targetLang` ficam FORA das dependências, e não por esquecimento.
    
       Este efeito RETOMA uma gravação: ele lê o par de idiomas para rotular as falas que vêm sem
       idioma próprio, e logo abaixo ESCREVE o par com o que veio da sessão. Incluí-los faria o
       efeito disparar de novo por causa da própria escrita — recarregando a transcrição inteira a
       cada troca de idioma, inclusive a que ele mesmo acabou de fazer. O gatilho certo é um só:
       qual gravação se está retomando. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumingRecordingId]);

  /** "Descartar" do encerramento (com confirmação no diálogo): a captura parada some sem salvar. */
  const descartarCaptura = () => {
    setShowSaveModal(false);
    // Descartar de dentro da pausa: as fontes fecham na hora (o áudio, que ninguém quer, fica para trás).
    if (isRecordingRef.current) void encerrarFontes();
    recordedAudioRef.current = null;
    if (origemLocalIdRef.current) descartarRascunho(origemLocalIdRef.current);
    setSpeechSegments([]);
    setTimer(0);
    setCustomSessionTitle('');
    setCustomSessionImage('');
    setResumeId(null);
    setFeedbackMsg('Captura descartada.');
    setTimeout(() => setFeedbackMsg(''), 2000);
  };

  /* O AVISO DO FIM DA CAPTURA (`CapturaNaoSalva`): a captura recusada (com o rascunho guardado) ou,
     antes de gravar, o teto cheio. As saídas funcionam na edição em que a pessoa está. */
  const apagarGravacaoAntiga = async (id: string) => {
    const ok = await deleteSession(id);
    if (ok) onRecordingsChange?.((lista) => lista.filter((r) => r.id !== id));
    else setFeedbackMsg(t('Não deu para apagar essa gravação agora.'));
    return ok;
  };
  const rascunhoEmFoco =
    (salvamento.fase === 'falhou' && rascunhos.find((r) => r.origemLocalId === salvamento.origemLocalId)) ||
    rascunhos[0] ||
    null;
  const depsDaNovaTentativa = {
    traduzir: (texto: string, de: string, para: string) => gateway.mt.translate(texto, de, para),
    aoSalvar: (r: Recording) => {
      onSave(r, false);
      // A captura na tela era esta: agora está salva, e sair não pergunta mais nada.
      if (rascunhoEmFoco && rascunhoEmFoco.origemLocalId === origemLocalIdRef.current)
        setSessaoSalva({ id: r.id, palavras: null });
    },
    aoAtualizar: (r: Recording) => onRecordingsChange?.((lista) => lista.map((x) => (x.id === r.id ? r : x))),
  };
  const avisoDoFim =
    !isRecording && salvamento.fase !== 'salvando' && rascunhoEmFoco ? (
      <CapturaNaoSalva
        modo="naoSalva"
        estatica={estatica}
        teto={estadoDoAcervo?.teto ?? 0}
        falha={
          salvamento.fase === 'falhou' && salvamento.origemLocalId === rascunhoEmFoco.origemLocalId
            ? salvamento.falha
            : null
        }
        rascunho={rascunhoEmFoco}
        gravacoes={recordings ?? []}
        aoCriarConta={onEntrar}
        aoApagarGravacao={apagarGravacaoAntiga}
        aoTentarDeNovo={() => void tentarDeNovo(rascunhoEmFoco, depsDaNovaTentativa)}
        aoBaixar={() =>
          baixarCaptura(
            rascunhoEmFoco,
            rascunhoEmFoco.origemLocalId === origemLocalIdRef.current ? recordedAudioRef.current : null,
          )
        }
        aoDescartar={() => {
          descartarRascunho(rascunhoEmFoco.origemLocalId);
          setRascunhos(lerRascunhos());
          if (rascunhoEmFoco.origemLocalId === origemLocalIdRef.current) descartarCaptura();
        }}
      />
    ) : tetoAtingido && !isRecording && !resumeId ? (
      <CapturaNaoSalva
        modo="teto"
        estatica={estatica}
        teto={estadoDoAcervo?.teto ?? 0}
        gravacoes={recordings ?? []}
        aoCriarConta={onEntrar}
        aoApagarGravacao={apagarGravacaoAntiga}
      />
    ) : !isRecording && !abrindoCaptura ? (
      /* O uso justo do DIA perto do fim: um recado só na captura PARADA (nunca durante a captura nem a
         rodada), uma vez por dia — `lib/avisoDoUsoDoDia`. */
      <>
        <AvisoDoUsoDoDia />
        {/* 80% e 100% de cada franquia do mês (economia de uso, 2.9): só com a flag `minutos_ao_vivo`. */}
        <AvisoDaFranquia />
        {/* A pergunta única dos créditos de uso (2.8): só depois de o servidor pedir, e só com `creditos_de_uso`. */}
        <PerguntaDeCreditos />
      </>
    ) : null;

  // Colar imagem (Ctrl+V) como capa enquanto o modal de encerramento está aberto.
  useEffect(() => {
    if (!showSaveModal) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const file = items[i].getAsFile();
          if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
              setCustomSessionImage(reader.result as string);
            };
            reader.readAsDataURL(file);
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [showSaveModal]);

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      setCustomSessionImage(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  /* REMOVIDO — modo "Visão OCR" (Tesseract.js). O painel saiu em 2026-07-24, por decisão do
     usuário, quando ficou INALCANÇÁVEL: nenhum botão o abria. O comentário que ficou aqui dizia
     que o motor (`src/gateway/ocr.ts`) continuava no repositório "para esse futuro uso", e que a
     intenção estava especificada em `openspec/changes/vision-ocr-web`.
     
     Essa change NUNCA EXISTIU — nem aberta nem arquivada. Em 07/09 o motor saiu junto com a
     dependência `tesseract.js`: 128 linhas e 1,7 MB guardados por um futuro que ninguém escreveu.
     Quando o OCR voltar, ele volta com a mudança que o define, e com a biblioteca da época. */

  /**
   * REMOVIDO — "INTERACTIVE ACTIVE TRANSLATION & DRILL STATE".
   *
   * Havia aqui um `handleTranslateSubmit` completo (estado, gateway, extração de vocabulário) que
   * NENHUM JSX chamava: nem o handler, nem o input de `userTranslateInput`, nem a leitura de
   * `translatedResult` existiam na tela. Era uma funcionalidade inteira sem UI.
   *
   * Não estava só morto — estava morto E fabricando: quando o motor de tradução falhava, ele gravava
   * `translated: textToTranslate`, isto é, **o texto original no campo da tradução**. Se alguém
   * religasse o formulário um dia, a app passaria a exibir a frase em inglês como se fosse sua própria
   * tradução em português, com toda a aparência de ter funcionado. Um campo de tradução dessa tela
   * deve nascer do zero, com falha honesta.
   */

  // --- TTS: escutar palavra/frase (ver src/lib/tts.ts) ---
  // `lang` default = idioma-ALVO (a língua que você está aprendendo/ouvindo) — a maioria das
  // palavras clicadas é do conteúdo estrangeiro. Quem sabe o idioma da linha passa explicitamente.
  const speakWord = (word: string, lang?: string) => {
    ttsSpeak(word, { lang: lang || targetLangRef.current, rate: ttsSpeed });
  };

  // --- ACTIVE WORD EXAMINATION INTERACTION ---
  const [selectedExamWord, setSelectedExamWord] = useState<VocabWord | null>(null);

  /**
   * Idioma REAL da palavra que está no Analista de Vocabulário. `VocabWord` não carrega idioma, e a
   * linha de onde a palavra saiu é quem sabe qual é (mic = seu idioma; sistema/OCR = o estudado).
   * Sem isto, mandar a palavra praticar levaria o idioma errado ao exercício.
   */
  const selectedWordLangRef = useRef<string>('');

  /** Palavras já fichadas nesta visita (o botão do Analista fica "adicionado"). */
  const [addedWords, setAddedWords] = useState<string[]>([]);
  /* As palavras do caderno que já saíram de "nova" no FSRS: o estilo de legenda as destaca. */
  const aprendidas = usePalavrasAprendidas();
  /* AS ETIQUETAS DE PALAVRAS (`lib/etiquetas`): o caderno (salva, aprendendo) e o ponto "nova para você". As linhas
     estão no idioma do conteúdo (no microfone, no seu: lá nada é "novo"). A palavra fichada agora já pinta. */
  const etiquetador = useEtiquetador({
    langDaPessoa: sourceLang,
    idiomas: [captureScenario === 'mic' ? sourceLang : targetLang],
  });
  const caderno = useSnapshotDasEtiquetas();
  useEffect(() => {
    for (const w of addedWords) marcarSalva(w);
  }, [addedWords]);

  /* O VOCABULÁRIO DA CAPTURA (examinar, fichar no deck, mandar praticar) mora em
     `lib/captura/palavraDaFala.ts`. Fábrica por render, como as closures que substituiu. */
  const cartaoComAudio = useFlag(FLAG_CARTAO_COM_AUDIO);
  /* O ÁUDIO DO CARTÃO (flag `cartao_com_audio`): as falas recentes ficam num anel em memória e, quando a palavra é
     salva, o clipe da fala vai para o aparelho (nada sobe). No Intérprete não há anel: a voz da outra pessoa não vira clipe. */
  useEffect(() => {
    if (!cartaoComAudio || entrada === 'interprete') return;
    ligarAnelDoCartao(true);
    return () => ligarAnelDoCartao(false);
  }, [cartaoComAudio, entrada]);
  /* A CENA DO CARTÃO (flag `cartao_com_cena`, só adulto, só neste aparelho): depois de salvar a palavra, um aviso OFERECE
     guardar a cena; nada é capturado até a pessoa tocar. Sem faixa de vídeo (microfone, Intérprete) o convite nem aparece. */
  const cartaoComCena = useFlag(FLAG_CARTAO_COM_CENA);
  const [cenaPendente, setCenaPendente] = useState<{ cartaoId: string; quadro: HTMLCanvasElement } | null>(null);
  const oferecerCena = (cartaoId: string) => {
    if (!cartaoComCena || entrada === 'interprete' || !cenaDoCartaoAtiva() || !haQuadroParaTirar()) return;
    toast.info(t('Palavra salva. Quer guardar a cena da tela neste cartão?'), {
      duration: 8000,
      action: {
        label: t('Guardar a cena'),
        onClick: () => {
          void tirarQuadro().then((quadro) => {
            if (quadro) setCenaPendente({ cartaoId, quadro });
            else toast.warn(t('Não deu para pegar um quadro da tela agora.'));
          });
        },
      },
    });
  };
  const clipeDoCartaoCriado = useFuncaoEstavel((cartaoId: string, frase: string) => {
    if (cartaoComAudio && entrada !== 'interprete') void guardarClipeDaFraseSalva(cartaoId, frase, speechSegments);
    oferecerCena(cartaoId);
  });
  const { examineWord, handleAddWordToDeck, glosaDaPalavra } = criarPalavraDaFala({
    aoCriarCartao: clipeDoCartaoCriado,
    gateway,
    langConfigRef,
    targetLangRef,
    selectedWordLangRef,
    speakWord,
    setSelectedExamWord,
    addedWords,
    setAddedWords,
    setFeedbackMsg,
    onChangeView,
  });
  /* OS CALLBACKS DA CONVERSA, de identidade fixa: as fábricas acima são recriadas a cada render
     (o relógio renderiza a tela a cada segundo), e um callback novo derrubava o memo da
     `ChatTranscript` — a lista inteira refeita por tique. */
  const examinarNoFoco = useFuncaoEstavel((w: VocabWord, lang: string, frase: string) => {
    void examineWord(w, lang, frase);
    setFeedbackMsg(`Examinando: "${w.word}"`);
    setTimeout(() => setFeedbackMsg(''), 1500);
  });
  const ouvirNaConversa = useFuncaoEstavel(speakWord);
  const revelarNaConversa = useFuncaoEstavel(revelarTraducao);
  const tentarTraducaoDeNovo = useFuncaoEstavel(tentarTraduzirDeNovo);
  /* AS LEGENDAS FLUTUANTES (ei/leg): tocar uma palavra consulta a glosa e ficha; ouvir usa a voz do
     navegador, com "devagar" a 70% do ritmo escolhido. Identidade fixa, como os da conversa. */
  const consultarNaLegenda = useFuncaoEstavel(glosaDaPalavra);
  const ouvirNaLegenda = useFuncaoEstavel((texto: string, lang: string | undefined, lenta: boolean) => {
    /* A voz pula a palavra ocultada pela legenda segura (não lê o marcador). */
    ttsSpeak(semMarcador(texto), { lang: lang || targetLangRef.current, rate: lenta ? ttsSpeed * 0.7 : ttsSpeed });
  });
  const salvarNaLegenda = useFuncaoEstavel(
    (item: { palavra: string; frase?: string; lang?: string; traducao?: string }) =>
      handleAddWordToDeck({ word: item.palavra, sentence: item.frase, lang: item.lang, translation: item.traducao }),
  );

  /* OS DOIS LADOS DO PAR, como o diálogo de idiomas os mostra. Em 'media' o idioma do conteúdo é
     `targetLang` e a legenda sai em `sourceLang`; em conversa é "eu falo" / "eles falam"; só com o
     microfone é "falo em" → "traduzir para". Única escrita do par na tela. */
  const escolherIdioma =
    (quem: 'fonte' | 'alvo', auto?: (v: boolean) => void) =>
    ({ auto: a, code }: { auto: boolean; code?: string }) => {
      langTouchedRef.current = true;
      auto?.(a);
      if (!code) return;
      if (quem === 'fonte') setSourceLang(code);
      else setTargetLang(code);
    };
  /* NO INTÉRPRETE, "Você fala" é o `sourceLang` e "A outra pessoa fala", o `targetLang` — os mesmos da
     conversa na Captura, então a escolha vale nas duas telas. A outra pessoa pode ficar em "Detectar"
     (só com o automático no plano): o idioma escolhido continua por baixo, para quando ele for desligado. */
  const ladosDoPar: [Lado, Lado] =
    entrada === 'interprete'
      ? [
          {
            rotulo: t('Você fala'),
            codigo: sourceLang,
            auto: false,
            aceitaAuto: false,
            aoEscolher: escolherIdioma('fonte'),
          },
          {
            rotulo: t('A outra pessoa fala'),
            codigo: targetLang,
            auto: detectarOutro,
            aceitaAuto: !!getEntitlements().interpreteAutomatico,
            aoEscolher: escolherIdioma('alvo', (auto) => {
              setDetectarOutro(auto);
              guardarDetectarOutro(auto);
            }),
          },
        ]
      : captureScenario === 'media'
        ? [
            {
              rotulo: ageProfile === 'kids' ? 'Língua do vídeo/jogo' : 'Idioma do conteúdo',
              codigo: targetLang,
              auto: autoDetectLang,
              aceitaAuto: true,
              aoEscolher: escolherIdioma('alvo', setAutoDetectLang),
            },
            {
              rotulo: ageProfile === 'kids' ? 'Ler em' : 'Traduzir para',
              codigo: sourceLang,
              auto: false,
              aceitaAuto: false,
              aoEscolher: escolherIdioma('fonte'),
            },
          ]
        : captureScenario === 'conversation'
          ? [
              {
                rotulo: 'Eu falo',
                codigo: sourceLang,
                auto: autoDetectMyLang,
                aceitaAuto: true,
                aoEscolher: escolherIdioma('fonte', setAutoDetectMyLang),
              },
              {
                rotulo: 'Eles falam',
                codigo: targetLang,
                auto: autoDetectLang,
                aceitaAuto: true,
                aoEscolher: escolherIdioma('alvo', setAutoDetectLang),
              },
            ]
          : [
              {
                rotulo: 'Falo em',
                codigo: sourceLang,
                auto: autoDetectMyLang,
                aceitaAuto: true,
                aoEscolher: escolherIdioma('fonte', setAutoDetectMyLang),
              },
              {
                rotulo: ageProfile === 'kids' ? 'Ler em' : 'Traduzir para',
                codigo: targetLang,
                auto: false,
                aceitaAuto: false,
                aoEscolher: escolherIdioma('alvo'),
              },
            ];

  /* O RESUMO HUMANO da direção da tradução — o fluxo sem jargão, para público leigo.
     Vive numa função porque agora tem DUAS casas: a gaveta de idiomas do Espaço de Gravação
     (onde a pessoa edita o par) e o Foco Cheio. Duplicá-lo faria as duas telas divergirem. */
  const resumoDaDirecao = () =>
    resumoDaDirecaoPuro({
      captureScenario,
      autoDetectLang,
      autoDetectMyLang,
      idiomaObservado,
      sourceLang,
      targetLang,
      perfilIdioma: perfilIdiomaRef,
    });

  /**
   * O INTERRUPTOR DO MICROFONE — UMA implementação, duas telas.
   *
   * O Foco Cheio precisa dele tanto quanto a tela normal, e por um motivo concreto:
   * `handleStartRecording` manda a pessoa para o Foco no instante em que a gravação começa.
   * É lá que ela passa a sessão inteira. Um controle que só existisse na tela normal seria um
   * controle que some exatamente quando passa a ser útil — e "ligar o microfone durante a
   * sessão" é a razão de o botão existir.
   *
   * Mesma árvore nas duas casas, como em `seletoresDeIdioma`: é o que impede de divergirem.
   */
  const botaoDoMicrofone = () => {
    const iconeCls = 'w-5 h-5';
    return (
      <button
        onClick={() => alternarMicrofone(!micEnabled)}
        role="switch"
        aria-checked={micEnabled}
        disabled={micAbrindo}
        className={`btn btn-outline ${micEnabled ? 'mic-on' : ''}`}
      >
        {micAbrindo ? (
          <Loader2 className={`${iconeCls} animate-spin`} />
        ) : micEnabled ? (
          <Mic className={iconeCls} />
        ) : (
          <MicOff className={iconeCls} />
        )}
        {/* O estado é dito por ESCRITO, não só pela cor: o app tem 7 temas e o ícone sozinho
            (mic vs mic cortado) já falhou em teste de leitura. */}
        {micAbrindo
          ? 'Pedindo permissão…'
          : ageProfile === 'kids'
            ? micEnabled
              ? 'Minha voz entra'
              : 'Minha voz fora'
            : micEnabled
              ? 'Microfone ativo'
              : 'Microfone mudo'}
      </button>
    );
  };

  /**
   * AS LEGENDAS FLUTUANTES, UMA VEZ SÓ — mesma razão de `botaoDoMicrofone` logo acima.
   *
   * Eram dois botões escritos à mão em telas diferentes, e já tinham divergido: rótulo de ativo
   * diferente, um explicando o limite do PiP no `title` e o outro não, e cores de estado que não
   * batiam. Uma árvore, duas variantes.
   *
   * O botão PULSA quando a gravação está rolando e as legendas estão desligadas: é o único
   * momento em que ele tem algo a dizer, e é o recurso que faz o app servir por cima de um jogo
   * ou de uma chamada.
   */
  const botaoDasLegendas = () => (
    <button
      onClick={flutuante.alternar}
      role="switch"
      aria-checked={flutuante.aberta}
      title={flutuante.dica}
      className={`btn btn-outline ${flutuante.aberta ? 'mic-on' : ''} ${isRecording && !flutuante.aberta ? 'pulsa' : ''}`}
    >
      <PictureInPicture2 aria-hidden />
      {flutuante.aberta ? t('Legendas flutuantes ativas') : t('Legendas flutuantes')}
    </button>
  );

  /* O PAR DE IDIOMAS COMO O CHIP O RESUME — leitura, nunca edição.
     Espelha os mesmos rótulos de `seletoresDeIdioma`, que continua sendo o único lugar que
     ESCREVE o par (ele é o recheio da gaveta). Em 'media' o idioma do conteúdo é `targetLang`
     e a legenda sai em `sourceLang`; em conversa é "eu falo" → "eles falam". */
  const parResumido =
    captureScenario === 'media'
      ? { auto: autoDetectLang, de: targetLang, para: sourceLang }
      : { auto: autoDetectMyLang, de: sourceLang, para: targetLang };

  /* IDIOMAS IGUAIS = CARTÃO SEM VERSO (spec entrega-honesta). O chip precisa avisar mesmo
     fechado: é aqui que a palavra é fichada, e o caderno enchia de palavras sem tradução. */
  const mesmoIdioma = baseLang(sourceLang) === baseLang(targetLang);

  /** O conteúdo do chip do par — o mesmo na tela normal e no Foco Cheio. */
  const doisLados = captureScenario !== 'media';
  const rotuloDoPar = (
    <>
      {parResumido.auto ? <WandSparkles aria-hidden /> : <LangFlag code={parResumido.de} className="w-4 h-3" />}
      {parResumido.auto ? 'Detectar' : langLabel(parResumido.de)}
      {doisLados ? <ArrowLeftRight aria-hidden /> : <ArrowRight aria-hidden />}
      <LangFlag code={parResumido.para} className="w-4 h-3" />
      {langLabel(parResumido.para)}
    </>
  );

  /* OS AVISOS DO PAR — os que a pessoa precisa ver sem clicar em nada (ficam também no Espaço de
     gravação) e, no diálogo de idiomas, no formato `.aviso-info` do protótipo. */
  const coberturaDoPar = autoDetectLang ? null : mtCoverage(sourceLang, targetLang);
  /* A ROTA DO PAR NESTE APARELHO (CEL-01): no sentido em que a captura traduz (o mesmo de `modelosDaCaptura`), com o
     que o aparelho tem — o tradutor nativo, a nuvem autorizada e o Bergamot do build. */
  const [deDoAviso, paraDoAviso] = captureScenario === 'mic' ? [sourceLang, targetLang] : [targetLang, sourceLang];
  const nuvemTrancada = protegidoSemResponsavel();
  const rotaDoPar =
    autoDetectLang || coberturaDoPar === 'unknown'
      ? null
      : coberturaNoAparelho(deDoAviso, paraDoAviso, {
          nativo: ChromeTranslatorMt.isPresent(),
          nuvemAutorizada: consentiuNuvem() && !nuvemTrancada,
          bergamotNoCdn: bergamotCdnNoBuild() && ambienteRodaBergamot(),
          bergamotPtEn: bergamotOferecido('pt', 'en'),
          multilingue: flagLigada(FLAG_TRADUTOR_MULTILINGUE),
          mbDoModelo: (id) => tamanhoDoDownloadMb(id),
        });
  const avisosDoPar = (
    <>
      {mesmoIdioma && (
        <div className="aviso-info warn" role="alert">
          <TriangleAlert aria-hidden />
          <span>
            {t(
              'Os dois lados estão em {idioma}: não há o que traduzir, e as palavras fichadas ficam sem verso. Troque um dos dois.',
              { idioma: langLabelNaUI(sourceLang) },
            )}
          </span>
        </div>
      )}
      {autoDetectMyLang && captureScenario !== 'media' && micEngine === 'browser' && (
        <div className="aviso-info">
          <Info aria-hidden />
          <span>{t('Detectar sozinho precisa do Whisper. Troque em Ajustes da captura → Microfone.')}</span>
        </div>
      )}
      {!mesmoIdioma && (
        <AvisoDaCoberturaDoPar
          de={deDoAviso}
          para={paraDoAviso}
          cobertura={rotaDoPar}
          podeAutorizarNuvem={!nuvemTrancada && !consentiuNuvem()}
        />
      )}
      {coberturaDoPar === 'unknown' && !mesmoIdioma && (
        <div className="aviso-info warn">
          <TriangleAlert aria-hidden />
          <span>{t('Não há tradutor para este par: as falas são transcritas, mas ficam sem tradução.')}</span>
        </div>
      )}
    </>
  );

  /* OS MODELOS QUE ESTA CAPTURA VAI USAR, com o par e a qualidade atuais — a mesma conta de
     `prepareModels` (roteador STT + `expectedModelIds`), sem a sondagem da nuvem. */
  const modelosDaCaptura: ModeloDaCaptura[] = useMemo(() => {
    return listarModelosDaCaptura({
      targetLang,
      sourceLang,
      micEnabled,
      micEngine,
      autoDetectLang,
      autoDetectMyLang,
      sttQuality,
      temGpu,
      perfilDoAparelho,
      sondaGuardada,
      parakeetVetado,
      captureScenario,
    });
  }, [
    targetLang,
    sourceLang,
    micEnabled,
    micEngine,
    autoDetectLang,
    autoDetectMyLang,
    sttQuality,
    temGpu,
    perfilDoAparelho,
    sondaGuardada,
    parakeetVetado,
    captureScenario,
  ]);
  /* OFERTA DO MODELO PRECISO: a rota (modo automático) cabe o Parakeet neste aparelho mas não há cópia,
     então esta captura roda no Whisper. A pessoa decide baixar em segundo plano, só no clique; com
     economia de dados ligada não oferecemos. Vetado nunca chega aqui (a rota não sinaliza). */
  const [downloadDoPreciso, setDownloadDoPreciso] = useState<{ progresso: number | null; falhou: boolean }>({
    progresso: null,
    falhou: false,
  });
  const [baixouOPreciso, setBaixouOPreciso] = useState(false);
  /* A nuvem do STT de verdade (a mesma pergunta da captura): quem tem nuvem no automático vai a ela, e a
     oferta de 672 MB seria download à toa. Refeita ao parar (o alívio pode ter sido aceito). */
  const [nuvemDoStt, setNuvemDoStt] = useState<boolean | null>(null);
  useEffect(() => {
    if (isRecording) return;
    let vivo = true;
    void nuvemDoSttDisponivel().then((v) => vivo && setNuvemDoStt(v));
    return () => {
      vivo = false;
    };
  }, [isRecording]);
  const rotaOfereceOPreciso = useMemo(
    () =>
      ofereceOPreciso(
        {
          contentLang: baseLang(targetLang),
          micLang: micEnabled && micEngine === 'whisper' ? baseLang(sourceLang) : '',
          soMicrofone: captureScenario === 'mic',
          autoDetect: autoDetectLang || autoDetectMyLang,
          quality: sttQuality,
          hasWebGpu: temGpu,
          profileId: getActiveProfile().id,
          dispositivo: dispositivoDaRota(perfilDoAparelho, sondaGuardada),
          ...entradaDoParakeet(parakeetVetado, temCopiaNoAparelho(ID_DO_PARAKEET), lerModeloFixo()),
        },
        { nuvemDoStt, modoNuvem: getProviderMode() === 'cloud' },
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `baixouOPreciso` refaz a conta (a cópia passou a existir)
    [
      targetLang,
      sourceLang,
      micEnabled,
      micEngine,
      autoDetectLang,
      autoDetectMyLang,
      sttQuality,
      temGpu,
      perfilDoAparelho,
      sondaGuardada,
      parakeetVetado,
      captureScenario,
      baixouOPreciso,
      nuvemDoStt,
    ],
  );
  /* O download em segundo plano NUNCA convive com a captura: ao começar a gravar e ao sair da tela,
     aborta (libera o worker pesado) e a oferta volta a aparecer depois. */
  const downloadDoPrecisoRef = useRef<AbortController | null>(null);
  useEffect(() => {
    if (isRecording) downloadDoPrecisoRef.current?.abort();
  }, [isRecording]);
  /* Enquanto grava, a trava de gravação fica segura: a tela "Modelos no aparelho" (de qualquer aba) não
     baixa o Parakeet por cima desta captura. */
  useEffect(() => (isRecording ? segurarTravaDaGravacao() : undefined), [isRecording]);
  useEffect(() => () => downloadDoPrecisoRef.current?.abort(), []);
  const baixarOPreciso = useCallback(() => {
    setDownloadDoPreciso({ progresso: 0, falhou: false });
    const controle = new AbortController();
    downloadDoPrecisoRef.current = controle;
    /* O Parakeet (~2 GB de heap ao verificar) nunca carrega por cima do Whisper e dos tradutores desta
       tela: soltos antes, pelo mesmo caminho de sair da captura; o próximo Iniciar os recarrega do cache. */
    void baixarSemEmpilhar(liberarModelosDaCaptura, () =>
      baixarModelo(
        ID_DO_PARAKEET,
        (f) => !controle.signal.aborted && setDownloadDoPreciso({ progresso: f, falhou: false }),
        controle.signal,
      ),
    ).then((r) => {
      if (downloadDoPrecisoRef.current === controle) downloadDoPrecisoRef.current = null;
      if (r === 'baixado') {
        setBaixouOPreciso(true);
        setDownloadDoPreciso({ progresso: null, falhou: false });
      } else {
        setDownloadDoPreciso({ progresso: null, falhou: r === 'falhou' });
      }
    });
  }, [liberarModelosDaCaptura]);
  const ofertaDoPreciso =
    rotaOfereceOPreciso && !perfilDoAparelho.sinais.economiaDeDados && !isRecording ? (
      <div style={{ margin: '10px 16px 0' }}>
        <LinhaDaOfertaDoPreciso
          oferta={{
            mb: MB_DO_PARAKEET,
            aoBaixar: baixarOPreciso,
            progresso: downloadDoPreciso.progresso,
            falhou: downloadDoPreciso.falhou,
          }}
        />
      </div>
    ) : null;
  /* AVISO ANTES DE BAIXAR (perfil do aparelho): com economia de dados, rede abaixo de 4g, ou mais de
     100 MB no celular/Quest, a captura pergunta ANTES do primeiro byte, com o tamanho real do que
     falta (só o que não está no navegador). Confirmado uma vez, não pergunta de novo nesta tela. */
  /* Agora é a folha do início (`inicioDaCaptura.ts`, logo abaixo): o tamanho é o que a escolha do
     motor baixa de verdade, e o cache é conferido quando a tela abre (`usePreparoDoInicio`). */
  const downloadConfirmadoRef = useRef(
    perfilDoAparelho.capturaDoSistema && (perfilDoAparelho.confirmarDownloadAcimaDeMb ?? 0) > 0
      ? downloadConfirmadoAntes()
      : false,
  );

  /** O tamanho do modelo que a captura baixa (o selo "modelo local · N MB" do protótipo). */
  /* Só o STT (o primeiro da lista, ver `expectedModelIds`): o selo fala do modelo de transcrição. O
     tradutor aparece com o tamanho dele no diálogo "Modelo no dispositivo" e entra no aviso de download. */
  const mbDoModelo = modelosDaCaptura[0]?.mbEstimado ?? 0;

  /* O download do "Privado" na pergunta do microfone: o modelo que a rota do STT carrega quando a SUA
     voz vai ao Whisper (`micLang` = o seu idioma), no dtype deste aparelho. */
  const mbDoMicPrivado = useMemo(() => {
    const rota = routeStt({
      contentLang: baseLang(targetLang),
      micLang: baseLang(sourceLang),
      soMicrofone: captureScenario === 'mic',
      autoDetect: autoDetectLang || autoDetectMyLang,
      quality: sttQuality,
      hasWebGpu: temGpu,
      cloudAvailable: false,
      profileId: getActiveProfile().id,
      dispositivo: dispositivoDaRota(perfilDoAparelho, sondaGuardada),
      ...entradaDoParakeet(parakeetVetado, temCopiaNoAparelho(ID_DO_PARAKEET), lerModeloFixo()),
    });
    return tamanhoDoDownloadMb(rota.localModel, rota.dtype);
  }, [
    targetLang,
    sourceLang,
    autoDetectLang,
    autoDetectMyLang,
    sttQuality,
    temGpu,
    perfilDoAparelho,
    sondaGuardada,
    parakeetVetado,
    captureScenario,
  ]);

  /* A FOLHA DO INÍCIO (`inicioDaCaptura.ts`) — o que o toque em Iniciar precisa saber, pronto desde
     que a tela abriu (`usePreparoDoInicio`): o clique não espera cache nem sonda nenhuma. As peças
     são as da rota com a SUA voz no Whisper (o caso que baixa); o modelo é um só para as duas fontes. */
  const pecasDoInicio = useMemo(() => {
    const ouvir = baseLang(targetLang);
    const meu = baseLang(sourceLang);
    const rota = routeStt({
      contentLang: ouvir,
      micLang: micEnabled ? meu : '',
      soMicrofone: captureScenario === 'mic',
      autoDetect: autoDetectLang || autoDetectMyLang,
      quality: sttQuality,
      hasWebGpu: temGpu,
      cloudAvailable: false,
      profileId: getActiveProfile().id,
      dispositivo: dispositivoDaRota(perfilDoAparelho, sondaGuardada),
      ...entradaDoParakeet(parakeetVetado, temCopiaNoAparelho(ID_DO_PARAKEET), lerModeloFixo()),
    });
    const [mtDe, mtPara] = captureScenario === 'mic' ? [meu, ouvir] : [ouvir, meu];
    const tradutores = expectedModelIds(mtDe, mtPara, rota.localModel, {
      nuvemConsentida: consentiuNuvemNaFala(),
    }).filter((id) => id !== rota.localModel);
    return {
      stt: rota.localModel,
      mbStt: tamanhoDoDownloadMb(rota.localModel, rota.dtype) ?? 0,
      tradutores: tradutores.map((id) => ({ id, mb: tamanhoDoDownloadMb(id) ?? 0 })),
      par: [mtDe, mtPara] as const,
    };
  }, [
    targetLang,
    sourceLang,
    micEnabled,
    autoDetectLang,
    autoDetectMyLang,
    sttQuality,
    temGpu,
    perfilDoAparelho,
    sondaGuardada,
    parakeetVetado,
    captureScenario,
  ]);
  /* O INTÉRPRETE TRADUZ NOS DOIS SENTIDOS: a folha do início conta a ida E a volta (a volta, en→pt,
     é outro modelo), e o cache confere as duas. Contar só a ida prometia um download menor que o real. */
  const tradutoresDoInterprete = useMemo(() => {
    const a = baseLang(sourceLang);
    const b = baseLang(targetLang);
    const ids = new Set([
      ...expectedModelIds(a, b, pecasDoInicio.stt, { nuvemConsentida: consentiuNuvemNaFala() }),
      ...expectedModelIds(b, a, pecasDoInicio.stt, { nuvemConsentida: consentiuNuvemNaFala() }),
    ]);
    ids.delete(pecasDoInicio.stt);
    return [...ids].map((id) => ({ id, mb: tamanhoDoDownloadMb(id) ?? 0 }));
  }, [sourceLang, targetLang, pecasDoInicio.stt]);
  const preparoDoInicio = usePreparoDoInicio({
    modelos: [pecasDoInicio.stt, ...new Set([...pecasDoInicio.tradutores, ...tradutoresDoInterprete].map((m) => m.id))],
    langDoMic: sourceLang,
    sondarMic: webSpeechSupported && micEngine === 'browser',
    gravando: isRecording,
    parDoTradutor: pecasDoInicio.par,
  });
  /* O INTÉRPRETE CARREGA O RECONHECIMENTO AO ABRIR (conversa-de-verdade, 4.2): com o modelo desta conversa já no
     aparelho, ele sobe do cache antes do primeiro "Falar", e a primeira fala não espera a carga. Sem o modelo, nada
     é baixado antes do toque (`downloadDoInterprete.ts`). */
  /* O reconhecimento ficou pronto NESTA sessão (o preparo chegou ao fim): o "Preparando" antes do primeiro número
     (`preparoDoInterprete`) não volta depois que o painel do preparo some. Zera quando a sessão acaba. */
  const [reconhecimentoProntoNaSessao, setReconhecimentoProntoNaSessao] = useState(false);
  const preparoConcluidoAgora = !!modelPrep?.done;
  useEffect(() => {
    if (!isRecording) setReconhecimentoProntoNaSessao(false);
    else if (preparoConcluidoAgora) setReconhecimentoProntoNaSessao(true);
  }, [isRecording, preparoConcluidoAgora]);
  const carregarNoInterprete = carregarAoEntrarNoInterprete({
    noInterprete: entrada === 'interprete',
    gravando: isRecording,
    noAparelho: !!preparoDoInicio.completos?.has(pecasDoInicio.stt),
    semModeloLocal: getProviderMode() === 'cloud' || nuvemDoQuestAtiva(),
  });
  useEffect(() => {
    if (!carregarNoInterprete) return;
    const relogio = setTimeout(() => void preaquecerRef.current(), 400);
    return () => clearTimeout(relogio);
  }, [carregarNoInterprete]);
  /* "LEGENDA SEM BAIXAR NADA: ESCOLHA O IDIOMA DO VÍDEO" (`lib/captura/legendaSemBaixar.ts`, A9a). No
     desktop fraco, com a detecção automática ligada, a captura cairia no Whisper local; com o idioma
     escolhido, o próprio navegador transcreve a aba no aparelho. A oferta aparece só quando a MESMA
     decisão do clique, perguntada com o idioma do vídeo, responde que sim. */
  const condicoesDaOferta = {
    desktopFraco: desktopFraco(perfilDoAparelho, sondaGuardada, temGpu),
    soOSomDoComputador: captureScenario === 'media' && systemEnabled,
    detectarIdioma: autoDetectLang,
    gravando: isRecording,
    dispensada: false,
  };
  const comIdiomaEscolhido = useMotorComIdiomaEscolhido({
    ativo: podePerguntarLegendaSemBaixar(condicoesDaOferta),
    idioma: targetLang,
    qualidade: sttQuality,
    decidir: () => decidirMotorDoSistema({ multiIdioma: false }),
  });
  /* O SELO DO CABEÇALHO segue a mesma resposta: com o áudio da aba no reconhecedor do navegador (só o
     som do computador), nada nosso baixa para a transcrição — o selo não diz "modelo local · N MB".
     Gravando, quem diz é o motor que a captura de fato abriu (`sistemaNoNavegador`). */
  const transcricaoNoNavegador =
    captureScenario === 'media' &&
    (isRecording
      ? sistemaNoNavegador
      : transcricaoNoNavegadorAntesDeGravar({ ...condicoesDaOferta, comIdiomaEscolhido }));
  /* O DIÁLOGO "MODELO NO DISPOSITIVO" também: sem o som do computador (celular), o "Rápido" do
     microfone é o reconhecedor do navegador e o Whisper não baixa — ele não entra na lista. */
  const semSomDoComputador = !perfilDoAparelho.capturaDoSistema || perfilDoAparelho.tipo.startsWith('celular');
  const micPeloNavegador =
    micEnabled &&
    webSpeechSupported &&
    micEngine === 'browser' &&
    escolhaDoMic === 'rapido' &&
    getActiveProfile().id !== 'local-private';
  const transcricaoSoNoNavegador = transcricaoNoNavegador || (semSomDoComputador && micPeloNavegador);
  /**
   * `fontes`: as do intérprete (só o microfone) em vez das da captura. `interprete`: a conta do
   * tradutor é a dos dois sentidos: só o tradutor do navegador que cobre os DOIS sentidos a zera.
   */
  const planoDoInicio = (
    escolha: EscolhaDoMic | null,
    fontes: { micEnabled: boolean; systemEnabled: boolean } = { micEnabled, systemEnabled },
    interprete = false,
  ): PassoDoInicio => {
    const completos = preparoDoInicio.completos;
    const falta = (id: string, mb: number) => (completos?.has(id) ? 0 : mb);
    return planejarInicio({
      ...fontes,
      motor: {
        preferido: micEngine,
        webSpeechSuportado: webSpeechSupported,
        noAparelho: preparoDoInicio.noAparelho,
        bipaAoReligar: webSpeechBipaAoReligar(),
        consentiuNavegador: escolha === 'rapido',
        rapidoPermitido: rapidoDoMicPermitido(),
        perfilId: getActiveProfile().id,
        escolha,
        podeInstalarPacote: preparoDoInicio.podeInstalarPacote,
      },
      mbStt: falta(pecasDoInicio.stt, pecasDoInicio.mbStt),
      /* O tradutor entra no download de TODA escolha (o Rápido também traduz): a folha diz o tamanho —
         menos quando o navegador já traduz o par no aparelho (aí o nosso não baixa). */
      mbTradutor: interprete
        ? preparoDoInicio.tradutorNativoNosDois
          ? 0
          : tradutoresDoInterprete.reduce((s, m) => s + falta(m.id, m.mb), 0)
        : preparoDoInicio.tradutorNativo
          ? 0
          : pecasDoInicio.tradutores.reduce((s, m) => s + falta(m.id, m.mb), 0),
      limiteDeDownloadMb: perfilDoAparelho.confirmarDownloadAcimaDeMb,
      downloadJaConfirmado: downloadConfirmadoRef.current,
      /* A NUVEM DO SITE LIGADA (aparelho leve, `nuvemDoQuest.ts`) também é nuvem: a transcrição e a
         tradução vêm dela na mesma viagem, e nada é baixado antes de começar. Sem isto o intérprete no
         Quest pedia 224 MB (Whisper e os dois tradutores) e carregava tudo nos 3 núcleos do headset. */
      modoNuvem: getProviderMode() === 'cloud' || nuvemDoQuestAtiva(),
    });
  };
  /** O que a folha do início começa quando a pessoa confirma: a captura ou o intérprete. */
  const acaoDoInicioRef = useRef<'captura' | 'interprete' | 'virtual'>('captura');
  /** Começa AGORA — sempre de dentro de um toque (Iniciar, a folha, a ajuda do microfone). */
  const comecarCaptura = () => {
    if (acaoDoInicioRef.current === 'interprete') return abrirOInterprete();
    if (acaoDoInicioRef.current === 'virtual') return abrirConversaVirtual();
    sessaoDoInterpreteRef.current = false;
    interpreteVirtualRef.current = false;
    setVirtualAberta(false);
    if (!micEnabled && !systemEnabled) return handleStartOrResume(); // o aviso "Selecione ao menos uma fonte"
    setFalhaDoMic(null);
    // Dentro do gesto, antes de qualquer `await`: no iPhone, o áudio criado depois pode ficar mudo.
    if (micEnabled) abrirContextoDoClique();
    setAbrindoCaptura(true);
    handleStartOrResume();
  };
  /** O toque em Iniciar: começa já, ou abre a folha quando há o que decidir (nunca duas janelas). */
  const iniciarCaptura = (escolha?: EscolhaDoMic) => {
    if (abrindoCaptura) return;
    acaoDoInicioRef.current = 'captura';
    const passo = planoDoInicio(escolha ?? escolhaDoMic);
    if (passo.tipo === 'folha') {
      setFolhaDoInicio(passo);
      return;
    }
    comecarCaptura();
  };
  /**
   * "USAR O MICROFONE" no guia do navegador que não entrega o som da tela (correção E do diagnóstico do
   * Safari): dispensa o som do computador, liga o microfone e começa por ele. O contexto de áudio abre
   * aqui, dentro do toque (no iPhone o criado depois pode ficar mudo); o Iniciar vem no render seguinte,
   * quando `systemEnabled` e `micEnabled` já dizem "só o microfone".
   */
  const iniciarPeloMicrofoneRef = useRef(false);
  const usarMicrofoneNoLugarDaTela = () => {
    setGuiaDeAudio(null);
    setSomDaTelaDispensado(true);
    setMicEnabled(true);
    setCaptureScenario(cenarioDasFontes(true, false));
    if (isRecordingRef.current) return; // o microfone já segue gravando: só sai o som da tela
    abrirContextoDoClique();
    iniciarPeloMicrofoneRef.current = true;
  };
  useEffect(() => {
    if (!iniciarPeloMicrofoneRef.current || systemEnabled || !micEnabled) return;
    iniciarPeloMicrofoneRef.current = false;
    iniciarCaptura();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando as fontes viram "só o microfone"
  }, [systemEnabled, micEnabled]);
  /**
   * "LEGENDAR AGORA" (captura-com-menos-passos): para quem já legendou o som do computador, UM toque que
   * deixa só o som do computador (desliga o microfone, se estava ligado), usa as escolhas lembradas
   * (idiomas, motor já decidido, download já confirmado) e abre o seletor do navegador pré-arrumado.
   * O microfone desligado só vale no render seguinte, então o início espera por ele (mesmo padrão do
   * `usarMicrofoneNoLugarDaTela`); o gesto do toque segue valendo (a ativação dura ~5 s).
   */
  const legendarAgoraPendenteRef = useRef(false);
  const legendarAgora = () => {
    if (abrindoCaptura || isRecordingRef.current) return;
    if (tetoAtingido && !resumeId) return avisarTeto();
    void preaquecerRef.current();
    if (micEnabled) {
      legendarAgoraPendenteRef.current = true;
      marcarMicrofone(false);
      return;
    }
    iniciarCaptura();
  };
  useEffect(() => {
    if (!legendarAgoraPendenteRef.current || micEnabled) return;
    legendarAgoraPendenteRef.current = false;
    iniciarCaptura();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando o microfone vira "desligado"
  }, [micEnabled]);
  /** A ação do aviso da falha do início (DISP-04): tentar de novo é o mesmo toque do Iniciar. */
  const agirNaFalhaDoInicio = (acao: TipoDeAcao) => {
    setFalhaDoInicio(null);
    if (acao === 'recarregar') return window.location.reload();
    if (acao === 'baixar-de-novo' && isRecordingRef.current) return void prepareModels();
    iniciarCaptura();
  };
  const avisoDaFalhaDoInicio =
    falhaDoInicio && !isRecording ? (
      <AvisoDeFalha falha={falhaDoInicio} aoAgir={agirNaFalhaDoInicio} aoFechar={() => setFalhaDoInicio(null)} />
    ) : null;
  /* O MODO INTÉRPRETE: a sessão começa sem abrir nada (o microfone abre no toque de um lado, dentro
     da tela) e só com o microfone — o som do computador não entra. O relógio liga já: não há fonte
     que avise a abertura antes do primeiro toque. */
  const abrirOInterprete = () => {
    acaoDoInicioRef.current = 'captura';
    sessaoDoInterpreteRef.current = true;
    interpreteVirtualRef.current = false;
    setVirtualAberta(false);
    setFalhaDoMic(null);
    if (!micEnabled) marcarMicrofone(true);
    /* O cenário já, e não no efeito do próximo render: o tradutor abaixo prepara os DOIS sentidos
       enquanto as duas pessoas se ajeitam, e não na primeira frase do outro lado. */
    captureScenarioRef.current = 'interprete';
    prepararTradutorDaFala();
    setInterpreteAberto(true);
    handleStartOrResume();
    if (isRecordingRef.current) setIsRecording(true);
  };
  /** O par do intérprete: dois idiomas diferentes, ou o da outra pessoa em "Detectar" (o automático o
      descobre na primeira fala dela). */
  const interpretePossivel = detectarOutro || !mesmoIdioma;
  /** A entrada pelo menu Intérprete: a mesma folha do início, se houver o que decidir. */
  const entrarNoInterprete = () => {
    if (abrindoCaptura || isRecordingRef.current || !interpretePossivel) return;
    if (tetoAtingido && !resumeId) return avisarTeto();
    acaoDoInicioRef.current = 'interprete';
    const passo = planoDoInicio(escolhaDoMic, { micEnabled: true, systemEnabled: false }, true);
    if (passo.tipo === 'folha') {
      setFolhaDoInicio(passo);
      return;
    }
    abrirOInterprete();
  };
  /**
   * A CONVERSA VIRTUAL: começa de dentro do toque (o seletor da aba ou tela com áudio exige o gesto). As
   * duas fontes abrem juntas (`soNoToque` falso): o áudio do computador sempre, e o microfone só de fone.
   */
  const abrirConversaVirtual = () => {
    acaoDoInicioRef.current = 'captura';
    sessaoDoInterpreteRef.current = true;
    interpreteVirtualRef.current = true;
    setVirtualAberta(true);
    setFalhaDoMic(null);
    if (virtualComMicRef.current) {
      if (!micEnabled) marcarMicrofone(true);
      abrirContextoDoClique();
    } else if (micEnabled) {
      marcarMicrofone(false);
    }
    captureScenarioRef.current = 'interprete';
    prepararTradutorDaFala();
    setInterpreteAberto(true);
    handleStartOrResume();
    if (isRecordingRef.current) setIsRecording(true);
  };
  /** A entrada da conversa virtual (já com o aviso aceito na folha dela): a mesma folha do início, se houver o que decidir. */
  const entrarNaConversaVirtual = ({ comMicrofone, saida }: { comMicrofone: boolean; saida?: string }) => {
    if (abrindoCaptura || isRecordingRef.current || !interpretePossivel) return;
    if (tetoAtingido && !resumeId) return avisarTeto();
    virtualComMicRef.current = comMicrofone;
    setSaidaDaChamada(saidaParaChamadaLigada() ? (saida ?? '') : '');
    acaoDoInicioRef.current = 'virtual';
    const passo = planoDoInicio(escolhaDoMic, { micEnabled: comMicrofone, systemEnabled: true }, true);
    if (passo.tipo === 'folha') {
      setFolhaDoInicio(passo);
      return;
    }
    abrirConversaVirtual();
  };
  const micLigadoRef = useRef(micEnabled);
  micLigadoRef.current = micEnabled;
  /** Sair da tela: o Encerrar de sempre (salvar ou descartar), ou nada, se ninguém falou. */
  const sairDoInterprete = () => {
    setInterpreteAberto(false);
    handleStopRecording();
  };
  /**
   * CORRIGIR UMA FALA do intérprete (Intérprete v3): o texto novo substitui o reconhecido e a tradução é
   * refeita na direção de quem falou. A tradução de uma correção não é lida em voz alta (o aviso do final
   * já foi dado uma vez por fala), e o número do pedido deixa só a última correção valer.
   */
  const corrigirFalaDoInterprete = (id: string, texto: string, direcao: { de: string; para: string }) => {
    const limpo = texto.trim();
    if (!limpo) return;
    setSpeechSegments((prev) =>
      prev.map((seg) =>
        seg.id === id ? { ...seg, originalText: limpo, translatedText: '…', traducaoPendente: undefined } : seg,
      ),
    );
    void translateSegment(id, limpo, direcao.de, direcao.para, { falada: true, pedida: true });
  };
  /** "Continuar gravando" do Encerrar: numa sessão do intérprete, a tela volta. */
  const continuarGravando = () => {
    handleCancelStop();
    if (sessaoDoInterpreteRef.current) setInterpreteAberto(true);
  };
  /** A ajuda do microfone: tentar de novo e, quando o Rápido falhou, trocar para o Privado num toque. */
  const tentarMicrofoneDeNovo = (privado: boolean) => {
    setFalhaDoMic(null);
    if (privado) trocarEscolhaDoMic('privado');
    /* No intérprete o microfone só abre no toque de um lado: a ajuda fecha e a pessoa toca de novo. */
    if (interpreteAberto) return;
    if (isRecordingRef.current) {
      // Outra fonte segue aberta (a aba): só o microfone recomeça.
      abrirContextoDoClique();
      setMicAbrindo(true);
      void startMic().finally(() => setMicAbrindo(false));
      return;
    }
    iniciarCaptura(privado ? 'privado' : undefined);
  };
  /* O BIPE DO ANDROID (`webSpeechBipaAoReligar`): quem já escolheu o Rápido ouve o sistema apitar a
     cada frase. O aviso diz de onde vem o som e troca para o Privado num toque — o reconhecedor do
     navegador para, e o nosso modelo abre o microfone uma vez só, na mesma sessão. */
  const trocarParaPrivadoSemBipe = () => {
    setDispensouBipe(true);
    try {
      webSpeechRef.current?.stop();
    } catch {
      /* já parado */
    }
    webSpeechRef.current = null;
    webSpeechPartialIdRef.current = null;
    tentarMicrofoneDeNovo(true);
  };
  const avisoDoBipe = isRecording &&
    micEnabled &&
    micEngine === 'browser' &&
    escolhaDoMic === 'rapido' &&
    !dispensouBipe &&
    webSpeechBipaAoReligar() && (
      <div className="aviso-info" role="status" data-testid="aviso-do-bipe">
        <Info aria-hidden />
        <span style={{ flex: 1 }}>
          {t(
            'O bipe vem do Android: ele religa o reconhecimento a cada frase. No modo Privado, o microfone abre uma vez só.',
          )}
        </span>
        <button type="button" className="btn btn-outline" onClick={trocarParaPrivadoSemBipe}>
          {t('Trocar para Privado')}
        </button>
        <button
          type="button"
          className="btn btn-outline"
          aria-label={t('Fechar aviso')}
          onClick={() => setDispensouBipe(true)}
        >
          <X aria-hidden />
        </button>
      </div>
    );
  /** "Permita o microfone" logo antes do pedido do navegador (e enquanto ele está na tela). */
  const pedindoPermissao =
    micEnabled && (abrindoCaptura || micAbrindo) && preparoDoInicio.permissao !== 'granted' && !falhaDoMic;
  const avisoDePermissao = pedindoPermissao && (
    <p className="aviso-info" role="status" data-testid="aviso-permita-o-microfone">
      <Mic aria-hidden />
      <span>
        <strong>{t('Permita o microfone.')}</strong>{' '}
        {t('Quando o navegador perguntar, toque em Permitir. A legenda começa assim que o microfone abrir.')}
      </span>
    </p>
  );

  /* ═══════════════ O APARELHO ═══════════════
     A tela é a mesma em todo aparelho (`CapturaDoPrototipo`); o que o celular e o headset mudam é
     limite de aparelho: tela acesa, voz de leitura, áudio real da fala, a conversa virtual. */
  const noCelular = perfilDoAparelho.tipo.startsWith('celular');
  const noQuest = perfilDoAparelho.tipo === 'quest';
  const capturaEnxuta = noCelular || noQuest;
  /** Sem voz que toque no aparelho (o Quest: a API existe, sem voz nenhuma). Com a nuvem ligada, a voz
      do site lê a tradução nos idiomas que tem (`vozDoQuest.ts`); o resto fica em texto. */
  const semVozDeLeitura = !recursosDoAparelho(perfilDoAparelho).vozDeLeitura;
  const [escalaDaLegenda, setEscalaDaLegenda] = useState(lerEscalaDaLegenda);
  /* "OUVIR" NO QUEST é o áudio REAL da fala (o headset não tem voz de leitura): o pipeline guarda o
     trecho de cada fala enquanto a tela nova está em uso, e uma captura nova começa sem os da anterior. */
  useEffect(() => {
    ligarAudioDasFalas(noQuest);
    return () => ligarAudioDasFalas(false);
  }, [noQuest]);
  const semFalasNaTela = speechSegments.length === 0;
  useEffect(() => {
    if (isRecording && semFalasNaTela) limparAudioDasFalas();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na virada para "gravando"
  }, [isRecording]);
  const [telaAcesaLigada, setTelaAcesaLigada] = usePreferenciaDeTelaAcesa();
  useTelaAcesa(noCelular && isRecording && telaAcesaLigada);
  useEffect(() => {
    if (!noCelular) return;
    document.body.classList.toggle('captura-ao-vivo', isRecording);
    return () => document.body.classList.remove('captura-ao-vivo');
  }, [noCelular, isRecording]);

  const tocarFala = useFuncaoEstavel(
    (segment: { id: string; originalText: string; translatedText: string }, lang: string) => {
      setFalaTocada({
        id: segment.id,
        texto: segment.originalText,
        traducao: segment.translatedText,
        lang,
        langDaTraducao: toBcp47(destinoDaFala(lang)) || destinoDaFala(lang),
      });
    },
  );
  /* A TRADUÇÃO NUANCE NAS FOLHAS (Fase D). O destino de uma fala é o "outro" idioma do par — o seu,
     quando ela é do idioma que você estuda (a mesma regra do fichamento, `palavraDaFala.ts`). O
     convite ao Premium é promocional: o perfil protegido não o recebe (vê o cadeado e o texto). A
     tela só PINTA pelo entitlement; quem decide é o servidor, pelo mesmo campo. */
  const destinoDaFala = (lang: string): string => {
    const { mine, studying } = langConfigRef.current;
    return baseLang(lang) === baseLang(mine) ? studying : mine;
  };
  /* O ASSISTENTE AO VIVO (Fases C2 e C3): UMA instância para a captura inteira — a legenda da página, o Intérprete e
     a janela flutuante desenham a mesma. Uma chamada por linha, não importa quantas vistas a mostrem; um glossário.
     As falas dele: as últimas da sessão (mais que as 24 da janela, para a legenda da página que se relê), com o lado
     de quem falou — no Intérprete, a metade que é da pessoa (os lados trocados contam) é "você". */
  const trocadosNoInterprete = useSyncExternalStore(
    aoMudarEstadoDaTela,
    () => estadoDaTela().trocados,
    () => false,
  );
  /* "PRATICAR A CONVERSA" (o Intérprete): a metade da pessoa fala o idioma que ela aprende, e a fala dela ganha a
     correção gentil (a prática da vez vale como o opt-in). Desligada de fábrica e a cada visita (`EstadoDaTela`). */
  const praticarNoInterprete = useSyncExternalStore(
    aoMudarEstadoDaTela,
    () => !!estadoDaTela().praticar,
    () => false,
  );
  const possivelPratica = praticaPossivel({ meu: sourceLang, outro: outroDoInterprete, aprende: targetLang });
  const praticando = interpreteAberto && praticarNoInterprete && possivelPratica === 'ok';
  const falasDoAssistenteAntes = useRef(new Map<string, FalaDoAssistente>());
  /* O lado de cada fala QUANDO ELA CHEGOU (trocar os lados depois não reescreve o passado). */
  const ladosDasFalas = useRef(new Map<string, FalaDoAssistente['lado']>());
  /* Só com o microfone, fora do Intérprete, ele ouve a TV: a fala é incerta (nunca vai à correção). No Intérprete, a
     fala do microfone sem metade espera a metade. */
  const { soMicrofone, noInterprete } = contextoDasFalas(captureScenario, interpreteAberto);
  const falasDoAssistente: FalaDoAssistente[] = useMemo(
    () =>
      estabilizarFalas(
        falasDoAssistenteAntes.current,
        falasParaOAssistente(speechSegments, {
          trocados: trocadosNoInterprete,
          /* O idioma da METADE da pessoa (para a fala que chega sem idioma): praticando, o que ela aprende. */
          idiomaDaPessoa: praticando ? targetLang : sourceLang,
          idiomaDoOutro: outroDoInterprete,
          soMicrofone,
          noInterprete,
          ladosVistos: ladosDasFalas.current,
        }),
      ),
    [
      speechSegments,
      trocadosNoInterprete,
      sourceLang,
      targetLang,
      praticando,
      outroDoInterprete,
      soMicrofone,
      noInterprete,
    ],
  );
  const [vistaDaJanela, setVistaDaJanela] = useState<VistaDaJanela>(JANELA_FECHADA);
  const paginaVisivel = usePaginaVisivel();
  const assistente = useAssistenteAoVivo({
    aberta: vistaDaJanela.aberta,
    pausado: vistaDaJanela.pausado,
    soLeitura: vistaDaJanela.soLeitura,
    pagina: {
      aberta: paginaMostraOAssistente({
        visivel: paginaVisivel,
        entrada,
        interpreteAberto,
        virtualAberta,
        focoCheio: isFocusMode,
        comLegenda: isRecording || speechSegments.length > 0,
      }),
    },
    falas: falasDoAssistente,
    langDaPessoa: sourceLang || 'pt',
    langQueAprende: targetLang,
    semente: geracaoDasFalas,
    praticando,
    /* O mesmo idioma padrão da legenda da página: a fala sem `lang` ganha as marcas de nível do idioma certo. */
    idiomaPadrao: captureScenario === 'mic' ? sourceLang : targetLang,
  });
  const doAssistente = assistente.pagina;
  /* A prática na tela: só com a flag do assistente (sem ela, nada dele aparece) e com um idioma a praticar. No Grátis e no
     perfil protegido ela aparece também, com a nota honesta de que a dica da fala não está na conta (sem oferta). */
  const flagDoAssistente = useFlag(FLAG_ASSISTENTE_AO_VIVO);
  const nuvemConsentida = useConsentimentoDeNuvem();
  const praticaDoInterprete: PraticaNaConversa | undefined =
    flagDoAssistente && possivelPratica !== 'sem_idioma'
      ? {
          idioma: targetLang,
          ligada: praticarNoInterprete,
          possivel: possivelPratica,
          correcao: correcaoNaPratica(doAssistente.recursos, nuvemConsentida.consentiu),
          aoMudar: (ligada) => mudarEstadoDaTela({ praticar: ligada }),
          aoAutorizar: () => void nuvemConsentida.autorizar(),
        }
      : undefined;
  /** "Como respondo?" cabe nesta fala: não é da própria pessoa (é de "eles", ou de lado incerto: a TV no microfone). */
  const podeResponderA = (id: string) => {
    if (!doAssistente.recursos.comoRespondo) return false;
    const f = falasDoAssistente.find((x) => x.id === id);
    return !!f && !f.parcial && f.lado !== 'voce';
  };
  const realceDe = (m: MarcaNaLinha): RealceDaPalavra => ({
    tipo: m.tipo,
    rotulo: rotuloDaMarca(m),
    sentido: m.sentido,
  });
  /* Tocou numa palavra marcada na legenda da página: o cartão da palavra abre direto, com o destaque (e "Voltar à
     frase" leva à folha da frase). */
  const tocarMarcaDaLegenda = useFuncaoEstavel((fala: SpeechSegment, m: MarcaNaLinha, lang: string) => {
    tocarFala(fala, lang);
    setPalavraTocada({
      palavra: m.texto,
      frase: fala.originalText,
      lang,
      daFrase: {
        id: fala.id,
        texto: fala.originalText,
        traducao: fala.translatedText,
        lang,
        langDaTraducao: toBcp47(destinoDaFala(lang)) || destinoDaFala(lang),
      },
      realce: realceDe(m),
    });
  });
  /* A fala do "Como respondo?" aberto na página: a legenda longa segura o bloco dela (o foco volta para ela). */
  const falaDoComoRespondo = doAssistente.comoRespondo.estado !== 'fechado' ? doAssistente.comoRespondo.falaId : null;
  const legendaDoAssistente = useMemo(
    () => ({
      marcas: doAssistente.marcas,
      correcoes: doAssistente.correcoes,
      aoTocarMarca: tocarMarcaDaLegenda,
      falaFixa: falaDoComoRespondo,
    }),
    [doAssistente.marcas, doAssistente.correcoes, tocarMarcaDaLegenda, falaDoComoRespondo],
  );
  /* O AVATAR DO MODO LEGENDAR (flag `avatar_3d`): presença ouvindo/traduzindo/falando; sem a flag, `undefined`. */
  const ultimaFala = speechSegments[speechSegments.length - 1];
  const avatarDaLegenda = useAvatarDaLegenda({
    gravando: isRecording && !noQuest,
    pausado,
    pensando:
      !!ultimaFala && !ultimaFala.isPartial && (ultimaFala.translatedText === '…' || !!ultimaFala.traducaoPendente),
    interpreteAberto,
    aoEscolherMeuAvatar: onChangeView ? () => abrirMeuAvatar(onChangeView) : undefined,
  });
  /* A LEGENDA FLUTUANTE (PiP inteligente): um botão, Alt+L, e a melhor janela deste navegador. Com a v2 ("Modo estudo",
     flag `legenda_flutuante_v2`), também no celular, no tablet estreito e no Quest, dentro do app. */
  const cenaViva = useFlag(FLAG_CENA_VIVA);
  const legendaV2 = useFlag(FLAG_LEGENDA_FLUTUANTE_V2) || cenaViva;
  /* A SUA VEZ (`MinhaVez`): o que a pessoa fala no idioma dela vira a frase para dizer, separada da legenda dos outros. */
  const minhaLang = langConfigRef.current.mine;
  const langDaConversa = toBcp47(destinoDaFala(minhaLang)) || destinoDaFala(minhaLang);
  const comJeitos = assistente.recursos.nuvem;
  const configDaMinhaVez = useMemo(
    () => ({ langDaPessoa: minhaLang, langDaConversa, comJeitos, aoOuvir: ouvirNaLegenda }),
    [minhaLang, langDaConversa, comJeitos, ouvirNaLegenda],
  );
  const comOndaDoSinal = useFlag(FLAG_VISUAL_SINAL);
  const vezNaPagina = useVezNaPagina(
    legendasAoVivo,
    systemEnabled,
    minhaLang,
    comOndaDoSinal && !noQuest && !interpreteAberto,
  );
  const falasDosOutros = useMemo(
    () => (vezNaPagina.id ? speechSegments.filter((f) => f.id !== vezNaPagina.id) : speechSegments),
    [speechSegments, vezNaPagina.id],
  );
  const flutuante = useJanelaFlutuante({
    ativo: !noQuest || legendaV2,
    v2: legendaV2,
    viva: cenaViva ? { config: configDaMinhaVez, vozesSeparadas: systemEnabled } : undefined,
    quest: noQuest,
    celular: perfilDoAparelho.tipo.startsWith('celular'),
    gravando: isRecording,
    nivelRef: currentLevelRef,
    falas: legendasAoVivo,
    contexto: () => ({
      interprete: interpreteAberto,
      cenario: captureScenario,
      superficie: superficieCompartilhada(),
    }),
    aprendidas,
    etiquetador,
    aoRevelarTraducao: revelarNaConversa,
    aoConsultarPalavra: consultarNaLegenda,
    aoOuvir: ouvirNaLegenda,
    aoSalvarPalavra: salvarNaLegenda,
    idiomaDaTraducao: (lang) => (lang ? toBcp47(destinoDaFala(lang)) || destinoDaFala(lang) : undefined),
    assistente,
    aoMudarVistaDoAssistente: setVistaDaJanela,
  });
  /* O botão "Janela flutuante" do Intérprete: o MESMO `alternar` do Alt+L, só onde o navegador abre uma janela de verdade
     (Document PiP ou PiP de vídeo); onde só há o painel dentro da página, nada de botão. */
  const janelaDoInterprete =
    !noQuest && flutuante.caminho !== 'painel'
      ? { aberta: flutuante.aberta, aoAlternar: flutuante.alternar, dica: flutuante.dica }
      : undefined;
  /* O ÍNDICE DE PALAVRAS VISTAS é renovado quando a janela flutuante abre e uma vez quando a captura termina — nunca a
     cada fala (`pedirVistas`). */
  const idiomaDasLinhas = captureScenario === 'mic' ? sourceLang : targetLang;
  const flutuanteAberta = flutuante.aberta;
  const gravavaParaAsVistas = useRef(isRecording);
  useEffect(() => {
    if (flutuanteAberta && baseLang(idiomaDasLinhas) !== baseLang(sourceLang)) renovarVistas([idiomaDasLinhas]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando a janela abre
  }, [flutuanteAberta]);
  useEffect(() => {
    const terminou = gravavaParaAsVistas.current && !isRecording;
    gravavaParaAsVistas.current = isRecording;
    if (terminou && baseLang(idiomaDasLinhas) !== baseLang(sourceLang)) renovarVistas([idiomaDasLinhas]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando a captura termina
  }, [isRecording]);
  /* "Abrir ao começar a legendar" (Ajustes da captura). A janela por cima de tudo só abre com um gesto
     ainda valendo (o navegador exige): sem ele (o seletor da tela demorou), o aviso traz o botão. O
     painel da página não precisa de gesto, e onde não dá para saber do gesto, tenta-se direto. */
  const [abrirAoComecar, setAbrirAoComecar] = useState(lerAbrirAoComecar);
  const estavaGravando = useRef(false);
  useEffect(() => {
    const comecou = isRecording && !estavaGravando.current;
    estavaGravando.current = isRecording;
    if (!comecou || !abrirAoComecar || flutuante.aberta || noQuest) return;
    const oferecer = () =>
      toast.info(t('A captura começou.'), {
        action: { label: t('Abrir a legenda flutuante'), onClick: () => flutuante.abrir() },
      });
    const ativacao = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
    if (flutuante.caminho === 'painel' || !ativacao || ativacao.isActive)
      flutuante.abrir({ silencioso: true, aoFalhar: oferecer });
    else oferecer();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na virada para "gravando"
  }, [isRecording]);
  const conhecerOPremium = perfilProtegido()
    ? undefined
    : () => {
        fecharFolhasDoCelular();
        onChangeView?.('planos');
      };
  /* O MODO AUTOMÁTICO DO INTÉRPRETE NESTA CONTA (decisão do dono, 30/09: só no Premium). Quem o tem
     começa nele; quem não tem vê o botão com cadeado — menos no site sem servidor (não há plano a
     assinar) e no perfil protegido (só o que é funcional, nada de oferta). */
  /* A CONVERSA VIRTUAL NESTA CONTA (`conversaVirtual`; legenda livre para quem tem conta, convidado fora). */
  const virtualNoPlano = !!getEntitlements().conversaVirtual;
  const automaticoDoInterprete: AutomaticoNoPlano = getEntitlements().interpreteAutomatico
    ? 'disponivel'
    : edicaoEstatica() || perfilProtegido()
      ? 'oculto'
      : 'premium';
  /* ESCOLHER UMA FORMA troca a tradução da fala na conversa (e na folha aberta). A fala já gravada num
     lote da captura longa não é reescrita no banco: a sessão salva no fim leva a tradução da tela. */
  const trocarTraducaoDaFala = (id: string, traducao: string) => {
    setSpeechSegments((prev) => prev.map((seg) => (seg.id === id ? { ...seg, translatedText: traducao } : seg)));
    setFalaTocada((f) => (f && f.id === id ? { ...f, traducao } : f));
  };
  const nuanceDaFrase = (fala: FalaTocada): NuanceNaFolhaDaFrase => {
    const i = speechSegments.findIndex((seg) => seg.id === fala.id);
    const contexto = speechSegments
      .slice(Math.max(0, i - 3), Math.max(0, i))
      .filter((seg) => !seg.isPartial && seg.originalText)
      .map((seg) => seg.originalText);
    return {
      disponivel: getEntitlements().traducaoNuance,
      destino: destinoDaFala(fala.lang),
      contexto,
      falada: speechSegments[i]?.source === 'mic',
      aoConhecer: conhecerOPremium,
      aoEscolher: (traducao) => trocarTraducaoDaFala(fala.id, traducao),
    };
  };
  /** A prática vai abrir o microfone: a captura fica muda até a folha fechar. */
  const praticarNoCelular = () => {
    if (!isRecordingRef.current || !micEnabled || mutouParaPraticarRef.current) return;
    mutouParaPraticarRef.current = true;
    alternarMicrofone(false);
  };
  const fecharFolhasDoCelular = () => {
    setFalaTocada(null);
    setPalavraTocada(null);
    if (mutouParaPraticarRef.current) {
      mutouParaPraticarRef.current = false;
      if (isRecordingRef.current) alternarMicrofone(true);
    }
  };
  const ehNovaNoCelular = (lang: string) => (palavra: string) =>
    !!conhecidas && baseLang(lang) === baseLang(conhecidas.idioma) && !conhecidas.conhece(palavra);

  const bipaNoCelular = webSpeechBipaAoReligar();
  const privadoDoCelular = {
    privado: true,
    rotulo: bipaNoCelular ? t('Privado · sem bipe') : t('Privado'),
    sub: t('nada sai do celular'),
  };
  const modoDoMic: { privado: boolean; rotulo: string; sub: string } | null =
    !micEnabled || !webSpeechSupported || micEngine === 'whisper' || getActiveProfile().id === 'local-private'
      ? privadoDoCelular
      : escolhaDoMic === 'rapido'
        ? {
            privado: false,
            rotulo: t('Rápido'),
            sub: bipaNoCelular ? t('o Android apita a cada frase') : t('reconhecimento do navegador'),
          }
        : escolhaDoMic === 'privado'
          ? privadoDoCelular
          : null;
  const podeTrocarModo =
    micEnabled &&
    webSpeechSupported &&
    micEngine === 'browser' &&
    rapidoDoMicPermitido() &&
    getActiveProfile().id !== 'local-private';

  const siglaDoLado = (auto: boolean, code: string) => (auto ? t('Auto') : baseLang(code).toUpperCase());

  /* O RESUMO AO ENCERRAR NO QUEST: a sessão salva vira três números e uma faixa de saídas, no lugar de
     abrir a Análise. Os números por motor vêm do medidor da captura (`capMetrics`), que só zera no
     próximo início. */
  const resumoNoQuest = (() => {
    if (!noQuest || isRecording || !sessaoSalva || speechSegments.length === 0) return null;
    const porMotor = capMetrics.summary().porMotor;
    const naNuvem = porMotor[MOTOR_DA_NUVEM]?.falas ?? 0;
    const total = Object.values(porMotor).reduce((s, m) => s + m.falas, 0);
    return (
      <Suspense fallback={null}>
        <ResumoDaSessaoNoQuest
          minutos={Math.max(1, Math.round(timer / 60))}
          falas={speechSegments.length}
          palavras={sessaoSalva.palavras}
          falasNaNuvem={naNuvem}
          falasNoAparelho={Math.max(0, total - naNuvem)}
          ditas={speechSegments
            .filter((s) => !s.isPartial && s.originalText.trim())
            .map((s) => ({
              id: s.id,
              original: s.originalText,
              traducao: s.traducaoSobDemanda || s.traducaoPendente ? '' : s.translatedText,
              minha: s.source === 'mic',
            }))}
          semConta={estaAnonimo()}
          aoRevisar={() => onChangeView?.('study', { id: sessaoSalva.id })}
          aoJogar={() => onChangeView?.('play', { id: sessaoSalva.id })}
          aoAbrir={() => onChangeView?.('analysis', { id: sessaoSalva.id })}
          aoNovaCaptura={() => {
            setSessaoSalva(null);
            setSpeechSegments([]);
            setTimer(0);
          }}
        />
      </Suspense>
    );
  })();

  /* ═══════════════ CAPTURAR (o protótipo de polimento, itens D6–D18) ═══════════════
     A mesma captura (o mesmo `iniciarCaptura`, o mesmo `handleStopRecording`, as mesmas falas), na
     marcação do protótipo: tela pronta, legenda ao vivo, folha da frase e folha da palavra. */
  const alternarFlutuante = () => flutuante.alternar();
  /* PAUSAR E RETOMAR (`pausarOuRetomar()` de `enxuto.js:125-139`): a pausa de verdade das fontes, a mesma
     que o Encerrar já usava (`pausarFontes`/`retomarFontes`, `salvarSessao.ts`). */
  const alternarPausa = () => {
    if (pausado) {
      if (retomarCaptura()) toast.info(t('Captura retomada.'));
    } else if (pausarCaptura()) {
      toast.info(t('Captura pausada: nada está sendo ouvido. O que já foi legendado continua na tela.'));
    }
    sentir('aba');
  };
  /* "Guardada" = está no caderno, em QUALQUER estado (a nova também), ou acabou de ser fichada. A chave é a do núcleo. */
  const palavraGuardada = (palavra: string) => {
    const lang = palavraTocada?.lang ?? falaTocada?.lang;
    const k = chaveAtiva(palavra, lang);
    return estaNoCaderno(caderno, palavra, lang) || addedWords.some((w) => chaveAtiva(w, lang) === k);
  };
  const parPorExtenso = `${parResumido.auto ? t('Detectar') : langLabel(parResumido.de)} → ${langLabel(parResumido.para)}`;
  /* O SELO DA FALA: o previsto da política até a primeira fala; depois, o motor que atendeu a última
     fala final (`seloDaFala.ts`). Uma leitura só, para a marca da tela e para a janela do modelo. */
  const seloDaCaptura = seloDaFala(
    rotaPrevista,
    motorDaUltimaFala(speechSegments, {
      sistemaNoNavegador,
      micNoNavegador: micEngine === 'browser' && webSpeechSupported,
    }),
    { nuvemPorChavePropria: getProviderMode() === 'cloud' },
  );
  /* O PRIMEIRO DOWNLOAD HONESTO (carga-rapida-no-celular, 4.1 a 4.3): o tamanho do tradutor para a barra "na
     fila", e as saídas da rede lenta (o modelo menor, se o da rota não é o menor; adiar o tradutor que baixa junto). */
  const estadoDoPreparo: ModelPrepState | null = modelPrep
    ? {
        ...modelPrep,
        mbTradutor: modelPrep.mbTradutor ?? pecasDoInicio.tradutores.reduce((soma, m) => soma + m.mb, 0),
      }
    : null;
  const saidasDaRedeLenta = {
    aoModeloMenor: /tiny/i.test(pecasDoInicio.stt) ? undefined : () => void usarModeloMenor(),
    aoSoTranscricao: adiarTradutor,
  };
  /* NO DESENHO DO SINAL (flag `visual_sinal`) a tela é a do protótipo "Frasy Sinal" (`AoVivoSinal`): as mesmas propriedades, e
     mais o que ela mostra a mais (a palavra da vez, as que acabaram de sair e as ideias de resposta). */
  const TelaDaCaptura = (comOndaDoSinal && !noQuest ? AoVivoSinal : CapturaDoPrototipo) as typeof CapturaDoPrototipo;
  const daPalavraDaCaptura = {
    falas: speechSegments,
    idioma: captureScenario === 'mic' ? sourceLang : idiomaObservado || targetLang,
    nativo: langConfigRef.current.mine,
    guardada: (palavra: string, lang: string) =>
      estaNoCaderno(caderno, palavra, lang) ||
      addedWords.some((w) => chaveAtiva(w, lang) === chaveAtiva(palavra, lang)),
    aoGuardar: (p: PalavraDaCaptura) =>
      void salvarNaLegenda({ palavra: p.palavra, frase: p.frase, lang: p.lang, traducao: p.traducao }),
  };
  const ultimaDaOutraPessoa = [...speechSegments].reverse().find((f) => !f.isPartial && podeResponderA(f.id));
  const doSinal = {
    ...daPalavraDaCaptura,
    aoOuvirPalavra: (p: PalavraDaCaptura) => ouvirNaLegenda(p.palavra, p.lang, false),
    comSomDoComputador: systemEnabled,
    aoConversar: () => onChangeView?.('interprete'),
    retomando: resumeId
      ? {
          titulo: customSessionTitle || (recordings ?? []).find((r) => r.id === resumeId)?.title || t('sessão'),
          aoSair: handleExitResume,
        }
      : undefined,
    aoIdeias: ultimaDaOutraPessoa ? () => doAssistente.pedirComoRespondo(ultimaDaOutraPessoa.id) : undefined,
  };
  const fimNoSinal = comOndaDoSinal && !noQuest && !isRecording && sessaoSalva && speechSegments.length > 0 && (
    <FimDaCapturaSinal
      {...daPalavraDaCaptura}
      tempo={formatTime(timer)}
      quantasFalas={speechSegments.length}
      aoRevisar={() => onChangeView?.('study', { id: sessaoSalva.id })}
      aoJogar={() => onChangeView?.('play', { id: sessaoSalva.id })}
      aoAbrir={() => onChangeView?.('analysis', { id: sessaoSalva.id })}
      aoNova={() => {
        setSessaoSalva(null);
        setSpeechSegments([]);
        setTimer(0);
      }}
    />
  );
  const telaDoPrototipo = (resumoNoQuest ?? fimNoSinal) || (
    <>
      <TelaDaCaptura
        {...(comOndaDoSinal && !noQuest ? doSinal : {})}
        gravando={isRecording}
        temFalas={speechSegments.length > 0}
        abrindo={abrindoCaptura}
        tempo={formatTime(timer)}
        par={parPorExtenso}
        parCurto={`${siglaDoLado(parResumido.auto, parResumido.de)} → ${siglaDoLado(false, parResumido.para)}`}
        modelo={
          transcricaoNoNavegador
            ? t('Reconhecimento do navegador')
            : mbDoModelo
              ? t('Modelo local · {mb} MB', { mb: mbDoModelo })
              : t('Modelo local')
        }
        micLigado={micEnabled}
        micAbrindo={micAbrindo}
        aoAlternarMic={alternarMicrofone}
        podeIniciar={micEnabled || systemEnabled}
        aoIniciar={() => (tetoAtingido && !resumeId ? avisarTeto() : iniciarCaptura())}
        aoParar={handleStopRecording}
        aoAbrirIdiomas={() => setIdiomasAbertos(true)}
        aoAbrirModelo={() => setModeloAberto(true)}
        aoAbrirAjustes={() => (noQuest ? setOpcoesAbertas(true) : setShowConfigPanel(true))}
        aoAbrirAjuda={() => setShowGuide(true)}
        aoFlutuante={noQuest && !legendaV2 ? undefined : alternarFlutuante}
        flutuante={{ aberta: flutuante.aberta, dica: flutuante.dica, fica: legendaV2 }}
        intencao={{ entrou: aquecimento.ponteiroEntrou, saiu: aquecimento.ponteiroSaiu }}
        legendarAgora={
          podeLegendarAgora({
            capturaDoSistema: systemEnabled,
            gravando: isRecording,
            abrindo: abrindoCaptura,
            jaLegendou: jaLegendouOSistema(),
          })
            ? legendarAgora
            : undefined
        }
        letra={{
          menor: () => setEscalaDaLegenda((e) => mudarEscalaDaLegenda(e, -1)),
          maior: () => setEscalaDaLegenda((e) => mudarEscalaDaLegenda(e, 1)),
          noMinimo: escalaDaLegenda <= ESCALAS_DA_LEGENDA[0],
          noMaximo: escalaDaLegenda >= ESCALAS_DA_LEGENDA[ESCALAS_DA_LEGENDA.length - 1],
        }}
        noQuest={noQuest}
        preparo={mioloDoPreparo(estadoDoPreparo)}
        avatar={noQuest ? undefined : avatarDaLegenda}
        pausa={telasEnxutas() ? { pausada: pausado, aoAlternar: alternarPausa } : undefined}
        /* O NÍVEL DE SERVIÇO (`captura/niveis/`): escolher um nível grava a preferência que já existia
           ("Qualidade da transcrição"), como o seletor dos Ajustes da captura. */
        niveis={{
          selo: seloDaCaptura,
          qualidade: sttQuality,
          aoEscolherQualidade: (q) => {
            qualidadeTocadaRef.current = true;
            setSttQuality(q);
            setSttQualityMirror(q);
            void patchUiSettings({ sttQuality: q });
          },
          tipoDoAparelho: perfilDoAparelho.tipo,
          /* O painel de processamento (o selo compacto do topo): quem transcreve e quem traduz, pelos
             nomes da tela "Modelos no aparelho", e a porta para ela (fora da gravação, como no diálogo
             do modelo). */
          processamento: {
            transcricao: linhaDaTranscricao({
              selo: seloDaCaptura,
              idDoModelo: modelosDaCaptura.find((m) => m.transcricao)?.id,
              noNavegador: transcricaoNoNavegador,
            }),
            traducao: linhaDaTraducao({
              nativo: preparoDoInicio.tradutorNativo,
              naNuvem: (getEntitlements().managedCloudLlm || creditosAbremANuvem()) && consentiuNuvemNaFala(),
              ids: modelosDaCaptura.filter((m) => !m.transcricao).map((m) => m.id),
            }),
            aoVerModelosNoAparelho:
              onChangeView && !isRecording ? () => onChangeView('settings', { aba: 'contas' }) : undefined,
          },
          aoVerPlanos: (plano) => {
            if (plano === 'premium') pedirDestaqueEmPlanos({ plano: 'premium' });
            onChangeView?.('planos');
          },
        }}
        avisos={
          <>
            {comOndaDoSinal && !noQuest ? (
              <AvisoDeNuvemDoSinal pronta={!isRecording && speechSegments.length === 0} />
            ) : (
              <AvisoDeNuvemSemConsentimento />
            )}
            {estadoDaExtensao && !isRecording && <AvisoDaExtensao estado={estadoDaExtensao} />}
            {nuvemDoQuestExiste() && <NuvemDoQuest gravando={isRecording} aoVivo={noQuest} />}
            {faixaDaNuvemDeAlivio}
            {/* "Ganhe 30 min de nuvem" (premiado, flag `anuncios`): só com a captura parada e o alívio disponível. */}
            {!isRecording && !abrindoCaptura && <NuvemPremiadaNaCaptura />}
            {tradutorLocalFalhou && (
              <AvisoDoTradutorLocal
                aoAutorizar={() => {
                  setTradutorLocalFalhou(false);
                  retraduzirDegradados();
                }}
                aoFechar={() => setTradutorLocalFalhou(false)}
              />
            )}
            {/* Depois do teto do dia: a legenda segue, a tradução vem ao tocar, e as três saídas (economia de uso, 2.6). */}
            {aoVivoDoDia.modoLeve && !interpreteAberto && <PainelDoModoLeve ao={aoVivoDoDia} />}
            {avisoDoFim}
            {avisoDaFalhaDoInicio}
            {avisoDePermissao}
            {avisoDoBipe}
            {modelPrep && !preparoConcluido(modelPrep) && (
              <div style={{ margin: '10px 16px 0' }} data-testid="cartao-de-preparo">
                <ModelPrepPanel
                  state={estadoDoPreparo ?? modelPrep}
                  onRetry={prepareModels}
                  compact
                  saidas={saidasDaRedeLenta}
                />
              </div>
            )}
            {ofertaDoPreciso}
          </>
        }
        legenda={
          <>
            <HistoricoDoPrototipo
              falas={falasDosOutros}
              escala={escalaDaLegenda}
              idiomaPadrao={captureScenario === 'mic' ? sourceLang : targetLang}
              idiomaDaTraducao={(lang) => toBcp47(destinoDaFala(lang)) || destinoDaFala(lang)}
              aoTocar={tocarFala}
              escolhida={falaTocada?.id ?? null}
              assistente={legendaDoAssistente}
              etiquetador={etiquetador}
              aoOuvir={(fala, lang) =>
                temAudioDaFala(fala.id) ? tocarAudioDaFala(fala.id) : ouvirNaLegenda(fala.originalText, lang, false)
              }
              aoPararAudio={pararAudioDasFalas}
              espera={esperaDaLegenda(estadoDoPreparo)}
              aoTentarTraducaoDeNovo={tentarTraducaoDeNovo}
            />
            {vezNaPagina.id && (
              <Suspense fallback={null}>
                <MinhaVezNaPagina
                  falas={legendasAoVivo}
                  id={vezNaPagina.id}
                  config={configDaMinhaVez}
                  aoFechar={vezNaPagina.fechar}
                />
              </Suspense>
            )}
          </>
        }
      />
      {(falaTocada || palavraTocada) && (
        <Suspense fallback={null}>
          <FolhasDoPrototipo
            fala={falaTocada}
            palavra={palavraTocada}
            aoOuvir={ouvirNaLegenda}
            audioReal={
              falaTocada && noQuest && temAudioDaFala(falaTocada.id)
                ? (lenta) => tocarAudioDaFala(falaTocada.id, { lenta })
                : undefined
            }
            semPratica={noQuest || interpreteAberto}
            ehNova={falaTocada ? ehNovaNoCelular(falaTocada.lang) : undefined}
            guardada={palavraGuardada}
            etiquetador={etiquetador}
            novaAba={isRecording || flutuante.aberta}
            marcavel
            aoPraticar={praticarNoCelular}
            aoTocarPalavra={(palavra) => {
              if (!falaTocada) return;
              /* A palavra marcada pelo assistente leva o destaque ao cartão (o tipo e, na expressão, o sentido). */
              const marca = doAssistente.marcas
                .get(falaTocada.id)
                ?.find((m) => m.texto.toLocaleLowerCase() === palavra.toLocaleLowerCase());
              setPalavraTocada({
                palavra,
                frase: falaTocada.texto,
                lang: falaTocada.lang,
                daFrase: falaTocada,
                realce: marca ? realceDe(marca) : undefined,
              });
            }}
            assistente={
              falaTocada
                ? {
                    destaques: doAssistente.marcas.get(falaTocada.id),
                    correcao: doAssistente.correcoes.get(falaTocada.id),
                    aoTocarDestaque: (m) =>
                      setPalavraTocada({
                        palavra: m.texto,
                        frase: falaTocada.texto,
                        lang: falaTocada.lang,
                        daFrase: falaTocada,
                        realce: realceDe(m),
                      }),
                    aoComoRespondo: podeResponderA(falaTocada.id)
                      ? () => {
                          const id = falaTocada.id;
                          fecharFolhasDoCelular();
                          doAssistente.pedirComoRespondo(id);
                        }
                      : undefined,
                  }
                : undefined
            }
            aoVoltar={palavraTocada?.daFrase ? () => setPalavraTocada(null) : undefined}
            aoConsultar={consultarNaLegenda}
            aoSalvar={salvarNaLegenda}
            aoFechar={fecharFolhasDoCelular}
            nuance={falaTocada ? nuanceDaFrase(falaTocada) : undefined}
            /* O painel da frase é sem modal; o Quest e as camadas que já são modais (o Intérprete, o foco
             cheio) ficam com a folha modal, que abre por cima delas. */
            modal={noQuest || interpreteAberto || isFocusMode}
          />
        </Suspense>
      )}
      {opcoesAbertas && (
        <FolhaDeOpcoes
          modo={modoDoMic}
          par={parPorExtenso}
          telaAcesa={telaAcesaSuportada() ? { ligada: telaAcesaLigada, trocar: setTelaAcesaLigada } : null}
          aoTrocarModo={
            podeTrocarModo && !isRecording
              ? () => {
                  setOpcoesAbertas(false);
                  setTrocandoModo(true);
                }
              : undefined
          }
          aoAbrirIdiomas={() => {
            setOpcoesAbertas(false);
            setIdiomasAbertos(true);
          }}
          aoAbrirVisual={() => {
            setOpcoesAbertas(false);
            setShowConfigPanel(true);
          }}
          aoFocoCheio={() => {
            setOpcoesAbertas(false);
            setIsFocusMode(true);
          }}
          aoAbrirModelos={() => {
            setOpcoesAbertas(false);
            setModeloAberto(true);
          }}
          aoAbrirAjuda={() => {
            setOpcoesAbertas(false);
            setShowGuide(true);
          }}
          aoFechar={() => setOpcoesAbertas(false)}
        />
      )}
      {trocandoModo && (
        <Suspense fallback={null}>
          <EscolhaDoMicrofone
            mb={mbDoMicPrivado}
            aoEscolher={(e) => {
              trocarEscolhaDoMic(e);
              setTrocandoModo(false);
            }}
            aoFechar={() => setTrocandoModo(false)}
          />
        </Suspense>
      )}
    </>
  );

  return (
    <div className="flex-1 flex flex-col h-full bg-canvas text-ink overflow-hidden relative font-body">
      <style>{`
        @keyframes scanLine {
          0% { top: 0%; opacity: 0.8; }
          50% { top: 100%; opacity: 0.8; }
          100% { top: 0%; opacity: 0.8; }
        }
        .animate-scan-laser {
          animation: scanLine 3s infinite ease-in-out;
        }
        /* .custom-scrollbar mudou para src/index.css (global, com os tokens do tema):
           aqui as cores eram fixas em rgba(0,0,0,…), invisíveis no escuro, e a regra
           só existia enquanto ESTA tela estava montada. */
      `}</style>

      {/* --- AVISO DE MODO RETOMAR --- */}
      {resumeId && !comOndaDoSinal && (
        <div className="px-6 py-2.5 bg-accent-soft border-b border-accent/20 flex items-center justify-between gap-3 shrink-0 z-20 animate-in slide-in-from-top duration-200">
          <span className="text-[12px] font-bold text-accent-ink flex items-center gap-2">
            <RefreshCw className="w-3.5 h-3.5" />
            Retomando: {customSessionTitle || (recordings ?? []).find((r) => r.id === resumeId)?.title || 'sessão'}
            <span className="text-[10px] font-mono font-semibold text-ink-muted">
              continua o transcript e a duração, salvar não cria uma nova sessão
            </span>
          </span>
          <button
            onClick={handleExitResume}
            className="text-[11px] font-bold text-ink-muted hover:text-ink border border-border-subtle bg-surface hover:bg-surface-hover rounded-lg px-2.5 py-1 cursor-pointer flex items-center gap-1 shrink-0"
          >
            <X className="w-3 h-3" /> Sair do modo retomar
          </button>
        </div>
      )}

      {/* --- AJUSTES DA CAPTURA: o `dialogoAjustesCaptura()` do protótipo (C1) ---
          Um `<dialog>` nativo: Esc e o foco preso vêm de graça, e a tela principal fica estável
          por baixo. Todos os controles são os de antes; mudou o desenho. */}
      {showConfigPanel && (
        <Dialogo
          icone={SlidersHorizontal}
          titulo={
            ageProfile === 'kids'
              ? 'Ajustes de áudio'
              : ageProfile === 'senior'
                ? 'Configurações do som'
                : 'Dispositivos e modelos de IA'
          }
          sub={
            ageProfile === 'senior'
              ? 'De onde vem o som e como ele vira texto.'
              : 'De onde vem o som, quem transcreve e como a legenda aparece.'
          }
          largura="largo"
          /* A AJUDA NO PAINEL (`enxuto.js:148-158`): saiu do topo da tela enxuta e abre por cima deste
             painel, 340 ms depois do toque, como no protótipo. No headset o botão continua no topo. */
          acao={
            telasEnxutas() ? (
              <AjudaNoPainel aoAbrir={() => window.setTimeout(() => setShowGuide(true), 340)} />
            ) : undefined
          }
          aoFechar={() => {
            play('close');
            setShowConfigPanel(false);
          }}
        >
          <div className="dlg-corpo pilha-g rola-dlg">
            {/* ÁUDIO DO SISTEMA — como o som do computador chega (a decisão que realmente importa). */}
            <section>
              <h3 className="h-op">
                <MonitorSpeaker aria-hidden /> Áudio do sistema
              </h3>
              <p className="mut aj">Como o som do computador chega até o app.</p>
              {!systemEnabled || perfilDoAparelho.tipo === 'quest' ? (
                /* Sem getDisplayMedia não há rota nenhuma para escolher: nem aba/tela, nem loopback
                   (Stereo Mix/VB-Cable são do Windows), nem o servidor local. Explica em vez de oferecer
                   três opções que falhariam. */
                <p className="aviso-info">
                  <TriangleAlert aria-hidden />
                  <span>
                    {perfilDoAparelho.tipo === 'quest'
                      ? t(
                          'No Meta Quest o som entra pelo compartilhamento da visão do headset ou pelo microfone, um de cada vez. A escolha fica na tela de captura.',
                        )
                      : t(
                          'Este navegador não oferece captura do som do sistema (a função getDisplayMedia não existe no Android nem no iPhone). A captura usa só o microfone.',
                        )}
                  </span>
                </p>
              ) : (
                <>
                  {/* A ROTA é a decisão mais técnica desta tela. Em Kids/Sênior ela abre recolhida: o
                  padrão já é a melhor rota disponível. Continua a um clique. */}
                  {coreOnly(ageProfile) && !showAdvancedRoutes ? (
                    <button type="button" className="link" onClick={() => setShowAdvancedRoutes(true)}>
                      Trocar a forma de captar o som
                    </button>
                  ) : (
                    <Segmentos<'server' | 'display' | 'loopback'>
                      rotulo="Como capturar o áudio do sistema"
                      atual={systemSource}
                      aoTrocar={setSystemSource}
                      opcoes={
                        [
                          ...(serverCaptureAvailable ? [['server', 'Computador ★']] : []),
                          ['display', 'Compartilhar aba ou tela'],
                          ['loopback', 'Dispositivo de loopback'],
                        ] as Array<['server' | 'display' | 'loopback', string]>
                      }
                    />
                  )}
                  {systemSource === 'loopback' ? (
                    <div className="pilha entra" style={{ marginTop: 10 }}>
                      <select
                        className="campo"
                        aria-label="Dispositivo de loopback"
                        value={loopbackDeviceId}
                        onChange={(e) => setLoopbackDeviceId(e.target.value)}
                      >
                        <option value="">
                          {loopbackDetected ? 'Selecione o dispositivo de loopback…' : 'Dispositivo padrão do sistema'}
                        </option>
                        {loopbackDevices.map((d, i) => (
                          <option key={d.deviceId} value={d.deviceId}>
                            {d.label || `Entrada ${i + 1}`}
                          </option>
                        ))}
                      </select>
                      {!loopbackDetected && (
                        <p className="aviso-info warn">
                          <TriangleAlert aria-hidden />
                          <span>Nenhum dispositivo de loopback detectado: siga um dos dois caminhos abaixo.</span>
                        </p>
                      )}
                      {/* O passo a passo abre sozinho quando não há dispositivo ou o teste falha. */}
                      <details
                        className="det"
                        open={showSetupGuide}
                        onToggle={(e) => setShowSetupGuide((e.currentTarget as HTMLDetailsElement).open)}
                      >
                        <summary>Como configurar (2 caminhos)</summary>
                        <ol className="mut" style={{ fontSize: 13, marginTop: 8, paddingLeft: 18 }}>
                          <li>
                            <b>Mixagem estéreo:</b> Painel de som → Gravação → clique direito → Mostrar dispositivos
                            desativados → ative &quot;Mixagem estéreo&quot; e escolha-a acima.
                          </li>
                          <li>
                            <b>VB-Cable:</b> instale o{' '}
                            <a href="https://vb-audio.com/Cable/" target="_blank" rel="noreferrer" className="link">
                              VB-Cable
                            </a>
                            , defina &quot;CABLE Input&quot; como saída do Windows (ative &quot;Escutar este
                            dispositivo&quot; para continuar ouvindo) e escolha &quot;CABLE Output&quot; aqui.
                          </li>
                        </ol>
                        {!loopbackDetected && (
                          <p className="mut aj">
                            Se já ativou, conceda a permissão do microfone e recarregue a página.
                          </p>
                        )}
                      </details>
                    </div>
                  ) : systemSource === 'display' ? (
                    <p className="aviso-info entra" style={{ marginTop: 10 }}>
                      <Info aria-hidden />
                      <span>
                        Ao iniciar, o navegador pergunta qual aba, janela ou tela compartilhar.{' '}
                        <b style={{ color: 'var(--ink)' }}>Marque &quot;Compartilhar áudio&quot;</b>, ou a legenda fica
                        muda. Janela e tela levam o som do computador, menos o do próprio Chrome: vídeo numa aba,
                        compartilhe a aba.
                        {audioDaTelaFalhou && (
                          <>
                            {' '}
                            <b style={{ color: 'var(--ink)' }}>
                              Neste computador o Windows já recusou o áudio da janela/tela: prefira a aba ou o
                              dispositivo de loopback.
                            </b>
                          </>
                        )}
                      </span>
                    </p>
                  ) : (
                    <p className="mut aj" style={{ marginTop: 8 }}>
                      <CircleCheck
                        aria-hidden
                        style={{
                          width: 14,
                          height: 14,
                          display: 'inline',
                          verticalAlign: -2,
                          color: 'var(--good-ink)',
                        }}
                      />{' '}
                      O servidor local pega o som de tudo o que toca no computador, sem pedir permissão a cada vez. Ele
                      escuta a saída padrão do Windows.
                    </p>
                  )}
                  {/* TESTE de diagnóstico: prova, no PC real, se o áudio chega mesmo. */}
                  <div className="linha" style={{ gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-outline peq"
                      onClick={handleProbeSystem}
                      disabled={probing}
                    >
                      {probing ? <Loader2 aria-hidden className="animate-spin" /> : <Activity aria-hidden />}
                      {probing ? 'Ouvindo… deixe algo tocando' : 'Testar a captura'}
                    </button>
                    {probe?.verdict === 'ok' && (
                      <span className="badge ok" role="status">
                        <Check aria-hidden /> OK · pico {probe.peakLevel} · {probe.audioTrackCount}{' '}
                        {probe.audioTrackCount === 1 ? 'faixa' : 'faixas'}
                      </span>
                    )}
                    {probe?.verdict === 'silent' && (
                      <span className="badge warn" role="status">
                        <VolumeX aria-hidden /> Silenciosa: dê play em algo e teste de novo
                      </span>
                    )}
                    {probe?.verdict === 'no-audio-track' && (
                      <span className="badge warn" role="status">
                        <VolumeX aria-hidden /> Nenhuma faixa de áudio chegou
                      </span>
                    )}
                  </div>
                  {probe && probe.verdict !== 'ok' && (
                    <p className="mut aj" style={{ marginTop: 6 }}>
                      {systemSource === 'loopback'
                        ? 'Confirme que o dispositivo escolhido é a Mixagem estéreo ou o CABLE Output, e que a saída do Windows aponta para ele.'
                        : probe.verdict === 'silent'
                          ? 'A faixa veio, mas sem som. Deixe um vídeo ou música tocando durante o teste.'
                          : 'Escolha uma aba e marque o áudio da aba, ou a tela inteira com "Compartilhar o áudio do sistema".'}
                    </p>
                  )}
                </>
              )}
            </section>

            {/* MICROFONE — motor + dispositivo */}
            <section>
              <h3 className="h-op">
                <Mic aria-hidden /> Microfone
              </h3>
              <CampoLinha
                rotulo="Quem transcreve a sua voz"
                desc={
                  micEngine === 'browser'
                    ? t(
                        'Reconhecimento do navegador: no aparelho quando ele conhece o idioma; senão, como está logo abaixo.',
                      )
                    : 'Roda no seu computador (Moonshine em inglês, Whisper nos outros idiomas); funciona sem internet.'
                }
              >
                <div className="seg" role="radiogroup" aria-label="Motor do microfone">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={micEngine === 'browser'}
                    disabled={!webSpeechSupported}
                    onClick={() => setMicEngine('browser')}
                  >
                    Navegador (rápido)
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={micEngine === 'whisper'}
                    onClick={() => setMicEngine('whisper')}
                  >
                    Local (offline)
                  </button>
                </div>
              </CampoLinha>
              {/* "RÁPIDO" OU "PRIVADO" — a mesma escolha da pergunta da primeira vez, trocável aqui.
                  Perfil Privado e perfil protegido não têm o "Rápido" (`motorDoMicrofone.ts`). */}
              {micEngine === 'browser' && webSpeechSupported && (
                <CampoLinha
                  rotulo={t('Sem reconhecimento no aparelho')}
                  desc={
                    getActiveProfile().id === 'local-private'
                      ? t('Perfil Privado: a sua voz é transcrita neste aparelho.')
                      : !rapidoDoMicPermitido()
                        ? t('Neste perfil, a sua voz é transcrita neste aparelho.')
                        : escolhaDoMic === 'rapido'
                          ? t('Rápido: o áudio da sua voz vai ao Google, à Microsoft ou à Apple, conforme o navegador.')
                          : t('Privado: a transcrição roda neste aparelho, com um modelo baixado uma vez.')
                  }
                >
                  {getActiveProfile().id !== 'local-private' && rapidoDoMicPermitido() && (
                    <div className="seg" role="radiogroup" aria-label={t('Rápido ou Privado')}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={escolhaDoMic === 'rapido'}
                        onClick={() => trocarEscolhaDoMic('rapido')}
                      >
                        {t('Rápido')}
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={escolhaDoMic !== 'rapido'}
                        onClick={() => trocarEscolhaDoMic('privado')}
                      >
                        {t('Privado')}
                      </button>
                    </div>
                  )}
                </CampoLinha>
              )}
              <CampoLinha
                rotulo="Dispositivo"
                desc={
                  micEngine === 'browser'
                    ? 'Com o motor do navegador, quem escolhe o microfone é o navegador.'
                    : !deviceLabelsReady
                      ? 'Os nomes dos dispositivos exigem permissão do microfone.'
                      : undefined
                }
              >
                {/* Enumeração REAL (enumerateDevices). Só o Whisper honra a escolha. */}
                <select
                  className="campo"
                  aria-label="Microfone"
                  value={inputDeviceId}
                  disabled={micEngine === 'browser'}
                  onChange={(e) => setInputDeviceId(e.target.value)}
                >
                  <option value="">Microfone padrão do sistema</option>
                  {audioInputs
                    .filter((d) => d.deviceId)
                    .map((d, i) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Microfone ${i + 1}`}
                      </option>
                    ))}
                </select>
              </CampoLinha>
              {!deviceLabelsReady && micEngine === 'whisper' && (
                <button
                  type="button"
                  className="link"
                  style={{ marginTop: 8 }}
                  onClick={async () => {
                    // Pede a permissão AGORA só para destravar os nomes; a faixa é fechada na hora.
                    try {
                      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
                      s.getTracks().forEach((t) => t.stop());
                      const { inputs, outputs, hasLabels } = await listDevices();
                      setAudioInputs(inputs);
                      setAudioOutputs(outputs);
                      setDeviceLabelsReady(hasLabels);
                    } catch {
                      setFeedbackMsg('Permissão do microfone negada, os nomes dos dispositivos ficam ocultos.');
                      setTimeout(() => setFeedbackMsg(''), 4000);
                    }
                  }}
                >
                  Listar os dispositivos
                </button>
              )}
            </section>

            {/* SAÍDA — real via setSinkId (aplica ao player de gravações). */}
            <section>
              <h3 className="h-op">
                <Headphones aria-hidden /> Saída
              </h3>
              <CampoLinha
                rotulo="Onde as gravações tocam"
                desc={
                  supportsSinkId()
                    ? 'A voz falada (leitura em voz alta) usa a saída padrão do sistema.'
                    : 'Este navegador não deixa escolher a saída de áudio.'
                }
              >
                <select
                  className="campo"
                  aria-label="Saída de áudio"
                  value={outputDeviceId}
                  disabled={!supportsSinkId()}
                  onChange={(e) => setOutputDeviceId(e.target.value)}
                >
                  <option value="">Saída padrão do sistema</option>
                  {audioOutputs
                    .filter((d) => d.deviceId)
                    .map((d, i) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Saída ${i + 1}`}
                      </option>
                    ))}
                </select>
              </CampoLinha>
            </section>

            {/* TRANSCRIÇÃO — o motor que o perfil ativo usa, a qualidade (roteador) e o desempenho. */}
            <section>
              <h3 className="h-op">
                <Cpu aria-hidden /> Transcrição
              </h3>
              <CampoLinha rotulo="Motor de IA ativo" desc={`Perfil ${activeProfileName}. Troque em Ajustes.`}>
                <span className="badge neu">
                  <Cpu aria-hidden />{' '}
                  {sistemaNoNavegador
                    ? t('Reconhecimento do navegador, no aparelho')
                    : getProviderMode() === 'cloud'
                      ? 'Nuvem (sua chave)'
                      : 'Local, no dispositivo'}
                </span>
              </CampoLinha>
              <CampoLinha
                rotulo="Qualidade"
                desc={
                  {
                    auto: 'Escolhe o motor pelo idioma: inglês no modelo leve; os outros na nuvem, se houver chave, ou no melhor modelo local.',
                    fast: 'Modelo leve local: legenda quase sem atraso, erra mais fora do inglês.',
                    accurate: 'Melhor modelo local: mais certo, download maior e mais pesado.',
                    cloud: 'Manda o áudio para a nuvem com a sua chave. Mais preciso, sai do aparelho.',
                  }[sttQuality]
                }
              >
                <select
                  className="campo"
                  id="stt-quality"
                  name="sttQuality"
                  aria-label="Qualidade da transcrição"
                  value={sttQuality}
                  onChange={(e) => {
                    const q = e.target.value as SttQuality;
                    qualidadeTocadaRef.current = true;
                    setSttQuality(q);
                    setSttQualityMirror(q);
                    void patchUiSettings({ sttQuality: q });
                  }}
                >
                  <option value="auto">Automática (recomendado)</option>
                  <option value="fast">Rápida</option>
                  <option value="accurate">Precisa</option>
                  <option value="cloud">Nuvem</option>
                </select>
              </CampoLinha>
              <ModoDesempenho
                ligado={perfMode}
                escolhido={perfModeEscolhido}
                aoTrocar={() => {
                  perfModeEscolhidoRef.current = true;
                  setPerfModeEscolhido(true);
                  setPerfMode((v) => !v);
                }}
              />
              {/* TRADUÇÃO SOB DEMANDA (M0): o padrão é traduzir tudo, como sempre. */}
              <CampoLinha
                rotulo={t('Tradução')}
                desc={
                  {
                    sempre: t('Toda frase ganha tradução assim que termina.'),
                    pedir: t('Nenhuma frase é traduzida sozinha: toque em "Mostrar tradução" na frase que quiser.'),
                    novas: t(
                      'Frases em que você já sabe todas as palavras ficam sem tradução, e dá para mostrar com um toque.',
                    ),
                  }[modoTraducao]
                }
              >
                <select
                  className="campo"
                  id="modo-traducao"
                  name="modoTraducao"
                  aria-label={t('Tradução')}
                  value={modoTraducao}
                  onChange={(e) => updateSetting('traducao', modoDeTraducao(e.target.value))}
                >
                  <option value="sempre">{t('Sempre')}</option>
                  <option value="pedir">{t('Só quando eu pedir')}</option>
                  <option value="novas">{t('Só frases com palavra nova')}</option>
                </select>
              </CampoLinha>
            </section>

            {/* APARÊNCIA DA LEGENDA — os mesmos ajustes que a transcrição ao vivo lê. */}
            <section>
              <h3 className="h-op">
                <Type aria-hidden /> {ageProfile === 'senior' ? 'Como a legenda aparece' : 'Aparência da legenda'}
              </h3>
              <TranscriptVisualSettings idPrefix="cfg-visual" tsSettings={tsSettings} updateSetting={updateSetting} />
              {!noQuest && (
                <CampoLinha
                  rotulo={t('Abrir a legenda flutuante ao começar')}
                  desc={t(
                    'Quando a captura começa, a legenda já abre na janela flutuante. Também abre e fecha com Alt+L.',
                  )}
                >
                  <Interruptor
                    ligado={abrirAoComecar}
                    rotulo={t('Abrir a legenda flutuante ao começar')}
                    aoTrocar={() => {
                      guardarAbrirAoComecar(!abrirAoComecar);
                      setAbrirAoComecar((v) => !v);
                    }}
                  />
                </CampoLinha>
              )}
            </section>
            {/* O ASSISTENTE AO VIVO da legenda flutuante (Fase C2). */}
            {!noQuest && (
              <Suspense fallback={null}>
                <AjustesDoAssistente />
              </Suspense>
            )}
          </div>
          <div className="dlg-pe">
            <button type="button" className="link" style={{ marginRight: 'auto' }} onClick={voltarAoPadrao}>
              Voltar ao padrão
            </button>
            <button type="button" className="btn btn-solid" onClick={(e) => fecharDialogoDe(e.currentTarget)}>
              <Check aria-hidden /> Pronto
            </button>
          </div>
        </Dialogo>
      )}

      {/* --- A TELA: pelo menu Intérprete, a de começar a conversa; senão, Capturar --- */}
      {entrada === 'interprete' ? (
        <div className={noQuest ? 'flex-1 flex flex-col min-h-0' : 'rolagem flex-1'}>
          <Suspense fallback={null}>
            <PaginaDoInterprete
              idiomas={{ meu: sourceLang, outro: outroDoInterprete }}
              possivel={interpretePossivel}
              sessaoAberta={isRecording || showSaveModal}
              aviso={
                noQuest && nuvemDoQuestAtiva()
                  ? t('A transcrição e a tradução vêm pela nuvem: não há nada para baixar.')
                  : avisoDoPreparo(modelPrep)
              }
              automatico={automaticoDoInterprete}
              semVoz={semVozDeLeitura}
              vozDoSite={nuvemDoQuestAtiva()}
              aoConhecerOPremium={conhecerOPremium}
              aoComecar={entrarNoInterprete}
              {...(chaveLigada('virtual') && virtualNoPlano && systemEnabled && !capturaEnxuta
                ? { aoComecarVirtual: entrarNaConversaVirtual }
                : {})}
              aoEscolherIdiomas={() => setIdiomasAbertos(true)}
              aoVoltar={() => onChangeView?.('hub')}
              aoLegendar={() => onChangeView?.('capture')}
              {...(praticaDoInterprete ? { pratica: praticaDoInterprete } : {})}
              layout={noQuest ? 'quest' : noCelular ? 'celular' : 'computador'}
              aoEscolherOutroAvatar={onChangeView ? () => abrirMeuAvatar(onChangeView) : undefined}
              janelaFlutuante={janelaDoInterprete}
            />
          </Suspense>
        </div>
      ) : (
        telaDoPrototipo
      )}

      {showGuide && (
        <GuidePanel
          mbDoModelo={mbDoModelo || undefined}
          onClose={() => setShowGuide(false)}
          aoMaisAjuda={onChangeView ? () => onChangeView('ajuda') : undefined}
        />
      )}
      {idiomasAbertos && (
        <Suspense fallback={null}>
          <IdiomasDaSessao
            sub={
              entrada === 'interprete'
                ? t('Cada pessoa fala no seu idioma; a tradução sai no idioma da outra.')
                : captureScenario === 'conversation'
                  ? 'Com o microfone ligado, a conversa tem dois lados.'
                  : captureScenario === 'mic'
                    ? 'Só o microfone: a sua fala entra, a tradução sai.'
                    : 'Só o som do computador: um idioma entra, outro sai.'
            }
            lados={ladosDoPar}
            resumo={
              entrada === 'interprete'
                ? detectarOutro
                  ? t(
                      'Você fala {meu}. O app descobre o idioma da outra pessoa quando ela falar e traduz nos dois sentidos.',
                      {
                        meu: langLabel(sourceLang),
                      },
                    )
                  : t('Você fala {meu} e ouve a outra pessoa em {meu}; ela fala {outro} e ouve você em {outro}.', {
                      meu: langLabel(sourceLang),
                      outro: langLabel(targetLang),
                    })
                : resumoDaDirecao()
            }
            avisos={avisosDoPar}
            aoFechar={() => setIdiomasAbertos(false)}
            aoConfirmar={aquecimento.idiomasConfirmados}
          />
        </Suspense>
      )}
      {modeloAberto && (
        <Suspense fallback={null}>
          <ModeloNoDispositivo
            rota={sttRouteLabel}
            selo={seloDaCaptura}
            modelos={modelosDaCaptura}
            nuvem={getProviderMode() === 'cloud'}
            transcricaoNoNavegador={transcricaoSoNoNavegador}
            aoVerTodos={
              onChangeView && !isRecording
                ? () => {
                    setModeloAberto(false);
                    onChangeView('settings', { aba: 'contas' });
                  }
                : undefined
            }
            aoFechar={() => setModeloAberto(false)}
          />
        </Suspense>
      )}

      {/* FIXED FOCUS FULLSCREEN OVERLAY */}
      {/* GUIA DO COMPARTILHAMENTO SEM ÁUDIO — o caminho de volta, não só o aviso. */}
      {guiaDeAudio && (
        <Suspense fallback={null}>
          <GuiaDoAudioDaTela
            codigo={guiaDeAudio}
            podeUsarLoopback={serverCaptureAvailable || loopbackDetected}
            aoFechar={() => setGuiaDeAudio(null)}
            aoUsarLoopback={() => {
              // Troca a rota (persistida em settings.ui) e já abre por ela: a ref é lida ao abrir.
              const rota = serverCaptureAvailable ? 'server' : 'loopback';
              setGuiaDeAudio(null);
              setSystemSource(rota);
              systemSourceRef.current = rota;
              // Sem dispositivo escolhido a rota abriria o microfone padrão: pega o 1º loopback detectado.
              if (rota === 'loopback' && !loopbackDeviceIdRef.current && loopbackDevices[0]) {
                setLoopbackDeviceId(loopbackDevices[0].deviceId);
                loopbackDeviceIdRef.current = loopbackDevices[0].deviceId;
              }
              void handleStartSystemCapture();
            }}
            aoEscolherDeNovo={() => {
              setGuiaDeAudio(null);
              void handleStartSystemCapture();
            }}
            aoUsarMicrofone={usarMicrofoneNoLugarDaTela}
          />
        </Suspense>
      )}

      {/* FOCO CHEIO — o `telaFoco()` do protótipo (C3): a conversa grande sobre o fundo escuro,
          o relógio e os atalhos em cima (visual, idiomas, sair) e os controles da sessão embaixo. */}
      {isFocusMode && (
        <div className="foco-cheio" role="dialog" aria-modal="true" aria-label="Foco cheio: tradução e transcrição">
          <div className="foco-topo">
            <span className="label-mono" style={{ color: 'inherit', opacity: 0.75 }}>
              Modo focado · tradução e transcrição
            </span>
            <span className="relogio tn">{isRecording ? formatTime(timer) : '00:00'}</span>
            <span style={{ flex: 1 }} />
            <button type="button" className="btn btn-outline peq" onClick={() => setShowConfigPanel(true)}>
              <Type aria-hidden /> Ajustar visual
            </button>
            {/* O par de idiomas, o mesmo chip da tela normal: trocar o idioma sem sair do foco. */}
            <button type="button" className="btn btn-outline peq" onClick={() => setIdiomasAbertos(true)}>
              {rotuloDoPar}
            </button>
            <button
              ref={sairDoFocoRef}
              type="button"
              className="btn btn-outline peq"
              onClick={() => setIsFocusMode(false)}
            >
              <Minimize2 aria-hidden /> Tela normal <kbd>Esc</kbd>
            </button>
          </div>

          <div className="relative flex-1 min-h-0 flex flex-col">
            {showJumpFocus && (
              <button
                type="button"
                onClick={jumpToCurrent}
                className="btn btn-solid peq absolute bottom-3 left-1/2 -translate-x-1/2 z-10"
              >
                <ArrowDown aria-hidden /> Ir para a fala atual
              </button>
            )}
            <div
              ref={focusScrollRef}
              onScroll={handleFocusScroll}
              className={`foco-conversa tema-${TEMA[tsSettings.textColor] ?? 'padrao'}`}
              style={{ minHeight: 0 }}
              aria-live="polite"
            >
              {/* Primeiro contato: o download do modelo acontece aqui, onde a pessoa olha. */}
              {isRecording && modelPrep && !preparoConcluido(modelPrep) && (
                <div className="mb-3">
                  <ModelPrepPanel
                    state={estadoDoPreparo ?? modelPrep}
                    onRetry={prepareModels}
                    saidas={saidasDaRedeLenta}
                  />
                </div>
              )}
              {speechSegments.length || isRecording ? (
                <Suspense fallback={null}>
                  <ChatTranscript
                    segments={speechSegments}
                    speakers={speakerProfiles}
                    scenario={captureScenario}
                    tsSettings={tsSettings}
                    ageProfile={ageProfile}
                    sourceLang={sourceLang}
                    targetLang={targetLang}
                    observedLang={idiomaObservado}
                    isRecording={isRecording}
                    dense={false}
                    escuro={transcricaoEscura}
                    selectedWord={selectedExamWord?.word ?? null}
                    addedWords={addedWords}
                    aprendidas={aprendidas}
                    onExamineWord={examinarNoFoco}
                    onSpeakWord={ouvirNaConversa}
                    onRevelarTraducao={revelarNaConversa}
                    onTentarTraducaoDeNovo={tentarTraducaoDeNovo}
                    conhecidas={conhecidas}
                    progressoDoTradutor={modelPrep?.mt ?? null}
                    aoAbrirMenuDaFala={tocarFala}
                  />
                </Suspense>
              ) : (
                <p className="foco-vazio">
                  <AudioLines aria-hidden /> Clique em Iniciar para começar.
                </p>
              )}
            </div>
          </div>

          {/* Os controles da sessão: gravar/parar, e os dois interruptores que se repetem durante
              ela (a própria voz e as legendas por cima do jogo). */}
          <div className="foco-pe">
            {isRecording ? (
              <button type="button" className="btn btn-outline" onClick={handleStopRecording} data-sfx="none">
                <Square aria-hidden /> Parar
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-solid"
                onClick={() => (tetoAtingido && !resumeId ? avisarTeto() : iniciarCaptura())}
                disabled={abrindoCaptura}
              >
                {abrindoCaptura ? <Loader2 aria-hidden className="animate-spin" /> : <Mic aria-hidden />}{' '}
                {abrindoCaptura
                  ? micEnabled
                    ? t('Abrindo o microfone…')
                    : t('Abrindo a captura…')
                  : resumeId
                    ? 'Continuar gravando'
                    : 'Iniciar transcrição'}
              </button>
            )}
            {botaoDoMicrofone()}
            {botaoDasLegendas()}
          </div>
          {avisoDaFalhaDoInicio}
          {avisoDePermissao}
          {avisoDoBipe}
        </div>
      )}

      {/* --- AVISO DE DOWNLOAD (perfil do aparelho): o tamanho real, antes do primeiro byte ---
          A folha do início sem a pergunta do motor (`inicioDaCaptura.ts`): o total é o que o motor já
          decidido baixa. "Agora não" cancela o início. */}
      {folhaDoInicio && !folhaDoInicio.perguntarMotor && (
        <Dialogo
          icone={Download}
          titulo={t('Baixar os modelos desta captura?')}
          sub={t('Uma vez só: depois eles ficam guardados neste aparelho.')}
          aoFechar={() => setFolhaDoInicio(null)}
        >
          <div className="dlg-corpo pilha" data-testid="aviso-de-download">
            <p>
              {folhaDoInicio.mb === folhaDoInicio.mbTradutor
                ? t('O tradutor no aparelho precisa de cerca de {mb} MB.', { mb: folhaDoInicio.mb })
                : t('A transcrição e a tradução no aparelho precisam de cerca de {mb} MB.', { mb: folhaDoInicio.mb })}
            </p>
            {perfilDoAparelho.sinais.economiaDeDados && (
              <p className="aviso-info warn">
                <TriangleAlert aria-hidden />
                <span>{t('A economia de dados está ligada neste navegador.')}</span>
              </p>
            )}
            {/* A rede (carga-rapida-no-celular, 3.3): a estimativa pela vazão medida, o aviso também no iPhone e,
                para o adulto no microfone, a legenda do navegador (a transcrição não baixa; o áudio vai ao navegador). */}
            <AvisoDaRedeNoDownload
              mb={folhaDoInicio.mb}
              redeLenta={perfilDoAparelho.redeLenta}
              tipoDeRede={perfilDoAparelho.sinais.tipoDeRede}
              vazaoMbps={perfilDoAparelho.sinais.vazaoMbps ?? null}
              legendaDoNavegador={
                micEnabled &&
                !systemEnabled &&
                webSpeechSupported &&
                !perfilProtegido() &&
                rapidoDoMicPermitido() &&
                folhaDoInicio.mbSeRapido < folhaDoInicio.mb
                  ? {
                      mbTradutor: folhaDoInicio.mbSeRapido,
                      aoUsar: () => {
                        /* Tocar aqui É o consentimento (o texto diz para onde vai o áudio) e o "sim" ao que ainda
                           baixa: a escolha "Rápido" fica guardada, como na folha "Rápido ou Privado?". */
                        trocarEscolhaDoMic('rapido');
                        downloadConfirmadoRef.current = true;
                        lembrarDownloadConfirmado();
                        setFolhaDoInicio(null);
                        comecarCaptura();
                      },
                    }
                  : undefined
              }
            />
          </div>
          <div className="dlg-pe">
            <button type="button" className="btn btn-outline" onClick={(e) => fecharDialogoDe(e.currentTarget)}>
              {t('Agora não')}
            </button>
            <button
              type="button"
              className="btn btn-solid"
              onClick={(e) => {
                downloadConfirmadoRef.current = true;
                lembrarDownloadConfirmado();
                fecharDialogoDe(e.currentTarget);
                comecarCaptura();
              }}
            >
              <Download aria-hidden /> {t('Baixar e iniciar')}
            </button>
          </div>
        </Dialogo>
      )}

      {/* --- A FOLHA DO INÍCIO COM A PERGUNTA: "Rápido ou Privado?" + o que a escolha baixa, ANTES de a
          sessão existir. Escolher É o consentimento (guardado) e o "sim" ao download; "Agora não"
          cancela o início (nunca escolhe o Privado calado). --- */}
      {folhaDoInicio?.perguntarMotor && (
        <Suspense fallback={null}>
          <EscolhaDoMicrofone
            mb={mbDoMicPrivado}
            pacoteDoNavegador={folhaDoInicio.pacoteDoNavegador}
            inicio={{
              mbSePrivado: folhaDoInicio.mbSePrivado,
              mbSeRapido: folhaDoInicio.mbSeRapido,
              mbTradutor: folhaDoInicio.mbTradutor,
              aparelhoLento: !perfilDoAparelho.tipo.startsWith('desktop'),
            }}
            aoEscolher={(e) => {
              trocarEscolhaDoMic(e);
              downloadConfirmadoRef.current = true;
              lembrarDownloadConfirmado();
              setFolhaDoInicio(null);
              comecarCaptura();
            }}
            aoFechar={() => setFolhaDoInicio(null)}
          />
        </Suspense>
      )}

      {/* --- O MODO INTÉRPRETE (E3): por cima da captura; os diálogos (`showModal`) ficam acima dele --- */}
      {interpreteAberto && virtualAberta && (
        <Suspense fallback={null}>
          <ConversaVirtual
            idiomas={{ meu: sourceLang, outro: targetLang }}
            falas={speechSegments}
            registrarPonte={registrarPonteDoInterprete}
            fontes={{
              sistemaAtivo: () => !!systemCaptureRef.current,
              microfoneAtivo: () => micLigadoRef.current && (!!micCaptureRef.current || !!webSpeechRef.current),
            }}
            abrirSistema={() => void handleStartSystemCapture()}
            alternarMicrofone={alternarMicrofone}
            vozNaturalDisponivel={temVozDaNuvem() && flagLigada(FLAG_VOZ_NATURAL)}
            saidaParaChamada={saidaDaChamada || undefined}
            velocidade={ttsSpeed}
            abrindo={micAbrindo}
            aviso={avisoDoPreparo(modelPrep)}
            aoCorrigirFala={corrigirFalaDoInterprete}
            aoGuardar={(f) =>
              setFalaTocada({
                id: f.id,
                texto: f.texto,
                traducao: f.traducao,
                lang: f.lang,
                langDaTraducao: f.langDaTraducao,
              })
            }
            aoDetectarIdioma={(ligado) => {
              virtualDetectaRef.current = ligado;
            }}
            aoSair={sairDoInterprete}
          />
        </Suspense>
      )}
      {interpreteAberto && !virtualAberta && (
        <Suspense fallback={null}>
          <ModoInterprete
            idiomas={{ meu: sourceLang, outro: outroDoInterprete }}
            falas={speechSegments}
            microfone={{
              abrir: () => {
                /* Dentro do toque, antes de qualquer `await`: no iPhone, o áudio criado depois fica mudo. */
                if (!micCaptureRef.current && !webSpeechRef.current) abrirContextoDoClique();
                return abrirMicrofoneNoLado();
              },
              fechar: fecharMicrofoneDoLado,
            }}
            registrarPonte={registrarPonteDoInterprete}
            vozNaturalDisponivel={temVozDaNuvem() && flagLigada(FLAG_VOZ_NATURAL)}
            velocidade={ttsSpeed}
            layout={noQuest ? 'quest' : noCelular ? 'celular' : 'computador'}
            semVoz={semVozDeLeitura}
            vozDoSite={nuvemDoQuestAtiva()}
            abrindo={micAbrindo}
            progressoDoPreparo={preparoDoInterprete(modelPrep, {
              esperandoModelo:
                isRecording &&
                !reconhecimentoProntoNaSessao &&
                escolhaDoMic !== 'rapido' &&
                getProviderMode() !== 'cloud' &&
                !nuvemDoQuestAtiva() &&
                !preparoDoInicio.completos?.has(pecasDoInicio.stt),
            })}
            conferirAntesDeLer={(idiomaDaFala, motorDaFala) =>
              conferirAntesDeLer({
                celular: noCelular,
                modeloLocal: getProviderMode() === 'cloud' || nuvemDoQuestAtiva() ? '' : pecasDoInicio.stt,
                idiomaDaFala,
                ...(motorDaFala ? { motorDaFala } : {}),
              })
            }
            aoCorrigirFala={corrigirFalaDoInterprete}
            aoDescartarFala={(id) => setSpeechSegments((prev) => prev.filter((s) => s.id !== id))}
            preparo={modelPrep}
            automatico={automaticoDoInterprete}
            aoSair={sairDoInterprete}
            aoEscolherIdiomas={() => setIdiomasAbertos(true)}
            aoConhecerOPremium={conhecerOPremium}
            aoEscolherOutroAvatar={onChangeView ? () => abrirMeuAvatar(onChangeView) : undefined}
            janelaFlutuante={janelaDoInterprete}
            comVirtual={chaveLigada('virtual') && virtualNoPlano && systemEnabled && !capturaEnxuta}
            assistente={doAssistente}
            aoOuvirSugestao={ouvirNaLegenda}
            {...(praticaDoInterprete ? { pratica: praticaDoInterprete } : {})}
          />
        </Suspense>
      )}

      {/* --- O MICROFONE NÃO ABRIU: a ajuda daquele aparelho, com o caminho de volta --- */}
      {falhaDoMic && (
        <AjudaDoMicrofone
          ajuda={falhaDoMic}
          aoTentarDeNovo={() => tentarMicrofoneDeNovo(false)}
          aoTrocarParaPrivado={() => tentarMicrofoneDeNovo(true)}
          aoFechar={() => setFalhaDoMic(null)}
        />
      )}

      {/* --- "RÁPIDO" OU "PRIVADO" no meio da sessão (o mic ligado depois do Iniciar, pela 1ª vez) --- */}
      {pedidoDaEscolhaDoMic && (
        <Suspense fallback={null}>
          <EscolhaDoMicrofone
            mb={mbDoMicPrivado}
            pacoteDoNavegador={privadoPeloNavegador}
            aoEscolher={(e) => responderEscolhaDoMic(e)}
            aoFechar={() => responderEscolhaDoMic(null)}
          />
        </Suspense>
      )}

      {/* --- SAIR NO MEIO DA CAPTURA: confirma antes de perder o que já foi transcrito --- */}
      {pendingNav && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-[90] p-4 animate-in fade-in duration-150">
          <div className="bg-surface border border-border-subtle p-6 max-w-md w-full rounded-3xl shadow-card text-ink space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-warn-soft flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5 text-warn-ink" />
              </span>
              <div>
                <h3 className="font-display font-extrabold text-[16px]">
                  {isRecording ? 'A gravação está em andamento' : 'Você tem falas não salvas'}
                </h3>
                <p className="text-[12.5px] text-ink-muted mt-1 leading-relaxed">
                  {isRecording
                    ? `Você está gravando há ${formatTime(timer)}${speechSegments.length ? ` e já temos ${speechSegments.length} fala(s)` : ''}. Se sair agora, isso se perde.`
                    : `Há ${speechSegments.length} fala(s) capturada(s) que ainda não foram salvas na Biblioteca.`}
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <button
                onClick={() => {
                  setPendingNav(null);
                  if (isRecording) void handleStopRecording();
                  else setShowSaveModal(true);
                }}
                className="w-full py-2.5 px-4 bg-accent hover:bg-accent-ink text-white rounded-xl font-bold text-[13px] shadow-btn transition-all cursor-pointer"
              >
                {isRecording ? 'Parar e salvar a sessão' : 'Salvar na Biblioteca'}
              </button>
              <button
                onClick={() => setPendingNav(null)}
                className="w-full py-2.5 px-4 bg-canvas border border-border-subtle hover:bg-surface-hover text-ink rounded-xl font-bold text-[13px] transition-all cursor-pointer"
              >
                {isRecording ? 'Continuar gravando' : 'Continuar aqui'}
              </button>
              <button
                onClick={() => void descartarESair()}
                className="w-full py-2 px-4 text-error-ink hover:bg-error-soft/40 rounded-xl font-bold text-[12px] transition-all cursor-pointer"
              >
                Sair e descartar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- ENCERRAR A SESSÃO: o `dialogoEncerrar()` do protótipo (C8) --- */}
      <input type="file" ref={coverFileRef} onChange={handleCoverUpload} accept="image/*" className="hidden" />
      {showSaveModal && noQuest && (
        <EncerrarNoQuest
          nFalas={speechSegments.length}
          resumo={`${speechSegments.length} ${speechSegments.length === 1 ? 'fala' : 'falas'} · ${formatTime(timer)}`}
          aoContinuar={continuarGravando}
          aoSalvar={() => void handleFinalizeSave(false)}
          aoDescartar={descartarCaptura}
        />
      )}
      {showSaveModal && !noQuest && comOndaDoSinal && (
        <EncerrarSinal
          conversa={entrada === 'interprete'}
          nFalas={speechSegments.length}
          tempo={formatTime(timer)}
          retomada={!!resumeId}
          titulo={customSessionTitle}
          aoTrocarTitulo={setCustomSessionTitle}
          aoContinuar={continuarGravando}
          /* A captura guardada mostra o que apareceu nela antes de abrir a gravação. */
          aoSalvar={() => void handleFinalizeSave(false)}
          aoDescartar={descartarCaptura}
        />
      )}
      {showSaveModal && !noQuest && !comOndaDoSinal && (
        <EncerrarSessao
          nFalas={speechSegments.length}
          resumo={`${speechSegments.length} ${speechSegments.length === 1 ? 'fala' : 'falas'} · ${formatTime(timer)}`}
          retomada={!!resumeId}
          titulo={customSessionTitle}
          aoTrocarTitulo={setCustomSessionTitle}
          capa={customSessionImage}
          aoTrocarCapa={setCustomSessionImage}
          buscaInicial={imgQuery}
          aoEscolherArquivo={() => coverFileRef.current?.click()}
          aoContinuar={continuarGravando}
          aoSalvar={(ir) => void handleFinalizeSave(ir)}
          aoDescartar={descartarCaptura}
        />
      )}

      {cenaPendente && (
        <Suspense fallback={null}>
          <FolhaDaCena
            quadro={cenaPendente.quadro}
            telaInteira={superficieCompartilhada() === 'monitor'}
            aoGuardar={async (imagem) => {
              const ok = await guardarCenaDoCartao(cenaPendente.cartaoId, imagem);
              if (ok) toast.ok(t('Cena guardada neste aparelho.'));
              else toast.warn(t('Não deu para guardar a cena neste aparelho.'));
              return ok;
            }}
            aoFechar={() => setCenaPendente(null)}
          />
        </Suspense>
      )}

      {/* "COMO RESPONDO?" NA PÁGINA (Fase C3): a folha pedida na legenda da captura. No Intérprete, ele a desenha dentro
          da própria conversa. */}
      {!interpreteAberto && <ComoRespondoNaPagina assistente={doAssistente} aoOuvir={ouvirNaLegenda} />}

      {/* LEGENDAS FLUTUANTES (C6), alimentadas pelas falas REAIS: Document PiP no Chrome/Edge, PiP de
          vídeo no Safari, o painel dentro da página no resto (`useJanelaFlutuante`). */}
      {flutuante.elemento}
    </div>
  );
}
