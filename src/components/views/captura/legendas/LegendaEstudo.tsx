import '../../../../styles/legendaEstudo.css';
import '../../../../styles/sinalFlutuante.css';

import { MARCADOR } from '@core/moderacao/legendaSegura';
import {
  AArrowDown,
  AArrowUp,
  ArrowDown,
  BookmarkCheck,
  BookMarked,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Ellipsis,
  ExternalLink,
  History,
  Pause,
  Play,
  Volume2,
  X,
} from 'lucide-react';
import {
  type CSSProperties,
  type KeyboardEvent as KeyboardEventDoReact,
  memo,
  type MouseEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { NIVEL_DE_SOM, type Tamanho } from '../../../../core/legendas/janelaFlutuante';
import {
  chaveDaPalavraDaSessao,
  controlesDoTopo,
  ESCALA,
  estaNoFim,
  falasNaLista,
  FUNDO,
  juntarPalavraDaSessao,
  letraDaFaixa,
  letraDoEstudo,
  linhasDaFaixa,
  type MarcaDaPalavra,
  marcaDaPalavra,
  marcasNaLegenda,
  modoDaJanela,
  MOSTRAR,
  type OQueMostrar,
  type PalavraDaSessao,
  palavrasEmColuna,
  proximaEscala,
  segundosSemSom,
  tamanhoDoModo,
  type TemaDaLegenda,
  TEMAS,
} from '../../../../core/legendas/legendaEstudo';
import { FLAG_VISUAL_SINAL } from '../../../../core/planos';
import { useFalasComParcialVivo } from '../../../../lib/captura/parcialVivo';
import { palavrasDoPedaco } from '../../../../lib/captura/trechosTocaveis';
import type { Etiquetador } from '../../../../lib/etiquetas/indiceDeEtiquetas';
import { useFlag } from '../../../../lib/flags';
import { t, tp } from '../../../../lib/i18n';
import { direcaoDoTexto } from '../../../../lib/languages';
import { useHistoricoDaSessao } from '../../../../lib/legendas/historicoDaSessao';
import { redimensionarJanela } from '../../../../lib/legendas/janelaDoNavegador';
import {
  gravarPreferenciasDaLegendaEstudo,
  lerPreferenciasDaLegendaEstudo,
  type PreferenciasDaLegendaEstudo,
} from '../../../../lib/legendas/preferenciasDaLegendaEstudo';
import { FiguraDaFala } from '../../../sinal/FigurasDaFrase';
import EstadoVazio, { type EscutaDaJanela } from './EstadoVazio';
import FaixaDaLegenda, { type ControleDaFaixa, type FalaDaFaixa, type NavegacaoDaFaixa } from './FaixaDaLegenda';
import HistoricoDaLegenda, { type FalaNoHistorico } from './HistoricoDaLegenda';
import type { LegendaAoVivo } from './LinhaDaLegenda';
import { TextoComOcultas } from './TextoComOcultas';

/** Sem resposta da glosa nisto (MT fora, rede lenta), a palavra diz "sem tradução" em vez de esperar para sempre. */
const PACIENCIA_MS = 8000;
/** Uma rolagem até este tempo depois de um gesto (roda, dedo, barra, tecla) é da pessoa. */
const INTENCAO_MS = 1500;
/** Na faixa, a pílula dos controles some depois disto sem o mouse se mexer (e volta ao mexer, ou com o foco nela). */
const PILULA_MS = 2600;
/** O espaço que a faixa pede para mostrar o histórico, o menu ou a ajuda (e devolve ao fechar). */
const ESPACO_DA_SOBREPOSICAO: Tamanho = { largura: 440, altura: 360 };

/** A palavra de um pedaço do texto, sem a pontuação colada ("today?" → "today"). */
function limparPalavra(pedaco: string): string {
  return pedaco.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

type MarcaDe = (palavra: string, lang: string) => MarcaDaPalavra | undefined;

/**
 * O TEXTO DE UMA FALA EM PALAVRAS TOCÁVEIS, sem recriar nada que não mudou: cada pedaço mantém a POSIÇÃO dele na lista (o
 * React reconcilia pelo índice), então a fala que cresce só ACRESCENTA spans, a palavra corrigida troca só o próprio texto e
 * a cauda provisória troca só de classe (`le-prov`). É o que impede o "pisca" do parcial. A marca da força (`data-marca`,
 * e `data-forca` com a flag `forca_na_legenda`) só vale para o que já foi confirmado. O `•••` da legenda segura nunca é
 * palavra: não se toca nem se salva.
 */
const PalavrasDaFala = memo(function PalavrasDaFala({
  texto,
  confirmados,
  lang,
  marcaDe,
  forcaDe,
  foco,
}: {
  texto: string;
  /** Quantos caracteres do começo já estão confirmados (o resto é a cauda provisória). */
  confirmados: number;
  lang: string;
  marcaDe: MarcaDe;
  forcaDe?: (palavra: string, lang: string) => number | undefined;
  foco: string;
}) {
  const pedacos = texto.split(/(\s+)/).flatMap((p) => palavrasDoPedaco(p, lang));
  let pos = 0;
  return (
    <>
      {pedacos.map((p, i) => {
        const ini = pos;
        pos += p.length;
        if (!p.trim()) return p;
        if (p.includes(MARCADOR)) return <TextoComOcultas key={i} texto={p} />;
        const palavra = limparPalavra(p);
        if (!palavra) return p;
        const provisoria = ini >= confirmados;
        const marca = provisoria ? undefined : marcaDe(palavra, lang);
        const forca = provisoria ? undefined : forcaDe?.(palavra, lang);
        const chave = chaveDaPalavraDaSessao(palavra);
        const classes = [provisoria ? 'le-prov' : '', foco && chave === foco ? 'le-foco' : '']
          .filter(Boolean)
          .join(' ');
        return (
          <span
            key={i}
            data-palavra={palavra}
            data-marca={marca}
            data-forca={forca}
            data-provisorio={provisoria ? '' : undefined}
            className={classes || undefined}
          >
            {p}
          </span>
        );
      })}
    </>
  );
});

/** Quantos caracteres do começo da fala estão confirmados. Sem parcial vivo (ou já final), todos. */
function confirmadosDa(f: LegendaAoVivo): number {
  if (!f.parcial || !f.confirmado || !f.original.startsWith(f.confirmado)) return f.original.length;
  return f.confirmado.length;
}

/**
 * HÁ QUANTO TEMPO SEM SOM (em s, de 10 em 10, a partir de 30 s), enquanto há falas na tela. Antes da primeira fala quem lê o
 * nível é o estado vazio (o nível é um pico que o leitor zera: dois leitores ao mesmo tempo brigariam).
 */
function useSemSom(escuta: EscutaDaJanela | undefined, ativo: boolean, dono: () => Window): number | null {
  const [segundos, setSegundos] = useState<number | null>(null);
  const gravando = escuta?.gravando ?? false;
  const nivelRef = escuta?.nivelRef;
  useEffect(() => {
    setSegundos(null);
    if (!ativo || !gravando || !nivelRef) return;
    const win = dono();
    let ultimoSom = Date.now();
    const id = win.setInterval(() => {
      const bruto = nivelRef.current;
      nivelRef.current = 0;
      if (bruto >= NIVEL_DE_SOM) ultimoSom = Date.now();
      const s = segundosSemSom(Date.now() - ultimoSom);
      setSegundos((x) => (x === s ? x : s));
    }, 1000);
    return () => win.clearInterval(id);
  }, [ativo, gravando, nivelRef, dono]);
  return segundos;
}

export type EncaixeDaLegendaEstudo = 'janela' | 'painel' | 'celular';

export interface PropsDaLegendaEstudo {
  /** As últimas falas da captura, em ordem (as mesmas da janela de hoje). */
  falas: LegendaAoVivo[];
  aoFechar: () => void;
  /**
   * Onde mora: `janela` = a Document PiP inteira; `painel` = dentro do app, no canto (navegador sem PiP, tablet estreito);
   * `celular` = dentro do app, embaixo, com as palavras numa faixa de fichas no rodapé.
   */
  encaixe: EncaixeDaLegendaEstudo;
  etiquetador?: Etiquetador | null;
  aoConsultarPalavra?: (palavra: string, frase: string, lang?: string) => Promise<{ traducao: string }>;
  aoOuvir?: (texto: string, lang: string | undefined, lenta: boolean) => void;
  aoSalvarPalavra?: (item: { palavra: string; frase?: string; lang?: string; traducao?: string }) => Promise<string>;
  escuta?: EscutaDaJanela;
  /** "Voltar ao Frasy" (só na janela por cima de tudo: dentro do app a pessoa já está nele). */
  aoVoltarAoApp?: () => void;
  /** A janela parou (pausada): quem gasta chamadas automáticas espera. */
  aoMudarPausa?: (parada: boolean) => void;
}

type Sobreposicao = 'historico' | 'ajuda' | null;

/* Funções (e não constantes): `t()` lê o idioma da interface na hora, e o portão de i18n acha as chaves no código. */
const rotuloDoMostrar = (m: OQueMostrar): string =>
  m === 'os-dois' ? t('Os dois') : m === 'original' ? t('Original') : t('Tradução');
const rotuloDoTema = (m: TemaDaLegenda): string =>
  m === 'sistema' ? t('Do app') : m === 'claro' ? t('Claro') : t('Escuro');

/**
 * A LEGENDA FLUTUANTE V2, "MODO ESTUDO" (openspec `legenda-flutuante-v2`, direção C escolhida pelo dono em 28/11/2026, atrás
 * da flag `legenda_flutuante_v2`; desligada, a janela é a `LegendasFlutuantes` de hoje).
 *
 * O DESENHO ACOMPANHA O FORMATO DA JANELA (`modoDaJanela`): na FAIXA (baixa e larga) só a fala em exibição, em letra grande,
 * com os controles numa pílula que aparece ao passar o mouse; no ALTO (retrato) a lista numa coluna; no COMPACTO a fala atual e
 * a anterior; no MÉDIO a lista com a gaveta das palavras; no COMPLETO a lista e a coluna "Palavras desta sessão".
 *
 * A lista rolável das falas, cada uma com o original e a tradução; as palavras marcadas pela força (pontilhado = nova,
 * tracejado = aprendendo, contínuo = você sabe); a fala em curso crescendo no fim sem piscar (só a cauda provisória muda);
 * "N novas ↓" quando a pessoa rola para cima (a lista para de seguir). O HISTÓRICO DA SESSÃO (todas as falas fechadas, com
 * busca e copiar) abre por cima, sem perder o ao vivo. O tema (do app, claro, escuro), o que mostrar (original, tradução, os
 * dois) e a letra (uma para a lista, outra para a faixa) ficam no "Mais" e no aparelho, num armazém por conta.
 *
 * O MESMO desenho na Document PiP e dentro do app. A captura nunca para: pausar congela só a legenda, e continuar volta ao fim.
 * Nada daqui vai ao servidor.
 */
export default function LegendaEstudo({
  falas: falasDoEstado,
  aoFechar,
  encaixe,
  etiquetador,
  aoConsultarPalavra,
  aoOuvir,
  aoSalvarPalavra,
  escuta,
  aoVoltarAoApp,
  aoMudarPausa,
}: PropsDaLegendaEstudo) {
  const falasVivas = useFalasComParcialVivo(falasDoEstado);
  const raiz = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const faixaRef = useRef<ControleDaFaixa>(null);
  const celular = encaixe === 'celular';
  const dono = useCallback(() => raiz.current?.ownerDocument.defaultView ?? window, []);

  /* ── O TAMANHO DE VERDADE (a janela inteira na PiP; a caixa no app) e o MODO que ele pede ──────────────────── */
  const [medida, setMedida] = useState<Tamanho | null>(null);
  useLayoutEffect(() => {
    const el = raiz.current;
    if (!el) return;
    const win = el.ownerDocument.defaultView;
    const medir = () => {
      const r = el.getBoundingClientRect();
      const largura = Math.round(r.width);
      const altura = Math.round(r.height);
      setMedida((m) => (m && m.largura === largura && m.altura === altura ? m : { largura, altura }));
    };
    medir();
    /* O observador DA JANELA dela: o da janela principal não vê o documento da PiP. */
    const RO = (win as unknown as { ResizeObserver?: typeof ResizeObserver } | null)?.ResizeObserver;
    const obs = RO ? new RO(medir) : null;
    obs?.observe(el);
    win?.addEventListener('resize', medir);
    return () => {
      obs?.disconnect();
      win?.removeEventListener('resize', medir);
    };
  }, []);
  const modo = celular ? 'medio' : modoDaJanela(medida);
  const faixa = modo === 'faixa';
  const tam = celular ? 'M' : tamanhoDoModo(modo);
  const coluna = palavrasEmColuna(tam, celular);
  const controles = controlesDoTopo(tam, celular);

  /* ── O QUE A PESSOA ESCOLHEU (letra, o que mostrar, tema, fundo), guardado no aparelho ────────────────────────── */
  const [prefs, setPrefs] = useState<PreferenciasDaLegendaEstudo>(lerPreferenciasDaLegendaEstudo);
  const mudarPrefs = useCallback((p: Partial<PreferenciasDaLegendaEstudo>) => {
    setPrefs((atual) => {
      const juntas = { ...atual, ...p };
      gravarPreferenciasDaLegendaEstudo(p);
      return juntas;
    });
  }, []);
  const escala = faixa ? prefs.escalaDaFaixa : prefs.escala;
  const mudarLetra = useCallback(
    (passo: 1 | -1) => {
      const chave = faixa ? 'escalaDaFaixa' : 'escala';
      setPrefs((atual) => {
        const n = proximaEscala(atual[chave], passo);
        if (n === atual[chave]) return atual;
        gravarPreferenciasDaLegendaEstudo({ [chave]: n });
        return { ...atual, [chave]: n };
      });
    },
    [faixa],
  );
  const letra = letraDoEstudo(celular ? 'celular' : tam, escala);
  const linhasDaFaixaAgora = linhasDaFaixa(medida?.altura ?? 0, prefs.mostrar);
  const letraFaixa = letraDaFaixa(medida?.altura ?? 0, linhasDaFaixaAgora.length, prefs.escalaDaFaixa);

  /* ── AS FALAS: a lista segue o fim; pausar congela o que está à vista (a captura continua). ─────────────────── */
  const comTexto = useMemo(() => falasVivas.filter((f) => f.original.trim()), [falasVivas]);
  /* Os ids das falas fechadas (e não a CONTA delas): a captura guarda só as últimas, e a lista desliza. */
  const finaisVivas = useMemo(() => comTexto.filter((f) => !f.parcial).map((f) => f.id), [comTexto]);
  const [congeladas, setCongeladas] = useState<LegendaAoVivo[] | null>(null);
  const pausado = congeladas !== null;
  const aVista = (congeladas ?? comTexto).slice(-falasNaLista(tam));
  /** Seguindo o fim: cada fala nova rola a lista até ela. */
  const [seguir, setSeguir] = useState(true);
  /** As falas fechadas que já havia quando a pessoa parou de seguir (ou pausou). `null` = seguindo. */
  const [marco, setMarco] = useState<ReadonlySet<string> | null>(null);
  const novas = marco === null ? 0 : finaisVivas.filter((id) => !marco.has(id)).length;
  const [acima, setAcima] = useState(false);

  /* O HISTÓRICO DA SESSÃO (todas as falas fechadas, no aparelho) mais as da captura que ele ainda não tem (a em curso). */
  const historico = useHistoricoDaSessao();
  const daSessao: FalaNoHistorico[] = useMemo(() => {
    const ids = new Set(historico.map((f) => f.id));
    const extras = comTexto.filter((f) => !f.parcial && !ids.has(f.id));
    return [...historico, ...extras.map((f) => ({ ...f }))];
  }, [historico, comTexto]);
  const filaDaFaixa: FalaDaFaixa[] = useMemo(() => {
    const vivas = new Map(comTexto.map((f) => [f.id, f]));
    const lista: FalaDaFaixa[] = daSessao.map((f) => vivas.get(f.id) ?? f);
    const ids = new Set(lista.map((f) => f.id));
    for (const f of comTexto) if (!ids.has(f.id)) lista.push(f);
    return lista;
  }, [daSessao, comTexto]);
  const [navFaixa, setNavFaixa] = useState<NavegacaoDaFaixa>({ aoVivo: true, atras: 0 });
  /** Na faixa, a fala em que a pessoa parou (←, o histórico); `null` = ao vivo. Sobrevive à janela crescer e voltar. */
  const [fixadaNaFaixa, setFixadaNaFaixa] = useState<string | null>(null);

  const irAoFim = useCallback(() => {
    setCongeladas(null);
    setSeguir(true);
    setMarco(null);
    setFixadaNaFaixa(null);
    faixaRef.current?.aoVivo();
  }, []);
  const alternarPausa = useCallback(() => {
    if (congeladas) {
      irAoFim();
      return;
    }
    setCongeladas(comTexto);
    setMarco((m) => m ?? new Set(finaisVivas));
  }, [congeladas, comTexto, finaisVivas, irAoFim]);

  useEffect(() => {
    aoMudarPausa?.(pausado);
  }, [pausado, aoMudarPausa]);

  /* Seguindo, a lista fica no fim quando o conteúdo cresce (a fala em curso cresce embaixo). Só quando a ALTURA muda (ou
     quando volta a seguir): rolar de volta a cada quadro brigaria com o dedo de quem começou a rolar para cima. Sem
     dependências de propósito: a altura é lida a cada render, e o `setAcima` só muda quando o valor muda. */
  const alturaSeguida = useRef(-1);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- roda a cada render (ver acima); o setState é idempotente
  useLayoutEffect(() => {
    const el = lista.current;
    if (!el) return;
    if (!seguir) alturaSeguida.current = -1;
    else if (el.scrollHeight - el.clientHeight !== alturaSeguida.current) {
      el.scrollTop = el.scrollHeight;
      alturaSeguida.current = el.scrollHeight - el.clientHeight;
    }
    const temAcima = el.scrollTop > 2;
    setAcima((a) => (a === temAcima ? a : temAcima));
  });
  /* A altura também muda sem desenho novo do React: a janela que a pessoa estica, a letra que termina de carregar, a figura
     que entra ao lado. Sem isto a última linha ficava cortada embaixo. */
  useEffect(() => {
    const el = lista.current;
    const RO = el?.ownerDocument.defaultView?.ResizeObserver;
    if (!el || !RO || !seguir) return;
    const obs = new RO(() => {
      el.scrollTop = el.scrollHeight;
    });
    obs.observe(el);
    for (const filho of el.children) obs.observe(filho);
    return () => obs.disconnect();
  }, [seguir]);
  /* Só a PESSOA tira a lista do fim (roda, dedo, barra, teclado): uma rolagem que vem do layout (a janela encolheu, a lista
     trocou de tamanho) não pode parar de seguir; nesse caso a lista volta ao fim. */
  const intencao = useRef(0);
  const marcarIntencao = () => {
    intencao.current = Date.now();
  };
  const aoRolar = () => {
    const el = lista.current;
    if (!el) return;
    const temAcima = el.scrollTop > 2;
    setAcima((a) => (a === temAcima ? a : temAcima));
    const fim = estaNoFim(el);
    if (fim && !seguir) {
      setSeguir(true);
      if (!pausado) setMarco(null);
    } else if (!fim && seguir) {
      if (Date.now() - intencao.current > INTENCAO_MS) {
        el.scrollTop = el.scrollHeight;
        setAcima(el.scrollTop > 2);
        return;
      }
      setSeguir(false);
      setMarco((m) => m ?? new Set(finaisVivas));
    }
  };

  /* ── AS PALAVRAS DESTA SESSÃO (só na memória da janela) ─────────────────────────────────────────────────────── */
  const marcaDe = useCallback<MarcaDe>(
    (palavra, lang) =>
      etiquetador ? marcaDaPalavra(etiquetador.etiqueta(palavra, lang), etiquetador.forca(palavra, lang)) : undefined,
    [etiquetador],
  );
  const forcaDe = useMemo(
    () => (etiquetador ? (palavra: string, lang: string) => etiquetador.forca(palavra, lang) : undefined),
    [etiquetador],
  );
  const [sessao, setSessao] = useState<PalavraDaSessao[]>([]);
  const [foco, setFoco] = useState('');
  const [glosas, setGlosas] = useState<Record<string, string | null>>({});
  const glosasRef = useRef(glosas);
  glosasRef.current = glosas;
  const sessaoRef = useRef<PalavraDaSessao[]>([]);
  const [salvas, setSalvas] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState('');
  const [gaveta, setGaveta] = useState(false);
  const [menu, setMenu] = useState(false);
  const [sobreposicao, setSobreposicao] = useState<Sobreposicao>(null);
  const [aviso, setAviso] = useState('');

  /* Cada fala que FECHA entra na lista com as palavras novas e aprendendo dela (a mais recente em cima). */
  const vistas = useRef(new Set<string>());
  useEffect(() => {
    const entram: PalavraDaSessao[] = [];
    for (const f of comTexto) {
      if (f.parcial || vistas.current.has(f.id)) continue;
      vistas.current.add(f.id);
      const lang = f.lang ?? '';
      for (const pedaco of f.original.split(/\s+/).flatMap((p) => palavrasDoPedaco(p, lang))) {
        if (pedaco.includes(MARCADOR)) continue;
        const palavra = limparPalavra(pedaco);
        const marca = palavra ? marcaDe(palavra, lang) : undefined;
        if (marca !== 'nova' && marca !== 'aprendendo') continue;
        entram.push({ chave: chaveDaPalavraDaSessao(palavra), palavra, lang: f.lang, frase: f.original, marca });
      }
    }
    if (entram.length) setSessao((l) => entram.reduce((acc, p) => juntarPalavraDaSessao(acc, p), l));
  }, [comTexto, marcaDe]);

  sessaoRef.current = sessao;
  /* A glosa da palavra em foco, uma vez (o caminho do Analista: dicionário local → Wiktionary → MT). A lista da sessão é
     lida por ref: uma fala nova que muda a lista não pode cancelar o prazo de uma consulta em curso. */
  useEffect(() => {
    if (!foco || !aoConsultarPalavra || foco in glosasRef.current) return;
    const p = sessaoRef.current.find((x) => x.chave === foco);
    if (!p) return;
    let vivo = true;
    setGlosas((g) => ({ ...g, [foco]: null }));
    const pronto = (traducao: string) => {
      if (!vivo) return;
      vivo = false;
      clearTimeout(desistir);
      setGlosas((g) => ({ ...g, [foco]: traducao }));
    };
    const desistir = setTimeout(() => pronto(''), PACIENCIA_MS);
    aoConsultarPalavra(p.palavra, p.frase, p.lang).then(
      (r) => pronto(r.traducao || ''),
      () => pronto(''),
    );
  }, [foco, aoConsultarPalavra]);

  useEffect(() => {
    if (!aviso) return;
    const id = setTimeout(() => setAviso(''), 2600);
    return () => clearTimeout(id);
  }, [aviso]);

  /* ── ESPAÇO PARA O QUE ABRE POR CIMA: a faixa (60–120 px) não cabe o histórico nem o menu. Dentro do clique (gesto) a
     janela cresce; ao fechar, volta ao tamanho de antes. Onde o navegador recusa, o que abriu rola dentro do que houver. ── */
  const tamanhoAntes = useRef<Tamanho | null>(null);
  const pedirEspaco = useCallback(() => {
    if (encaixe !== 'janela' || !faixa || tamanhoAntes.current) return;
    const win = dono();
    tamanhoAntes.current = { largura: win.innerWidth, altura: win.innerHeight };
    redimensionarJanela(win, {
      largura: Math.max(win.innerWidth, ESPACO_DA_SOBREPOSICAO.largura),
      altura: Math.max(win.innerHeight, ESPACO_DA_SOBREPOSICAO.altura),
    });
  }, [encaixe, faixa, dono]);
  const devolverEspaco = useCallback(() => {
    const antes = tamanhoAntes.current;
    tamanhoAntes.current = null;
    if (antes && encaixe === 'janela') redimensionarJanela(dono(), antes);
  }, [encaixe, dono]);

  const abrirSobreposicao = useCallback(
    (qual: Exclude<Sobreposicao, null>) => {
      setMenu(false);
      setGaveta(false);
      pedirEspaco();
      setSobreposicao(qual);
    },
    [pedirEspaco],
  );
  const fecharSobreposicao = useCallback(() => {
    setSobreposicao(null);
    if (!menu) devolverEspaco();
    raiz.current?.focus({ preventScroll: true });
  }, [menu, devolverEspaco]);
  const alternarMenu = useCallback(() => {
    setGaveta(false);
    setMenu((m) => {
      if (!m) pedirEspaco();
      else if (!sobreposicao) devolverEspaco();
      return !m;
    });
  }, [pedirEspaco, devolverEspaco, sobreposicao]);
  const fecharMenu = useCallback(() => {
    setMenu(false);
    if (!sobreposicao) devolverEspaco();
  }, [sobreposicao, devolverEspaco]);

  const copiar = useCallback(
    (texto: string) => {
      const nav = dono().navigator as Navigator | undefined;
      const feito = nav?.clipboard?.writeText(texto);
      if (!feito) {
        setAviso(t('Não deu para copiar aqui.'));
        return;
      }
      feito.then(
        () => setAviso(t('Copiado')),
        () => setAviso(t('Não deu para copiar aqui.')),
      );
    },
    [dono],
  );
  const mostrarNaLegenda = useCallback(
    (id: string) => {
      setSobreposicao(null);
      devolverEspaco();
      /* Na faixa, a fala fica na tela até a pessoa voltar ao ao vivo; na lista, rola até ela (se ainda estiver nela). */
      setFixadaNaFaixa(id);
      const item = lista.current?.querySelector<HTMLElement>(`[data-fala="${CSS.escape(id)}"]`);
      if (item) {
        marcarIntencao();
        item.scrollIntoView({ block: 'center' });
      }
    },
    [devolverEspaco],
  );

  const tocarNaFala = (e: MouseEvent<HTMLElement>, f: LegendaAoVivo) => {
    const alvo = (e.target as HTMLElement).closest<HTMLElement>('[data-palavra]');
    const palavra = alvo?.dataset.palavra;
    if (!palavra) return;
    const chave = chaveDaPalavraDaSessao(palavra);
    const marca = marcaDe(palavra, f.lang ?? '') ?? 'nova';
    setSessao((l) => juntarPalavraDaSessao(l, { chave, palavra, lang: f.lang, frase: f.original, marca }));
    setFoco(chave);
    if (!coluna && !celular) setGaveta(true);
  };

  const salvar = async (p: PalavraDaSessao) => {
    if (!aoSalvarPalavra || salvas[p.chave] || salvando) return;
    setSalvando(p.chave);
    setFoco(p.chave);
    try {
      /* O que o fichamento DISSE (entrou, repetida, recusada), nunca um "salvo" otimista. */
      const msg = await aoSalvarPalavra({
        palavra: p.palavra,
        frase: p.frase,
        lang: p.lang,
        traducao: glosas[p.chave] || undefined,
      });
      setSalvas((s) => ({ ...s, [p.chave]: msg }));
      setAviso(msg);
    } catch {
      setAviso(t('Não deu para salvar agora.'));
    }
    setSalvando('');
  };

  /* ── NA FAIXA, a pílula dos controles aparece ao mexer o mouse (ou com o foco nela) e some sozinha; o mouse por cima segura
     a troca das falas. ── */
  const [pilula, setPilula] = useState(false);
  const [mousePorCima, setMousePorCima] = useState(false);
  const relogioDaPilula = useRef(0);
  const mostrarPilula = useCallback(() => {
    const win = dono();
    setPilula(true);
    win.clearTimeout(relogioDaPilula.current);
    relogioDaPilula.current = win.setTimeout(() => {
      /* Com o foco dentro dela (teclado), fica. */
      if (raiz.current?.querySelector('.le-pilula')?.contains(raiz.current.ownerDocument.activeElement)) return;
      setPilula(false);
    }, PILULA_MS);
  }, [dono]);
  useEffect(() => () => dono().clearTimeout(relogioDaPilula.current), [dono]);

  /* ── TECLADO: Espaço pausa, + e − a letra, End volta ao fim, ← e → fala a fala (faixa), H histórico, ? ajuda, T o que
     mostrar, Esc fecha o que estiver aberto. ── */
  const teclar = (e: KeyboardEvent | KeyboardEventDoReact) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const alvo = e.target as HTMLElement | null;
    if (alvo?.closest?.('input,select,textarea,[contenteditable="true"]')) {
      if (e.key === 'Escape' && sobreposicao) {
        e.preventDefault();
        fecharSobreposicao();
      }
      return;
    }
    const tecla = e.key;
    if (faixa) mostrarPilula();
    if (tecla === ' ') {
      if (alvo?.closest?.('button,[role="button"]')) return; // o próprio botão já responde ao Espaço
      alternarPausa();
    } else if (tecla === '+' || tecla === '=') mudarLetra(1);
    else if (tecla === '-') mudarLetra(-1);
    else if (tecla === 'End') irAoFim();
    else if ((tecla === 'ArrowLeft' || tecla === 'ArrowRight') && faixa && !sobreposicao)
      faixaRef.current?.navegar(tecla === 'ArrowLeft' ? -1 : 1);
    else if ((tecla === 'h' || tecla === 'H') && !sobreposicao) abrirSobreposicao('historico');
    else if (tecla === '?' && !sobreposicao) abrirSobreposicao('ajuda');
    else if ((tecla === 't' || tecla === 'T') && !sobreposicao)
      mudarPrefs({ mostrar: MOSTRAR[(MOSTRAR.indexOf(prefs.mostrar) + 1) % MOSTRAR.length] });
    else if (tecla === 'Escape') {
      if (sobreposicao) {
        fecharSobreposicao();
      } else if (menu || gaveta) {
        const deOnde = menu ? 'mais' : 'palavras';
        if (menu) fecharMenu();
        setGaveta(false);
        /* O foco volta ao botão que abriu (ou à caixa, onde ele não existe). */
        const botao = raiz.current?.querySelector<HTMLElement>(`[data-controle="${deOnde}"]`);
        (botao ?? raiz.current)?.focus({ preventScroll: true });
      } else return;
    } else return;
    e.preventDefault();
  };
  const teclarRef = useRef(teclar);
  teclarRef.current = teclar;
  /* Na PiP o foco costuma ficar no `body` da janelinha, fora da árvore do React: escuta o documento DELA. Dentro do app,
     só a própria caixa (o Espaço da página continua da página). */
  useEffect(() => {
    if (encaixe !== 'janela') return;
    const doc = raiz.current?.ownerDocument;
    if (!doc) return;
    const ouvinte = (e: KeyboardEvent) => teclarRef.current(e);
    doc.addEventListener('keydown', ouvinte);
    return () => doc.removeEventListener('keydown', ouvinte);
  }, [encaixe]);

  /* O menu fecha ao tocar fora dele. */
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const doc = raiz.current?.ownerDocument;
    if (!doc) return;
    menuRef.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    const fora = (e: PointerEvent) => {
      const alvo = e.target as HTMLElement | null;
      if (alvo?.closest?.('.le-menu, [data-controle="mais"]')) return;
      fecharMenu();
    };
    doc.addEventListener('pointerdown', fora);
    return () => doc.removeEventListener('pointerdown', fora);
  }, [menu, fecharMenu]);

  /* ── LEITOR DE TELA: só a fala nova e já fechada é anunciada, nunca cada parcial. ───────────────────────────── */
  const ultimaFechada = useMemo(() => {
    for (let i = comTexto.length - 1; i >= 0; i--) if (!comTexto[i].parcial) return comTexto[i];
    return undefined;
  }, [comTexto]);
  const anunciada = useRef<string | null>(ultimaFechada?.id ?? null);
  const [anuncio, setAnuncio] = useState('');
  useEffect(() => {
    if (!ultimaFechada || pausado || anunciada.current === ultimaFechada.id) return;
    anunciada.current = ultimaFechada.id;
    const falado = (x: string) => x.split(MARCADOR).join(t('palavra ocultada'));
    setAnuncio(
      ultimaFechada.traducao
        ? `${falado(ultimaFechada.original)} — ${falado(ultimaFechada.traducao)}`
        : falado(ultimaFechada.original),
    );
  }, [ultimaFechada, pausado]);

  /* ── O ESTADO: ao vivo, pausada, sem som há N s, captura parada ou voltando no histórico (faixa). ───────────── */
  const semSom = useSemSom(escuta, comTexto.length > 0, dono);
  const parada = escuta ? !escuta.gravando : false;
  const estado = pausado
    ? t('Pausada')
    : faixa && !navFaixa.aoVivo
      ? tp(navFaixa.atras, '{n} fala atrás', '{n} falas atrás')
      : parada
        ? t('Captura parada')
        : semSom !== null
          ? t('Sem som há {n} s', { n: semSom })
          : t('Ao vivo');
  const tipoDoEstado = pausado || (faixa && !navFaixa.aoVivo) ? 'pausa' : parada || semSom !== null ? 'quieto' : 'vivo';

  const legendaDasMarcas = marcasNaLegenda(tam, celular);
  const ROTULO_DA_MARCA: Record<MarcaDaPalavra, string> = {
    nova: t('nova'),
    aprendendo: t('aprendendo'),
    sabe: t('você sabe'),
  };
  const salvasNaSessao = Object.keys(salvas).length;
  const palavrasAbertas = !faixa && (coluna || celular || gaveta);
  const mostrarOriginal = prefs.mostrar !== 'traducao';
  const mostrarTraducao = prefs.mostrar !== 'original';

  const listaDePalavras = (
    <aside className="le-palavras" aria-label={t('Palavras desta sessão')} hidden={!palavrasAbertas}>
      {!celular && <h2>{t('Palavras desta sessão')}</h2>}
      {sessao.length === 0 ? (
        <p className="le-nada">{t('Toque numa palavra marcada para ver o significado e salvar.')}</p>
      ) : (
        <ul className="le-pals">
          {sessao.map((p) => {
            const status = salvas[p.chave];
            const glosa = glosas[p.chave];
            const emFoco = p.chave === foco;
            return (
              <li key={p.chave} className={emFoco ? 'le-pal foco' : 'le-pal'} data-chave={p.chave}>
                <button
                  type="button"
                  className="le-pal-palavra"
                  aria-pressed={emFoco}
                  onClick={() => setFoco(p.chave)}
                  title={glosa || undefined}
                >
                  <i className="le-ponto" data-marca={p.marca} aria-hidden />
                  <b lang={p.lang || undefined}>{p.palavra}</b>
                  {(!celular || emFoco) && (
                    <span className="le-glosa">
                      {glosa === null ? t('Consultando…') : glosa === undefined ? '' : glosa || t('Sem tradução')}
                    </span>
                  )}
                </button>
                {aoOuvir && (!celular || emFoco) && (
                  <button
                    type="button"
                    className="le-ic"
                    aria-label={t('Ouvir {palavra}', { palavra: p.palavra })}
                    title={t('Ouvir')}
                    onClick={() => aoOuvir(p.palavra, p.lang, false)}
                  >
                    <Volume2 aria-hidden />
                  </button>
                )}
                {aoSalvarPalavra && (
                  <button
                    type="button"
                    className="le-ic"
                    aria-pressed={!!status}
                    aria-label={
                      status
                        ? t('{palavra}: {status}', { palavra: p.palavra, status })
                        : t('Salvar {palavra} no vocabulário', { palavra: p.palavra })
                    }
                    title={status || t('Salvar no vocabulário')}
                    disabled={salvando === p.chave}
                    onClick={() => void salvar(p)}
                  >
                    {status ? <BookmarkCheck aria-hidden /> : <BookmarkPlus aria-hidden />}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );

  const estilo = {
    '--le-o': `${letra.original}px`,
    '--le-t': `${letra.traducao}px`,
    '--le-fundo-alfa': encaixe === 'janela' ? 1 : prefs.fundo,
  } as CSSProperties;

  const botaoPausar = (
    <button
      key="pausar"
      type="button"
      className="le-ic"
      data-controle="pausar"
      aria-pressed={pausado}
      aria-label={pausado ? t('Continuar (Espaço)') : t('Pausar (Espaço)')}
      title={pausado ? t('Continuar (Espaço)') : t('Pausar (Espaço)')}
      onClick={alternarPausa}
    >
      {pausado ? <Play aria-hidden /> : <Pause aria-hidden />}
    </button>
  );
  const botaoHistorico = (
    <button
      key="historico"
      type="button"
      className="le-ic"
      data-controle="historico"
      aria-expanded={sobreposicao === 'historico'}
      aria-label={t('Histórico desta sessão (H)')}
      title={t('Histórico desta sessão (H)')}
      onClick={() => (sobreposicao === 'historico' ? fecharSobreposicao() : abrirSobreposicao('historico'))}
    >
      <History aria-hidden />
    </button>
  );
  const botaoMais = (
    <button
      key="mais"
      type="button"
      className="le-ic"
      data-controle="mais"
      aria-expanded={menu}
      aria-controls="le-menu"
      aria-label={t('Mais opções')}
      title={t('Mais opções')}
      onClick={alternarMenu}
    >
      <Ellipsis aria-hidden />
    </button>
  );
  const botaoFechar = (
    <button
      key="fechar"
      type="button"
      className="le-ic"
      data-controle="fechar"
      aria-label={t('Fechar as legendas flutuantes')}
      title={t('Fechar')}
      onClick={aoFechar}
    >
      <X aria-hidden />
    </button>
  );

  const vazio = <EstadoVazio escuta={escuta} />;
  const comFigura = useFlag(FLAG_VISUAL_SINAL) && !faixa && tam !== 'P' && modo !== 'alto';
  const falaDeAgora = pausado ? undefined : comTexto.at(-1);

  return (
    <div
      ref={raiz}
      id="leg-flut"
      className={['le-raiz', pausado ? 'pausado' : '', gaveta && !coluna && !celular ? 'com-gaveta' : '']
        .filter(Boolean)
        .join(' ')}
      role="region"
      aria-label={t('Legendas flutuantes')}
      tabIndex={-1}
      data-tam={tam}
      data-modo={modo}
      data-encaixe={encaixe}
      data-figura={comFigura ? '' : undefined}
      data-tema={prefs.tema === 'sistema' ? undefined : prefs.tema}
      data-estado={tipoDoEstado}
      style={estilo}
      onKeyDown={encaixe === 'janela' ? undefined : teclar}
      onPointerMove={faixa ? mostrarPilula : undefined}
      onPointerEnter={faixa ? () => setMousePorCima(true) : undefined}
      onPointerLeave={faixa ? () => setMousePorCima(false) : undefined}
      onFocus={faixa ? mostrarPilula : undefined}
    >
      {faixa ? (
        <>
          <FaixaDaLegenda
            ref={faixaRef}
            fixada={fixadaNaFaixa}
            aoFixar={setFixadaNaFaixa}
            fila={filaDaFaixa}
            linhas={linhasDaFaixaAgora}
            letra={letraFaixa}
            segurar={pausado || mousePorCima || !!sobreposicao || menu}
            aoMudarNavegacao={setNavFaixa}
            vazio={vazio}
          />
          {tipoDoEstado !== 'vivo' && <span className="le-faixa-estado">{estado}</span>}
          <div
            className="le-pilula"
            role="toolbar"
            aria-label={t('Controles da legenda')}
            data-visivel={pilula || menu || !!sobreposicao ? '' : undefined}
          >
            {(medida?.largura ?? 0) >= 360 && (
              <>
                <button
                  type="button"
                  className="le-ic"
                  data-controle="anterior"
                  aria-label={t('Fala anterior (←)')}
                  title={t('Fala anterior (←)')}
                  onClick={() => faixaRef.current?.navegar(-1)}
                >
                  <ChevronLeft aria-hidden />
                </button>
                <button
                  type="button"
                  className="le-ic"
                  data-controle="proxima"
                  aria-label={t('Próxima fala (→)')}
                  title={t('Próxima fala (→)')}
                  disabled={navFaixa.aoVivo}
                  onClick={() => faixaRef.current?.navegar(1)}
                >
                  <ChevronRight aria-hidden />
                </button>
              </>
            )}
            {!navFaixa.aoVivo && (
              <button type="button" className="le-aovivo" onClick={irAoFim} title={t('Voltar ao ao vivo (End)')}>
                {t('Ao vivo')}
              </button>
            )}
            {botaoPausar}
            {botaoHistorico}
            {botaoMais}
            {botaoFechar}
          </div>
        </>
      ) : (
        <>
          <div className="le-topo" role="toolbar" aria-label={t('Controles da legenda')}>
            {/* O estado encolhe (com reticências) antes dos botões: em 240 px o "Fechar" ficava fora da janela. */}
            <span className="le-estado">
              <span className="le-estado-txt">{estado}</span>
            </span>
            {/* O aviso do salvar ocupa o lugar da legenda das marcas, no topo: nunca por cima do texto. */}
            {aviso ? (
              <span className="le-aviso" title={aviso}>
                {aviso}
              </span>
            ) : (
              legendaDasMarcas.length > 0 && (
                <span className="le-legenda" aria-label={t('Legenda das marcas')}>
                  {legendaDasMarcas.map((m) => (
                    <span key={m} data-marca={m}>
                      {ROTULO_DA_MARCA[m]}
                    </span>
                  ))}
                </span>
              )
            )}
            <span className="le-esp" />
            {controles.map((c) => {
              if (c === 'pausar') return botaoPausar;
              if (c === 'historico') return botaoHistorico;
              if (c === 'mais') return botaoMais;
              if (c === 'fechar') return botaoFechar;
              return (
                <button
                  key={c}
                  type="button"
                  className="le-ic"
                  data-controle={c}
                  aria-expanded={gaveta}
                  aria-label={t('Palavras desta sessão')}
                  title={t('Palavras desta sessão')}
                  onClick={() => {
                    if (menu) fecharMenu();
                    setGaveta((g) => !g);
                  }}
                >
                  <BookMarked aria-hidden />
                  {salvasNaSessao > 0 && (
                    <span className="le-contador" aria-hidden>
                      {salvasNaSessao}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {comFigura && <FiguraDaFala fala={falaDeAgora} />}
          <div
            ref={lista}
            className={acima ? 'le-lista tem-acima' : 'le-lista'}
            role="log"
            aria-label={t('Falas')}
            aria-live="off"
            tabIndex={0}
            onScroll={aoRolar}
            onWheel={marcarIntencao}
            onTouchStart={marcarIntencao}
            onTouchMove={marcarIntencao}
            onPointerDown={marcarIntencao}
            onKeyDown={marcarIntencao}
          >
            {aVista.length === 0 ? (
              vazio
            ) : (
              <>
                {/* No alto da lista (rolou até o começo do que ela guarda): o resto da sessão está no histórico. */}
                {acima === false && !seguir && daSessao.length > aVista.length && (
                  <button type="button" className="le-ver-historico" onClick={() => abrirSobreposicao('historico')}>
                    <History aria-hidden />{' '}
                    {tp(daSessao.length, 'Ver a sessão inteira ({n} fala)', 'Ver a sessão inteira ({n} falas)')}
                  </button>
                )}
                <ol className="le-falas">
                  {aVista.map((f, i) => {
                    const anterior = aVista[i - 1];
                    const atual = !!f.parcial && !pausado;
                    const mostrarQuem = !!f.quem && f.quem !== anterior?.quem;
                    /* "Só a tradução" e ela ainda não chegou: o original fica no lugar (nada de linha vazia). */
                    const comOriginal = mostrarOriginal || !f.traducao;
                    return (
                      <li key={f.id} className={atual ? 'le-item atual' : 'le-item'} data-fala={f.id}>
                        {(mostrarQuem || atual) && (
                          <p className="le-meta">
                            {mostrarQuem ? f.quem : ''}
                            {atual && <span className="le-falando">{t('falando…')}</span>}
                          </p>
                        )}
                        {comOriginal && (
                          <p
                            className="le-o"
                            lang={f.lang || undefined}
                            dir={f.lang ? direcaoDoTexto(f.lang) : undefined}
                            onClick={(e) => tocarNaFala(e, f)}
                          >
                            <PalavrasDaFala
                              texto={f.original}
                              confirmados={confirmadosDa(f)}
                              lang={f.lang ?? ''}
                              marcaDe={marcaDe}
                              forcaDe={forcaDe}
                              foco={foco}
                            />
                          </p>
                        )}
                        {f.traducao && mostrarTraducao && (
                          <p className={comOriginal ? 'le-t' : 'le-t so-traducao'}>
                            <TextoComOcultas texto={f.traducao} />
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </>
            )}
          </div>

          {/* Rolou para cima: o seguimento congela e a linha de baixo leva de volta (com quantas chegaram, se chegaram). */}
          {(novas > 0 || (!seguir && !pausado)) && (
            <button type="button" className="le-novas" onClick={irAoFim} title={t('Voltar ao fim (End)')}>
              {novas > 0 ? tp(novas, '{n} nova', '{n} novas') : t('Voltar ao ao vivo')} <ArrowDown aria-hidden />
            </button>
          )}

          {listaDePalavras}
        </>
      )}

      {menu && (
        <div ref={menuRef} id="le-menu" className="le-menu" role="group" aria-label={t('Mais opções')}>
          {!controles.includes('historico') && !faixa && (
            <button type="button" className="le-menu-item" onClick={() => abrirSobreposicao('historico')}>
              <History aria-hidden /> {t('Histórico desta sessão')}
              <kbd>H</kbd>
            </button>
          )}
          <div className="le-menu-letra">
            <span>{faixa ? t('Letra da faixa') : t('Letra')}</span>
            <button
              type="button"
              className="le-ic"
              aria-label={t('Letra menor (−)')}
              title={t('Letra menor (−)')}
              disabled={escala <= ESCALA.min}
              onClick={() => mudarLetra(-1)}
            >
              <AArrowDown aria-hidden />
            </button>
            <output aria-live="polite">{Math.round(escala * 100)}%</output>
            <button
              type="button"
              className="le-ic"
              aria-label={t('Letra maior (+)')}
              title={t('Letra maior (+)')}
              disabled={escala >= ESCALA.max}
              onClick={() => mudarLetra(1)}
            >
              <AArrowUp aria-hidden />
            </button>
          </div>
          <fieldset className="le-segmentos">
            <legend>{t('Mostrar')}</legend>
            {MOSTRAR.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={prefs.mostrar === m}
                onClick={() => mudarPrefs({ mostrar: m })}
              >
                {rotuloDoMostrar(m)}
              </button>
            ))}
          </fieldset>
          <fieldset className="le-segmentos">
            <legend>{t('Tema')}</legend>
            {TEMAS.map((m) => (
              <button key={m} type="button" aria-pressed={prefs.tema === m} onClick={() => mudarPrefs({ tema: m })}>
                {rotuloDoTema(m)}
              </button>
            ))}
          </fieldset>
          {encaixe !== 'janela' && (
            <label className="le-menu-fundo">
              <span>{t('Fundo')}</span>
              <input
                type="range"
                min={FUNDO.min}
                max={FUNDO.max}
                step={FUNDO.passo}
                value={prefs.fundo}
                onChange={(e) => mudarPrefs({ fundo: Number(e.target.value) })}
                aria-label={t('Opacidade do fundo')}
              />
              <output>{Math.round(prefs.fundo * 100)}%</output>
            </label>
          )}
          {aoVoltarAoApp && (
            <button
              type="button"
              className="le-menu-item"
              onClick={() => {
                fecharMenu();
                aoVoltarAoApp();
              }}
            >
              <ExternalLink aria-hidden /> {t('Voltar ao Frasy')}
            </button>
          )}
          <button type="button" className="le-menu-item" onClick={() => abrirSobreposicao('ajuda')}>
            <CircleHelp aria-hidden /> {t('Atalhos do teclado')}
            <kbd>?</kbd>
          </button>
        </div>
      )}

      {sobreposicao === 'historico' && (
        <HistoricoDaLegenda
          falas={daSessao}
          aoFechar={fecharSobreposicao}
          aoCopiar={copiar}
          aoMostrar={mostrarNaLegenda}
        />
      )}
      {sobreposicao === 'ajuda' && (
        <section className="le-ajuda" role="dialog" aria-modal="false" aria-label={t('Atalhos do teclado')}>
          <header className="le-hist-topo">
            <h2>{t('Atalhos do teclado')}</h2>
            <span className="le-esp" />
            <button
              type="button"
              className="le-ic"
              aria-label={t('Fechar a ajuda (Esc)')}
              title={t('Fechar a ajuda (Esc)')}
              onClick={fecharSobreposicao}
            >
              <X aria-hidden />
            </button>
          </header>
          <dl>
            <dt>
              <kbd>{t('Espaço')}</kbd>
            </dt>
            <dd>{t('Pausar e continuar')}</dd>
            <dt>
              <kbd>←</kbd> <kbd>→</kbd>
            </dt>
            <dd>{t('Na faixa: a fala anterior e a próxima')}</dd>
            <dt>
              <kbd>End</kbd>
            </dt>
            <dd>{t('Voltar ao ao vivo')}</dd>
            <dt>
              <kbd>H</kbd>
            </dt>
            <dd>{t('Histórico desta sessão')}</dd>
            <dt>
              <kbd>T</kbd>
            </dt>
            <dd>{t('Trocar entre original, tradução e os dois')}</dd>
            <dt>
              <kbd>+</kbd> <kbd>−</kbd>
            </dt>
            <dd>{t('Letra maior e menor')}</dd>
            <dt>
              <kbd>Esc</kbd>
            </dt>
            <dd>{t('Fechar o que estiver aberto')}</dd>
            <dt>
              <kbd>Alt</kbd> + <kbd>L</kbd>
            </dt>
            <dd>{t('Abrir e fechar a legenda flutuante')}</dd>
          </dl>
        </section>
      )}

      <p className="le-anuncio" aria-live="polite">
        {anuncio}
      </p>
      <p className="le-anuncio" role="status">
        {aviso}
      </p>
    </div>
  );
}

/**
 * A MESMA LEGENDA DENTRO DO APP, onde não há janela por cima de tudo (navegador sem Document PiP, celular, tablet abaixo de
 * 720 px, Quest): no computador, uma caixa no canto que se redimensiona pela borda; no celular, a faixa de baixo, com as
 * palavras em fichas no rodapé. Vai num portal no `body`, como a janelinha de hoje.
 */
export function LegendaEstudoNoApp({
  celular,
  ...props
}: Omit<PropsDaLegendaEstudo, 'encaixe'> & { celular: boolean }) {
  /* No celular a faixa fica ACIMA dos controles da captura (`.q-faixa`, embaixo da tela): o Encerrar continua à mão. */
  const [base, setBase] = useState(0);
  useLayoutEffect(() => {
    if (!celular) return;
    const faixa = document.querySelector<HTMLElement>('.q-faixa[role="toolbar"]');
    const medir = () => {
      const r = faixa?.getBoundingClientRect();
      const b =
        r && r.height > 0 && r.top > window.innerHeight / 2 ? Math.max(0, Math.round(window.innerHeight - r.top)) : 0;
      setBase((x) => (x === b ? x : b));
    };
    medir();
    const obs = faixa && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null;
    if (faixa) obs?.observe(faixa);
    window.addEventListener('resize', medir);
    return () => {
      obs?.disconnect();
      window.removeEventListener('resize', medir);
    };
  }, [celular]);
  return createPortal(
    <div
      className={celular ? 'le-painel no-celular' : 'le-painel'}
      data-testid="legenda-estudo-no-app"
      style={celular && base ? { bottom: base } : undefined}
    >
      <LegendaEstudo {...props} encaixe={celular ? 'celular' : 'painel'} />
    </div>,
    document.body,
  );
}
