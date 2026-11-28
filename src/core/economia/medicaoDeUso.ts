/**
 * A MEDIÇÃO DE USO DA FASE 0 (openspec `economia-de-uso`, tarefa 1.1): o contrato puro do relato diário e da leitura agregada.
 *
 * O QUE ENTRA. Uma vez por dia, com a flag `medicao_de_uso` ligada, o app manda o RELATO do dia anterior: só a data, os minutos
 * de Ao vivo e se o aparelho tem IA local. Nada de texto, idioma, vídeo ou identificador (`validarRelatoDoDia` recusa qualquer
 * campo a mais). O servidor junta o que só ele sabe (perfil protegido e faixa de uso da franquia) e SOMA uma pessoa em cada
 * célula (`celulasDoRelato`). Nenhuma linha por pessoa é guardada.
 *
 * O QUE SAI. A leitura (`agregadoPublicavel`) devolve só números e datas, com SUPRESSÃO: célula com 1 a 4 pessoas vira `null`, e
 * quando só uma célula de um grupo seria suprimida a menor das outras também é (senão a subtração pelo total a revelaria). Dia
 * com menos de 5 adultos sai inteiro como `null`. Perfil protegido (menor, idade não declarada) entra SÓ na contagem total do
 * dia, nunca nas faixas.
 *
 * PURO E ISOMÓRFICO: sem React, rede nem banco. O servidor (`server/lib/medicaoDeUso.ts`) e o portão
 * (`scripts/economia/portao.mjs`) leem daqui.
 */

/** Grupos com menos que isto são suprimidos (k-anonimato da Fase 0). */
export const MINIMO_DO_GRUPO = 5;

/** Versão do contrato do relato. */
export const VERSAO_DO_RELATO = 1;

/** Teto de minutos de um dia (24 h): relógio pulado no navegador é grampeado, não recusado. */
export const MAX_MINUTOS_DO_DIA = 1_440;

/** Quantos dias para trás um relato pode chegar (o dia local vai de −12 a +14 h do UTC, e o envio é no dia seguinte). */
export const DIAS_ACEITOS_NO_RELATO = 2;

/**
 * As faixas de minutos de Ao vivo por pessoa-dia (limite inferior de cada uma). A última, `180+`, é o teto do Grátis da Fase 1
 * (`MINUTOS_AO_VIVO.tetoDiaGratisMin`): a fração nela é o "% dos dias acima do teto" do portão.
 */
export const FAIXAS_DE_MINUTOS = [0, 10, 20, 40, 60, 90, 120, 180] as const;

export type Aparelho = 'com_ia_local' | 'sem_ia_local';
export const APARELHOS: readonly Aparelho[] = ['com_ia_local', 'sem_ia_local'];

/** O uso da franquia de nuvem do mês: a do plano, ou a do alívio no Grátis. */
export type FaixaDaFranquia = 'sem_franquia' | 'abaixo_de_80' | 'de_80_a_99' | 'esgotada';
export const FAIXAS_DA_FRANQUIA: readonly FaixaDaFranquia[] = [
  'sem_franquia',
  'abaixo_de_80',
  'de_80_a_99',
  'esgotada',
];

export type Segmento = 'adulto' | 'protegido';
export type Dimensao = 'total' | 'minutos' | 'franquia';

/** As categorias do gasto de IA por nível (tarefa 1.2): os três níveis da tradução, a voz natural e o STT. */
export const CATEGORIAS_DO_GASTO = ['rapida', 'nuance', 'polimento', 'voz', 'stt'] as const;
export type CategoriaDoGasto = (typeof CATEGORIAS_DO_GASTO)[number];
export const ehCategoriaDoGasto = (v: unknown): v is CategoriaDoGasto =>
  typeof v === 'string' && (CATEGORIAS_DO_GASTO as readonly string[]).includes(v);

/** O relato do dia, exatamente como o cliente manda. */
export interface RelatoDoDia {
  v: typeof VERSAO_DO_RELATO;
  /** O dia LOCAL da pessoa, `AAAA-MM-DD`. */
  dia: string;
  /** Minutos de Ao vivo no dia, inteiros, de 0 a 1.440. */
  minutosAoVivo: number;
  /** O aparelho não roda a IA local com folga (perfil leve, `src/lib/dispositivo/perfil.ts`). */
  aparelhoSemIaLocal: boolean;
}

const CHAVES_DO_RELATO = ['aparelhoSemIaLocal', 'dia', 'minutosAoVivo', 'v'];
const FORMATO_DO_DIA = /^\d{4}-\d{2}-\d{2}$/;
const DIA_MS = 86_400_000;

const diaValido = (d: string): boolean =>
  FORMATO_DO_DIA.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

