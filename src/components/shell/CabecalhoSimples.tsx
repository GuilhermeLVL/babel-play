import '../../styles/navegacaoSimples.css';
import '../../styles/sinalApp.css';
import '../../styles/sinalTemas.css';
import '../../styles/sinalPaginas.css';
import '../../styles/sinalDialogos.css';
import '../../styles/movimentoCasca.css';

import {
  Activity,
  Bell,
  BellOff,
  ChevronLeft,
  Gauge,
  Languages,
  LifeBuoy,
  Lightbulb,
  Lock,
  LogIn,
  LogOut,
  MessageCircle,
  Mic,
  Moon,
  PenLine,
  Search,
  Settings,
  UserRound,
  Volume2,
  X,
} from 'lucide-react';
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

import { FLAG_AVATAR_3D, FLAG_DIARIO, FLAG_LEITURA_ATIVA } from '../../core/planos';
import { tetoAnonimoDa } from '../../core/tetoAnonimo';
import { adiantarDados } from '../../data/api';
import { ehAdmin } from '../../lib/admin';
import * as auth from '../../lib/auth';
import { quantasHoje, useRevisaoDeHoje } from '../../lib/cartoes/revisaoDeHoje';
import { perfilDoDispositivo } from '../../lib/dispositivo/perfil';
import { recursosDoAparelho } from '../../lib/dispositivo/recursos';
import { noHeadset } from '../../lib/dispositivo/telaNovaDoQuest';
import { edicaoEstatica } from '../../lib/edicaoEstatica';
import { useFlag } from '../../lib/flags';
import { t, tp } from '../../lib/i18n';
import { aoMudarIdentidade, estaAnonimo } from '../../lib/identidade';
import { abrirPeca } from '../../lib/movimento/superficie';
import { limparNotificacoes, marcarLida, marcarTodasLidas, naoLidas, quando } from '../../lib/notificacoes';
import { useJanelaEstreita } from '../../lib/polimento/celular';
import { useDepoisDoLcp } from '../../lib/polimento/depoisDoLcp';
import { pedirTela, precarregarDepoisDaTela } from '../../lib/polimento/precarga';
import { assinarGuia, guia, guiaLigado, ligarGuia } from '../../lib/sinal/guia';
import { authRequired } from '../../lib/supabase';
import { usePerfil } from '../../lib/usePerfil';
import type { ViewType } from '../../types';
import { exigeConta } from '../conta/exigeConta';
import { useListaDeNotificacoes } from './CentralDeNotificacoes';
import { useEncaixeDaNavegacao } from './encaixeDaNavegacao';
import { type DestinoAoVivo, guardarUltimaAoVivo, lerUltimaAoVivo } from './EscolhaAoVivo';
import {
  type AgeProfileType,
  ITEM_ADMIN,
  ITEM_AO_VIVO,
  ITEM_LEITURA_ATIVA,
  NAV_ITEMS,
  type NavItemDef,
  navLabel,
} from './navItems';
import { MarcaBabel } from './ShellBits';

/**
 * A NAVEGAÇÃO "O INÍCIO É O MENU" (flag `navegacao_simples`; openspec `navegacao-mais-simples`, opção 3, decisão do dono
 * de 27/11/2026). No lugar do trilho, do painel "Mais" e da barra de baixo do celular, um cabeçalho só:
 *
 * - no Início: a marca, a busca larga ("Buscar ou ir para…", Ctrl/⌘+K), o sino e o avatar; a grade de destinos é a
 *   própria tela (`InicioMenu`);
 * - em toda outra tela: "‹ Início", o nome da tela, a busca, o sino e o avatar. No Ao vivo, o seletor
 *   Legendar | Conversar mora aqui, dentro da tela, no lugar do submenu de antes.
 *
 * O sino abre direto a lista de avisos (a de sempre, `useListaDeNotificacoes`), com o número preso a ele. O avatar abre o
 * menu curto da conta (o que morava no "Mais"). Os dois são painéis ancorados no computador e folhas de baixo no celular;
 * Esc fecha e devolve o foco a quem abriu. As rotas não mudam: este arquivo só troca a porta.
 */

