/**
 * OS GANHOS POR ESTUDO (openspec `economia-de-uso`, tarefa 2.7; `design.md` D1 e D6). Puro: quem credita é o servidor
 * (`server/lib/ganhosDeMinutos.ts`), sobre as linhas JÁ GRAVADAS. O cliente não diz quanto vale nada e não manda o ganho:
 * só pede a conferência, e o servidor apura o dia inteiro de novo.
 *
 * Três ganhos de Ao vivo no aparelho, todos por RESULTADO (Decreto 12.880/2026, art. 9º; nenhum lê tempo de uso):
 *   - a meta do dia (as 3 missões fechadas): `meta:<dia>`, +30 min, 1 vez por dia;
 *   - rodada com precisão de 80% ou mais: `rodada:<roundId>`, +10 min, até 4 por dia;
 *   - cada 20 revisões CORRETAS no dia: `revisoes:<dia>:<k>`, +5 min, até 4 por dia.
 * O teto da soma é de 60 min por dia (`MINUTOS_AO_VIVO.ganhoTetoDiaMin`). Cada ganho tem um id estável: o reenvio do mesmo id
 * não credita de novo.
 *
 * O perfil protegido não ganha minutos: o mesmo resultado rende Seeds, pela tabela que já existe (`REGRAS`/`valorDoCredito`).
 * Os números moram em `MINUTOS_AO_VIVO` (`planos.ts`); nada aqui os repete.
 */
import { diaNoFuso } from '../learning/economia';
import { ehJogo } from '../maestria';
import { type FontesDasMissoes, type LinhaDeRodada, metaConcluida, missoesComProgresso } from '../missoes';
import { MINUTOS_AO_VIVO } from '../planos';

/** Respostas mínimas para uma rodada contar como ganho (a menor rodada de jogo tem 3 itens). */
export const RESPOSTAS_MINIMAS_DA_RODADA = 3;
/** A precisão que a rodada precisa ter (fração de 0 a 1). */
export const PRECISAO_DA_RODADA = 0.8;
/** De quantas em quantas revisões corretas sai um ganho. */
export const REVISOES_POR_GANHO = 20;

export type TipoDeGanho = 'meta' | 'rodada' | 'revisoes';

export interface GanhoApurado {
  /** Chave de idempotência, única por conta. */
  ganhoId: string;
  tipo: TipoDeGanho;
  minutos: number;
}

export interface ProgressoDoDia {
  metaConcluida: boolean;
  /** As missões fechadas e o total (3). */
  missoesFechadas: number;
  missoesTotal: number;
  rodadasBoas: number;
  revisoesCertas: number;
}

/** `dia` da meta: o dia em que o ganho vale (sempre o de hoje no fuso da conta). */
export const idDaMeta = (dia: string) => `meta:${dia}`;
export const idDaRodada = (roundId: string) => `rodada:${roundId}`;
export const idDasRevisoes = (dia: string, k: number) => `revisoes:${dia}:${k}`;

/** As rodadas de jogo do dia com precisão ≥ 80%, da mais antiga para a mais nova (desempate pelo id). */
export function rodadasBoasDoDia(dia: string, fuso: string, linhas: readonly LinhaDeRodada[]): string[] {
  const porRodada = new Map<string, { em: number; respondidas: number; certas: number }>();
  for (const l of linhas) {
    if (!l.roundId || !ehJogo(l.exerciseKind)) continue;
    const r = porRodada.get(l.roundId) ?? { em: l.createdAt, respondidas: 0, certas: 0 };
    r.em = Math.min(r.em, l.createdAt);
    if (l.correct != null) {
      r.respondidas += 1;
      if (l.correct > 0) r.certas += 1;
    }
    porRodada.set(l.roundId, r);
  }
  return [...porRodada.entries()]
    .filter(
      ([, r]) =>
        diaNoFuso(r.em, fuso) === dia &&
        r.respondidas >= RESPOSTAS_MINIMAS_DA_RODADA &&
        r.certas / r.respondidas >= PRECISAO_DA_RODADA,
    )
    .sort(([ia, a], [ib, b]) => a.em - b.em || ia.localeCompare(ib))
    .map(([id]) => id);
}

