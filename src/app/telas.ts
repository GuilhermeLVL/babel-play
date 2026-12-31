/* AS TELAS E OS PEDAÇOS SOB DEMANDA do App: cada `lazyComRecarga`, a pré-carga das telas do menu e os
   pedidos feitos já na carga do módulo. Saíram do topo de `App.tsx` (arquivo-deus da
   `estrutura-por-dominio-proposta`, 3.3; destino `src/app/` da árvore aprovada) sem mudar uma declaração. */
// CODE-SPLITTING: as demais views e overlays pesados carregam SOB DEMANDA. Antes, tudo caía num único
// bundle de arranque (~1,9 MB) — incluindo o onnxruntime-web/VAD (Captura), o recharts (Métricas) e o
// gateway/offlineTranscribe (Análise/Biblioteca), pesos que só importam quando você abre aquela tela.
// Agora cada view puxa o seu chunk quando aberta → app leve e dinâmica.
import { PaginaDoInterprete } from '../components/views/captura/interprete/paginaSobDemanda';
import { FLAG_NAVEGACAO_SIMPLES, FLAG_VISUAL_SINAL } from '../core/planos';
import { flagLigada } from '../lib/flagsCache';
import { lazyComRecarga } from '../lib/lazyComRecarga';
import { pedirTela, registrarTelas } from '../lib/polimento/precarga';
import { urlParaEstado } from '../lib/rotas';

/* As telas do menu têm o `import()` com nome: é o mesmo pedido que a pré-carga faz no toque do item do
   menu e com o navegador ocioso (`lib/polimento/precarga.ts`), para a tela não esperar o arquivo. */
const carregarCaptura = () => import('../components/views/LiveCapture');
const carregarBiblioteca = () => import('../components/views/Library');
/* O catálogo desce junto com a tela: ele é o conteúdo dela, e pedido depois custava mais uma volta de rede. */
const carregarLivros = () => {
  void import('../lib/livros/catalogo').then((m) => m.carregarCatalogo()).catch(() => undefined);
  return import('../components/views/Livros');
};
const carregarAjustes = () => import('../components/views/Settings');
const carregarCartoes = () => import('../components/views/Cartoes');
const carregarJogar = () => import('../components/views/Play');
const carregarPerfil = () => import('../components/views/Perfil');
const carregarPlanos = () => import('../components/views/Planos');
const carregarSobre = () => import('../components/views/Sobre');
const carregarEstatisticas = () => import('../components/views/Estatisticas');
const carregarAjuda = () => import('../components/views/Ajuda');
const carregarEstilo = () => import('../components/views/sinal/EstiloSinal');
export const LiveCapture = lazyComRecarga(carregarCaptura);
export const Library = lazyComRecarga(carregarBiblioteca);
/* Livros: o catálogo de domínio público. Pedaço de rota; o JSON do catálogo só desce com ela. */
export const Livros = lazyComRecarga(carregarLivros);
export const Analysis = lazyComRecarga(() => import('../components/views/Analysis'));
export const Settings = lazyComRecarga(carregarAjustes);
/* Cartões: a casa da revisão, dos baralhos e do catálogo (o Vocabulário é a aba "Palavras" dela e
   desce só quando a aba abre). Pedaço de rota, fora do JS inicial. */
export const Cartoes = lazyComRecarga(carregarCartoes);
export const Play = lazyComRecarga(carregarJogar);
export const IChat = lazyComRecarga(() => import('../components/IChat'));
export const Perfil = lazyComRecarga(carregarPerfil);
export const Planos = lazyComRecarga(carregarPlanos);
export const Sobre = lazyComRecarga(carregarSobre);
export const Estatisticas = lazyComRecarga(carregarEstatisticas);
export const Ajuda = lazyComRecarga(carregarAjuda);
export const Diagnostico = lazyComRecarga(() => import('../components/views/Diagnostico'));
/* O leitor de livros (L2): o motor (foliate-js, PDF.js) e a tela descem só quando um livro abre. */
export const Leitor = lazyComRecarga(() => import('../components/views/leitor/Leitor'));
/* A Leitura ativa (`/leitura`, flag `leitura_ativa`): o acervo e a tela descem só quando a flag deixa abrir. */
export const LeituraAtiva = lazyComRecarga(() => import('../components/views/leituraAtiva/LeituraAtiva'));
/* O Diário (`/diario`, flag `diario`): a tela e o histórico local descem só quando a flag deixa abrir. */
export const Diario = lazyComRecarga(() => import('../components/views/diario/Diario'));
export const NaoEncontrado = lazyComRecarga(() => import('../components/views/NaoEncontrado'));
export const Admin = lazyComRecarga(() => import('../components/views/Admin'));
export const Estilo = lazyComRecarga(carregarEstilo);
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
  loja: Estilo.carregar,
  leituraAtiva: LeituraAtiva.carregar,
  diario: Diario.carregar,
});
// A casca e o Início: pedaços à parte, fora do JS inicial.
export const TrilhoDoQuest = lazyComRecarga(() => import('../components/shell/TrilhoDoQuest'));
export const InicioDoQuest = lazyComRecarga(() => import('../components/views/quest/InicioDoQuest'));
/* O desenho do Sinal (flag `visual_sinal`): o Início e o palco de partículas só descem com a flag ligada. */
export const InicioSinal = lazyComRecarga(() => import('../components/views/sinal/InicioSinal'));
export const GuiaDoSinal = lazyComRecarga(() => import('../components/sinal/GuiaDoSinal'));
export const PalcoSinal = lazyComRecarga(() => import('../components/sinal/PalcoSinal'));
/* PEDIDOS JÁ NA CARGA DESTE MÓDULO (carga-rapida-no-celular, 2.2): a casca e o Início são a primeira pintura de
   todo mundo (o elemento do LCP é o cartão "Legendar agora"). Antes eles só eram pedidos quando o React os
   montava, depois da sessão e das configurações: uma ida à rede a mais no 4G lento. Na rota do Início, saem
   em paralelo com o resto do boot; nas outras telas, a casca. Só o desenho que a flag manda: até 27/12/2026 o Início antigo
   descia para todo mundo, e o de hoje esperava por ele. */
