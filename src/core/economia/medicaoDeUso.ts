/**
 * A MEDIÇÃO DE USO DA FASE 0 (openspec `economia-de-uso`, tarefa 1.1): o contrato puro do relato diário e da leitura agregada.
 *
 * O QUE ENTRA. Uma vez por dia, com a flag `medicao_de_uso` ligada, o app manda o RELATO do dia anterior: só a data, os minutos
 * de Ao vivo e se o aparelho tem IA local. Nada de texto, idioma, vídeo ou identificador (`validarRelatoDoDia` recusa qualquer
 * campo a mais). O servidor junta o que só ele sabe (perfil protegido e faixa de uso da franquia) e SOMA uma pessoa em cada
 * célula do dia (`celulasDoRelato`). Nenhuma linha por pessoa é guardada.
 *
 * O QUE SAI (a regra de publicação, `design.md` "Regra de publicação da medição"). Só BLOCOS fixos de 28 dias, alinhados a
 * `INICIO_DOS_BLOCOS`, que não se sobrepõem e só depois de fechados: não existe janela de tamanho livre nem detalhe por dia, então
 * não há diferença entre leituras que isole um dia. Dentro do bloco, cada grupo de células tem UMA margem publicada; célula de 1 a
 * 4 pessoas vira `null`, com supressão complementar, e toda contagem é arredondada para múltiplo de 5. O resumo do portão é
 * calculado só com o que foi publicado. Perfil protegido (menor, idade não declarada) entra SÓ na contagem total.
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

/** Uma linha contada, como o banco guarda (por dia; o dia NUNCA é publicado sozinho). */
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

// ───────────────────────────── a regra de publicação ─────────────────────────────

/** O tamanho do bloco publicado: 28 dias (o portão pede 4 semanas). É o ÚNICO tamanho; não há janela livre. */
export const DIAS_DO_BLOCO = 28;
/** O primeiro dia do bloco 0 (uma segunda-feira, antes de a flag poder ser ligada). Os blocos não se sobrepõem. */
export const INICIO_DOS_BLOCOS = '2026-11-30';
/** Um bloco só é publicado depois de fechado E de passado o prazo do relato atrasado (2 dias + o fuso). */
export const DIAS_PARA_FECHAR_O_BLOCO = 3;
/** Toda contagem publicada é arredondada para o múltiplo de 5 mais próximo. */
export const ARREDONDAMENTO = 5;

const msDoDia = (d: string): number => Date.parse(`${d}T00:00:00Z`);
const diaDoMs = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** O índice do bloco de um dia (negativo antes de `INICIO_DOS_BLOCOS`). */
export function blocoDoDia(dia: string): number {
  return Math.floor((msDoDia(dia) - msDoDia(INICIO_DOS_BLOCOS)) / DIA_MS / DIAS_DO_BLOCO);
}

/** Os dias do bloco `indice`, inclusive. */
export function diasDoBloco(indice: number): { de: string; ate: string } {
  const ini = msDoDia(INICIO_DOS_BLOCOS) + indice * DIAS_DO_BLOCO * DIA_MS;
  return { de: diaDoMs(ini), ate: diaDoMs(ini + (DIAS_DO_BLOCO - 1) * DIA_MS) };
}

/** O bloco já pode ser publicado? Só depois de `ate + DIAS_PARA_FECHAR_O_BLOCO` (nenhum relato novo cai nele). */
export function blocoFechado(indice: number, hojeUtc: string): boolean {
  if (!Number.isInteger(indice) || indice < 0) return false;
  return msDoDia(hojeUtc) > msDoDia(diasDoBloco(indice).ate) + DIAS_PARA_FECHAR_O_BLOCO * DIA_MS;
}

/** O último bloco fechado, ou `null` se nenhum fechou ainda. */
export function ultimoBlocoFechado(hojeUtc: string): number | null {
  let n = blocoDoDia(hojeUtc);
  while (n >= 0 && !blocoFechado(n, hojeUtc)) n--;
  return n >= 0 ? n : null;
}

/** Arredonda para o múltiplo de `ARREDONDAMENTO` mais próximo. */
export const arredondar = (n: number): number => Math.round(n / ARREDONDAMENTO) * ARREDONDAMENTO;

