/**
 * ONDE A PESSOA PAROU NA HISTÓRIA, neste aparelho e desta conta (a marca do dono é a regra de `armazemLocalPorConta.ts`):
 * o que outra conta deixou não aparece e sai na leitura. Sem disco, vale só nesta visita.
 */
import { registrarArmazemPorConta } from '../armazemLocalPorConta';
import { donoDaIdentidade } from '../identidade';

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

interface Guardado {
  dono: string;
  livros: Record<string, ProgressoDaHistoria>;
}

function ler(): Guardado | null {
  const dono = donoDaIdentidade();
  if (!dono) return null;
  try {
    const g = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Guardado | null;
    if (g?.dono === dono && g.livros) return g;
    if (g) localStorage.removeItem(CHAVE);
  } catch {
    /* sem disco ou corrompido: começa do zero */
  }
  return { dono, livros: {} };
}

export const lerProgresso = (livroId: string): ProgressoDaHistoria => ler()?.livros[livroId] ?? SEM_PROGRESSO;

export function gravarProgresso(livroId: string, p: ProgressoDaHistoria): void {
  const g = ler();
  if (!g) return;
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ ...g, livros: { ...g.livros, [livroId]: p } }));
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

const apagar = () => {
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    /* nada a apagar */
  }
};
registrarArmazemPorConta({
  nome: 'historias',
  apagarTudo: apagar,
  purgarDeOutros: () => void ler(),
  destruir: apagar,
});
