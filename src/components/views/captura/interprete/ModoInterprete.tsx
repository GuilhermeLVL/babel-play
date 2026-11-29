import '../../../../styles/modoInterprete.css';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { avisoComAVozPrimeiro } from '../../../../lib/captura/avisoDoPreparo';
import {
  type ControleDoInterprete,
  criarControleDoInterprete,
  type EstadoDoControle,
  type PonteDoInterprete,
} from '../../../../lib/captura/controleDoInterprete';
import { baixarTexto, conversaEmMarkdown, nomeDoArquivoDaConversa } from '../../../../lib/captura/exportarConversa';
import { historicoDoInterprete, JANELA_DO_HISTORICO } from '../../../../lib/captura/historicoDoInterprete';
import { direcaoDoLado, ESTADO_INICIAL, type IdiomasDoInterprete } from '../../../../lib/captura/interprete';
import { useFalasDoEstadoComParcialVivo } from '../../../../lib/captura/parcialVivo';
import { chaveLigada } from '../../../../lib/captura/testesDoInterprete';
import type { LadoDoInterprete, SpeechSegment } from '../../../../lib/captura/tiposDaFala';
import { data, t } from '../../../../lib/i18n';
import { langLabel, langLabelNaUI, toBcp47 } from '../../../../lib/languages';
import { comNomeDoPlano, planoDeEntradaAgora, textoDoAutomaticoNoPlano } from '../../../../lib/planoDeEntrada';
import { estadoDaTela, mudarEstadoDaTela, tomarPedidoDaConversa, tremer } from '../../../../lib/polimento/interprete';
import { motorDaFala, type TtsEngine } from '../../../../lib/tts';
import { aquecerInterprete } from '../../../../lib/voz/aquecimentoDoInterprete';
import { ladosDaVoz } from '../../../../lib/voz/catalogoDeVozes';
import { comoInstalarVoz, faltaVozNoAparelho, useVozesDoAparelho } from '../../../../lib/voz/faltaDeVoz';
import { criarMotorPorPreferencia } from '../../../../lib/voz/motorPorPreferencia';
import { tempoAteAVoz } from '../../../../lib/voz/tempoAteAVoz';
import { criarVozDaNuvem, destravarVozDaNuvem, type VozDaNuvem } from '../../../../lib/voz/vozDaNuvem';
import {
  aoMudarIdiomasDaVozDoQuest,
  atualizarIdiomasDaVozDoQuest,
  criarVozDoQuest,
  idiomasDaVozDoQuest,
  MOTOR_MUDO,
  vozDoQuestFala,
} from '../../../../lib/voz/vozDoQuest';
import { criarVozesDoInterprete } from '../../../../lib/voz/vozesDoInterprete';
import type { ModelPrepState } from '../../../ModelPrepPanel';
import { ComoRespondoNaPagina } from '../assistente/AssistenteNaPagina';
import type { AssistenteDaJanela } from '../assistente/useAssistenteAoVivo';
import ConversaDoPrototipo, {
  type AssistenteNaConversa,
  type FraseDaMetade,
  type JanelaFlutuanteDoInterprete,
  type MetadeDaConversa,
} from './ConversaDoPrototipo';
import FolhaDeEdicao from './FolhaDeEdicao';
import { guardarModo, type ModoDaConversa, modoGuardado } from './modoDaConversa';
import {
  avisoDaPratica,
  dicaDaPratica,
  modoDaPratica,
  type PraticaNaConversa,
  praticandoAgora,
  textoDaPraticaNoToque,
  textoDaPraticaSemIdioma,
} from './praticaNaConversa';
import { useAvataresDoInterprete } from './useAvataresDoInterprete';

/** A fala, no que a tela precisa. */
export type FalaDoInterprete = Pick<SpeechSegment, 'id' | 'originalText' | 'translatedText' | 'isPartial' | 'lado'> &
  Partial<Pick<SpeechSegment, 'lang' | 'paraLang' | 'semTraducao' | 'dono' | 'foraDoPar'>> &
  Partial<Pick<SpeechSegment, 'timestamp'>>;

/** Uma frase que a pessoa quer guardar para estudar (a folha da frase da captura a abre). */
export interface FraseParaGuardar {
  id: string;
  texto: string;
  traducao: string;
  lang: string;
  langDaTraducao: string;
}

const ESTADO_DA_TELA: EstadoDoControle = { ...ESTADO_INICIAL, falando: null, detectado: null };

/**
 * SEM VOZ DE LEITURA (o Quest sem a nuvem): um motor que não fala e avisa o fim na hora. Sem ele a fila
 * esperava o prazo de uma fala que nunca começa, com a tela dizendo "Lendo a tradução" e o próximo
 * toque atrasado.
 */
const MOTOR_SEM_VOZ: TtsEngine = MOTOR_MUDO;

const outro = (lado: LadoDoInterprete): LadoDoInterprete => (lado === 'meu' ? 'outro' : 'meu');

/** "Falar esta": a sugestão que a pessoa vai ler. `esperando` a outra pessoa terminar, ou `ouvindo` a fala da pessoa
    que começar depois do toque (`antes`: os ids que já existiam). */
type Ensaio =
  | { fase: 'esperando'; texto: string; lang?: string }
  | { fase: 'ouvindo'; texto: string; lang?: string; antes: ReadonlySet<string> };

export type { ModoDaConversa };
/**
 * O automático NESTA conta: `disponivel` (o plano o tem), `premium` (não tem: o botão aparece com
 * cadeado e diz de que plano é) ou `oculto` (o site sem servidor, o perfil protegido: nem aparece).
 */
export type AutomaticoNoPlano = 'disponivel' | 'premium' | 'oculto';

/** Como a conversa é desenhada: frente a frente (o padrão) ou em lista única ("Conversa"). */
export type TelaDoInterprete = 'frente' | 'conversa';

/**
 * O MODO INTÉRPRETE (E3 da Fase E): a conversa em curso, na tela do protótipo (`ConversaDoPrototipo`),
 * a mesma em todo aparelho.
 *
 *  · As duas metades frente a frente: cada uma mostra o idioma dela, a fala de quem está nela ou a
 *    tradução do outro, e o botão de falar.
 *  · COMPUTADOR: atalhos de teclado (1 e 2 falam, R repete, P para a voz, Esc sai). No celular e no
 *    headset não há teclado a ouvir.
 *  · Sem voz de leitura no aparelho (`semVoz`), a tela diz que a tradução é em texto, em vez de
 *    prometer leitura em voz alta.
 *  · AUTOMÁTICO (E7, o padrão de quem o tem no plano): ninguém toca em lado; o app reconhece o idioma
 *    de cada fala, mostra a tradução na metade de quem ouve, lê em voz alta e volta a ouvir. Sem ele no
 *    plano, o botão aparece com cadeado e diz de que plano é.
 *
 * O estado e os efeitos são do `controleDoInterprete.ts`. A captura (`LiveCapture`) abre a sessão,
 * repassa as falas e liga a ponte (`registrarPonte`): o pipeline e as fontes leem a direção do
 * microfone dela, e o fim de cada fala e a tradução de cada final chegam por ela.
 */