export interface EntradaDosGanhos {
  dia: string;
  fuso: string;
  fontes: FontesDasMissoes;
  incluirLeitura?: boolean;
  /** Revisões com nota de acerto (grade ≥ 3) que caíram no dia, contadas das linhas gravadas. */
  revisoesCertasNoDia: number;
}

/** Tudo o que o dia JÁ MERECE, na ordem em que o teto o consome: meta, rodadas, revisões. Sem teto aplicado. */
export function ganhosMerecidos(e: EntradaDosGanhos): { ganhos: GanhoApurado[]; progresso: ProgressoDoDia } {
  const g = MINUTOS_AO_VIVO.ganhos;
  const missoes = missoesComProgresso(e.dia, e.fuso, e.fontes, { incluirLeitura: e.incluirLeitura });
  const meta = metaConcluida(missoes);
  const rodadas = rodadasBoasDoDia(e.dia, e.fuso, e.fontes.rodadas);
  const grupos = Math.min(g.revisoes20.vezesDia, Math.floor(e.revisoesCertasNoDia / REVISOES_POR_GANHO));
  const ganhos: GanhoApurado[] = [];
  if (meta) ganhos.push({ ganhoId: idDaMeta(e.dia), tipo: 'meta', minutos: g.metaDoDia.min });
  for (const id of rodadas.slice(0, g.rodada80.vezesDia))
    ganhos.push({ ganhoId: idDaRodada(id), tipo: 'rodada', minutos: g.rodada80.min });
  for (let k = 1; k <= grupos; k++)
    ganhos.push({ ganhoId: idDasRevisoes(e.dia, k), tipo: 'revisoes', minutos: g.revisoes20.min });
  return {
    ganhos,
    progresso: {
      metaConcluida: meta,
      missoesFechadas: missoes.filter((m) => m.atual >= m.alvo).length,
      missoesTotal: missoes.length,
      rodadasBoas: rodadas.length,
      revisoesCertas: e.revisoesCertasNoDia,
    },
  };
}

/**
 * Aplica o teto de 60 min por dia. `jaCreditados` são os ganhos do MESMO dia que já estão no razão (com o que valeram):
 * ficam como estão (o razão nunca é reescrito) e contam para o teto. Devolve só o que falta creditar, com o valor que cabe.
 */
export function aplicarTetoDoDia(
  merecidos: readonly GanhoApurado[],
  jaCreditados: ReadonlyArray<{ ganhoId: string; minutos: number }>,
): { aCreditar: GanhoApurado[]; saldoMin: number } {
  const teto = MINUTOS_AO_VIVO.ganhoTetoDiaMin;
  const feitos = new Set(jaCreditados.map((c) => c.ganhoId));
  let total = jaCreditados.reduce((s, c) => s + c.minutos, 0);
  const aCreditar: GanhoApurado[] = [];
  for (const m of merecidos) {
    if (feitos.has(m.ganhoId)) continue;
    const cabe = Math.min(m.minutos, teto - total);
    if (cabe <= 0) continue;
    aCreditar.push({ ...m, minutos: cabe });
    total += cabe;
  }
  return { aCreditar, saldoMin: total };
}

/** O próximo ganho que ainda dá para ter hoje e o que falta para ele (para o painel do modo leve). `null` = nada mais hoje. */
export type ProximoGanho =
  | { tipo: 'meta'; faltam: number }
  | { tipo: 'rodada'; faltam: 1 }
  | { tipo: 'revisoes'; faltam: number }
  | null;

export function proximoGanho(p: ProgressoDoDia, saldoMin: number): ProximoGanho {
  if (saldoMin >= MINUTOS_AO_VIVO.ganhoTetoDiaMin) return null;
  const g = MINUTOS_AO_VIVO.ganhos;
  if (!p.metaConcluida) return { tipo: 'meta', faltam: Math.max(1, p.missoesTotal - p.missoesFechadas) };
  if (p.rodadasBoas < g.rodada80.vezesDia) return { tipo: 'rodada', faltam: 1 };
  if (Math.floor(p.revisoesCertas / REVISOES_POR_GANHO) < g.revisoes20.vezesDia)
    return { tipo: 'revisoes', faltam: REVISOES_POR_GANHO - (p.revisoesCertas % REVISOES_POR_GANHO) };
  return null;
}
