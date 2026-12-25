import '../../styles/questVocabulario.css';
import '../../styles/questRevisao.css';
import '../../styles/questBiblioteca.css';
import '../../styles/cartoesDoApp.css';

import { FILTRO_PADRAO, isDueNow } from '@core';
import {
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  Ellipsis,
  type LucideIcon,
  RotateCcw,
  SlidersHorizontal,
  TriangleAlert,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { ResumoDosCartoes } from '../../core/learning/resumoDosCartoes';
import { baralhosDoAnkiDesativados, contagensDasAbasDePraticar } from '../../core/palavras/contagensDasAbas';
import { FLAG_ESTUDO_PALAVRAS_V2, FLAG_ESTUDO_REVISAO_V2, FLAG_VISUAL_SINAL } from '../../core/planos';
import { planejarSaidaDaPilha } from '../../core/selecao';
import { type AppMetrics, fetchDeck, lerResumoDosCartoes, updateCard } from '../../data/api';
import { ativarNotasDoBaralho, type BaralhoAnkiResumo, listarBaralhosAnki } from '../../data/apiAnki';
import type { HojeDaRevisao } from '../../data/rotas/opcoesDaRevisao';
import { hojeDosCartoes } from '../../lib/cartoes/estadoDeHoje';
import { cartoesDoConteudo, hojeDaFonte } from '../../lib/conteudo/cartoes';
import { chaveDaFonte, type Conteudo, type FonteDeConteudo } from '../../lib/conteudo/estado';
import { conteudoAtual, escolherConteudo, mudarIdiomaDoConteudo, useConteudo } from '../../lib/conteudo/loja';
import { useContagensDeConteudo } from '../../lib/conteudo/useContagens';
import type { EstudoAberto } from '../../lib/estado/useNavegacao';
import { gravarFiltro } from '../../lib/filtroDaPratica';
import { useFlag } from '../../lib/flags';
import { numero, t, tp } from '../../lib/i18n';
import { useLangConfig } from '../../lib/langConfig';
import { baseLang } from '../../lib/languages';
import { lazyComRecarga } from '../../lib/lazyComRecarga';
import { pedirConta, semContaComPorta } from '../../lib/pedirConta';
import { useBarraDeCinco } from '../../lib/polimento/celular';
import type { AgeProfileType } from '../../lib/profile';
import { enviarOpcoes, restamDeHoje, sincronizarOpcoes } from '../../lib/revisao/opcoesNaConta';
import type { RecorteDaPratica } from '../../lib/revisao/pratica';
import {
  gravarOpcoesDaRevisao,
  lerOpcoesDaRevisao,
  OPCOES_PADRAO,
  type OpcoesDaRevisao,
} from '../../lib/revisao/preferencias';
import { type AbaDeCartoes, navegarPara } from '../../lib/rotas';
import type { PracticeSeed } from '../../lib/sentences';
import { haVozPara } from '../../lib/voz/haVoz';
import type { Recording, VocabCard } from '../../types';
import CartaoDeConvite from '../conta/CartaoDeConvite';
import { CabecalhoComFicha } from '../conteudo/FichaDeConteudo';
import { iconeDaFonte, idiomaNaFicha, nomeCurtoDaFonte } from '../conteudo/fontes';
import { type ControleDoSeletor, SeletorDeConteudo } from '../conteudo/SeletorDeConteudo';
import { toast } from '../Toast';
import { AjustesDaMemoria, FolhaDoResto, MenuDaFonte, MenuDeCartoes } from './cartoes/Folhas';
import Hoje, { type PedidoDeEstudo } from './cartoes/Hoje';
import Memoria from './cartoes/Memoria';
import TrazerELevar, { ARQUIVOS_DO_ANKI, ColarUmaLista, FluxoDoAnki } from './cartoes/TrazerELevar';
import HojeSinal from './sinal/HojeSinal';
import { Seg, TelaSinal } from './sinal/pecas';

/* O que só desce quando a pessoa pede: a rodada de revisão, a lista de palavras, a tela de gerenciar
   baralhos do Anki e o diálogo de exportar. Abrir "Hoje" não baixa nenhum. */
const Study = lazyComRecarga(() => import('./Study'));
const AtalhosDaRevisao = lazy(() =>
  import('./revisao/enxuta/DialogosDaRevisao').then((m) => ({ default: m.AtalhosDaRevisao })),
);
const Metrics = lazyComRecarga(() => import('./Metrics'));
const BaralhoAnki = lazyComRecarga(() => import('./BaralhoAnki'));
const ExportarVocabulario = lazyComRecarga(() => import('./vocab/ExportarVocabulario'));

/**
 * CARTÕES — a casa da revisão e das palavras (`/cartoes`), na VERSÃO ENXUTA aprovada pelo dono.
 *
 * Porte de `ctTela`, `ctCab` e `ctAbas` (`cartoes.js:197-211, 566-580` de `cartoes-enxuto-src`): o
 * cabeçalho numa linha (o título, a FICHA DE CONTEÚDO no lugar fixo, as abas "Hoje" e "Palavras" e o
 * "…"); a Memória é tela de dentro, com voltar; "Trazer e levar", os Ajustes da memória e exportar são
 * folhas do "…". A aparência é a do protótipo (`styles/polimento/cartoes.css`, copiado dele); o dado e o
 * comportamento são os do app.
 *
 * A ABA "BARALHOS" SAIU: o conteúdo é escolhido na ficha, e o catálogo que ela abre faz esse papel de
 * qualquer tela. As ações que moravam nos Baralhos estão no painel da fonte (Revisar, Praticar, Jogar,
 * Ver palavras) e no "…" dela (abrir a sessão, ativar mais notas, gerenciar o baralho do Anki, exportar).
 *
 * TUDO RESPEITA O CONTEÚDO ESCOLHIDO (`lib/conteudo`): os números de "Hoje", a lista de "Palavras" e a
 * fila da revisão.
 *
 * DUAS LEITURAS PEQUENAS ao abrir: `GET /api/vocab/resumo` e `GET /api/vocab/conteudo`, poucos KB cada.
 * O baralho inteiro (`GET /api/vocab`, 2 MB numa conta grande) só desce quando a pessoa abre "Palavras",
 * a rodada de revisão ou a exportação.
 *
 * SEM CONTA a tela abre no estado vazio (decisão do dono): não há leitura do resumo, e o que pede conta
 * (trazer do Anki, palavra nova, trazer e levar, exportar, revisar) continua à vista e chama o convite
 * de sempre a cada toque (`pedirConta`). A aba Palavras mostra o convite do vocabulário.
 */

const ABAS: Array<[Exclude<AbaDeCartoes, 'memoria'>, LucideIcon]> = [
  ['hoje', CalendarCheck],
  ['palavras', BookOpen],
];

type Leitura = { fase: 'carregando' } | { fase: 'erro' } | { fase: 'pronta'; resumo: ResumoDosCartoes };

type Folha = null | 'menu' | 'ajustes' | 'trazer' | 'colar' | 'resto';

export default function Cartoes({
  aba,
  aoTrocarAba,
  estudo,
  recordings,
  metrics,
  onChangeView,
  ageProfile = 'pro',
  semConta = false,
  practiceSeed = null,
  onSeedConsumed,
}: {
  aba: AbaDeCartoes;
  aoTrocarAba: (aba: AbaDeCartoes) => void;
  /** A rodada de revisão aberta (`/cartoes/estudar`), ou `null`. */
  estudo: EstudoAberto | null;
  recordings: Recording[];
  /** O perfil que o App já carregou: a sequência da faixa de estado e da Memória vem dele. */
  metrics: AppMetrics | null | undefined;
  onChangeView: (view: string, data?: any) => void;
  ageProfile?: AgeProfileType;
  semConta?: boolean;
  practiceSeed?: PracticeSeed | null;
  onSeedConsumed?: () => void;
}) {
  const langCfg = useLangConfig();
  const idioma = baseLang(langCfg.studying);
  const idiomaNativo = baseLang(langCfg.mine);
  const cinco = useBarraDeCinco();
  /** A revisão v2 (flag `estudo_revisao_v2`): o resumo traz também o tempo por cartão e a sequência com congelamento. */
  const v2 = useFlag(FLAG_ESTUDO_REVISAO_V2);

  /* O CONTEÚDO ESCOLHIDO (um só, para o app inteiro) e as contagens por fonte. */
  const conteudo = useConteudo();
  const { contagens, recarregar: recarregarContagens } = useContagensDeConteudo(conteudo.idioma);
  const controleDoSeletor = useRef<ControleDoSeletor | null>(null);

  /* O RESUMO: lido ao abrir, ao voltar da rodada e quando algo muda o baralho (`versao`). */
  const [leitura, setLeitura] = useState<Leitura>({ fase: 'carregando' });
  const [versao, setVersao] = useState(0);
  const estudando = !!estudo;
  useEffect(() => {
    if (semConta || estudando) return;
    let vivo = true;
    void lerResumoDosCartoes(undefined, v2).then((resumo) => {
      if (vivo) setLeitura(resumo ? { fase: 'pronta', resumo } : { fase: 'erro' });
    });
    return () => {
      vivo = false;
    };
  }, [semConta, estudando, versao, v2]);
  const recarregar = useCallback(() => {
    setVersao((v) => v + 1);
    void recarregarContagens();
  }, [recarregarContagens]);
  /* Ao voltar da rodada as contagens do catálogo também mudaram. */
  const jaEstudou = useRef(false);
  useEffect(() => {
    if (estudando) jaEstudou.current = true;
    else if (jaEstudou.current) {
      jaEstudou.current = false;
      void recarregarContagens();
    }
  }, [estudando, recarregarContagens]);

  const [opcoes, setOpcoes] = useState<OpcoesDaRevisao>(lerOpcoesDaRevisao);
  /** O feito de hoje, contado pelo servidor (cartões 2.1); `null` sem conta ou sem rede: sem número inventado. */
  const [feitoHoje, setFeitoHoje] = useState<HojeDaRevisao | null>(null);
  /* As opções podem ter mudado dentro da rodada: ao voltar dela, vale o que ficou gravado, e a conta diz
     quanto do dia já foi (e as opções que valem em todos os aparelhos). */
  useEffect(() => {
    if (estudando) return;
    setOpcoes(lerOpcoesDaRevisao());
    if (semConta) return;
    let vivo = true;
    void sincronizarOpcoes().then((r) => {
      if (!vivo || !r) return;
      setOpcoes(r.opcoes);
      setFeitoHoje(r.hoje);
    });
    return () => {
      vivo = false;
    };
  }, [estudando, semConta]);
  const trocarOpcoes = (mudou: Partial<OpcoesDaRevisao>) => {
    gravarOpcoesDaRevisao(mudou);
    setOpcoes((o) => ({ ...o, ...mudou }));
    if (!semConta) enviarOpcoes(mudou);
  };

  const resumo = !semConta && leitura.fase === 'pronta' ? leitura.resumo : null;
  const daFonte = useMemo(
    () =>
      resumo
        ? hojeDaFonte(resumo, conteudo, contagens)
        : { total: 0, fila: { novas: 0, aprendendo: 0, revisar: 0 }, porFase: true },
    [resumo, conteudo, contagens],
  );
  const restam = useMemo(() => restamDeHoje(feitoHoje, opcoes), [feitoHoje, opcoes]);
  const dia = useMemo(() => hojeDosCartoes(resumo, opcoes, daFonte.fila, restam), [resumo, opcoes, daFonte, restam]);

  /* AS FOLHAS: uma por vez. */
  const [folha, setFolha] = useState<Folha>(null);
  const [menuDaFonte, setMenuDaFonte] = useState<FonteDeConteudo | null>(null);
  const [doAnki, setDoAnki] = useState<BaralhoAnkiResumo[] | null>(null);
  const estudoV2 = useFlag(FLAG_ESTUDO_PALAVRAS_V2);
  const sinal = useFlag(FLAG_VISUAL_SINAL);
  /* Baralhos do Anki desativados (flag `estudo_palavras_v2`): o catálogo só lista baralho com cartão na revisão, então o
     desativado some de lá; o "…" lembra que ele continua guardado e leva ao gerenciar. Só lê com o menu aberto. */
  const [desativadosDoAnki, setDesativadosDoAnki] = useState(0);
  useEffect(() => {
    if (!estudoV2 || semConta || folha !== 'menu') return;
    let vivo = true;
    void listarBaralhosAnki()
      .then((b) => vivo && setDesativadosDoAnki(baralhosDoAnkiDesativados(b).length))
      .catch(() => vivo && setDesativadosDoAnki(0));
    return () => {
      vivo = false;
    };
  }, [estudoV2, semConta, folha]);
  const [arquivoDoAnki, setArquivoDoAnki] = useState<File | null>(null);
  const entradaDoAnki = useRef<HTMLInputElement>(null);
  const escolherArquivoDoAnki = semConta
    ? () => pedirConta('POST /api/import/anki')
    : () => entradaDoAnki.current?.click();
  /* O convite só existe onde há conta a oferecer: na edição estática (sem servidor) as portas que gravam na
     conta somem do menu, como antes, e a aba Palavras mostra o caderno vazio. */
  const convidar = semConta && semContaComPorta() ? () => pedirConta('baralho') : undefined;

  /* O baralho inteiro, só para o que precisa dele (exportar, gerenciar o Anki). */
  const [deck, setDeck] = useState<VocabCard[] | null>(null);
  const [levando, setLevando] = useState<{ cartoes: VocabCard[] } | null>(null);
  const [gerenciando, setGerenciando] = useState(false);
  const pedirDeck = async (): Promise<VocabCard[] | null> => {
    try {
      const d = await fetchDeck();
      setDeck(d);
      return d;
    } catch (e) {
      toast.error(t('Não consegui carregar as palavras.'), { detail: e });
      return null;
    }
  };
  /** Exportar: o caderno inteiro, ou só os cartões de uma fonte. */
  const levar = async (fonte?: FonteDeConteudo) => {
    const d = await pedirDeck();
    if (!d) return;
    setLevando({ cartoes: fonte ? cartoesDoConteudo(d, { idioma: conteudoAtual().idioma, fonte }) : d });
  };
  const gerenciarAnki = async () => {
    if (await pedirDeck()) setGerenciando(true);
  };

  /* "Palavra nova" abre o diálogo que mora na lista: a aba Palavras abre com o pedido. */
  const [pedidoDeAdicionar, setPedidoDeAdicionar] = useState(0);
  useEffect(() => {
    if (aba !== 'palavras') setPedidoDeAdicionar(0);
  }, [aba]);
  const palavraNova = () => {
    setPedidoDeAdicionar((n) => n + 1);
    aoTrocarAba('palavras');
  };

  /* A TECLA "?" (flag `estudo_revisao_v2`, cartões 9.1): a lista de atalhos, da tela e da revisão. Nunca dentro de um campo
     de texto nem com Ctrl, Alt ou Cmd; a rodada de revisão tem a dela. */
  const [atalhosAbertos, setAtalhosAbertos] = useState(false);
  useEffect(() => {
    if (!v2 || estudando) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const alvo = e.target as HTMLElement | null;
      if (alvo && (alvo.isContentEditable || /^(input|textarea|select)$/i.test(alvo.tagName))) return;
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      setAtalhosAbertos(true);
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [v2, estudando]);

  /* A Memória é tela de dentro: o voltar devolve à aba de onde a pessoa veio (`CT.voltaDaMemoria`). */
  const voltaDaMemoria = useRef<AbaDeCartoes>('hoje');
  useEffect(() => {
    if (aba !== 'memoria') voltaDaMemoria.current = aba;
  }, [aba]);
  const abrirMemoria = () => aoTrocarAba('memoria');

  /**
   * AS SAÍDAS DA PILHA que mudam a data (flag `estudo_revisao_v2`, cartões 5.2): só o `adiarAte` dos cartões
   * (`PATCH /api/vocab/:id`, o mesmo de "Deixar para amanhã"), nunca nota nem memória. Vale para os cartões vencidos do
   * conteúdo escolhido; o plano é a função pura de `core/selecao/pilha`. No máximo 200 por toque.
   */
  const espalharAPilha = async (modo: 'espalhar' | 'aguentam') => {
    const d = await pedirDeck();
    if (!d || !resumo) return;
    const agora = Date.now();
    const vencidos = cartoesDoConteudo(d, conteudoAtual()).filter((c) => isDueNow(c, 'fsrs', agora));
    const plano = planejarSaidaDaPilha(
      vencidos.map((c) => ({
        id: c.id,
        dueAtMs: c.dueAtMs,
        stability: c.stability ?? c.fsrsStability,
        lastReview: c.lastReview,
      })),
      {
        agora,
        inicioDoDia: resumo.inicioDoDia,
        restamHoje: restam ? restam.revisoes : opcoes.revisoes,
        porDia: opcoes.revisoes,
        ...(modo === 'aguentam' ? { soAsQueAguentam: 0.85 } : {}),
      },
    );
    const lote = plano.adiar.slice(0, 200);
    if (!lote.length) {
      toast.info(t('Nada para adiar: tudo o que espera cabe no limite de hoje.'));
      return;
    }
    let feitas = 0;
    for (let i = 0; i < lote.length; i += 5) {
      const parte = lote.slice(i, i + 5);
      const r = await Promise.allSettled(parte.map((a) => updateCard(a.id, { adiarAte: a.adiarAte })));
      feitas += r.filter((x) => x.status === 'fulfilled').length;
    }
    if (feitas < lote.length)
      toast.warn(t('Adiei {n} de {total}. As outras continuam para hoje.', { n: feitas, total: lote.length }));
    else
      toast.ok(
        tp(
          feitas,
          '{n} palavra volta nos próximos dias, sem contar como erro.',
          '{n} palavras voltam nos próximos dias, sem contar como erro.',
        ),
      );
    setFolha(null);
    recarregar();
  };

  /** O conteúdo que recorta a rodada: o da ficha, com a fonte pedida no lugar quando há. */
  const conteudoDe = (fonte?: FonteDeConteudo): Conteudo => {
    const atual = conteudoAtual();
    return { idioma: atual.idioma, fonte: fonte ?? atual.fonte };
  };
  const estudar = ({ fonte, limite, soNovas, livre, soDificeis, tipo }: PedidoDeEstudo = {}) => {
    const c = conteudoDe(fonte);
    onChangeView('study', {
      ...(limite ? { limite } : {}),
      ...(soNovas ? { soNovas } : {}),
      ...(livre ? { livre } : {}),
      ...(soDificeis ? { soDificeis } : {}),
      ...(tipo ? { tipo } : {}),
      conteudo: c,
      /* A sessão vai também no endereço (`/cartoes/estudar/<sessão>`): recarregar mantém o recorte. */
      ...(c.fonte.tipo === 'sessao' ? { id: c.fonte.id } : {}),
    });
  };
  const praticar = (rotulo: string, origem: RecorteDaPratica['origem'], fonte?: FonteDeConteudo) => {
    const c = conteudoDe(fonte);
    onChangeView('study', {
      praticar: {
        origem,
        rotulo,
        ...(c.fonte.tipo === 'sessao' ? { sessionId: c.fonte.id } : {}),
      } satisfies RecorteDaPratica,
      conteudo: c,
    });
  };
  const jogarComATrilha = () => {
    gravarFiltro({ ...FILTRO_PADRAO, fontes: ['trilha'] });
    onChangeView('play');
  };
  const jogarComBaralho = (deckId: string) => {
    gravarFiltro({ ...FILTRO_PADRAO, fontes: ['baralho'], baralhos: [deckId] });
    onChangeView('play');
  };

  /* O "…" de uma fonte lê os baralhos do Anki na hora (o "Ativar mais N" precisa do que falta ativar). */
  const abrirMenuDaFonte = (fonte: FonteDeConteudo) => {
    setMenuDaFonte(fonte);
    if (fonte.tipo === 'anki')
      void listarBaralhosAnki()
        .then(setDoAnki)
        .catch(() => setDoAnki([]));
  };
  const ativarMais = async (id: string, nome: string, quantas: number) => {
    try {
      const r = await ativarNotasDoBaralho(id, quantas);
      toast.ok(
        tp(r.ativadas, '{n} nota de “{nome}” entrou como nova.', '{n} notas de “{nome}” entraram como novas.', {
          nome,
        }),
      );
      recarregar();
    } catch (e) {
      toast.error(t('Não consegui ativar as notas.'), { detail: e });
    }
  };

  /* O conteúdo que a rodada aberta usa: o pedido; senão a sessão do endereço; senão o da ficha. Com a
     identidade estável, para a fila da revisão não ser refeita a cada render. */
  const chaveDoEstudo = estudo
    ? estudo.conteudo
      ? `${estudo.conteudo.idioma}|${chaveDaFonte(estudo.conteudo.fonte)}`
      : estudo.sessionId
        ? `|sessao:${estudo.sessionId}`
        : `${conteudo.idioma}|${chaveDaFonte(conteudo.fonte)}`
    : '';
  const conteudoDoEstudo = useMemo<Conteudo | null>(() => {
    if (!estudo) return null;
    if (estudo.conteudo) return estudo.conteudo;
    if (estudo.sessionId) return { idioma: '', fonte: { tipo: 'sessao', id: estudo.sessionId, nome: '' } };
    return conteudoAtual();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveDoEstudo]);

  // ── A rodada de revisão ────────────────────────────────────────────────────
  if (estudo) {
    const idDaSessao =
      estudo.sessionId ?? (conteudoDoEstudo?.fonte.tipo === 'sessao' ? conteudoDoEstudo.fonte.id : null);
    const sessao = idDaSessao ? recordings.find((r) => r.id === idDaSessao) : undefined;
    return (
      <Suspense
        fallback={
          <div className="carregando-da-tela flex-1 flex items-center justify-center text-ink-muted text-sm">
            {t('Carregando…')}
          </div>
        }
      >
        <Study
          key={`${chaveDoEstudo}:${estudo.limite ?? ''}:${estudo.soNovas ? 'novas' : ''}${estudo.livre ? 'livre' : ''}${estudo.soDificeis ? 'dif' : ''}${estudo.tipo ?? ''}:${estudo.praticar ? `p:${estudo.praticar.rotulo}:${estudo.praticar.ids?.length ?? ''}` : ''}`}
          gravacoes={recordings}
          praticar={estudo.praticar}
          recording={sessao}
          conteudo={conteudoDoEstudo}
          onChangeView={onChangeView}
          practiceSeed={practiceSeed}
          onSeedConsumed={onSeedConsumed}
          ageProfile={ageProfile}
          rodada={{
            limite: estudo.limite,
            soNovas: estudo.soNovas,
            livre: estudo.livre,
            soDificeis: estudo.soDificeis,
            tipo: estudo.tipo,
          }}
        />
      </Suspense>
    );
  }

  // ── Gerenciar os baralhos do Anki: a tela que já existia, com o voltar para cá ──
  if (gerenciando && deck) {
    return (
      <Suspense fallback={null}>
        <BaralhoAnki
          deck={deck}
          idioma={idioma}
          idiomaNativo={idiomaNativo}
          ageProfile={ageProfile}
          rotuloVoltar="Cartões"
          abaInicial="baralhos"
          onVoltar={() => {
            setGerenciando(false);
            recarregar();
          }}
          onImportou={recarregar}
          onMudouBaralhos={recarregar}
          onJogarCom={jogarComBaralho}
          onJogarSoCom={jogarComBaralho}
        />
      </Suspense>
    );
  }

  const carregando = !semConta && leitura.fase === 'carregando';
  const comErro = !semConta && leitura.fase === 'erro';
  const dentro = aba === 'memoria';
  /* No desenho do Sinal (flag `visual_sinal`) a palavra do dia abre a tela, em partículas. */

  const espera = (
    <>
      <div className="q-esqueleto" style={{ minHeight: 148 }} role="status" aria-label={t('Carregando…')} />
      <div className="q-esqueleto" style={{ minHeight: 260 }} aria-hidden />
    </>
  );
  const erro = (
    <div className="q-aviso" role="alert">
      <span className="qv-aviso-texto">
        <TriangleAlert aria-hidden />
        <span>{t('Não consegui carregar os seus cartões. A conexão pode ter caído.')}</span>
      </span>
      <button
        type="button"
        className="q-ctl"
        onClick={() => {
          setLeitura({ fase: 'carregando' });
          recarregar();
        }}
      >
        <RotateCcw aria-hidden /> {t('Tentar de novo')}
      </button>
    </div>
  );

  /* O nome do conteúdo ao lado da contagem de Palavras (`ctQuantas`, `cartoes.js:465-468`): vazio quando é
     "Tudo" de um idioma só. */
  const idiomaDaFicha = idiomaNaFicha(conteudo, contagens);
  const rotuloDoConteudo =
    conteudo.fonte.tipo === 'tudo' && !idiomaDaFicha
      ? ''
      : idiomaDaFicha
        ? t('{nome} em {idioma}', {
            nome: nomeCurtoDaFonte(conteudo.fonte),
            idioma: idiomaDaFicha.toLocaleLowerCase(),
          })
        : nomeCurtoDaFonte(conteudo.fonte);

  let painel: React.ReactNode;
  if (aba === 'palavras') {
    /* A lista de palavras (busca presa no alto, estados, filtros, a palavra aberta). Sem conta, o estado
       vazio do protótipo (`cartoes.js:497-498`). */
    painel = convidar ? (
      <CartaoDeConvite view="metrics" inline />
    ) : semConta ? (
      <div className="q-vazio">
        <span className="q-ic">
          <BookOpen aria-hidden />
        </span>
        <h2>{t('Seu caderno está vazio')}</h2>
        <p>{t('Capture uma sessão ou toque numa palavra durante a leitura para começar.')}</p>
      </div>
    ) : (
      <Suspense fallback={espera}>
        <Metrics
          embutida
          recordings={recordings}
          onChangeView={onChangeView}
          ageProfile={ageProfile}
          metrics={metrics}
          pedidoDeAdicionar={pedidoDeAdicionar}
          conteudo={conteudo}
          rotuloDoConteudo={rotuloDoConteudo}
          aoMaisDeCartoes={() => setFolha('menu')}
        />
      </Suspense>
    );
  } else if (carregando) {
    painel = espera;
  } else if (comErro) {
    painel = erro;
  } else if (dentro) {
    painel = (
      <Memoria
        resumo={resumo}
        metaDeRetencao={opcoes.retencao}
        sequencia={metrics?.streakDays ?? null}
        maiorSequencia={metrics?.maiorSequenciaPresenca ?? null}
        contagens={estudoV2 ? contagens : null}
        aoHoje={() => aoTrocarAba('hoje')}
        aoVerDificeis={() => {
          escolherConteudo({ tipo: 'dificeis' });
          aoTrocarAba('palavras');
        }}
      />
    );
  } else {
    painel = (
      <Hoje
        resumo={resumo}
        dia={dia}
        feitoHoje={feitoHoje}
        daFonte={daFonte}
        conteudo={conteudo}
        contagens={contagens}
        opcoes={opcoes}
        sequencia={metrics?.streakDays ?? null}
        aoEstudar={estudar}
        aoPraticar={praticar}
        aoMemoria={abrirMemoria}
        aoAjustes={() => setFolha('ajustes')}
        aoResto={() => setFolha('resto')}
        aoNavegar={onChangeView}
        aoTrilha={jogarComATrilha}
        aoTrazerDoAnki={escolherArquivoDoAnki}
        aoMudarIdioma={mudarIdiomaDoConteudo}
      />
    );
  }

  /* O "…" da fonte: o que ela aceita. */
  const baralhoDoMenu = menuDaFonte?.tipo === 'anki' ? (doAnki?.find((b) => b.id === menuDaFonte.id) ?? null) : null;
  const porAtivar = baralhoDoMenu
    ? Math.max(0, baralhoDoMenu.total - baralhoDoMenu.ativas - baralhoDoMenu.descartadas - baralhoDoMenu.ausentes)
    : 0;
  const tipoDaSessaoDe = (f: FonteDeConteudo) =>
    f.tipo === 'sessao' ? contagens?.sessoes.find((s) => s.id === f.id)?.tipo : null;
  const fonteDaFicha = conteudo.fonte;
  const comOpcoes = fonteDaFicha.tipo === 'sessao' || fonteDaFicha.tipo === 'anki' || fonteDaFicha.tipo === 'trilha';

  const seletor = (
    <SeletorDeConteudo
      conteudo={conteudo}
      contagens={contagens}
      aoRecarregar={recarregarContagens}
      controle={controleDoSeletor}
      aoRevisar={(f) => estudar({ fonte: f })}
      aoPraticar={(f) => praticar(nomeCurtoDaFonte(f), 'baralho', f)}
      aoJogar={(f) => onChangeView('play', f.tipo === 'sessao' ? { id: f.id } : undefined)}
      aoVerPalavras={() => aoTrocarAba('palavras')}
      aoMais={
        semConta
          ? undefined
          : (f, gatilho) => {
              /* O catálogo sai antes de a folha da fonte entrar (`ctAbrir`, `cartoes.js:171`). */
              gatilho.closest('dialog')?.close();
              abrirMenuDaFonte(f);
            }
      }
      aoCapturar={() => onChangeView('capture')}
    />
  );
  /* NO DESENHO DO SINAL (flag `visual_sinal`) a tela é outra: a barra com Hoje e Palavras, e mais nada. O que o cabeçalho de
     antes mostrava mora em "Próximos dias e gravações" (Hoje) e em "Mais opções" (Palavras); a memória, em Progresso. */
  const telaDoSinal = sinal && !dentro && (
    <>
      {aba === 'palavras' && !semConta ? (
        painel
      ) : (
        <TelaSinal
          nome="cartoes"
          data-testid="cartoes-do-sinal"
          barra={
            <Seg
              rotulo={t('Cartões')}
              valor={aba === 'palavras' ? 'palavras' : 'hoje'}
              opcoes={[
                { id: 'hoje', rotulo: t('Hoje') },
                { id: 'palavras', rotulo: t('Palavras') },
              ]}
              aoTrocar={aoTrocarAba}
            />
          }
        >
          {aba === 'palavras' || comErro ? (
            painel
          ) : carregando ? (
            <div className="st-cena-cheia" role="status" aria-label={t('Carregando…')} />
          ) : (
            <HojeSinal
              resumo={resumo}
              dia={dia}
              total={daFonte.total}
              opcoes={opcoes}
              sequencia={metrics?.streakDays ?? null}
              origem={seletor}
              dificeis={contagens?.dificeis.palavras ?? 0}
              aoEstudar={estudar}
              aoPraticar={() =>
                praticar(
                  conteudo.fonte.tipo === 'tudo' ? t('Todas as suas palavras') : t('As palavras deste conteúdo'),
                  'hoje',
                )
              }
              aoTipo={(tipo) => estudar({ tipo })}
              aoJogar={() => onChangeView('play')}
              aoCapturar={() => onChangeView('capture')}
              aoTrazerDoAnki={escolherArquivoDoAnki}
              aoTrilha={jogarComATrilha}
              aoAjustes={() => setFolha('ajustes')}
              aoResto={() => setFolha('resto')}
              aoMais={() => setFolha('menu')}
              aoMemoria={() => onChangeView('estatisticas')}
            />
          )}
        </TelaSinal>
      )}
    </>
  );
  const abas = !dentro && (
    <div className="q-abas ct-abas" role="tablist" aria-label={t('Seções de Cartões')}>
      {ABAS.map(([id, Icone]) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`ct-aba-${id}`}
          className="q-aba"
          aria-selected={id === aba}
          aria-controls="ct-painel"
          onClick={() => aoTrocarAba(id)}
        >
          <Icone aria-hidden />
          {id === 'hoje' ? t('Hoje') : t('Palavras')}
          {id === 'palavras' && resumo && <span className="n">{numero(daFonte.total)}</span>}
        </button>
      ))}
    </div>
  );
  /* No celular, Cartões e Jogos dividem o botão "Praticar" da barra: o seletor das duas telas vai no
     cabeçalho, ao lado da ficha (`ctSegPraticar`, `cartoes3.js:100-104`, navegação "d"). */
  /* As contagens das duas abas de "Praticar" (flag `estudo_palavras_v2`): as do catálogo de conteúdo, da fonte da ficha. */
  const numerosDePraticar = estudoV2 ? contagensDasAbasDePraticar(contagens, conteudo.fonte) : null;
  const cartoesOuJogos = cinco && (
    <div
      className="q-abas ct-praticar ct-so-celular"
      role="tablist"
      aria-label={t('Praticar')}
      data-testid="abas-de-praticar"
    >
      <button type="button" role="tab" className="q-aba" aria-selected>
        {t('Cartões')}
        {numerosDePraticar && <span className="n">{numero(numerosDePraticar.cartoes)}</span>}
      </button>
      <button
        type="button"
        role="tab"
        className="q-aba"
        aria-selected={false}
        onClick={() => navegarPara({ view: 'play' })}
      >
        {t('Jogos')}
        {numerosDePraticar && <span className="n">{numero(numerosDePraticar.jogos)}</span>}
      </button>
    </div>
  );

  return (
    <div
      className={telaDoSinal ? 'st-moldura' : `q-palco qv ct ${dentro ? 'ct-dentro' : ''}`.trim()}
      data-testid="cartoes"
      data-ct-aba-atual={aba}
      data-ct-hoje={dia.estado}
      data-ct-resumo="faixa"
    >
      {telaDoSinal ? null : dentro ? (
        <header className="q-cab ct-cab ct-cab-dentro">
          <button
            type="button"
            className="q-ctl q-voltar"
            aria-label={t('Voltar para Cartões')}
            onClick={() => aoTrocarAba(voltaDaMemoria.current)}
          >
            <ArrowLeft aria-hidden />
            <span>{t('Voltar')}</span>
          </button>
          <h1>{t('Memória')}</h1>
          <span className="q-espaco" />
          <button
            type="button"
            className="q-ctl"
            aria-label={t('Ajustes da memória')}
            onClick={() => setFolha('ajustes')}
          >
            <SlidersHorizontal aria-hidden />
            <span>{t('Ajustes')}</span>
          </button>
        </header>
      ) : (
        <CabecalhoComFicha
          titulo={t('Cartões')}
          classe="ct-cab"
          antesDaFicha={cartoesOuJogos}
          ficha={
            <>
              {seletor}
              {abas}
            </>
          }
        >
          <button
            type="button"
            className="q-ctl ct-so-icone"
            aria-haspopup="dialog"
            aria-label={t('Mais opções: palavra nova, trazer e levar, ajustes da memória, memória')}
            title={t('Palavra nova, trazer e levar, ajustes da memória, memória')}
            data-testid="mais-de-cartoes"
            onClick={() => setFolha('menu')}
          >
            <Ellipsis aria-hidden />
          </button>
        </CabecalhoComFicha>
      )}

      {telaDoSinal || (
        <div
          className="qv-painel ct-painel"
          role="tabpanel"
          id="ct-painel"
          aria-labelledby={dentro ? undefined : `ct-aba-${aba}`}
          aria-label={dentro ? t('Memória') : undefined}
        >
          {painel}
        </div>
      )}

      {/* O campo de arquivo do Anki é da tela: "Trazer do Anki" (Hoje) e a folha "Trazer e levar" o abrem. */}
      {!semConta && (
        <input
          ref={entradaDoAnki}
          type="file"
          hidden
          accept={ARQUIVOS_DO_ANKI}
          aria-label={t('Arquivo do baralho')}
          data-testid="anki-arquivo"
          onChange={(e) => {
            const arquivo = e.target.files?.[0];
            e.target.value = '';
            if (!arquivo) return;
            setFolha(null);
            setArquivoDoAnki(arquivo);
          }}
        />
      )}

      {folha === 'menu' && (
        <MenuDeCartoes
          opcoes={opcoes}
          fonte={
            comOpcoes && !semConta
              ? {
                  Icone: iconeDaFonte(fonteDaFicha, tipoDaSessaoDe(fonteDaFicha)),
                  nome: nomeCurtoDaFonte(fonteDaFicha),
                  detalhe:
                    fonteDaFicha.tipo === 'sessao'
                      ? t('Abrir a sessão, exportar')
                      : fonteDaFicha.tipo === 'anki'
                        ? t('Gerenciar, ativar mais notas, exportar')
                        : t('Exportar'),
                  acao: () => abrirMenuDaFonte(fonteDaFicha),
                }
              : null
          }
          aoPalavraNova={semConta ? convidar : palavraNova}
          aoTrazerELevar={semConta ? convidar : () => setFolha('trazer')}
          aoAjustes={() => setFolha('ajustes')}
          aoMemoria={abrirMemoria}
          unicos={v2}
          aoAtalhos={v2 ? () => setAtalhosAbertos(true) : undefined}
          aoExportar={semConta ? convidar : !resumo?.total ? undefined : () => void levar()}
          desativados={estudoV2 && !semConta ? { quantos: desativadosDoAnki, acao: () => void gerenciarAnki() } : null}
          aoFechar={() => setFolha((f) => (f === 'menu' ? null : f))}
        />
      )}
      {folha === 'trazer' && (
        <TrazerELevar
          total={resumo?.total ?? null}
          entrada={entradaDoAnki}
          aoPalavraNova={palavraNova}
          aoColar={() => setFolha('colar')}
          aoExportar={() => void levar()}
          aoFechar={() => setFolha((f) => (f === 'trazer' ? null : f))}
        />
      )}
      {folha === 'colar' && (
        <ColarUmaLista
          aoContinuar={(arquivo) => {
            setFolha(null);
            setArquivoDoAnki(arquivo);
          }}
          aoFechar={() => setFolha((f) => (f === 'colar' ? null : f))}
        />
      )}
      {folha === 'ajustes' && (
        <AjustesDaMemoria
          valores={opcoes}
          padrao={OPCOES_PADRAO}
          temVoz={haVozPara(idioma)}
          aoTrocar={trocarOpcoes}
          aoFechar={() => setFolha((f) => (f === 'ajustes' ? null : f))}
        />
      )}
      {v2 && atalhosAbertos && (
        <Suspense fallback={null}>
          <AtalhosDaRevisao
            doisBotoes={opcoes.botoes === 2}
            temMinhaVoz={false}
            daTela={[
              [t('Esta lista'), ['?']],
              [t('Buscar palavras e telas'), ['Ctrl K']],
            ]}
            aoFechar={() => setAtalhosAbertos(false)}
          />
        </Suspense>
      )}
      {folha === 'resto' && resumo && (
        <FolhaDoResto
          opcoes={opcoes}
          vencem={dia.vencem}
          /* A previsão do resumo é a da conta inteira: só vale como "a semana" com "Tudo" de um idioma só. */
          previsao={conteudo.fonte.tipo === 'tudo' && !contagens?.idioma ? resumo.previsao : null}
          inicioDoDia={resumo.inicioDoDia}
          aoTrocar={trocarOpcoes}
          aoEspalhar={v2 ? espalharAPilha : undefined}
          aoFechar={() => setFolha((f) => (f === 'resto' ? null : f))}
        />
      )}
      {menuDaFonte && (
        <MenuDaFonte
          Icone={iconeDaFonte(menuDaFonte, tipoDaSessaoDe(menuDaFonte))}
          nome={nomeCurtoDaFonte(menuDaFonte)}
          aoAbrirASessao={
            menuDaFonte.tipo === 'sessao' && recordings.some((r) => r.id === menuDaFonte.id)
              ? () => onChangeView('analysis', { id: menuDaFonte.id })
              : undefined
          }
          ativar={
            menuDaFonte.tipo === 'anki' && baralhoDoMenu
              ? {
                  quantas: Math.min(20, porAtivar),
                  ativas: baralhoDoMenu.ativas,
                  total: baralhoDoMenu.total,
                  acao: () => void ativarMais(menuDaFonte.id, baralhoDoMenu.nome, Math.min(20, porAtivar)),
                }
              : null
          }
          aoGerenciar={menuDaFonte.tipo === 'anki' ? () => void gerenciarAnki() : undefined}
          aoExportar={() => void levar(menuDaFonte)}
          aoFechar={() => setMenuDaFonte(null)}
        />
      )}
      {arquivoDoAnki && (
        <FluxoDoAnki
          arquivo={arquivoDoAnki}
          idioma={idioma}
          idiomaNativo={idiomaNativo}
          aoMudou={recarregar}
          aoTrouxe={async (fonte) => {
            const k = await recarregarContagens();
            /* Só há o que escolher se o baralho tem cartão (o catálogo só lista fonte com cartão). */
            if (k && !k.anki.some((b) => b.id === fonte.id)) return false;
            escolherConteudo(fonte, k?.idioma ?? '');
            return true;
          }}
          aoVerNoCatalogo={() => controleDoSeletor.current?.abrir()}
          aoFechar={() => setArquivoDoAnki(null)}
        />
      )}
      {levando && (
        <Suspense fallback={null}>
          <ExportarVocabulario
            cartoes={levando.cartoes}
            metrics={metrics ?? null}
            idioma={idioma}
            filtro={null}
            aoFechar={() => setLevando(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
