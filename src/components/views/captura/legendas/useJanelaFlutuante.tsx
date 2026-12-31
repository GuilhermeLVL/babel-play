import { lazy, type ReactNode, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  ALTURA_QUE_SAI_DA_COMPACTA,
  type ContextoDaCaptura,
  type Formato,
  formatoSugerido,
  rotuloDaEscuta,
  tamanhoDeAbertura,
  tamanhoParaAbrir,
} from '../../../../core/legendas/janelaFlutuante';
import { ABERTURA_DO_ESTUDO } from '../../../../core/legendas/legendaEstudo';
import type { Etiquetador } from '../../../../lib/etiquetas/indiceDeEtiquetas';
import { t } from '../../../../lib/i18n';
import { limparHistorico, registrarNoHistorico } from '../../../../lib/legendas/historicoDaSessao';
import {
  abrirJanelaDocumento,
  type CaminhoDaJanela,
  caminhoDaJanela,
  guardarTamanho,
  lerTamanhos,
  redimensionarJanela,
} from '../../../../lib/legendas/janelaDoNavegador';
import { criarLegendaEmVideo, type LegendaEmVideo as Controlador } from '../../../../lib/legendas/legendaEmVideo';
import ComAvatarNoPip from '../../../avatar/ComAvatarNoPip';
import DocumentPiP from '../../../DocumentPiP';
import { toast } from '../../../Toast';
import AbaDoAssistente from '../assistente/AbaDoAssistente';
import type { AssistenteAoVivo } from '../assistente/useAssistenteAoVivo';
import LegendasFlutuantes, { type AbaDaJanela } from '../LegendasFlutuantes';
import type { ConfigDaMinhaVez } from '../minhaVez/MinhaVez';
import LegendaEmVideo from './LegendaEmVideo';
import LegendaFlutuanteDoPrototipo from './LegendaFlutuanteDoPrototipo';
import type { LegendaAoVivo } from './LinhaDaLegenda';

/* A LEGENDA V2 ("Modo estudo", flag `legenda_flutuante_v2`): o código só baixa com a flag ligada. */
const carregarLegendaEstudo = () => import('./LegendaEstudo');
const LegendaEstudo = lazy(carregarLegendaEstudo);
/* A JANELA COM A CARA DO TEMA (flag `cena_viva`): no lugar da v2 no computador; no celular e no Quest segue a v2. */
const carregarLegendaViva = () => import('./LegendaViva');
const LegendaViva = lazy(carregarLegendaViva);
const LegendaVivaNoApp = lazy(() => carregarLegendaViva().then((m) => ({ default: m.LegendaVivaNoApp })));
const LegendaEstudoNoApp = lazy(() => carregarLegendaEstudo().then((m) => ({ default: m.LegendaEstudoNoApp })));

/** A janela é estreita (tablet em pé, janela pequena)? Abaixo de 720 px a captura não tem o botão de hoje. */
const ESTREITA = '(max-width: 719.98px)';
function useEstreita(ligado: boolean): boolean {
  const ler = () => ligado && typeof window !== 'undefined' && !!window.matchMedia?.(ESTREITA).matches;
  const [estreita, setEstreita] = useState(ler);
  useEffect(() => {
    if (!ligado || typeof window === 'undefined' || !window.matchMedia) {
      setEstreita(false);
      return;
    }
    const mq = window.matchMedia(ESTREITA);
    const aoMudar = () => setEstreita(mq.matches);
    aoMudar();
    mq.addEventListener?.('change', aoMudar);
    return () => mq.removeEventListener?.('change', aoMudar);
  }, [ligado]);
  return estreita;
}

const SEM_PAUSA: { pausado: boolean; pelaJanela: boolean } = { pausado: false, pelaJanela: false };

