import React, { Suspense, useEffect, useState } from 'react';

import LayoutEditorToolbar from './components/LayoutEditorToolbar';
import PracticeMenu from './components/PracticeMenu';
// CODE-SPLITTING: as demais views e overlays pesados carregam SOB DEMANDA. Antes, tudo caía num único
// bundle de arranque (~1,9 MB) — incluindo o onnxruntime-web/VAD (Captura), o recharts (Métricas) e o
// gateway/offlineTranscribe (Análise/Biblioteca), pesos que só importam quando você abre aquela tela.
// Agora cada view puxa o seu chunk quando aberta → app leve e dinâmica.
import { PaginaDoInterprete } from './components/views/captura/interprete/paginaSobDemanda';
import { lazyComRecarga } from './lib/lazyComRecarga';
import { quandoPassarOLcp, useDepoisDoLcp } from './lib/polimento/depoisDoLcp';
import { registrarTelas } from './lib/polimento/precarga';
/* As telas do menu têm o `import()` com nome: é o mesmo pedido que a pré-carga faz no toque do item do
   menu e com o navegador ocioso (`lib/polimento/precarga.ts`), para a tela não esperar o arquivo. */
const carregarCaptura = () => import('./components/views/LiveCapture');
const carregarBiblioteca = () => import('./components/views/Library');
const carregarLivros = () => import('./components/views/Livros');
const carregarAjustes = () => import('./components/views/Settings');
const carregarCartoes = () => import('./components/views/Cartoes');
const carregarJogar = () => import('./components/views/Play');
const carregarPerfil = () => import('./components/views/Perfil');
const carregarPlanos = () => import('./components/views/Planos');
const carregarSobre = () => import('./components/views/Sobre');
const carregarEstatisticas = () => import('./components/views/Estatisticas');
const carregarAjuda = () => import('./components/views/Ajuda');
const carregarLoja = () => import('./components/views/Loja');
const LiveCapture = lazyComRecarga(carregarCaptura);
const Library = lazyComRecarga(carregarBiblioteca);
/* Livros: o catálogo de domínio público. Pedaço de rota; o JSON do catálogo só desce quando a tela abre. */
const Livros = lazyComRecarga(carregarLivros);
const Analysis = lazyComRecarga(() => import('./components/views/Analysis'));
const Settings = lazyComRecarga(carregarAjustes);
/* Cartões: a casa da revisão, dos baralhos e do catálogo (o Vocabulário é a aba "Palavras" dela e
   desce só quando a aba abre). Pedaço de rota, fora do JS inicial. */
const Cartoes = lazyComRecarga(carregarCartoes);
const Play = lazyComRecarga(carregarJogar);
const IChat = lazyComRecarga(() => import('./components/IChat'));
const LayoutStudio = lazyComRecarga(() => import('./components/LayoutStudio'));
const Perfil = lazyComRecarga(carregarPerfil);
const Planos = lazyComRecarga(carregarPlanos);
const Sobre = lazyComRecarga(carregarSobre);
const Estatisticas = lazyComRecarga(carregarEstatisticas);
const Ajuda = lazyComRecarga(carregarAjuda);
const Diagnostico = lazyComRecarga(() => import('./components/views/Diagnostico'));
/* O leitor de livros (L2): o motor (foliate-js, PDF.js) e a tela descem só quando um livro abre. */
const Leitor = lazyComRecarga(() => import('./components/views/leitor/Leitor'));
/* A Leitura ativa (`/leitura`, flag `leitura_ativa`): o acervo e a tela descem só quando a flag deixa abrir. */
const LeituraAtiva = lazyComRecarga(() => import('./components/views/leituraAtiva/LeituraAtiva'));
/* O Diário (`/diario`, flag `diario`): a tela e o histórico local descem só quando a flag deixa abrir. */
const Diario = lazyComRecarga(() => import('./components/views/diario/Diario'));
const NaoEncontrado = lazyComRecarga(() => import('./components/views/NaoEncontrado'));
const Admin = lazyComRecarga(() => import('./components/views/Admin'));
const Loja = lazyComRecarga(carregarLoja);
/* A pré-carga passa pelo `carregar` de cada `lazyComRecarga`: o componente fica guardado e a primeira
   visita desenha a tela direto, sem o vazio do `Suspense` (auditoria de 23/10/2026, B3). O Intérprete
   pede também a página dele, que é um pedaço à parte dentro da captura. */
registrarTelas({
  capture: LiveCapture.carregar,
  interprete: () => Promise.all([LiveCapture.carregar(), PaginaDoInterprete.carregar()]),
  library: Library.carregar,
  livros: Livros.carregar,
  settings: Settings.carregar,
  cartoes: Cartoes.carregar,
  play: Play.carregar,
  profile: Perfil.carregar,
  planos: Planos.carregar,
  sobre: Sobre.carregar,
  estatisticas: Estatisticas.carregar,
  ajuda: Ajuda.carregar,
  loja: Loja.carregar,
  leituraAtiva: LeituraAtiva.carregar,
  diario: Diario.carregar,
});
// A casca e o Início: pedaços à parte, fora do JS inicial.
const TrilhoDoQuest = lazyComRecarga(() => import('./components/shell/TrilhoDoQuest'));
const InicioDoQuest = lazyComRecarga(() => import('./components/views/quest/InicioDoQuest'));
/* PEDIDOS JÁ NA CARGA DESTE MÓDULO (carga-rapida-no-celular, 2.2): a casca e o Início são a primeira pintura de
   todo mundo (o elemento do LCP é o cartão "Legendar agora"). Antes eles só eram pedidos quando o React os
   montava, depois da sessão e das configurações: uma ida à rede a mais no 4G lento. Na rota do Início, saem
   em paralelo com o resto do boot; nas outras telas, a casca. */
if (typeof window !== 'undefined') {
  void TrilhoDoQuest.carregar().catch(() => undefined);
  if (/^\/(app\/?)?$/.test(window.location.pathname)) void InicioDoQuest.carregar().catch(() => undefined);
}
/* O modal de resgate: só quando há recompensa na fila (a fila em si mora em `lib/filaDeRecompensas`).
   O chunk é PEDIDO NO ARRANQUE (efeito abaixo), fora do JS inicial: sob demanda pura, o download só
   começava quando a fila enchia, e o modal abria atrasado pelo tempo do chunk — já com a pessoa
   mexendo na tela, roubando o foco do que ela fazia (e2e `fundacao`: as setas da alça do iChat caíam
   no "Resgatar", o hover do menu esbarrava no diálogo). Pedido em paralelo com as métricas, ele chega
   pronto quando a fila enche, como no import estático de antes. */