/** A tecla do atalho da busca como este teclado a escreve (⌘ no Mac, Ctrl nos outros). */
const teclaDaBusca = (): string =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform ?? '') ? '⌘K' : 'Ctrl K';
const teclaDosAjustes = (): string =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform ?? '') ? '⌘,' : 'Ctrl+,';

const AO_VIVO: ViewType[] = ['capture', 'interprete'];

/**
 * AS TELAS DO SINAL, cada uma a um toque (openspec `caminhos-a-vista`): Livros e Gravações eram duas abas dentro de
 * "Biblioteca". No celular a barra de baixo leva seis; o Progresso (`soLargo`) fica no Início e no menu da conta. O que não
 * tem nome aqui mora no menu da conta ou dentro de uma delas.
 */
const NOMES: { id: ViewType; dentro: ViewType[]; soLargo?: boolean }[] = [
  { id: 'hub', dentro: ['hub'] },
  { id: 'capture', dentro: AO_VIVO },
  { id: 'livros', dentro: ['livros', 'leitor', 'leituraAtiva'] },
  { id: 'play', dentro: ['play'] },
  { id: 'cartoes', dentro: ['cartoes'] },
  { id: 'library', dentro: ['library', 'analysis'] },
  { id: 'estatisticas', dentro: ['estatisticas'], soLargo: true },
];

const item = (id: ViewType): NavItemDef | undefined => NAV_ITEMS.find((i) => i.id === id);

/** O nome da tela no cabeçalho fino, com o rótulo do perfil quando o destino é do menu. */
function nomeDaTela(view: ViewType, perfil: AgeProfileType): string | null {
  if (AO_VIVO.includes(view)) return navLabel(ITEM_AO_VIVO, perfil);
  if (view === 'admin') return navLabel(ITEM_ADMIN, perfil);
  if (view === 'leituraAtiva') return navLabel(ITEM_LEITURA_ATIVA, perfil);
  const doMenu = item(view);
  if (doMenu) return navLabel(doMenu, perfil);
  const outros: Partial<Record<ViewType, () => string>> = {
    profile: () => t('Seu perfil'),
    ajuda: () => t('Ajuda e suporte'),
    diagnostico: () => t('Diagnóstico do aparelho'),
    diario: () => t('Diário'),
  };
  return outros[view]?.() ?? null;
}

interface Props {
  activeView: ViewType;
  onChangeView: (view: ViewType, dado?: Record<string, string>) => void;
  aoBuscar?: () => void;
  aoEntrar?: () => void;
  ageProfile: AgeProfileType;
  semConta?: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  performanceMode?: boolean;
  togglePerformanceMode?: () => void;
  /** O desenho do Sinal (flag `visual_sinal`): os nomes das telas no alto (no celular, embaixo) em vez de "‹ Início". */
  comNomes?: boolean;
  /** Abre o assistente (no Sinal ele mora no alto, com nome, e não num botão flutuante). */
  aoPerguntar?: () => void;
  /** Quantos cartões vencem na conta; `null` sem conta. O número mostrado é o de Cartões (`useRevisaoDeHoje`). */
  cartoesHoje?: number | null;
}

type Aberto = 'avisos' | 'conta' | null;

/**
 * O PAINEL ANCORADO: o cartão da escolha do Ao vivo (`.q-vivo`) embaixo do botão que o abriu, alinhado à direita; na
 * janela estreita, a folha que sobe da borda (`.q-vivo-folha`, com fundo). Esc fecha e devolve o foco ao botão; tocar
 * fora fecha. No computador não é modal (Ctrl+, e Ctrl+K continuam valendo); a folha do celular é, e prende o Tab.
 */
