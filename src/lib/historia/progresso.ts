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

/** Voz e tradução ligadas ou não: preferência do APARELHO, não da conta. */
export interface JeitoDeVer {
  voz: boolean;
  traducao: boolean;
}
export function lerJeito(): JeitoDeVer {
  try {
    const j = JSON.parse(localStorage.getItem(CHAVE_DO_JEITO) ?? 'null') as Partial<JeitoDeVer> | null;
    return { voz: j?.voz !== false, traducao: j?.traducao !== false };
  } catch {
    return { voz: true, traducao: true };
  }
}
export function gravarJeito(j: JeitoDeVer): void {
  try {
    localStorage.setItem(CHAVE_DO_JEITO, JSON.stringify(j));
  } catch {
    /* sem disco: vale nesta visita */
  }
}
