/**
 * O PACOTE DE UMA HISTÓRIA ANIMADA (openspec `livro-em-historia`): um capítulo de livro em domínio público, dividido em
 * episódios curtos. Cada trecho diz a cena, o texto original (palavra por palavra), a tradução e o que as partículas fazem.
 * É dado estático de `public/historias/<pacote>/pacote.json`; as medidas de cena são em pontos da imagem original.
 */

/** O que as partículas fazem quando uma palavra é dita. 1 salta para quem assiste, 2 é sugado, 3 onda, 4 suspiro, 5 corrente de ar. */
export type TipoDeMomento = 1 | 2 | 3 | 4 | 5;

export interface MomentoForte {
  /** A posição da palavra no texto (0 é a primeira). */
  palavra: number;
  tipo: TipoDeMomento;
  forca: number;
  x?: number;
  y?: number;
  /** Que parte das partículas vai (0 a 1). */
  parte?: number;
  raio?: number;
  dura?: number;
  camera?: number;
}

export interface DesenhoDoTrecho {
  /** O índice em `desenhos.webp`. */
  d: number;
  /** A palavra que faz o desenho aparecer; negativo = já nasce na tela. */
  palavra: number;
  vira?: boolean;
  /** O desenho some quando a palavra é dita. */
  some?: boolean;
  escala?: number;
}

export type InteracaoDoTrecho =
  | { tipo: 'tocar'; d: number; pt: string }
  | { tipo: 'pescar'; opcoes: string[]; pt: string };

export interface TrechoDaHistoria {
  /** `c0` a `c8` (capítulo 1), `d0` a `d8` (capítulo 2) e `porta` (cenas), ou `desenhos` (desenhos soltos, em `desenhos`). */
  cena: string;
  en: string;
  pt: string;
  /** 0 sereno, 1 agitado. */
  clima: number;
  ritmo?: number;
  foco?: [number, number, number?];
  momentos?: MomentoForte[];
  desenhos?: DesenhoDoTrecho[];
  /** A palavra em que a cena escurece. */
  escurece?: number;
  interacao?: InteracaoDoTrecho;
  /** Só nas rodadas do jogo: o desenho não aparece antes da resposta. */
  escondido?: boolean;
  /** Só no palco em bolinhas: a luz e o tamanho da bolinha deste trecho; sem isto, seguem os do trecho anterior. */
  luz?: 'dia' | 'noite';
  bola?: 'fina' | 'grande';
}

export interface PalavraDoEpisodio {
  en: string;
  pt: string;
  d: number;
}

export interface VozDoEpisodio {
  /** Um arquivo por trecho, relativo ao pacote. */
  audio: string[];
  /** A duração de cada trecho e o segundo em que cada palavra começa. */
  tempos: { dura: number; palavras: number[] }[];
  /** O volume da voz em 25 amostras por segundo, um dígito em base 36 por amostra. */
  volume: string[];
}

/** Em que língua a história é contada: o original, ou a dublagem no idioma da tradução. */
export type LinguaDaVoz = 'original' | 'dublada';

export interface EpisodioDaHistoria {
  titulo: string;
  resumo: string;
  trechos: TrechoDaHistoria[];
  palavras: PalavraDoEpisodio[];
  /** A gravação de cada voz: `emma` lê o original; a chave com o idioma da tradução (`pt`) é a dublagem. */
  vozes: Record<string, VozDoEpisodio>;
}

export interface PacoteDaHistoria {
  versao: 1;
  /** O id do livro no catálogo. */
  livro: string;
  idioma: string;
  traducao: string;
  titulo: string;
  capitulo: number;
  /** O desenho do fim do episódio. */
  trofeu: number;
  /** Quantos desenhos há em `desenhos.webp`. */
  desenhos: number;
  /** O capítulo tem as cenas em bolinhas coloridas (`pontos/*.pts`); sem isto, o palco é o de uma tinta só. */
  bolinhas?: boolean;
  episodios: EpisodioDaHistoria[];
  /** O capítulo em 2 minutos. Sem jogo no fim. */
  resumo: EpisodioDaHistoria;
}

/** As palavras de um trecho, na mesma divisão que a gravação usa. */
export const palavrasDoTrecho = (en: string): string[] => en.split(' ');

/** A gravação na língua pedida; sem dublagem pronta, a do original. */
export function vozDoEpisodio(e: EpisodioDaHistoria, lingua: LinguaDaVoz, traducao: string): VozDoEpisodio | undefined {
  const dublagem = Object.prototype.hasOwnProperty.call(e.vozes, traducao) ? e.vozes[traducao] : undefined;
  if (lingua === 'dublada' && dublagem) return dublagem;
  return Object.entries(e.vozes).find(([chave]) => chave !== traducao)?.[1];
}

/** Quantos minutos o episódio leva, contando a troca de cena e a pausa entre os trechos. */
export function minutosDoEpisodio(e: EpisodioDaHistoria, voz = Object.values(e.vozes)[0]): number {
  if (!voz) return Math.max(1, Math.round((e.trechos.length * 7) / 60));
  return Math.max(1, Math.round(voz.tempos.reduce((s, t) => s + t.dura + 1.2, 0) / 60));
}