export default function ModoInterprete({
  idiomas,
  falas: falasDoEstado,
  microfone,
  registrarPonte,
  vozNaturalDisponivel,
  velocidade,
  layout,
  semVoz = false,
  vozDoSite = false,
  abrindo,
  progressoDoPreparo = null,
  conferirAntesDeLer,
  aoCorrigirFala,
  aoDescartarFala,
  aviso: avisoDeFora,
  preparo,
  automatico = 'oculto',
  aoSair,
  aoFalharMicrofone,
  aoEscolherIdiomas,
  aoConhecerOPremium,
  aoEscolherOutroAvatar,
  janelaFlutuante,
  comVirtual = false,
  assistente,
  aoOuvirSugestao,
  pratica,
}: {
  idiomas: IdiomasDoInterprete;
  falas: ReadonlyArray<FalaDoInterprete>;
  microfone: { abrir: () => Promise<void> | void; fechar: () => void };
  registrarPonte: (ponte: PonteDoInterprete | null) => void;
  /** O Premium com a voz natural (entitlement `vozNatural` e flag `voz_natural`). */
  vozNaturalDisponivel: boolean;
  velocidade?: number;
  layout: 'celular' | 'computador' | 'quest';
  /** O aparelho não tem voz de leitura (`recursosDoAparelho`): a conversa é só em texto. */
  semVoz?: boolean;
  /**
   * A voz do site (`/quest/tts`) está ligada: no aparelho sem voz, é ela que lê a tradução, nos idiomas
   * que tem. O lado cujo idioma ela não lê continua em texto.
   */
  vozDoSite?: boolean;
  /** O microfone está abrindo (a permissão, o modelo): o botão de quem fala mostra a espera. */
  abrindo?: boolean;
  /**
   * O RECONHECIMENTO AINDA NÃO ESTÁ PRONTO (o modelo baixando ou carregando; 0..1). Enquanto houver número, o lado
   * ativo diz "Preparando N%" e a faixa diz que a fala fica guardada — nunca "Ouvindo…" sem poder ouvir (CONV-09).
   * `null`/ausente = pronto (ou nada a baixar: a Web Speech, a nuvem). Não confundir com `preparo` (o estado inteiro,
   * que escolhe a linha da faixa).
   */
  progressoDoPreparo?: number | null;
  /**
   * CONFERIR A TRANSCRIÇÃO ANTES DE LER (conversa-de-verdade, 5.4): esta fala (pelo idioma dela) é lida só depois de a
   * pessoa conferir o que o app entendeu? `motorDaFala`: o que a transcreveu. Ausente = lê direto.
   */
  conferirAntesDeLer?: (idiomaDaFala: string, motorDaFala?: string) => boolean;
  /** "Corrigir" na conferência: o texto novo é traduzido de novo (e lido). */
  aoCorrigirFala?: (id: string, texto: string, direcao: { de: string; para: string }) => void;
  /** "Descartar" na conferência: a fala sai da conversa. */
  aoDescartarFala?: (id: string) => void;
  /**
   * O que a captura diria por baixo (o tradutor do outro sentido baixando, um aviso do microfone): a
   * tela do intérprete a cobre inteira, então a linha aparece aqui, na faixa do meio.
   */
  aviso?: string | null;
  /**
   * O PREPARO da captura, no lugar do `aviso` pronto: a tela escolhe a linha, e a instrução de instalar a voz que falta
   * vence o progresso do preparo (CONV-06; `avisoComAVozPrimeiro`). Presente, vence o `aviso`.
   */
  preparo?: ModelPrepState | null;
  /** O modo automático nesta conta (o entitlement `interpreteAutomatico`). Ausente = não aparece. */
  automatico?: AutomaticoNoPlano;
  aoSair: () => void;
  aoFalharMicrofone?: (erro: unknown) => void;
  /** O botão de cada metade que abre a escolha dos idiomas (`direto.js:73`). */
  aoEscolherIdiomas?: (() => void) | undefined;
  /** Os Planos, a partir do aviso do cadeado (ausente no perfil protegido). */
  aoConhecerOPremium?: (() => void) | undefined;
  /** Abre Perfil › Avatar (o atalho de soletrar oferece quando o avatar não serve; ausente = não oferece). */
  aoEscolherOutroAvatar?: (() => void) | undefined;
  /** O botão "Janela flutuante" (Alt+L) da faixa; ausente onde o navegador não abre a janela. */
  janelaFlutuante?: JanelaFlutuanteDoInterprete | undefined;
  /** A conversa virtual existe neste aparelho; "Virtual" abre a folha dela. */
  comVirtual?: boolean;
  /**
   * O ASSISTENTE AO VIVO (Fase C3), a vista da página da instância da captura: marcas no que a outra pessoa diz,
   * "Como respondo?" junto da última fala dela (e Alt+R) e a correção da própria fala (opt-in). Ausente = nada dele.
   */
  assistente?: AssistenteDaJanela;
  /** "Ouvir" uma sugestão do "Como respondo?". */
  aoOuvirSugestao?: (texto: string, lang: string | undefined, lenta: boolean) => void;
  /**
   * "PRATICAR A CONVERSA": a metade da pessoa fala o idioma que ela aprende (`falaDoMeu`) e a fala dela ganha a correção
   * gentil. Praticando, a conversa é por toque (o idioma não separa as duas pessoas). Ausente = a prática não aparece.
   */
  pratica?: PraticaNaConversa;
}) {
  /* Com `parciais_vivos` o estado guarda só o 1º texto do parcial; o texto em curso vem do armazém (ver `parcialVivo.ts`). */
  const falas = useFalasDoEstadoComParcialVivo(falasDoEstado);
  const praticando = praticandoAgora(pratica);
  /* Praticando, a metade da pessoa FALA o idioma que ela aprende e segue OUVINDO no dela. */
  const idiomasDaConversa: IdiomasDoInterprete =
    praticando && pratica ? { ...idiomas, falaDoMeu: pratica.idioma } : idiomas;
  const idiomasRef = useRef(idiomasDaConversa);
  idiomasRef.current = idiomasDaConversa;
  const microfoneRef = useRef(microfone);
  microfoneRef.current = microfone;
  const conferirRef = useRef(conferirAntesDeLer);
  conferirRef.current = conferirAntesDeLer;
  const aoFalharRef = useRef(aoFalharMicrofone);
  aoFalharRef.current = aoFalharMicrofone;

  /* O CONTROLE nasce no efeito, e não no render: no StrictMode o efeito monta, desmonta e monta de
     novo — um controle criado no render seria desligado na primeira desmontagem e ficaria morto. */
  const controleRef = useRef<ControleDoInterprete | null>(null);
  const vozRef = useRef<VozDaNuvem | null>(null);
  /* Os lados podem ter sido trocados na tela pronta: a conversa já abre assim. */
  const [estado, setEstado] = useState<EstadoDoControle>(() =>
    estadoDaTela().trocados ? { ...ESTADO_DA_TELA, trocados: true } : ESTADO_DA_TELA,
  );
  /* OS AVATARES (atrás da flag `avatar_3d`; sem ela este hook é inerte e a tela é a de sempre). */
  const avatares = useAvataresDoInterprete({
    estado,
    layout,
    idiomaDaOutra: idiomasDaConversa.outro || estado.detectado,
    aoEscolherOutroAvatar,
  });
  const ponteDoAvatar = avatares.ponte;
  /* A VOZ DE CADA PESSOA (atrás da flag `interprete_voz_por_falante`; sem ela é inerte: nenhuma rota, nenhuma estimativa). */
  const [vozesDoInterprete] = useState(() => criarVozesDoInterprete());
  useEffect(() => () => vozesDoInterprete.esquecer(), [vozesDoInterprete]);
  const destravarDoAvatar = avatares.destravar;
  const velocidadeRef = useRef(velocidade);
  velocidadeRef.current = velocidade;
  const semVozRef = useRef(semVoz);
  semVozRef.current = semVoz;
  /* A VOZ DO SITE só entra onde a do aparelho não toca: com voz nativa, o aparelho lê sem ir à rede. */
  const comVozDoSite = semVoz && vozDoSite;
  /* A lista de idiomas com voz pode crescer (o GET da função responde depois): a tela acompanha. */
  useSyncExternalStore(
    aoMudarIdiomasDaVozDoQuest,
    () => idiomasDaVozDoQuest().join(),
    () => '',
  );
  useEffect(() => {
    if (comVozDoSite) void atualizarIdiomasDaVozDoQuest();
  }, [comVozDoSite]);
  /* A lista de vozes do aparelho chega depois da tela, e muda quando a pessoa instala uma voz. */
  useVozesDoAparelho();
  /**
   * O APARELHO TEM VOZ, MAS NÃO A DESTE IDIOMA (o Windows sem o pacote de chinês): o motor não lê com
   * voz de outro idioma, e a tela precisa dizer isso em vez de prometer leitura. Com a voz natural no
   * plano, quem lê é a nuvem, que não depende das vozes do aparelho.
   */
  const semVozDoIdioma = (idioma: string) => !semVoz && !vozNaturalDisponivel && faltaVozNoAparelho(idioma);
  /** Este idioma não é lido em voz alta aqui: a tradução dele fica em texto. */
  const mudo = (idioma: string) =>
    !!idioma && ((semVoz && !(comVozDoSite && vozDoQuestFala(idioma))) || semVozDoIdioma(idioma));

  useEffect(() => {
    /* Com a voz natural, cada fala pergunta pela voz escolhida do idioma dela: a do aparelho, se a
       pessoa escolheu uma; senão a nuvem (`motorPorPreferencia.ts`). */
    const voz = comVozDoSite
      ? criarVozDoQuest()
      : vozNaturalDisponivel
        ? criarMotorPorPreferencia({ nuvem: criarVozDaNuvem() })
        : null;
    const velocidadeInicial = velocidadeRef.current;
    const controle = criarControleDoInterprete({
      idiomas: () => idiomasRef.current,
      microfone: {
        abrir: () => microfoneRef.current.abrir(),
        fechar: () => microfoneRef.current.fechar(),
      },
      motor: () => ponteDoAvatar.envolver(voz ?? (semVozRef.current ? MOTOR_SEM_VOZ : motorDaFala())),
      nomeDoMotor: () =>
        comVozDoSite
          ? voz?.motorDaUltimaFala() === 'voz-da-nuvem'
            ? 'voz-do-site'
            : 'sem-voz'
          : semVozRef.current
            ? 'sem-voz'
            : (voz?.motorDaUltimaFala() ?? 'voz-do-aparelho'),
      ...(voz ? { destravarVoz: destravarDoAvatar(destravarVozDaNuvem) } : {}),
      ...(velocidadeInicial && velocidadeInicial !== 1 ? { opcoesDeFala: { rate: velocidadeInicial } } : {}),
      aoMudar: setEstado,
      conferirAntesDeLer: (idioma, motor) => conferirRef.current?.(idioma, motor) ?? false,
      /* A voz é de QUEM fala (o dono do lado), e não da metade da tela: trocar os lados não troca as vozes. */
      vozDoFalante: (lado, idiomaDaLeitura) =>
        vozesDoInterprete.idDaVoz(atualRef.current.trocados ? outro(lado) : lado, idiomaDaLeitura),
      medidorDeFalante: {
        precisa: (lado) => vozesDoInterprete.medidor.precisa(atualRef.current.trocados ? outro(lado) : lado),
        medir: (lado, pcm, taxa) =>
          vozesDoInterprete.medidor.medir(atualRef.current.trocados ? outro(lado) : lado, pcm, taxa),
      },
      aoFalharMicrofone: (erro) => {
        /* O microfone não abriu: a sugestão que esperava a fala não fica pendurada. */
        setEnsaio(null);
        aoFalharRef.current?.(erro);
      },
    });
    controleRef.current = controle;
    vozRef.current = voz;
    tempoAteAVoz.zerar();
    registrarPonte(controle);
    if (estadoDaTela().trocados && !controle.estado().trocados) controle.trocarLados();
    setEstado(controle.estado());
    if (voz) aquecerInterprete(); // libera o áudio da voz da nuvem antes do 1º toque (chave vozPorFrase)
    return () => {
      registrarPonte(null);
      controle.sair();
      /* O tempo até a voz desta conversa fica no aparelho (só números) para o /diagnostico. */
      tempoAteAVoz.guardar();
      if (controleRef.current === controle) controleRef.current = null;
    };
  }, [vozNaturalDisponivel, comVozDoSite, registrarPonte, ponteDoAvatar, destravarDoAvatar, vozesDoInterprete]);
  const atual = estado;
  const atualRef = useRef(atual);
  atualRef.current = atual;

  /* A conversa abre direto (`direto.js:8-14`). A tela pronta fica por baixo e se esconde
     enquanto esta está na frente; o toque que a abriu (um lado, ou a escuta do automático) começa aqui. */
  useLayoutEffect(() => {
    /* A conversa voltou ("Continuar gravando" no Encerrar): o que foi pedido para depois dela não vale mais. */
    mudarEstadoDaTela({ emCurso: true, depois: null });
    return () => mudarEstadoDaTela({ emCurso: false });
  }, []);
  useEffect(() => {
    /* Depois do efeito que cria o controle (e da segunda montagem do StrictMode). */
    const relogio = setTimeout(() => {
      const c = controleRef.current;
      const pedido = tomarPedidoDaConversa();
      if (!c || !pedido) return;
      if (pedido === 'ouvir') c.ouvir();
      else c.tocar(pedido);
    }, 0);
    return () => clearTimeout(relogio);
  }, []);

  /* "TROCAR OS LADOS" limpa as metades: as falas de antes da troca ficam só na lista (conversa-de-verdade, 1.1). */
  const [antesDaTroca, setAntesDaTroca] = useState<ReadonlySet<string>>(() => new Set());
  const falasDasMetades = useMemo(
    () => (antesDaTroca.size ? falas.filter((f) => !antesDaTroca.has(f.id)) : falas),
    [falas, antesDaTroca],
  );

  /** A fala sendo corrigida na conferência (a folha de edição aberta). */
  const [corrigindo, setCorrigindo] = useState<{ id: string; texto: string; lado: LadoDoInterprete } | null>(null);

  /* A TELA: a conversa abre sempre nas duas metades (`telas2.js:170-182`); a lista é uma escolha da vez. */
  const [tela, setTela] = useState<TelaDoInterprete>('frente');
  const alternarTela = () => setTela(tela === 'frente' ? 'conversa' : 'frente');
  const totalDeFinais = useMemo(
    () => falas.filter((f) => f.lado && !f.isPartial && f.originalText.trim()).length,
    [falas],
  );

  /* O MODO. Quem tem o automático começa nele (decisão do dono), a menos que tenha escolhido o toque
     da última vez. Sem ele no plano, é sempre por toque. */
  const [modoEscolhido, setModo] = useState<ModoDaConversa>(() =>
    automatico === 'disponivel' ? (modoGuardado() ?? 'automatico') : 'toque',
  );
  useEffect(() => {
    if (automatico !== 'disponivel') setModo('toque');
  }, [automatico]);
  /* "DETECTAR": o idioma da outra pessoa chega vazio e só o automático o mede; o toque fica fechado. */
  const detectar = !idiomas.outro;
  /* Praticando, a conversa é por TOQUE: as duas pessoas falam o mesmo idioma, e só o toque diz quem falou. */
  const modo: ModoDaConversa = detectar ? 'automatico' : praticando ? 'toque' : modoEscolhido;
  /** O aviso do cadeado fica na tela, com o botão dos Planos (`telas2.js:260-262`). */
  const [cadeado, setCadeado] = useState(false);
  /** Tocou em "Automático" com o "Detectar" ligado: a faixa diz por que o toque não abre. */
  const [presoNoDetectar, setPresoNoDetectar] = useState(false);
  /** Tocou em "Automático" praticando, ou em "Praticar" sem o idioma da outra pessoa: a faixa diz por quê. */
  const [presoNaPratica, setPresoNaPratica] = useState<'toque' | 'sem-idioma' | null>(null);
  /* A prática ligou com o automático ouvindo: a escuta para (o modo agora é o toque, e o idioma da pessoa mudou). */
  useEffect(() => {
    if (!praticando) {
      setPresoNaPratica((p) => (p === 'toque' ? null : p));
      return;
    }
    setPresoNaPratica(null);
    const c = controleRef.current;
    if (c && c.estado().automatico) c.parar();
  }, [praticando]);
  const praticaBotao = () => document.querySelector<HTMLElement>('[data-testid="praticar-conversa"]') ?? undefined;
  const alternarPratica = (botao?: HTMLElement) => {
    if (!pratica) return;
    if (!pratica.ligada && pratica.possivel !== 'ok') {
      setPresoNaPratica('sem-idioma');
      if (botao) tremer(botao);
      return;
    }
    /* Trocar o idioma no meio de uma fala fecha o microfone: a fala nova começa no idioma novo. */
    if (controleRef.current && controleRef.current.estado().fase !== 'parado') controleRef.current.parar();
    pratica.aoMudar(!pratica.ligada);
  };
  const trocarModo = () => {
    /* Trocar no meio da conversa fecha o microfone e cala a voz: o modo novo começa do zero. */
    if (controleRef.current && controleRef.current.estado().fase !== 'parado') controleRef.current.parar();
    const novo: ModoDaConversa = modo === 'automatico' ? 'toque' : 'automatico';
    setModo(novo);
    guardarModo(novo);
  };
  const noAutomatico = modo === 'automatico';
  /** "Ouvir a conversa" / "Parar": o botão único do automático. */
  const alternarEscuta = () => {
    const c = controleRef.current;
    if (!c) return;
    if (c.estado().automatico) c.parar();
    else c.ouvir();
  };

  /** Os idiomas como a TELA os mostra: no "Detectar", o da outra pessoa é o medido (vazio até ela falar). */
  const idiomasDaTela: IdiomasDoInterprete = {
    ...idiomasDaConversa,
    outro: idiomas.outro || (atual.detectado ? toBcp47(atual.detectado) || atual.detectado : ''),
  };
  /* O catálogo de vozes dos dois idiomas da conversa (uma vez por idioma; sem a flag, nada é pedido). */
  useEffect(() => {
    void vozesDoInterprete.precarregar([idiomasDaTela.meu, idiomasDaTela.outro]);
  }, [vozesDoInterprete, idiomasDaTela.meu, idiomasDaTela.outro]);
  const nomeDoIdioma = (lang: string, dono: LadoDoInterprete) =>
    detectar && dono === 'outro'
      ? lang
        ? t('{idioma} · detectado', { idioma: langLabel(lang) })
        : t('Detectando…')
      : langLabel(lang);

  /** EXPORTAR: o Markdown da conversa, baixado no aparelho (nada sai dele). */
  const exportar = () => {
    const titulo = t('Conversa de {data}', { data: data(new Date()) });
    /* O AUTOR de cada fala é o gravado nela (`dono`), o mesmo da lista; o idioma, o da pessoa. */
    const md = conversaEmMarkdown(falas, {
      titulo,
      rotulos: { meu: t('Você'), outro: t('A outra pessoa') },
      idiomas: {
        meu: langLabel(direcaoDoLado('meu', idiomasDaTela).fala),
        outro: langLabel(direcaoDoLado('outro', idiomasDaTela).fala) || t('Detectando…'),
      },
      donoDoLado: (lado) => (atualRef.current.trocados ? outro(lado) : lado),
    });
    baixarTexto(nomeDoArquivoDaConversa(titulo), md);
  };

  /* "FALAR ESTA" (a prática): a sugestão escolhida espera a PRÓXIMA fala da pessoa que COMEÇOU depois do toque (os ids
     que já existiam não contam, nem a parcial em andamento); essa fala fica ligada a ela, e a comparação aparece
     embaixo. `esperando`: a outra pessoa ainda fala — os lados não trocam no meio da fala dela. */
  const [ensaio, setEnsaio] = useState<Ensaio | null>(null);
  const ensaioRef = useRef(ensaio);
  ensaioRef.current = ensaio;
  const [ensaios, setEnsaios] = useState<ReadonlyMap<string, string>>(() => new Map());
  /** A metade da pessoa, no lado do MOTOR (com os lados trocados, a de cima). */
  const meuLadoAgora = (): LadoDoInterprete => ((controleRef.current?.estado().trocados ?? false) ? 'outro' : 'meu');

  const controle = {
    tocar: (lado: LadoDoInterprete) => {
      /* Tocar a metade da OUTRA pessoa enquanto a pessoa ia ler a sugestão: a leitura fica para trás. */
      if (lado !== meuLadoAgora() && ensaioRef.current?.fase === 'ouvindo') setEnsaio(null);
      controleRef.current?.tocar(lado);
    },
    repetir: () => controleRef.current?.repetir(),
    pararVoz: () => controleRef.current?.pararVoz(),
    trocarLados: () => controleRef.current?.trocarLados(),
    sair: () => controleRef.current?.sair(),
  };

  const sair = () => {
    controle.sair();
    aoSair();
  };
  /** Sem nada dito, o X volta para a tela de origem (`direto.js:94`) assim que a sessão
      encerra (quem navega é a tela pronta, que fica por baixo); com falas, o Encerrar decide antes. */
  const sairDaTela = () => {
    if (totalDeFinais === 0) mudarEstadoDaTela({ depois: 'voltar' });
    sair();
  };

  /* OS ATALHOS do computador. No celular não há teclado a ouvir. */
  const sairRef = useRef(sairDaTela);
  sairRef.current = sairDaTela;
  const noAutomaticoRef = useRef(noAutomatico);
  noAutomaticoRef.current = noAutomatico;
  const alternarEscutaRef = useRef(alternarEscuta);
  alternarEscutaRef.current = alternarEscuta;
  useEffect(() => {
    if (layout !== 'computador') return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const alvo = e.target as HTMLElement | null;
      if (alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName))) return;
      /* Com um diálogo por cima (os idiomas, o Encerrar), o teclado é dele: o Esc fecha o diálogo, e
         não a conversa. */
      if (document.querySelector('dialog[open]')) return;
      const tecla = e.key.toLowerCase();
      /* No automático não há lados a tocar: o 1 liga e desliga a escuta, e o 2 não faz nada. */
      if (tecla === '1') {
        if (noAutomaticoRef.current) alternarEscutaRef.current();
        else controle.tocar('meu');
      } else if (tecla === '2') {
        if (noAutomaticoRef.current) return;
        controle.tocar('outro');
      } else if (tecla === 'r') controle.repetir();
      else if (tecla === 'p') controle.pararVoz();
      else if (tecla === 'escape') sairRef.current();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `controle` só lê o ref
  }, [layout]);

  const vozNatural = !comVozDoSite && !!vozRef.current && vozRef.current.motorDaUltimaFala() === 'voz-da-nuvem';
  /* O que a faixa do meio diz da voz, no aparelho sem voz própria: quem é lido e quem fica em texto. */
  const idiomaDoLado = (lado: LadoDoInterprete) => direcaoDoLado(lado, idiomasDaTela, atual.trocados).fala;
  const mudos = (['meu', 'outro'] as const).filter((l) => mudo(idiomaDoLado(l)));
  /** O idioma sem voz NESTE aparelho (que tem as de outros): a faixa diz como instalar a dele. */
  const idiomaSemVoz = (['outro', 'meu'] as const).map(idiomaDoLado).find(semVozDoIdioma);
  /* A voz que falta vem ANTES do progresso do preparo (CONV-06): era trocada em 2 s pelo "Instalando o tradutor". */
  const aviso =
    preparo !== undefined
      ? avisoComAVozPrimeiro(preparo, idiomaSemVoz ? comoInstalarVoz(idiomaSemVoz) : null)
      : avisoDeFora;
  const rotuloDaVoz =
    mudos.length === 2
      ? t('Tradução em texto neste aparelho')
      : mudos.length === 1
        ? t('Voz em {comVoz} · {semVoz} em texto', {
            comVoz: langLabel(idiomaDoLado(outro(mudos[0]))),
            semVoz: langLabel(idiomaDoLado(mudos[0])),
          })
        : comVozDoSite
          ? t('Voz do site')
          : vozNatural
            ? comNomeDoPlano(t('Voz natural · Premium'), planoDeEntradaAgora())
            : t('Voz do aparelho');

  /** O que cada lado precisa para se desenhar, igual nas duas telas (frente a frente e conversa). */
  const dadosDoLado = (lado: LadoDoInterprete) => {
    const direcao = direcaoDoLado(lado, idiomasDaTela, atual.trocados);
    const historico = historicoDoInterprete(falasDasMetades, lado, {
      janela: JANELA_DO_HISTORICO,
      parcialDoOutro: chaveLigada('parcialTraduzido'),
    });
    /* No automático a escuta não é de um lado: as duas metades dizem o mesmo, cada uma virada para
       quem a lê. */
    const escutando = atual.automatico && atual.fase === 'ouvindo';
    const ouvindo = !atual.automatico && atual.fase === 'ouvindo' && atual.lado === lado;
    return {
      lado,
      direcao,
      nome: nomeDoIdioma(direcao.fala, atual.trocados ? outro(lado) : lado),
      historico,
      doOutro: historico.destaque,
      escutando,
      ouvindo,
      traduzindo: atual.fase === 'traduzindo' && (atual.automatico || atual.lado === lado),
      vozParaMim: !!atual.falando && !atual.falando.manual && atual.falando.lado === outro(lado),
      minhaAoVivo: ouvindo ? historico.parcial : undefined,
      atalho: lado === 'meu' ? '1' : '2',
      /* Quem está deste lado OUVE no idioma dele: sem voz para esse idioma, a tradução fica em texto. */
      semVozAqui: mudo(direcao.fala),
      /* E o que ESTE lado fala é lido para o outro, no idioma do outro. */
      semVozParaOOutro: mudo(idiomaDoLado(outro(lado))),
    };
  };
  type DadosDoLado = ReturnType<typeof dadosDoLado>;

  /** A dica de começo, enquanto ninguém falou, no que a voz promete neste aparelho. */
  const dicaDeComeco = (d: DadosDoLado) =>
    praticando && pratica && donoDe(d.lado) === 'meu'
      ? dicaDaPratica(pratica.idioma)
      : detectar && !atual.detectado
        ? donoDe(d.lado) === 'meu'
          ? t('Deixe a outra pessoa falar primeiro: o app descobre o idioma dela.')
          : t('Fale no seu idioma: o app descobre qual é e traduz.')
        : d.semVozParaOOutro
          ? noAutomatico
            ? t('Toque em Ouvir e conversem. O app reconhece quem fala qual idioma e mostra a tradução.')
            : t('Toque em Falar e fale. A tradução aparece do outro lado, em texto.')
          : noAutomatico
            ? t('Toque em Ouvir e conversem. O app reconhece quem fala qual idioma e lê a tradução em voz alta.')
            : t('Toque em Falar e fale. A tradução aparece do outro lado e é lida em voz alta.');

  /** A linha de estado de um lado (Ouvindo, Traduzindo, Lendo a tradução). */
  /** O reconhecimento ainda não está pronto: o número do preparo ("Preparando 37%"). */
  const preparando = typeof progressoDoPreparo === 'number';
  const textoDoPreparo = () =>
    t('Preparando {p}', { p: `${Math.max(0, Math.min(99, Math.round((progressoDoPreparo ?? 0) * 100)))}%` });
  const statusDoLado = (d: DadosDoLado) =>
    d.ouvindo || d.escutando
      ? abrindo
        ? t('Abrindo o microfone…')
        : preparando
          ? textoDoPreparo()
          : d.escutando
            ? t('Ouvindo a conversa…')
            : t('Ouvindo…')
      : d.traduzindo
        ? preparando
          ? textoDoPreparo()
          : t('Traduzindo…')
        : d.vozParaMim && !d.semVozAqui
          ? t('Lendo a tradução')
          : '';

  const tudo = historicoDoInterprete(falas, 'meu', { janela: Number.MAX_SAFE_INTEGER });
  /** Quem está nesta METADE agora (com os lados trocados, a de baixo é da outra pessoa). */
  const donoDe = (lado: LadoDoInterprete): LadoDoInterprete => (atual.trocados ? outro(lado) : lado);
  /** O AUTOR de uma fala: o gravado nela; a sessão antiga, sem ele, cai no cálculo pelo lado. */
  const autorDe = (item: { lado: LadoDoInterprete; dono?: LadoDoInterprete }): LadoDoInterprete =>
    item.dono ?? donoDe(item.lado);
  const metadeNova = (lado: LadoDoInterprete): MetadeDaConversa => {
    const d = dadosDoLado(lado);
    const direcaoDoOutro = direcaoDoLado(outro(lado), idiomasDaTela, atual.trocados);
    /* O que fica no meio da metade (`telas2.js:198-217`): a fala de quem está nela enquanto fala e
         depois de falar; a tradução do outro quando ela chega; no começo, a dica. */
    let frase: FraseDaMetade = { tipo: 'dica', texto: dicaDeComeco(d) };
    if (d.minhaAoVivo) frase = { tipo: 'fala', texto: d.minhaAoVivo.texto, lang: d.direcao.fala, aoVivo: true };
    else
      for (let i = d.historico.itens.length - 1; i >= 0; i--) {
        const item = d.historico.itens[i];
        if (item.traduzindo) continue;
        /* FORA DO PAR (conversa-de-verdade, 3.2): quem falou vê o pedido para repetir; quem ouve não vê nada dela. */
        /* CONFERINDO: quem falou vê o que o app entendeu e decide; quem ouve ainda não vê a tradução. */
        if (atual.conferindo === item.id) {
          if (!item.propria) continue;
          frase = {
            tipo: 'conferir',
            id: item.id,
            texto: item.original.trim(),
            lang: d.direcao.fala,
            aoLer: () => controleRef.current?.confirmarLeitura(item.id),
            aoCorrigir: () => setCorrigindo({ id: item.id, texto: item.original.trim(), lado }),
            aoDescartar: () => {
              controleRef.current?.descartarLeitura(item.id);
              aoDescartarFala?.(item.id);
            },
          };
          break;
        }
        if (item.foraDoPar) {
          if (!item.propria) continue;
          frase = {
            tipo: 'foraDoPar',
            id: item.id,
            texto: t('Não parece {idioma} — repetir?', { idioma: langLabelNaUI(d.direcao.fala) }),
            original: item.original.trim(),
            langDoOriginal: item.foraDoPar,
          };
          break;
        }
        frase = item.propria
          ? { tipo: 'fala', texto: item.original, lang: d.direcao.fala, aoVivo: false, id: item.id }
          : item.semTraducao
            ? /* Sem tradução (CEL-01): o motivo no lugar da tradução, e o original pequeno embaixo, como sempre. */
              {
                tipo: 'traducao',
                id: item.id,
                traducao:
                  item.semTraducao === 'sem-rota' ? t('Sem tradução neste aparelho') : t('Tradução indisponível agora'),
                original: item.original.trim(),
                lang: d.direcao.fala,
                langDoOriginal: direcaoDoOutro.fala,
              }
            : {
                tipo: 'traducao',
                id: item.id,
                traducao: item.traducao.trim() ? item.traducao : item.original,
                original: item.traducao.trim() ? item.original.trim() : '',
                lang: d.direcao.fala,
                langDoOriginal: direcaoDoOutro.fala,
              };
        break;
      }
    const avatar = avatares.doLado(lado);
    const soletracao = avatares.soletracaoDoLado(lado);
    const estadoNoTopo = avatares.estadoNoTopoDoLado(lado);
    return {
      ...(avatar ? { avatar } : {}),
      ...(soletracao ? { soletracao } : {}),
      ...(estadoNoTopo ? { estadoNoTopo } : {}),
      lado,
      dono: donoDe(lado),
      lang: d.direcao.fala,
      nome: d.nome,
      frase,
      status: statusDoLado(d),
      /* No toque, quem tocou é quem fala: o segundo toque é o "Terminei" (o microfone fecha na hora, sem esperar o
         silêncio de 2,5 s do turno). */
      rotulo: noAutomatico ? (atual.automatico ? t('Parar') : t('Ouvir')) : d.ouvindo ? t('Terminei') : t('Falar'),
      rotuloParaLeitor: noAutomatico
        ? atual.automatico
          ? t('Parar de ouvir a conversa')
          : t('Ouvir a conversa')
        : d.ouvindo
          ? t('Terminei de falar')
          : t('Falar em {idioma}', { idioma: d.nome }),
      ouvindo: noAutomatico ? d.escutando : d.ouvindo,
      aoFalar: noAutomatico ? alternarEscuta : () => controle.tocar(lado),
      semVoz: d.semVozAqui,
      podeRepetir: frase.tipo === 'traducao',
      lendo: d.vozParaMim,
      atalho: d.atalho,
    };
  };
  const avisoDoCadeado = cadeado && automatico === 'premium';

  /* O ASSISTENTE: "Como respondo?" responde à ÚLTIMA fala da outra pessoa (a metade e a lista mostram o botão nela). */
  let responderA: string | undefined;
  for (let i = tudo.itens.length - 1; i >= 0 && !responderA; i--)
    if (autorDe(tudo.itens[i]) === 'outro') responderA = tudo.itens[i].id;
  const pedirResposta = assistente?.recursos.comoRespondo ? assistente.pedirComoRespondo : undefined;

  /** A outra pessoa ainda está falando (o microfone na metade dela, a fala dela a caminho, ou a tradução dela sendo
      lida): trocar de lado agora cortaria a fala dela. */
  const outraOcupada = (): boolean => {
    const c = controleRef.current;
    if (!c) return false;
    const e = c.estado();
    const meuLado = meuLadoAgora();
    const ouvindoEu = e.fase === 'ouvindo' && !e.automatico && e.lado === meuLado;
    return (e.fase !== 'parado' && !ouvindoEu) || falas.some((f) => f.isPartial && f.lado && f.lado !== meuLado);
  };
  /** Abre (ou segue com) o microfone na metade da pessoa, e a sugestão passa a esperar a fala que começar agora. */
  const ouvirOEnsaio = (texto: string, lang: string | undefined) => {
    const c = controleRef.current;
    setEnsaio({ fase: 'ouvindo', texto, ...(lang ? { lang } : {}), antes: new Set(falas.map((f) => f.id)) });
    if (!c) return;
    const e = c.estado();
    const meuLado = meuLadoAgora();
    if (!(e.fase === 'ouvindo' && e.lado === meuLado && !e.automatico)) c.tocar(meuLado);
  };
  const ouvirOEnsaioRef = useRef(ouvirOEnsaio);
  ouvirOEnsaioRef.current = ouvirOEnsaio;
  const outraOcupadaRef = useRef(outraOcupada);
  outraOcupadaRef.current = outraOcupada;
  useEffect(() => {
    if (!ensaio) return;
    const c = controleRef.current;
    if (!c) return;
    if (ensaio.fase === 'esperando') {
      /* A fala dela chegou (e a tradução foi lida): agora os lados trocam. */
      if (!outraOcupadaRef.current()) ouvirOEnsaioRef.current(ensaio.texto, ensaio.lang);
      return;
    }
    const meuLado = meuLadoAgora();
    const novas = falas.filter((f) => !ensaio.antes.has(f.id) && f.lado === meuLado);
    const final = novas.find((f) => !f.isPartial && f.originalText.trim());
    if (final) {
      setEnsaios((m) => new Map(m).set(final.id, ensaio.texto));
      setEnsaio(null);
      return;
    }
    /* O microfone fechou sem fala nenhuma (o "terminei" sem falar, a permissão negada, o microfone que falhou): a
       sugestão não fica esperando para sempre. */
    if (c.estado().fase === 'parado' && !novas.length) setEnsaio(null);
  }, [falas, ensaio, atual]);
  /* A prática desligou: a sugestão que esperava a fala fica para trás. */
  useEffect(() => {
    if (!praticando) setEnsaio(null);
  }, [praticando]);
  const falarSugestao = (texto: string) => {
    const lang = assistente?.comoRespondo.estado !== 'fechado' ? assistente?.comoRespondo.lang : undefined;
    assistente?.fecharComoRespondo();
    /* A outra pessoa ainda fala: os lados NÃO trocam no meio da fala dela; a sugestão espera, e a tela diz. */
    if (outraOcupada()) setEnsaio({ fase: 'esperando', texto, ...(lang ? { lang } : {}) });
    /* Dentro do toque (o áudio do iPhone): o microfone abre já. */ else ouvirOEnsaio(texto, lang);
  };

  const naConversa: AssistenteNaConversa | undefined = assistente
    ? {
        marcas: assistente.marcas,
        correcoes: assistente.correcoes,
        ...(pedirResposta && responderA ? { responderA, aoComoRespondo: pedirResposta } : {}),
        comAtalho: layout === 'computador',
        ...(praticando && ensaio
          ? {
              ensaiando: {
                texto: ensaio.texto,
                ...(ensaio.lang ? { lang: ensaio.lang } : {}),
                esperando: ensaio.fase === 'esperando',
              },
              aoCancelarEnsaio: () => setEnsaio(null),
            }
          : {}),
        ...(ensaios.size ? { ensaios } : {}),
      }
    : undefined;
  /* Alt+R (Option+R no Mac), em todo aparelho com teclado: "Como respondo?" para a última fala da outra pessoa. */
  const responderRef = useRef<(() => void) | null>(null);
  responderRef.current = pedirResposta && responderA ? () => pedirResposta(responderA) : null;
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (!e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.code !== 'KeyR' || !responderRef.current) return;
      /* Digitando (Option+R escreve "®" no Mac) ou com um diálogo por cima, o teclado é deles. */
      const alvo = e.target as HTMLElement | null;
      if (alvo?.closest?.('input,select,textarea,[contenteditable="true"]')) return;
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      responderRef.current();
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, []);

  return (
    <ConversaDoPrototipo
      cima={metadeNova('outro')}
      baixo={metadeNova('meu')}
      escuta={
        noAutomatico
          ? {
              ouvindo: atual.automatico && atual.fase === 'ouvindo',
              rotulo: atual.automatico ? t('Parar') : t('Ouvir'),
              rotuloParaLeitor: atual.automatico ? t('Parar de ouvir a conversa') : t('Ouvir a conversa'),
              aoTocar: alternarEscuta,
              atalho: '1',
            }
          : undefined
      }
      {...(automatico !== 'oculto'
        ? {
            automatico: {
              ligado: noAutomatico,
              comCadeado: automatico === 'premium',
              aoTocar: (botao: HTMLElement) => {
                /* Praticando, o toque é o modo: nem o cadeado nem a oferta, só a nota de por quê. */
                if (praticando) {
                  setPresoNaPratica('toque');
                  tremer(botao);
                  return;
                }
                if (automatico !== 'disponivel') {
                  setCadeado(true);
                  tremer(botao);
                  return;
                }
                if (detectar) {
                  setPresoNoDetectar(true);
                  tremer(botao);
                  return;
                }
                trocarModo();
              },
            },
          }
        : {})}
      lista={{
        aberta: tela === 'conversa',
        bolhas: tudo.itens.map((item) => ({
          id: item.id,
          dono: autorDe(item),
          fala: item.original.trim(),
          traducao: item.traduzindo ? '…' : item.traducao,
          lang: item.idioma || direcaoDoLado(autorDe(item), idiomasDaTela).fala || undefined,
        })),
        aoAlternar: alternarTela,
        aoExportar: () => {
          if (totalDeFinais > 0) exportar();
        },
        podeExportar: totalDeFinais > 0,
      }}
      {...(pratica && pratica.possivel !== 'sem_idioma'
        ? { modos: [modoDaPratica(pratica, () => alternarPratica(praticaBotao()))] }
        : {})}
      voz={{ rotulo: rotuloDaVoz, natural: vozNatural, muda: mudos.length === 2 }}
      vozes={
        semVoz
          ? undefined
          : {
              lados: ladosDaVoz(idiomasDaTela).filter((l) => l.idioma),
              ...(vozesDoInterprete.ativo()
                ? {
                    porFalante: {
                      vozes: vozesDoInterprete,
                      /* A tradução do que UMA pessoa diz é lida no idioma da OUTRA. */
                      falantes: [
                        {
                          lado: 'meu' as const,
                          quem: t('o que você diz'),
                          idiomaDaLeitura: idiomasDaTela.outro,
                        },
                        {
                          lado: 'outro' as const,
                          quem: t('o que a outra pessoa diz'),
                          idiomaDaLeitura: idiomasDaTela.meu,
                        },
                      ],
                    },
                  }
                : {}),
            }
      }
      aviso={
        (preparando && (atual.fase === 'ouvindo' || atual.fase === 'traduzindo')
          ? t('Sua fala fica guardada e é traduzida quando o reconhecimento ficar pronto.')
          : null) ??
        aviso ??
        (presoNaPratica === 'sem-idioma'
          ? textoDaPraticaSemIdioma()
          : presoNaPratica === 'toque' && praticando
            ? textoDaPraticaNoToque()
            : avisoDaPratica(pratica)) ??
        (presoNoDetectar && detectar
          ? t('Para falar por toque, escolha o idioma da outra pessoa.')
          : avisoDoCadeado
            ? textoDoAutomaticoNoPlano()
            : idiomaSemVoz
              ? comoInstalarVoz(idiomaSemVoz)
              : detectar
                ? atual.detectado
                  ? ''
                  : t('O app descobre o idioma da outra pessoa quando ela falar.')
                : noAutomatico
                  ? t('Automático ligado: é só conversar. O app reconhece quem fala qual idioma.')
                  : '')
      }
      acaoDoAviso={
        !aviso && praticando && pratica?.correcao === 'sem_consentimento'
          ? { rotulo: t('Autorizar IA de nuvem'), aoTocar: pratica.aoAutorizar }
          : undefined
      }
      aoConhecerOPremium={
        avisoDoCadeado && !praticando && !aviso && aoConhecerOPremium && totalDeFinais === 0
          ? () => {
              mudarEstadoDaTela({ depois: 'planos' });
              sair();
            }
          : undefined
      }
      aoTrocarLados={() => {
        mudarEstadoDaTela({ trocados: !atual.trocados });
        /* As frases em exibição nas metades eram das pessoas que estavam nelas: com a troca, elas saem (a lista
           continua com tudo, cada fala com o autor de quando foi dita). */
        setAntesDaTroca(new Set(falas.map((f) => f.id)));
        controle.trocarLados();
      }}
      aoVirtual={
        comVirtual
          ? () => {
              /* A conversa virtual é outra sessão: esta encerra primeiro (sem falas, na hora; com falas,
                 o Encerrar pergunta se salva) e a tela pronta abre a folha em seguida, por cima da conversa. */
              mudarEstadoDaTela({ depois: 'virtual' });
              sair();
            }
          : undefined
      }
      aoEscolherIdioma={
        aoEscolherIdiomas
          ? () => {
              /* Trocar o idioma no meio de uma fala fecha o microfone: o idioma novo começa do zero. */
              if (controleRef.current && controleRef.current.estado().fase !== 'parado') controleRef.current.parar();
              aoEscolherIdiomas();
            }
          : undefined
      }
      aoRepetir={() => controle.repetir()}
      aoPararVoz={() => controle.pararVoz()}
      aoSair={sairDaTela}
      emDialogo
      comTrilho
      fase={atual.fase}
      assistente={naConversa}
      avatares={avatares.avatares}
      janelaFlutuante={janelaFlutuante}
    >
      {corrigindo && (
        <FolhaDeEdicao
          texto={corrigindo.texto}
          lang={direcaoDoLado(corrigindo.lado, idiomasDaTela, atual.trocados).fala}
          aoCancelar={() => setCorrigindo(null)}
          aoConfirmar={(novo) => {
            const direcao = direcaoDoLado(corrigindo.lado, idiomasDaTela, atual.trocados);
            controleRef.current?.corrigirAntesDeLer(corrigindo.id);
            aoCorrigirFala?.(corrigindo.id, novo, { de: direcao.de, para: direcao.para });
            setCorrigindo(null);
          }}
        />
      )}
      {assistente && (
        <ComoRespondoNaPagina
          assistente={assistente}
          aoOuvir={aoOuvirSugestao}
          {...(praticando ? { aoFalar: falarSugestao } : {})}
        />
      )}
    </ConversaDoPrototipo>
  );
}