/**
 * Publica UM grupo de células que somam a uma margem publicada (o total de adultos, ou o total de um aparelho):
 *   1. célula de 1 a 4 pessoas vira `null`; zero fica zero (não há ninguém para revelar);
 *   2. supressão complementar: se só UMA célula ficaria `null`, a menor das outras positivas também fica (a margem menos as
 *      publicadas a revelaria);
 *   3. o resto é arredondado para múltiplo de 5, então nem margem menos publicadas dá a contagem exata.
 */
export function publicarGrupo(
  contagens: Readonly<Record<string, number>>,
  minimo = MINIMO_DO_GRUPO,
): Record<string, number | null> {
  const saida: Record<string, number | null> = {};
  for (const [k, n] of Object.entries(contagens)) saida[k] = n > 0 && n < minimo ? null : n;
  if (Object.values(saida).filter((v) => v === null).length === 1) {
    const outra = Object.entries(saida)
      .filter(([, n]) => typeof n === 'number' && n > 0)
      .sort((a, b) => (a[1] as number) - (b[1] as number))[0];
    if (outra) saida[outra[0]] = null;
  }
  for (const [k, v] of Object.entries(saida)) if (v !== null) saida[k] = arredondar(v);
  return saida;
}

/** Uma margem publicada (total): 1 a 4 vira `null`; o resto, arredondado. */
const publicarTotal = (n: number, minimo: number): number | null => (n > 0 && n < minimo ? null : arredondar(n));

/** O resumo do bloco que o portão da Fase 0 lê. Frações de 0 a 1; `null` = suprimido ou sem dado. */
export interface ResumoDaJanela {
  pessoasDiaAdultas: number | null;
  pessoasDiaProtegidas: number | null;
  minutosP50: number | null;
  minutosP90: number | null;
  fracaoAcimaDoTeto: number | null;
  fracaoSemIaLocal: number | null;
  fracaoSemIaLocalComFranquiaEsgotada: number | null;
  /** As frações que saíram como limite superior (numerador suprimido: de 1 a 4 pessoas, ou complementar). */
  limitesSuperiores: Array<keyof ResumoDaJanela>;
}

/**
 * O que um bloco publica. NENHUM detalhe por dia (dia isolado seria diferença entre blocos). As faixas de minutos são de TODOS os
 * adultos, sem divisão por aparelho; o aparelho é uma margem à parte; a franquia sai só para o aparelho sem IA local, cuja margem
 * é a do aparelho. Assim cada grupo tem uma margem só, e nenhuma soma de outro grupo a reconstrói.
 */
export interface AgregadoPublicavel {
  v: typeof VERSAO_DO_RELATO;
  bloco: number;
  de: string;
  ate: string;
  minimoDoGrupo: number;
  arredondamento: number;
  total: { adulto: number | null; protegido: number | null };
  minutos: Record<string, number | null> | null;
  aparelho: Record<Aparelho, number | null> | null;
  franquiaSemIaLocal: Record<FaixaDaFranquia, number | null> | null;
  resumo: ResumoDaJanela;
  gastoPorCategoria: Record<CategoriaDoGasto, GastoDaCategoria>;
}

const somaDe = (linhas: readonly LinhaContada[], dimensao: string, valor: string): number =>
  linhas.filter((l) => l.dimensao === dimensao && l.valor === valor).reduce((s, l) => s + l.pessoas, 0);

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
 * O resumo, calculado SÓ com o que já foi publicado (contagens arredondadas; célula suprimida não entra). Fração de numerador
 * suprimido sai como LIMITE SUPERIOR `minimo / total` (o portão compara com "≤ X%", então o limite é conservador).
 */
function resumoDoPublicado(
  a: Omit<AgregadoPublicavel, 'resumo' | 'gastoPorCategoria'>,
  minimo: number,
): ResumoDaJanela {
  const adultos = a.total.adulto;
  const r: ResumoDaJanela = {
    pessoasDiaAdultas: adultos,
    pessoasDiaProtegidas: a.total.protegido,
    minutosP50: null,
    minutosP90: null,
    fracaoAcimaDoTeto: null,
    fracaoSemIaLocal: null,
    fracaoSemIaLocalComFranquiaEsgotada: null,
    limitesSuperiores: [],
  };
  if (!adultos || !a.minutos || !a.aparelho || !a.franquiaSemIaLocal) return r;
  const porFaixa = Object.fromEntries(Object.entries(a.minutos).map(([k, v]) => [k, v ?? 0]));
  const fr = (v: number | null, chave: keyof ResumoDaJanela): number | null => {
    if (v === null) {
      r.limitesSuperiores.push(chave);
      return fracao(minimo, adultos);
    }
    return fracao(v, adultos);
  };
  r.minutosP50 = percentilDasFaixas(porFaixa, 0.5);
  r.minutosP90 = percentilDasFaixas(porFaixa, 0.9);
  r.fracaoAcimaDoTeto = fr(a.minutos['180+'] === undefined ? 0 : a.minutos['180+'], 'fracaoAcimaDoTeto');
  r.fracaoSemIaLocal = fr(a.aparelho.sem_ia_local, 'fracaoSemIaLocal');
  r.fracaoSemIaLocalComFranquiaEsgotada = fr(a.franquiaSemIaLocal.esgotada, 'fracaoSemIaLocalComFranquiaEsgotada');
  return r;
}

