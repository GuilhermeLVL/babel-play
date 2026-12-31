import { makeCloze } from '@core';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Focus,
  Headphones,
  Highlighter,
  ListTree,
  Maximize2,
  Minimize2,
  Sparkles,
  Type,
  Users,
  X,
} from 'lucide-react';
import { type CSSProperties, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  type AnotacaoDeLeitura,
  citacaoDe,
  type CorDeAnotacao,
  MAX_CITACAO_POR_LIVRO_TRAZIDO,
  novaAnotacao,
  type TipoDeAnotacao,
} from '../../../core/leitura/anotacao';
import { type Area, type Caixa } from '../../../core/leitura/balaoDaTraducao';
import { diagnosticarPdf } from '../../../core/leitura/diagnosticoDoPdf';
import { OPCOES_PADRAO_DA_NARRACAO } from '../../../core/leitura/estilosDeLeitura';
import {
  colecaoW3C,
  nomeDeArquivo,
  paraCsvDePlanilha,
  paraMarkdown,
  paraTextoDoAnki,
} from '../../../core/leitura/exportar';
import {
  estadoDasFerramentas,
  type FerramentaDeIa,
  type JanelaDaCota,
  livroParaOParceiro,
} from '../../../core/leitura/ferramentasDeIa';
import type { OrigemDaSelecao } from '../../../core/leitura/leituraAssistida';
import { type ModoDaNarracao, MODOS_DA_NARRACAO, mostraConviteDaVozNatural } from '../../../core/leitura/narracao';
import { decidirNuvemDoLivro } from '../../../core/leitura/nuvemDoLivro';
import { CORES_DOS_TEMAS } from '../../../core/leitura/perfilDeLeitura';
import type { Retangulo } from '../../../core/leitura/posicaoDoCartao';
import { ancorar } from '../../../core/leitura/reancorar';
import { type ContextoDaPalavra, formaDeConsulta } from '../../../core/leitura/sentidoNoContexto';
import {
  FLAG_AUDIOLIVROS,
  FLAG_AUDIOLIVROS_NUVEM,
  FLAG_FRASE_POR_FRASE,
  FLAG_IA_AJUSTAR_NIVEL,
  FLAG_LEITOR_DESTAQUE_VOCAB,
  FLAG_LEITOR_MODO_TRADUCAO,
  FLAG_LEITOR_SELECAO_FIRME,
  FLAG_VISUAL_SINAL,
} from '../../../core/planos';
import { FLAG_VOZ_NATURAL } from '../../../core/vozNatural';
import { fetchDeck } from '../../../data/api';
import type { ModoDoParceiro } from '../../../data/rotas/parceiroDeLeitura';
import { buildGateway } from '../../../gateway';
import { getActiveProfile } from '../../../gateway/activeProfile';
import { quandoOcioso } from '../../../hooks/useCoberturaDoConteudo';
import { ficharCartao } from '../../../lib/adicionarAoDeck';
import { criarPonteDaVoz, type PonteDaVoz } from '../../../lib/avatar/ponteDaVoz';
import { consentiuNuvem } from '../../../lib/consentimentoDeNuvem';
import { getEntitlements } from '../../../lib/entitlements';
import { pedirMarcacaoPorTecla, teclaDeMarcacao } from '../../../lib/etiquetas/teclasDeMarcacao';
import { baixar, baixarTexto } from '../../../lib/exportacao/baixar';
import { useFlag } from '../../../lib/flags';
import { flagLigada } from '../../../lib/flagsCache';
import { t } from '../../../lib/i18n';
import type { ImagemDaPalavra } from '../../../lib/imagens/criterios';
import { buscarImagensDaPalavra } from '../../../lib/imagens/imagensDaPalavra';
import { useLangConfig } from '../../../lib/langConfig';
import { detectLanguage } from '../../../lib/langDetect';
import { baseLang, toBcp47 } from '../../../lib/languages';
import { type AcaoDoAtalho, acaoDoAtalho } from '../../../lib/leitor/atalhos';
import { audiolivroDoLivro } from '../../../lib/leitor/audiolivroDoLivro';
import { barramentoDaSelecao, montarTrecho } from '../../../lib/leitor/barramentoDaSelecao';
import {
  consentirNuvemNoLivro,
  consentiuNuvemNoLivro,
  EVENTO_DO_CONSENTIMENTO_DA_NUVEM,
  revogarNuvemNoLivro,
} from '../../../lib/leitor/consentimentoDaNuvem';
import { dicaDoElencoJaVista, marcarDicaDoElencoVista } from '../../../lib/leitor/dicaDoElenco';
import type { Localizacao } from '../../../lib/leitor/foliate/view.js';
import { lerEmVozAlta } from '../../../lib/leitor/lerEmVoz';
import { type InfoDoLivro, MotorDoLeitor } from '../../../lib/leitor/motor';
import { saidaComo } from '../../../lib/leitor/movimentoDoLeitor';
import { type AudioGravadoDoLivro, Narrador, type VistaDoNarrador } from '../../../lib/leitor/narrador';
import { atenderNarracao } from '../../../lib/leitor/pedidoDeNarracao';
import { paragrafoDoTrecho, retanguloDoTrecho } from '../../../lib/leitor/retanguloDoTrecho';
import {
  citacaoDoRange,
  ehUmaPalavra,
  fraseDoRange,
  ouvintesDoDocumentoFuncionam,
  ouvirGestos,
  palavraNoCursor,
  selecaoDoDocumento,
  vigiarSelecao,
} from '../../../lib/leitor/selecao';
import { guardarTraducao, lerTraducoesGuardadas } from '../../../lib/leitor/traducoesGuardadas';
import { lerAnotacoes } from '../../../lib/leitura/anotacaoDaFrase';
import { anotacoesDoLivro, type EstadoDaSincronizacao } from '../../../lib/livros/anotacoesDoLivro';
import type { LivroGuardado } from '../../../lib/livros/armazem';
import { carregarCatalogo } from '../../../lib/livros/catalogo';
import { livroParaOMotor } from '../../../lib/livros/fontesDoLivro';
import { idRemotoDoLivro } from '../../../lib/livros/idRemoto';
import { posicoes } from '../../../lib/livros/posicoesDoAparelho';
import { tetoDoLeitor } from '../../../lib/livros/quemLe';
import { readAgeProfile } from '../../../lib/profile';
import { perfilProtegido } from '../../../lib/protecaoDoMenor';
import { navegarPara } from '../../../lib/rotas';
import { reagirNoPalco } from '../../../lib/sinal/cenas';
import { guia } from '../../../lib/sinal/guia';
import { getVoicePref, speak } from '../../../lib/tts';
import { buildVocabWord, mtNoteFor, resolveWord } from '../../../lib/vocabWord';
import { haVozPara } from '../../../lib/voz/haVoz';
import { useVozesPreferidas, VOZ_DA_NUVEM, vozDaNuvemDisponivel, vozEmUso } from '../../../lib/voz/preferenciaDeVoz';
import { destravarVozDaNuvem } from '../../../lib/voz/vozDaNuvem';
import {
  carregarMotor,
  conviteDaVozNoAparelho,
  destravarVozNoAparelho,
  verificarArmazenamentoDaVoz,
  vozDoNarradorNoAparelho,
  vozNoAparelhoLe,
} from '../../../lib/voz/vozNoAparelho';
import type { VocabCard, VocabWord } from '../../../types';
import { BotaoDoAvatar, DicaDoAvatar } from '../../avatar/modo/BotaoDoAvatar';
import { useAvatarDoModo } from '../../avatar/modo/useAvatarDoModo';
import CoberturaDoConteudo from '../../CoberturaDoConteudo';
import { useOferecerEncaixe } from '../../shell/encaixeDaNavegacao';
import { toast } from '../../Toast';
import AvatarDoNarrador from './AvatarDoNarrador';
import BarraDaSelecao, { type TrechoSelecionado } from './BarraDaSelecao';
import BarraDoNarrador, { aoTeclarNoNarrador, PainelDaNarracao } from './BarraDoNarrador';
import type { EstadoDoDestaque } from './CamadaDeDestaque';
import CartaoDaPalavra from './CartaoDaPalavra';
import ConviteDaVozNoAparelho from './ConviteDaVozNoAparelho';
import DicaDoElenco from './DicaDoElenco';
import { etiquetaDaPalavra, HistoricoNaFolha } from './ganchosDaPalavra';
import GlosaDoLeitor from './GlosaDoLeitor';
import PainelDaTraducao from './PainelDaTraducao';
import PainelDeAnotacoes, { type FormatoDeExportacao } from './PainelDeAnotacoes';
import PainelDeFerramentas, { type AbaDeIa, tituloDaAbaDeIa } from './PainelDeFerramentas';
import PainelDeTipografia from './PainelDeTipografia';
import PainelDoElenco from './PainelDoElenco';
import PainelDoParceiro from './PainelDoParceiro';
import PainelDoSumario from './PainelDoSumario';

/* "Baixar este capítulo" puxa o código do CDN de áudio: só com o áudio gravado em uso (flag `audiolivros`). */
const BotaoBaixarCapitulo = lazy(() => import('./BotaoBaixarCapitulo'));
const CamadaDeSelecao = lazy(() => import('./CamadaDeSelecao'));
/* O balão da tradução (flag `leitor_modo_traducao`): só carrega com a flag ligada e uma seleção na tela. */
const BalaoDaTraducao = lazy(() => import('./BalaoDaTraducao'));
/* O "Ajustar nível" (flag `ia_ajustar_nivel`): o painel da fatia D só carrega com a flag ligada. */
const PainelAjustarNivel = lazy(() => import('./PainelAjustarNivel'));
/* O destaque por vocabulário e a prática do fim do capítulo (flag `leitor_destaque_vocab`): só carregam com ela ligada. */
const CamadaDeDestaque = lazy(() => import('./CamadaDeDestaque'));
/* As partículas que viram o que a narração diz (flag `visual_sinal`). */
const trazerOPalco = () => import('./PalcoDoAudiolivro');
const PalcoDoAudiolivro = lazy(trazerOPalco);
const PraticaDoCapitulo = lazy(() => import('./PraticaDoCapitulo'));
import { aoAjustarNivelDoBalao } from './aoAjustarNivelDoBalao';
import { useElencoDoLivro } from './useElencoDoLivro';
import { useFatosDasFerramentas } from './useFatosDasFerramentas';
import { useModoImersivo } from './useModoImersivo';
import { usePerfilDeLeitura } from './usePerfilDeLeitura';

type Painel = 'sumario' | 'tipografia' | 'anotacoes' | 'narracao' | 'ia';

/* As escolhas do narrador ficam no aparelho (como o perfil de leitura). */
/** O painel sai por onde entrou: ao lado da página, ou para baixo quando é folha (a mesma largura do CSS, `leitor.css`). */
const sairDoPainel = saidaComo(() => (window.matchMedia?.('(max-width: 900px)').matches ? 'folha' : 'gaveta'));

