/**
 * O ELENCO DO LIVRO DO CATÁLOGO (T3 do audiolivros, F3): quem fala cada frase de um capítulo, gerado OFFLINE
 * (`scripts/livros/gerar-elenco.mjs`, `claude -p`/`agy -p`, zero de API) e guardado em `elenco/<livro>/<nn>.json`.
 *
 * O arquivo é alinhado ao ÍNDICE da frase do leitor (o mesmo de `audiolivro.ts`) e carrega o hash das frases:
 * texto que mudou depois ⇒ o arquivo não vale e a heurística/narrador cobre. Nada aqui lê rede, disco ou DOM.
 *
 * Três peças puras:
 *  · `montarElencoDoCapitulo`: valida a resposta do modelo (`validarMarcacaoDaIa`) e cai na heurística onde faltar;
 *  · `faixasDeTimbre`: que voz do motor fala cada personagem (o narrador mantém a voz do livro);
 *  · `avaliarElencoContraOuro` + `livroFicaComElenco`: o portão do gold set (≥ 90% nas explícitas e ≥ 75% nas
 *    implícitas; abaixo disso o livro fica só com o narrador).
 */
import {
  atribuirVozes,
  CONFIANCA_MINIMA,
  type FraseMarcada,
  marcarFrases,
  validarMarcacaoDaIa,
} from '../avatar/elenco';
import { hashDasFrases } from './audiolivro';

export const VERSAO_DO_ELENCO_DO_LIVRO = 1;

/** Uma frase do capítulo: `falante: null` = narrador. `emocao` já é uma emoção válida do avatar. */
export interface FraseDoElenco {
  indice: number;
  falante: string | null;
  emocao: string;
  confianca: number;
}

export interface ElencoDoCapitulo {
  versao: typeof VERSAO_DO_ELENCO_DO_LIVRO;
  livroId: string;
  nn: number;
  idioma: string;
  /** `hashDasFrases` do capítulo: a trava de texto que mudou. */
  hashDasFrases: string;
  /** A ficha: só estes nomes podem ser falante. */
  personagens: string[];
  frases: FraseDoElenco[];
}

export interface RelatorioDoElenco {
  /** Frases que o modelo marcou e passaram na validação. */
  doModelo: number;
  /** Frases em que o modelo faltou ou errou o formato e a heurística cobriu. */
  daHeuristica: number;
  inventadas: number;
  invalidas: number;
  /** Frases que ficaram com o narrador por confiança abaixo do mínimo. */
  paraONarrador: number;
}

export interface EntradaDoElenco {
  livroId: string;
  nn: number;
  idioma: string;
  textos: readonly string[];
  personagens: readonly string[];
  /** A resposta crua do modelo (JSON já lido) ou `null` quando não houve. */
  bruto: unknown;
}

/** Valida a resposta do modelo, cobre os buracos com a heurística e devolve o arquivo do capítulo. Nunca lança. */
export async function montarElencoDoCapitulo(
  e: EntradaDoElenco,
): Promise<{ elenco: ElencoDoCapitulo; relatorio: RelatorioDoElenco }> {
  const personagens = [...e.personagens];
  const v = validarMarcacaoDaIa(e.bruto, e.textos, personagens);
  const heuristica = v.faltantes
    ? marcarFrases(
        e.textos.map((t) => t),
        { idioma: e.idioma, personagens },
      )
    : [];
  let doModelo = 0;
  let daHeuristica = 0;
  let paraONarrador = 0;
  const frases = e.textos.map((texto, i): FraseDoElenco => {
    const daIa = v.marcadas[i];
    const m: FraseMarcada | null = daIa ?? (heuristica.length === e.textos.length ? (heuristica[i] ?? null) : null);
    if (daIa) doModelo += 1;
    else daHeuristica += 1;
    if (!m || m.confianca < CONFIANCA_MINIMA) {
      paraONarrador += 1;
      return { indice: i, falante: null, emocao: 'neutro', confianca: m?.confianca ?? 0 };
    }
    return {
      indice: i,
      falante: m.falante.tipo === 'personagem' && m.falante.nome ? m.falante.nome : null,
      emocao: m.emocao,
      confianca: m.confianca,
    };
  });
  return {
    elenco: {
      versao: VERSAO_DO_ELENCO_DO_LIVRO,
      livroId: e.livroId,
      nn: e.nn,
      idioma: e.idioma,
      hashDasFrases: await hashDasFrases(e.textos),
      personagens,
      frases,
    },
    relatorio: { doModelo, daHeuristica, inventadas: v.inventadas, invalidas: v.invalidas, paraONarrador },
  };
}