const carregarRecompensaDesbloqueada = () => import('./components/RecompensaDesbloqueada');
const RecompensaDesbloqueada = lazyComRecarga(carregarRecompensaDesbloqueada);
const Login = lazyComRecarga(() => import('./components/Login'));
const ResetPassword = lazyComRecarga(() => import('./components/auth/ResetPassword'));
const DesafioSegundoFator = lazyComRecarga(() => import('./components/auth/DesafioSegundoFator'));
// O tour de boas-vindas só existe para quem AINDA não passou por ele (`onboarded === false`) —
// para todo mundo mais era peso morto no arranque (25 kB de fonte no chunk de entrada). Enquanto
// `onboarded` é `null` a tela já mostrava "Carregando…", então o fallback do Suspense abaixo é a
// mesma pintura que o usuário via antes: nada muda na tela, só o momento do download.
const Onboarding = lazyComRecarga(() => import('./components/Onboarding'));
// Fase 4: o aceite do responsável só existe para quem abriu o link do convite.
const AceiteDoResponsavel = lazyComRecarga(() => import('./components/conta/AceiteDoResponsavel'));
// O aviso de pagamento atrasado só existe para quem tem conta: carregado junto, levava o módulo
// inteiro da assinatura para o JS de arranque de todo mundo (orçamento do bundle, 30/09/2026).
const AvisoDePagamentoAtrasado = lazyComRecarga(() => import('./components/conta/AvisoDePagamentoAtrasado'));
const AvisoSemRede = lazyComRecarga(() => import('./components/conta/AvisoSemRede'));
// Pelo mesmo motivo: o aviso do responsável só existe para perfil protegido, e a migração só abre
// quando há dados no aparelho para subir depois de um login.
const AvisoDoResponsavel = lazyComRecarga(() => import('./components/conta/AvisoDoResponsavel'));
const ModalDeMigracao = lazyComRecarga(() => import('./components/conta/ModalDeMigracao'));
// Fora do pacote inicial (teto de 180 KB gzip): a pergunta da idade e o convite SUBSTITUEM a tela, como
// o login; o gate de conta e o host das ofertas aparecem POR CIMA do que a pessoa faz, e um chunk que
// falha não pode recarregar a página no meio de uma captura. Estes dois descem por `usePedacoDoQuest`
// (a falha é só um estado: nada aparece e nada recarrega; o resto do app já degrada sozinho).
const PerguntaDeIdade = lazyComRecarga(() => import('./components/conta/PerguntaDeIdade'));
const PortaDeEntrada = lazyComRecarga(() => import('./components/conta/PortaDeEntrada'));
const CartaoDeConvite = lazyComRecarga(() => import('./components/conta/CartaoDeConvite'));
const carregarGateDeConta = () => import('./components/conta/GateDeConta');
/* A busca global (Ctrl+K) só desce quando abre pela primeira vez: o atalho e o estado vivem em
   `useCommandPalette`, e a lista de destinos, o filtro e os ícones não precisam estar no pacote inicial. */
const carregarBuscaGlobal = () => import('./components/BuscaGlobal');
const carregarHostDeOfertas = () => import('./components/ofertas/HostDeOfertas');
/* O canvas de partículas (o motor do laço e o canvas, ~19 KB de fonte) desce logo depois da primeira
   pintura: é decoração e confirmação de gesto, não precisa estar no pacote inicial (teto de 180 KB gzip).
   Por `usePedacoDoQuest`: se o chunk não chegar, não há partícula e a página NÃO recarrega. */
const carregarParticulas = () => import('./components/ParticleCanvas');
import { aceitarAnonimo, conviteNoLugarDaTela, porta } from './components/conta/exigeConta';
import { usePedacoDoQuest } from './components/conta/quest/usePedacoDoQuest';
import FloatingScoreLayer from './components/FloatingScoreLayer';
import IndicadorDeSalvamento from './components/IndicadorDeSalvamento';
import Toaster from './components/Toast';
import Vazio from './components/ui/Vazio';
import PortaoDoDiario from './components/views/diario/PortaoDoDiario';
import PortaoDaLeituraAtiva from './components/views/leituraAtiva/PortaoDaLeituraAtiva';
import { capturaFoiBoa } from './core/ofertaUnica';
import { FLAG_NAVEGACAO_SIMPLES } from './core/planos';
import { carregarProtecao, fetchSessions } from './data/api';
import { lerTokenDoConvite } from './lib/conviteNaUrl';
import { edicaoEstatica } from './lib/edicaoEstatica';
import { carregarEntitlements } from './lib/entitlements';
import { tirarEsqueleto } from './lib/esqueleto';
import { useAcessoSemConta } from './lib/estado/useAcessoSemConta';
import { useAparencia, useHidratacaoDeAjustes } from './lib/estado/useAparencia';
import { useEmCheckout } from './lib/estado/useEmCheckout';
import { useGateDeConta } from './lib/estado/useGateDeConta';
import { useMetricas } from './lib/estado/useMetricas';
import { useNavegacao } from './lib/estado/useNavegacao';
import { notificarSessaoSalva, useNotificacoes } from './lib/estado/useNotificacoes';
import { useRecompensas } from './lib/estado/useRecompensas';
/* ESTADO POR DOMÍNIO — cada bloco que o App concentrava virou um hook em `lib/estado`. A ORDEM
   das chamadas abaixo é a ordem em que os efeitos rodavam antes da divisão, e é por isso que os
   hooks são chamados exatamente onde o bloco original estava. */