const GASTO_ZERO = (): GastoDaCategoria => ({ microUsd: 0, chamadas: 0, unidades: 0 });

/**
 * A leitura publicável do BLOCO `bloco` (28 dias fixos e alinhados; quem chama confere `blocoFechado`). As linhas fora do bloco
 * e as de dimensão ou valor desconhecido são ignoradas. O gasto por categoria é do serviço (sem pessoa) e sai sem supressão.
 */
export function agregadoPublicavel(o: {
  bloco: number;
  linhas: readonly LinhaContada[];
  gasto: ReadonlyArray<{ dia?: string; categoria: string } & GastoDaCategoria>;
  minimo?: number;
}): AgregadoPublicavel {
  const minimo = o.minimo ?? MINIMO_DO_GRUPO;
  const { de, ate } = diasDoBloco(o.bloco);
  const dentro = o.linhas.filter((l) => l.dia >= de && l.dia <= ate);
  const adultosBrutos = somaDe(dentro, 'total', 'adulto');
  const aberto = adultosBrutos >= minimo;
  const minutosBrutos = Object.fromEntries(
    ROTULOS_DE_MINUTOS.map((f) => [f, APARELHOS.reduce((s, ap) => s + somaDe(dentro, 'minutos', `${ap}:${f}`), 0)]),
  );
  const aparelhoBruto = Object.fromEntries(
    APARELHOS.map((ap) => [ap, ROTULOS_DE_MINUTOS.reduce((s, f) => s + somaDe(dentro, 'minutos', `${ap}:${f}`), 0)]),
  ) as Record<Aparelho, number>;
  const semIaAberto = aparelhoBruto.sem_ia_local >= minimo;
  const franquiaBruta = Object.fromEntries(
    FAIXAS_DA_FRANQUIA.map((f) => [f, somaDe(dentro, 'franquia', `sem_ia_local:${f}`)]),
  ) as Record<FaixaDaFranquia, number>;
  const parcial: Omit<AgregadoPublicavel, 'resumo' | 'gastoPorCategoria'> = {
    v: VERSAO_DO_RELATO,
    bloco: o.bloco,
    de,
    ate,
    minimoDoGrupo: minimo,
    arredondamento: ARREDONDAMENTO,
    total: {
      adulto: publicarTotal(adultosBrutos, minimo),
      protegido: publicarTotal(somaDe(dentro, 'total', 'protegido'), minimo),
    },
    minutos: aberto ? publicarGrupo(minutosBrutos, minimo) : null,
    aparelho: aberto ? (publicarGrupo(aparelhoBruto, minimo) as Record<Aparelho, number | null>) : null,
    franquiaSemIaLocal: aberto
      ? semIaAberto
        ? (publicarGrupo(franquiaBruta, minimo) as Record<FaixaDaFranquia, number | null>)
        : (Object.fromEntries(FAIXAS_DA_FRANQUIA.map((f) => [f, franquiaBruta[f] > 0 ? null : 0])) as Record<
            FaixaDaFranquia,
            number | null
          >)
      : null,
  };
  const gastoPorCategoria = Object.fromEntries(CATEGORIAS_DO_GASTO.map((c) => [c, GASTO_ZERO()])) as Record<
    CategoriaDoGasto,
    GastoDaCategoria
  >;
  for (const g of o.gasto) {
    if (!ehCategoriaDoGasto(g.categoria) || (g.dia !== undefined && (g.dia < de || g.dia > ate))) continue;
    const alvo = gastoPorCategoria[g.categoria];
    alvo.microUsd += g.microUsd;
    alvo.chamadas += g.chamadas;
    alvo.unidades += g.unidades;
  }
  return { ...parcial, resumo: resumoDoPublicado(parcial, minimo), gastoPorCategoria };
}
