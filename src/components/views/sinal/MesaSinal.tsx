import '../../../styles/sinalMesa.css';
import '../../../styles/movimentoJogos.css';

import React, {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import type { MinigameId } from '../../../core/minigames/types';
import { EVENTO_DA_JOGADA } from '../../../lib/comemoracao/intensidade';
import { t } from '../../../lib/i18n';
import { useLangConfig } from '../../../lib/langConfig';
import { receberNome } from '../../../lib/polimento/continuidade';
import { cabeNoPalco, type CenaDoSinal, reagirNoPalco } from '../../../lib/sinal/cenas';
import type { NomeDoDesenho } from '../../../lib/sinal/desenhos';
import { desenhoDaPalavra } from '../../../lib/sinal/palavras';
import CenaSinal from '../../sinal/CenaSinal';
import { Item, Painel, TelaSinal, VoltarSinal } from './pecas';

/** O que está à direita da mesa: uma palavra (o desenho dela, ou ela escrita) ou um texto em partículas. */
export interface NaMesa {
  /** Uma palavra ou uma frase: vale o desenho da primeira palavra que tiver um. */
  desenhar?: string;
  /** O idioma dela; ausente = o de quem joga (a tradução, o significado). */
  lang?: string;
  /** O texto em si, em partículas. */
  texto?: string;
}
interface Mesa {
  /** Onde o placar da rodada mora (a barra do alto) e onde moram as ajudas (o pé). */
  barra: HTMLElement | null;
  pe: HTMLElement | null;
  mostrar: (x: NaMesa | null) => void;
}
const ContextoDaMesa = createContext<Mesa | null>(null);
/** `null` fora do desenho do Sinal: o jogo desenha o placar dele como sempre. */
export const useMesa = (): Mesa | null => useContext(ContextoDaMesa);

/**
 * O jogo diz do que se fala agora, e as partículas mostram à direita da mesa. Sem isso, fica o desenho do jogo. Só o que não
 * entrega a resposta: quem chama decide.
 */
export function useNaMesa(x: NaMesa | null): void {
  const mostrar = useMesa()?.mostrar;
  const chave = x ? JSON.stringify(x) : '';
  useEffect(() => {
    mostrar?.(chave ? (JSON.parse(chave) as NaMesa) : null);
  }, [mostrar, chave]);
  useEffect(() => () => mostrar?.(null), [mostrar]);
}

/** O desenho da primeira palavra da frase que tem um; `null` enquanto procura e quando nenhuma tem. */
function useDesenhoDaFrase(frase: string | undefined, lang: string | undefined): NomeDoDesenho | null {
  const { mine } = useLangConfig();
  const idioma = lang ?? mine;
  const [achado, setAchado] = useState<{ frase: string; nome: NomeDoDesenho | null } | null>(null);
  useEffect(() => {
    if (!frase) return;
    let vivo = true;
    void (async () => {
      let nome = await desenhoDaPalavra(frase, idioma);
      for (const palavra of nome ? [] : frase.split(/[\s,.;:!?…—]+/).filter((x) => x.length > 2))
        if ((nome = await desenhoDaPalavra(palavra, idioma, frase))) break;
      if (vivo) setAchado({ frase, nome });
    })().catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [frase, idioma]);
  return frase && achado?.frase === frase ? achado.nome : null;
}

/** O placar, no alto da mesa: quanto já foi, o fio, a sequência e os pontos. */
export function PlacarDaMesa({
  rotulo,
  fracao,
  tempo,
  pouco,
  sequencia,
  mult,
  pontos,
  refPontos,
  refCombo,
  tour,
  tourDoTempo,
}: {
  rotulo: ReactNode;
  /** O que o fio mostra: o tempo, nos jogos com relógio; senão, a rodada. */
  fracao: number;
  tempo?: number;
  pouco?: boolean;
  sequencia: number;
  mult: number;
  pontos: number;
  refPontos: React.RefObject<HTMLElement | null>;
  refCombo: React.RefObject<HTMLSpanElement | null>;
  tour?: string;
  tourDoTempo?: string;
}) {
  const barra = useMesa()?.barra;
  if (!barra) return null;
  return createPortal(
    <div className="st-placar hud" role="group" aria-label={t('Placar da rodada')} data-tour={tour}>
      <span data-pj="rotulo">{rotulo}</span>
      <span
        className="st-placar-fio"
        role="progressbar"
        aria-label={tempo === undefined ? t('Progresso da rodada') : t('Tempo que resta')}
        aria-valuenow={Math.round(fracao * 100)}
        aria-valuemax={100}
        data-pouco={pouco ? '' : undefined}
        data-relogio={tempo !== undefined ? '' : undefined}
      >
        <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, fracao))})` }} />
      </span>
      {tempo !== undefined && (
        <span data-pj="relogio" data-tour={tourDoTempo}>
          {Math.ceil(tempo)} s
        </span>
      )}
      <span
        ref={refCombo}
        className="st-placar-combo"
        aria-label={t('Multiplicador {mult}, {sequencia} seguidas', { mult, sequencia })}
      >
        {mult > 1 ? `×${mult}` : ''}
      </span>
      <span>
        <b ref={refPontos} data-pj="pontos">
          {pontos}
        </b>{' '}
        {t('pontos')}
      </span>
    </div>,
    barra,
  );
}
export function AjudasDaMesa({
  children,
  refAjudas,
  ...resto
}: { children: ReactNode; refAjudas: React.RefObject<HTMLDivElement | null> } & React.HTMLAttributes<HTMLDivElement>) {
  const pe = useMesa()?.pe;
  if (!pe) return null;
  return createPortal(
    <div ref={refAjudas} className="st-ajudas" {...resto}>
      {children}
    </div>,
    pe,
  );
}

/** O título da mesa: o que se faz, em duas ou três palavras. Ausente = a pergunta do próprio jogo é o título. */
const TITULO: Partial<Record<MinigameId, () => string>> = {
  memory: () => t('Ache os pares'),
  wordsearch: () => t('Ache as palavras'),
  termo: () => t('Descubra a palavra'),
  scramble: () => t('Monte a frase'),
  escuta: () => t('Qual foi a fala?'),
  ditado: () => t('Escreva o que ouvir'),
  ditadoDeFrase: () => t('Escreva o que ouvir'),
  conectores: () => t('Toque nos conectores'),
  retraducao: () => t('Diga de volta'),
  paresMinimos: () => t('Qual você ouviu?'),
  karaoke: () => t('Repita em voz alta'),
  blitz: () => t('Qual é a palavra?'),
  karuta: () => t('Pegue a carta certa'),
  choseong: () => t('Complete as vogais'),
  tenis: () => t('Devolva a bola'),
  koffer: () => t('Faça a mala na ordem'),
  bao: () => t('Junte os pedaços'),
  vitendawili: () => t('Que palavra fecha a frase?'),
  shiritori: () => t('Siga a corrente'),
  cadavre: () => t('Use as quatro numa frase'),
  taboo: () => t('Descubra a palavra'),
};

/**
 * A MESA DO PROTÓTIPO "Frasy Sinal": no alto, Voltar, o nome do jogo, o fio e os pontos; o jogo solto na tela, à esquerda, e o
 * desenho em partículas à direita; no pé, as ajudas e o que é da rodada. Sem caixa em volta do tabuleiro. Vestida por
 * `CascaDaRodada`, que continua dona da pausa, da contagem, da saída e do nível.
 */
export default function MesaSinal({
  jogo,
  nome,
  acabou,
  nivel,
  palco,
  aoVoltar,
  aoPausar,
  aoTrocarNivel,
  aoComoSeJoga,
  aoRecomecar,
  children,
}: {
  jogo: MinigameId;
  nome: string;
  acabou: boolean;
  /** O nome do nível, quando o jogo tem níveis. */
  nivel?: string;
  palco: (props: { className: string }) => ReactNode;
  aoVoltar: () => void;
  aoPausar: () => void;
  aoTrocarNivel: () => void;
  aoComoSeJoga: () => void;
  aoRecomecar: () => void;
  children?: ReactNode;
}) {
  const [barra, setBarra] = useState<HTMLElement | null>(null);
  const [pe, setPe] = useState<HTMLElement | null>(null);
  const [aVista, mostrar] = useState<NaMesa | null>(null);
  const mesa = useMemo<Mesa>(() => ({ barra, pe, mostrar }), [barra, pe]);
  /* O jogo escolhido vira a rodada: o nome dele chega de onde estava na lista (`sairDaTelaDoJogar`). */
  const refNome = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => void receberNome(refNome.current), []);
  const desenho = useDesenhoDaFrase(aVista?.desenhar, aVista?.lang);

  /* As partículas reagem à jogada: o acerto pula, o erro balança. */
  useEffect(() => {
    const ouvir = (e: Event) => {
      const d = (e as CustomEvent<string | { tipo: string }>).detail;
      const tipo = typeof d === 'string' ? d : d?.tipo;
      if (tipo === 'acerto') reagirNoPalco('lembrou');
      else if (tipo === 'erro') reagirNoPalco('balancou');
    };
    window.addEventListener(EVENTO_DA_JOGADA, ouvir);
    return () => window.removeEventListener(EVENTO_DA_JOGADA, ouvir);
  }, []);

  const cena: CenaDoSinal = acabou
    ? { tipo: 'objeto', nome: 'trofeu' }
    : aVista?.texto && cabeNoPalco(aVista.texto)
      ? { tipo: 'texto', texto: aVista.texto }
      : desenho
        ? { tipo: 'desenho', nome: desenho }
        : { tipo: 'desenho', nome: jogo };

  return (
    <ContextoDaMesa.Provider value={mesa}>
      <TelaSinal
        nome="mesa"
        data-jogo-na-mesa={jogo}
        data-acabou={acabou ? '' : undefined}
        barra={
          <>
            <VoltarSinal aoClicar={aoVoltar} />
            <h1 ref={refNome} className="st-mesa-nome">
              {nome}
            </h1>
            <div ref={setBarra} className="st-mesa-barra" />
          </>
        }
      >
        <div className="st-mesa-corpo">
          <div className="st-mesa-jogo">
            {!acabou && TITULO[jogo] && <h2 className="st-mesa-titulo">{TITULO[jogo]?.()}</h2>}
            {palco({ className: 'st-mesa-tabuleiro' })}
          </div>
          <CenaSinal className="st-mesa-cena" cena={cena} />
        </div>
        {!acabou && (
          <div className="st-mesa-pe">
            <div ref={setPe} className="st-mesa-ajudas" />
            <button type="button" className="st-lk st-mesa-como" data-pj="como" onClick={aoComoSeJoga}>
              {t('Como se joga')}
            </button>
            <Painel rotulo={t('Rodada')} nome="opcoes-da-rodada">
              <Item aoClicar={aoComoSeJoga}>{t('Como se joga')}</Item>
              <Item aoClicar={aoPausar} detalhe="Esc">
                {t('Pausar')}
              </Item>
              <Item aoClicar={aoRecomecar}>{t('Recomeçar')}</Item>
              {nivel && (
                <Item nome="nivel-do-jogo" detalhe={nivel} aoClicar={aoTrocarNivel}>
                  {t('Dificuldade')}
                </Item>
              )}
            </Painel>
          </div>
        )}
        {children}
      </TelaSinal>
    </ContextoDaMesa.Provider>
  );
}