function Painel({
  ancora,
  folha,
  rotulo,
  aoFechar,
  children,
  testid,
}: {
  ancora: HTMLElement | null;
  folha: boolean;
  rotulo: string;
  aoFechar: () => void;
  children: React.ReactNode;
  testid: string;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ right: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (folha || !ancora) return;
    const r = ancora.getBoundingClientRect();
    setPos({ right: Math.max(8, window.innerWidth - r.right), top: r.bottom + 8 });
  }, [ancora, folha]);

  /* Nasce do botão (no celular, da borda de baixo) e sai por onde entrou. No computador espera ter lugar. */
  const veu = useRef<HTMLDivElement>(null);
  const noLugar = folha || !ancora || !!pos;
  useLayoutEffect(() => {
    if (!caixa.current || !noLugar) return;
    return abrirPeca(caixa.current, {
      jeito: folha ? 'folha' : 'menu',
      chave: ancora ?? 'painel-do-cabecalho',
      origem: ancora,
      veu: folha ? veu.current : null,
    });
  }, [ancora, folha, noLugar]);

  /* O foco entra no primeiro alvo do painel (o teclado continua de onde a pessoa estava). */
  useEffect(() => {
    const c = caixa.current;
    (
      c?.querySelector<HTMLElement>('[data-primeiro]') ??
      c?.querySelector<HTMLElement>('.q-vivo-opcao') ??
      c?.querySelector<HTMLElement>('button:not([disabled])')
    )?.focus({ preventScroll: true });
  }, []);

  const fechar = () => {
    aoFechar();
    ancora?.focus();
  };

  useEffect(() => {
    const aoApontar = (e: PointerEvent) => {
      const alvo = e.target as Node | null;
      if (!alvo || caixa.current?.contains(alvo) || ancora?.contains(alvo)) return;
      aoFechar();
      /* Na folha, o toque fora cai no fundo escuro: o foco volta a quem abriu (no computador, fica onde se clicou). */
      if (folha) ancora?.focus();
    };
    /* Esc fecha com o foco em qualquer lugar (um clique numa área sem alvo do painel leva o foco ao `body`). */
    const aoTeclarFora = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      aoFechar();
      ancora?.focus();
    };
    document.addEventListener('pointerdown', aoApontar, true);
    document.addEventListener('keydown', aoTeclarFora);
    return () => {
      document.removeEventListener('pointerdown', aoApontar, true);
      document.removeEventListener('keydown', aoTeclarFora);
    };
  }, [ancora, aoFechar, folha]);

  const aoTeclar = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      fechar();
      return;
    }
    if (e.key !== 'Tab' || !folha) return;
    const alvos = Array.from(caixa.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? []);
    if (!alvos.length) return;
    const primeiro = alvos[0];
    const ultimo = alvos[alvos.length - 1];
    if (e.shiftKey && document.activeElement === primeiro) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primeiro.focus();
    }
  };

  /* No computador, o foco que sai do painel (Tab para fora) fecha: um painel aberto atrás do foco seria um alvo perdido. */
  const aoPerderFoco = (e: React.FocusEvent) => {
    if (folha) return;
    const para = e.relatedTarget as Node | null;
    if (!para || caixa.current?.contains(para) || ancora?.contains(para)) return;
    aoFechar();
  };

  const miolo = (
    <div
      ref={caixa}
      className={folha ? 'q-vivo q-vivo-folha ns-painel' : 'q-vivo ns-painel'}
      role="dialog"
      aria-modal={folha ? 'true' : undefined}
      aria-label={rotulo}
      onKeyDown={aoTeclar}
      onBlur={aoPerderFoco}
      style={
        !folha && pos ? { right: pos.right, top: pos.top, maxHeight: `calc(100dvh - ${pos.top + 8}px)` } : undefined
      }
      data-testid={testid}
    >
      {children}
    </div>
  );
  return createPortal(
    folha ? (
      <div ref={veu} className="q-vivo-fundo" onClick={(e) => e.target === e.currentTarget && fechar()}>
        {miolo}
      </div>
    ) : (
      miolo
    ),
    document.body,
  );
}

