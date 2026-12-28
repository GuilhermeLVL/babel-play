import type { LinguaDaVoz } from '../../core/historia/tipos';

/**
 * ONDE A PESSOA PAROU NA HISTÓRIA, neste aparelho. É da CONTA: a chave está no conjunto "meus-livros" de
 * `armazensDoAparelhoDaConta.ts`, que a guarda apaga na troca de conta e adota junto com os livros do visitante.
 * Sem disco, vale só nesta visita.
 */
const CHAVE = 'frasy.historias.progresso';
const CHAVE_DO_JEITO = 'frasy.historias.jeito';

export interface ProgressoDaHistoria {
  /** Episódio e trecho em que a leitura parou. */
  ep: number;
  trecho: number;
  /** Os acertos do jogo de cada episódio já visto até o fim. */
  vistos: Record<number, number>;
}
export const SEM_PROGRESSO: ProgressoDaHistoria = { ep: 0, trecho: 0, vistos: {} };

type Guardado = Record<string, ProgressoDaHistoria>;

function ler(): Guardado {
  try {
    const g = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as unknown;
    return g && typeof g === 'object' && !Array.isArray(g) ? (g as Guardado) : {};
  } catch {
    return {}; /* sem disco ou corrompido: começa do zero */
  }
}

export const lerProgresso = (livroId: string): ProgressoDaHistoria => ler()[livroId] ?? SEM_PROGRESSO;

export function gravarProgresso(livroId: string, p: ProgressoDaHistoria): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ ...ler(), [livroId]: p }));
  } catch {
    /* sem disco: vale nesta visita */
  }
}

/** Cada capítulo guarda o seu lugar; o primeiro usa o id do livro, como antes de haver outros. */
export const chaveDoCapitulo = (livroId: string, capitulo: number) =>
  capitulo === 0 ? livroId : `${livroId}#${capitulo + 1}`;

/** O capítulo a abrir: o mais adiantado que a pessoa já começou. */
export function capituloAtual(livroId: string, quantos: number): number {
  const g = ler();
  for (let c = quantos - 1; c > 0; c--) if (g[chaveDoCapitulo(livroId, c)]) return c;
  return 0;
}

/** Voz e tradução ligadas ou não, e em que língua ouvir: preferência do APARELHO, não da conta. */
export interface JeitoDeVer {
  voz: boolean;
  traducao: boolean;
  lingua: LinguaDaVoz;
}
export function lerJeito(): JeitoDeVer {
  try {
    const j = JSON.parse(localStorage.getItem(CHAVE_DO_JEITO) ?? 'null') as Partial<JeitoDeVer> | null;
    return {
      voz: j?.voz !== false,
      traducao: j?.traducao !== false,
      lingua: j?.lingua === 'dublada' ? 'dublada' : 'original',
    };
  } catch {
    return { voz: true, traducao: true, lingua: 'original' };
  }
}
export function gravarJeito(j: JeitoDeVer): void {
  try {
    localStorage.setItem(CHAVE_DO_JEITO, JSON.stringify(j));
  } catch {
    /* sem disco: vale nesta visita */
  }
}
