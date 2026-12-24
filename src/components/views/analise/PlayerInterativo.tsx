/**
 * O PLAYER da sessão — a faixa do protótipo: fala anterior, tocar/pausar, próxima fala, o trilho e
 * "Fala n de N". O shadowing mora na folha da frase (`SombraDaFala`).
 *
 * Todo o estado que ele lê e escreve mora na tela (`views/Analysis.tsx`) e chega aqui por props,
 * explícito. A máquina de reprodução (seek, motor de áudio/TTS, waveform) está em
 * `lib/analise/playerDaSessao.ts`.
 */
import '../../../styles/escutaPlayer.css';

import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import {
  type Dispatch,
  type ReactNode,
  type RefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
} from 'react';

import { FLAG_ESCUTA_PLAYER_COMPACTO, FLAG_VISUAL_SINAL } from '../../../core/planos';
import type { FalaDaAnalise } from '../../../lib/analise/tiposDaAnalise';
import { noHeadset } from '../../../lib/dispositivo/telaNovaDoQuest';
import { useFlag } from '../../../lib/flags';
import { t } from '../../../lib/i18n';
import { mediaErrorMessage } from '../../../lib/mediaErrors';
import { Recording } from '../../../types';
import FaixaDoSom from '../../sinal/FaixaDoSom';
import { toast } from '../../Toast';
import { Painel } from '../sinal/pecas';

export interface PropsDoPlayerInterativo {
  recording: Recording;
  parsedSentences: FalaDaAnalise[];
  /** Há áudio gravado de verdade? Sem ele o player narra por TTS. */
  hasRealAudio: boolean;
  /** URL de BLOB do áudio autenticado (a rota da API está atrás do `authMiddleware`). */
  audioSrc: string | null;
  audioRef: RefObject<HTMLAudioElement | null>;
  audioDuration: number;
  setAudioDuration: Dispatch<SetStateAction<number>>;
  isPlaying: boolean;
  setIsPlaying: Dispatch<SetStateAction<boolean>>;
  setCurrentTime: Dispatch<SetStateAction<number>>;
  activeSentenceIndex: number;
  seekTo: (t: number, indice?: number) => void;
  /** O áudio gravado ainda está sendo baixado (a faixa mostra a espera). */
  carregandoAudio?: boolean;
  /** O áudio gravado não veio: a mensagem do motivo. */
  erroDoAudio?: string | null;
  /**
   * Sessão sem áudio gravado: há voz de leitura para narrar alguma fala? `false` (o Quest sem a voz
   * do site, ou num idioma que ela não lê) troca a faixa pelo motivo.
   */
  haVozParaNarrar?: boolean;
  /**
   * O `<audio>` deu erro com a URL de blob no `src` (ela foi revogada): a tela descarta e baixa de
   * novo. `true` = está refazendo, e o player espera em vez de avisar. `false` = já tentou.
   */
  aoFalharOAudio?: () => boolean;
  /** O modo "Frase por frase" (`FrasePorFrase`): outra linha dentro da faixa, só com a flag. */
  frase?: ReactNode;
  /** O seletor "Modo de escuta" e o passo da frase (`EscutaGuiada`): uma linha dentro da faixa. */
  escuta?: ReactNode;
  /** Escuta guiada ligada: o áudio pausa no fim da frase ativa, em vez de seguir para a próxima. */
  pararNoFim?: boolean;
  /** Só o desenho do Sinal: a velocidade fica à vista, no pé. */
  velocidade?: number;
  aoTrocarVelocidade?: (v: number) => void;
  /** O segundo em que o som está. */
  segundo?: number;
}

const VELOCIDADES = [1, 0.75, 0.5, 1.25, 1.5];
const relogio = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * A ALTURA DO PLAYER vira `--px-player-h` na raiz: ele é fixo sobre a barra de baixo no celular e varia (a linha da escuta
 * guiada, as quebras), então o conteúdo reserva o espaço dele e o iChat sobe acima dele, sem número chutado em CSS.
 */
function useAlturaDoPlayer() {
  const observador = useRef<ResizeObserver | null>(null);
  useEffect(
    () => () => {
      observador.current?.disconnect();
      document.documentElement.style.removeProperty('--px-player-h');
    },
    [],
  );
  return useCallback((el: HTMLDivElement | null) => {
    observador.current?.disconnect();
    observador.current = null;
    if (!el) {
      document.documentElement.style.removeProperty('--px-player-h');
      return;
    }
    const medir = () => document.documentElement.style.setProperty('--px-player-h', `${Math.ceil(el.offsetHeight)}px`);
    medir();
    if (typeof ResizeObserver === 'undefined') return;
    observador.current = new ResizeObserver(medir);
    observador.current.observe(el);
  }, []);
}