export default function CabecalhoSimples({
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
  comNomes = false,
  aoPerguntar,
  cartoesHoje = null,
}: Props) {
  const [aberto, setAberto] = useState<Aberto>(null);
  const botaoAvisos = useRef<HTMLButtonElement>(null);
  const botaoConta = useRef<HTMLButtonElement>(null);
  const estreita = useJanelaEstreita();
  const [headset] = useState(noHeadset);
  const [temTeclado] = useState(() => recursosDoAparelho(perfilDoDispositivo()).tecladoFisico);
  const avisos = useListaDeNotificacoes();
  const dicas = useSyncExternalStore(assinarGuia, guiaLigado);
  const novos = naoLidas(avisos);
  const { perfil } = usePerfil();
  /* Depois da primeira tela: o número é um enfeite do menu, e as leituras dele não disputam a rede com ela. */
  const passouLcp = useDepoisDoLcp();
  const dia = useRevisaoDeHoje(comNomes && cartoesHoje !== null && cartoesHoje > 0 && passouLcp, cartoesHoje);
  const [anonimo, setAnonimo] = useState(estaAnonimo);
  useEffect(() => aoMudarIdentidade(() => setAnonimo(estaAnonimo())), []);
  const convidado = useFlag('modo_convidado') && anonimo;
  const comAvatar = useFlag(FLAG_AVATAR_3D);
  const perfilNosAjustes = comNomes && !comAvatar && !anonimo;
  const leituraAtiva = useFlag(FLAG_LEITURA_ATIVA);
  const diario = useFlag(FLAG_DIARIO);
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

  const noInicio = activeView === 'hub';
  const noAoVivo = AO_VIVO.includes(activeView);
  /* Uma tela toda da tarefa (o leitor) ofereceu lugar na barra dela: a faixa de cima não é desenhada. */
  const encaixe = useEncaixeDaNavegacao();

  /* Trocar de tela fecha o que estiver aberto. */
  useEffect(() => setAberto(null), [activeView]);
  /* O "ÚLTIMO MODO" do Ao vivo é o último em que a pessoa esteve, por qualquer porta (bloco, busca, endereço). */
  useEffect(() => {
    if (activeView === 'capture' || activeView === 'interprete') guardarUltimaAoVivo(activeView);
  }, [activeView]);

  const ir = (id: ViewType, dado?: Record<string, string>) => {
    setAberto(null);
    if (dado) onChangeView(id, dado);
    else onChangeView(id);
  };
  const fechar = () => setAberto(null);
  const alternar = (qual: Exclude<Aberto, null>) => setAberto((a) => (a === qual ? null : qual));

  const busca = aoBuscar && (
    <button
      type="button"
      className={noInicio ? 'q-chip ns-busca larga' : 'q-chip ns-busca'}
      onClick={aoBuscar}
      aria-label={noInicio ? undefined : encaixe ? t('Buscar no app') : t('Buscar')}
      aria-keyshortcuts="Control+K Meta+K"
      title={t('Buscar gravação, palavra ou tela (Ctrl+K)')}
      data-testid="busca-no-cabecalho"
    >
      <Search aria-hidden />
      <span className="ns-busca-texto">{noInicio ? t('Buscar ou ir para…') : t('Buscar')}</span>
      {temTeclado && <kbd aria-hidden="true">{teclaDaBusca()}</kbd>}
    </button>
  );

  const sino = (
    <button
      ref={botaoAvisos}
      type="button"
      className="q-ctl ns-sino"
      aria-haspopup="dialog"
      aria-expanded={aberto === 'avisos'}
      aria-label={novos > 0 ? t('Avisos') + ', ' + tp(novos, '{n} não lida', '{n} não lidas') : t('Avisos')}
      onClick={() => alternar('avisos')}
      data-testid="sino"
    >
      <Bell aria-hidden />
      {novos > 0 && <i className="q-contagem" data-n={novos > 99 ? '99+' : novos} aria-hidden />}
    </button>
  );

  const inicial = (nome ?? email ?? '').trim().charAt(0).toLocaleUpperCase();
  const avatar = (
    <button
      ref={botaoConta}
      type="button"
      className="ns-avatar"
      aria-haspopup="dialog"
      aria-expanded={aberto === 'conta'}
      aria-label={
        comNomes && novos > 0
          ? t('Configurações e conta') + ', ' + tp(novos, '{n} aviso novo', '{n} avisos novos')
          : t('Configurações e conta')
      }
      onClick={() => alternar('conta')}
      data-testid="avatar-da-conta"
    >
      {inicial ? <span aria-hidden="true">{inicial}</span> : <UserRound aria-hidden />}
      {comNomes && novos > 0 && <i aria-hidden="true">{novos > 9 ? '9+' : novos}</i>}
    </button>
  );

  /* O SELETOR DO AO VIVO (dentro da tela, no lugar do submenu): troca entre a mesma captura aberta para legendar e para
     conversar, e lembra a escolha para o bloco do Início. */
  /* O ponteiro sobre um nome do menu já adianta o código e os dados daquela tela: quando o clique vem, ela está pronta. */
  const abreDeVerdade = (id: ViewType) => !(id === 'library' && estaAnonimo());
  const chegarPerto = (id: ViewType, palpite = false) => {
    if (id === activeView || !abreDeVerdade(id)) return;
    void pedirTela(id, palpite);
    adiantarDados(id);
  };
  /* No computador, com o navegador ocioso, o código das telas do menu desce uma por vez; no celular, só as duas mais visitadas
     (a mesma conta do `TrilhoDoQuest`). */
  const noOcioso = comNomes
    ? NOMES.map(({ id }) => id)
        .filter((id) => id !== 'hub' && abreDeVerdade(id) && (!estreita || id === 'capture' || id === 'play'))
        .join(' ')
    : '';
  useEffect(() => precarregarDepoisDaTela(noOcioso.split(' ').filter(Boolean)), [noOcioso]);
  const trocarModo = (d: DestinoAoVivo) => {
    if (d === activeView) return;
    guardarUltimaAoVivo(d);
    ir(d);
  };
  const seletorDoAoVivo = noAoVivo && (
    <div className="q-abas q-seg ns-modo" role="group" aria-label={navLabel(ITEM_AO_VIVO, ageProfile)}>
      <button
        type="button"
        className="q-aba"
        aria-pressed={activeView === 'capture'}
        onClick={() => trocarModo('capture')}
        onPointerDown={() => void pedirTela('capture')}
        data-testid="modo-legendar"
      >
        <Mic aria-hidden />
        {t('Legendar')}
      </button>
      <button
        type="button"
        className="q-aba"
        aria-pressed={activeView === 'interprete'}
        onClick={() => trocarModo('interprete')}
        onPointerDown={() => void pedirTela('interprete')}
        data-testid="modo-conversar"
      >
        <Languages aria-hidden />
        {t('Conversar')}
      </button>
    </div>
  );
  const nomeAqui = noInicio ? null : nomeDaTela(activeView, ageProfile);
  const avisoDeConta = semServidor ? t('Na versão completa') : t('Pede conta');

  const linhaDeDestino = (
    id: ViewType,
    Icone: React.ComponentType<{ 'aria-hidden'?: boolean }>,
    rotulo: string,
    extra?: React.ReactNode,
    sub?: string,
  ) => (
    <button
      key={id}
      type="button"
      className="q-vivo-opcao"
      aria-current={activeView === id ? 'page' : undefined}
      onClick={() => ir(id)}
      onPointerDown={() => void pedirTela(id)}
      data-destino={id}
    >
      <span className="q-ic">
        <Icone aria-hidden />
      </span>
      <span className="q-vivo-texto">
        <b>{rotulo}</b>
        {sub && <small>{sub}</small>}
        {semConta && exigeConta(id) && (
          <small className="q-pede-conta">
            <Lock aria-hidden style={{ width: 14, height: 14, verticalAlign: -2 }} /> {avisoDeConta}
          </small>
        )}
      </span>
      {extra}
    </button>
  );
  const doMenu = (id: ViewType) => {
    const i = item(id);
    return i ? linhaDeDestino(id, i.icon, navLabel(i, ageProfile)) : null;
  };
  const interruptor = (
    rotulo: string,
    Icone: React.ComponentType<{ 'aria-hidden'?: boolean }>,
    ligado: boolean,
    alternarIt: () => void,
    testid?: string,
  ) => (
    <div className="ns-interruptor">
      <Icone aria-hidden />
      <span>{rotulo}</span>
      <button
        type="button"
        className="q-interruptor"
        role="switch"
        aria-checked={ligado}
        aria-label={rotulo}
        onClick={alternarIt}
        data-testid={testid}
      />
    </div>
  );

  const painelDeAvisos = aberto === 'avisos' && (
    <Painel
      ancora={(comNomes ? botaoConta : botaoAvisos).current}
      folha={estreita}
      rotulo={t('Avisos')}
      aoFechar={fechar}
      testid="painel-de-avisos"
    >
      <div className="ns-painel-cab">
        <div>
          <h2>{t('Avisos')}</h2>
          {novos > 0 && <small>{tp(novos, '{n} não lida', '{n} não lidas')}</small>}
        </div>
        <button
          type="button"
          className="q-ctl"
          onClick={() => (fechar(), (comNomes ? botaoConta : botaoAvisos).current?.focus())}
          aria-label={t('Fechar')}
        >
          <X aria-hidden />
        </button>
      </div>
      {avisos.length === 0 ? (
        <div className="ns-vazio">
          <BellOff aria-hidden style={{ width: 28, height: 28 }} />
          <b>{t('Nada por aqui')}</b>
          {t('Avisos de revisão e sessões salvas aparecem aqui.')}
        </div>
      ) : (
        avisos.map((a, i) => (
          <button
            key={a.id}
            type="button"
            className={a.lida ? 'q-vivo-opcao lida' : 'q-vivo-opcao'}
            data-primeiro={i === 0 ? '' : undefined}
            data-ultima={a.lida ? undefined : 'true'}
            onClick={() => {
              marcarLida(a.id);
              ir(a.ir as ViewType, a.dado);
            }}
          >
            <span className="q-ic">
              <Bell aria-hidden />
            </span>
            <span className="q-vivo-texto">
              <b>{a.titulo}</b>
              <small>{a.detalhe}</small>
            </span>
            <span className="q-fim">{quando(a.em)}</span>
          </button>
        ))
      )}
      <div className="ns-acoes">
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
    </Painel>
  );

  const painelDaConta = aberto === 'conta' && (
    <Painel
      ancora={botaoConta.current}
      folha={estreita}
      rotulo={t('Configurações')}
      aoFechar={fechar}
      testid="painel-da-conta"
    >
      <div className="ns-painel-cab">
        <div>
          <h2>{t('Configurações')}</h2>
          <small data-testid="estado-da-conta">
            {nome ? `${nome} · ` : ''}
            {email ?? estadoDaConta}
          </small>
          {convidado && (
            <small>
              {t(
                'Fica só neste aparelho, até {sessoes} gravações e {palavras} palavras. Ranking, importação e sincronização pedem conta.',
                tetoAnonimoDa({ edicaoEstatica: semServidor }),
              )}
            </small>
          )}
        </div>
        <button
          type="button"
          className="q-ctl"
          onClick={() => (fechar(), botaoConta.current?.focus())}
          aria-label={t('Fechar')}
        >
          <X aria-hidden />
        </button>
      </div>
      {linhaDeDestino(
        'settings',
        Settings,
        navLabel(item('settings')!, ageProfile),
        temTeclado ? (
          <kbd className="q-fim" aria-hidden="true">
            {teclaDosAjustes()}
          </kbd>
        ) : undefined,
      )}
      {/* No Sinal, com conta, o perfil e a voz de leitura moram em Ajustes, que tem busca. */}
      {!perfilNosAjustes && linhaDeDestino('profile', UserRound, t('Seu perfil'))}
      {comNomes && estreita && doMenu('estatisticas')}
      {comNomes && (
        <button type="button" className="q-vivo-opcao" onClick={() => setAberto('avisos')} data-testid="abrir-avisos">
          <span className="q-ic">
            <Bell aria-hidden />
          </span>
          <span className="q-vivo-texto">
            <b>{t('Avisos')}</b>
          </span>
          {novos > 0 && <span className="q-fim">{novos > 99 ? '99+' : novos}</span>}
        </button>
      )}
      {comNomes && !semServidor && doMenu('planos')}
      {comNomes && diario && linhaDeDestino('diario', PenLine, t('Diário'))}
      {comNomes && aoPerguntar && (
        <button
          type="button"
          className="q-vivo-opcao"
          onClick={() => {
            fechar();
            aoPerguntar();
          }}
        >
          <span className="q-ic">
            <MessageCircle aria-hidden />
          </span>
          <span className="q-vivo-texto">
            <b>{t('Perguntar ao assistente')}</b>
          </span>
        </button>
      )}
      {linhaDeDestino('ajuda', LifeBuoy, t('Ajuda e suporte'))}
      {doMenu('sobre')}
      {headset && linhaDeDestino('diagnostico', Activity, t('Diagnóstico do aparelho'))}
      {leituraAtiva &&
        linhaDeDestino('leituraAtiva', ITEM_LEITURA_ATIVA.icon, navLabel(ITEM_LEITURA_ATIVA, ageProfile))}
      {ehAdmin(perfil) && linhaDeDestino('admin', ITEM_ADMIN.icon, navLabel(ITEM_ADMIN, ageProfile))}
      <div className="ns-sep" role="separator" />
      {interruptor(t('Tema escuro'), Moon, darkMode, toggleDarkMode, 'interruptor-tema')}
      {interruptor(t('Som dos toques'), Volume2, soundEnabled, toggleSound, 'interruptor-som')}
      {comNomes && interruptor(t('Dicas na tela'), Lightbulb, dicas, () => ligarGuia(!dicas), 'interruptor-dicas')}
      {togglePerformanceMode &&
        interruptor(t('Modo desempenho'), Gauge, performanceMode, togglePerformanceMode, 'interruptor-desempenho')}
      <div className="ns-sep" role="separator" />
      {!semServidor && anonimo && aoEntrar && (
        <button
          type="button"
          className="q-vivo-opcao"
          onClick={() => {
            fechar();
            aoEntrar();
          }}
        >
          <span className="q-ic">
            <LogIn aria-hidden />
          </span>
          <span className="q-vivo-texto">
            <b>{t('Entrar ou criar conta')}</b>
          </span>
        </button>
      )}
      {authRequired && !anonimo && (
        <button
          type="button"
          className="q-vivo-opcao"
          onClick={() => {
            fechar();
            void auth.signOut();
          }}
        >
          <span className="q-ic">
            <LogOut aria-hidden />
          </span>
          <span className="q-vivo-texto">
            <b>{t('Sair')}</b>
          </span>
        </button>
      )}
    </Painel>
  );

  if (encaixe && !noInicio) {
    return (
      <>
        {createPortal(
          <div className="ns-encaixado" data-testid="navegacao-encaixada">
            {busca}
            {sino}
            {avatar}
          </div>,
          encaixe,
        )}
        {painelDeAvisos}
        {painelDaConta}
      </>
    );
  }

  if (comNomes) {
    return (
      <>
        <header className="s-cab" data-shell="cabecalho-do-sinal" data-testid="cabecalho-do-sinal">
          <button type="button" className="s-logo" onClick={() => ir('hub')} aria-label={t('Frasy, ir para o Início')}>
            Frasy
          </button>
          <nav className="s-nav" aria-label={t('Navegação principal')}>
            {NOMES.map(({ id, dentro, soLargo }) => {
              const i = id === 'capture' ? ITEM_AO_VIVO : item(id)!;
              const destino = id === 'capture' ? lerUltimaAoVivo() : id;
              const n = id === 'cartoes' && dia ? quantasHoje(dia) : 0;
              const nomeDoItem = id === 'library' ? t('Gravações') : navLabel(i, ageProfile, true);
              return (
                <button
                  key={id}
                  type="button"
                  className={soLargo ? 's-so-menu-largo' : undefined}
                  aria-current={dentro.includes(activeView) ? 'page' : undefined}
                  onClick={() => ir(destino)}
                  onPointerEnter={() => chegarPerto(destino, true)}
                  onPointerDown={() => chegarPerto(destino)}
                  onFocus={() => chegarPerto(destino, true)}
                  data-px-rota={id}
                >
                  {nomeDoItem}
                  {n > 0 && (
                    <>
                      <i aria-hidden="true">{n > 99 ? '99+' : n}</i>
                      <span className="sr-only">, {tp(n, '{n} cartão para hoje', '{n} cartões para hoje')}</span>
                    </>
                  )}
                </button>
              );
            })}
          </nav>
          <div className="s-lado">
            {aoBuscar && (
              <button
                type="button"
                onClick={aoBuscar}
                aria-keyshortcuts="Control+K Meta+K"
                aria-label={t('Buscar')}
                title={t('Buscar gravação, palavra ou tela (Ctrl+K)')}
                data-testid="busca-no-cabecalho"
                {...guia('busca', t('Procurando algo? Escreva aqui'))}
              >
                <Search aria-hidden />
                <span>{t('Buscar')}</span>
              </button>
            )}
            <button type="button" className="s-so-largo" onClick={() => ir('ajuda')} data-testid="ajuda-no-cabecalho">
              {t('Ajuda')}
            </button>
            <button type="button" onClick={() => ir('loja')} aria-label={t('Estilo')} data-testid="estilo">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <circle cx="12" cy="12" r="8.5" />
                <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none" />
              </svg>
              <span>{t('Estilo')}</span>
            </button>
            {/* Sem conta, a porta fica à vista: antes ela só existia dentro do menu do avatar. */}
            {!semServidor && anonimo && aoEntrar && (
              <button
                type="button"
                className="s-entrar s-so-largo"
                onClick={aoEntrar}
                data-testid="entrar-no-cabecalho"
              >
                {t('Entrar')}
              </button>
            )}
            {avatar}
          </div>
        </header>
        {painelDeAvisos}
        {painelDaConta}
      </>
    );
  }

  return (
    <>
      <header
        className={noInicio ? 'ns-cab ns-cab-inicio' : 'ns-cab'}
        data-shell="navegacao-simples"
        data-testid="cabecalho-simples"
      >
        {noInicio ? (
          <span className="ns-marca">
            <MarcaBabel />
            <span>Frasy</span>
          </span>
        ) : (
          <>
            <button type="button" className="q-chip ns-voltar" onClick={() => ir('hub')} data-testid="voltar-ao-inicio">
              <ChevronLeft aria-hidden />
              {navLabel(item('hub')!, ageProfile)}
            </button>
            {nomeAqui && <span className="ns-onde">{nomeAqui}</span>}
            {seletorDoAoVivo}
          </>
        )}
        {noInicio && busca}
        <span className="ns-espaco" />
        {!noInicio && busca}
        {sino}
        {avatar}
      </header>
      {painelDeAvisos}
      {painelDaConta}
    </>
  );
}
