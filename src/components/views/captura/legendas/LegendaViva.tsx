import '../../../../styles/legendaEstudo.css';
import '../../../../styles/sinalFlutuante.css';
import '../../../../styles/legendaViva.css';

import {
  AArrowDown,
  AArrowUp,
  ArrowDown,
  Bookmark,
  Clapperboard,
  Ellipsis,
  ExternalLink,
  History,
  Mic,
  Pause,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import {
  type CSSProperties,
  type KeyboardEvent as KeyboardEventDoReact,
  type MouseEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { encolhe, formaDaJanela, letrasQueCabem } from '../../../../core/legendas/formaDaJanela';
import type { Tamanho } from '../../../../core/legendas/janelaFlutuante';
import {
  chaveDaPalavraDaSessao,
  ESCALA,
  estaNoFim,
  type Exibicao,
  MOSTRAR,
  type OQueMostrar,
  proximaEscala,
  proximaExibicao,
} from '../../../../core/legendas/legendaEstudo';
import {
  comVozCerta,
  contextoDaFala,
  fimQueCabe,
  minhaFalaDaVez,
  separarVozes,
} from '../../../../core/legendas/minhaVez';
import { usePalavrasDaCaptura } from '../../../../hooks/usePalavrasDaCaptura';
import { useFalasComParcialVivo } from '../../../../lib/captura/parcialVivo';
import { t, tp } from '../../../../lib/i18n';
import { direcaoDoTexto } from '../../../../lib/languages';
import { useHistoricoDaSessao } from '../../../../lib/legendas/historicoDaSessao';
import { redimensionarJanela } from '../../../../lib/legendas/janelaDoNavegador';
import {
  gravarPreferenciasDaLegendaEstudo,
  lerPreferenciasDaLegendaEstudo,
  type PreferenciasDaLegendaEstudo,
} from '../../../../lib/legendas/preferenciasDaLegendaEstudo';
import { useDesenhoDaPalavra } from '../../../../lib/sinal/palavras';
import { useObjetoDaFala } from '../../../../lib/sinal/useObjetoDaFala';
import MinhaVez, { type ConfigDaMinhaVez } from '../minhaVez/MinhaVez';
import HistoricoDaLegenda, { type FalaNoHistorico } from './HistoricoDaLegenda';
import type { PropsDaLegendaEstudo } from './LegendaEstudo';
import type { LegendaAoVivo } from './LinhaDaLegenda';
import { confirmadosDa, limparPalavra, PalavrasDaFala, useMedida, useSemSom } from './pecasDaLegenda';
import SeloDaJanela, { type CenaDoSelo } from './SeloDaJanela';
import { TextoComOcultas } from './TextoComOcultas';

export type PropsDaLegendaViva = Omit<PropsDaLegendaEstudo, 'encaixe' | 'etiquetador'> & {
  encaixe: 'janela' | 'painel';
  /** O par da captura, a voz e o assistente. */
  config: ConfigDaMinhaVez;
  /** O som do computador entra (o microfone é a pessoa)? Só com o microfone, ver `comVozCerta`. */
  vozesSeparadas: boolean;
};

/** A palavra que a pessoa tocou, com o que se sabe dela. */
interface PalavraEmFoco {
  palavra: string;
  frase: string;
  lang?: string;
  /** `null` = consultando; `''` = sem tradução. */
  traducao: string | null;
}

const PACIENCIA_MS = 8000;
/** O espaço que a tira pede para o menu e o histórico, e devolve ao fechar. */
const ESPACO: Tamanho = { largura: 440, altura: 380 };
const rotuloDoMostrar = (m: OQueMostrar): string =>
  m === 'os-dois' ? t('Os dois') : m === 'original' ? t('Original') : t('Tradução');

function useSemRede(): boolean {
  const [sem, setSem] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    const ver = () => setSem(navigator.onLine === false);
    window.addEventListener('online', ver);
    window.addEventListener('offline', ver);
    return () => {
      window.removeEventListener('online', ver);
      window.removeEventListener('offline', ver);
    };
  }, []);
  return sem;
}