/**
 * O arquivo do elenco como `previas` de `planejarElenco`/`falaDaFrase`. Arquivo de outro texto (hash diferente),
 * de outra versão ou mal formado ⇒ `null` (a heurística cobre, nunca silêncio). Nome fora da ficha vira narrador.
 */
export async function elencoComoPrevias(
  elenco: unknown,
  textos: readonly string[],
): Promise<(FraseMarcada | null)[] | null> {
  const e = elenco as Partial<ElencoDoCapitulo> | null;
  if (!e || e.versao !== VERSAO_DO_ELENCO_DO_LIVRO || !Array.isArray(e.frases) || !Array.isArray(e.personagens))
    return null;
  if (e.frases.length !== textos.length || e.hashDasFrases !== (await hashDasFrases(textos))) return null;
  const nomes = e.personagens as string[];
  return textos.map((texto, i) => {
    const f = e.frases![i] as Partial<FraseDoElenco> | undefined;
    if (!f || f.indice !== i || typeof f.confianca !== 'number') return null;
    const personagem = typeof f.falante === 'string' && nomes.includes(f.falante);
    return {
      indice: i,
      texto,
      falante: personagem ? { tipo: 'personagem' as const, nome: f.falante as string } : { tipo: 'narrador' as const },
      emocao: (f.emocao ?? 'neutro') as FraseMarcada['emocao'],
      confianca: f.confianca,
    };
  });
}

/* ── Faixas de timbre ── */

/** O áudio COM elenco é publicado numa "voz" própria: `F1` (narrador único) e `F1-elenco` convivem no mesmo livro. */
export const SUFIXO_DA_VOZ_COM_ELENCO = '-elenco';
export const vozDoElenco = (voz: string): string => `${voz}${SUFIXO_DA_VOZ_COM_ELENCO}`;

/** Timbres distintos mínimos (narrador + personagens) para o áudio gravado ter elenco; menos que isso, só narrador. */
export const TIMBRES_MINIMOS_DO_ELENCO = 2;

export interface FaixasDeTimbre {
  /** A voz do narrador (a do manifesto). */
  narrador: string | null;
  /** Personagem da ficha ⇒ voz do motor. */
  personagens: Record<string, string>;
  /** Quantos timbres diferentes o livro usa, narrador incluído. */
  timbres: number;
  /** `false`: sem vozes suficientes, o livro sai só com o narrador (`elenco: false` no manifesto). */
  elenco: boolean;
}

/**
 * Que voz do motor fala cada personagem. Determinístico (por hash do nome), com a voz do narrador reservada: as
 * personagens dividem as outras. Só as vozes da lista FECHADA do motor entram (nunca clonagem).
 */
export function faixasDeTimbre(
  personagens: readonly string[],
  vozesDoMotor: readonly string[],
  vozDoNarrador: string,
  idioma?: string,
): FaixasDeTimbre {
  const dist = atribuirVozes(
    personagens,
    vozesDoMotor.map((id) => ({ id })),
    { vozPrincipal: vozDoNarrador, ...(idioma ? { idioma } : {}) },
  );
  const usadas = new Set<string>(Object.values(dist.personagens));
  if (dist.narrador) usadas.add(dist.narrador);
  const timbres = usadas.size;
  const elenco = dist.narrador === vozDoNarrador && timbres >= TIMBRES_MINIMOS_DO_ELENCO && personagens.length > 0;
  return elenco
    ? { narrador: dist.narrador, personagens: dist.personagens, timbres, elenco }
    : { narrador: dist.narrador ?? vozDoNarrador, personagens: {}, timbres: 1, elenco: false };
}

