/* O CSS das telas do Quest chega junto com o trilho (que só o headset baixa): fora do CSS inicial de
   todo mundo, e sempre presente quando as telas novas estão ligadas, porque o trilho está sempre montado. */
import '../../styles/quest.css';
/* E as medidas do headset sobre as peças de sempre (`.tela`, `.btn`, `<dialog>`, `.toast`…). */
import '../../styles/questBase.css';
/* E o movimento rico (molas, curvas), que só se aplica com `<html data-movimento="rico">`. */
import '../../styles/questMovimento.css';
/* E o que o protótipo tem por ser um clone do computador, repetido para a marca do celular. */
import '../../styles/polimentoCelular.css';

import {
  Activity,
  AudioLines,
  Bell,
  BellOff,
  ChevronRight,
  Ellipsis,
  Gauge,
  HardDrive,
  LifeBuoy,
  Lock,
  LogIn,
  LogOut,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  UserRound,
  Vibrate,
  VibrateOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import React, { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { DIAS_DO_TESTE_PREMIUM, FLAG_LEITURA_ATIVA, FLAG_VISUAL_SINAL, PLAN_MATRIX } from '../../core/planos';
import { tetoAnonimoDa } from '../../core/tetoAnonimo';
import { ehAdmin } from '../../lib/admin';
import * as auth from '../../lib/auth';
import { perfilDoDispositivo } from '../../lib/dispositivo/perfil';
import {
  guardarVibracaoDoQuest,
  useVibracaoDoQuest,
  type VibracaoDoQuest,
  VIBRACOES_DO_QUEST,
} from '../../lib/dispositivo/preferenciasDoQuest';
import { recursosDoAparelho } from '../../lib/dispositivo/recursos';
import { instalarRespostaAoApontar } from '../../lib/dispositivo/respostaAoApontar';
import { noHeadset } from '../../lib/dispositivo/telaNovaDoQuest';
import { edicaoEstatica } from '../../lib/edicaoEstatica';
import { getEntitlements, onPlanChange } from '../../lib/entitlements';
import { useFlag } from '../../lib/flags';
import { t, tp } from '../../lib/i18n';
import { aoMudarIdentidade, estaAnonimo } from '../../lib/identidade';
import { instalarMarcaDeMovimento } from '../../lib/movimento/animar';
import { instalarOrigemDoToque } from '../../lib/movimento/revelar';
import { useNavegacaoSimples } from '../../lib/navegacaoSimples';
import { limparNotificacoes, marcarLida, marcarTodasLidas, naoLidas, quando } from '../../lib/notificacoes';
import { comNomeDoPlano, planoDeEntradaAgora } from '../../lib/planoDeEntrada';
import { instalarAgua } from '../../lib/polimento/agua';
import { instalarPolimento } from '../../lib/polimento/base';
import { instalarCelular, NO_MAIS_NO_CELULAR, useBarraDeCinco, useJanelaEstreita } from '../../lib/polimento/celular';
import { instalarCursor } from '../../lib/polimento/cursor';
import { instalarDialogos } from '../../lib/polimento/dialogos';
import { instalarFolhas } from '../../lib/polimento/folha';
import { instalarMinis } from '../../lib/polimento/minis';
import { instalarPonteiro } from '../../lib/polimento/ponteiro';
import { pedirTela, precarregarNoOcioso } from '../../lib/polimento/precarga';
import { medirOPulso } from '../../lib/polimento/pulso';
import { instalarSentidos } from '../../lib/polimento/sentidos';
import { instalarTelas } from '../../lib/polimento/telas';
import { capturaAtiva } from '../../lib/sessaoDeCaptura';
import { authRequired } from '../../lib/supabase';
import { usePerfil } from '../../lib/usePerfil';
import { zoomDoCorpo } from '../../lib/zoomDoCorpo';
import type { ViewType } from '../../types';
import { exigeConta } from '../conta/exigeConta';
import { useListaDeNotificacoes } from './CentralDeNotificacoes';
import { type DestinoAoVivo, EscolhaAoVivo } from './EscolhaAoVivo';
import { fraseDoPlano } from './fraseDoPlano';
import { type AgeProfileType, ITEM_ADMIN, ITEM_AO_VIVO, ITEM_LEITURA_ATIVA, NAV_ITEMS, navLabel } from './navItems';
import { MarcaBabel } from './ShellBits';

/**
 * OS DESTINOS DO TRILHO NO COMPUTADOR (R40, 22/10/2026): por prioridade de uso. O que se faz com o
 * app (Início, Ao vivo, Cartões, Jogar), o que a pessoa guarda e lê (Biblioteca e Livros, que o dono quis
 * como destino principal em 27/10/2026) e o que mostra o quanto ela evoluiu e o que ela paga (Progresso,
 * Planos). Personalizar, Ajustes e o resto ficam no "Mais".
 */
const NO_TRILHO: ViewType[] = ['hub', 'capture', 'cartoes', 'play', 'library', 'livros', 'estatisticas', 'planos'];

/**
 * "AO VIVO": o botão de `capture` no trilho abre a escolha entre Legendar (`capture`) e Intérprete
 * (`interprete`). As duas views continuam existindo (rotas, busca, cartões do Início); só o trilho as junta.
 */
const AO_VIVO: ViewType[] = ['capture', 'interprete'];

/** NO CELULAR (barra de cinco) o trilho é Início, Ao vivo, Cartões, Jogar e o "Mais" (R40). */
const NO_TRILHO_NO_CELULAR: ViewType[] = ['hub', 'capture', 'cartoes', 'play'];

/** O estado do plano que o item "Planos" do trilho diz em texto pequeno: o teste, ou o nome do plano. */
const estadoDoPlano = (): string => {
  const { plan } = getEntitlements();
  if (plan === 'free' || plan === 'anonimo') return t('Grátis · teste {dias} dias', { dias: DIAS_DO_TESTE_PREMIUM });
  return t(PLAN_MATRIX[plan].rotulo);
};

/** A ordem dos ladrilhos do "Mais" (`CT_NAV.a.mais`, `cartoes3.js:14`): o perfil e a ajuda entram no meio. */
const ANTES_DO_PERFIL: ViewType[] = ['estatisticas', 'loja', 'settings'];

interface TrilhoDoQuestProps {
  activeView: ViewType;
  onChangeView: (view: ViewType, dado?: Record<string, string>) => void;
  /** Abre a busca global (o trilho não tem o cabeçalho que a trazia). Ausente = sem o botão. */
  aoBuscar?: () => void;
  /** Abre a porta de login (só existe onde há login e a pessoa está sem conta). */
  aoEntrar?: () => void;
  ageProfile: AgeProfileType;
  /** Quem está sem conta: o que exige conta sai do trilho e fica em "Mais". */
  semConta?: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  /** O Modo desempenho (sem animações, partículas, desfoque e sombras). Ausente = sem o botão. */
  performanceMode?: boolean;
  togglePerformanceMode?: () => void;
  /**
   * O número do dia no item Cartões (`ctSelo`, `cartoes3.js:61-65`): quantos cartões vencem agora.
   * Zero, nulo ou ausente = sem selo (em dia, sem cartões ou ainda carregando).
   */
  cartoesHoje?: number | null;
  /** Abre o assistente (só o cabeçalho do Sinal tem este botão). */
  aoPerguntar?: () => void;
}

/**
 * O MENU NO META QUEST — um trilho de ícones no lugar do menu de 220 px com dez itens.
 *
 * Os destinos de uso frequente com alvo de 64 px e rótulo curto; o resto (Personalizar, Planos, Sobre,
 * Ajustes, perfil, ajuda, diagnóstico) e os dois interruptores que o rodapé do menu tinha
 * (claro/escuro e som) ficam num painel no centro da tela, aberto por "Mais". Nada abre por hover e
 * nada desliza pela lateral. Com a janela estreita (ao lado de um jogo), o trilho deita embaixo.
 *
 * O painel "Mais" também guarda o que o cabeçalho de sempre trazia e a primeira versão do trilho tinha
 * deixado de fora: a BUSCA, os AVISOS (o sino, com a contagem no próprio botão "Mais") e o que esta
 * edição é ("edição de demonstração", o texto do menu da conta). E a vibração do controle ao apontar.
 *
 * NO COMPUTADOR (o mesmo desenho fora do headset, 02/10/2026) o trilho é o mesmo, com o que é do
 * aparelho trocado: a vibração do controle e o diagnóstico (que a casca de sempre só lista no Quest,
 * `MenuDaConta.tsx`) não aparecem, e a busca ganha um lugar no próprio trilho, com o atalho à vista
 * (Ctrl/⌘+K), como no rodapé do menu de sempre. Quem decide é o aparelho (`noHeadset()`,
 * `recursosDoAparelho().tecladoFisico`), nunca a chave do desenho.
 */
/** A tecla do atalho da busca como este teclado a escreve (⌘ no Mac, Ctrl nos outros). */
const teclaDaBusca = (): string =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform ?? '') ? '⌘ K' : 'Ctrl K';

/** O atalho dos Ajustes como este teclado o escreve. */
const teclaDosAjustes = (): string =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform ?? '') ? '⌘,' : 'Ctrl+,';

