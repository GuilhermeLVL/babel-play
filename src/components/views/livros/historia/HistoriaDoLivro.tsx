import '../../../../styles/historia.css';

import {
  ChevronLeft,
  ChevronRight,
  Languages,
  ListVideo,
  Mic,
  Pause,
  Play,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { partirNaPalavra } from '../../../../core/historia/jogo';
import {
  type EpisodioDaHistoria,
  type PacoteDaHistoria,
  type TrechoDaHistoria,
  vozDoEpisodio,
} from '../../../../core/historia/tipos';
import { empilharCamada } from '../../../../lib/camadasDeEscape';
import { criarNarrador, type Narrador } from '../../../../lib/historia/narrador';
import { carregarHistoria } from '../../../../lib/historia/pacotes';
import type { AlvoNaTela, EspacoLivre, Palco } from '../../../../lib/historia/palco';
import type { TomDoPalco } from '../../../../lib/historia/palcoEmBolinhas';
import {
  capituloAtual,
  chaveDoCapitulo,
  gravarJeito,
  gravarProgresso,
  lerJeito,
  lerProgresso,
} from '../../../../lib/historia/progresso';
import { criarTocador, type EstadoDoTocador, type Tocador } from '../../../../lib/historia/tocador';
import { t } from '../../../../lib/i18n';
import { useLangConfig } from '../../../../lib/langConfig';
import { movimentoReduzido } from '../../../../lib/movimento/reduzido';
import { aoMudarOTema, coresDoTema } from '../../../../lib/sinal/coresDoTema';
import DesenhoParado from './DesenhoParado';
import FimDoEpisodio from './FimDoEpisodio';
import InteracaoDoTrecho, { moverAlvos } from './InteracaoDoTrecho';
import JogoDoEpisodio from './JogoDoEpisodio';
import MenuDeEpisodios from './MenuDeEpisodios';
import TextoDoTrecho from './TextoDoTrecho';

type Modo = 'carregando' | 'erro' | 'menu' | 'ler' | 'jogo' | 'fim' | 'fim-do-resumo';
/** O episódio aberto: o número dele, ou o resumo animado. */
type Aberto = number | 'resumo';

const PARADO: EstadoDoTocador = { trecho: 0, palavra: -1, tocando: false, semAudio: false };

const abertura = (p: PacoteDaHistoria): TrechoDaHistoria => ({
  ...p.episodios[0].trechos[0],
  foco: undefined,
  clima: 0.12,
});

/** O véu da folha começa um pouco acima dela (`.hq-folha::before`): o desenho termina antes dele. */
const VEU = 26;
/** O que sobra acima da folha aberta (menu, jogo, fim). O desenho cabe inteiro aí, seja a folha alta ou baixa. */
function espacoAcimaDaFolha(caixa: HTMLElement | null): EspacoLivre | null {
  const folha = caixa?.querySelector('.hq-folha');
  if (!folha) return null;
  const topo = innerWidth < 760 ? (caixa?.querySelector('.hq-topo')?.getBoundingClientRect().bottom ?? 64) : 14;
  return { topo: Math.round(topo), base: Math.round(folha.getBoundingClientRect().top - VEU) };
}

/**
 * A SAÍDA: o canvas não se copia, então fica só o papel da história, que se apaga e devolve o livro. Se a tela não fechou
 * de verdade (o `StrictMode` monta duas vezes), ela ainda está na página e nada acontece.
 */
function descerOPano() {
  const tela = document.querySelector<HTMLElement>('.hq');
  if (!tela || movimentoReduzido()) return;
  const pano = document.createElement('div');
  pano.className = 'hq-pano';
  pano.style.background = getComputedStyle(tela).backgroundColor;
  queueMicrotask(() => {
    if (tela.isConnected) return;
    document.body.append(pano);
    pano.addEventListener('animationend', () => pano.remove());
    setTimeout(() => pano.remove(), 600);
  });
}

/**
 * O LIVRO EM HISTÓRIA ANIMADA (openspec `livro-em-historia`; flag `livro_em_historia`): o capítulo inteiro, palavra por
 * palavra, contado em episódios de poucos minutos, com partículas que formam cada cena no ritmo da voz e um jogo curto no
 * fim. Tela cheia por cima do app. O desenho é apoio: sem WebGL 2 a cena vira imagem parada, e sem imagem o texto, a voz e
 * o jogo seguem iguais.
 */
export default function HistoriaDoLivro({
  livroId,
  capitulos,
  aoFechar,
  aoLer,
}: {
  livroId: string;
  /** A pasta de cada capítulo já animado, na ordem. */
  capitulos: string[];
  aoFechar: () => void;
  aoLer: () => void;
}) {
  const [capitulo, setCapitulo] = useState(() => capituloAtual(livroId, capitulos.length));
  /* Trocar de capítulo refaz a tela inteira: só a primeira chega esmaecendo, senão o livro piscaria por trás. */
  const [chegando, setChegando] = useState(true);
  useLayoutEffect(() => () => descerOPano(), []);
  return (
    <CapituloDaHistoria
      key={capitulo}
      livroId={chaveDoCapitulo(livroId, capitulo)}
      pasta={capitulos[capitulo]}
      capitulo={capitulo}
      quantos={capitulos.length}
      chegando={chegando}
      aoTrocarDeCapitulo={(c) => {
        setChegando(false);
        setCapitulo(c);
      }}
      aoFechar={aoFechar}
      aoLer={aoLer}
    />
  );
}

function CapituloDaHistoria({
  livroId,
  pasta,
  capitulo,
  quantos,
  chegando,
  aoTrocarDeCapitulo,
  aoFechar,
  aoLer,
}: {
  livroId: string;
  pasta: string;
  capitulo: number;
  quantos: number;
  /** A tela acabou de abrir por cima do app. */
  chegando: boolean;
  aoTrocarDeCapitulo: (capitulo: number) => void;
  aoFechar: () => void;
  aoLer: () => void;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const palco = useRef<Palco | null>(null);
  const narrador = useRef<Narrador | null>(null);
  const tocador = useRef<Tocador | null>(null);
  const alvos = useRef<(HTMLButtonElement | null)[]>([]);
  /** O trecho que está na tela, para refazer a cena quando a janela muda fora da leitura. */
  const emCena = useRef<TrechoDaHistoria | null>(null);
  const interacao = useRef<'nenhuma' | 'esperando' | 'respondida'>('nenhuma');

  const config = useLangConfig();
  const [pacote, setPacote] = useState<PacoteDaHistoria | null>(null);
  const [modo, setModo] = useState<Modo>('carregando');
  const [aberto, setAberto] = useState<Aberto>(0);
  const [estado, setEstado] = useState(PARADO);
  const [jeito, setJeito] = useState(lerJeito);
  const [progresso, setProgresso] = useState(() => lerProgresso(livroId));
  const [extras, setExtras] = useState(0);
  const [placar, setPlacar] = useState({ acertos: 0, total: 0 });
  const [semDesenho, setSemDesenho] = useState(false);
  /** Sem partículas: o que a imagem parada mostra fora da leitura (o menu, o jogo e o fim). */
  const [parada, setParada] = useState<TrechoDaHistoria | null>(null);

  const jeitoAtual = useRef(jeito);
  jeitoAtual.current = jeito;
  const progressoAtual = useRef(progresso);
  progressoAtual.current = progresso;

  const episodio: EpisodioDaHistoria | null = pacote
    ? aberto === 'resumo'
      ? pacote.resumo
      : pacote.episodios[aberto]
    : null;

  /* A cena fora da leitura é montada depois de a folha entrar na tela: é a altura dela que diz quanto espaço há. */
  const [cenaPedida, setCenaPedida] = useState<{ trecho: TrechoDaHistoria; ms?: number } | null>(null);
  const mostrar = useCallback((trecho: TrechoDaHistoria, ms?: number) => {
    emCena.current = trecho;
    if (!palco.current) setParada(trecho);
    setCenaPedida({ trecho, ms });
  }, []);
  useLayoutEffect(() => {
    if (!cenaPedida || emCena.current !== cenaPedida.trecho) return;
    const { trecho, ms } = cenaPedida;
    void palco.current?.mostrar(trecho, {
      muda: true,
      primeira: trecho.cena !== 'desenhos',
      ms,
      livre: espacoAcimaDaFolha(caixa.current),
    });
  }, [cenaPedida]);

  const guardarProgresso = useCallback(
    (p: typeof progresso) => {
      setProgresso(p);
      gravarProgresso(livroId, p);
    },
    [livroId],
  );

  /* ── entra: baixa o pacote e acende o palco ── */
  useEffect(() => {
    const corta = new AbortController();
    let vivo = true;
    const voz = criarNarrador();
    narrador.current = voz;
    const baixando = carregarHistoria(pasta, corta.signal);
    const opcoes = {
      pasta,
      cores: () => coresDoTema(caixa.current ?? document.body),
      parado: movimentoReduzido(),
      volume: voz.volume,
      aoMoverAlvos: (a: AlvoNaTela[]) => moverAlvos(alvos.current, a),
      /* o texto e os botões acompanham o papel da cena: claro de dia, azul-noite de noite */
      aoMudarOTom: ({ noite, papel }: TomDoPalco) => {
        if (!caixa.current) return;
        caixa.current.dataset.luz = noite ? 'noite' : 'dia';
        caixa.current.style.setProperty('--hq-papel', papel);
      },
    };
    const ligarPalco = baixando
      .then(async (p) => {
        if (!p.bolinhas || !tela.current) return null;
        const { criarPalcoEmBolinhas } = await import('../../../../lib/historia/palcoEmBolinhas');
        return vivo && tela.current ? criarPalcoEmBolinhas(tela.current, opcoes) : null;
      })
      .catch(() => null)
      .then(async (p) => {
        if (p || !vivo) return p;
        const { criarPalco } = await import('../../../../lib/historia/palco');
        return vivo && tela.current ? criarPalco(tela.current, opcoes) : null;
      })
      .catch(() => null)
      .then((p) => {
        if (!vivo) p?.encerrar();
        else palco.current = p;
        if (vivo && !p) setSemDesenho(true);
      });
    Promise.all([baixando, ligarPalco])
      .then(([p]) => {
        if (!vivo) return;
        setPacote(p);
        setModo('menu');
        mostrar(abertura(p), 1900);
        palco.current?.ritmo(true);
      })
      .catch(() => vivo && setModo('erro'));
    const largarTema = aoMudarOTema(() => palco.current?.pintar());
    return () => {
      vivo = false;
      corta.abort();
      largarTema();
      tocador.current?.encerrar();
      voz.encerrar();
      palco.current?.encerrar();
      palco.current = null;
    };
  }, [pasta, mostrar]);

  /* ── a janela mudou de tamanho: as cenas são montadas para a medida ── */
  useEffect(() => {
    let espera = 0;
    const medir = () => {
      clearTimeout(espera);
      espera = window.setTimeout(() => {
        palco.current?.medir();
        if (tocador.current && modo === 'ler') tocador.current.refazer();
        else if (emCena.current)
          void palco.current?.mostrar(emCena.current, {
            muda: true,
            primeira: false,
            ms: 700,
            livre: espacoAcimaDaFolha(caixa.current),
          });
      }, 260);
    };
    window.addEventListener('resize', medir);
    return () => {
      clearTimeout(espera);
      window.removeEventListener('resize', medir);
    };
  }, [modo]);

  /* ── a folha é modal: Esc fecha, o foco volta a quem abriu ── */
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    caixa.current?.focus({ preventScroll: true });
    const sair = empilharCamada(() => fechar.current());
    return () => {
      sair();
      antes?.focus?.({ preventScroll: true });
    };
  }, []);
  const prenderFoco = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !caixa.current) return;
    const lista = [...caixa.current.querySelectorAll<HTMLElement>('button:not(:disabled)')].filter(
      (b) => b.getClientRects().length > 0,
    );
    if (!lista.length) return;
    const [primeiro, ultimo] = [lista[0], lista[lista.length - 1]];
    if (e.shiftKey && (document.activeElement === primeiro || document.activeElement === caixa.current)) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primeiro.focus();
    }
  };

  /* ── abrir um episódio ── */
  const abrir = (qual: Aberto, de = 0) => {
    if (!pacote || !narrador.current) return;
    const ep = qual === 'resumo' ? pacote.resumo : pacote.episodios[qual];
    tocador.current?.encerrar();
    setAberto(qual);
    setExtras(0);
    setModo('ler');
    interacao.current = 'nenhuma';
    let ultimo = -1;
    const semPalco: Pick<Palco, 'mostrar' | 'preparar' | 'palavra' | 'ritmo'> = {
      mostrar: async (trecho, o) => palco.current?.mostrar(trecho, o),
      preparar: (trecho) => palco.current?.preparar(trecho),
      palavra: (n) => palco.current?.palavra(n),
      ritmo: (anda) => palco.current?.ritmo(anda),
    };
    const novo = criarTocador({
      episodio: ep,
      pasta,
      palco: semPalco,
      narrador: narrador.current,
      comVoz: () => jeitoAtual.current.voz,
      lingua: () => jeitoAtual.current.lingua,
      traducao: pacote.traducao,
      interacao: () => interacao.current,
      aoMudar: (e) => {
        setEstado(e);
        if (e.trecho === ultimo) return;
        ultimo = e.trecho;
        emCena.current = ep.trechos[e.trecho];
        interacao.current = ep.trechos[e.trecho].interacao ? 'esperando' : 'nenhuma';
        if (qual !== 'resumo') guardarProgresso({ ...progressoAtual.current, ep: qual, trecho: e.trecho });
      },
      aoAcabar: () => setModo(qual === 'resumo' ? 'fim-do-resumo' : 'jogo'),
    });
    tocador.current = novo;
    void novo.tocar(de);
  };

  const irPara = (i: number) => {
    if (!episodio) return;
    if (i >= episodio.trechos.length) {
      tocador.current?.pausar();
      setModo(aberto === 'resumo' ? 'fim-do-resumo' : 'jogo');
      return;
    }
    interacao.current = episodio.trechos[Math.max(0, i)].interacao ? 'esperando' : 'nenhuma';
    void tocador.current?.tocar(i);
  };
  const alternar = () => (estado.tocando ? tocador.current?.pausar() : void tocador.current?.tocar());
  const voltarAoMenu = () => {
    tocador.current?.encerrar();
    setModo('menu');
    if (pacote) mostrar(abertura(pacote), 1900);
  };
  const trocarJeito = (p: Partial<typeof jeito>) => {
    const novo = { ...jeito, ...p };
    setJeito(novo);
    jeitoAtual.current = novo;
    gravarJeito(novo);
    if (('voz' in p || 'lingua' in p) && estado.tocando) void tocador.current?.tocar();
  };

  const responderNoJogo = async (acertou: boolean, seguidas: number, i?: number) => {
    palco.current?.reagir(acertou, seguidas);
    setParada((p) => p && { ...p, desenhos: p.desenhos?.map((d) => ({ ...d, palavra: -1 })) });
    /* O jogo é da língua que se aprende: a frase sai sempre no original. */
    const voz = episodio && pacote ? vozDoEpisodio(episodio, 'original', pacote.traducao) : undefined;
    if (i == null || !voz || !jeito.voz || !episodio) return;
    await narrador.current?.falar({
      palavras: episodio.trechos[i].en.split(' '),
      gravacao: { url: pasta + voz.audio[i], tempos: voz.tempos[i], volume: voz.volume[i] },
      aoFalar: () => {},
    });
  };
  const acabarOJogo = (acertos: number, total: number) => {
    if (!pacote || aberto === 'resumo') return;
    const antes = progressoAtual.current;
    const ultimo = aberto === pacote.episodios.length - 1;
    guardarProgresso({
      ep: ultimo ? aberto : aberto + 1,
      trecho: 0,
      vistos: { ...antes.vistos, [aberto]: Math.max(antes.vistos[aberto] ?? 0, acertos) },
    });
    setPlacar({ acertos, total });
    setModo('fim');
    mostrar({ cena: 'desenhos', en: '', pt: '', clima: 0.4, desenhos: [{ d: pacote.trofeu, palavra: -1 }] });
    window.setTimeout(() => palco.current?.festejar(), 1500);
  };

  const teclas = (e: React.KeyboardEvent) => {
    prenderFoco(e);
    if (modo !== 'ler' || e.defaultPrevented) return;
    const noBotao = (e.target as HTMLElement).closest('button');
    if (e.key === 'ArrowRight') irPara(estado.trecho + 1);
    else if (e.key === 'ArrowLeft') irPara(estado.trecho - 1);
    else if (e.key === ' ' && !noBotao) {
      e.preventDefault();
      alternar();
    }
  };

  const trecho = modo === 'ler' ? episodio?.trechos[estado.trecho] : undefined;
  const temDublagem = !!pacote && !!episodio?.vozes[pacote.traducao];
  const dublada = temDublagem && jeito.lingua === 'dublada';
  const traducaoConhecida = (palavra: string) =>
    episodio?.palavras.find((p) => partirNaPalavra(palavra, p.en))?.pt ?? null;
  const subtitulo =
    modo === 'ler' || modo === 'jogo' || modo === 'fim' || modo === 'fim-do-resumo'
      ? aberto === 'resumo'
        ? t('Resumo animado')
        : t('Episódio {n}: {titulo}', { n: aberto + 1, titulo: episodio?.titulo ?? '' })
      : pacote
        ? t('Capítulo {n}', { n: pacote.capitulo })
        : '';

  return createPortal(
    <div
      ref={caixa}
      className="hq"
      role="dialog"
      aria-modal="true"
      aria-label={pacote?.titulo ?? t('História animada')}
      tabIndex={-1}
      data-modo={modo}
      data-chegando={chegando ? '' : undefined}
      data-testid="historia"
      onKeyDown={teclas}
    >
      <canvas ref={tela} aria-hidden className="hq-palco" hidden={semDesenho} />
      {semDesenho && pacote && (trecho ?? parada) && (
        <DesenhoParado
          pasta={pasta}
          trecho={(trecho ?? parada)!}
          dita={trecho ? estado.palavra : -1}
          quantosDesenhos={pacote.desenhos}
          alvos={alvos}
        />
      )}
      <header className="hq-topo">
        <p>
          <b lang={pacote?.idioma}>{pacote?.titulo}</b> <span>{subtitulo}</span>
        </p>
        <div>
          {pacote && modo !== 'menu' && modo !== 'erro' && (
            <button type="button" className="hq-botao" onClick={voltarAoMenu}>
              <ListVideo aria-hidden /> <span>{t('Episódios')}</span>
            </button>
          )}
          <button type="button" className="hq-botao" onClick={aoFechar} data-testid="historia-fechar">
            <X aria-hidden /> <span>{t('Fechar')}</span>
          </button>
        </div>
      </header>

      {modo === 'carregando' && (
        <p className="hq-espera" role="status">
          {t('Preparando a história')}
        </p>
      )}
      {modo === 'erro' && (
        <div className="hq-folha" role="alert">
          <h2>{t('A história não abriu')}</h2>
          <p className="hq-apoio">{t('Confira a conexão e tente de novo. O livro continua aqui para ler.')}</p>
          <div className="hq-acoes">
            <button type="button" className="hq-botao cheio" onClick={aoLer}>
              {t('Ler o livro')}
            </button>
          </div>
        </div>
      )}
      {modo === 'menu' && pacote && (
        <MenuDeEpisodios
          pacote={pacote}
          progresso={progresso}
          capitulo={capitulo}
          quantos={quantos}
          lingua={jeito.lingua}
          aoTrocarDeLingua={(lingua) => trocarJeito({ lingua })}
          aoTrocarDeCapitulo={aoTrocarDeCapitulo}
          aoAbrir={(ep, de) => abrir(ep, de)}
          aoVerResumo={() => abrir('resumo')}
        />
      )}
      {modo === 'ler' && trecho && episodio && (
        <>
          {trecho.interacao && (
            <InteracaoDoTrecho
              key={`${aberto}-${estado.trecho}`}
              trecho={trecho}
              alvos={alvos}
              aoAcertar={(x, y) => {
                interacao.current = 'respondida';
                setExtras((n) => n + 1);
                palco.current?.saltarEm(x, y);
              }}
            />
          )}
          <TextoDoTrecho
            key={`t${aberto}-${estado.trecho}`}
            trecho={trecho}
            idioma={pacote?.idioma ?? 'en'}
            ditaAte={estado.palavra}
            comTraducao={jeito.traducao}
            dublada={dublada}
            config={config}
            traducaoConhecida={traducaoConhecida}
            aoTocar={() => tocador.current?.pausar()}
          />
          <div className="hq-controles">
            <div className="hq-linha" aria-hidden>
              <i style={{ scale: `${(estado.trecho + 1) / episodio.trechos.length} 1` }} />
            </div>
            <div className="hq-botoes">
              <button
                type="button"
                aria-label={t('Trecho anterior')}
                disabled={estado.trecho === 0}
                onClick={() => irPara(estado.trecho - 1)}
              >
                <ChevronLeft aria-hidden />
              </button>
              <button
                type="button"
                className="cheio"
                aria-label={estado.tocando ? t('Pausar') : t('Continuar')}
                onClick={alternar}
              >
                {estado.tocando ? <Pause aria-hidden /> : <Play aria-hidden />}
              </button>
              <button type="button" aria-label={t('Próximo trecho')} onClick={() => irPara(estado.trecho + 1)}>
                <ChevronRight aria-hidden />
              </button>
              <span className="hq-conta">
                {t('{n} de {total}', { n: estado.trecho + 1, total: episodio.trechos.length })}
              </span>
              <button type="button" aria-pressed={jeito.voz} onClick={() => trocarJeito({ voz: !jeito.voz })}>
                {jeito.voz ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />} <span>{t('Voz')}</span>
              </button>
              {temDublagem && (
                <button
                  type="button"
                  aria-pressed={dublada}
                  data-testid="historia-dublagem"
                  onClick={() => trocarJeito({ lingua: dublada ? 'original' : 'dublada' })}
                >
                  <Mic aria-hidden /> <span>{t('Dublado')}</span>
                </button>
              )}
              <button
                type="button"
                aria-pressed={jeito.traducao}
                onClick={() => trocarJeito({ traducao: !jeito.traducao })}
              >
                <Languages aria-hidden /> <span>{dublada ? t('Original') : t('Tradução')}</span>
              </button>
              {!semDesenho && (
                <button type="button" onClick={() => palco.current?.baguncar()}>
                  <Wind aria-hidden /> <span>{t('Bagunçar')}</span>
                </button>
              )}
            </div>
            {estado.semAudio && jeito.voz && (
              <p className="hq-aviso" role="status">
                {t('O áudio não abriu. A história segue sem voz.')}
              </p>
            )}
          </div>
        </>
      )}
      {modo === 'jogo' && episodio && (
        <JogoDoEpisodio
          key={`j${aberto}`}
          episodio={episodio}
          aoMostrar={mostrar}
          aoResponder={responderNoJogo}
          aoAcabar={acabarOJogo}
        />
      )}
      {modo === 'fim' && episodio && pacote && aberto !== 'resumo' && (
        <FimDoEpisodio
          episodio={episodio}
          idioma={pacote.idioma}
          acertos={placar.acertos}
          total={placar.total}
          extras={extras}
          proximo={pacote.episodios[aberto + 1]?.titulo}
          proximoCapitulo={capitulo + 1 < quantos ? capitulo + 2 : undefined}
          config={config}
          aoSeguir={() => (pacote.episodios[aberto + 1] ? abrir(aberto + 1) : aoTrocarDeCapitulo(capitulo + 1))}
          aoRever={() => abrir(aberto)}
          aoLer={aoLer}
        />
      )}
      {modo === 'fim-do-resumo' && (
        <div className="hq-folha">
          <h2>{t('Esse foi o resumo.')}</h2>
          <div className="hq-acoes">
            <button type="button" className="hq-botao cheio" onClick={voltarAoMenu}>
              {t('Ver o capítulo inteiro')}
            </button>
            <button type="button" className="hq-botao" onClick={() => abrir('resumo')}>
              {t('Ver de novo')}
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