/** A voz de cada frase de um capítulo (a do narrador quando `falante` é `null`, ou a personagem não tem faixa). */
export function vozesPorFrase(elenco: ElencoDoCapitulo, faixas: FaixasDeTimbre): string[] {
  const narrador = faixas.narrador ?? '';
  return elenco.frases.map((f) =>
    faixas.elenco && f.falante ? (faixas.personagens[f.falante] ?? narrador) : narrador,
  );
}

/* ── Portão do gold set ── */

export const LIMIARES_DO_GOLD_SET = { explicitas: 0.9, implicitas: 0.75 } as const;

/** Tamanho mínimo do gold set por idioma (falas de personagem): spec 6.7 / tarefa 4.2. */
export const TAMANHO_MINIMO_DO_GOLD_SET: Record<string, number> = { pt: 200, es: 100, en: 100 };

export interface PistaDeOuro {
  falante: string;
  pista: 'explicita' | 'implicita' | 'ambigua' | 'fraca';
}

export interface Taxa {
  acertos: number;
  total: number;
  taxa: number;
}

const taxa = (acertos: number, total: number): Taxa => ({ acertos, total, taxa: total ? acertos / total : 1 });

export interface AvaliacaoDoElenco {
  explicitas: Taxa;
  implicitas: Taxa;
  /** O gold set tem o tamanho mínimo do idioma? Sem isso o portão não vale. */
  amostraSuficiente: boolean;
  aprovado: boolean;
  motivos: string[];
}

/**
 * Acurácia de ATRIBUIÇÃO (só as falas de personagem do ouro) do que a pessoa ouviria: confiança abaixo do mínimo
 * cai no narrador e conta como erro. `dado[i]` é o falante marcado (`null` = narrador) para `ouro[i]` ('narrador'
 * ou o nome). Aprovado só com as duas taxas no limiar E com a amostra do tamanho mínimo do idioma.
 */
export function avaliarElencoContraOuro(
  idioma: string,
  ouro: readonly PistaDeOuro[],
  dado: readonly ({ falante: string | null; confianca: number } | null)[],
): AvaliacaoDoElenco {
  let ex = [0, 0];
  let im = [0, 0];
  let falas = 0;
  ouro.forEach((g, i) => {
    if (g.falante === 'narrador') return;
    falas += 1;
    const m = dado[i];
    const ouvido = m && m.confianca >= CONFIANCA_MINIMA ? (m.falante ?? 'narrador') : 'narrador';
    const ok = ouvido === g.falante ? 1 : 0;
    if (g.pista === 'explicita') ex = [ex[0] + ok, ex[1] + 1];
    else if (g.pista === 'implicita') im = [im[0] + ok, im[1] + 1];
  });
  const explicitas = taxa(ex[0], ex[1]);
  const implicitas = taxa(im[0], im[1]);
  const minimo = TAMANHO_MINIMO_DO_GOLD_SET[idioma.slice(0, 2).toLowerCase()] ?? Infinity;
  const amostraSuficiente = falas >= minimo;
  const motivos: string[] = [];
  if (explicitas.taxa < LIMIARES_DO_GOLD_SET.explicitas)
    motivos.push(`explícitas ${(explicitas.taxa * 100).toFixed(1)}% < ${LIMIARES_DO_GOLD_SET.explicitas * 100}%`);
  if (implicitas.taxa < LIMIARES_DO_GOLD_SET.implicitas)
    motivos.push(`implícitas ${(implicitas.taxa * 100).toFixed(1)}% < ${LIMIARES_DO_GOLD_SET.implicitas * 100}%`);
  if (!amostraSuficiente)
    motivos.push(`amostra de ${falas} falas < ${minimo === Infinity ? 'idioma sem meta' : minimo}`);
  return { explicitas, implicitas, amostraSuficiente, aprovado: motivos.length === 0, motivos };
}

/** O livro só ganha elenco no áudio se o idioma dele passou no portão; senão fica só com o narrador. */
export const livroFicaComElenco = (avaliacaoDoIdioma: AvaliacaoDoElenco | undefined): boolean =>
  avaliacaoDoIdioma?.aprovado === true;