/**
 * Valida o relato. `null` = fora do contrato (a rota responde 400). `hojeUtc` é o dia UTC do servidor: o relato tem de ser de um
 * dia entre `hojeUtc − DIAS_ACEITOS_NO_RELATO` e `hojeUtc + 1` (o fuso de +14 h já virou). Campo a mais também é recusado: é o
 * que garante que nenhum texto entra por aqui.
 */
export function validarRelatoDoDia(corpo: unknown, hojeUtc: string): RelatoDoDia | null {
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return null;
  const c = corpo as Record<string, unknown>;
  if (Object.keys(c).sort().join(',') !== CHAVES_DO_RELATO.join(',')) return null;
  if (c.v !== VERSAO_DO_RELATO || typeof c.aparelhoSemIaLocal !== 'boolean') return null;
  if (typeof c.dia !== 'string' || !diaValido(c.dia) || !diaValido(hojeUtc)) return null;
  const desvio = (Date.parse(`${c.dia}T00:00:00Z`) - Date.parse(`${hojeUtc}T00:00:00Z`)) / DIA_MS;
  if (desvio < -DIAS_ACEITOS_NO_RELATO || desvio > 1) return null;
  if (typeof c.minutosAoVivo !== 'number' || !Number.isFinite(c.minutosAoVivo) || c.minutosAoVivo < 0) return null;
  return {
    v: VERSAO_DO_RELATO,
    dia: c.dia,
    minutosAoVivo: Math.min(MAX_MINUTOS_DO_DIA, Math.round(c.minutosAoVivo)),
    aparelhoSemIaLocal: c.aparelhoSemIaLocal,
  };
}

/** O rótulo da faixa de minutos: `0-10`, `10-20`, …, `120-180`, `180+`. */
export function faixaDeMinutos(minutos: number): string {
  const m = Math.max(0, minutos);
  for (let i = FAIXAS_DE_MINUTOS.length - 1; i >= 0; i--) {
    if (m >= FAIXAS_DE_MINUTOS[i]) {
      const prox = FAIXAS_DE_MINUTOS[i + 1];
      return prox === undefined ? `${FAIXAS_DE_MINUTOS[i]}+` : `${FAIXAS_DE_MINUTOS[i]}-${prox}`;
    }
  }
  return '0-10';
}

/** Todos os rótulos de faixa de minutos, em ordem. */
export const ROTULOS_DE_MINUTOS: readonly string[] = FAIXAS_DE_MINUTOS.map((_, i) =>
  faixaDeMinutos(FAIXAS_DE_MINUTOS[i]),
);

/** A faixa de uso da franquia do mês. Teto 0 ou ausente = a conta não tem franquia de nuvem. */
export function faixaDaFranquia(usado: number, teto: number | null): FaixaDaFranquia {
  if (!teto || teto <= 0) return 'sem_franquia';
  const f = Math.max(0, usado) / teto;
  if (f >= 1) return 'esgotada';
  return f >= 0.8 ? 'de_80_a_99' : 'abaixo_de_80';
}

export interface Celula {
  dimensao: Dimensao;
  valor: string;
}

/**
 * As células que UM relato soma (uma pessoa em cada). Perfil protegido: só a contagem total. Adulto: o total, a faixa de minutos
 * por aparelho e a faixa da franquia por aparelho.
 */
export function celulasDoRelato(
  r: Pick<RelatoDoDia, 'minutosAoVivo' | 'aparelhoSemIaLocal'>,
  ctx: { segmento: Segmento; franquia: FaixaDaFranquia },
): Celula[] {
  if (ctx.segmento === 'protegido') return [{ dimensao: 'total', valor: 'protegido' }];
  const aparelho: Aparelho = r.aparelhoSemIaLocal ? 'sem_ia_local' : 'com_ia_local';
  return [
    { dimensao: 'total', valor: 'adulto' },
    { dimensao: 'minutos', valor: `${aparelho}:${faixaDeMinutos(r.minutosAoVivo)}` },
    { dimensao: 'franquia', valor: `${aparelho}:${ctx.franquia}` },
  ];
}

/** Uma linha contada, como o banco guarda. */
export interface LinhaContada {
  dia: string;
  dimensao: string;
  valor: string;
  pessoas: number;
}

/** O gasto de uma categoria no período (do `gasto_de_ia_por_nivel`; conta do serviço, sem pessoa). */
export interface GastoDaCategoria {
  microUsd: number;
  chamadas: number;
  unidades: number;
}

/** Valores possíveis de cada dimensão (o que não está aqui é descartado na leitura). */
const VALORES: Record<Exclude<Dimensao, 'total'>, readonly string[]> = {
  minutos: APARELHOS.flatMap((a) => ROTULOS_DE_MINUTOS.map((f) => `${a}:${f}`)),
  franquia: APARELHOS.flatMap((a) => FAIXAS_DA_FRANQUIA.map((f) => `${a}:${f}`)),
};

