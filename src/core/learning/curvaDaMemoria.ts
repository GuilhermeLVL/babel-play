/**
 * A CURVA DA MEMÓRIA, SIMULADA (Progresso → Memória, openspec `visual-sinal`): "se eu revisar nestes dias, qual a chance de
 * lembrar?". É a MESMA conta que agenda as revisões (FSRS), sem gravar nada: a pessoa arrasta os dias e vê a curva mudar.
 * As revisões simuladas contam como "Bom".
 */
import { Fsrs5Strategy, retrievability, type SchedulingState } from './scheduler';

/** Até onde a simulação vai. */
export const HORIZONTE_DIAS = 30;
const DIA = 86_400_000;
const PASSOS = 400;
/** Mais do que isto não cabe na tela nem ensina nada. */
export const REVISOES_NO_MAXIMO = 7;

/** O eixo do tempo é em raiz: a primeira semana, onde tudo acontece, ocupa metade da largura. */
export const lugarDoDia = (dia: number): number =>
  Math.sqrt(Math.min(HORIZONTE_DIAS, Math.max(0, dia)) / HORIZONTE_DIAS);
export const diaDoLugar = (x: number): number => HORIZONTE_DIAS * Math.min(1, Math.max(0, x)) ** 2;

/** Um pedaço da curva: começa no dia `t`, com a memória desta estabilidade e desta idade. */
interface Trecho {
  t: number;
  estabilidade: number;
  idade: number;
}
export interface CurvaDaMemoria {
  /** Chance de lembrar no fim do horizonte, com e sem as revisões. */
  noFim: number;
  semRevisar: number;
  /** Em quantos dias, a partir da última revisão, a chance cai à metade. */
  diasAteMetade: number;
  /** O desenho: a linha com os saltos, e as duas curvas em passos iguais do eixo. */
  linha: [number, number][];
  com: number[];
  sem: number[];
}

/** O que da palavra importa aqui. */
export interface MemoriaDaPalavra {
  stability?: number | null;
  difficulty?: number | null;
  lastReview?: number | null;
}

/** Quem nunca foi revisado começa como quem acabou de aprender hoje: é a única hipótese que a tela declara. */
function estadoInicial(m: MemoriaDaPalavra, agora: number): SchedulingState {
  if (m.stability && m.stability > 0 && m.lastReview)
    return {
      box: 1,
      dueAt: agora,
      stability: m.stability,
      difficulty: m.difficulty || 5,
      lastReview: m.lastReview,
      reps: 1,
    } as SchedulingState;
  return Fsrs5Strategy.review(Fsrs5Strategy.init(agora), 3, agora);
}

const naCurva = (trechos: Trecho[], dia: number): number => {
  const q = trechos.filter((x) => dia >= x.t).at(-1) ?? trechos[0];
  return retrievability(dia - q.t + q.idade, q.estabilidade);
};

export function simularMemoria(m: MemoriaDaPalavra, revisoes: readonly number[], agora: number): CurvaDaMemoria {
  let estado = estadoInicial(m, agora);
  const trechos: Trecho[] = [
    { t: 0, estabilidade: estado.stability!, idade: Math.max(0, (agora - estado.lastReview!) / DIA) },
  ];
  const semNada = [trechos[0]];
  for (const dia of [...revisoes].sort((a, b) => a - b)) {
    estado = Fsrs5Strategy.review(estado, 3, agora + dia * DIA);
    trechos.push({ t: dia, estabilidade: estado.stability!, idade: 0 });
  }
  const linha: [number, number][] = [];
  trechos.forEach((q, k) => {
    const de = lugarDoDia(q.t);
    const ate = k < trechos.length - 1 ? lugarDoDia(trechos[k + 1].t) : 1;
    const n = Math.max(4, Math.ceil((ate - de) * 120));
    for (let i = 0; i <= n; i++) {
      const x = de + ((ate - de) * i) / n;
      linha.push([x, retrievability(diaDoLugar(x) - q.t + q.idade, q.estabilidade)]);
    }
  });
  const passos = (l: Trecho[]) => Array.from({ length: PASSOS + 1 }, (_, i) => naCurva(l, diaDoLugar(i / PASSOS)));
  /* R = 0,5 na curva de potência do FSRS: 81/19 × (0,5⁻² − 1) = 243/19 vezes a estabilidade. */
  const ultima = trechos[trechos.length - 1];
  return {
    noFim: naCurva(trechos, HORIZONTE_DIAS),
    semRevisar: naCurva(semNada, HORIZONTE_DIAS),
    diasAteMetade: ultima.estabilidade * (243 / 19),
    linha,
    com: passos(trechos),
    sem: passos(semNada),
  };
}

/** O melhor ritmo: revisar no dia em que o próprio agendador marcaria, até o fim do horizonte. */
export function melhorRitmo(m: MemoriaDaPalavra, agora: number): number[] {
  let estado = estadoInicial(m, agora);
  const dias: number[] = [];
  /* Uma palavra já vencida pede a primeira revisão hoje. */
  let proxima =
    m.stability && m.lastReview
      ? Math.max(0, m.stability - (agora - m.lastReview) / DIA)
      : (estado.dueAt - agora) / DIA;
  while (dias.length < REVISOES_NO_MAXIMO && proxima < HORIZONTE_DIAS - 1) {
    const dia = Math.max(proxima, (dias.at(-1) ?? -0.5) + 0.5);
    dias.push(Number(dia.toFixed(1)));
    estado = Fsrs5Strategy.review(estado, 3, agora + dia * DIA);
    proxima = (estado.dueAt - agora) / DIA;
  }
  return dias;
}