/** O que a instância do assistente precisa saber da janela: se está aberta, pausada e se é só leitura (PiP de vídeo). */
export interface VistaDaJanela {
  aberta: boolean;
  pausado: boolean;
  soLeitura: boolean;
}
export const JANELA_FECHADA: VistaDaJanela = Object.freeze({ aberta: false, pausado: false, soLeitura: false });

/** Depois de redimensionar, espera a pessoa soltar a borda antes de guardar o tamanho. */
const GUARDAR_TAMANHO_MS = 500;

/** O atalho que abre e fecha a legenda flutuante (Alt+L; no Mac, Option+L). */
export function eAtalhoDaLegenda(e: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey' | 'code'>): boolean {
  return e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyL';
}

/** O que o botão diz ANTES de tentar: qual janela este navegador vai dar. */
export function dicaDoCaminho(caminho: CaminhoDaJanela): string {
  if (caminho === 'documento') return t('Abre uma janela que fica por cima de tudo (Alt+L)');
  if (caminho === 'video') return t('Abre a legenda numa janelinha por cima de tudo, só para ler (Alt+L)');
  return t('Neste navegador a legenda flutua só dentro desta tela (Alt+L)');
}

interface Opcoes {
  /** Sem a legenda flutuante (headset): o atalho e a preparação do vídeo ficam desligados. */
  ativo: boolean;
  /** No celular a legenda fica no painel da página (`caminhoDaJanela`). */
  celular?: boolean;
  /** A captura está rodando: é quando o vídeo do PiP do Safari fica pronto (antes do clique). */
  gravando?: boolean;
  /** O pico do nível do áudio capturado (0..1), para o estado vazio da janela mostrar o som chegando. */
  nivelRef?: { current: number };
  falas: LegendaAoVivo[];
  /** Lido na hora de abrir: é dele que sai o formato sugerido. */
  contexto: () => ContextoDaCaptura;
  aprendidas?: ReadonlySet<string>;
  /** As ETIQUETAS DE PALAVRAS (as mesmas da legenda da página). */
  etiquetador?: Etiquetador | null;
  aoRevelarTraducao?: (id: string) => void;
  aoConsultarPalavra?: (palavra: string, frase: string, lang?: string) => Promise<{ traducao: string }>;
  aoOuvir?: (texto: string, lang: string | undefined, lenta: boolean) => void;
  aoSalvarPalavra?: (item: { palavra: string; frase?: string; lang?: string; traducao?: string }) => Promise<string>;
  idiomaDaTraducao?: (lang: string | undefined) => string | undefined;
  /**
   * A LEGENDA V2, "Modo estudo" (flag `legenda_flutuante_v2`). Ligada: a janela é a `LegendaEstudo`, e onde não há Document
   * PiP (celular, Quest, tablet abaixo de 720 px, navegador sem PiP) o MESMO desenho vive dentro do app. Desligada: tudo como
   * hoje.
   */
  v2?: boolean;
  /** A JANELA COM A CARA DO TEMA (flag `cena_viva`), com o que ela precisa saber do par e das vozes. Pede `v2`. */
  viva?: { config: ConfigDaMinhaVez; vozesSeparadas: boolean };
  /** No headset (Quest). Só conta com `v2`: lá a legenda fica dentro do app. */
  quest?: boolean;
  /**
   * O ASSISTENTE AO VIVO (Fase C3): a instância é da CAPTURA (`LiveCapture`), dividida com a página — uma chamada por
   * linha, um glossário. A janela só desenha a vista dela (`assistente.janela`). Ausente = sem assistente.
   */
  assistente?: AssistenteAoVivo;
  /** A janela abriu, fechou, pausou: a instância do assistente acompanha (ela decide quando chamar). */
  aoMudarVistaDoAssistente?: (vista: VistaDaJanela) => void;
}