if (typeof window !== 'undefined') {
  const sinal = flagLigada(FLAG_VISUAL_SINAL);
  void TrilhoDoQuest.carregar().catch(() => undefined);
  if (sinal || flagLigada(FLAG_NAVEGACAO_SIMPLES))
    void import('../components/shell/CabecalhoSimples').catch(() => undefined);
  /* Quem abre direto noutra tela: o pedaço dela também sai agora, e não depois de o React montar (28/12/2026). */
  const { view } = urlParaEstado(window.location.pathname);
  if (view === 'hub') void (sinal ? InicioSinal : InicioDoQuest).carregar().catch(() => undefined);
  else void pedirTela(view);
}
export const Login = lazyComRecarga(() => import('../components/Login'));
export const ResetPassword = lazyComRecarga(() => import('../components/auth/ResetPassword'));
export const DesafioSegundoFator = lazyComRecarga(() => import('../components/auth/DesafioSegundoFator'));
// O tour de boas-vindas só existe para quem AINDA não passou por ele (`onboarded === false`) —
// para todo mundo mais era peso morto no arranque (25 kB de fonte no chunk de entrada). Enquanto
// `onboarded` é `null` a tela já mostrava "Carregando…", então o fallback do Suspense abaixo é a
// mesma pintura que o usuário via antes: nada muda na tela, só o momento do download.
export const Onboarding = lazyComRecarga(() => import('../components/Onboarding'));
// Fase 4: o aceite do responsável só existe para quem abriu o link do convite.
export const AceiteDoResponsavel = lazyComRecarga(() => import('../components/conta/AceiteDoResponsavel'));
// O aviso de pagamento atrasado só existe para quem tem conta: carregado junto, levava o módulo
// inteiro da assinatura para o JS de arranque de todo mundo (orçamento do bundle, 30/09/2026).
export const AvisoDePagamentoAtrasado = lazyComRecarga(() => import('../components/conta/AvisoDePagamentoAtrasado'));
export const AvisoSemRede = lazyComRecarga(() => import('../components/conta/AvisoSemRede'));
// Pelo mesmo motivo: o aviso do responsável só existe para perfil protegido, e a migração só abre
// quando há dados no aparelho para subir depois de um login.
export const AvisoDoResponsavel = lazyComRecarga(() => import('../components/conta/AvisoDoResponsavel'));
export const ModalDeMigracao = lazyComRecarga(() => import('../components/conta/ModalDeMigracao'));
// Fora do pacote inicial (teto de 180 KB gzip): a pergunta da idade e o convite SUBSTITUEM a tela, como
// o login; o gate de conta e o host das ofertas aparecem POR CIMA do que a pessoa faz, e um chunk que
// falha não pode recarregar a página no meio de uma captura. Estes dois descem por `usePedacoDoQuest`
// (a falha é só um estado: nada aparece e nada recarrega; o resto do app já degrada sozinho).
export const PerguntaDeIdade = lazyComRecarga(() => import('../components/conta/PerguntaDeIdade'));
export const PortaDeEntrada = lazyComRecarga(() => import('../components/conta/PortaDeEntrada'));
export const CartaoDeConvite = lazyComRecarga(() => import('../components/conta/CartaoDeConvite'));
export const carregarGateDeConta = () => import('../components/conta/GateDeConta');
/* A busca global (Ctrl+K) só desce quando abre pela primeira vez: o atalho e o estado vivem em
   `useCommandPalette`, e a lista de destinos, o filtro e os ícones não precisam estar no pacote inicial. */
export const carregarBuscaGlobal = () => import('../components/BuscaGlobal');
export const carregarHostDeOfertas = () => import('../components/ofertas/HostDeOfertas');
/* O canvas de partículas (o motor do laço e o canvas, ~19 KB de fonte) desce logo depois da primeira
   pintura: é decoração e confirmação de gesto, não precisa estar no pacote inicial (teto de 180 KB gzip).
   Por `usePedacoDoQuest`: se o chunk não chegar, não há partícula e a página NÃO recarrega. */
export const carregarParticulas = () => import('../components/ParticleCanvas');