import { useSessaoSupabase } from './lib/estado/useSessaoSupabase';
import { tirarDaFila } from './lib/filaDeRecompensas';
import { useFlag } from './lib/flags';
import { equiparItem } from './lib/galeria/equipar';
import { t } from './lib/i18n';
import { estaAnonimo } from './lib/identidade';
import { useIdiomaDaInterfaceEscolhido } from './lib/langConfig';
import { dispararOferta } from './lib/ofertas/eventos';
import {
  aoMudarProtecao,
  armarProtecao,
  definirProtecao,
  estadoDaProtecao,
  type EstadoDeProtecao,
} from './lib/protecaoDoMenor';
import { navegarPara } from './lib/rotas';
import { sessaoAberta } from './lib/sessaoAberta';
import { play } from './lib/soundFx';
import { authRequired } from './lib/supabase';
import { Recording, ViewType } from './types';

export default function App() {
  /* A interface acompanha "meu idioma" do perfil — um lugar só, no topo, para não haver tela que
     troque e tela que não. Ver `useIdiomaDaInterfaceEscolhido`. */
  useIdiomaDaInterfaceEscolhido();

  const [activeView, setActiveView] = useState<ViewType>('hub');
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [selectedRecordingId, setSelectedRecordingId] = useState<string | null>(null);
  const [resumingRecordingId, setResumingRecordingId] = useState<string | null>(null);
  /* O visitante sem conta não tem apresentação (`useHidratacaoDeAjustes` sempre devolve `true` para ele): sem
     esperar o servidor em memória, o Início pinta no primeiro desenho (carga-rapida-no-celular, 2.4). */
  const [onboarded, setOnboarded] = useState<boolean | null>(() => (authRequired && estaAnonimo() ? true : null));

  const { session, recovery, setRecovery, processingCallback, segundoFatorPendente, reconferirSegundoFator } =
    useSessaoSupabase();

  /* No checkout (`/plano/assinar`, `/plano/assinado`) nada sobe por cima nem toma a tela: a
     migração e a pergunta da idade esperam a pessoa sair dali (funil de venda, 2026-09-29). */
  const emCheckout = useEmCheckout(activeView);

  const {
    anonimo,
    semContaAceito,
    setSemContaAceito,
    pedindoLogin,
    setPedindoLogin,
    gate,
    migracao,
    setMigracao,
    fecharGate,
  } = useGateDeConta({ adiarMigracao: emCheckout });
  /* O atalho do site (`/app?entrar=login|signup`): lido uma vez, já com a identidade resolvida, e tirado da
     barra. Só pede a porta a quem está sem conta num app que tem conta (`semContaComPorta`); no self-host, na
     edição estática e com sessão o parâmetro só sai da URL. */
  useEffect(() => {
    /* Sob demanda: só quem chega com `?entrar=` paga o módulo (orçamento do JS inicial). */
    if (!window.location.search.includes('entrar=')) return;
    void import('./lib/entrarNaUrl').then((m) => m.aplicarEntrarDaUrl(setPedindoLogin)).catch(() => {});
  }, [session, anonimo, setPedindoLogin]);
  /* O gate só desce quando o evento `babel_exige_conta` abre (gate !== null); o host das ofertas
     desce já no primeiro desenho, porque escuta eventos desde o começo. */
  const { Componente: GateDeConta } = usePedacoDoQuest(carregarGateDeConta, gate !== null);
  /* As ofertas, as partículas, o modal de recompensa e o iChat não desenham o Início: descem depois do LCP. */
  const passouLcp = useDepoisDoLcp();
  const { Componente: HostDeOfertas } = usePedacoDoQuest(carregarHostDeOfertas, !edicaoEstatica() && passouLcp);

  const {
    theme,
    setTheme,
    fonte,
    setFonte,
    darkMode,
    toggleDarkMode,
    isStudioOpen,
    setIsStudioOpen,
    buscaAberta,
    setBuscaAberta,
    ageProfile,
    setAgeProfile,
    menuPosition,
    setMenuPosition,
    soundEnabled,
    toggleSound,
    animationsEnabled,
    toggleAnimations,
    performanceMode,
    togglePerformanceMode,
    fontScale,
    setFontScale,
    setThemeState,
    setFonteState,
    setDarkMode,
    setAgeProfileState,
  } = useAparencia();
  const { Componente: ParticleCanvas } = usePedacoDoQuest(carregarParticulas, !performanceMode && passouLcp);
  const { Componente: BuscaGlobal } = usePedacoDoQuest(carregarBuscaGlobal, buscaAberta);

  useEffect(() => {
    quandoPassarOLcp(() => void carregarRecompensaDesbloqueada().catch(() => undefined));
  }, []);

  // Entitlements: o servidor decide o plano; o cliente só cacheia para pintar. Recarrega quando a
  // sessão muda (login/logout), que é quando a resposta pode mudar.
  useEffect(() => {
    if (authRequired && !session) return;
    void carregarEntitlements();
  }, [session]);

  /* PERFIL PROTEGIDO (Fase 4 — ECA Digital, LGPD art. 14). No modo público, a proteção nasce
     "armada": o funil espera a primeira resposta de `/api/me/idade` antes de mandar dados para a
     nuvem, para que a conta de menor sem responsável não escreva no servidor nem por um instante.
     A chave é o id do usuário, e não o objeto da sessão, que muda a cada renovação de token. */
  const [protecao, setProtecao] = useState<EstadoDeProtecao | null>(() => {
    if (authRequired) armarProtecao();
    return null;
  });
  useEffect(() => aoMudarProtecao(() => setProtecao(estadoDaProtecao())), []);
  const idDaConta = (session as { user?: { id?: string } } | null | undefined)?.user?.id ?? null;
  useEffect(() => {
    if (!authRequired || session === undefined) return;
    if (!idDaConta) {
      definirProtecao(null);
      return;
    }
    armarProtecao();
    void carregarProtecao();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idDaConta, session === undefined]);
  const [tokenDoConvite, setTokenDoConvite] = useState<string | null>(lerTokenDoConvite);

  // Fase 2: carrega as sessões reais do backend (substitui o mockData seed). Recarrega quando a
  // conta passa a (ou deixa de) depender do responsável: os dados trocam entre nuvem e aparelho.
  const restrita = !!protecao?.restrita;
  /* A lista já respondeu? Até lá, `/sessao/<id>` aberto direto numa aba nova espera por ela
     (`sessaoAberta`), em vez de montar a Análise sem gravação. */
  const [gravacoesCarregadas, setGravacoesCarregadas] = useState(false);
  useEffect(() => {
    fetchSessions()
      .then(setRecordings)
      .catch(() => setRecordings([]))
      .finally(() => setGravacoesCarregadas(true));
  }, [restrita]);

  const { metrics, recordes, progress, missoes, missoesPendentes, setVersaoDasMetricas } = useMetricas(
    recordings.length,
  );

  const { ctxConquistas, filaDeRecompensas, setFilaDeRecompensas, lojaAba, setLojaAba, abrirEstudio, equiparCtx } =
    useRecompensas({
      metrics,
      recordes,
      progress,
      setVersaoDasMetricas,
      setTheme,
      setFonte,
      setMenuPosition,
      setIsStudioOpen,
    });

  // O sino: os fatos que o app já produz viram notificação (ver lib/estado/useNotificacoes).
  useNotificacoes({ metrics, progress, filaDeRecompensas, missoes });

  useHidratacaoDeAjustes({ setThemeState, setDarkMode, setFonteState, setAgeProfileState, setOnboarded });

  const {
    analysisSubTab,
    setAnalysisSubTab,
    liveTranscription,
    setLiveTranscription,
    isChatOpen,
    setIsChatOpen,
    isChatDocked,
    setIsChatDocked,
    practiceSeed,
    setPracticeSeed,
    recorteDoJogar,
    setRecorteDoJogar,
    cartoesAba,
    setCartoesAba,
    ajustesAba,
    setAjustesAba,
    estudo,
    livroAberto,
    navigateTo,
  } = useNavegacao({
    activeView,
    setActiveView,
    selectedRecordingId,
    setSelectedRecordingId,
    setResumingRecordingId,
    recordings,
    lojaAba,
    setLojaAba,
    setPedindoLogin,
  });
  /* Acesso sem conta v2 (flag `acesso_restrito_sem_conta`): depois da 1ª sessão, a porta obrigatória; e a
     leitura de um livro DO CATÁLOGO (`/livros/<id>/ler`) sem `podeLer` também cai nela, com a volta ao livro
     guardada. O livro trazido pela pessoa (`meu-…`) é um arquivo dela, lido só no aparelho: segue livre.
     Flag desligada = sempre `livre`, o app de antes. */
  const lendoLivro = activeView === 'livros' && !!livroAberto?.lendo && !livroAberto.id.startsWith('meu-');
  const { acesso, faixa: faixaSemConta, declararFaixa } = useAcessoSemConta({ anonimo, activeView, lendoLivro });

  /* A ABA DE AJUSTES mora na navegação (é o que `/ajustes/<aba>` espelha). Um atalho do shell —
     "Som, animações e desempenho" abre Aparência, a engrenagem do sino abre Notificações — passa a
     aba em `navigateTo`; ao ir para outra tela ela zera (`useNavegacao`), para a próxima entrada pelo menu cair na padrão. */
  /* ⌘, / Ctrl+, abre os Ajustes de qualquer tela (o atalho que os apps de computador têm). */
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== ',' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.defaultPrevented) return;
      /* Não atropela quem digita nem um diálogo aberto. */
      const alvo = e.target instanceof HTMLElement ? e.target : null;
      if (alvo?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return;
      e.preventDefault();
      navigateTo('settings');
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [navigateTo]);

  /**
   * `shouldRedirect=false` = "salvar e continuar na tela" (o usuário segue capturando).
   * O UPSERT importa: uma sessão retomada volta com o MESMO id, então um prepend cego
   * a duplicaria na Biblioteca.
   */
  const handleSaveRecording = (recording: Recording, shouldRedirect: boolean = true) => {
    setRecordings((prev) =>
      prev.some((r) => r.id === recording.id)
        ? prev.map((r) => (r.id === recording.id ? recording : r))
        : [recording, ...prev],
    );
    setSelectedRecordingId(recording.id);
    setResumingRecordingId(null);
    notificarSessaoSalva(recording);
    // Salvar uma sessão é a conclusão mais concreta da app — é o momento que merece o acorde.
    play('success');
    /* Fim de sessão de estudo (Fase 8): DEPOIS de salvar, nunca durante a captura. O host decide se
       aparece alguma coisa (flag, frequência, 3 minutos de sessão, uma por sessão). */
    dispararOferta('fim_de_sessao', { origem: 'captura', sessaoBoa: capturaFoiBoa(recording.wordCount) });
    if (shouldRedirect) {
      // Sem conta a análise não existe; o destino natural é jogar com o que acabou de ser gravado.
      if (anonimo) {
        setActiveView('play');
        return;
      }
      setAnalysisSubTab('transcript');
      setActiveView('analysis');
    }
  };

  /* Fora do Início, o esqueleto do HTML (carga-rapida-no-celular) não é a tela: sai na hora (outra tela, a porta
     de login, a apresentação, a recuperação, o desafio do 2FA, o convite). */
  const outraTela =
    activeView !== 'hub' ||
    !!pedindoLogin ||
    acesso === 'porta' ||
    recovery ||
    onboarded === false ||
    !!tokenDoConvite ||
    segundoFatorPendente ||
    (authRequired && processingCallback);
  useEffect(() => {
    if (outraTela) tirarEsqueleto();
  }, [outraTela]);

  const selectedRecording = recordings.find((r) => r.id === selectedRecordingId) || recordings[0];
  const analiseAberta = sessaoAberta({
    carregadas: gravacoesCarregadas,
    gravacoes: recordings,
    id: selectedRecordingId,
  });

  // Map sub tabs like reading and study to distinct views for precise iChat context matching
  const mappedActiveViewForChat: ViewType =
    activeView === 'analysis'
      ? analysisSubTab === 'reading'
        ? 'reading'
        : 'analysis'
      : activeView === 'cartoes' && estudo
        ? /* A rodada aberta dentro de Cartões é, para o tutor, a revisão de sempre. */
          'study'
        : activeView;

  // Item aceso no menu (protótipo): a sessão vive na Biblioteca; a revisão, em Cartões.
  /* Livros tem item próprio no menu (27/10/2026): o catálogo, o detalhe e o leitor acendem "Livros"; só a
     aula (analysis) vive na Biblioteca. */
  /* A navegação "O Início é o menu" (flag `navegacao_simples`): a casca vira coluna, com o cabeçalho em cima. */
  const navSimples = useFlag(FLAG_NAVEGACAO_SIMPLES);
  const viewDoMenu: ViewType = activeView === 'analysis' ? 'library' : activeView === 'leitor' ? 'livros' : activeView;
  /* Sem conta, o convite fica NO LUGAR da tela que exige conta: uma regra só decide os dois lados. */
  const conviteNaTela = conviteNoLugarDaTela(activeView, anonimo);

  // Marco 1: OAuth/recuperação voltando em /auth/callback — aguarda o supabase-js processar a URL.
  if (authRequired && processingCallback) {
    return (
      <div className="flex h-tela w-full items-center justify-center bg-canvas text-ink-muted text-sm">
        {t('Concluindo login…')}
      </div>
    );
  }
  // Marco 1: porta de login. Só no modo público (authRequired); no local é pulada inteira.
  if (authRequired && session === undefined) {
    return (
      <div className="flex h-tela w-full items-center justify-center bg-canvas text-ink-muted text-sm">
        {t('Carregando…')}
      </div>
    );
  }
  if (authRequired && recovery) {
    return (
      <Suspense
        fallback={
          <div className="flex h-tela w-full items-center justify-center bg-canvas text-ink-muted text-sm">
            {t('Carregando…')}
          </div>
        }
      >
        <ResetPassword onDone={() => setRecovery(false)} />
        <Toaster />
      </Suspense>
    );
  }
  /* Fase 6 — 2FA de verdade: com app autenticador ativo, a sessão de senha/Google é aal1 e o servidor
     recusa as rotas sensíveis. O código é pedido aqui, logo depois do login. */
  if (authRequired && session && segundoFatorPendente) {
    return (
      <Suspense
        fallback={
          <div className="flex h-tela w-full items-center justify-center bg-canvas text-ink-muted text-sm">
            {t('Carregando…')}
          </div>
        }
      >
        <DesafioSegundoFator onConcluido={reconferirSegundoFator} />
        <Toaster />
      </Suspense>
    );
  }
  const destinoDaPorta = porta({
    authRequired,
    temSessao: !!session,
    anonimoAceito: semContaAceito,
    pedindoLogin: !!pedindoLogin,
    acesso,
  });
  if (destinoDaPorta === 'porta-obrigatoria') {
    return (
      <Suspense
        fallback={
          <div className="flex h-tela w-full items-center justify-center bg-canvas text-ink-muted text-sm">
            {t('Carregando…')}
          </div>
        }
      >
        <PortaDeEntrada
          faixa={faixaSemConta}
          aoDeclarar={declararFaixa}
          modoInicial={pedindoLogin === 'login' ? 'login' : 'signup'}
          aoVoltarAoLivro={
            lendoLivro && livroAberto ? () => navegarPara({ view: 'livros', livroId: livroAberto.id }) : undefined
          }
        />
        <Toaster />
      </Suspense>
    );
  }
  if (destinoDaPorta === 'login') {
    return (
      <Suspense
        fallback={
          <div className="flex h-tela w-full items-center justify-center bg-canvas text-ink-muted text-sm">
            {t('Carregando…')}
          </div>
        }
      >
        <Login
          modoInicial={pedindoLogin === 'signup' ? 'signup' : 'login'}
          onContinuarSemConta={() => {
            aceitarAnonimo();
            setSemContaAceito(true);
            setPedindoLogin(false);
          }}
        />
        <Toaster />
      </Suspense>
    );
  }

  /* A IDADE antes de tudo o que é da conta: sem ela o app não sabe qual perfil aplicar. No
     checkout, não: o próprio Checkout pergunta no formulário, e esta tela inteira o derrubaria. */
  if (authRequired && idDaConta && protecao && !protecao.nascimentoInformado && !emCheckout) {
    return (
      <>
        <Suspense fallback={null}>
          <PerguntaDeIdade aoConcluir={() => void carregarProtecao()} />
        </Suspense>
        <Toaster />
      </>
    );
  }
  /* O LINK DO CONVITE aberto pelo responsável (guardado durante o login). */
  if (authRequired && idDaConta && tokenDoConvite) {
    return (
      <Suspense
        fallback={
          <div className="flex h-tela w-full items-center justify-center bg-canvas text-ink-muted text-sm">
            Carregando…
          </div>
        }
      >
        <AceiteDoResponsavel token={tokenDoConvite} aoSair={() => setTokenDoConvite(null)} />
        <Toaster />
      </Suspense>
    );
  }

  if (onboarded === null) {
    return (
      <div className="flex h-tela w-full items-center justify-center bg-canvas text-ink-muted text-sm">Carregando…</div>
    );
  }
  if (onboarded === false) {
    return (
      <Suspense
        fallback={
          <div className="flex h-tela w-full items-center justify-center bg-canvas text-ink-muted text-sm">
            Carregando…
          </div>
        }
      >
        <Onboarding onComplete={() => setOnboarded(true)} />
        <Toaster />
      </Suspense>
    );
  }

  return (
    // `h-dvh`: com 100vh a raiz cinza (bg-surface) ficava maior que a viewport dinamica e o
    // overflow-hidden cortava o rodape, a "faixa cinza" que escondia conteudo na Captura.
    <div data-raiz-do-app className="@container/app flex flex-col h-tela w-full bg-canvas overflow-hidden relative">
      <div className="flex-1 flex min-h-0 w-full q-casca" data-nav={navSimples ? 'simples' : undefined}>
        {/* O trilho é um chunk à parte: sem reservar o lugar dele, o <main> nascia com a largura toda e
             saltava 108 px quando o trilho chegava (CLS 0,08 em toda tela do desktop). A reserva (`index.css`)
             tem as mesmas medidas do trilho, na janela larga e na estreita. */}
        <Suspense fallback={<div className={navSimples ? 'ns-cab-reserva' : 'q-trilho-reserva'} aria-hidden="true" />}>
          <TrilhoDoQuest
            activeView={viewDoMenu}
            /* É este caminho que abre Ajustes na aba pedida (o botão
                 "Preferências de notificação" do painel Mais caía em Idiomas). */
            onChangeView={navigateTo}
            aoEntrar={authRequired && anonimo ? () => setPedindoLogin(true) : undefined}
            aoBuscar={() => setBuscaAberta(true)}
            ageProfile={ageProfile}
            semConta={anonimo}
            darkMode={darkMode}
            toggleDarkMode={toggleDarkMode}
            soundEnabled={soundEnabled}
            toggleSound={toggleSound}
            performanceMode={performanceMode}
            togglePerformanceMode={togglePerformanceMode}
            /* O número do dia no item Cartões: o que vence agora, do perfil que o App já carregou. */
            cartoesHoje={anonimo ? null : (metrics?.dueToday ?? null)}
          />
        </Suspense>

        <main
          className={`@container/conteudo flex-1 min-w-0 flex flex-col h-full relative overflow-hidden bg-canvas age-${ageProfile}`}
        >
          {/* O AMBIENTE fica fora do perfil sênior de propósito: movimento contínuo de fundo é
              exatamente o que atrapalha quem já tem dificuldade de leitura. As RAJADAS continuam
              para os três, são curtas e confirmam uma ação que a pessoa acabou de fazer. */}
          {/* MODO LEVE (`reduzirEfeitos()`, que é o `performanceMode`, ligado sozinho no Quest e no
              celular fraco): o componente nem monta. Ele já devolvia `null` inativo; não montar deixa
              explícito aqui que partícula não existe no modo leve (o Quest é limitado por fill-rate,
              diretriz da Meta). O agente de telas cuida do resto dos efeitos. */}
          {!performanceMode && ParticleCanvas && (
            <ParticleCanvas
              enabled={animationsEnabled}
              performanceMode={performanceMode}
              theme={theme}
              darkMode={darkMode}
              /* SEM AMBIENTE (dono, 22/10/2026: "deixe somente o necessário"). O ambiente para todos
                 (27/08) mantinha o laço a 60 quadros por segundo em toda tela, o tempo todo: em repouso,
                 o processo da GPU ia de 34 para 117 ms/s e o worker gastava 14–22 ms/s (auditoria de
                 10/10, G11). Sem ele o motor dorme (`motorDeParticulas.ts`, "SONO DO LOOP") e só acorda
                 para as RAJADAS curtas (confete, +Seeds), que confirmam uma ação e param sozinhas. */
              ambient={false}
            />
          )}
          {/* Os números que sobem ("+10", "×3") — camada própria, no topo da árvore, para não
              serem cortados pelo `overflow` de nenhum container de jogo. */}
          <FloatingScoreLayer />
          {/* O salvamento da captura continua fora da tela: o selo diz isso a quem saiu dela. */}
          <IndicadorDeSalvamento
            naCaptura={activeView === 'capture' || activeView === 'interprete'}
            aoVerCaptura={() => navigateTo('capture')}
          />
          <LayoutEditorToolbar />
          {protecao?.restrita && activeView === 'hub' && (
            <Suspense fallback={null}>
              <AvisoDoResponsavel estado={protecao} />
            </Suspense>
          )}
          {/* A assinatura com pagamento atrasado (past_due), em qualquer tela menos Planos, onde já está. */}
          {activeView !== 'planos' && !anonimo && !edicaoEstatica() && (
            <Suspense fallback={null}>
              <AvisoDePagamentoAtrasado />
            </Suspense>
          )}
          {/* Sem internet: o que funciona e o que espera a rede (`modo-offline-declarado`). */}
          <Suspense fallback={null}>
            <AvisoSemRede />
          </Suspense>
          {/* A CAMADA DE POLIMENTO: a borda de rolagem e a tela que sai e entra na troca
              (`src/lib/polimento/telas.ts`). */}
          <div className="px-borda" aria-hidden="true" />
          <div className="px-tela">
            <Suspense
              fallback={
                <div className="carregando-da-tela flex-1 flex items-center justify-center text-ink-muted text-sm">
                  Carregando…
                </div>
              }
            >
              {/* Na edição estática, Estatísticas roda inteira no servidor em memória e a tela abaixo
                já monta sem conta — o cartão por cima dela só contradiria o que aparece. */}
              {conviteNaTela && (
                <CartaoDeConvite view={activeView} onEntrar={setPedindoLogin} onVoltar={() => setActiveView('hub')} />
              )}
              {activeView === 'hub' && (
                <InicioDoQuest
                  onChangeView={navigateTo}
                  recordings={recordings}
                  progress={progress}
                  metrics={metrics}
                  missoes={missoes}
                  semConta={anonimo}
                  ageProfile={ageProfile}
                  carregandoSessoes={!gravacoesCarregadas}
                  missoesPendentes={missoesPendentes}
                />
              )}
              {/* O Intérprete é a MESMA captura (o pipeline, as fontes, o salvar), aberta na tela de
                começar a conversa. A `key` separa as duas: trocar de uma para a outra começa do zero. */}
              {(activeView === 'capture' || activeView === 'interprete') && (
                <LiveCapture
                  key={activeView}
                  entrada={activeView === 'interprete' ? 'interprete' : 'captura'}
                  onSave={handleSaveRecording}
                  onTranscriptChange={setLiveTranscription}
                  resumingRecordingId={activeView === 'capture' ? resumingRecordingId : null}
                  recordings={recordings}
                  onRecordingsChange={setRecordings}
                  onChangeView={navigateTo}
                  onEntrar={() => setPedindoLogin(true)}
                  ageProfile={ageProfile}
                />
              )}
              {activeView === 'library' && !conviteNaTela && (
                <Library
                  onChangeView={navigateTo}
                  recordings={recordings}
                  onRecordingsChange={setRecordings}
                  ageProfile={ageProfile}
                />
              )}
              {activeView === 'livros' && <Livros livroAberto={livroAberto} ageProfile={ageProfile} />}
              {/* `selectedRecordingId` e NÃO `selectedRecording`: este último cai na gravação mais
              recente quando não há id, e o filtro de sessão ligaria sozinho sem ninguém pedir. */}
              {activeView === 'play' && (
                <Play
                  onChangeView={navigateTo}
                  ageProfile={ageProfile}
                  progress={progress}
                  metrics={metrics}
                  recording={selectedRecordingId ? selectedRecording : null}
                  seed={practiceSeed}
                  recorte={recorteDoJogar}
                  aoUsarRecorte={() => setRecorteDoJogar(null)}
                  soundEnabled={soundEnabled}
                  toggleSound={toggleSound}
                />
              )}
              {activeView === 'analysis' && !conviteNaTela && analiseAberta.tipo === 'carregando' && (
                <div
                  className="carregando-da-tela flex flex-1 items-center justify-center p-10 text-ink-muted text-sm"
                  role="status"
                >
                  {t('Carregando…')}
                </div>
              )}
              {activeView === 'analysis' &&
                !conviteNaTela &&
                (analiseAberta.tipo === 'nao-encontrada' || analiseAberta.tipo === 'vazia') && (
                  <div className="tela">
                    <Vazio
                      titulo={
                        analiseAberta.tipo === 'vazia' ? t('Nenhuma sessão ainda') : t('Não encontramos esta sessão')
                      }
                      explicacao={
                        analiseAberta.tipo === 'vazia'
                          ? t('Capture uma aula, um vídeo ou uma conversa, e a análise aparece aqui.')
                          : t('Ela pode ter sido apagada, ou ser de outra conta. As suas sessões estão na Biblioteca.')
                      }
                      acao={{ rotulo: t('Ir para a Biblioteca'), aoClicar: () => navigateTo('library') }}
                    />
                  </div>
                )}
              {activeView === 'analysis' && !conviteNaTela && analiseAberta.tipo === 'sessao' && (
                <Analysis
                  onChangeView={navigateTo}
                  recording={analiseAberta.gravacao}
                  allRecordings={recordings}
                  subTab={analysisSubTab}
                  onSubTabChange={setAnalysisSubTab}
                  practiceSeed={practiceSeed}
                  ageProfile={ageProfile}
                  /* A aba "Jogos" da sessão monta o mesmo lobby do `<Play>` acima; os números têm de vir
                 da MESMA fonte, senão nível/ofensiva apareceriam diferentes nas duas telas. */
                  progress={progress}
                  metrics={metrics}
                />
              )}
              {/* CARTÕES abre também sem conta, no estado vazio (decisão do dono, 10/10/2026). A rodada de
                  revisão continua pedindo conta: sem ela, o convite de sempre. */}
              {activeView === 'cartoes' && anonimo && estudo && (
                <CartaoDeConvite view="study" onEntrar={setPedindoLogin} onVoltar={() => navigateTo('cartoes')} />
              )}
              {activeView === 'cartoes' && !(anonimo && estudo) && (
                <Cartoes
                  aba={cartoesAba}
                  aoTrocarAba={setCartoesAba}
                  estudo={estudo}
                  recordings={recordings}
                  metrics={metrics}
                  onChangeView={navigateTo}
                  ageProfile={ageProfile}
                  semConta={anonimo}
                  practiceSeed={practiceSeed}
                  onSeedConsumed={() => setPracticeSeed(null)}
                />
              )}

              {activeView === 'profile' && !conviteNaTela && <Perfil progress={progress} ageProfile={ageProfile} />}
              {/* Plano e consumo. Diferente do Perfil, aparece TAMBÉM sem conta: é justamente
              quem não tem conta que precisa saber o que um plano daria. */}
              {/* Edição estática (sem servidor): não há plano a assinar. Quem chega por URL (/plano)
                vê o mesmo cartão honesto das telas que só existem na versão completa. */}
              {activeView === 'planos' &&
                (edicaoEstatica() ? (
                  <CartaoDeConvite
                    view="planos"
                    onEntrar={() => setActiveView('hub')}
                    onVoltar={() => setActiveView('hub')}
                  />
                ) : (
                  <Planos onEntrar={() => navigateTo('login')} />
                ))}
              {/* Sem conta, o convite fica sozinho e centrado: a tela de trás não aparece por baixo dele
                  (na edição estática não há convite e ela monta normalmente). */}
              {activeView === 'estatisticas' && !conviteNaTela && (
                <Estatisticas metrics={metrics} onChangeView={(v) => navigateTo(v as ViewType)} />
              )}
              {activeView === 'ajuda' && <Ajuda />}
              {activeView === 'diagnostico' && <Diagnostico />}
              {activeView === 'leitor' && <Leitor onChangeView={navigateTo} />}
              {activeView === 'leituraAtiva' && (
                <PortaoDaLeituraAtiva aoNegar={() => setActiveView('hub')}>
                  <LeituraAtiva />
                </PortaoDaLeituraAtiva>
              )}
              {activeView === 'diario' && (
                <PortaoDoDiario aoNegar={() => setActiveView('hub')}>
                  <Diario />
                </PortaoDoDiario>
              )}
              {activeView === 'admin' && (
                <Admin onChangeView={(v) => navigateTo(v as ViewType)} onBuscar={() => setBuscaAberta(true)} />
              )}
              {activeView === 'naoencontrado' && (
                <NaoEncontrado onChangeView={(v) => navigateTo(v as ViewType)} onBuscar={() => setBuscaAberta(true)} />
              )}
              {activeView === 'sobre' && <Sobre onVerPlanos={(v) => navigateTo(v)} />}
              {activeView === 'loja' && (
                <Loja
                  ctxConquistas={ctxConquistas}
                  progress={progress}
                  theme={theme}
                  setTheme={setTheme}
                  fonte={fonte}
                  setFonte={setFonte}
                  menuPosition={menuPosition}
                  setMenuPosition={setMenuPosition}
                  onOpenStudio={abrirEstudio}
                  ageProfile={ageProfile}
                  setAgeProfile={setAgeProfile}
                  abaInicial={lojaAba}
                  onEntrar={(modo) => setPedindoLogin(modo ?? true)}
                  aoTrocarDeAba={setLojaAba}
                  equiparCtx={equiparCtx}
                />
              )}
              {/* v3: recompensa entregue na hora — em qualquer tela, esperando a rodada fechar. O modal
                vem sob demanda (só existe com fila), num Suspense próprio: carregar o chunk dele não
                pode trocar a tela inteira pelo fallback. */}
              {filaDeRecompensas.length > 0 && (
                <Suspense fallback={null}>
                  <RecompensaDesbloqueada
                    fila={filaDeRecompensas}
                    onEquipar={(item) => equiparItem(item, equiparCtx)}
                    onFechar={(r) => {
                      setFilaDeRecompensas((f) => tirarDaFila(f, r));
                      /* Conquista relevante (Fase 8): a oferta vem DEPOIS da celebração fechar, nunca sobre
                       ela — e o host ainda espera se houver outra recompensa na fila (diálogo aberto). */
                      if (r.tipo === 'conquista') dispararOferta('conquista', { id: r.id });
                    }}
                    onVerPersonalizar={() => navigateTo('loja', { aba: 'personalizar' })}
                    onVerConquistas={() => navigateTo('loja', { aba: 'conquistas' })}
                  />
                </Suspense>
              )}
              {activeView === 'settings' && (
                <Settings
                  theme={theme}
                  darkMode={darkMode}
                  onOpenStudio={abrirEstudio}
                  onReplayTour={() => setOnboarded(false)}
                  onAbrirSobre={() => setActiveView('sobre')}
                  onChangeView={navigateTo}
                  /* Claro/escuro de Ajustes → Aparência pelo MESMO dono da preferência (o toggle
                   persiste; o setter cru de estado não gravaria). */
                  setDarkMode={(escuro) => {
                    if (escuro !== darkMode) toggleDarkMode();
                  }}
                  abaInicial={ajustesAba}
                  aoTrocarAba={setAjustesAba}
                  /* Era 99 enquanto as métricas não chegavam: um clique rápido nos Ajustes abria tudo
                 como nível 99. Sem métrica, nível 1 — a régua nunca é generosa por engano. */
                  nivel={progress.available ? progress.level : 1}
                  ageProfile={ageProfile}
                  setAgeProfile={setAgeProfile}
                  menuPosition={menuPosition}
                  setMenuPosition={setMenuPosition}
                  fontScale={fontScale}
                  setFontScale={setFontScale}
                  soundEnabled={soundEnabled}
                  toggleSound={toggleSound}
                  animationsEnabled={animationsEnabled}
                  toggleAnimations={toggleAnimations}
                  performanceMode={performanceMode}
                  togglePerformanceMode={togglePerformanceMode}
                />
              )}
            </Suspense>
          </div>
        </main>

        {/* Menu de prática GLOBAL: selecione texto em qualquer tela → botão direito → praticar.
          É o que elimina o maior atrito da app, antes, para praticar um trecho, o usuário tinha de
          sair da tela, achar a Central de Exercícios (que nem view de primeiro nível era) e ainda
          assim o exercício rodava num texto fixo, não no dele. Agora o conteúdo vai até o exercício. */}
        {GateDeConta && (
          <GateDeConta
            aberto={gate !== null}
            motivo={gate ?? ''}
            onFechar={fecharGate}
            onEntrar={(modo) => {
              fecharGate();
              setPedindoLogin(modo);
            }}
          />
        )}
        {migracao && (
          <Suspense fallback={null}>
            <ModalDeMigracao
              aberto={migracao}
              onFechar={() => setMigracao(false)}
              onMigrou={() => {
                fetchSessions()
                  .then(setRecordings)
                  .catch(() => {});
                void carregarEntitlements();
              }}
            />
          </Suspense>
        )}

        <PracticeMenu onChangeView={navigateTo} sessionId={selectedRecording?.id} />

        {/* Overlays globais (chat + estúdio de layout) — lazy: não pesam no primeiro paint. */}
        <Suspense fallback={null}>
          {/* Global iChat assistant with layout capabilities. O tutor é IA de NUVEM (`/api/tutor`):
              na edição estática, sem servidor, ele não monta — melhor ausente que um botão que só
              responde "não deu". */}
          {/* No leitor de livros o botão flutuante cobria a virada de página, e na leitura ativa cobria os créditos,
              os chips e "Ler de novo": nas duas o iChat não monta. */}
          {!edicaoEstatica() && activeView !== 'leitor' && activeView !== 'leituraAtiva' && passouLcp && (
            <IChat
              activeView={mappedActiveViewForChat}
              selectedRecording={selectedRecording}
              liveTranscription={liveTranscription}
              onChangeView={navigateTo}
              isOpen={isChatOpen}
              setIsOpen={setIsChatOpen}
              isDocked={isChatDocked}
              setIsDocked={(docked) => {
                setIsChatDocked(docked);
                localStorage.setItem('ichat_docked', docked ? 'true' : 'false');
              }}
              practiceSeed={practiceSeed?.text}
              recordings={recordings}
              metrics={metrics}
              ageProfile={ageProfile}
            />
          )}

          {isStudioOpen && (
            <LayoutStudio
              isOpen={isStudioOpen}
              onClose={() => setIsStudioOpen(false)}
              theme={theme}
              setTheme={setTheme}
              darkMode={darkMode}
              toggleDarkMode={toggleDarkMode}
              nivel={progress.available ? progress.level : 1}
              saldo={progress.available ? progress.seeds : 0}
            />
          )}
        </Suspense>
      </div>

      {/* Busca global (Ctrl/⌘+K). Renderizada AQUI, na raiz, e não dentro do trilho. O gatilho visual
          mora no painel "Mais" do `TrilhoDoQuest`. */}
      {BuscaGlobal && (
        <BuscaGlobal
          aberta={buscaAberta}
          aoFechar={() => setBuscaAberta(false)}
          recordings={recordings}
          aoNavegar={navigateTo}
          vencidasAgora={metrics?.dueToday ?? null}
          escuro={darkMode}
          aoAlternarTema={toggleDarkMode}
          perfil={ageProfile}
        />
      )}

      {/* Host único dos avisos e das confirmações. Sem ele, `toast()` e `askConfirm()` não têm onde
          aparecer, e os erros voltam a ser invisíveis, que é o bug que eles existem para corrigir. */}
      <Toaster />

      {/* Host único das ofertas de planos (Fase 8): banner, aviso de cota e modal, um por vez, nunca
          sobre captura, rodada ou outra celebração. Ver `components/ofertas/HostDeOfertas`. */}
      {/* Edição estática: não há plano nem conta a oferecer — o host nem monta. */}
      {!edicaoEstatica() && HostDeOfertas && (
        <HostDeOfertas aoEntrar={() => setPedindoLogin(true)} aoVerPlanos={() => navigateTo('planos')} />
      )}
    </div>
  );
}