export default function PlayerInterativo(props: PropsDoPlayerInterativo) {
  const refDoPlayer = useAlturaDoPlayer();
  /* PLAYER COMPACTO (flag `escuta_player_compacto`, openspec `leitura-assistida`): uma barra só; desligada, o player de hoje. */
  const compacto = useFlag(FLAG_ESCUTA_PLAYER_COMPACTO);
  const sinal = useFlag(FLAG_VISUAL_SINAL);
  const {
    recording,
    parsedSentences,
    hasRealAudio,
    audioSrc,
    audioRef,
    setAudioDuration,
    isPlaying,
    setIsPlaying,
    setCurrentTime,
    activeSentenceIndex,
    seekTo,
    carregandoAudio = false,
    erroDoAudio = null,
    haVozParaNarrar = true,
    aoFalharOAudio,
    escuta,
    frase,
    pararNoFim = false,
    velocidade = 1,
    aoTrocarVelocidade,
    segundo = 0,
    audioDuration,
  } = props;

  if (recording.type === 'document') return null;

  /* O áudio REAL continua sendo a fonte do tempo; sem áudio, o relógio avança pela legenda. */
  const audio = hasRealAudio && (
    <audio
      ref={audioRef}
      src={audioSrc ?? undefined}
      preload="metadata"
      onError={(e) => {
        /* MediaError code 4 também dispara com src VAZIO (blob ainda carregando) e com blob
             revogado (StrictMode desmonta/remonta): sem src, não há o que reportar. */
        const el = e.currentTarget;
        if (!el.currentSrc && !el.src) return;
        /* A URL de blob morreu com o player ainda apontando para ela: o áudio é baixado de novo, uma
             vez, e quem tinha pedido para ouvir ouve quando ele chegar. Só a segunda falha avisa. */
        if ((el.currentSrc || el.src).startsWith('blob:') && aoFalharOAudio?.()) return;
        setIsPlaying(false);
        toast.error(mediaErrorMessage(el));
      }}
      onLoadedMetadata={(e) => {
        const d = e.currentTarget.duration;
        if (isFinite(d) && d > 0) setAudioDuration(d);
      }}
      onTimeUpdate={(e) => {
        const a = e.currentTarget;
        setCurrentTime(a.currentTime);
        if (pararNoFim && activeSentenceIndex !== -1 && activeSentenceIndex < parsedSentences.length - 1) {
          const ini = parsedSentences[activeSentenceIndex].startTime;
          const fim = parsedSentences.find((s, j) => j > activeSentenceIndex && s.startTime > ini)?.startTime;
          if (fim !== undefined && a.currentTime >= fim) {
            /* Pausa um fio ANTES da fala seguinte: o relógio não pode cruzar para ela e zerar o passo. */
            try {
              a.currentTime = Math.max(ini, fim - 0.05);
            } catch {
              /* noop */
            }
            a.pause();
            setIsPlaying(false);
            return;
          }
        }
      }}
      onEnded={() => setIsPlaying(false)}
      className="hidden"
    />
  );

  /* O DESENHO NOVO: a faixa do protótipo (`telas3.js:69-70`), presa ao pé da tela. "Ajustar
     exibição" fica na barra acima das falas (vale também para documento, que não tem player). */
  /* Sem áudio gravado o player NARRA o texto (no Quest, pela voz do site). Sem voz para nenhuma
       fala, em vez de um botão que não toca a faixa diz o motivo. */
  if (!hasRealAudio && !haVozParaNarrar) {
    return (
      <section className="q-aviso qs-player-sem-voz" aria-label={t('Player')} role="note">
        <span>
          {/* A voz do site é a saída do HEADSET; no computador a voz é a do sistema. */}
          {noHeadset()
            ? t(
                'Esta sessão não tem áudio gravado, e não há voz de leitura neste aparelho para o idioma dela. A voz do site lê inglês, espanhol, francês, chinês, japonês e coreano, com a IA de nuvem ligada em Ajustes.',
              )
            : t(
                'Esta sessão não tem áudio gravado, e este navegador não tem voz de leitura para o idioma dela. Instale uma voz para o idioma nas configurações do sistema (no Windows: Hora e Idioma → Voz).',
              )}
        </span>
      </section>
    );
  }
  const esperando = hasRealAudio && (carregandoAudio || (!audioSrc && !erroDoAudio));
  const falhou = hasRealAudio && !!erroDoAudio;
  /* O PLAYER DO PROTÓTIPO (`telas3.js:69-70`, itens D51 e D52): anterior, o botão principal, próxima,
       o trilho e "Fala n de N", numa faixa de vidro presa embaixo (`telas3.css:13-21, 54-55`). O áudio
       é o de verdade: "Ouvir" toca de onde parou e os vizinhos recomeçam da fala ao lado
       (`telas3.js:172-173`). */
  const total = parsedSentences.length;
  const naFala = Math.max(0, Math.min(total - 1, activeSentenceIndex));
  const irPara = (i: number) => {
    const alvo = parsedSentences[Math.max(0, Math.min(total - 1, i))];
    if (!alvo) return;
    seekTo(alvo.startTime, Math.max(0, Math.min(total - 1, i)));
    setIsPlaying(true);
  };
  /* `telas3.js:48`: a barra anda uma fala por vez; parada no começo, fica vazia. */
  const largura = total > 0 && (isPlaying || activeSentenceIndex > 0) ? ((naFala + 1) / total) * 100 : 0;
  if (sinal) {
    const travado = esperando || falhou || total === 0;
    const ultima = parsedSentences[total - 1];
    const fim = audioDuration > 0 ? audioDuration : (ultima?.fimExato ?? (ultima?.startTime ?? 0) + 4);
    return (
      <div className="st-gpl" role="group" aria-label={t('Player')}>
        {audio}
        <button
          type="button"
          className="st-ic"
          aria-label={t('Fala anterior')}
          disabled={travado}
          onClick={() => irPara(naFala - 1)}
        >
          <SkipBack aria-hidden />
        </button>
        <button
          type="button"
          className="st-b st-toca"
          data-px="tocar"
          aria-label={isPlaying ? t('Pausar') : t('Ouvir')}
          disabled={travado}
          onClick={() => setIsPlaying(!isPlaying)}
        >
          {isPlaying ? <Pause aria-hidden /> : <Play aria-hidden />}
        </button>
        <button
          type="button"
          className="st-ic"
          aria-label={t('Próxima fala')}
          disabled={travado}
          onClick={() => irPara(naFala + 1)}
        >
          <SkipForward aria-hidden />
        </button>
        <FaixaDoSom falas={parsedSentences} atual={largura > 0 ? naFala : -1} aoIr={irPara} />
        <span className="st-tempo" role="status">
          {falhou
            ? t('Não deu para carregar o áudio desta sessão.')
            : esperando
              ? t('Carregando o áudio…')
              : `${relogio(segundo)} / ${relogio(fim)}`}
        </span>
        {aoTrocarVelocidade && (
          <button
            type="button"
            className="st-lk"
            aria-label={t('Velocidade: {v}', { v: `${velocidade}x` })}
            onClick={() =>
              aoTrocarVelocidade(VELOCIDADES[(VELOCIDADES.indexOf(velocidade) + 1) % VELOCIDADES.length])
            }
          >
            {velocidade}x
          </button>
        )}
        {(escuta || frase) && (
          <Painel rotulo={t('Frase por frase')} nome="frase-por-frase">
            {escuta}
            {frase}
          </Painel>
        )}
      </div>
    );
  }
  return (
    <div
      ref={refDoPlayer}
      className={`${escuta || frase ? 'q-faixa px-player px-player-guiada' : 'q-faixa px-player'}${compacto ? ' px-player-compacto' : ''}`}
      role="group"
      aria-label={t('Player')}
    >
      {audio}
      {escuta}
      {frase}
      <button
        type="button"
        className="q-ctl"
        aria-label={t('Fala anterior')}
        data-px="antes"
        disabled={esperando || falhou || total === 0}
        onClick={() => irPara(naFala - 1)}
      >
        <SkipBack aria-hidden />
      </button>
      <button
        type="button"
        className="q-ctl pri"
        data-px="tocar"
        disabled={esperando || falhou || total === 0}
        onClick={() => setIsPlaying(!isPlaying)}
      >
        {isPlaying ? (
          <>
            <Pause key="pausa" aria-hidden /> {t('Pausar')}
          </>
        ) : (
          <>
            <Play key="toca" aria-hidden /> {t('Ouvir')}
          </>
        )}
      </button>
      <button
        type="button"
        className="q-ctl"
        aria-label={t('Próxima fala')}
        data-px="depois"
        disabled={esperando || falhou || total === 0}
        onClick={() => irPara(naFala + 1)}
      >
        <SkipForward aria-hidden />
      </button>
      <span className="qs-trilho px-trilho-do-player">
        <span className="qs-posicao" style={{ width: `${largura}%` }} />
      </span>
      <span className="q-tempo px-onde" role="status">
        {falhou
          ? t('Não deu para carregar o áudio desta sessão.')
          : esperando
            ? t('Carregando o áudio…')
            : t('Fala {n} de {total}', { n: naFala + 1, total: Math.max(1, total) })}
      </span>
    </div>
  );
}