const LS_MODO = 'leitor:narracao:modo';
const LS_SEGUIR = 'leitor:narracao:seguir';
/* Os desenhos em partículas durante a narração: ligados por padrão no desenho do Sinal. */
const LS_PALCO = 'leitor:narracao:desenhos';
/* "Mostrar tradução das palavras novas": desligado por padrão, guardado neste aparelho. */
const LS_GLOSA = 'leitor:glosa';
const LS_MODO_TRADUCAO = 'leitor:modo-traducao';
/* O destaque por vocabulário e "virar a página marca como conhecidas": ambos desligados por padrão, neste aparelho. */
const LS_DESTAQUE = 'leitor:destaque-vocab';
const LS_PAGINAR_MARCA = 'leitor:paginar-marca-conhecidas';
const lerLocal = (chave: string): string | null => {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
};
const gravarLocal = (chave: string, valor: string) => {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
};
const VISTA_PARADA: VistaDoNarrador = {
  fase: 'parada',
  indice: 0,
  total: 0,
  frase: '',
  opcoes: OPCOES_PADRAO_DA_NARRACAO,
  sono: null,
};

interface Selecao {
  trecho: TrechoSelecionado;
  /** O trecho é uma palavra só: a barra oferece "Ver a palavra". */
  palavra?: { range: Range; indice: number };
  cfi: string;
  citacao: AnotacaoDeLeitura['alvo']['citacao'];
  capitulo: string;
  /** O trecho na janela do app e o parágrafo dele (o balão da tradução, flag `leitor_modo_traducao`). */
  rect?: Caixa | null;
  paragrafo?: string;
}

interface PalavraAberta {
  vocab: VocabWord;
  mtNote: string | null;
  frase: string;
  idioma: string;
  cfi: string;
  citacao: AnotacaoDeLeitura['alvo']['citacao'];
  capitulo: string;
  /** A palavra está num link EXTERNO do livro: a folha oferece "Abrir link" (o capítulo nunca navega). */
  link?: string;
  /** A palavra na frase (escolhe a forma consultada e a ordem dos sentidos) e a forma consultada. */
  contexto: ContextoDaPalavra;
  forma: string;
  /** Onde a palavra está na janela do app, para o cartão ficar perto sem cobri-la. */
  ancora: Retangulo | null;
  /** Aberta pelo teclado: o foco vai ao cartão e, ao fechar, volta à palavra. */
  porTeclado: boolean;
  range: Range;
  /** As imagens da palavra; ausente no perfil protegido (nada de imagem externa para menor). */
  imagens?: { lista: ImagemDaPalavra[]; carregando: boolean };
}

/** O retângulo do trecho na janela do APP: o do documento do capítulo somado ao do iframe dele. */
function retanguloNaJanela(range: Range): Retangulo | null {
  try {
    const r = range.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    const quadro = range.startContainer.ownerDocument?.defaultView?.frameElement?.getBoundingClientRect();
    const dx = quadro?.left ?? 0;
    const dy = quadro?.top ?? 0;
    return { top: r.top + dy, left: r.left + dx, bottom: r.bottom + dy, right: r.right + dx };
  } catch {
    return null;
  }
}