/**
 * COMPACTO POR MEDIDA, NÃO POR NÚMERO (23/10/2026). Os itens ficam só com o ícone quando NÃO CABEM na altura
 * do grupo de cima (`scrollHeight > clientHeight`), seja qual for a janela, o zoom ou o tamanho da fonte.
 * HISTERESE: ao compactar guarda-se a altura do trilho que o modo cheio pediria; só se volta ao cheio com
 * folga de 24 px acima dela, para o trilho não piscar entre os dois modos quando a janela está no limite.
 */
const FOLGA_DO_CHEIO = 24;
function useTrilhoCompacto(
  trilho: React.RefObject<HTMLElement | null>,
  topo: React.RefObject<HTMLElement | null>,
  ativo: boolean,
): boolean {
  const [compacto, setCompacto] = useState(false);
  const pedido = useRef(0);
  useLayoutEffect(() => {
    const nav = trilho.current;
    const grupo = topo.current;
    if (!ativo || !nav || !grupo) {
      setCompacto(false);
      return;
    }
    const avaliar = () => {
      const faltam = grupo.scrollHeight - grupo.clientHeight;
      setCompacto((atual) => {
        if (!atual) {
          if (faltam <= 1) return false;
          pedido.current = nav.clientHeight + faltam;
          return true;
        }
        return nav.clientHeight < pedido.current + FOLGA_DO_CHEIO;
      });
    };
    /* O sinal de rolagem (degradê no pé, sombra no alto) acompanha a posição do grupo de cima. */
    const marcarRolagem = () => {
      const marcas = [
        grupo.scrollTop > 2 ? 'cima' : '',
        grupo.scrollHeight - grupo.clientHeight - grupo.scrollTop > 2 ? 'baixo' : '',
      ].filter(Boolean);
      if (marcas.length) nav.dataset.rola = marcas.join(' ');
      else delete nav.dataset.rola;
    };
    const aoMedir = () => {
      avaliar();
      marcarRolagem();
    };
    aoMedir();
    grupo.addEventListener('scroll', marcarRolagem, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(aoMedir);
    ro?.observe(nav);
    ro?.observe(grupo);
    /* Os itens mudam de altura ao compactar sem que o grupo mude de caixa: observa-os também. */
    for (const filho of Array.from(grupo.children)) ro?.observe(filho);
    return () => {
      ro?.disconnect();
      grupo.removeEventListener('scroll', marcarRolagem);
      delete nav.dataset.rola;
    };
  }, [trilho, topo, ativo]);
  return ativo && compacto;
}

/**
 * DICA DO MODO COMPACTO (23/10/2026): com só o ícone, o nome aparece ao apontar E ao focar pelo teclado,
 * depois de 300 ms; Esc, saída do ponteiro e perda de foco a escondem. Desenha-se num portal com
 * `position: fixed` (o trilho tem `overflow: hidden` e cortaria uma dica interna). O nome do botão já está
 * no `aria-label`, então a dica é `aria-hidden`: só complementa a vista.
 */
function useDicaDoTrilho(ativo: boolean) {
  const [dica, setDica] = useState<{ texto: string; x: number; y: number } | null>(null);
  const espera = useRef<number | undefined>(undefined);
  const esconder = () => {
    window.clearTimeout(espera.current);
    setDica(null);
  };
  useEffect(() => {
    if (!ativo) {
      window.clearTimeout(espera.current);
      setDica(null);
    }
    return () => window.clearTimeout(espera.current);
  }, [ativo]);
  const mostrar = (alvo: EventTarget | null, soTeclado: boolean) => {
    if (!ativo || !(alvo instanceof Element)) return;
    const item = alvo.closest<HTMLElement>('.q-item[data-dica]');
    if (!item || (soTeclado && !item.matches(':focus-visible'))) return;
    window.clearTimeout(espera.current);
    espera.current = window.setTimeout(() => {
      const r = item.getBoundingClientRect();
      /* O retângulo vem em px da janela e a dica é `fixed` dentro do body, onde o `px` vale `zoom`. */
      const z = zoomDoCorpo();
      setDica({ texto: item.dataset.dica ?? '', x: r.right / z + 10, y: (r.top + r.height / 2) / z });
    }, 300);
  };
  const eventos = {
    onMouseOver: (e: React.MouseEvent) => mostrar(e.target, false),
    onMouseOut: esconder,
    onFocus: (e: React.FocusEvent) => mostrar(e.target, true),
    onBlur: esconder,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') esconder();
    },
  };
  const peca = dica
    ? createPortal(
        <div className="q-dica" aria-hidden="true" style={{ left: dica.x, top: dica.y }}>
          {dica.texto}
        </div>,
        document.body,
      )
    : null;
  return { eventos, peca };
}