/**
 * Suprime um grupo de células: 1 a 4 pessoas vira `null`; zero fica zero (não há ninguém para revelar). Se só UMA célula ficaria
 * suprimida, a menor das outras positivas também é (supressão complementar), porque o total do dia é publicado.
 */
export function suprimir(
  contagens: Readonly<Record<string, number>>,
  minimo = MINIMO_DO_GRUPO,
): Record<string, number | null> {
  const saida: Record<string, number | null> = {};
  const pequenas: string[] = [];
  for (const [k, n] of Object.entries(contagens)) {
    if (n > 0 && n < minimo) {
      saida[k] = null;
      pequenas.push(k);
    } else saida[k] = n;
  }
  if (pequenas.length === 1) {
    const outra = Object.entries(saida)
      .filter(([, n]) => typeof n === 'number' && n > 0)
      .sort((a, b) => (a[1] as number) - (b[1] as number))[0];
    if (outra) saida[outra[0]] = null;
  }
  return saida;
}

/** Um dia publicável: só números (ou `null`, suprimido) e a data. */
export interface DiaPublicavel {
  dia: string;
  total: { adulto: number | null; protegido: number | null };
  minutos: Record<string, number | null> | null;
  franquia: Record<string, number | null> | null;
}

/** O resumo da janela que o portão da Fase 0 lê. Frações de 0 a 1; `null` = suprimido ou sem dado. */
export interface ResumoDaJanela {
  pessoasDiaAdultas: number | null;
  pessoasDiaProtegidas: number | null;
  minutosP50: number | null;
  minutosP90: number | null;
  fracaoAcimaDoTeto: number | null;
  fracaoSemIaLocal: number | null;
  fracaoSemIaLocalComFranquiaEsgotada: number | null;
  /** As frações que saíram como limite superior (numerador de 1 a 4 pessoas). */
  limitesSuperiores: Array<keyof ResumoDaJanela>;
}

export interface AgregadoPublicavel {
  v: typeof VERSAO_DO_RELATO;
  de: string;
  ate: string;
  minimoDoGrupo: number;
  dias: DiaPublicavel[];
  resumo: ResumoDaJanela;
  gastoPorCategoria: Record<CategoriaDoGasto, GastoDaCategoria>;
}

function contagensDe(linhas: readonly LinhaContada[], dimensao: Exclude<Dimensao, 'total'>): Record<string, number> {
  const c: Record<string, number> = Object.fromEntries(VALORES[dimensao].map((v) => [v, 0]));
  for (const l of linhas) if (l.dimensao === dimensao && l.valor in c) c[l.valor] += l.pessoas;
  return c;
}

const totalDe = (linhas: readonly LinhaContada[], valor: Segmento): number =>
  linhas.filter((l) => l.dimensao === 'total' && l.valor === valor).reduce((s, l) => s + l.pessoas, 0);

const doGrupo = (n: number, minimo: number): number | null => (n > 0 && n < minimo ? null : n);

/** Um dia: com menos de `minimo` adultos, minutos e franquia saem inteiros como `null`. */
function diaPublicavel(dia: string, linhas: readonly LinhaContada[], minimo: number): DiaPublicavel {
  const adultos = totalDe(linhas, 'adulto');
  const fechado = adultos < minimo;
  return {
    dia,
    total: { adulto: doGrupo(adultos, minimo), protegido: doGrupo(totalDe(linhas, 'protegido'), minimo) },
    minutos: fechado ? null : suprimir(contagensDe(linhas, 'minutos'), minimo),
    franquia: fechado ? null : suprimir(contagensDe(linhas, 'franquia'), minimo),
  };
}

/**
 * O percentil `p` (0 a 1) da distribuição em faixas, interpolando dentro da faixa. Na última (`180+`) devolve o limite inferior:
 * o portão só precisa saber que passou do teto. `null` sem contagem.
 */
export function percentilDasFaixas(porFaixa: Readonly<Record<string, number>>, p: number): number | null {
  const n = ROTULOS_DE_MINUTOS.map((r) => porFaixa[r] ?? 0);
  const total = n.reduce((s, x) => s + x, 0);
  if (total <= 0) return null;
  const alvo = p * total;
  let acum = 0;
  for (let i = 0; i < n.length; i++) {
    if (n[i] > 0 && acum + n[i] >= alvo) {
      const ini = FAIXAS_DE_MINUTOS[i];
      const fim = FAIXAS_DE_MINUTOS[i + 1];
      if (fim === undefined) return ini;
      return Math.round((ini + ((alvo - acum) / n[i]) * (fim - ini)) * 10) / 10;
    }
    acum += n[i];
  }
  return FAIXAS_DE_MINUTOS[FAIXAS_DE_MINUTOS.length - 1];
}

const fracao = (a: number, b: number): number | null => (b > 0 ? Math.round((a / b) * 10_000) / 10_000 : null);