const novoId = () =>
  (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(
    /[^A-Za-z0-9_-]/g,
    '',
  );

/** O evento nasceu dentro do texto do livro (o documento de um capítulo, não a barra do app)? */
const dentroDoLivro = (alvo: EventTarget | null) =>
  !!alvo && (alvo as Node).ownerDocument != null && (alvo as Node).ownerDocument !== document;

const ehCampo = (alvo: EventTarget | null) =>
  alvo instanceof Element && !!alvo.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');

/** O id que o deck recebe como origem (`origin_kind = 'livro'`); acima de 64 caracteres o servidor não aceita. */
/** A origem do cartão no deck (`livro:<id>`), com o id que o servidor pode ver (`idRemoto.ts`: nunca o hash do arquivo). */
const origemNoDeck = async (livroId: string) => {
  const id = await idRemotoDoLivro(livroId).catch(() => null);
  return id && `livro:${id}`.length <= 64 ? `livro:${id}` : undefined;
};

/**
 * O LEITOR DE UM LIVRO (L2): o motor (foliate-js/PDF.js), a barra de cima (voltar, sumário e busca,
 * aparência, anotações), o pé (página anterior/seguinte, progresso), a barra do trecho selecionado e a
 * folha da palavra. Posição por CFI a cada virada; anotações no aparelho e, com conta, na nuvem.
 */
export default function LeitorDoLivro({
  livroId,
  aoVoltar,
  aoConhecerPlanos,
  aoEscolherAvatar,
  rotuloDoVoltar,
}: {
  livroId: string;
  aoVoltar: () => void;
  aoConhecerPlanos?: () => void;
  /** Leva a Perfil › Avatar (escolher outro ou trazer o seu). Ausente onde o Perfil não existe. */
  aoEscolherAvatar?: () => void;
  /** O texto do botão de voltar (padrão: "Estante"; aberto pelo catálogo: "Voltar"). */
  rotuloDoVoltar?: string;
}) {
  const hospedeiro = useRef<HTMLDivElement>(null);
  const motorRef = useRef<MotorDoLeitor | null>(null);
  /* A busca, o sino e o avatar da navegação simples moram na barra do leitor (o cabeçalho do app sai de cima). */
  const encaixeDaNavegacao = useOferecerEncaixe();
  const imersivo = useModoImersivo();
  const moverPonteiroRef = useRef(imersivo.aoMoverPonteiro);
  moverPonteiroRef.current = imersivo.aoMoverPonteiro;
  const [estado, setEstado] = useState<'carregando' | 'pronto' | 'sem-livro' | 'erro'>('carregando');
  const [info, setInfo] = useState<InfoDoLivro | null>(null);
  const [guardado, setGuardado] = useState<LivroGuardado | null>(null);
  const [idioma, setIdioma] = useState('');
  const [local, setLocal] = useState<Localizacao | null>(null);
  const [painel, setPainel] = useState<Painel | null>(null);
  const [perfil, mudarPerfil, restaurarPerfil] = usePerfilDeLeitura();
  const [anotacoes, setAnotacoes] = useState<AnotacaoDeLeitura[]>([]);
  const [naoLocalizadas, setNaoLocalizadas] = useState<Set<string>>(new Set());
  const [sinc, setSinc] = useState<EstadoDaSincronizacao | 'carregando'>('carregando');
  const [selecao, setSelecao] = useState<Selecao | null>(null);
  /* A barra do trecho saiu: o barramento da seleção também (as alças e quem assina param). */
  useEffect(() => {
    if (!selecao) barramentoDaSelecao.limpar();
  }, [selecao]);
  const [palavra, setPalavra] = useState<PalavraAberta | null>(null);
  const palavraRef = useRef<PalavraAberta | null>(null);
  palavraRef.current = palavra;
  const [noDeck, setNoDeck] = useState<Set<string>>(new Set());
  const [avisoPdf, setAvisoPdf] = useState<string | null>(null);
  const [anuncio, setAnuncio] = useState('');
  /* ── as ferramentas de IA (painel "IA") ── */
  const [iaAba, setIaAba] = useState<AbaDeIa>('lista');
  const [modoDoParceiro, setModoDoParceiro] = useState<ModoDoParceiro | undefined>();
  const [cotaEsgotada, setCotaEsgotada] = useState<Partial<Record<FerramentaDeIa, JanelaDaCota>>>({});
  /** O trecho que a IA usa depois que a barra da seleção fecha (a seleção segue marcada no livro). */
  const [trechoDaIa, setTrechoDaIa] = useState<TrechoSelecionado | null>(null);
  const fatos = useFatosDasFerramentas(cotaEsgotada);
  const estadosDeIa = estadoDasFerramentas(fatos);
  /* Uma seleção nova vale mais que a guardada; fechar o painel esquece a guardada. */
  useEffect(() => {
    if (selecao || painel !== 'ia') setTrechoDaIa(null);
  }, [selecao, painel]);
  /* ── o modo tradução (flag `leitor_modo_traducao`): o balão da tradução junto do trecho ── */
  const balaoLigado = useFlag(FLAG_LEITOR_MODO_TRADUCAO);
  const ajustarNivelLigado = useFlag(FLAG_IA_AJUSTAR_NIVEL);
  const [modoTraducao, setModoTraducao] = useState(() => lerLocal(LS_MODO_TRADUCAO) === '1');
  const [balaoAberto, setBalaoAberto] = useState(false);
  const [comandoDoBalao, setComandoDoBalao] = useState<{ acao: AcaoDoAtalho; n: number } | null>(null);
  const [incluirTraducoes, setIncluirTraducoes] = useState(false);
  const selecaoRef = useRef<Selecao | null>(null);
  selecaoRef.current = selecao;
  const balaoLigadoRef = useRef(false);
  balaoLigadoRef.current = balaoLigado;
  /* Outra seleção, outro balão: o pedido manual de "Traduzir" vale só para o trecho em que foi feito. */
  useEffect(() => setBalaoAberto(false), [selecao?.cfi]);
  const [ttsSpeed, setTtsSpeed] = useState(1);
  /* ── a narração (L3) ── */
  const narradorRef = useRef<Narrador | null>(null);
  const [narracaoAberta, setNarracaoAberta] = useState(false);
  const sinal = useFlag(FLAG_VISUAL_SINAL);
  const [comDesenhos, setComDesenhos] = useState(() => lerLocal(LS_PALCO) !== '0');
  const mudarDesenhos = (v: boolean) => {
    setComDesenhos(v);
    gravarLocal(LS_PALCO, v ? '1' : '0');
  };
  const [vistaNarrador, setVistaNarrador] = useState<VistaDoNarrador>(VISTA_PARADA);
  const [modoNarracao, setModoNarracao] = useState<ModoDaNarracao>(() => {
    const m = lerLocal(LS_MODO) as ModoDaNarracao | null;
    return m && MODOS_DA_NARRACAO.includes(m) ? m : 'original';
  });
  const [seguirNarracao, setSeguirNarracao] = useState(() => lerLocal(LS_SEGUIR) !== '0');
  const [glosaLigada, setGlosaLigada] = useState(() => lerLocal(LS_GLOSA) === '1');
  const glosaAoCarregar = useRef<(() => void) | null>(null);
  /* ── o destaque por vocabulário (flag `leitor_destaque_vocab`) ── */
  const destaqueNaFlag = useFlag(FLAG_LEITOR_DESTAQUE_VOCAB);
  const [destaqueLigado, setDestaqueLigado] = useState(() => lerLocal(LS_DESTAQUE) === '1');
  const [paginarMarca, setPaginarMarca] = useState(() => lerLocal(LS_PAGINAR_MARCA) === '1');
  const [estadoDoDestaque, setEstadoDoDestaque] = useState<EstadoDoDestaque | null>(null);
  const destaqueAoCarregar = useRef<(() => void) | null>(null);
  /* As palavras de cada capítulo para a prática do fim: as mais repetidas e as que a pessoa tocou, por seção. */
  const candidatasPorSecao = useRef(new Map<number, string[]>());
  const tocadasPorSecao = useRef(new Map<number, string[]>());
  const [pratica, setPratica] = useState<{ candidatas: string[]; tocadas: string[] } | null>(null);
  /** A narração acabou de virar a página: o caret que a navegação põe não é toque na palavra. */
  const ignorarToquesAte = useRef(0);
  useVozesPreferidas(); // a voz escolhida em outra tela (ou na conta) vale aqui
  const langConfig = useLangConfig();
  const gateway = useMemo(() => buildGateway({ profile: getActiveProfile(), cloudConsent: consentiuNuvem }), []);
  const repo = useMemo(() => anotacoesDoLivro(livroId), [livroId]);
  const idiomaRef = useRef('');
  idiomaRef.current = idioma || baseLang(langConfig.studying);
  /* A COBERTURA do capítulo em exibição: os parágrafos da seção, lidos uma vez por capítulo (a conta é do hook). */
  const secaoAtual = local?.section?.current;
  /* A página visível (para "virar a página marca como conhecidas"): só muda quando a posição muda. */
  const paginaVisivel = useMemo(() => (local ? { range: local.range, fracao: local.fraction } : null), [local]);
  const secaoRef = useRef<number | undefined>(undefined);
  secaoRef.current = secaoAtual;
  const aoEstadoDoDestaque = useCallback((e: EstadoDoDestaque) => {
    setEstadoDoDestaque(e);
    if (secaoRef.current !== undefined) candidatasPorSecao.current.set(secaoRef.current, e.candidatas);
  }, []);
  /* WEBKIT: sem ouvinte no capítulo, uma tecla digitada com o foco DENTRO do iframe não chega ao app (nem o Esc que
     fecha o cartão). Ao abrir o cartão, o foco sai do iframe e vai para o cartão, que trata o Esc. (A raiz do leitor
     é sombra fechada: não dá para olhar o iframe por dentro, então se vê só que o foco está no livro.) */
  const semOuvintesNoLivro = useRef(false);
  useEffect(() => {
    if (!palavra || !semOuvintesNoLivro.current) return;
    const quadro = requestAnimationFrame(() => {
      const foco = document.activeElement;
      if (!foco || !hospedeiro.current?.contains(foco)) return;
      document.querySelector<HTMLElement>('.cartao-palavra')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(quadro);
  }, [palavra]);
  /* As palavras tocadas em cada capítulo. */
  useEffect(() => {
    const w = palavra?.vocab.word;
    const sec = secaoRef.current;
    if (!destaqueNaFlag || !w || sec === undefined) return;
    const l = tocadasPorSecao.current.get(sec) ?? [];
    if (!l.includes(w)) tocadasPorSecao.current.set(sec, [...l, w]);
  }, [palavra?.vocab.word, destaqueNaFlag]);
  /* Terminou um capítulo (a seção mudou para a frente): oferece a prática das palavras dele. Nunca começa sozinha. */
  const secaoAnterior = useRef<number | undefined>(undefined);
  useEffect(() => {
    const antes = secaoAnterior.current;
    secaoAnterior.current = secaoAtual;
    if (!destaqueNaFlag || !destaqueLigado || antes === undefined || secaoAtual === undefined || secaoAtual <= antes) {
      return;
    }
    const candidatas = candidatasPorSecao.current.get(antes) ?? [];
    const tocadas = tocadasPorSecao.current.get(antes) ?? [];
    setPratica(candidatas.length || tocadas.length ? { candidatas, tocadas } : null);
  }, [secaoAtual, destaqueNaFlag, destaqueLigado]);
  const [trechosDaSecao, setTrechosDaSecao] = useState<string[] | null>(null);
  useEffect(() => {
    setTrechosDaSecao(
      estado === 'pronto' && !info?.ehPdf ? (motorRef.current?.secaoAtual()?.paragrafos ?? null) : null,
    );
  }, [secaoAtual, estado, info?.ehPdf]);
  /* O ELENCO (flag `avatar_elenco`): voz por personagem e emoção por frase. Sem a flag nada disto age. */
  const elenco = useElencoDoLivro({
    livroId,
    origem: guardado?.origem,
    idiomaDoLivro: idiomaRef.current,
    aoMudar: () => narradorRef.current?.definirElenco(),
    antesDeExperimentar: () => {
      const n = narradorRef.current;
      if (n && n.vista.fase !== 'parada') n.parar(); // a amostra e a narração não falam ao mesmo tempo
    },
  });
  /* O elenco em destaque: o botão "Elenco" abre o painel da narração com o elenco no topo; "Voz e modo" abre como
     sempre. A dica da primeira vez some ao dispensar (lembrado no aparelho). */
  const [elencoNoTopo, setElencoNoTopo] = useState(false);
  const [dicaDoElencoVista, setDicaDoElencoVista] = useState(dicaDoElencoJaVista);
  const temElenco = elenco.disponivel && elenco.personagens.length > 0;
  const abrirElenco = () => {
    marcarDicaDoElencoVista();
    setDicaDoElencoVista(true);
    setElencoNoTopo(true);
    setPainel('narracao');
  };
  const elencoRef = useRef(elenco);
  elencoRef.current = elenco;
  /* O AVATAR NA NARRAÇÃO (flag `avatar_3d`, sem exigir o elenco): o mesmo controle de todos os modos. A ponte liga a boca
     à voz que lê a frase; desligada, o motor segue como veio. */
  const avatar = useAvatarDoModo('livro', { aoEscolherMeuAvatar: aoEscolherAvatar });
  const ponteRef = useRef<PonteDaVoz | null>(null);
  ponteRef.current ??= criarPonteDaVoz();
  const ponte = ponteRef.current;
  const avatarNaTela = narracaoAberta && avatar.ativo;
  /* As partículas: ao lado da página enquanto há narração; fora dela, dentro do cartão da palavra tocada. */
  const palcoAoLado = sinal && comDesenhos && narracaoAberta && !painel && !avatarNaTela;
  /* O palco vem antes de a pessoa pedir para ouvir: chegando depois da barra do narrador, ele mudava o texto de lugar pela
     segunda vez, meio segundo após a primeira. */
  const palcoPossivel = sinal && comDesenhos && estado === 'pronto';
  useEffect(
    () => (palcoPossivel ? quandoOcioso(() => void trazerOPalco().catch(() => {})) : undefined),
    [palcoPossivel],
  );
  const desenhos = sinal ? { ligados: comDesenhos, aoMudar: mudarDesenhos } : undefined;
  useEffect(() => {
    ponte.ativar(avatarNaTela);
  }, [ponte, avatarNaTela]);
  useEffect(() => () => ponte.dispose(), [ponte]);
  /* O AUDIOLIVRO PRÉ-GERADO (flag `audiolivros`): só para livro do catálogo com áudio publicado e visível para quem lê
     (`audiolivroDoLivro`). Desligada a flag, nada é lido nem baixado; o narrador lê com a voz do aparelho. */
  const audiolivrosLigados = useFlag(FLAG_AUDIOLIVROS);
  /* FRASE POR FRASE no audiolivro (openspec `repetir-e-pausar-por-frase` 5.2): só com `audiolivros` E `frase_por_frase`. */
  const frasePorFraseLigada = useFlag(FLAG_FRASE_POR_FRASE);
  /* SELEÇÃO FIRME (openspec `leitura-assistida`, Fatia A): lida na hora do gesto, por ref, porque o documento do capítulo guarda o fechamento. */
  const selecaoFirme = useFlag(FLAG_LEITOR_SELECAO_FIRME);
  const selecaoFirmeRef = useRef(false);
  selecaoFirmeRef.current = selecaoFirme;
  /* A NUVEM DE VOZ E O LIVRO DA PESSOA (flag `audiolivros_nuvem`): com a flag ligada, nenhuma frase de livro trazido
     sai do aparelho sem o consentimento POR LIVRO, e nunca no perfil protegido (`core/leitura/nuvemDoLivro.ts`).
     Lido por ref na hora de falar: a decisão muda sem recriar o narrador. */
  const nuvemDoLivroLigada = useFlag(FLAG_AUDIOLIVROS_NUVEM);
  const [, setVersaoDoConsentimento] = useState(0);
  useEffect(() => {
    const refazer = () => setVersaoDoConsentimento((v) => v + 1);
    window.addEventListener(EVENTO_DO_CONSENTIMENTO_DA_NUVEM, refazer);
    return () => window.removeEventListener(EVENTO_DO_CONSENTIMENTO_DA_NUVEM, refazer);
  }, []);
  const nuvemDoLivro = decidirNuvemDoLivro({
    origem: guardado?.origem,
    flagNuvemDoLivro: nuvemDoLivroLigada,
    protegido: perfilProtegido(),
    consentiuNesteLivro: consentiuNuvemNoLivro(livroId),
  });
  const nuvemDoLivroRef = useRef(nuvemDoLivro);
  nuvemDoLivroRef.current = nuvemDoLivro;
  const audioGravadoRef = useRef<AudioGravadoDoLivro | null>(null);
  useEffect(() => {
    let vivo = true;
    audioGravadoRef.current = null;
    if (!audiolivrosLigados || !guardado) return;
    void audiolivroDoLivro({
      livroId,
      origem: guardado.origem,
      flagLigada: audiolivrosLigados,
      teto: tetoDoLeitor(readAgeProfile()),
      catalogo: carregarCatalogo,
    }).then((a) => {
      if (vivo) audioGravadoRef.current = a;
      else a?.reprodutor.destruir();
    });
    return () => {
      vivo = false;
    };
  }, [audiolivrosLigados, guardado, livroId]);
  const toqueEmAnotacao = useRef(0);
  const capituloRef = useRef('');
  capituloRef.current = local?.tocItem?.label?.trim() ?? '';

  /* ── anotações: ancorar (CFI → citação → "não localizada") e desenhar ── */
  const ancorarEDesenhar = useCallback(
    async (lista: AnotacaoDeLeitura[]) => {
      const motor = motorRef.current;
      if (!motor) return;
      let textos: string[] | null = null;
      const perdidas = new Set<string>();
      const reancoradas: AnotacaoDeLeitura[] = [];
      for (const a of lista) {
        const atual = a.alvo.cfi ? await motor.textoDoCfi(a.alvo.cfi) : null;
        const r = ancorar(a, () => atual, textos ?? []);
        if (r.como === 'cfi') continue;
        textos ??= await motor.textosDasSecoes();
        const r2 = ancorar(a, () => atual, textos);
        if (r2.como === 'citacao') {
          const cfi = await motor.cfiDoTrecho(r2.secao, r2.trecho.inicio, r2.trecho.fim);
          if (cfi) {
            reancoradas.push({ ...a, alvo: { ...a.alvo, cfi } });
            continue;
          }
        }
        if (r2.como !== 'cfi') perdidas.add(a.id);
      }
      for (const a of reancoradas) await repo.reancorar(a.id, a.alvo.cfi);
      const finais = lista.map((a) => reancoradas.find((r) => r.id === a.id) ?? a);
      setNaoLocalizadas(perdidas);
      setAnotacoes(finais);
      await motor.desenharAnotacoes(
        finais.filter((a) => !perdidas.has(a.id)).map((a) => ({ cfi: a.alvo.cfi, tipo: a.tipo, cor: a.cor })),
      );
    },
    [repo],
  );

  const recarregarAnotacoes = useCallback(async () => {
    await ancorarEDesenhar(await repo.vivas());
  }, [ancorarEDesenhar, repo]);

  const sincronizar = useCallback(async () => {
    const r = await repo.sincronizar().catch(() => ({ estado: 'erro' as const, recusadas: 0, grandes: 0 }));
    setSinc(r.estado);
    if (r.recusadas) toast.warn(t('Algumas anotações passaram do limite e ficaram só neste aparelho.'));
    if (r.grandes) toast.warn(t('Uma anotação é grande demais para guardar na conta e ficou só neste aparelho.'));
    await recarregarAnotacoes();
  }, [repo, recarregarAnotacoes]);

  /* ── abrir o livro ── */
  useEffect(() => {
    let cancelado = false;
    const el = hospedeiro.current;
    if (!el) return;
    setEstado('carregando');
    (async () => {
      const fonte = await livroParaOMotor(livroId, t('Parte')).catch(() => null);
      if (cancelado) return;
      if (!fonte) {
        setEstado('sem-livro');
        return;
      }
      setGuardado(fonte.guardado);
      try {
        const { motor, info } = await MotorDoLeitor.abrir(el, fonte.entrada, {
          aoMudarDePosicao: (l) => {
            setLocal(l);
            posicoes.gravar({
              livroId,
              cfi: l.cfi,
              secao: l.section?.current ?? 0,
              fracao: l.fraction ?? 0,
              capitulo: l.tocItem?.label?.trim() || undefined,
              atualizadaEm: Date.now(),
            });
          },
          aoCarregarSecao: (doc, indice) => ligarDocumento(doc, indice),
          aoTocarAnotacao: () => {
            toqueEmAnotacao.current = Date.now();
            setPainel('anotacoes');
          },
        });
        if (cancelado) {
          motor.fechar();
          return;
        }
        motorRef.current = motor;
        setInfo(info);
        setIdioma(baseLang(fonte.idioma || info.idioma || ''));
        await motor.aplicarPerfil(perfil);
        await motor.comecar(posicoes.ler(livroId));
        /* As fontes do perfil chegam DEPOIS do texto (o capítulo é um documento à parte): o livro só aparece
           com elas, senão o paginador repagina na frente da pessoa (e o Lighthouse mede o salto). Teto de 1,5 s. */
        await Promise.race([
          Promise.all(motor.documentos().map(({ doc }) => doc.fonts?.ready)),
          new Promise((ok) => window.setTimeout(ok, 1500)),
        ]);
        if (cancelado) return;
        setEstado('pronto');
        if (info.ehPdf) {
          const amostra = await motor.livro.amostraDeTexto?.().catch(() => null);
          const d = amostra ? diagnosticarPdf(amostra) : null;
          if (d?.escaneado)
            setAvisoPdf(t('Este PDF parece escaneado (imagem sem texto): não dá para tocar nas palavras nem grifar.'));
          else if (d?.duasColunas)
            setAvisoPdf(t('Este PDF tem duas colunas: a ordem do texto ao selecionar pode sair trocada.'));
        }
        if (fonte.falas) await migrarAnotacoesDaLeitura(fonte.falas);
        await recarregarAnotacoes();
        void sincronizar();
      } catch (err) {
        console.error(err);
        if (!cancelado) setEstado('erro');
      }
    })();
    return () => {
      cancelado = true;
      const m = motorRef.current;
      const l = m?.posicao;
      if (l)
        posicoes.gravar({
          livroId,
          cfi: l.cfi,
          secao: l.section?.current ?? 0,
          fracao: l.fraction ?? 0,
          capitulo: l.tocItem?.label?.trim() || undefined,
          atualizadaEm: Date.now(),
        });
      m?.fechar();
      motorRef.current = null;
    };
    // O livro abre uma vez por id; o perfil é aplicado no efeito de baixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [livroId]);

  useEffect(() => {
    if (estado === 'pronto') void motorRef.current?.aplicarPerfil(perfil);
  }, [perfil, estado]);

  const avisouCota = useRef(false);
  const langConfigRef = useRef(langConfig);
  langConfigRef.current = langConfig;
  const modoRef = useRef(modoNarracao);
  modoRef.current = modoNarracao;
  const narracaoAbertaRef = useRef(narracaoAberta);
  narracaoAbertaRef.current = narracaoAberta;
  const seguirRef = useRef(seguirNarracao);
  seguirRef.current = seguirNarracao;
  /* O narrador nasce com o livro pronto e morre com ele (a voz para ao sair do leitor). */
  const traduzirRef = useRef<(texto: string) => Promise<string | null>>(async () => null);
  const infoRef = useRef<InfoDoLivro | null>(null);
  infoRef.current = info;
  useEffect(() => {
    if (estado !== 'pronto') return;
    const n = new Narrador({
      motor: () => motorRef.current,
      livroId,
      idiomaDoLivro: () => idiomaRef.current,
      idiomaDaPessoa: () => baseLang(langConfigRef.current.mine),
      traduzir: (texto) => traduzirRef.current(texto),
      detectar: async (texto) => {
        /* Frase curta engana o detector (a mesma regra da Leitura): sem sinal, vale o idioma do livro. */
        const d = await detectLanguage(texto);
        return d && d.confidence >= 0.6 && texto.trim().split(/\s+/).length >= 4 ? d.lang : null;
      },
      escolheuNuvem: (idioma) => vozEmUso(idioma) === VOZ_DA_NUVEM,
      nuvemLiberada: () => ({
        temDireito: getEntitlements().vozNatural && nuvemDoLivroRef.current.permitido,
        flagLigada: flagLigada(FLAG_VOZ_NATURAL),
      }),
      aoMudar: setVistaNarrador,
      elenco: () => elencoRef.current.config(),
      envolverMotor: (m) => ponte.envolver(m),
      audioGravado: () => audioGravadoRef.current,
      /* A VOZ NO APARELHO (flag `voz_no_aparelho`): o motor só chega por import() quando ele lê o idioma (escolhido, ou a
         "Automática" com o modelo já pronto). */
      garantirVozLocal: async (idioma) => {
        /* Quem lê (`vozKitten.quemLe`): a voz natural do Kitten (flag `voz_kitten`), a Supertonic ou o sistema. Quem lê
           registra o seu motor na vaga `neural-local` antes de o Narrador perguntar. */
        const { quemLe, carregarMotorKitten } = await import('../../../lib/voz/vozKitten');
        const quem = quemLe(idioma);
        if (quem === 'supertonic') await carregarMotor();
        else if (quem === 'kitten') await carregarMotorKitten();
      },
      aoNavegar: () => {
        ignorarToquesAte.current = Date.now() + 900;
      },
      aoAviso: (aviso) => {
        if (aviso === 'fim') setAnuncio(t('Fim do livro.'));
        else if (aviso === 'sono') setAnuncio(t('Temporizador de sono: narração pausada.'));
        else if (aviso === 'sem-texto') toast.warn(t('Esta página não tem texto para ler.'));
        else if (aviso === 'voz-local-indisponivel')
          toast.warn(t('A voz de alta qualidade não conseguiu ler agora. Seguimos com a voz do aparelho.'));
        else if (aviso === 'audio-indisponivel')
          toast.warn(t('Não conseguimos tocar este capítulo agora. Vamos ler com a voz do seu aparelho.'));
        else toast.warn(t('Não deu para ler esta frase com a voz do aparelho. Escolha outra voz em "Voz e modo".'));
      },
      aoRecuoDaNuvem: (motivo) => {
        if (motivo === 'cota' && !avisouCota.current) {
          avisouCota.current = true;
          toast.warn(t('A voz natural chegou ao limite do seu plano: a narração segue com a voz do aparelho.'));
        }
      },
      metadados: () => ({ titulo: infoRef.current?.titulo || t('Livro'), autor: infoRef.current?.autor }),
    });
    n.modo = modoRef.current;
    n.seguir = seguirRef.current;
    narradorRef.current = n;
    return () => {
      n.destruir();
      narradorRef.current = null;
    };
    // O narrador é um por livro aberto; as escolhas chegam pelos refs e pelos `definir*`.
  }, [estado, livroId, ponte]);

  /* O estado da narração para o leitor de tela: UMA vez por mudança de estado, nunca por frase. */
  /* O CONVITE DA VOZ NO APARELHO (primeiro contato): avaliado UMA vez, quando a primeira frase sai da voz do sistema. Livro
     com áudio pré-gerado nunca convida (o gravado tem prioridade, mesmo se ele falhar e a voz do sistema assumir). */
  const [convidarVoz, setConvidarVoz] = useState(false);
  const conviteAvaliado = useRef(false);
  useEffect(() => {
    if (conviteAvaliado.current || !vistaNarrador.vozDoSistema) return;
    conviteAvaliado.current = true;
    const gravado = !!audioGravadoRef.current || !!vistaNarrador.gravado;
    /* A leitura já começou; o convite espera a sonda do OPFS responder (sem OPFS que funcione, ele nem aparece). */
    void verificarArmazenamentoDaVoz().then(() => {
      if (conviteDaVozNoAparelho(idiomaRef.current, gravado)) setConvidarVoz(true);
    });
  }, [vistaNarrador.vozDoSistema, vistaNarrador.gravado]);

  const faseAnunciada = useRef(vistaNarrador.fase);
  useEffect(() => {
    const f = vistaNarrador.fase;
    if (f === faseAnunciada.current || f === 'virando') return;
    faseAnunciada.current = f;
    setAnuncio(
      f === 'tocando' ? t('Narração tocando.') : f === 'pausada' ? t('Narração pausada.') : t('Narração parada.'),
    );
  }, [vistaNarrador.fase]);

  const abrirNarracao = () => {
    if (narracaoAberta) {
      narradorRef.current?.alternar();
      return;
    }
    setNarracaoAberta(true);
    if (vozDaNuvemDisponivel()) destravarVozDaNuvem(); // o iPhone só toca áudio liberado num toque
    destravarVozNoAparelho(); // idem para a voz no aparelho (só age com ela pronta)
    narradorRef.current?.tocar();
  };
  /* "Avatar" na barra: liga/desliga em um toque. Ligar com a narração fechada abre a faixa (sem começar a tocar). */
  const alternarAvatar = () => {
    if (!avatar.ligado && !narracaoAberta) setNarracaoAberta(true);
    avatar.alternar();
  };
  /* "Ouvir" na estante: o livro abre narrando. */
  const abrirNarracaoRef = useRef(abrirNarracao);
  abrirNarracaoRef.current = abrirNarracao;
  useEffect(() => {
    if (estado === 'pronto' && atenderNarracao(livroId) && !infoRef.current?.ehPdf) abrirNarracaoRef.current();
  }, [estado, livroId]);
  const fecharNarracao = () => {
    narradorRef.current?.parar();
    setNarracaoAberta(false);
    if (painel === 'narracao') setPainel(null);
  };

  useEffect(() => {
    fetchDeck()
      .then((d) => setNoDeck(new Set(d.map((c) => c.word.toLowerCase()))))
      .catch(() => {});
  }, []);

  /* Virar a página fecha o cartão: a palavra saiu da vista. (Repaginar sem sair dela, como quando as fontes
     chegam, não fecha.) */
  useEffect(() => {
    const p = palavraRef.current;
    if (!p || !local || motorRef.current?.trechoVisivel(p.range) !== false) return;
    setPalavra(null);
  }, [local]);

  /* A posição falada para o leitor de tela (uma vez por parada, não a cada pixel de rolagem). */
  const narrando = vistaNarrador.fase === 'tocando' || vistaNarrador.fase === 'virando';
  useEffect(() => {
    /* Narrando, a página vira sozinha: anunciar cada virada falaria por cima da narração. */
    if (!local || narrando) return;
    const id = window.setTimeout(() => {
      const pct = Number.isFinite(local.fraction) ? Math.round(local.fraction * 100) : 0;
      const cap = local.tocItem?.label?.trim();
      setAnuncio(cap ? t('{cap}, {pct}% do livro', { cap, pct }) : t('{pct}% do livro', { pct }));
    }, 600);
    return () => window.clearTimeout(id);
  }, [local, narrando]);

  /* ── a Leitura antiga: as anotações por frase (no localStorage) migram uma vez, reancoradas pela citação ── */
  async function migrarAnotacoesDaLeitura(falas: string[]) {
    const sessionId = livroId.replace(/^sessao:/, '');
    const marca = `leitor:migrou:${sessionId}`;
    try {
      if (localStorage.getItem(marca)) return;
      const antigas = lerAnotacoes(localStorage.getItem(`readingAnnotations:${sessionId}`));
      const agora = Date.now();
      for (const a of antigas) {
        const frase = falas[a.textIndex];
        if (!frase) continue;
        const tipo: TipoDeAnotacao = a.content || a.type === 'note' ? 'nota' : 'grifo';
        await repo.gravar(
          novaAnotacao({
            id: novoId(),
            livroId,
            tipo,
            cfi: '',
            citacao: citacaoDe(frase, 0, frase.length),
            nota: a.content ?? '',
            agora: a.createdAt || agora,
          }),
        );
      }
      localStorage.setItem(marca, '1');
    } catch {
      /* sem armazenamento: nada a migrar */
    }
  }

  /** O trecho selecionado no documento da seção `indice` vira a barra do trecho. */
  function selecionarTrecho(r: Range, indice: number) {
    const m = motorRef.current;
    if (!m) return;
    setPalavra(null);
    const texto = r.toString().trim();
    setSelecao({
      trecho: { texto, frase: fraseDoRange(r, idiomaRef.current), idioma: idiomaRef.current },
      ...(ehUmaPalavra(texto, idiomaRef.current) ? { palavra: { range: r.cloneRange(), indice } } : {}),
      cfi: m.cfiDe(indice, r),
      citacao: citacaoDoRange(r),
      capitulo: capituloRef.current,
      rect: retanguloDoTrecho(r),
      paragrafo: paragrafoDoTrecho(r),
    });
  }

  /** O trecho firmado vai ao barramento da seleção (`TrechoDoLeitor`), para a tradução, o vocabulário e o ajuste de nível. */
  function publicarTrecho(doc: Document, r: Range, indice: number, origem: OrigemDaSelecao) {
    const m = motorRef.current;
    if (!m) return;
    barramentoDaSelecao.publicar(
      { trecho: montarTrecho(r, idiomaRef.current, m.cfiDe(indice, r)), doc, range: r.cloneRange(), indice },
      origem,
    );
  }

  /* ── o documento de cada seção: teclado, seleção e toque na palavra ── */
  function ligarDocumento(doc: Document, indice: number) {
    narradorRef.current?.secaoCarregada(doc, indice);
    glosaAoCarregar.current?.();
    destaqueAoCarregar.current?.();
    const gestos = {
      aoSelecionar: (r: Range) => selecionarTrecho(r, indice),
      get firme() {
        return selecaoFirmeRef.current;
      },
      aoPublicar: (r: Range, origem: OrigemDaSelecao) => publicarTrecho(doc, r, indice, origem),
      /* SÓ O TOQUE LIMPO chega aqui (`core/leitura/gestoDoLeitor.ts`): arrastar, segurar e o toque duplo são
         seleção e nunca abrem a folha da palavra. */
      aoTocar: (r: Range, alvo: Node) => {
        if (Date.now() - toqueEmAnotacao.current < 700 || Date.now() < ignorarToquesAte.current) return;
        if (seguirLinkInterno(alvo)) return setPalavra(null);
        const texto = r.toString();
        /* Toque fora de palavra (no texto do livro) fecha o cartão; outra palavra troca o conteúdo. */
        if (!/\p{L}/u.test(texto) || texto.length < 2) return setPalavra(null);
        void abrirPalavra(texto, r, indice, linkExternoDe(alvo));
      },
      aoLimpar: () => setSelecao(null),
    };
    /* WEBKIT (Safari): o iframe sem `allow-scripts` não entrega eventos nem ao app (bug 218086). O gesto é
       amostrado de fora, pelo `:active` e pela seleção do documento (`vigiarSelecao`). */
    if (!ouvintesDoDocumentoFuncionam(doc)) {
      semOuvintesNoLivro.current = true;
      vigiarSelecao(
        doc,
        gestos,
        () => !!document.activeElement && !!hospedeiro.current?.contains(document.activeElement),
        undefined,
        undefined,
        () => idiomaRef.current,
      );
      return;
    }
    doc.addEventListener('keydown', aoTeclar);
    /* O ponteiro em cima do texto (o iframe não deixa o evento subir): traz as barras de volta (`useModoImersivo`). */
    doc.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      moverPonteiroRef.current((doc.defaultView?.frameElement?.getBoundingClientRect().top ?? 0) + e.clientY);
    });
    ouvirGestos(doc, gestos, () => idiomaRef.current);
    doc.addEventListener('keyup', (e) => {
      if (!e.shiftKey) return;
      const r = selecaoDoDocumento(doc);
      if (r) gestos.aoSelecionar(r);
    });
  }

  /** O TECLADO abre a folha da palavra no cursor (Enter): o caret numa palavra, ou uma palavra selecionada. */
  function abrirPalavraNoCursor(): boolean {
    for (const { doc, index } of motorRef.current?.documentos() ?? []) {
      const r = palavraNoCursor(doc, idiomaRef.current);
      if (!r) continue;
      const texto = r.toString().trim();
      if (!/\p{L}/u.test(texto) || texto.length < 2) continue;
      void abrirPalavra(texto, r, index, linkExternoDe(r.startContainer), true);
      return true;
    }
    return false;
  }

  /* ── links do livro: o capítulo NUNCA navega (`limparHtml.ts` tira o `href`); o app segue ── */
  function seguirLinkInterno(no: Node | null): boolean {
    const motor = motorRef.current;
    const link = motor?.linkDoNo(no);
    if (!motor || !link || !('interno' in link)) return false;
    void motor.irParaLink(link.indice, link.interno);
    return true;
  }
  function linkExternoDe(no: Node | null): string | undefined {
    const link = motorRef.current?.linkDoNo(no);
    return link && 'externo' in link ? link.externo : undefined;
  }

  async function abrirPalavra(texto: string, range: Range, indice: number, link?: string, porTeclado = false) {
    const motor = motorRef.current;
    if (!motor) return;
    const frase = fraseDoRange(range, idiomaRef.current);
    const contexto: ContextoDaPalavra = { palavra: texto.trim(), frase, idioma: idiomaRef.current };
    /* "Call" no começo da frase é consultado como "call": a página "Call" é a do sobrenome. */
    const forma = formaDeConsulta(contexto);
    const imagens = perfilProtegido() ? undefined : { lista: [], carregando: true };
    const base: PalavraAberta = {
      vocab: { word: forma, translation: '', example: frase, lang: idiomaRef.current || undefined },
      mtNote: null,
      frase,
      idioma: idiomaRef.current,
      cfi: motor.cfiDe(indice, range),
      citacao: citacaoDoRange(range),
      capitulo: capituloRef.current,
      ...(link ? { link } : {}),
      contexto,
      forma,
      ancora: retanguloNaJanela(range),
      porTeclado,
      range: range.cloneRange(),
      ...(imagens ? { imagens } : {}),
    };
    setSelecao(null);
    setPalavra(base);
    const mesma = (atual: PalavraAberta | null): atual is PalavraAberta => !!atual && atual.cfi === base.cfi;
    const origem = { word: forma, context: frase, declaredLang: idiomaRef.current || undefined, config: langConfig };
    const traducao = buildVocabWord(origem, gateway.mt);
    void traducao.then(({ vocab, resolved }) =>
      setPalavra((atual) =>
        mesma(atual) ? { ...atual, vocab, mtNote: mtNoteFor(resolved, vocab.translation) } : atual,
      ),
    );
    /* A imagem nunca segura o cartão: chega quando chegar, e só para quem pode ver imagem externa. */
    if (!imagens) return;
    const lista = await resolveWord(origem)
      .then((resolved) =>
        buscarImagensDaPalavra({
          palavra: forma,
          idioma: resolved.lang,
          traducao: () => traducao.then((r) => r.vocab.translation || null),
          idiomaDaTraducao: resolved.targetLang,
        }),
      )
      .catch((): ImagemDaPalavra[] => []);
    setPalavra((atual) => (mesma(atual) ? { ...atual, imagens: { lista, carregando: false } } : atual));
  }

  /** O cartão da palavra fecha; aberto pelo teclado, o caret volta à palavra no livro. */
  function fecharPalavra() {
    const p = palavraRef.current;
    setPalavra(null);
    if (!p?.porTeclado) return;
    try {
      const janela = p.range.startContainer.ownerDocument?.defaultView;
      const sel = janela?.getSelection();
      ignorarToquesAte.current = Date.now() + 900; // o caret posto aqui não é toque na palavra
      const caret = p.range.cloneRange();
      caret.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(caret);
      (janela?.frameElement as HTMLElement | null)?.focus({ preventScroll: true });
      janela?.focus();
    } catch {
      /* o capítulo saiu da tela: o foco fica onde estava */
    }
  }

  /* A tradução de cada frase, uma vez por livro aberto (o cartão pede de novo ao reabrir a palavra). */
  const frasesTraduzidas = useRef(new Map<string, string>());
  const traduzirFrase = async (frase: string): Promise<string | null> => {
    const guardada = frasesTraduzidas.current.get(frase);
    if (guardada) return guardada;
    const r = await traduzir(frase);
    if (r) frasesTraduzidas.current.set(frase, r);
    return r;
  };

  /* ── teclado (ACE07): ← → PageUp PageDown viram a página; "/" abre a busca; Esc fecha ── */
  const aoTeclar = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || ehCampo(e.target)) return;
    if (document.querySelector('dialog[open]')) return;
    const m = motorRef.current;
    if (!m) return;
    if (narracaoAbertaRef.current && aoTeclarNoNarrador(e, narradorRef.current)) {
      e.preventDefault();
      return;
    }
    /* Atalhos do trecho selecionado (T traduz, V lê, C copia): só com a flag, com um trecho e fora de campo de texto. */
    const atalho = balaoLigadoRef.current
      ? acaoDoAtalho(e, { temTrecho: !!selecaoRef.current?.rect, emCampo: ehCampo(e.target) })
      : null;
    if (atalho && atalho !== 'ajustar') {
      if (atalho === 'traduzir') setBalaoAberto(true);
      setComandoDoBalao((c) => ({ acao: atalho, n: (c?.n ?? 0) + 1 }));
      e.preventDefault();
      return;
    }
    if (e.key === 'ArrowLeft') void m.esquerda();
    else if (e.key === 'ArrowRight') void m.direita();
    else if (e.key === 'PageDown') void m.proxima();
    else if (e.key === 'PageUp') void m.anterior();
    else if (e.key === '/') setPainel('sumario');
    else if (e.key === 'Enter' && dentroDoLivro(e.target) && abrirPalavraNoCursor()) {
      /* a folha da palavra abriu */
    } else if (e.key === 'Escape' && palavraRef.current) {
      fecharPalavra();
    } else if (palavraRef.current && dentroDoLivro(e.target) && teclaDeMarcacao(e)) {
      /* `k`/`x` com o cartão aberto e o foco no capítulo (outro documento): o cartão é quem marca. */
      pedirMarcacaoPorTecla(teclaDeMarcacao(e)!);
    } else if (e.key === 'Escape') {
      /* Nada aberto e no modo imersivo: o Esc sai dele (sem a tela cheia do navegador, não haveria outro Esc). */
      if (!painel && !selecaoRef.current && imersivo.ligado) imersivo.alternar();
      /* No modo limpo o Esc só traz os botões de volta: quem o desliga é o botão dele. */ else if (!painel)
        imersivo.mostrarBarras();
      setPainel(null);
      setSelecao(null);
      return;
    } else return;
    e.preventDefault();
  };
  const teclarRef = useRef(aoTeclar);
  teclarRef.current = aoTeclar;
  useEffect(() => {
    const f = (e: KeyboardEvent) => teclarRef.current(e);
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);

  /* ── criar, editar e apagar anotações ── */
  const criar = async (
    tipo: TipoDeAnotacao,
    extra: { cor?: CorDeAnotacao; nota?: string; palavra?: string },
    alvo: Selecao | PalavraAberta,
  ) => {
    /* A seleção sai JÁ (e não depois de gravar): a pessoa pode estar selecionando o próximo trecho. */
    motorRef.current?.desmarcar();
    const a = novaAnotacao({
      id: novoId(),
      livroId,
      tipo,
      cfi: alvo.cfi,
      citacao: alvo.citacao,
      capitulo: alvo.capitulo || undefined,
      ...extra,
      agora: Date.now(),
    });
    if (!(await repo.gravar(a))) {
      toast.warn(
        t(
          'Este livro é seu: dá para guardar até {n} caracteres de trechos nele. Apague algum grifo para grifar mais.',
          {
            n: MAX_CITACAO_POR_LIVRO_TRAZIDO.toLocaleString(),
          },
        ),
      );
      return;
    }
    await recarregarAnotacoes();
    setAnuncio(tipo === 'nota' ? t('Nota salva.') : tipo === 'palavra' ? t('Palavra salva.') : t('Trecho grifado.'));
    void sincronizar();
  };

  const editarNota = async (a: AnotacaoDeLeitura, nota: string) => {
    await repo.gravar({ ...a, nota, tipo: a.tipo === 'grifo' && nota ? 'nota' : a.tipo, atualizadoEm: Date.now() });
    await recarregarAnotacoes();
    void sincronizar();
  };

  const apagar = async (a: AnotacaoDeLeitura) => {
    await repo.apagar(a.id);
    await recarregarAnotacoes();
    setAnuncio(t('Anotação apagada.'));
    void sincronizar();
  };

  const salvarNoDeck = async (w: VocabWord): Promise<VocabCard | undefined> => {
    if (!palavra) return undefined;
    const origem = {
      word: w.word,
      context: palavra.frase,
      declaredLang: palavra.idioma || undefined,
      config: langConfig,
    };
    const resolved = await resolveWord(origem);
    const criados = await ficharCartao({
      word: w.word,
      back: w.translation || '',
      sentence: palavra.frase,
      resolved,
      cloze: palavra.frase ? makeCloze(palavra.frase, w.word) : null,
      sessionId: await origemNoDeck(livroId),
    });
    if (criados.length) {
      setNoDeck((s) => new Set([...s, w.word.toLowerCase()]));
      reagirNoPalco('lembrou'); // o objeto da palavra salta: ela foi guardada
      toast.ok(t('"{palavra}" foi para o deck, com a frase do livro.', { palavra: w.word }));
      await criar('palavra', { palavra: w.word, nota: w.translation || '' }, palavra);
    }
    return criados[0];
  };

  /** O miolo visível do leitor na janela do app (onde o balão da tradução pode ficar). */
  const areaDoLeitor = (): Area => {
    const r = hospedeiro.current?.getBoundingClientRect();
    return r
      ? { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }
      : { x0: 0, y0: 0, x1: window.innerWidth, y1: window.innerHeight };
  };
  /** O paginador usa duas colunas em tela larga (paisagem) e uma em coluna única ou rolagem. */
  const colunasDoLeitor = (): 1 | 2 => {
    const r = hospedeiro.current?.getBoundingClientRect();
    return perfil.modo !== 'rolagem' && r && r.width > r.height ? 2 : 1;
  };

  const traduzir = async (texto: string): Promise<string | null> => {
    const de = idiomaRef.current;
    const para = baseLang(langConfig.mine);
    if (!de || de === para) return texto;
    try {
      return (await gateway.mt.translate(texto, de, para)).text || null;
    } catch {
      return null;
    }
  };

  traduzirRef.current = traduzir;

  /** Traduz UM parágrafo do capítulo (a tradução do capítulo): como `traduzir`, mas o erro é `null`, nunca o original. */
  const traduzirParagrafo = (texto: string): Promise<string | null> => traduzir(texto);

  /** Guarda o trecho selecionado como cartão (o parceiro oferece depois de responder). */
  const guardarTrecho = async (texto: string, frase: string, avisar = true): Promise<boolean> => {
    try {
      const { vocab, resolved } = await buildVocabWord(
        { word: texto, context: frase, declaredLang: idiomaRef.current || undefined, config: langConfig },
        gateway.mt,
      );
      const criados = await ficharCartao({
        word: vocab.word,
        back: vocab.translation || '',
        sentence: frase,
        resolved,
        cloze: frase ? makeCloze(frase, texto) : null,
        sessionId: await origemNoDeck(livroId),
      });
      if (criados.length && avisar) toast.ok(t('Guardado no deck, com a frase do livro.'));
      return criados.length > 0;
    } catch {
      return false;
    }
  };

  /* ── exportações (todas no navegador) ── */
  const livroDaExportacao = () => ({
    id: livroId,
    titulo: info?.titulo || guardado?.titulo || t('Livro'),
    autor: info?.autor || guardado?.autor,
    fonte: guardado?.credito,
  });
  const dominioPublico = !!guardado?.dominioPublico && guardado.origem === 'catalogo';
  const exportar = async (f: FormatoDeExportacao) => {
    const livro = livroDaExportacao();
    const todas = await repo.vivas();
    if (f === 'markdown') {
      baixarTexto(
        paraMarkdown(livro, todas, {
          agora: Date.now(),
          ...(balaoLigado && incluirTraducoes ? { traducoes: lerTraducoesGuardadas(livroId) } : {}),
          rotulos: {
            semCapitulo: t('Sem capítulo'),
            nota: t('Nota'),
            palavra: t('Palavra'),
            traducao: t('Tradução'),
            abrirNoFrasy: t('abrir no Frasy'),
            exportadoEm: (d) => t('Exportado em {data}', { data: d }),
          },
        }),
        nomeDeArquivo(livro.titulo, 'md'),
        'text/markdown',
      );
    } else if (f === 'json') {
      baixarTexto(
        JSON.stringify(colecaoW3C(livro, todas), null, 2),
        nomeDeArquivo(livro.titulo, 'jsonld'),
        'application/ld+json',
      );
    } else if (f === 'anki') {
      baixarTexto(paraTextoDoAnki(livro, todas), nomeDeArquivo(`${livro.titulo}-anki`, 'txt'), 'text/plain');
    } else if (f === 'planilha') {
      baixarTexto(paraCsvDePlanilha(livro, todas), nomeDeArquivo(livro.titulo, 'csv'), 'text/csv');
    } else if (f === 'texto' && dominioPublico && motorRef.current) {
      const textos = await motorRef.current.textosDasSecoes();
      const credito = guardado?.credito ? `\n\n${guardado.credito}\n` : '';
      baixarTexto(
        `${livro.titulo}\n\n${textos
          .map((x) => x.trim())
          .filter(Boolean)
          .join('\n\n')}${credito}`,
        nomeDeArquivo(livro.titulo, 'txt'),
        'text/plain',
      );
    } else if (f === 'epub' && dominioPublico && guardado?.formato === 'epub') {
      baixar(guardado.arquivo, nomeDeArquivo(livro.titulo, 'epub'));
    }
  };

  /* ── desenho ── */
  const cores = CORES_DOS_TEMAS[perfil.tema];
  const estilo = {
    '--leitor-fundo': cores.fundo,
    '--leitor-texto': cores.texto,
    '--leitor-suave': cores.suave,
    '--leitor-link': cores.link,
  } as CSSProperties;
  const pct = Number.isFinite(local?.fraction) ? Math.round((local!.fraction ?? 0) * 100) : 0;
  const titulo = info?.titulo || guardado?.titulo || '';
  const abrirPainel = (p: Painel) => setPainel((atual) => (atual === p ? null : p));
  const abrirIa = (aba: AbaDeIa, modo?: ModoDoParceiro) => {
    setIaAba(aba);
    setModoDoParceiro(modo);
    setPainel('ia');
  };
  const painelDoElenco = (
    <PainelDoElenco
      elenco={elenco}
      vozDoNarrador={
        vozNoAparelhoLe(idiomaRef.current) ? vozDoNarradorNoAparelho() : (getVoicePref(idiomaRef.current) ?? '')
      }
      nuvem={vozEmUso(idiomaRef.current) === VOZ_DA_NUVEM}
    />
  );
  const TITULO_DO_PAINEL: Record<Painel, string> = {
    sumario: t('Sumário e busca'),
    tipografia: t('Aparência'),
    anotacoes: t('Anotações'),
    narracao: t('Narração'),
    ia: tituloDaAbaDeIa(iaAba),
  };

  return (
    <div
      className="leitor"
      data-tema={perfil.tema}
      data-esquema={cores.esquema}
      data-modo={perfil.modo}
      style={estilo}
      data-testid="leitor"
      data-estado={estado}
      data-painel={painel ?? undefined}
      data-imersivo={imersivo.ativo ? '' : undefined}
      data-limpo={imersivo.limpo ? '' : undefined}
      data-barras={imersivo.barrasVisiveis || painel ? undefined : 'ocultas'}
      onPointerMove={
        imersivo.ativo ? (e) => e.pointerType === 'mouse' && imersivo.aoMoverPonteiro(e.clientY) : undefined
      }
    >
      {destaqueNaFlag && destaqueLigado && estado === 'pronto' && !info?.ehPdf && (
        <Suspense fallback={null}>
          <CamadaDeDestaque
            motorRef={motorRef}
            aoSecaoCarregada={destaqueAoCarregar}
            idioma={idioma}
            perfil={perfil}
            pagina={paginaVisivel}
            palavraAberta={palavra?.vocab.word}
            marcarAoPaginar={paginarMarca && !perfilProtegido()}
            aoEstado={aoEstadoDoDestaque}
          />
        </Suspense>
      )}
      {glosaLigada && estado === 'pronto' && !info?.ehPdf && (
        <GlosaDoLeitor
          motorRef={motorRef}
          aoSecaoCarregada={glosaAoCarregar}
          idioma={idioma}
          nativo={baseLang(langConfig.mine)}
          perfil={perfil}
        />
      )}
      <header
        className={`leitor-topo${(temElenco || avatar.disponivel) && !info?.ehPdf ? ' leitor-topo-com-elenco' : ''}`}
      >
        <button type="button" className="leitor-botao" onClick={aoVoltar}>
          <ArrowLeft aria-hidden />
          <span>{rotuloDoVoltar ?? t('Estante')}</span>
        </button>
        <h1 className="leitor-titulo" title={titulo}>
          {titulo}
        </h1>
        <nav className="leitor-ferramentas" aria-label={t('Ferramentas do leitor')}>
          {!info?.ehPdf && (
            <button
              type="button"
              className="leitor-botao"
              aria-pressed={narracaoAberta}
              disabled={estado !== 'pronto'}
              data-testid="leitor-ouvir"
              onClick={abrirNarracao}
              {...guia('leitor-ouvir', t('O Frasy lê para você, e o texto acompanha'), { passo: 1 })}
            >
              <Headphones aria-hidden />
              <span>{t('Ouvir')}</span>
            </button>
          )}
          {avatar.disponivel && !info?.ehPdf && (
            <BotaoDoAvatar
              modo="livro"
              ligado={avatar.ligado}
              aoAlternar={alternarAvatar}
              classe="leitor-botao leitor-botao-rotulo"
            />
          )}
          {temElenco && !info?.ehPdf && (
            <button
              type="button"
              className="leitor-botao leitor-botao-rotulo"
              aria-pressed={elenco.ligado}
              aria-controls={painel === 'narracao' ? 'leitor-painel' : undefined}
              aria-label={t('Elenco: {n} personagens', { n: elenco.personagens.length })}
              disabled={estado !== 'pronto'}
              data-testid="leitor-elenco"
              onClick={() => {
                if (painel === 'narracao' && elencoNoTopo) setPainel(null);
                else abrirElenco();
              }}
            >
              <Users aria-hidden />
              <span>{t('Elenco')}</span>
              <span className="leitor-contagem" aria-hidden>
                {elenco.personagens.length}
              </span>
            </button>
          )}
          <button
            type="button"
            className="leitor-botao"
            aria-expanded={painel === 'ia'}
            aria-controls={painel === 'ia' ? 'leitor-painel' : undefined}
            data-testid="leitor-ia"
            onClick={() => {
              if (painel === 'ia') setPainel(null);
              else abrirIa('lista');
            }}
          >
            <Sparkles aria-hidden />
            <span>{t('IA')}</span>
          </button>
          <button
            type="button"
            className="leitor-botao"
            aria-expanded={painel === 'sumario'}
            aria-controls={painel === 'sumario' ? 'leitor-painel' : undefined}
            onClick={() => abrirPainel('sumario')}
          >
            <ListTree aria-hidden />
            <span>{t('Sumário')}</span>
          </button>
          <button
            type="button"
            className="leitor-botao"
            aria-expanded={painel === 'tipografia'}
            aria-controls={painel === 'tipografia' ? 'leitor-painel' : undefined}
            onClick={() => abrirPainel('tipografia')}
          >
            <Type aria-hidden />
            <span>{t('Aparência')}</span>
          </button>
          <button
            type="button"
            className="leitor-botao"
            aria-expanded={painel === 'anotacoes'}
            aria-controls={painel === 'anotacoes' ? 'leitor-painel' : undefined}
            onClick={() => abrirPainel('anotacoes')}
          >
            <Highlighter aria-hidden />
            <span>
              {t('Anotações')}
              {anotacoes.length ? <span className="leitor-contagem"> {anotacoes.length}</span> : null}
            </span>
          </button>
          <button
            type="button"
            className="leitor-botao leitor-botao-limpo"
            aria-pressed={imersivo.limpo}
            data-testid="leitor-modo-limpo"
            {...guia('leitor-limpo', t('Esconde os botões e deixa só o texto'), { passo: 2 })}
            onClick={() => {
              if (imersivo.alternarLimpo())
                toast.info(
                  window.matchMedia?.('(pointer: coarse)').matches
                    ? t('Os botões somem sozinhos. Para vê-los, toque no alto ou no pé da página.')
                    : t('Os botões somem sozinhos. Para vê-los, leve o mouse ao alto ou ao pé da tela.'),
                );
            }}
          >
            <Focus aria-hidden />
            <span>{t('Modo limpo')}</span>
          </button>
          <button
            type="button"
            className="leitor-botao"
            aria-pressed={imersivo.ligado}
            data-testid="leitor-imersivo"
            onClick={imersivo.alternar}
          >
            {imersivo.ligado ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
            <span>{t('Tela cheia')}</span>
          </button>
        </nav>
        <div className="leitor-encaixe" ref={encaixeDaNavegacao} />
      </header>

      {/* Avisos e dicas ficam SOBREPOSTOS (altura zero no fluxo): entrar ou sair não encolhe a área do livro. */}
      <div className="leitor-sobreposto">
        {avisoPdf && (
          <p className="leitor-aviso" role="note">
            {avisoPdf}
          </p>
        )}

        {avatar.dica.visivel && !info?.ehPdf && estado === 'pronto' && (
          <DicaDoAvatar modo="livro" aoLigar={alternarAvatar} aoDispensar={avatar.dica.dispensar} />
        )}

        {temElenco && !dicaDoElencoVista && !avatar.dica.visivel && estado === 'pronto' && painel !== 'narracao' && (
          <DicaDoElenco
            personagens={elenco.personagens.length}
            aoAbrir={abrirElenco}
            aoFechar={() => {
              marcarDicaDoElencoVista();
              setDicaDoElencoVista(true);
            }}
          />
        )}
      </div>

      <div className="leitor-miolo">
        <section className="leitor-pagina" aria-label={t('Texto do livro')} aria-busy={estado === 'carregando'}>
          <div ref={hospedeiro} className="leitor-motor" />
          {!imersivo.barrasVisiveis && (
            <>
              <div className="leitor-borda-viva" data-borda="topo" aria-hidden onPointerDown={imersivo.mostrarBarras} />
              <div className="leitor-borda-viva" data-borda="pe" aria-hidden onPointerDown={imersivo.mostrarBarras} />
            </>
          )}
          {estado === 'carregando' && (
            <p className="leitor-estado" role="status">
              <BookOpen aria-hidden /> {t('Abrindo o livro…')}
            </p>
          )}
          {estado === 'sem-livro' && (
            <div className="leitor-estado" role="alert">
              <p>{t('Este livro não está neste aparelho. Abra o arquivo de novo pela estante.')}</p>
              <button type="button" className="btn btn-solid leitor-alvo" onClick={aoVoltar}>
                {t('Ir para a estante')}
              </button>
            </div>
          )}
          {estado === 'erro' && (
            <div className="leitor-estado" role="alert">
              <p>{t('Não deu para abrir este livro. O arquivo pode estar corrompido ou protegido (DRM).')}</p>
              <button type="button" className="btn btn-solid leitor-alvo" onClick={aoVoltar}>
                {t('Ir para a estante')}
              </button>
            </div>
          )}
        </section>

        {palcoAoLado && (
          <Suspense fallback={null}>
            <PalcoDoAudiolivro vista={vistaNarrador} idioma={idiomaRef.current} tocada={palavra?.vocab.word} />
          </Suspense>
        )}

        {painel && motorRef.current && (
          <aside ref={sairDoPainel} id="leitor-painel" className="leitor-painel" aria-labelledby="leitor-painel-titulo">
            <div className="leitor-painel-cab">
              <h2 id="leitor-painel-titulo">{TITULO_DO_PAINEL[painel]}</h2>
              <button
                type="button"
                className="leitor-botao"
                aria-label={t('Fechar o painel')}
                onClick={() => setPainel(null)}
              >
                <X aria-hidden />
              </button>
            </div>
            <div className="leitor-painel-corpo">
              {painel === 'sumario' && (
                <PainelDoSumario
                  motor={motorRef.current}
                  sumario={info?.sumario ?? []}
                  atual={local?.tocItem?.href}
                  idiomaDoVocabulario={destaqueNaFlag && destaqueLigado && !info?.ehPdf ? idioma : undefined}
                  aoIr={() => {
                    if (window.matchMedia?.('(max-width: 900px)').matches) setPainel(null);
                  }}
                />
              )}
              {painel === 'tipografia' && (
                <PainelDeTipografia
                  perfil={perfil}
                  mudar={mudarPerfil}
                  restaurar={restaurarPerfil}
                  ehPdf={!!info?.ehPdf}
                  glosa={glosaLigada}
                  mudarGlosa={(v) => {
                    setGlosaLigada(v);
                    gravarLocal(LS_GLOSA, v ? '1' : '0');
                  }}
                  desenhos={desenhos}
                  destaque={
                    destaqueNaFlag && !info?.ehPdf
                      ? {
                          ligado: destaqueLigado,
                          mudar: (v) => {
                            setDestaqueLigado(v);
                            gravarLocal(LS_DESTAQUE, v ? '1' : '0');
                          },
                          marcarAoPaginar: paginarMarca,
                          mudarMarcarAoPaginar: (v) => {
                            setPaginarMarca(v);
                            gravarLocal(LS_PAGINAR_MARCA, v ? '1' : '0');
                          },
                          protegido: perfilProtegido(),
                          estado: estadoDoDestaque,
                        }
                      : undefined
                  }
                />
              )}
              {painel === 'narracao' && elencoNoTopo && painelDoElenco}
              {painel === 'narracao' && (
                <PainelDaNarracao
                  audioDoCapitulo={(() => {
                    const a = vistaNarrador.gravado ? narradorRef.current?.audioDoCapitulo : null;
                    return a ? (
                      <Suspense fallback={null}>
                        <BotaoBaixarCapitulo url={a.url} bytes={a.bytes} minutos={Math.round(a.duracaoS / 60)} />
                      </Suspense>
                    ) : undefined;
                  })()}
                  modo={modoNarracao}
                  seguir={seguirNarracao}
                  sono={vistaNarrador.sono}
                  podeTrocarDeCapitulo={vistaNarrador.fase === 'tocando' || vistaNarrador.fase === 'pausada'}
                  opcoes={vistaNarrador.opcoes}
                  narrador={narradorRef.current}
                  idiomaDoLivro={idiomaRef.current}
                  idiomaDaPessoa={baseLang(langConfig.mine)}
                  nuvem={vozDaNuvemDisponivel()}
                  convite={mostraConviteDaVozNatural({
                    temDireito: getEntitlements().vozNatural,
                    flagLigada: flagLigada(FLAG_VOZ_NATURAL),
                    protegido: perfilProtegido(),
                    podeAbrirPlanos: !!aoConhecerPlanos,
                  })}
                  aoModo={(m) => {
                    setModoNarracao(m);
                    gravarLocal(LS_MODO, m);
                    narradorRef.current?.definirModo(m);
                  }}
                  aoSeguir={(v) => {
                    setSeguirNarracao(v);
                    gravarLocal(LS_SEGUIR, v ? '1' : '0');
                    narradorRef.current?.definirSeguir(v);
                  }}
                  aoEscolherVoz={() => narradorRef.current?.reiniciarFrase()}
                  aoConhecerPlanos={aoConhecerPlanos}
                  consentimentoDaNuvem={
                    vozDaNuvemDisponivel() && nuvemDoLivro.situacao !== 'nao-se-aplica'
                      ? {
                          situacao: nuvemDoLivro.situacao,
                          aoUsar: () => {
                            if (consentirNuvemNoLivro(livroId)) narradorRef.current?.reiniciarFrase();
                          },
                          aoManter: () => {
                            revogarNuvemNoLivro(livroId);
                            narradorRef.current?.reiniciarFrase();
                          },
                        }
                      : undefined
                  }
                />
              )}
              {painel === 'narracao' && !elencoNoTopo && painelDoElenco}
              {painel === 'ia' && (
                <PainelDeFerramentas
                  aba={iaAba}
                  aoMudarAba={(a) => abrirIa(a)}
                  estados={estadosDeIa}
                  temSelecao={!!(selecao?.trecho ?? trechoDaIa)}
                  protegido={perfilProtegido()}
                  aoConhecerPlanos={aoConhecerPlanos}
                  parceiro={
                    <PainelDoParceiro
                      key={`${selecao?.trecho.texto ?? trechoDaIa?.texto ?? ''}\u0000${modoDoParceiro ?? ''}`}
                      livro={livroParaOParceiro(livroId, guardado?.origem)}
                      tituloDoCapitulo={local?.tocItem?.label?.trim() ?? ''}
                      selecao={(selecao?.trecho ?? trechoDaIa)?.texto ?? ''}
                      fraseDaSelecao={(selecao?.trecho ?? trechoDaIa)?.frase}
                      idiomaDoLivro={idiomaRef.current}
                      idiomaDaPessoa={baseLang(langConfig.mine)}
                      lerSecao={() => motorRef.current?.secaoAtual() ?? null}
                      modoInicial={modoDoParceiro}
                      aoEsgotarCota={(j) => setCotaEsgotada((c) => ({ ...c, parceiro: j }))}
                      aoGuardar={guardarTrecho}
                    />
                  }
                  capitulo={
                    <PainelDaTraducao
                      key={local?.section?.current ?? 0}
                      paragrafos={motorRef.current?.secaoAtual()?.paragrafos ?? []}
                      idiomaDoLivro={idiomaRef.current}
                      idiomaDaPessoa={baseLang(langConfig.mine)}
                      traduzir={traduzirParagrafo}
                    />
                  }
                />
              )}
              {painel === 'anotacoes' && (
                <PainelDeAnotacoes
                  anotacoes={anotacoes}
                  naoLocalizadas={naoLocalizadas}
                  estado={sinc}
                  podeBaixarTexto={dominioPublico}
                  podeBaixarEpub={dominioPublico && guardado?.formato === 'epub'}
                  aoIr={(a) => {
                    void motorRef.current?.ir(a.alvo.cfi);
                    if (window.matchMedia?.('(max-width: 900px)').matches) setPainel(null);
                  }}
                  aoEditarNota={(a, n) => void editarNota(a, n)}
                  aoApagar={(a) => void apagar(a)}
                  aoExportar={(f) => void exportar(f)}
                  incluirTraducoes={balaoLigado ? { valor: incluirTraducoes, aoMudar: setIncluirTraducoes } : undefined}
                />
              )}
            </div>
          </aside>
        )}
      </div>

      {selecaoFirme && (
        <Suspense fallback={null}>
          <CamadaDeSelecao
            idioma={idiomaRef.current}
            aoAjustar={(r, indice) => {
              selecionarTrecho(r, indice);
              publicarTrecho(r.startContainer.ownerDocument!, r, indice, 'alca');
            }}
          />
        </Suspense>
      )}

      {balaoLigado && selecao?.rect && (modoTraducao || balaoAberto) && (
        <Suspense fallback={null}>
          <BalaoDaTraducao
            key={selecao.cfi}
            trecho={{
              texto: selecao.trecho.texto,
              frase: selecao.trecho.frase,
              paragrafo: selecao.paragrafo || selecao.trecho.frase,
              idioma: selecao.trecho.idioma,
            }}
            rect={selecao.rect}
            area={areaDoLeitor()}
            colunas={colunasDoLeitor()}
            destino={toBcp47(langConfig.mine)}
            estado={estadosDeIa['traduzir-trecho']}
            modoAuto={modoTraducao}
            traduzir={traduzirFrase}
            aoTraduzir={(texto, traducao) => guardarTraducao(livroId, texto, traducao)}
            aoFechar={() => {
              setBalaoAberto(false);
              setModoTraducao(false);
              gravarLocal(LS_MODO_TRADUCAO, '0');
            }}
            comando={comandoDoBalao}
            aoAjustarNivel={aoAjustarNivelDoBalao(ajustarNivelLigado, {
              texto: selecao.trecho.texto,
              frase: selecao.trecho.frase,
              paragrafo: selecao.paragrafo || selecao.trecho.frase,
              idioma: selecao.trecho.idioma,
            })}
          />
        </Suspense>
      )}

      {ajustarNivelLigado && (
        <Suspense fallback={null}>
          <PainelAjustarNivel
            idiomaDaPessoa={baseLang(langConfig.mine)}
            paragrafosDoCapitulo={() => motorRef.current?.secaoAtual()?.paragrafos ?? []}
            aoOuvir={(texto, idioma) => lerEmVozAlta(texto, idioma)}
          />
        </Suspense>
      )}

      {selecao && (
        <BarraDaSelecao
          key={selecao.cfi}
          rect={selecao.rect ?? null}
          area={areaDoLeitor()}
          celular={window.matchMedia?.('(pointer: coarse)').matches ?? false}
          trecho={selecao.trecho}
          destino={toBcp47(langConfig.mine)}
          traduzir={traduzir}
          aoGrifar={(cor) => {
            const s = selecao;
            setSelecao(null);
            void criar('grifo', { cor }, s);
          }}
          aoAnotar={(nota) => {
            const s = selecao;
            setSelecao(null);
            void criar(nota ? 'nota' : 'grifo', { nota }, s);
          }}
          aoFechar={() => {
            setSelecao(null);
            motorRef.current?.desmarcar();
          }}
          aoConhecerPlanos={aoConhecerPlanos}
          modoTraducao={
            balaoLigado && selecao.rect
              ? {
                  ligado: modoTraducao,
                  aoAlternar: () => {
                    const v = !modoTraducao;
                    setModoTraducao(v);
                    gravarLocal(LS_MODO_TRADUCAO, v ? '1' : '0');
                  },
                  aoTraduzir: () => setBalaoAberto(true),
                }
              : undefined
          }
          explicar={estadosDeIa.explicar}
          parceiro={estadosDeIa.parceiro}
          aoPerguntar={() => {
            setTrechoDaIa(selecao.trecho);
            abrirIa('parceiro', 'pergunta');
            setSelecao(null);
          }}
          aoVerPalavra={
            selecao.palavra
              ? () => {
                  const p = selecao.palavra!;
                  /* A barra some ao abrir o cartão: o foco vai para o cartão (este é o caminho do teclado). */
                  void abrirPalavra(
                    selecao.trecho.texto,
                    p.range,
                    p.indice,
                    linkExternoDe(p.range.startContainer),
                    true,
                  );
                }
              : undefined
          }
        />
      )}

      {avatarNaTela && (
        <AvatarDoNarrador
          vista={vistaNarrador}
          ctl={avatar}
          ponte={ponte}
          elencoLigado={elenco.disponivel && elenco.ligado && elenco.avatar}
        />
      )}

      <div className="leitor-base" data-narrando={narracaoAberta ? '' : undefined}>
        {narracaoAberta && (
          <BarraDoNarrador
            vista={vistaNarrador}
            narrador={narradorRef.current}
            ajustesAbertos={painel === 'narracao'}
            desenhos={desenhos}
            aoAlternar={() => {
              if (vozDaNuvemDisponivel()) destravarVozDaNuvem();
              narradorRef.current?.alternar();
            }}
            aoAjustes={() => {
              setElencoNoTopo(false);
              abrirPainel('narracao');
            }}
            aoParar={fecharNarracao}
            frasePorFrase={audiolivrosLigados && frasePorFraseLigada}
            convite={
              convidarVoz ? (
                <ConviteDaVozNoAparelho
                  idioma={idiomaRef.current}
                  aoFicarPronta={() => void narradorRef.current?.anteciparVozLocal()}
                />
              ) : undefined
            }
          />
        )}

        <footer className="leitor-pe">
          <button
            type="button"
            className="leitor-botao leitor-virar"
            aria-label={t('Página anterior')}
            disabled={estado !== 'pronto'}
            onClick={() => void motorRef.current?.esquerda()}
          >
            <ChevronLeft aria-hidden />
          </button>
          <div className="leitor-progresso">
            <label className="sr" htmlFor="leitor-posicao">
              {t('Posição no livro')}
            </label>
            <input
              id="leitor-posicao"
              type="range"
              min={0}
              max={100}
              step={1}
              value={pct}
              disabled={estado !== 'pronto'}
              aria-valuetext={t('{pct}% do livro', { pct })}
              onChange={(e) => void motorRef.current?.irParaFracao(Number(e.target.value) / 100)}
            />
            <span className="leitor-onde-esta" data-testid="leitor-progresso">
              {local?.tocItem?.label?.trim() ? `${local.tocItem.label.trim()} · ` : ''}
              {pct}%
            </span>
          </div>
          {/* Quanto do capítulo a pessoa já conhece: um chip ao lado de onde ela está (era uma faixa inteira em cima). */}
          {estado === 'pronto' && !info?.ehPdf && (
            <CoberturaDoConteudo trechos={trechosDaSecao} idioma={idioma} tipo="capitulo" compacta />
          )}
          <button
            type="button"
            className="leitor-botao leitor-virar"
            aria-label={t('Próxima página')}
            disabled={estado !== 'pronto'}
            onClick={() => void motorRef.current?.direita()}
          >
            <ChevronRight aria-hidden />
          </button>
        </footer>
      </div>

      <p className="sr" aria-live="polite" role="status">
        {anuncio}
      </p>

      {pratica && destaqueNaFlag && (
        <Suspense fallback={null}>
          <PraticaDoCapitulo
            idioma={idioma}
            tocadas={pratica.tocadas}
            candidatas={pratica.candidatas}
            guardar={(p) => guardarTrecho(p, '', false)}
            aoPraticar={() => {
              setPratica(null);
              navegarPara({ view: 'cartoes', estudando: true });
            }}
            aoFechar={() => setPratica(null)}
          />
        </Suspense>
      )}

      {palavra && (
        <CartaoDaPalavra
          vocab={palavra.vocab}
          mtNote={palavra.mtNote}
          comDesenho={sinal && comDesenhos && !palcoAoLado}
          contexto={palavra.contexto}
          formaDeConsulta={palavra.forma}
          destino={toBcp47(langConfig.mine)}
          ancora={palavra.ancora}
          porTeclado={palavra.porTeclado}
          podeOuvir={!!palavra.idioma && haVozPara(palavra.idioma)}
          aoOuvir={() =>
            speak(palavra.vocab.word, { lang: toBcp47(palavra.idioma || langConfig.studying), rate: ttsSpeed })
          }
          velocidade={ttsSpeed}
          aoMudarVelocidade={setTtsSpeed}
          salva={noDeck.has(palavra.vocab.word.toLowerCase())}
          aoSalvar={() => void salvarNoDeck(palavra.vocab)}
          traduzirFrase={traduzirFrase}
          imagens={palavra.imagens}
          link={palavra.link}
          etiqueta={etiquetaDaPalavra(palavra.vocab.word, palavra.idioma)}
          vocabulario={
            destaqueNaFlag
              ? {
                  fichar: () => salvarNoDeck(palavra.vocab),
                  aoRevisar: () => navegarPara({ view: 'cartoes', estudando: true }),
                }
              : undefined
          }
          extra={<HistoricoNaFolha palavra={palavra.vocab.word} idioma={palavra.idioma} />}
          aoConhecerPlanos={perfilProtegido() ? undefined : aoConhecerPlanos}
          aoFechar={fecharPalavra}
        />
      )}
    </div>
  );
}
