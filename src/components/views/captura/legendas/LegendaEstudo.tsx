import '../../../../styles/legendaEstudo.css';

import { MARCADOR } from '@core/moderacao/legendaSegura';
import {
  AArrowDown,
  AArrowUp,
  ArrowDown,
  BookmarkCheck,
  BookMarked,
  BookmarkPlus,
  Ellipsis,
  ExternalLink,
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

import type { Tamanho } from '../../../../core/legendas/janelaFlutuante';
import {
  chaveDaPalavraDaSessao,
  controlesDoTopo,
  ESCALA,
  estaNoFim,
  falasNaLista,
  juntarPalavraDaSessao,
  letraDoEstudo,
  type MarcaDaPalavra,
  marcaDaPalavra,
  marcasNaLegenda,
  type PalavraDaSessao,
  palavrasEmColuna,
  proximaEscala,
  tamanhoDoEstudo,
} from '../../../../core/legendas/legendaEstudo';
import { useFalasComParcialVivo } from '../../../../lib/captura/parcialVivo';
import { palavrasDoPedaco } from '../../../../lib/captura/trechosTocaveis';
import type { Etiquetador } from '../../../../lib/etiquetas/indiceDeEtiquetas';
import { t, tp } from '../../../../lib/i18n';
import { direcaoDoTexto } from '../../../../lib/languages';
import {
  gravarPreferenciasDaLegendaEstudo,
  lerPreferenciasDaLegendaEstudo,
} from '../../../../lib/legendas/preferenciasDaLegendaEstudo';
import EstadoVazio, { type EscutaDaJanela } from './EstadoVazio';
import type { LegendaAoVivo } from './LinhaDaLegenda';
import { TextoComOcultas } from './TextoComOcultas';

/** Sem resposta da glosa nisto (MT fora, rede lenta), a palavra diz "sem tradução" em vez de esperar para sempre. */
const PACIENCIA_MS = 8000;
/** Uma rolagem até este tempo depois de um gesto (roda, dedo, barra, tecla) é da pessoa. */
const INTENCAO_MS = 1500;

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

/**
 * A LEGENDA FLUTUANTE V2, "MODO ESTUDO" (openspec `legenda-flutuante-v2`, direção C escolhida pelo dono em 28/11/2026, atrás
 * da flag `legenda_flutuante_v2`; desligada, a janela é a `LegendasFlutuantes` de hoje).
 *
 * A lista rolável das falas, cada uma com o original e a tradução; as palavras marcadas pela força (pontilhado = nova,
 * tracejado = aprendendo, contínuo = você sabe); a fala em curso crescendo no fim sem piscar (só a cauda provisória muda);
 * "N novas ↓" quando a pessoa rola para cima (a lista para de seguir); "Palavras desta sessão" em coluna na janela larga, em
 * gaveta na estreita e em fichas no celular. Tocar numa palavra a marca e a põe na lista, com a glosa, ouvir e salvar (o
 * mesmo fichamento de hoje). O topo é fino: estado ao vivo/pausada e no máximo quatro controles (pausar, palavras, mais,
 * fechar); a letra, os atalhos e "Voltar ao Frasy" ficam no "Mais". Teclado: Espaço, + e −, End, Esc.
 *
 * O MESMO desenho na Document PiP e dentro do app. A captura nunca para: pausar congela só a lista, e continuar volta ao fim.
 * Nada daqui vai ao servidor: as palavras da sessão vivem na memória da janela; a escala da letra fica no aparelho, num
 * armazém por conta.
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
  const celular = encaixe === 'celular';

  /* ── O TAMANHO DE VERDADE (a janela inteira na PiP; a caixa no app): P, M ou G. ───────────────────────────────── */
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
  const tam = celular ? 'M' : tamanhoDoEstudo(medida);
  const coluna = palavrasEmColuna(tam, celular);
  const controles = controlesDoTopo(tam, celular);

  /* ── A LETRA (+ e −), guardada no aparelho ──────────────────────────────────────────────────────────────────── */
  const [escala, setEscala] = useState(() => lerPreferenciasDaLegendaEstudo().escala);
  const mudarLetra = useCallback((passo: 1 | -1) => {
    setEscala((e) => {
      const n = proximaEscala(e, passo);
      if (n !== e) gravarPreferenciasDaLegendaEstudo({ escala: n });
      return n;
    });
  }, []);
  const letra = letraDoEstudo(celular ? 'celular' : tam, escala);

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

  const irAoFim = useCallback(() => {
    setCongeladas(null);
    setSeguir(true);
    setMarco(null);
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

  /* ── TECLADO: Espaço pausa, + e − mudam a letra, End volta ao fim, Esc fecha o menu ou a gaveta. ─────────────── */
  const teclar = (e: KeyboardEvent | KeyboardEventDoReact) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const alvo = e.target as HTMLElement | null;
    if (alvo?.closest?.('input,select,textarea,[contenteditable="true"]')) return;
    const tecla = e.key;
    if (tecla === ' ') {
      if (alvo?.closest?.('button,[role="button"]')) return; // o próprio botão já responde ao Espaço
      alternarPausa();
    } else if (tecla === '+' || tecla === '=') mudarLetra(1);
    else if (tecla === '-') mudarLetra(-1);
    else if (tecla === 'End') irAoFim();
    else if (tecla === 'Escape') {
      if (!menu && !gaveta) return;
      const deOnde = menu ? 'mais' : 'palavras';
      setMenu(false);
      setGaveta(false);
      /* O foco volta ao botão que abriu (ou à caixa, onde ele não existe). */
      const botao = raiz.current?.querySelector<HTMLElement>(`[data-controle="${deOnde}"]`);
      (botao ?? raiz.current)?.focus({ preventScroll: true });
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
      setMenu(false);
    };
    doc.addEventListener('pointerdown', fora);
    return () => doc.removeEventListener('pointerdown', fora);
  }, [menu]);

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

  const legendaDasMarcas = marcasNaLegenda(tam, celular);
  const ROTULO_DA_MARCA: Record<MarcaDaPalavra, string> = {
    nova: t('nova'),
    aprendendo: t('aprendendo'),
    sabe: t('você sabe'),
  };
  const salvasNaSessao = Object.keys(salvas).length;
  const palavrasAbertas = coluna || celular || gaveta;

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
  } as CSSProperties;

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
      data-encaixe={encaixe}
      style={estilo}
      onKeyDown={encaixe === 'janela' ? undefined : teclar}
    >
      <div className="le-topo" role="toolbar" aria-label={t('Controles da legenda')}>
        <span className="le-estado" role="status">
          {pausado ? t('Pausada') : t('Ao vivo')}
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
          if (c === 'pausar')
            return (
              <button
                key={c}
                type="button"
                className="le-ic"
                data-controle={c}
                aria-pressed={pausado}
                aria-label={pausado ? t('Continuar (Espaço)') : t('Pausar (Espaço)')}
                title={pausado ? t('Continuar (Espaço)') : t('Pausar (Espaço)')}
                onClick={alternarPausa}
              >
                {pausado ? <Play aria-hidden /> : <Pause aria-hidden />}
              </button>
            );
          if (c === 'palavras')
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
                  setMenu(false);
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
          if (c === 'mais')
            return (
              <button
                key={c}
                type="button"
                className="le-ic"
                data-controle={c}
                aria-expanded={menu}
                aria-controls="le-menu"
                aria-label={t('Mais opções')}
                title={t('Mais opções')}
                onClick={() => {
                  setGaveta(false);
                  setMenu((m) => !m);
                }}
              >
                <Ellipsis aria-hidden />
              </button>
            );
          return (
            <button
              key={c}
              type="button"
              className="le-ic"
              data-controle={c}
              aria-label={t('Fechar as legendas flutuantes')}
              title={t('Fechar')}
              onClick={aoFechar}
            >
              <X aria-hidden />
            </button>
          );
        })}
      </div>

      {menu && (
        <div ref={menuRef} id="le-menu" className="le-menu" role="group" aria-label={t('Mais opções')}>
          <div className="le-menu-letra">
            <span>{t('Letra')}</span>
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
          {aoVoltarAoApp && (
            <button
              type="button"
              className="le-menu-item"
              onClick={() => {
                setMenu(false);
                aoVoltarAoApp();
              }}
            >
              <ExternalLink aria-hidden /> {t('Voltar ao Frasy')}
            </button>
          )}
          <p className="le-menu-atalhos">
            {t('Atalhos: Espaço pausa, + e − mudam a letra, End volta ao fim, Esc fecha.')}
          </p>
        </div>
      )}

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
          <EstadoVazio escuta={escuta} />
        ) : (
          <ol className="le-falas">
            {aVista.map((f, i) => {
              const anterior = aVista[i - 1];
              const atual = !!f.parcial && !pausado;
              const mostrarQuem = !!f.quem && f.quem !== anterior?.quem;
              return (
                <li key={f.id} className={atual ? 'le-item atual' : 'le-item'} data-fala={f.id}>
                  {(mostrarQuem || atual) && (
                    <p className="le-meta">
                      {mostrarQuem ? f.quem : ''}
                      {atual && <span className="le-falando">{t('falando…')}</span>}
                    </p>
                  )}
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
                  {f.traducao && (
                    <p className="le-t">
                      <TextoComOcultas texto={f.traducao} />
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {novas > 0 && (
        <button type="button" className="le-novas" onClick={irAoFim} title={t('Voltar ao fim (End)')}>
          {tp(novas, '{n} nova', '{n} novas')} <ArrowDown aria-hidden />
        </button>
      )}

      {listaDePalavras}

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