/**
 * A fração `a / b` sem revelar contagem pequena: numerador de 1 a 4 vira o LIMITE SUPERIOR `minimo / b` (o portão compara com
 * "≤ X%", então o limite é conservador), e a chave entra em `limitesSuperiores`.
 */
function fracaoSegura(
  a: number,
  b: number,
  minimo: number,
  chave: keyof ResumoDaJanela,
  limites: Array<keyof ResumoDaJanela>,
): number | null {
  if (a > 0 && a < minimo) {
    limites.push(chave);
    return fracao(minimo, b);
  }
  return fracao(a, b);
}

/**
 * O resumo da JANELA inteira, com as células somadas em todos os dias. Só sai com pelo menos `minimo` pessoas-dia adultas; os
 * percentis são da distribuição juntando os dois aparelhos (estatística de um grupo ≥ 5, não uma contagem), e cada fração com
 * numerador pequeno sai como limite superior (`fracaoSegura`).
 */
function resumoDaJanela(linhas: readonly LinhaContada[], minimo: number): ResumoDaJanela {
  const adultos = totalDe(linhas, 'adulto');
  const vazio: ResumoDaJanela = {
    pessoasDiaAdultas: doGrupo(adultos, minimo),
    pessoasDiaProtegidas: doGrupo(totalDe(linhas, 'protegido'), minimo),
    minutosP50: null,
    minutosP90: null,
    fracaoAcimaDoTeto: null,
    fracaoSemIaLocal: null,
    fracaoSemIaLocalComFranquiaEsgotada: null,
    limitesSuperiores: [],
  };
  if (adultos < minimo) return vazio;
  const porFaixa: Record<string, number> = {};
  let semIa = 0;
  for (const [k, v] of Object.entries(contagensDe(linhas, 'minutos'))) {
    const [aparelho, faixa] = k.split(':');
    porFaixa[faixa] = (porFaixa[faixa] ?? 0) + v;
    if (aparelho === 'sem_ia_local') semIa += v;
  }
  const esgotada = contagensDe(linhas, 'franquia')['sem_ia_local:esgotada'];
  const limites: Array<keyof ResumoDaJanela> = [];
  return {
    ...vazio,
    minutosP50: percentilDasFaixas(porFaixa, 0.5),
    minutosP90: percentilDasFaixas(porFaixa, 0.9),
    fracaoAcimaDoTeto: fracaoSegura(porFaixa['180+'] ?? 0, adultos, minimo, 'fracaoAcimaDoTeto', limites),
    fracaoSemIaLocal: fracaoSegura(semIa, adultos, minimo, 'fracaoSemIaLocal', limites),
    fracaoSemIaLocalComFranquiaEsgotada: fracaoSegura(
      esgotada,
      adultos,
      minimo,
      'fracaoSemIaLocalComFranquiaEsgotada',
      limites,
    ),
    limitesSuperiores: limites,
  };
}

const GASTO_ZERO = (): GastoDaCategoria => ({ microUsd: 0, chamadas: 0, unidades: 0 });

/**
 * A leitura publicável da janela `[de, ate]` (dias `AAAA-MM-DD`, inclusive): por dia e o resumo, já suprimidos, e o gasto por
 * categoria (do serviço, sem pessoa, sem supressão). Linha de dimensão ou valor desconhecido é ignorada.
 */
export function agregadoPublicavel(o: {
  de: string;
  ate: string;
  linhas: readonly LinhaContada[];
  gasto: ReadonlyArray<{ categoria: string } & GastoDaCategoria>;
  minimo?: number;
}): AgregadoPublicavel {
  const minimo = o.minimo ?? MINIMO_DO_GRUPO;
  const dentro = o.linhas.filter((l) => l.dia >= o.de && l.dia <= o.ate);
  const dias = [...new Set(dentro.map((l) => l.dia))].sort();
  const gastoPorCategoria = Object.fromEntries(CATEGORIAS_DO_GASTO.map((c) => [c, GASTO_ZERO()])) as Record<
    CategoriaDoGasto,
    GastoDaCategoria
  >;
  for (const g of o.gasto) {
    if (!ehCategoriaDoGasto(g.categoria)) continue;
    const alvo = gastoPorCategoria[g.categoria];
    alvo.microUsd += g.microUsd;
    alvo.chamadas += g.chamadas;
    alvo.unidades += g.unidades;
  }
  return {
    v: VERSAO_DO_RELATO,
    de: o.de,
    ate: o.ate,
    minimoDoGrupo: minimo,
    dias: dias.map((d) =>
      diaPublicavel(
        d,
        dentro.filter((l) => l.dia === d),
        minimo,
      ),
    ),
    resumo: resumoDaJanela(dentro, minimo),
    gastoPorCategoria,
  };
}
