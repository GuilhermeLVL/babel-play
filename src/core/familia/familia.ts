/**
 * A FAMÍLIA — as regras puras (openspec `economia-de-uso`, D6/2.10; flag `venda_familia`).
 *
 * Sem React, sem rede, sem relógio: tudo o que a regra precisa entra pelos argumentos. O servidor (`server/lib/familia.ts`)
 * guarda e confere; este arquivo diz o que vale:
 *
 *  - até `FAMILIA.maxPessoas` (5) pessoas, CONTANDO o responsável: no máximo 4 menores no grupo;
 *  - o teto diário de nuvem de cada menor é do RESPONSÁVEL, em minutos inteiros, de 0 a 120 (padrão 30);
 *  - o resumo semanal é AGREGADO: três números por menor (minutos de Ao vivo, revisões, metas do dia) e as datas da
 *    semana. NUNCA transcrição, palavra, nome de vídeo nem texto livre: o tipo `ResumoDoMenor` não tem campo de texto
 *    além do nome que o próprio responsável conhece, e `montarResumoDoMenor` só lê números.
 */
import { FAMILIA } from '../planos';

/** Quantos MENORES cabem no grupo (as 5 pessoas menos o responsável). */
export const MAX_MENORES_NA_FAMILIA = FAMILIA.maxPessoas - 1;

/** O teto de nuvem por dia é um inteiro de minutos dentro da faixa do responsável? */
export function tetoDeNuvemValido(min: unknown): min is number {
  return (
    typeof min === 'number' && Number.isInteger(min) && min >= FAMILIA.tetoMinimoMin && min <= FAMILIA.tetoMaximoMin
  );
}

/** Cabe mais um menor? `menoresNoGrupo` não conta o responsável. */
export function cabeMaisUmMenor(menoresNoGrupo: number): boolean {
  return menoresNoGrupo < MAX_MENORES_NA_FAMILIA;
}

/** Quantas vagas faltam (nunca negativo). */
export function vagasNaFamilia(menoresNoGrupo: number): number {
  return Math.max(0, MAX_MENORES_NA_FAMILIA - menoresNoGrupo);
}

/** O teto do menor em SEGUNDOS de nuvem por dia (o contador de STT do dia conta segundos). */
export function tetoDeNuvemEmSegundos(tetoMin: number): number {
  return Math.max(0, Math.trunc(tetoMin)) * 60;
}

/** O que a nuvem de hoje ainda deixa para o menor: minutos inteiros usados, restantes e se o teto acabou. */
export function nuvemDeHoje(
  tetoMin: number,
  usadoSegundos: number,
): { usadoMin: number; restanteMin: number; esgotado: boolean } {
  const usado = Math.max(0, usadoSegundos);
  const teto = tetoDeNuvemEmSegundos(tetoMin);
  return {
    usadoMin: Math.floor(usado / 60),
    restanteMin: Math.max(0, Math.floor((teto - usado) / 60)),
    esgotado: usado >= teto,
  };
}

/** As três contagens que o aparelho do menor relata por dia. Só números, e a data (`AAAA-MM-DD`). */
export interface AtividadeDoDia {
  dia: string;
  aoVivoMin: number;
  revisoes: number;
  metas: number;
}

/** Limites do que um aparelho pode relatar num dia (um número maior que isto é erro ou abuso, não uso). */
export const LIMITES_DO_RELATO = { aoVivoMin: 1440, revisoes: 5000, metas: 3 } as const;

/** O que o responsável recebe de UM menor numa semana. A ÚNICA string é o nome que o responsável já conhece. */
export interface ResumoDoMenor {
  menorId: string;
  nome: string | null;
  aoVivoMin: number;
  revisoes: number;
  metasDoDia: number;
  /** Quantos dias da semana tiveram relato (o aparelho pode ter ficado offline). */
  diasComRelato: number;
}

export interface ResumoSemanal {
  /** Segunda-feira da semana (inclusive) e domingo (inclusive), `AAAA-MM-DD`. */
  semana: { de: string; ate: string };
  menores: ResumoDoMenor[];
}

const DIA_MS = 86_400_000;
const isoDoDia = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/**
 * A SEMANA FECHADA mais recente em relação a `hoje` (`AAAA-MM-DD`, o dia local de quem pede): de segunda a domingo. Na
 * segunda-feira é a semana que acabou ontem, e é o resumo "de segunda-feira" do responsável.
 */
export function semanaFechadaAte(hoje: string): { de: string; ate: string } {
  const t = Date.parse(`${hoje}T00:00:00Z`);
  const diaDaSemana = new Date(t).getUTCDay(); // 0 = domingo
  const desdeASegunda = (diaDaSemana + 6) % 7; // segunda = 0
  const segundaDestaSemana = t - desdeASegunda * DIA_MS;
  const de = segundaDestaSemana - 7 * DIA_MS;
  return { de: isoDoDia(de), ate: isoDoDia(de + 6 * DIA_MS) };
}

const inteiro = (v: unknown, max: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : 0;
  return Math.min(max, Math.max(0, n));
};

/**
 * O resumo de UM menor, só de números: soma os dias de `de` a `ate` (inclusive) e ignora qualquer campo que não seja
 * dos três contadores (um dado extra que alguém gravar por engano nunca chega ao responsável).
 */
export function montarResumoDoMenor(
  menor: { menorId: string; nome: string | null },
  dias: readonly AtividadeDoDia[],
  semana: { de: string; ate: string },
): ResumoDoMenor {
  let aoVivoMin = 0;
  let revisoes = 0;
  let metasDoDia = 0;
  let diasComRelato = 0;
  for (const d of dias) {
    if (d.dia < semana.de || d.dia > semana.ate) continue;
    aoVivoMin += inteiro(d.aoVivoMin, LIMITES_DO_RELATO.aoVivoMin);
    revisoes += inteiro(d.revisoes, LIMITES_DO_RELATO.revisoes);
    metasDoDia += inteiro(d.metas, LIMITES_DO_RELATO.metas);
    diasComRelato += 1;
  }
  return { menorId: menor.menorId, nome: menor.nome, aoVivoMin, revisoes, metasDoDia, diasComRelato };
}