/**
 * A LEGENDA FLUTUANTE, DE PONTA A PONTA — um botão só, um atalho, e a melhor janela que o navegador dá:
 * Document PiP (Chrome/Edge), PiP de vídeo (Safari) ou o painel dentro da página (o resto). Ver
 * `lib/legendas/janelaDoNavegador`.
 *
 * `abrir` tem de ser chamado DENTRO do gesto (clique, tecla): o pedido da janela é a primeira coisa
 * que acontece. O formato sugerido decide o tamanho de abertura; trocar de formato na janela
 * redimensiona (é um clique, então pode), e o último tamanho de cada formato fica guardado.
 */
export function useJanelaFlutuante(o: Opcoes) {
  const [caminhoDoNavegador] = useState<CaminhoDaJanela>(() => caminhoDaJanela(globalThis, { celular: o.celular }));
  const v2 = !!o.v2;
  const estreita = useEstreita(v2);
  /* Com a v2, Quest e janela estreita ficam dentro do app (o mesmo desenho); sem ela, o caminho de hoje. */
  const [ativo, setAtivo] = useState<CaminhoDaJanela | null>(null);
  const caminhoVivo: CaminhoDaJanela = v2 && (o.quest || estreita) ? 'painel' : caminhoDoNavegador;
  /* Aberta, a v2 fica no caminho em que abriu: estreitar a janela do app com a PiP aberta não a desmonta sem aviso. */
  const caminho: CaminhoDaJanela = v2 && ativo ? ativo : caminhoVivo;
  /* Com a flag, o código da v2 baixa logo (a janela abre sem esperar a rede no gesto). */
  const comViva = v2 && !!o.viva;
  useEffect(() => {
    if (v2) void (comViva ? carregarLegendaViva() : carregarLegendaEstudo()).catch(() => undefined);
  }, [v2, comViva]);
  /* O HISTÓRICO DA SESSÃO (v2): cada fala que fecha entra; a captura COMEÇAR ou TERMINAR e sair da tela da captura apagam
     (é da sessão, e só no aparelho). Fora da captura, nada entra; as falas que já estavam na tela quando a captura começou
     (a sessão RETOMADA mantém as anteriores) também não: o histórico é desta captura. A limpeza roda ANTES do registro. */
  const gravavaAntes = useRef(!!o.gravando);
  const jaEstavam = useRef<ReadonlySet<string>>(new Set(o.falas.map((f) => f.id)));
  useEffect(() => {
    if (!v2 || !!o.gravando === gravavaAntes.current) return;
    gravavaAntes.current = !!o.gravando;
    jaEstavam.current = new Set(opcoes.current.falas.map((f) => f.id));
    limparHistorico();
  }, [v2, o.gravando]);
  useEffect(() => {
    if (v2 && o.gravando) registrarNoHistorico(o.falas.filter((f) => !jaEstavam.current.has(f.id)));
  }, [v2, o.gravando, o.falas]);
  useEffect(() => {
    if (!v2) return;
    return () => limparHistorico();
  }, [v2]);
  const [janela, setJanela] = useState<Window | null>(null);
  const [formato, setFormato] = useState<Formato>('legenda');
  const formatoRef = useRef(formato);
  formatoRef.current = formato;
  const [pausaDoVideo, setPausaDoVideo] = useState(SEM_PAUSA);
  /** O pedido em curso. Fechar (ou sair da tela) troca o número: a resposta atrasada é descartada. */
  const pedidoRef = useRef(0);
  const controlador = useRef<Controlador | null>(null);
  /** A janela abriu BAIXA (sem fala ainda) e espera crescer: enquanto isso o tamanho dela não vira "o da pessoa". */
  const compactaRef = useRef(false);
  const opcoes = useRef(o);
  opcoes.current = o;

  /* O controlador do PiP de vídeo vive com a tela; o vídeo fica pronto ENQUANTO A CAPTURA RODA, antes
     do clique: no Safari, esperar os metadados depois do toque perde o gesto. */
  useEffect(() => {
    if (!o.ativo || caminho !== 'video') return;
    const c = criarLegendaEmVideo();
    controlador.current = c;
    return () => {
      c.destruir();
      controlador.current = null;
    };
  }, [o.ativo, caminho]);
  useEffect(() => {
    if (o.gravando) controlador.current?.preparar();
  }, [o.gravando, o.ativo, caminho]);

  /* Saiu da tela com um pedido no ar: a resposta que chegar depois fecha a janela que abriu. */
  useEffect(
    () => () => {
      pedidoRef.current++;
    },
    [],
  );

  const fechar = useCallback(() => {
    pedidoRef.current++;
    setJanela(null);
    void controlador.current?.fechar();
    compactaRef.current = false;
    setPausaDoVideo(SEM_PAUSA);
    setAtivo(null);
  }, []);

  /** Sem janela por cima de tudo: o painel dentro da página, dizendo por quê. */
  const cairNoPainel = useCallback((motivo: string) => {
    setAtivo('painel');
    toast.info(motivo);
  }, []);

  const salvarUltimaFrase = useCallback(() => {
    const { falas, aoSalvarPalavra } = opcoes.current;
    const ultima = [...falas].reverse().find((f) => !f.parcial && f.original.trim());
    if (!ultima || !aoSalvarPalavra) return;
    /* O fichamento já avisa na página o que aconteceu (entrou, repetida, recusada). */
    aoSalvarPalavra({ palavra: ultima.original, lang: ultima.lang, traducao: ultima.traducao || undefined }).catch(() =>
      toast.info(t('Não deu para salvar agora.')),
    );
  }, []);

  /**
   * Abre a melhor janela. `silencioso`: sem o aviso de "abertas" (a abertura automática). `aoFalhar`:
   * em vez de cair no painel quando o navegador recusa, chama isto (quem abriu oferece o botão).
   */
  const abrir = useCallback(
    ({ silencioso = false, aoFalhar }: { silencioso?: boolean; aoFalhar?: () => void } = {}) => {
      const id = ++pedidoRef.current;
      const valendo = () => pedidoRef.current === id;
      const f = formatoSugerido(opcoes.current.contexto());
      if (caminho === 'documento' && opcoes.current.v2) {
        /* A v2 abre no tamanho dela (o último que a pessoa deixou, ou o M) e já com a lista, mesmo sem fala. */
        compactaRef.current = false;
        const pedido = abrirJanelaDocumento(lerTamanhos().estudo ?? ABERTURA_DO_ESTUDO);
        setFormato('estudo');
        setAtivo('documento');
        pedido.then(
          (win) => {
            if (!valendo()) return win.close();
            setJanela(win);
            if (!silencioso) toast.info(t('Legendas flutuantes abertas: a janelinha fica por cima de tudo'));
          },
          () => {
            if (!valendo()) return;
            if (aoFalhar) {
              setAtivo(null);
              return aoFalhar();
            }
            cairNoPainel(t('A janela por cima de tudo não abriu. A legenda ficou flutuando nesta tela.'));
          },
        );
        return;
      }
      if (caminho === 'documento') {
        /* PRIMEIRO o pedido (ainda dentro do gesto); o estado vem depois. */
        const semFalas = !opcoes.current.falas.some((x) => x.original.trim());
        compactaRef.current = semFalas;
        const pedido = abrirJanelaDocumento(tamanhoDeAbertura(f, lerTamanhos(), semFalas));
        setFormato(f);
        setAtivo('documento');
        pedido.then(
          (win) => {
            /* Fechada (ou saiu da tela) enquanto o navegador abria: esta janela não fica. */
            if (!valendo()) return win.close();
            setJanela(win);
            if (!silencioso) toast.info(t('Legendas flutuantes abertas: a janelinha fica por cima de tudo'));
          },
          () => {
            if (!valendo()) return;
            if (aoFalhar) {
              setAtivo(null);
              return aoFalhar();
            }
            cairNoPainel(t('A janela por cima de tudo não abriu. A legenda ficou flutuando nesta tela.'));
          },
        );
        return;
      }
      const c = controlador.current;
      if (caminho === 'video' && c) {
        /* O PiP de vídeo não tem o formato Estudo (não dá para tocar nas palavras). */
        const doVideo: Formato = f === 'estudo' ? 'legenda' : f;
        setFormato(doVideo);
        setPausaDoVideo(SEM_PAUSA);
        const pedido = c.abrir({
          aoPausar: (pausado, pelaJanela) => setPausaDoVideo({ pausado, pelaJanela }),
          aoSalvar: salvarUltimaFrase,
          aoSair: () => {
            if (!valendo()) return;
            setPausaDoVideo(SEM_PAUSA);
            setAtivo(null);
          },
        });
        setAtivo('video');
        pedido.then(
          () => {
            if (!valendo()) return void c.fechar();
            if (!silencioso)
              toast.info(t('Legendas por cima de tudo, só para ler. Para pausar, use o botão da própria janelinha.'));
          },
          () => {
            if (!valendo()) return;
            if (aoFalhar) {
              setAtivo(null);
              return aoFalhar();
            }
            cairNoPainel(t('A janelinha por cima de tudo não abriu. A legenda ficou flutuando nesta tela.'));
          },
        );
        return;
      }
      setAtivo('painel');
      if (!silencioso)
        toast.info(
          t('Legendas flutuantes abertas nesta tela: este navegador não deixa a janela ficar por cima de outros apps.'),
        );
    },
    [caminho, cairNoPainel, salvarUltimaFrase],
  );

  const aberta = ativo !== null;
  const alternar = useCallback(() => {
    if (aberta) {
      fechar();
      toast.info(t('Legendas flutuantes fechadas'));
    } else abrir();
  }, [aberta, abrir, fechar]);

  /* Alt+L, na página e dentro da janela. */
  const alternarRef = useRef(alternar);
  alternarRef.current = alternar;
  useEffect(() => {
    if (!o.ativo) return;
    const ouvinte = (e: KeyboardEvent) => {
      if (!eAtalhoDaLegenda(e) || e.repeat) return;
      e.preventDefault();
      alternarRef.current();
    };
    window.addEventListener('keydown', ouvinte);
    janela?.document.addEventListener('keydown', ouvinte);
    return () => {
      window.removeEventListener('keydown', ouvinte);
      janela?.document.removeEventListener('keydown', ouvinte);
    };
  }, [o.ativo, janela]);

  /* Guarda o tamanho que a pessoa deixou, por formato. */
  useEffect(() => {
    if (!janela) return;
    let relogio = 0;
    const aoRedimensionar = () => {
      window.clearTimeout(relogio);
      relogio = window.setTimeout(() => {
        /* Aberta baixa, sem fala: esse tamanho é da espera, não uma escolha. Cresceu (a pessoa ou nós): vale de novo. */
        if (compactaRef.current) {
          if (janela.innerHeight <= ALTURA_QUE_SAI_DA_COMPACTA) return;
          compactaRef.current = false;
        }
        guardarTamanho(formatoRef.current, { largura: janela.innerWidth, altura: janela.innerHeight });
      }, GUARDAR_TAMANHO_MS);
    };
    janela.addEventListener('resize', aoRedimensionar);
    return () => {
      window.clearTimeout(relogio);
      janela.removeEventListener('resize', aoRedimensionar);
    };
  }, [janela]);

  /* A PRIMEIRA FALA: a janela que abriu baixa cresce até o tamanho do formato. `resizeTo` exige gesto: tenta já (alguns
     navegadores deixam) e, se ficou baixa, o primeiro toque ou tecla dentro da janela termina o serviço. */
  const temFala = o.falas.some((f) => f.original.trim());
  useEffect(() => {
    if (!janela || !temFala || !compactaRef.current) return;
    const crescer = () => {
      if (!compactaRef.current) return;
      redimensionarJanela(janela, tamanhoParaAbrir(formatoRef.current, lerTamanhos()));
    };
    crescer();
    const doc = janela.document;
    doc.addEventListener('pointerdown', crescer);
    doc.addEventListener('keydown', crescer);
    return () => {
      doc.removeEventListener('pointerdown', crescer);
      doc.removeEventListener('keydown', crescer);
    };
  }, [janela, temFala]);

  /* ── O ASSISTENTE AO VIVO (Fase C2/C3): na Document PiP inteiro; no PiP de vídeo, só a glosa desenhada. A instância
     é da captura: aqui só se conta a ela como a janela está, e se desenha a vista da janela. ── */
  const [pausaDaJanela, setPausaDaJanela] = useState(false);
  const vistaAberta = o.ativo && ((ativo === 'documento' && !!janela) || ativo === 'video');
  const vistaPausada = ativo === 'video' ? pausaDoVideo.pausado : pausaDaJanela;
  const soLeitura = caminho === 'video';
  const aoMudarVista = useRef(o.aoMudarVistaDoAssistente);
  aoMudarVista.current = o.aoMudarVistaDoAssistente;
  useEffect(() => {
    aoMudarVista.current?.({ aberta: vistaAberta, pausado: vistaPausada, soLeitura });
  }, [vistaAberta, vistaPausada, soLeitura]);
  const assistente = o.assistente;
  const doAssistente = assistente?.janela;
  const recursosDoAssistente = assistente?.recursos;
  const glossario = assistente?.glossario;
  const paradoPorCota = assistente?.paradoPorCota ?? null;
  const abasDoAssistente: AbaDaJanela[] | undefined = useMemo(
    () =>
      doAssistente && recursosDoAssistente?.algum && glossario
        ? [
            {
              id: 'assistente',
              rotulo: t('Assistente'),
              conteudo: (
                <AbaDoAssistente
                  itens={glossario}
                  recursos={recursosDoAssistente}
                  paradoPorCota={paradoPorCota}
                  aoSalvar={o.aoSalvarPalavra}
                  aoComoRespondo={() => doAssistente.pedirComoRespondo()}
                  aviso={doAssistente.avisoDoIdioma}
                />
              ),
            },
          ]
        : undefined,
    [recursosDoAssistente, glossario, paradoPorCota, o.aoSalvarPalavra, doAssistente],
  );

  const trocarFormato = useCallback(
    (f: Formato) => {
      setFormato(f);
      formatoRef.current = f;
      compactaRef.current = false;
      if (janela) redimensionarJanela(janela, tamanhoParaAbrir(f, lerTamanhos()));
    },
    [janela],
  );

  const escuta = useMemo(
    () => ({ rotulo: t(rotuloDaEscuta(o.contexto())), gravando: !!o.gravando, nivelRef: o.nivelRef }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `contexto` é lido na hora (muda sem render); o rótulo acompanha a gravação
    [o.gravando, o.nivelRef],
  );

  /* "Voltar ao Frasy" da janela por cima de tudo: o foco volta à aba do app (o Chrome pode ignorar sem gesto: [R]). */
  const voltarAoApp = useCallback(() => {
    try {
      window.focus();
    } catch {
      /* o navegador não deixou: a pessoa usa o botão da própria janela */
    }
  }, []);

  const tituloDaJanela = `${t('Legendas flutuantes')} · Frasy`;
  const elemento: ReactNode = o.ativo ? (
    <>
      {caminho === 'documento' && v2 && (
        <DocumentPiP janela={janela} aoFechar={fechar} backgroundColor="var(--canvas)" titulo={tituloDaJanela}>
          <ComAvatarNoPip janela={janela}>
            <Suspense fallback={null}>
              {o.viva ? (
                <LegendaViva
                  encaixe="janela"
                  falas={o.falas}
                  {...o.viva}
                  aoConsultarPalavra={o.aoConsultarPalavra}
                  aoOuvir={o.aoOuvir}
                  aoSalvarPalavra={o.aoSalvarPalavra}
                  aoFechar={fechar}
                  aoMudarPausa={setPausaDaJanela}
                  escuta={escuta}
                  aoVoltarAoApp={voltarAoApp}
                />
              ) : (
                <LegendaEstudo
                  encaixe="janela"
                  falas={o.falas}
                  etiquetador={o.etiquetador}
                  aoConsultarPalavra={o.aoConsultarPalavra}
                  aoOuvir={o.aoOuvir}
                  aoSalvarPalavra={o.aoSalvarPalavra}
                  aoFechar={fechar}
                  aoMudarPausa={setPausaDaJanela}
                  escuta={escuta}
                  aoVoltarAoApp={voltarAoApp}
                />
              )}
            </Suspense>
          </ComAvatarNoPip>
        </DocumentPiP>
      )}
      {caminho === 'documento' && !v2 && (
        <DocumentPiP janela={janela} aoFechar={fechar} backgroundColor="#141210" titulo={tituloDaJanela}>
          <ComAvatarNoPip janela={janela}>
            <LegendasFlutuantes
              naJanela
              formatoInicial={formato}
              aoTrocarFormato={trocarFormato}
              falas={o.falas}
              aprendidas={o.aprendidas}
              etiquetador={o.etiquetador}
              aoRevelarTraducao={o.aoRevelarTraducao}
              aoConsultarPalavra={o.aoConsultarPalavra}
              aoOuvir={o.aoOuvir}
              aoSalvarPalavra={o.aoSalvarPalavra}
              aoFechar={fechar}
              abasExtras={abasDoAssistente}
              abaInicial={assistente?.ajustes.abrirNaAba ? 'assistente' : undefined}
              assistente={doAssistente}
              aoMudarPausa={setPausaDaJanela}
              escuta={escuta}
            />
          </ComAvatarNoPip>
        </DocumentPiP>
      )}
      {caminho === 'video' && (
        <LegendaEmVideo
          aberta={ativo === 'video'}
          controlador={controlador.current}
          falas={o.falas}
          formato={formato}
          pausado={pausaDoVideo.pausado}
          seloDePausa={pausaDoVideo.pausado && !pausaDoVideo.pelaJanela}
          glosas={assistente?.glosasDoVideo}
          viva={o.viva}
        />
      )}
      {/* O último recurso: a janelinha do protótipo, que se arrasta e se joga dentro da página. Com a v2, o MESMO
          desenho da janela, dentro do app. */}
      {v2 ? (
        ativo === 'painel' && (
          <Suspense fallback={null}>
            {o.viva && !(o.celular || o.quest || estreita) ? (
              <LegendaVivaNoApp
                {...o.viva}
                falas={o.falas}
                aoConsultarPalavra={o.aoConsultarPalavra}
                aoOuvir={o.aoOuvir}
                aoSalvarPalavra={o.aoSalvarPalavra}
                aoFechar={fechar}
                aoMudarPausa={setPausaDaJanela}
                escuta={escuta}
              />
            ) : (
              <LegendaEstudoNoApp
                celular={!!o.celular || !!o.quest || estreita}
                falas={o.falas}
                etiquetador={o.etiquetador}
                aoConsultarPalavra={o.aoConsultarPalavra}
                aoOuvir={o.aoOuvir}
                aoSalvarPalavra={o.aoSalvarPalavra}
                aoFechar={fechar}
                escuta={escuta}
              />
            )}
          </Suspense>
        )
      ) : (
        <LegendaFlutuanteDoPrototipo
          aberta={ativo === 'painel'}
          falas={o.falas}
          idiomaDaTraducao={o.idiomaDaTraducao}
          escuta={escuta}
          aoFechar={fechar}
        />
      )}
    </>
  ) : null;

  return { aberta, caminho, ativo, abrir, fechar, alternar, elemento, dica: dicaDoCaminho(caminho) };
}