/**
 * A JANELA FLUTUANTE COM A CARA DO TEMA (openspec `janela-viva`; protótipo aprovado pelo dono em 30/12/2026). A mesma letra, as mesmas
 * cores e as mesmas partículas do app, em quatro formas que a própria janela escolhe pelo tamanho (`formaDaJanela`).
 *
 * TRÊS REGRAS: o original e a tradução da MESMA fala andam juntos; nada fica por cima do texto; e os desenhos são da pessoa — um toque
 * (ou a tecla D) os desliga, e o motor deles para de verdade. "Só a frase" (C) é o modo de ver filme.
 *
 * O que vem do computador e o que a pessoa fala são lidos em lugares diferentes: a fala dela abre "Diga assim" (`MinhaVez`).
 */
export default function LegendaViva({
  falas: doEstado,
  aoFechar,
  encaixe,
  aoConsultarPalavra,
  aoOuvir,
  aoSalvarPalavra,
  escuta,
  aoVoltarAoApp,
  aoMudarPausa,
  config,
  vozesSeparadas,
}: PropsDaLegendaViva) {
  const falasVivas = useFalasComParcialVivo(doEstado);
  const raiz = useRef<HTMLDivElement>(null);
  const medida = useMedida(raiz);
  const forma = formaDaJanela(medida);
  const tira = forma === 'tira';
  const dono = useCallback(() => raiz.current?.ownerDocument.defaultView ?? window, []);

  const [prefs, setPrefs] = useState<PreferenciasDaLegendaEstudo>(lerPreferenciasDaLegendaEstudo);
  const mudarPrefs = useCallback((p: Partial<PreferenciasDaLegendaEstudo>) => {
    gravarPreferenciasDaLegendaEstudo(p);
    setPrefs((a) => ({ ...a, ...p }));
  }, []);
  const mudarLetra = (passo: 1 | -1) => mudarPrefs({ escala: proximaEscala(prefs.escala, passo) });
  const { cinema } = prefs;
  const comDesenhos = prefs.desenhos && !cinema;

  /* ── AS VOZES: a dos outros é a legenda; a da pessoa tem o lugar dela. Pausar congela as duas. ── */
  const comTexto = useMemo(
    () =>
      comVozCerta(
        falasVivas.filter((f) => f.original.trim()),
        vozesSeparadas,
        config.langDaPessoa,
      ),
    [falasVivas, vozesSeparadas, config.langDaPessoa],
  );
  const [congeladas, setCongeladas] = useState<LegendaAoVivo[] | null>(null);
  const pausado = congeladas !== null;
  const aVista = congeladas ?? comTexto;
  const { deles, minha } = useMemo(() => separarVozes(aVista), [aVista]);
  const daVez = useMemo(
    () => (minha ? minhaFalaDaVez(aVista, config.langDaPessoa) : null),
    [aVista, minha, config.langDaPessoa],
  );
  useEffect(() => aoMudarPausa?.(pausado), [pausado, aoMudarPausa]);

  /* A fala fica o tempo de leitura dela antes de ceder o lugar (a mesma regra da faixa). */
  const mudou = useRef(new Map<string, { sig: string; em: number }>());
  const fila = useMemo(() => {
    const agora = Date.now();
    return deles.map((f) => {
      const sig = `${f.original}\u0000${f.traducao}\u0000${f.parcial ? 1 : 0}`;
      let r = mudou.current.get(f.id);
      if (!r || r.sig !== sig) mudou.current.set(f.id, (r = { sig, em: agora }));
      return { id: f.id, final: !f.parcial, texto: `${f.original} ${f.traducao}`, mudouEm: r.em };
    });
  }, [deles]);
  const filaRef = useRef(fila);
  filaRef.current = fila;
  const [exibicao, setExibicao] = useState<Exibicao>({ id: null, desde: 0 });
  const [foco, setFoco] = useState<PalavraEmFoco | null>(null);
  const segurar = useRef(false);
  segurar.current = !!foco || pausado;
  useEffect(() => {
    const passo = () =>
      setExibicao((e) => {
        const n = proximaExibicao(filaRef.current, e, Date.now(), segurar.current);
        return n.id === e.id && n.desde === e.desde ? e : n;
      });
    passo();
    const win = dono();
    const id = win.setInterval(passo, 250);
    return () => win.clearInterval(id);
  }, [dono]);
  const fala = deles.find((f) => f.id === exibicao.id) ?? deles.at(-1);

  /* A vez da pessoa: a fala dela toma o lugar enquanto ninguém responde; depois vira um botão que a traz de volta. */
  const [fechada, setFechada] = useState<string | null>(null);
  const [reaberta, setReaberta] = useState<string | null>(null);
  const responderam =
    !!daVez && aVista.findIndex((f) => f.id === daVez.id) < aVista.findIndex((f) => f.id === deles.at(-1)?.id);
  const temVez = !!daVez && fechada !== daVez.id;
  const vezAberta = temVez && (!responderam || reaberta === daVez.id);
  const cabemAsDuas = forma === 'coluna' || forma === 'grande';
  const soAVez = vezAberta && !cabemAsDuas;
  /* Com a frase a dizer aberta, o lugar do desenho é do texto. */
  const comSelo = comDesenhos && !vezAberta;

  /* ── AS PALAVRAS QUE VALEM (as mesmas do Ao vivo) e a que a pessoa tocou. ── */
  const { palavras } = usePalavrasDaCaptura(
    useMemo(
      () => deles.map((f) => ({ id: f.id, isPartial: !!f.parcial, originalText: f.original, lang: f.lang })),
      [deles],
    ) as Parameters<typeof usePalavrasDaCaptura>[0],
    config.langDaConversa,
    config.langDaPessoa,
    !cinema,
  );
  const valem = useMemo(() => new Set(palavras.map((p) => p.palavra.toLocaleLowerCase())), [palavras]);
  const marcaDe = useCallback(
    (p: string) => (valem.has(p.toLocaleLowerCase()) ? ('nova' as const) : undefined),
    [valem],
  );
  const [aviso, setAviso] = useState('');
  const [festa, setFesta] = useState(0);
  const [guardadas, setGuardadas] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!aviso) return;
    const id = setTimeout(() => setAviso(''), 2600);
    return () => clearTimeout(id);
  }, [aviso]);
  const focar = (palavra: string, frase: string, lang?: string) => {
    if (foco?.palavra === palavra) return setFoco(null);
    const sabida = palavras.find((p) => p.palavra.toLocaleLowerCase() === palavra.toLocaleLowerCase())?.traducao;
    setFoco({ palavra, frase, lang, traducao: sabida || (aoConsultarPalavra ? null : '') });
  };
  const consultando = foco?.traducao === null ? foco.palavra : null;
  useEffect(() => {
    if (!consultando || !foco || !aoConsultarPalavra) return;
    let vivo = true;
    const pronto = (traducao: string) => {
      if (vivo) setFoco((f) => (f?.palavra === consultando ? { ...f, traducao } : f));
      vivo = false;
    };
    const desistir = setTimeout(() => pronto(''), PACIENCIA_MS);
    aoConsultarPalavra(foco.palavra, foco.frase, foco.lang).then(
      (r) => pronto(r.traducao || ''),
      () => pronto(''),
    );
    return () => {
      vivo = false;
      clearTimeout(desistir);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma consulta por palavra
  }, [consultando, aoConsultarPalavra]);
  const guardar = async (item: { palavra: string; frase?: string; lang?: string; traducao?: string }) => {
    if (!aoSalvarPalavra) return;
    try {
      const msg = await aoSalvarPalavra(item);
      setGuardadas((g) => ({ ...g, [item.palavra]: msg }));
      setAviso(msg);
      setFesta((n) => n + 1);
    } catch {
      setAviso(t('Não deu para salvar agora.'));
    }
  };

  /* ── O SELO: a palavra tocada, o que acabou de ser dito, ou a forma do tema ouvindo. ── */
  const objeto = useObjetoDaFala(
    comDesenhos && fala && !pausado
      ? { id: fala.id, texto: fala.original, lang: fala.lang ?? config.langDaConversa }
      : null,
  );
  const desenhoDoFoco = useDesenhoDaPalavra(foco?.palavra, foco?.lang ?? config.langDaConversa, foco?.frase);
  const cena: CenaDoSelo = foco
    ? desenhoDoFoco
      ? { tipo: 'desenho', nome: desenhoDoFoco }
      : { tipo: 'texto', texto: foco.palavra }
    : objeto
      ? { tipo: 'desenho', nome: objeto.nome }
      : { tipo: 'som' };

  /* ── O QUE ABRE POR CIMA: na tira a janela cresce no próprio clique e volta ao fechar. ── */
  const [menu, setMenu] = useState(false);
  const [historicoAberto, setHistoricoAberto] = useState(false);
  const antes = useRef<Tamanho | null>(null);
  const pedirEspaco = () => {
    if (encaixe !== 'janela' || !tira || antes.current) return;
    const win = dono();
    antes.current = { largura: win.innerWidth, altura: win.innerHeight };
    redimensionarJanela(win, {
      largura: Math.max(win.innerWidth, ESPACO.largura),
      altura: Math.max(win.innerHeight, ESPACO.altura),
    });
  };
  const devolverEspaco = () => {
    const t0 = antes.current;
    antes.current = null;
    if (t0) redimensionarJanela(dono(), t0);
  };
  const abrirMenu = (sim: boolean) => {
    if (sim) pedirEspaco();
    else devolverEspaco();
    setMenu(sim);
  };
  const abrirHistorico = (sim: boolean) => {
    if (sim) pedirEspaco();
    else devolverEspaco();
    setMenu(false);
    setHistoricoAberto(sim);
  };

  const historico = useHistoricoDaSessao();
  const daSessao: FalaNoHistorico[] = useMemo(() => {
    const ids = new Set(historico.map((f) => f.id));
    return [...historico, ...comTexto.filter((f) => !f.parcial && !ids.has(f.id))];
  }, [historico, comTexto]);

  /* A lista da coluna: as de antes, seguindo o fim enquanto a pessoa não rola para cima. */
  const anteriores = useMemo(() => {
    const i = deles.findIndex((f) => f.id === fala?.id);
    return deles.slice(0, i < 0 ? deles.length : i).filter((f) => !f.parcial);
  }, [deles, fala?.id]);
  const lista = useRef<HTMLOListElement>(null);
  const [marco, setMarco] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = lista.current;
    if (el && marco === null) el.scrollTop = el.scrollHeight;
  }, [anteriores, marco, forma]);
  const novas = marco === null ? 0 : Math.max(0, anteriores.length - marco);

  const alternarPausa = () => setCongeladas((c) => (c ? null : comTexto));
  const teclar = (e: KeyboardEvent | KeyboardEventDoReact) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const alvo = e.target as HTMLElement | null;
    if (alvo?.closest?.('input,select,textarea')) return;
    const k = e.key.toLowerCase();
    if (k === ' ') {
      if (alvo?.closest?.('button')) return;
      alternarPausa();
    } else if (k === 'd') mudarPrefs({ desenhos: !prefs.desenhos });
    else if (k === 'c') mudarPrefs({ cinema: !cinema });
    else if (k === 'h') abrirHistorico(!historicoAberto);
    else if (k === '+' || k === '=') mudarLetra(1);
    else if (k === '-') mudarLetra(-1);
    else if (k === 'escape' && (menu || historicoAberto || foco)) {
      if (historicoAberto) abrirHistorico(false);
      else if (menu) abrirMenu(false);
      else setFoco(null);
    } else return;
    e.preventDefault();
  };
  const teclarRef = useRef(teclar);
  teclarRef.current = teclar;
  /* Na PiP o foco costuma ficar no `body` dela, fora da árvore do React. No painel, só a própria caixa. */
  useEffect(() => {
    if (encaixe !== 'janela') return;
    const doc = raiz.current?.ownerDocument;
    if (!doc) return;
    const ouvir = (e: KeyboardEvent) => teclarRef.current(e);
    doc.addEventListener('keydown', ouvir);
    return () => doc.removeEventListener('keydown', ouvir);
  }, [encaixe]);

  /* ── O ESTADO, e o que a janela diz quando não há fala. ── */
  const semSom = useSemSom(escuta, comTexto.length > 0, dono);
  const semRede = useSemRede();
  const parada = escuta ? !escuta.gravando : false;
  const estado = pausado
    ? t('Pausada')
    : parada
      ? t('Parada')
      : semRede
        ? t('Sem internet')
        : semSom !== null
          ? t('Sem som há {n} s', { n: semSom })
          : t('Ouvindo');
  const recado =
    parada && !fala
      ? { titulo: t('A legenda está parada.'), texto: t('Volte ao Frasy para começar de novo.') }
      : !fala
        ? semRede
          ? { titulo: t('Sem internet.'), texto: t('O que roda no aparelho continua. O resto volta com a rede.') }
          : { titulo: t('Esperando a voz.'), texto: t('A legenda aparece quando alguém falar.') }
        : null;

  /* Leitor de tela: só a fala fechada dos outros, nunca cada parcial. */
  const ultima = useMemo(() => deles.filter((f) => !f.parcial).at(-1), [deles]);
  const anunciada = useRef(ultima?.id);
  const [anuncio, setAnuncio] = useState('');
  useEffect(() => {
    if (!ultima || pausado || anunciada.current === ultima.id) return;
    anunciada.current = ultima.id;
    setAnuncio(ultima.traducao || ultima.original);
  }, [ultima, pausado]);

  const comOriginal = prefs.mostrar !== 'traducao' || !fala?.traducao;
  const comTraducao = prefs.mostrar !== 'original';
  const cabem = letrasQueCabem(forma, medida);
  const original = fala ? fimQueCabe(fala.original, cabem) : '';
  const cortou = fala ? fala.original.trim().length - (original.length - (original.startsWith('… ') ? 2 : 0)) : 0;
  const traducao = fala?.traducao ? fimQueCabe(fala.traducao, Math.round(cabem * 1.15)) : '';
  const estilo = {
    '--jv-k': prefs.escala * (tira ? 1 : encolhe(original.length)),
  } as CSSProperties;
  const tocar = (e: MouseEvent<HTMLElement>, f: LegendaAoVivo) => {
    const palavra = (e.target as HTMLElement).closest<HTMLElement>('[data-palavra]')?.dataset.palavra;
    if (palavra) focar(limparPalavra(palavra), f.original, f.lang);
  };

  return (
    <div
      ref={raiz}
      id="leg-flut"
      className="jv"
      role="region"
      aria-label={t('Legendas flutuantes')}
      tabIndex={-1}
      data-forma={forma}
      data-encaixe={encaixe}
      data-cinema={cinema ? '' : undefined}
      data-sem-desenhos={comSelo ? undefined : ''}
      data-vez={soAVez ? '' : undefined}
      data-estado={pausado ? 'pausa' : parada || semSom !== null || semRede ? 'quieto' : 'vivo'}
      style={estilo}
      onKeyDown={encaixe === 'painel' ? teclar : undefined}
    >
      <div className="jv-agora">
        {comSelo && <SeloDaJanela raiz={raiz} cena={cena} festeja={festa} className="jv-selo" />}
        {soAVez && daVez ? (
          <MinhaVez
            fala={daVez}
            contexto={contextoDaFala(aVista, daVez.id)}
            config={config}
            aoFechar={() => (responderam ? setReaberta(null) : setFechada(daVez.id))}
          />
        ) : recado ? (
          <div className="jv-fala">
            <p className="jv-o">{recado.titulo}</p>
            <p className="jv-t">{recado.texto}</p>
            {parada && aoVoltarAoApp && (
              <button type="button" className="jv-b" onClick={aoVoltarAoApp}>
                {t('Voltar ao Frasy')}
              </button>
            )}
          </div>
        ) : (
          fala && (
            <div className="jv-fala" key={fala.id}>
              {comOriginal && (
                <p
                  className="jv-o"
                  lang={fala.lang || undefined}
                  dir={fala.lang ? direcaoDoTexto(fala.lang) : undefined}
                  onClick={(e) => tocar(e, fala)}
                >
                  <PalavrasDaFala
                    texto={original}
                    confirmados={confirmadosDa(fala) - Math.max(0, cortou) + (cortou > 0 ? 2 : 0)}
                    lang={fala.lang ?? ''}
                    marcaDe={marcaDe}
                    foco={foco ? chaveDaPalavraDaSessao(foco.palavra) : ''}
                  />
                </p>
              )}
              {comTraducao && (
                <p className="jv-t" data-espera={traducao ? undefined : ''}>
                  <TextoComOcultas texto={traducao || '…'} />
                </p>
              )}
            </div>
          )
        )}
        {/* a linha da palavra tocada tem lugar próprio: abre sem empurrar a frase */}
        {!cinema && !soAVez && !recado && (
          <div className="jv-linha">
            {foco ? (
              <>
                <b lang={foco.lang}>{foco.palavra}</b>
                <span>{foco.traducao === null ? t('Consultando…') : foco.traducao || t('Sem tradução')}</span>
                {aoOuvir && (
                  <button type="button" onClick={() => aoOuvir(foco.palavra, foco.lang, false)}>
                    {t('Ouvir')}
                  </button>
                )}
                {aoSalvarPalavra && (
                  <button
                    type="button"
                    className="p"
                    disabled={!!guardadas[foco.palavra]}
                    onClick={() => void guardar({ ...foco, traducao: foco.traducao || undefined })}
                  >
                    {guardadas[foco.palavra] ? t('Guardada') : t('Guardar')}
                  </button>
                )}
              </>
            ) : (
              temVez &&
              !tira &&
              daVez &&
              !vezAberta && (
                <button type="button" className="jv-volta-a-vez" onClick={() => setReaberta(daVez.id)}>
                  <Mic aria-hidden /> <span>{daVez.traducao || daVez.original}</span>
                </button>
              )
            )}
          </div>
        )}
      </div>

      {forma === 'coluna' && !cinema && (
        <section className="jv-antes" aria-label={t('Falas anteriores')}>
          <ol
            ref={lista}
            tabIndex={0}
            onScroll={(e) => {
              const fim = estaNoFim(e.currentTarget);
              setMarco((m) => (fim ? null : (m ?? anteriores.length)));
            }}
          >
            {anteriores.map((f) => (
              <li key={f.id} lang={f.lang || undefined} onClick={(e) => tocar(e, f)}>
                <PalavrasDaFala
                  texto={f.original}
                  confirmados={f.original.length}
                  lang={f.lang ?? ''}
                  marcaDe={() => undefined}
                  foco=""
                />
                {f.traducao && (
                  <span lang={config.langDaPessoa}>
                    <TextoComOcultas texto={f.traducao} />
                  </span>
                )}
              </li>
            ))}
          </ol>
          {novas > 0 && (
            <button type="button" className="jv-novas" onClick={() => setMarco(null)}>
              {tp(novas, '{n} nova', '{n} novas')} <ArrowDown aria-hidden />
            </button>
          )}
        </section>
      )}
      {cabemAsDuas && vezAberta && daVez && !cinema && (
        <div className="jv-vez">
          <MinhaVez
            fala={daVez}
            contexto={contextoDaFala(aVista, daVez.id)}
            config={config}
            aoFechar={() => setFechada(daVez.id)}
          />
        </div>
      )}
      {forma === 'grande' && !cinema && (
        <aside className="jv-palavras" aria-label={t('Palavras desta sessão')}>
          <h2>{t('Palavras de agora')}</h2>
          {palavras.length ? (
            <ul>
              {palavras.slice(0, 12).map((p) => (
                <li key={p.chave}>
                  <button
                    type="button"
                    aria-pressed={foco?.palavra === p.palavra}
                    onClick={() => focar(p.palavra, p.frase, p.lang)}
                  >
                    <b lang={p.lang}>{p.palavra}</b>
                    <small>{p.traducao}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>{t('As palavras que valem guardar aparecem aqui.')}</p>
          )}
        </aside>
      )}

      <footer className="jv-pe">
        <span className="jv-estado" role="status">
          <i aria-hidden />
          <b>{aviso || estado}</b>
        </span>
        <div role="toolbar" aria-label={t('Controles da legenda')}>
          <button
            type="button"
            aria-label={pausado ? t('Continuar (Espaço)') : t('Pausar (Espaço)')}
            title={pausado ? t('Continuar (Espaço)') : t('Pausar (Espaço)')}
            onClick={alternarPausa}
          >
            {pausado ? <Play aria-hidden /> : <Pause aria-hidden />}
          </button>
          {tira && temVez && daVez && !vezAberta && !cinema && (
            <button
              type="button"
              aria-label={t('Voltar à sua vez')}
              title={t('Voltar à sua vez')}
              onClick={() => setReaberta(daVez.id)}
            >
              <Mic aria-hidden />
            </button>
          )}
          {aoSalvarPalavra && fala && !fala.parcial && (
            <button
              type="button"
              aria-label={t('Guardar a frase')}
              title={t('Guardar a frase')}
              onClick={() =>
                void guardar({ palavra: fala.original, lang: fala.lang, traducao: fala.traducao || undefined })
              }
            >
              <Bookmark aria-hidden />
            </button>
          )}
          <button
            type="button"
            data-controle="desenhos"
            aria-pressed={prefs.desenhos}
            aria-label={t('Desenhos e partículas (D)')}
            title={
              prefs.desenhos
                ? t('Desligar os desenhos e as partículas (D)')
                : t('Ligar os desenhos e as partículas (D)')
            }
            onClick={() => mudarPrefs({ desenhos: !prefs.desenhos, ...(prefs.desenhos ? {} : { cinema: false }) })}
          >
            <Sparkles aria-hidden />
          </button>
          <button
            type="button"
            aria-expanded={menu}
            aria-label={t('Mais opções')}
            title={t('Mais opções')}
            onClick={() => abrirMenu(!menu)}
          >
            <Ellipsis aria-hidden />
          </button>
          {encaixe === 'painel' && (
            <button
              type="button"
              aria-label={t('Fechar as legendas flutuantes')}
              title={t('Fechar')}
              onClick={aoFechar}
            >
              <X aria-hidden />
            </button>
          )}
        </div>
      </footer>

      {menu && (
        <div className="jv-menu" role="group" aria-label={t('Mais opções')}>
          <div className="jv-menu-letra">
            <span>{t('Letra')}</span>
            <button
              type="button"
              aria-label={t('Letra menor (−)')}
              disabled={prefs.escala <= ESCALA.min}
              onClick={() => mudarLetra(-1)}
            >
              <AArrowDown aria-hidden />
            </button>
            <output>{Math.round(prefs.escala * 100)}%</output>
            <button
              type="button"
              aria-label={t('Letra maior (+)')}
              disabled={prefs.escala >= ESCALA.max}
              onClick={() => mudarLetra(1)}
            >
              <AArrowUp aria-hidden />
            </button>
          </div>
          <div className="jv-menu-seg" role="group" aria-label={t('Mostrar')}>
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
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.desenhos}
            onClick={() => mudarPrefs({ desenhos: !prefs.desenhos })}
          >
            <Sparkles aria-hidden /> {t('Desenhos e partículas')} <kbd>D</kbd>
          </button>
          <button type="button" role="switch" aria-checked={cinema} onClick={() => mudarPrefs({ cinema: !cinema })}>
            <Clapperboard aria-hidden /> {t('Só a frase')} <kbd>C</kbd>
          </button>
          <button type="button" onClick={() => abrirHistorico(true)}>
            <History aria-hidden /> {t('Histórico desta sessão')} <kbd>H</kbd>
          </button>
          {aoVoltarAoApp && (
            <button
              type="button"
              onClick={() => {
                abrirMenu(false);
                aoVoltarAoApp();
              }}
            >
              <ExternalLink aria-hidden /> {t('Voltar ao Frasy')}
            </button>
          )}
          <button type="button" className="jv-menu-fecha" onClick={() => abrirMenu(false)}>
            {t('Pronto')}
          </button>
        </div>
      )}
      {historicoAberto && (
        <div className="le-raiz jv-historico">
          <HistoricoDaLegenda
            falas={daSessao}
            aoFechar={() => abrirHistorico(false)}
            aoCopiar={(texto) =>
              void (dono().navigator.clipboard?.writeText(texto) ?? Promise.reject()).then(
                () => setAviso(t('Copiado')),
                () => setAviso(t('Não deu para copiar aqui.')),
              )
            }
          />
        </div>
      )}
      <p className="jv-anuncio" aria-live="polite">
        {anuncio}
      </p>
    </div>
  );
}

/** A mesma janela, dentro da página: onde o navegador não abre uma por cima de tudo (Firefox). */
export function LegendaVivaNoApp(props: Omit<PropsDaLegendaViva, 'encaixe'>) {
  return createPortal(
    <div className="jv-painel">
      <LegendaViva {...props} encaixe="painel" />
    </div>,
    document.body,
  );
}