const ROTULO_DA_VIBRACAO: Record<VibracaoDoQuest, () => string> = {
  desligada: () => t('Vibração ao apontar: desligada'),
  suave: () => t('Vibração ao apontar: suave'),
  forte: () => t('Vibração ao apontar: forte'),
};

const DialogoDaVoz = lazy(() => import('../voz/DialogoDaVoz'));
/* A NAVEGAÇÃO "O INÍCIO É O MENU" (flag `navegacao_simples`): pedaço à parte, que só desce com a flag ligada. */
const CabecalhoSimples = lazy(() => import('./CabecalhoSimples'));

export default function TrilhoDoQuest({
  activeView,
  onChangeView,
  aoBuscar,
  aoEntrar,
  ageProfile,
  semConta = false,
  darkMode,
  toggleDarkMode,
  soundEnabled,
  toggleSound,
  performanceMode = false,
  togglePerformanceMode,
  cartoesHoje = null,
  aoPerguntar,
}: TrilhoDoQuestProps) {
  /* Com a flag `navegacao_simples` ligada, no lugar do trilho e do "Mais" entra o cabeçalho fino (o mesmo componente monta
     as instalações da casca, abaixo, nos dois desenhos). Desligada, nada muda. */
  const navegacaoSimples = useNavegacaoSimples();
  /* No desenho do Sinal (flag `visual_sinal`) o mesmo cabeçalho traz os nomes das telas. */
  const sinal = useFlag(FLAG_VISUAL_SINAL);
  const [maisAberto, setMaisAberto] = useState(false);
  const [vivoAberto, setVivoAberto] = useState(false);
  const [vozAberta, setVozAberta] = useState(false);
  const botaoVivo = useRef<HTMLButtonElement | null>(null);
  const [aba, setAba] = useState<'destinos' | 'avisos'>('destinos');
  const avisos = useListaDeNotificacoes();
  const novos = naoLidas(avisos);
  const vibracao = useVibracaoDoQuest();
  /* O APARELHO (não muda com a página aberta): o headset tem o controle que vibra; o computador tem o
     teclado, e com ele o atalho da busca. */
  const [headset] = useState(noHeadset);
  const [temTeclado] = useState(() => recursosDoAparelho(perfilDoDispositivo()).tecladoFisico);
  /* FORA DO HEADSET o botão da busca existe no trilho, como no protótipo, que tem os oito botões em todo
     aparelho: a barra de cinco destinos (`celular.css:57-62`) conta os botões pela posição, e sem ele o
     "Mais" seria o sétimo, o que ela esconde. Na barra ele não aparece (a busca fica no "Mais"); no
     tablet acima de 720 px ele fica no pé do trilho, sem a tecla do atalho. */
  /* A BARRA DE CINCO DESTINOS (janela até 720 px, com a camada ligada): Início, Cartões, Capturar, Jogar e
     Mais (R40). Nela só estes botões existem no DOM (a ordem visual, com Capturar no centro, é do CSS por
     posição: `celular.css`); Intérprete, Biblioteca, Progresso e Planos moram no "Mais" e em cartões do
     Início, e a busca fica no "Mais". */
  const cinco = useBarraDeCinco();
  /* ATÉ 720 PX O TRILHO É UMA BARRA EM LINHA (sem grupos que rolam); acima, uma coluna: o grupo de cima
     rola e o pé (Buscar, Ajustes, Mais) tem altura própria, sem cobrir ninguém. */
  const lateral = !useJanelaEstreita();
  const trilhoRef = useRef<HTMLElement>(null);
  const topoRef = useRef<HTMLDivElement>(null);
  const compacto = useTrilhoCompacto(trilhoRef, topoRef, lateral);
  const { eventos: eventosDaDica, peca: pecaDaDica } = useDicaDoTrilho(compacto);
  const buscaNoTrilho = !cinco && !!aoBuscar && (temTeclado || !headset);
  const [planoDito, setPlanoDito] = useState(estadoDoPlano);
  useEffect(() => onPlanChange(() => setPlanoDito(estadoDoPlano())), []);
  /* Quem escolhe a posição dos botões na barra é o CSS do protótipo, pela variante da navegação. */
  useEffect(() => {
    document.documentElement.dataset.ctNav = 'b';
    return () => {
      delete document.documentElement.dataset.ctNav;
    };
  }, []);
  /* QUEM EU SOU: o que o menu da conta de sempre dizia (`MenuDaConta.tsx`): nome e e-mail, ou o estado
     real quando não há e-mail, e o aviso do convidado com os tetos. */
  const { perfil } = usePerfil();
  const [anonimo, setAnonimo] = useState(estaAnonimo);
  useEffect(() => aoMudarIdentidade(() => setAnonimo(estaAnonimo())), []);
  const convidado = useFlag('modo_convidado') && anonimo;
  /* A Leitura ativa entra no "Mais" só com a flag (`leitura_ativa`, desligada por padrão). */
  const leituraAtiva = useFlag(FLAG_LEITURA_ATIVA);
  const semServidor = edicaoEstatica();
  const nome = perfil?.displayName?.trim() || null;
  const email = perfil?.email?.trim() || null;
  const estadoDaConta = semServidor
    ? t('edição de demonstração · dados só neste navegador')
    : convidado
      ? t('Você está usando como convidado')
      : anonimo
        ? t('sem conta · dados só neste navegador')
        : authRequired
          ? t('sessão ativa')
          : t('conta local');
  /* A resposta ao apontar (pulso no controle, brilho que segue o ponteiro) vive enquanto o trilho
     vive: só no Quest com as telas novas, e sai junto se a chave for desligada em `/diagnostico`. */
  useEffect(() => instalarRespostaAoApontar(), []);
  /* A marca `data-movimento` (rico no computador e no celular, contido no headset e no modo leve)
     também vive enquanto o trilho vive. */
  useEffect(() => instalarMarcaDeMovimento(), []);
  /* E a pílula que desliza entre as abas, em todas as `.q-abas` da tela. */
  useEffect(() => instalarPolimento(), []);
  useEffect(() => instalarTelas(), []);
  useEffect(() => instalarFolhas(), []);
  useEffect(() => instalarPonteiro(), []);
  useEffect(() => instalarCursor(), []);
  /* A cascata da primeira visita de cada tela, e o ponto de onde a troca de tema se abre. */
  useEffect(() => instalarOrigemDoToque(), []);
  /* Os painéis (o "Mais", os diálogos) crescem a partir do botão que os abriu. */
  useEffect(() => instalarDialogos(), []);
  /* No celular a barra sai do caminho ao rolar e volta em toda troca de tela (`sentidos.js:279-304`). */
  useEffect(() => instalarCelular(), []);
  /* Os sons, as vibrações e o giroscópio do protótipo (`sentidos.js`). */
  useEffect(() => instalarSentidos(), []);
  /* A cena do tema Água: só monta (e só baixa o código) com o tema ligado. */
  useEffect(() => instalarAgua(), []);
  /* As miniaturas dos jogos que a rolagem ainda não trouxe ficam paradas (`polimento/minis.ts`). */
  useEffect(() => instalarMinis(), []);
  /* O PEDAÇO DE CADA TELA DESCE ANTES DE ELA SER PEDIDA (`polimento/precarga.ts`): no toque do item e,
     com o navegador ocioso, os destinos do menu. Só o que o toque abre de verdade: sem conta a Biblioteca
     e o perfil abrem o convite, e na edição sem servidor os Planos também. */
  const baixa = (id: ViewType) =>
    id !== 'hub' && !(semConta && (id === 'library' || id === 'profile')) && !(semServidor && id === 'planos');
  const pedir = (id: ViewType, palpite = false) => {
    if (baixa(id)) void pedirTela(id, palpite);
  };
  /* No ocioso, só os destinos do trilho: os do "Mais" descem no toque. Com os três do "Mais" junto, a
     pré-carga dobrava o que a primeira visita baixa e ainda ocupava o aparelho quando a pessoa já navegava
     (medido em 10/10/2026: `docs/auditoria/2026-10-10-desempenho-da-interface.md`, seção 10). */
  /* E do trilho, só Capturar e Jogar (os dois mais pesados e mais visitados): com o trilho inteiro a
     carga baixava 916 kB em vez de 484 em segundo plano; os outros descem no toque. */
  const destinosDoMenu = NO_TRILHO.filter((id) => (id === 'capture' || id === 'play') && baixa(id)).join(' ');
  useEffect(() => precarregarNoOcioso(destinosDoMenu.split(' ').filter(Boolean)), [destinosDoMenu]);
  /* R42: item do trilho não leva o marcador "Pede conta" (como a Biblioteca); o cadeado fica na própria tela
     e no ladrilho do "Mais" no celular. */
  const noTrilho = cinco ? NO_TRILHO_NO_CELULAR : NO_TRILHO;
  const principais = noTrilho
    .map((id) => (id === 'capture' ? ITEM_AO_VIVO : NAV_ITEMS.find((i) => i.id === id)))
    .filter((i) => !!i);
  const foraDosSeis = NAV_ITEMS.filter((i) => !noTrilho.includes(i.id) && i.id !== 'interprete');
  /* OS LADRILHOS DO "MAIS", na ordem do protótipo (`CT_NAV.a.mais`, `cartoes3.js:14`): Estatísticas,
     Personalizar, Ajustes; depois o perfil e a ajuda (fixos, abaixo); por fim Sobre e o que mais houver. */
  const outros = [
    /* Só na barra de cinco: Intérprete e Biblioteca, que ela não mostra, na frente (`maisCel`, R40). */
    ...(cinco ? NO_MAIS_NO_CELULAR.map((id) => NAV_ITEMS.find((i) => i.id === id)).filter((i) => !!i) : []),
    ...ANTES_DO_PERFIL.map((id) => foraDosSeis.find((i) => i.id === id)).filter((i) => !!i),
  ];
  const depoisDaAjuda = [
    /* Planos não repete aqui: está no trilho (computador) e na faixa "Planos e Premium" logo abaixo. */
    ...foraDosSeis.filter(
      (i) =>
        !ANTES_DO_PERFIL.includes(i.id) &&
        i.id !== 'planos' &&
        !(NO_MAIS_NO_CELULAR as readonly ViewType[]).includes(i.id),
    ),
    ...(leituraAtiva ? [ITEM_LEITURA_ATIVA] : []),
    ...(ehAdmin(perfil) ? [ITEM_ADMIN] : []),
  ];
  const foraDoTrilho = !noTrilho.includes(activeView) && !AO_VIVO.includes(activeView);
  /** Um ladrilho de destino do "Mais". Sem conta, o destino que só abriria o convite diz isso antes do toque. */
  const ladrilho = (item: (typeof NAV_ITEMS)[number]) => {
    const Icone = item.icon;
    return (
      <button
        key={item.id}
        type="button"
        className="q-tile em-linha"
        onClick={() => ir(item.id)}
        onPointerDown={() => pedir(item.id)}
        onFocus={() => pedir(item.id, true)}
        aria-current={activeView === item.id ? 'page' : undefined}
      >
        <span className="q-ic">
          <Icone aria-hidden />
        </span>
        {semConta && exigeConta(item.id) ? (
          <span>
            <b>{navLabel(item, ageProfile)}</b>
            <small className="q-d q-pede-conta">
              <Lock aria-hidden /> {avisoDeConta}
            </small>
          </span>
        ) : (
          <b>{navLabel(item, ageProfile)}</b>
        )}
      </button>
    );
  };

  useEffect(() => setMaisAberto(false), [activeView]);
  useEffect(() => setVivoAberto(false), [activeView]);
  useEffect(() => {
    if (!maisAberto) setAba('destinos');
  }, [maisAberto]);
  useEffect(() => {
    if (!maisAberto) return;
    const aoTeclar = (e: KeyboardEvent) => e.key === 'Escape' && setMaisAberto(false);
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [maisAberto]);

  const ir = (id: ViewType, dado?: Record<string, string>) => {
    setMaisAberto(false);
    setVivoAberto(false);
    if (dado) onChangeView(id, dado);
    else onChangeView(id);
  };
  const avisoDeConta = semServidor ? t('Na versão completa') : t('Pede conta');
  const proximaVibracao = () =>
    guardarVibracaoDoQuest(VIBRACOES_DO_QUEST[(VIBRACOES_DO_QUEST.indexOf(vibracao) + 1) % VIBRACOES_DO_QUEST.length]);

  const itensDoTopo = principais.map((item) => {
    const Icone = item.icon;
    const rotulo = navLabel(item, ageProfile, true);
    const marcado = activeView === item.id;
    const comEstado = item.id === 'planos' && !cinco;
    const aoVivo = item === ITEM_AO_VIVO;
    const seloDoDia =
      item.id === 'cartoes' && !!cartoesHoje && cartoesHoje > 0
        ? tp(cartoesHoje, '{n} cartão para hoje', '{n} cartões para hoje')
        : null;
    if (aoVivo) {
      return (
        <button
          key="ao-vivo"
          ref={botaoVivo}
          type="button"
          className="q-item"
          data-dica={rotulo}
          /* A camada de polimento acha o destino por aqui: a pílula serve às duas views. */
          data-px-rota="capture"
          data-px-tambem="interprete"
          aria-haspopup="menu"
          aria-expanded={vivoAberto}
          aria-current={AO_VIVO.includes(activeView) ? 'page' : undefined}
          aria-label={rotulo}
          onClick={() => {
            setMaisAberto(false);
            setVivoAberto((v) => !v);
          }}
          onPointerDown={() => {
            pedir('capture');
            pedir('interprete');
          }}
          onFocus={() => pedir('capture', true)}
        >
          <Icone aria-hidden />
          <span>{rotulo}</span>
        </button>
      );
    }
    return (
      <button
        key={item.id}
        type="button"
        className="q-item"
        data-dica={comEstado ? rotulo + ' · ' + planoDito : rotulo}
        /* A camada de polimento acha o destino por aqui (a pílula responde no toque). */
        data-px-rota={item.id}
        onClick={() => ir(item.id)}
        /* O pedaço da tela é pedido já no toque (e no foco do teclado), antes de o clique terminar. */
        onPointerDown={() => pedir(item.id)}
        onFocus={() => pedir(item.id, true)}
        aria-current={marcado ? 'page' : undefined}
        /* O nome não depende do rótulo visível: na barra do celular o de Capturar some (`display: none`).
           O número do selo vem no nome, depois do rótulo (o nome contém o texto visível, WCAG 2.5.3). */
        aria-label={seloDoDia ? rotulo + ', ' + seloDoDia : rotulo}
        aria-describedby={comEstado ? 'q-estado-do-plano' : undefined}
      >
        <Icone aria-hidden />
        <span>{rotulo}</span>
        {comEstado && (
          <small className="q-estado" id="q-estado-do-plano">
            {planoDito}
          </small>
        )}
        {/* O número do dia: some quando está em dia (`ctSelo`, `cartoes3.js:61-65`). */}
        {seloDoDia && (
          <i
            className="q-contagem ct-selo-do-dia"
            /* O anel que pulsa cresce 10 px para cada lado: a camada dele precisa do tamanho do selo. */
            ref={medirOPulso}
            /* O número é desenhado pelo CSS (`::after`): é enfeite do ícone, não parte do rótulo; o nome já o diz. */
            data-n={cartoesHoje! > 99 ? '99+' : cartoesHoje}
            aria-hidden
          />
        )}
      </button>
    );
  });

  {
    /* NO COMPUTADOR: a busca a um clique, com o atalho escrito (o rodapé do menu de sempre a trazia).
        Ela e o "Mais" ficam juntos no pé do trilho; com a janela estreita sobra só o ícone. */
  }
  const botaoDeBusca = buscaNoTrilho && (
    <button
      type="button"
      className="q-item q-busca-botao"
      onClick={() => aoBuscar?.()}
      aria-label={temTeclado ? t('Buscar gravação, palavra ou tela (Ctrl+K)') : t('Buscar')}
      title={temTeclado && !compacto ? t('Buscar gravação, palavra ou tela (Ctrl+K)') : undefined}
      data-dica={temTeclado ? t('Buscar gravação, palavra ou tela (Ctrl+K)') : t('Buscar')}
      aria-keyshortcuts={temTeclado ? 'Control+K Meta+K' : undefined}
      data-testid="busca-no-trilho"
    >
      <Search aria-hidden />
      <span>{t('Buscar')}</span>
      {temTeclado && (
        <span className="q-tecla" aria-hidden>
          {teclaDaBusca()}
        </span>
      )}
    </button>
  );

  /* AJUSTES À MÃO (23/10/2026): no pé do trilho do computador e do tablet, entre a busca e o "Mais", com
     o atalho no `title`. Na barra de cinco ele continua no "Mais" (a barra não tem lugar). */
  const botaoAjustes = lateral && (
    <button
      type="button"
      className="q-item q-ajustes-botao"
      data-px-rota="settings"
      onClick={() => ir('settings')}
      onPointerDown={() => pedir('settings')}
      onFocus={() => pedir('settings', true)}
      aria-current={activeView === 'settings' ? 'page' : undefined}
      aria-label={t('Ajustes')}
      aria-keyshortcuts="Control+, Meta+,"
      title={
        compacto ? undefined : temTeclado || !headset ? t('Ajustes') + ' (' + teclaDosAjustes() + ')' : t('Ajustes')
      }
      data-dica={temTeclado || !headset ? t('Ajustes') + ' (' + teclaDosAjustes() + ')' : t('Ajustes')}
      data-testid="ajustes-no-trilho"
    >
      <Settings aria-hidden />
      <span>{t('Ajustes')}</span>
    </button>
  );

  /* A VOZ DE QUALQUER TELA: no pé do trilho lateral, junto de Buscar e Ajustes (na barra de cinco não há lugar:
     lá ela fica em Ajustes → Idiomas). Abre o painel das vozes por idioma. */
  const botaoDaVoz = lateral && (
    <button
      type="button"
      className="q-item q-voz-botao"
      aria-haspopup="dialog"
      aria-expanded={vozAberta}
      aria-label={t('Voz de leitura')}
      data-dica={t('Voz de leitura')}
      onClick={() => setVozAberta(true)}
      data-testid="voz-no-trilho"
    >
      <AudioLines aria-hidden />
      <span>{t('Voz')}</span>
    </button>
  );

  const botaoMais = (
    <button
      type="button"
      className="q-item q-mais-botao"
      aria-haspopup="dialog"
      aria-label={novos > 0 ? t('Mais') + ', ' + tp(novos, '{n} não lida', '{n} não lidas') : t('Mais')}
      data-dica={t('Mais')}
      aria-expanded={maisAberto}
      aria-current={foraDoTrilho && !(lateral && activeView === 'settings') ? 'page' : undefined}
      onClick={() => setMaisAberto((v) => !v)}
    >
      <Ellipsis aria-hidden />
      <span>{t('Mais')}</span>
      {novos > 0 && <i className="q-contagem" ref={medirOPulso} data-n={novos} aria-hidden />}
    </button>
  );

  if (navegacaoSimples || sinal)
    return (
      <Suspense fallback={<div className="ns-cab-reserva" aria-hidden="true" />}>
        <CabecalhoSimples
          activeView={activeView}
          onChangeView={onChangeView}
          aoBuscar={aoBuscar}
          aoEntrar={aoEntrar}
          ageProfile={ageProfile}
          semConta={semConta}
          darkMode={darkMode}
          toggleDarkMode={toggleDarkMode}
          soundEnabled={soundEnabled}
          toggleSound={toggleSound}
          performanceMode={performanceMode}
          togglePerformanceMode={togglePerformanceMode}
          comNomes={sinal}
          aoPerguntar={aoPerguntar}
          cartoesHoje={cartoesHoje}
        />
      </Suspense>
    );

  return (
    <>
      <nav
        ref={trilhoRef}
        className="q-trilho"
        data-shell="trilho-do-quest"
        data-compacto={compacto ? 'true' : undefined}
        aria-label={t('Navegação principal')}
        {...eventosDaDica}
      >
        <MarcaBabel className="q-logo" />
        {lateral ? (
          <>
            {/* O GRUPO DE CIMA rola por baixo do pé (nunca o contrário): o pé tem altura própria. */}
            <div className="q-trilho-topo" ref={topoRef}>
              {itensDoTopo}
            </div>
            <div className="q-trilho-pe">
              {botaoDeBusca}
              {botaoDaVoz}
              {botaoAjustes}
              {botaoMais}
            </div>
          </>
        ) : (
          <>
            {itensDoTopo}
            {botaoDeBusca}
            {botaoMais}
          </>
        )}
      </nav>
      {pecaDaDica}

      {vozAberta && (
        <Suspense fallback={null}>
          <DialogoDaVoz aoFechar={() => setVozAberta(false)} />
        </Suspense>
      )}

      {vivoAberto && (
        <EscolhaAoVivo
          ancora={botaoVivo.current}
          folha={!lateral}
          comFlutuante={AO_VIVO.includes(activeView) && capturaAtiva() && !headset}
          aoEscolher={(d: DestinoAoVivo) => ir(d)}
          aoAbrirFlutuante={() => {
            setVivoAberto(false);
            /* O mesmo gesto do teclado: a legenda flutuante escuta o Alt+L na janela. */
            window.dispatchEvent(new KeyboardEvent('keydown', { altKey: true, code: 'KeyL', key: 'l' }));
          }}
          aoFechar={() => setVivoAberto(false)}
        />
      )}

      {maisAberto && (
        <div className="q-mais-fundo" onClick={(e) => e.target === e.currentTarget && setMaisAberto(false)}>
          <div className="q-mais" role="dialog" aria-modal="true" aria-label={t('Mais destinos')}>
            <div className="q-cab">
              <h2>{t('Mais')}</h2>
              {aoBuscar && (
                <button
                  type="button"
                  className="q-ctl"
                  title={temTeclado ? t('Buscar gravação, palavra ou tela (Ctrl+K)') : undefined}
                  aria-keyshortcuts={temTeclado ? 'Control+K Meta+K' : undefined}
                  onClick={() => {
                    setMaisAberto(false);
                    aoBuscar();
                  }}
                >
                  <Search aria-hidden />
                  {t('Buscar')}
                </button>
              )}
              <button type="button" className="q-ctl" onClick={() => setMaisAberto(false)} aria-label={t('Fechar')}>
                <X aria-hidden />
              </button>
            </div>
            <div className="q-abas" role="tablist" aria-label={t('O que mostrar')}>
              <button
                type="button"
                role="tab"
                className="q-aba"
                aria-selected={aba === 'destinos'}
                onClick={() => setAba('destinos')}
              >
                {t('Destinos')}
              </button>
              <button
                type="button"
                role="tab"
                className="q-aba"
                aria-selected={aba === 'avisos'}
                onClick={() => setAba('avisos')}
              >
                <Bell aria-hidden />
                {t('Avisos')}
                {novos > 0 && <span className="n">{novos}</span>}
              </button>
            </div>
            {aba === 'avisos' && (
              <div className="q-lista" role="tabpanel" aria-label={t('Avisos')} data-testid="avisos-no-quest">
                {avisos.length === 0 ? (
                  <div className="q-vazio" style={{ minHeight: 200 }}>
                    <span className="q-ic">
                      <BellOff aria-hidden />
                    </span>
                    <h3>{t('Nada por aqui')}</h3>
                    <p>{t('Avisos de revisão, conquistas e sessões salvas aparecem aqui.')}</p>
                  </div>
                ) : (
                  avisos.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className="q-linha"
                      aria-pressed={!a.lida}
                      onClick={() => {
                        marcarLida(a.ids);
                        ir(a.ir as ViewType, a.dado);
                      }}
                    >
                      <span className="q-ic">
                        <Bell aria-hidden />
                      </span>
                      <span>
                        <b>{a.titulo}</b>
                        <small>{a.detalhe}</small>
                      </span>
                      <span className="q-fim">{quando(a.em)}</span>
                    </button>
                  ))
                )}
                <div className="q-acoes">
                  {novos > 0 && (
                    <button type="button" className="q-ctl" onClick={() => marcarTodasLidas()}>
                      {t('Marcar todas como lidas')}
                    </button>
                  )}
                  {avisos.length > 0 && (
                    <button type="button" className="q-ctl" onClick={() => limparNotificacoes()}>
                      {t('Limpar tudo')}
                    </button>
                  )}
                  <button type="button" className="q-ctl" onClick={() => ir('settings', { aba: 'notificacoes' })}>
                    <Settings aria-hidden />
                    {t('Preferências de notificação')}
                  </button>
                </div>
              </div>
            )}
            {aba === 'destinos' && (
              <div className="q-grade g3" role="tabpanel" aria-label={t('Destinos')}>
                {outros.map(ladrilho)}
                <button type="button" className="q-tile em-linha" onClick={() => ir('profile')}>
                  <span className="q-ic">
                    <UserRound aria-hidden />
                  </span>
                  {semConta ? (
                    <span>
                      <b>{t('Seu perfil')}</b>
                      <small className="q-d q-pede-conta">
                        <Lock aria-hidden /> {avisoDeConta}
                      </small>
                    </span>
                  ) : (
                    <b>{t('Seu perfil')}</b>
                  )}
                </button>
                <button type="button" className="q-tile em-linha" onClick={() => ir('ajuda')}>
                  <span className="q-ic">
                    <LifeBuoy aria-hidden />
                  </span>
                  <b>{t('Ajuda e suporte')}</b>
                </button>
                {depoisDaAjuda.map(ladrilho)}
                {/* Só no headset, como no menu da conta de sempre (`MenuDaConta.tsx`): é por ele que se
                    chega à chave das telas novas. No computador a página continua em `/diagnostico`. */}
                {headset && (
                  <button type="button" className="q-tile em-linha" onClick={() => ir('diagnostico')}>
                    <span className="q-ic">
                      <Activity aria-hidden />
                    </span>
                    <b>{t('Diagnóstico do aparelho')}</b>
                  </button>
                )}
              </div>
            )}
            {/* PLANOS E PREMIUM, entrada fixa (`telas2.js:119-124`): só na aba dos destinos, e não no site
                sem servidor, onde não há plano a assinar. */}
            {aba === 'destinos' && !semServidor && (
              <button
                type="button"
                className="q-linha px-entrada-premium"
                onClick={() => ir('planos')}
                data-testid="planos-no-mais"
              >
                <span className="q-ic">
                  <Sparkles aria-hidden />
                </span>
                <span>
                  <b>{comNomeDoPlano(t('Planos e Premium'), planoDeEntradaAgora())}</b>
                  <small>{fraseDoPlano()}</small>
                </span>
                <span className="q-fim">
                  <ChevronRight aria-hidden />
                </span>
              </button>
            )}
            <div className="q-faixa q-faixa-do-mais" style={{ margin: 0 }}>
              <button type="button" className="q-ctl" onClick={toggleDarkMode}>
                {darkMode ? <Moon aria-hidden /> : <Sun aria-hidden />}
                {darkMode ? t('Tema escuro') : t('Tema claro')}
              </button>
              <button type="button" className="q-ctl" onClick={toggleSound}>
                {soundEnabled ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
                {soundEnabled ? t('Som dos toques: ligado') : t('Som dos toques: desligado')}
              </button>
              {/* MODO DESEMPENHO (pedido do dono, 08/10/2026): os efeitos valem para todo mundo, e quem tem
                  aparelho fraco, ou prefere a tela parada, desliga tudo aqui, num toque. */}
              {togglePerformanceMode && (
                <button
                  type="button"
                  className="q-ctl"
                  onClick={togglePerformanceMode}
                  aria-pressed={performanceMode}
                  data-testid="modo-desempenho-no-mais"
                  title={t('Desliga animações, partículas, desfoque e sombras. Bom para aparelho fraco.')}
                >
                  <Gauge aria-hidden />
                  {performanceMode ? t('Modo desempenho: ligado') : t('Modo desempenho: desligado')}
                </button>
              )}
              {/* A vibração é do controle do headset: com mouse não há o que vibrar. */}
              {headset && (
                <button type="button" className="q-ctl" onClick={proximaVibracao} data-testid="vibracao-do-quest">
                  {vibracao === 'desligada' ? <VibrateOff aria-hidden /> : <Vibrate aria-hidden />}
                  {ROTULO_DA_VIBRACAO[vibracao]()}
                </button>
              )}
            </div>
            <div className="q-conta-do-mais" data-testid="conta-no-quest">
              <p className="q-rodape-do-mais">
                <HardDrive aria-hidden />
                <span>
                  {nome && <b>{nome} · </b>}
                  {email ?? estadoDaConta}
                  {convidado && (
                    <>
                      {' · '}
                      {t(
                        'Fica só neste aparelho, até {sessoes} gravações e {palavras} palavras. Loja, ranking, importação e sincronização pedem conta.',
                        tetoAnonimoDa({ edicaoEstatica: semServidor }),
                      )}
                    </>
                  )}
                </span>
              </p>
              {!semServidor && anonimo && aoEntrar && (
                <button
                  type="button"
                  className="q-ctl"
                  onClick={() => {
                    setMaisAberto(false);
                    aoEntrar();
                  }}
                >
                  <LogIn aria-hidden />
                  {t('Entrar ou criar conta')}
                </button>
              )}
              {authRequired && !anonimo && (
                <button
                  type="button"
                  className="q-ctl"
                  onClick={() => {
                    setMaisAberto(false);
                    void auth.signOut();
                  }}
                >
                  <LogOut aria-hidden />
                  {t('Sair')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
