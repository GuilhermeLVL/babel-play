import { randomUUID } from 'node:crypto'

import { and, desc, eq, inArray, isNull, type SQL, sql } from 'drizzle-orm'

import { tempoDeRespostaGravavel } from '../../../src/core/learning/calibracao'
import { nivelCefr } from '../../../src/core/learning/cefrWordlist'
import {
  calcularDificuldade,
  type CortesDeFaixa,
  cortesDoDeck,
  faixaDe,
  type FaixaDificuldade,
} from '../../../src/core/learning/dificuldade'
import {
  forcaDoCartao,
  LAPSES_QUE_REBAIXAM,
  LIMIAR_FAMILIAR_DIAS,
  LIMIAR_FIRME_DIAS,
} from '../../../src/core/learning/forcaDoCartao'
import { avaliarCartao, foraDoBulkAdd, type MotivoDescarte } from '../../../src/core/learning/quality'
import { ERROS_DE_DIFICIL } from '../../../src/core/learning/resumoDosCartoes'
import { type Grade, makeFsrs5, metaDeRetencao, type SchedulingState } from '../../../src/core/learning/scheduler'
import { MAX_BARALHOS_PESSOAIS, normalizarNomeDeBaralho } from '../../../src/core/palavras/baralhosPessoais'
import type { EstadoDoCartao } from '../../../src/core/palavras/estados'
import { type AcaoEmLote, etiquetasDepoisDoLote, idsDoLote } from '../../../src/core/palavras/lote'
import { chaveDedup as chaveDedupDoNucleo } from '../../../src/core/texto/palavra'
import type { UserId } from '../../lib/authContext'
import { garantirNiveis } from '../../lib/niveisDaTrilha'
import { versaoDaChaveDedup } from '../../lib/versaoDaChaveDedup'
import { db, emTransacao, type ExecutorDb, linhas, travarUsuario } from '../db'
import { type ColunaCompacta, lerCompacto } from '../leituraCompacta'
import { atualizarEmLotes, inserirEmLotes, rodarLote, tamanhoDoLoteDeInsert } from '../lotes'
import { ankiDecks, ankiNotes, reviewLogs, sessions, vocabCards, vocabOccurrences } from '../schema'
import { agregadosRepo } from './agregados'
import { exerciseResultsRepo } from './exerciseResults'

// FSRS-5 lift do desktop (núcleo isomórfico) — o agendamento roda no servidor.
const fsrs = makeFsrs5()

/**
 * Mistura 50% médio / 25% fácil / 25% difícil, completando com o que houver.
 * Um recorte que só tem 2 difíceis não pode devolver 2 itens numa rodada de 8 — completa e a UI
 * declara que completou (ver spec da F6).
 */
function balancear<T extends { difficultyScore: number | null }>(
  cartoes: T[],
  limite: number,
  cortes?: CortesDeFaixa,
): T[] {
  const faixa = (c: T) => (c.difficultyScore == null ? 'medio' : faixaDe(c.difficultyScore, cortes))
  const por = { facil: [] as T[], medio: [] as T[], dificil: [] as T[] }
  for (const c of cartoes) por[faixa(c) as 'facil' | 'medio' | 'dificil'].push(c)
  const alvo = {
    medio: Math.round(limite * 0.5),
    facil: Math.round(limite * 0.25),
    dificil: limite - Math.round(limite * 0.5) - Math.round(limite * 0.25),
  }
  const out: T[] = []
  for (const k of ['medio', 'facil', 'dificil'] as const) out.push(...por[k].slice(0, alvo[k]))
  if (out.length < limite) {
    const usados = new Set(out)
    for (const c of cartoes) {
      if (out.length >= limite) break
      if (!usados.has(c)) out.push(c)
    }
  }
  return out.slice(0, limite)
}

export type VocabCard = typeof vocabCards.$inferSelect

/** O que os agregados diários precisam de uma revisão já gravada (para tirá-la das vivas). */
const COLUNAS_DA_REVISAO_AGREGAVEL = {
  id: reviewLogs.id,
  createdAt: reviewLogs.createdAt,
  reviewedAt: reviewLogs.reviewedAt,
  grade: reviewLogs.grade,
  prevStability: reviewLogs.prevStability,
  respostaMs: reviewLogs.respostaMs,
  retencaoPrevista: reviewLogs.retencaoPrevista,
}

function revisaoAgregavel(
  r: {
    createdAt: number
    reviewedAt: number | null
    grade: number | null
    prevStability: number | null
    respostaMs: number | null
    retencaoPrevista: number | null
  },
  srcLang: string | null,
) {
  return {
    em: r.reviewedAt ?? r.createdAt,
    srcLang,
    grade: r.grade,
    nova: r.prevStability == null,
    respostaMs: r.respostaMs,
    retencaoPrevista: r.retencaoPrevista,
  }
}

/**
 * O FILTRO FACETADO da tela de jogos (openspec/changes/seletor-facetado) — UNIÃO dentro de cada
 * faceta, INTERSEÇÃO entre facetas. Nomes e forma FIXADOS pelo agente do núcleo cliente; não mude.
 */
export interface FiltroFacetado {
  fontes: Array<'baralho' | 'sessao' | 'trilha'>
  baralhos?: string[]
  sessoes?: string[]
  /** Bases ISO-639-1 ('en'). */
  idiomas?: string[]
  recorte?: {
    nuncaVistas?: boolean
    pedindoRevisao?: boolean
    niveis?: string[]
    dificeisIds?: string[]
  }
  midia?: {
    comTraducao?: boolean
    comFrase?: boolean
  }
}

/** Um cartão recusado na entrada, com o motivo — a tela mostra, não engole. */
export interface SkippedCard {
  word: string
  motivo: MotivoDescarte
}

/** O contrato declarado em `core/learning/contract.ts` e finalmente implementado. */
export interface BulkAddResult {
  /** Cartões NOVOS criados nesta chamada. */
  cards: VocabCard[]
  skipped: SkippedCard[]
  /** Palavras que já existiam e tiveram a ocorrência CONTADA em vez de descartada. */
  repetidas: string[]
}

/* Chave de deduplicação: palavra sem acento/caixa/pontuação + idioma base. A implementação mudou
   para `src/core/texto/palavra.ts` — o modo anônimo tinha a SUA, diferente em três pontos apesar
   do comentário dizer "mesma chave do servidor", e a divergência aparecia na migração (achado
   A24). O comportamento aqui não muda: a canônica é esta. */
/* A versão da chave (1 = a de sempre; 2 = por idioma, flag `chave_dedup_v2`) vem de `versaoDaChaveDedup`: todo
   `norm_key` do banco é de UMA versão só (a reescrita é `operacao.cjs chave-de-duplicata`). */
const chaveDedup = (word: string, srcLang: string | null | undefined) =>
  chaveDedupDoNucleo(word, srcLang, versaoDaChaveDedup())

export interface NewVocabCard {
  word: string
  back?: string
  sentence?: string
  srcLang?: string
  tgtLang?: string
  clozePrompt?: string
  clozeAnswer?: string
  sessionId?: string
  /** Nível CEFR já conhecido (lista curada). Quando ausente, o servidor estima. */
  cefrLevel?: string
  cefrConfidence?: number
}

/** Extrai o SchedulingState (contrato do FSRS) de uma linha de card.
 *  Exportado para server/db/manutencao.ts (migração de boot) reutilizar. */
/**
 * O agendamento le SETE colunas, e o parametro diz isso — em vez de exigir a linha inteira.
 *
 * Era `card: VocabCard`, a linha de 33 colunas. Quando `get` passou a devolver so o que sai do
 * servidor (`COLUNAS_DO_CARTAO`), o `strict` acusou: o tipo pedia `user_id`, `deleted_at` e outras
 * quatro que esta funcao nunca leu. Pedir mais do que se usa nao e conservador — e o que faz uma
 * mudanca de forma bater num lugar que nao tinha nada com ela.
 */
export function toState(
  card: Pick<VocabCard, 'box' | 'dueAt' | 'stability' | 'difficulty' | 'reps' | 'lapses' | 'lastReview'>,
): SchedulingState {
  return {
    box: card.box ?? 1,
    dueAt: card.dueAt ?? Date.now(),
    stability: card.stability ?? undefined,
    difficulty: card.difficulty ?? undefined,
    reps: card.reps ?? undefined,
    lapses: card.lapses ?? undefined,
    lastReview: card.lastReview ?? undefined,
  }
}

/** Uma nota do acervo Anki, tal como `projetarDoAnki` a recebe — já sem os detalhes do parser. */
export interface NotaParaProjetar {
  id: string
  frente: string | null
  verso: string | null
  exemplo: string | null
  /** 'desativacao' | 'manual' | null — decide reativar o cartão soft-deletado ou criar um novo. */
  motivoDaBaixa?: string | null
}

export interface ResultadoProjecao {
  /** Cartões NOVOS criados por esta chamada. */
  criados: number
  /** Notas que casaram com um cartão VIVO já existente (mesma normKey) — ganharam ocorrência. */
  reaproveitados: number
  /** Cartões soft-deletados RESSUSCITADOS (mesmo id, histórico preservado) — a armadilha da Decisão 4. */
  reativados: number
}

/** Teto por chamada de `ativarLote` — o mesmo número que o cliente já pratica (Decisão 3). */
export const LOTE_DE_ATIVACAO = 300

// Marco 1: userId obrigatório (branded) em TODA função deste repositório, sem exceção.
// P3-1: a migração de boot (que atravessa tenants) mudou para server/db/manutencao.ts.
/**
 * AS COLUNAS QUE SAEM DO SERVIDOR EM `GET /api/vocab` — e as seis que pararam de sair.
 *
 * MEDIDO em 2026-09-09 sobre o banco real (2.783 cartoes vivos, `vocab_cards` com 33 colunas):
 *
 *   | medida | valor |
 *   |---|---:|
 *   | resposta com `SELECT *` | 2.002,9 KB |
 *   | so os NOMES DE CHAVE, repetidos linha a linha | 1.084,4 KB (54%) |
 *   | resposta sem as seis colunas abaixo | 1.636,7 KB |
 *   | reducao | 18,3% |
 *
 * O achado que muda a leitura do numero: mais da METADE do corpo desta rota nao e dado, sao os
 * nomes das chaves repetidos 2.783 vezes. Cada coluna a menos vale ~65 KB, quase toda ela nome.
 *
 * DUAS DELAS NUNCA DEVERIAM TER SAIDO. `user_id` e `deleted_at` sao contabilidade interna: o
 * primeiro devolve ao cliente o identificador do dono, que ele ja sabe e nao precisa ver de volta,
 * e o segundo so pode ser NULL nesta consulta (o `WHERE` ja filtra) — viajava para dizer sempre a
 * mesma coisa.
 *
 * AS OUTRAS QUATRO foram conferidas uma a uma no cliente antes de sair, e essa conferencia mudou a
 * lista: `cloze_prompt`, `cloze_answer`, `cefr_source`, `last_seen_at` e `first_seen_at` PARECIAM
 * nao usadas, porque `rowToVocabCard` (src/data/rotas/vocabulario.ts:60) nao as nomeia — e sao
 * lidas, pelo espalhamento `...row`, em `Play.tsx`, `ResultadoDaRodada.tsx`, `CatalogoDePalavras.tsx`
 * e `core/learning/dificuldade.ts`. Ficam. Saem so `norm_key`, `src_lang_base`, `difficulty_at` e
 * `updated_at`, que nao tem nenhum leitor no cliente (`grep` em `src/`, fora do espelho anonimo,
 * que guarda `norm_key` no proprio IndexedDB e nao o recebe desta rota).
 *
 * A alternativa recusada foi PAGINAR. `GET /api/vocab/pagina` ja existe para quem pagina; esta
 * rota e chamada por cinco telas que precisam do baralho inteiro de uma vez (busca global, bingo,
 * analise, auditoria de idioma) e pagina-la trocaria uma requisicao de 2 MB por trinta de 70 KB,
 * com o mesmo total e mais latencia somada. O corpo grande e o preco de responder "o baralho
 * inteiro"; o que nao tem preco justificado e mandar coluna que ninguem le.
 */
const COLUNAS_DO_CARTAO = {
  id: vocabCards.id,
  createdAt: vocabCards.createdAt,
  sessionId: vocabCards.sessionId,
  word: vocabCards.word,
  back: vocabCards.back,
  phonetics: vocabCards.phonetics,
  sentence: vocabCards.sentence,
  srcLang: vocabCards.srcLang,
  tgtLang: vocabCards.tgtLang,
  inDeck: vocabCards.inDeck,
  box: vocabCards.box,
  dueAt: vocabCards.dueAt,
  stability: vocabCards.stability,
  difficulty: vocabCards.difficulty,
  reps: vocabCards.reps,
  lapses: vocabCards.lapses,
  lastReview: vocabCards.lastReview,
  clozePrompt: vocabCards.clozePrompt,
  clozeAnswer: vocabCards.clozeAnswer,
  cefrLevel: vocabCards.cefrLevel,
  cefrConfidence: vocabCards.cefrConfidence,
  addedAt: vocabCards.addedAt,
  occurrences: vocabCards.occurrences,
  firstSeenAt: vocabCards.firstSeenAt,
  lastSeenAt: vocabCards.lastSeenAt,
  cefrSource: vocabCards.cefrSource,
  difficultyScore: vocabCards.difficultyScore,
  /* A nota pessoal da palavra (etiquetas de palavras, migração PG 0012): vai com o baralho para o
     cliente ter a nota sem pedir o histórico de cada palavra. */
  nota: vocabCards.nota,
  /* As etiquetas do usuário (migração PG 0028): vão com o baralho, como a nota. */
  etiquetas: vocabCards.etiquetas,
  /* A bandeira e o baralho pessoal (migração PG 0073): marcas da pessoa, sem efeito na agenda. */
  bandeira: vocabCards.bandeira,
  baralhoPessoal: vocabCards.baralhoPessoal,
}

/**
 * O tipo DERIVA da selecao, e nao o contrario: acrescentar uma coluna a
 * `COLUNAS_DO_CARTAO` a faz aparecer aqui sozinha, e tirar uma faz o compilador achar quem a lia.
 * Escrever a lista duas vezes seria o jeito de as duas divergirem.
 */
export type CartaoParaCliente = {
  [K in keyof typeof COLUNAS_DO_CARTAO]: VocabCard[K & keyof VocabCard]
}

/** `COLUNAS_DO_CARTAO` para a leitura compacta: a mesma lista, na mesma ordem, pelo nome no banco. */
/* DUAS CHAVES FICAM DE FORA DO BARALHO NA REDE (desempenho 03/10/2026, ~6% do corpo): `phonetics` (o
   cliente a sobrescreve com '' em `rowToVocabCard`; a fonética vem do verbete) e `addedAt` (só a
   ORDEM do servidor a usa; nenhuma tela lê). `get`/PATCH continuam devolvendo-as, e o cliente
   tolera a ausência (os dois campos já eram opcionais para ele). */
const CHAVES_FORA_DO_BARALHO = new Set(['phonetics', 'addedAt'])
const COLUNAS_COMPACTAS_DO_CARTAO: ColunaCompacta[] = Object.entries(COLUNAS_DO_CARTAO)
  .filter(([chave]) => !CHAVES_FORA_DO_BARALHO.has(chave))
  .map(([chave, coluna]) =>
    coluna.columnType === 'PgText' ? ([chave, coluna.name, 'texto'] as const) : ([chave, coluna.name] as const),
  )

/**
 * A FORÇA 1–4 em SQL — o espelho de `forcaDoCartao` (`src/core/learning/forcaDoCartao.ts`), com os mesmos limiares
 * (constantes numéricas do núcleo, coladas cruas: não são entrada de ninguém). O teste da rota confere que o
 * filtro e a ordem em SQL dão a mesma força que a função.
 */
const forcaSql = sql`(CASE
  WHEN ${vocabCards.stability} IS NULL OR ${vocabCards.stability} <= 0 OR coalesce(${vocabCards.reps}, 0) = 0 THEN 1
  ELSE greatest(2, (CASE
      WHEN ${vocabCards.stability} < ${sql.raw(String(LIMIAR_FAMILIAR_DIAS))} THEN 2
      WHEN ${vocabCards.stability} < ${sql.raw(String(LIMIAR_FIRME_DIAS))} THEN 3
      ELSE 4 END)
    - (CASE WHEN coalesce(${vocabCards.lapses}, 0) >= ${sql.raw(String(LAPSES_QUE_REBAIXAM))} THEN 1 ELSE 0 END))
END)`

/** Sem revisão marcada = depois de todas (o fim do tempo que cabe num `bigint` e num `number`). */
const SEM_REVISAO = 8_640_000_000_000_000
const proximaRevisaoSql = sql`coalesce(${vocabCards.dueAt}, ${SEM_REVISAO})`

/** O teto de "adiar" um cartão (`patch.adiarAte`). */
const UM_ANO_MS = 366 * 86_400_000

export const vocabRepo = {
  /**
   * O baralho, com a marca de PROCEDÊNCIA que faltava.
   *
   * `vocab_cards.session_id` é NULL para cartão vindo da trilha — `bulkAdd` sanea o id
   * (`dosDono.has(...)`) e `trilha:en` não é sessão do dono. A origem sobrevive só em
   * `vocab_occurrences.origin_kind`, e o comentário de `origemDe()` acima registra que essa metade
   * foi consertada. A OUTRA metade não: o cliente ainda filtrava por `sourceSessionId ===
   * 'trilha:<lang>'`, comparação que NUNCA casa. Efeito: a fonte "trilha" nunca via as palavras
   * que a pessoa já errou, `nivelSugerido` devolvia A1 para sempre e o painel da trilha
   * anunciava 0%.
   *
   * DUAS CONSULTAS, e não uma subconsulta correlacionada: `idx_occ_origem` cobre
   * `(user_id, origin_kind)`, então a segunda é um lookup indexado único, em vez de um EXISTS por
   * linha sobre um baralho de milhares. `list()` roda depois de cada rodada — o custo importa.
   */
  async list(
    userId: UserId,
  ): Promise<
    Array<
      Omit<CartaoParaCliente, 'phonetics' | 'addedAt'> & { daTrilha: boolean; daAnki: boolean; baralhosAnki: string[] }
    >
  > {
    /* `daAnki` VIAJA PELA MESMA RAZÃO QUE `daTrilha`, e a falta dele custava o baralho inteiro: a
       régua de qualidade tem dois perfis (fala capturada × material curado) e o CLIENTE reavalia
       cada cartão antes da rodada. Sem a marca, ele aplicava o teto de 42 caracteres da captura a
       definições de dicionário — medido no baralho real: 299 cartões importados e jogáveis, e o
       lobby anunciando 8. A procedência já estava no banco; só não chegava a quem decide. */
    /* LEITURA COMPACTA (fix/rotas-caras): as mesmas três consultas, com o mesmo WHERE e a mesma
       ordem, mas serializadas pelo SQLite numa célula só — o driver montando um objeto por linha era
       o grosso dos 133 ms de CPU desta rota. Ver `server/db/leituraCompacta.ts`. */
    const [cartoes, daTrilha, daAnki] = await Promise.all([
      lerCompacto<Omit<CartaoParaCliente, 'phonetics' | 'addedAt'>>(COLUNAS_COMPACTAS_DO_CARTAO, {
        tabela: 'vocab_cards',
        onde: sql`user_id = ${userId} AND deleted_at IS NULL`,
        /* `id DESC` desempata: no Postgres a ordem do empate (vários `added_at` nulos ou iguais) não é
           definida e pode mudar entre duas leituras; o SQLite a fixava pela ordem do índice. */
        ordem: 'added_at DESC NULLS LAST, id DESC',
      }),
      lerCompacto<{ cardId: string }>([['cardId', 'card_id', 'texto']], {
        tabela: 'vocab_occurrences',
        onde: sql`user_id = ${userId} AND deleted_at IS NULL AND origin_kind = ${'trilha'}`,
        distinta: true,
      }),
      /* Tarefa 3 (seletor-facetado): `origin_ref` viaja junto — é o id do baralho Anki de origem.
         `DISTINCT` porque a MESMA nota pode gerar mais de uma ocorrência 'anki' para o
         mesmo cartão (reimport, `ativarLote`), e um cartão pode ter vindo de dois baralhos
         diferentes (mesma palavra projetada de dois decks). Continua UMA consulta agregada — não
         N+1: o custo desta chamada não cresce com o número de cartões, só com o de linhas
         distintas (cardId, deckId), que `idx_occ_origem` já cobre. */
      lerCompacto<{ cardId: string; deckId: string | null }>(
        [
          ['cardId', 'card_id', 'texto'],
          ['deckId', 'origin_ref', 'texto'],
        ],
        {
          tabela: 'vocab_occurrences',
          onde: sql`user_id = ${userId} AND deleted_at IS NULL AND origin_kind = ${'anki'}`,
          distinta: true,
        },
      ),
    ])
    const daTrilhaIds = new Set(daTrilha.map((r) => r.cardId))
    const daAnkiIds = new Set(daAnki.map((r) => r.cardId))
    const baralhosPorCartao = new Map<string, string[]>()
    for (const r of daAnki) {
      if (!r.deckId) continue
      const lista = baralhosPorCartao.get(r.cardId)
      if (lista) lista.push(r.deckId)
      else baralhosPorCartao.set(r.cardId, [r.deckId])
    }
    return cartoes.map((c) => ({
      ...c,
      daTrilha: daTrilhaIds.has(c.id),
      daAnki: daAnkiIds.has(c.id),
      baralhosAnki: baralhosPorCartao.get(c.id) ?? [],
    }))
  },

  /**
   * A PROCEDÊNCIA DE UM CARTÃO SÓ — a mesma forma que `list` devolve, para UM id.
   *
   * `PATCH /vocab/:id` e `POST /vocab/:id/review` devolviam a linha CRUA do banco: sem `daTrilha`,
   * sem `daAnki`, sem `baralhosAnki` (auditoria de 2026-09-07, achado A20). O cliente atualiza o
   * cartão da tela com a resposta, então editar a tradução de um cartão importado do Anki fazia a
   * procedência dele SUMIR na hora — e a régua de qualidade voltava a medi-lo pelo teto da fala
   * capturada, que é o defeito de "299 cartões importados viram 8 palavras prontas".
   */
  async procedenciaDe(
    userId: UserId,
    cardId: string,
  ): Promise<{ daTrilha: boolean; daAnki: boolean; baralhosAnki: string[] }> {
    const ocorrencias = await db
      .selectDistinct({ kind: vocabOccurrences.originKind, ref: vocabOccurrences.originRef })
      .from(vocabOccurrences)
      .where(
        and(
          eq(vocabOccurrences.userId, userId),
          eq(vocabOccurrences.cardId, cardId),
          isNull(vocabOccurrences.deletedAt),
        ),
      )
    return {
      daTrilha: ocorrencias.some((o) => o.kind === 'trilha'),
      daAnki: ocorrencias.some((o) => o.kind === 'anki'),
      baralhosAnki: ocorrencias.filter((o) => o.kind === 'anki' && o.ref).map((o) => o.ref as string),
    }
  },

  /** `get` + procedência: a MESMA forma de `list`, que é o que o cliente sabe consumir. */
  async getComProcedencia(
    userId: UserId,
    id: string,
  ): Promise<(CartaoParaCliente & { daTrilha: boolean; daAnki: boolean; baralhosAnki: string[] }) | undefined> {
    const card = await this.get(userId, id)
    if (!card) return undefined
    return { ...card, ...(await this.procedenciaDe(userId, id)) }
  },

  /**
   * A MESMA lista de colunas de `list` — ver `COLUNAS_DO_CARTAO`.
   *
   * Aqui o argumento nao e tamanho (e UMA linha): e a FORMA. `PATCH /vocab/:id` e
   * `POST /vocab/:id/review` devolvem o que sai daqui, e o cliente usa a resposta para substituir o
   * cartao da tela. Se `get` devolvesse chaves que `list` nao devolve, o mesmo cartao teria duas
   * formas dependendo de por onde chegou — e a que carrega `user_id` e `deleted_at` seria
   * justamente a que o cliente guarda no estado.
   */
  async get(userId: UserId, id: string): Promise<CartaoParaCliente | undefined> {
    const rows = await db
      .select(COLUNAS_DO_CARTAO)
      .from(vocabCards)
      // P2-9: sem `isNull(deletedAt)`, `review` e `patch` operavam em cartão já removido —
      // o usuário apagava e continuava sendo cobrado dele no agendamento.
      .where(and(eq(vocabCards.id, id), eq(vocabCards.userId, userId), isNull(vocabCards.deletedAt)))
      .limit(1)
    return rows[0]
  },

  /**
   * ENTRADA DE CARTÕES — com régua e sem duplicata.
   *
   * A DEDUPLICAÇÃO É POR (palavra, idioma) e agora também POR USUÁRIO: A e B podem ter a mesma
   * palavra no baralho de cada um. Comparação sem acento e sem caixa.
   *
   * O QUE É PULADO VOLTA NA RESPOSTA, com o motivo. A tela precisa poder dizer "salvei 4, pulei 2".
   */
  async bulkAdd(userId: UserId, cards: NewVocabCard[]): Promise<BulkAddResult> {
    if (!cards.length) return { cards: [], skipped: [], repetidas: [] }
    const now = Date.now()
    const skipped: SkippedCard[] = []

    /* A DEDUP SAIU DO JS E FOI PARA O BANCO.
       Antes: `SELECT` do baralho INTEIRO deste usuário a cada chamada (mesmo para 1 palavra),
       dedup num Set, e `INSERT`. A janela entre o SELECT e o INSERT era a corrida — e ela já
       tinha produzido 214 duplicatas no banco real. Agora quem garante unicidade é o índice
       `uq_vocab_user_norm`, e o upsert transforma repetição em CONTAGEM. */
    const aceitos: NewVocabCard[] = []
    const vistasNoLote = new Set<string>()
    for (const c of cards) {
      const v = avaliarCartao({
        word: c.word,
        translation: c.back ?? '',
        sentence: c.sentence ?? '',
        srcLang: c.srcLang,
      } as never)
      if (!v.serve) {
        skipped.push({ word: c.word, motivo: v.motivo! })
        continue
      }
      // Colapsa repetição DENTRO do mesmo lote: 3 vezes no mesmo payload = 3 ocorrências, 1 upsert.
      const chave = chaveDedup(c.word, c.srcLang ?? null)
      if (vistasNoLote.has(chave)) {
        aceitos.push(c)
        continue
      }
      vistasNoLote.add(chave)
      aceitos.push(c)
    }
    if (!aceitos.length) return { cards: [], skipped, repetidas: [] }

    // P2-N1: `sessionId` vem do CLIENTE e era gravado sem conferir o dono — mesmo defeito
    // do P2-8, que fora corrigido só em `exerciseResults`. Sessão que não é do usuário (ou
    // que não existe) vira `null`; o cartão continua valendo.
    const idsPedidos = [...new Set(aceitos.map((c) => c.sessionId).filter((x): x is string => !!x))]
    const dosDono = new Set<string>()
    if (idsPedidos.length) {
      for (const row of await db
        .select({ id: sessions.id })
        .from(sessions)
        .where(and(eq(sessions.userId, userId), inArray(sessions.id, idsPedidos)))) {
        dosDono.add(row.id)
      }
    }

    /* ORIGEM da ocorrência. `trilha:en` era enviado pelo cliente e virava NULL aqui, porque o
       código só aceitava id de sessão existente — e o filtro que depois procurava 'trilha:en'
       nunca casava. Agora a origem é decomposta em (tipo, referência) e sobrevive.

       `anki:` caiu na MESMA armadilha, um degrau depois: a tela de importação manda
       `anki:<arquivo>` desde que existe (`BaralhoAnki.tsx`), o schema documenta 'anki' como valor
       de `origin_kind` — e nenhuma linha jamais o escrevia: tudo virava 'manual'/NULL, e depois
       não havia como distinguir cartão importado de cartão digitado. Perda irrecuperável, a cada
       import. O filtro "jogar só com este baralho" (EXISTS por origin_kind/origin_ref) só tem
       dado para casar porque este ramo grava o valor. */
    const origemDe = (c: NewVocabCard): { kind: string; ref: string | null } => {
      const s = c.sessionId
      if (!s) return { kind: 'manual', ref: null }
      if (s.startsWith('trilha:')) return { kind: 'trilha', ref: s.slice('trilha:'.length) }
      if (s.startsWith('anki:')) return { kind: 'anki', ref: s.slice('anki:'.length) }
      /* O leitor (L2 de Livros & Leitura): "salvar no deck" manda `livro:<livroId>` — a palavra fica com
         `origin_kind = 'livro'` e o id do livro, que é o que a fonte "Livro" dos jogos (L5) vai filtrar. */
      if (s.startsWith('livro:')) return { kind: 'livro', ref: s.slice('livro:'.length) }
      return dosDono.has(s) ? { kind: 'sessao', ref: s } : { kind: 'manual', ref: null }
    }

    const rows: (typeof vocabCards.$inferInsert)[] = aceitos.map((c) => {
      /* Nível CEFR: curado (se veio na carga) > wordlist real (CEFR-J/Octanove) > AUSENTE.
         Nunca estimado: o antigo `estimateCefr` decidia por comprimento de palavra e produzia
         2.087 de 2.126 cartões com confiança < 0,5, com a escala invertida. Palavra fora da
         wordlist agora fica com nível `null` e confiança 0 — "não sei" em vez de um chute que
         a UI e o modelo de dificuldade tratariam como dado. Ver src/core/learning/cefrWordlist.ts */
      /* O IDIOMA DO CARTÃO, e não `?? 'en'`: medir uma palavra espanhola contra a lista inglesa
         produz nível errado com cara de certo. `garantirNiveis` registra a lista do idioma no
         servidor (o navegador tem `precarregarNiveis`; o servidor não tinha nada — achado A39). */
      garantirNiveis(c.srcLang)
      const cefr = nivelCefr(c.word, c.srcLang ?? '', { curado: c.cefrLevel ?? null })
      return {
        id: randomUUID(),
        createdAt: now,
        updatedAt: now,
        userId,
        word: c.word,
        back: c.back ?? null,
        sentence: c.sentence ?? null,
        srcLang: c.srcLang ?? null,
        tgtLang: c.tgtLang ?? null,
        clozePrompt: c.clozePrompt ?? null,
        clozeAnswer: c.clozeAnswer ?? null,
        sessionId: c.sessionId && dosDono.has(c.sessionId) ? c.sessionId : null,
        cefrLevel: cefr.level,
        cefrConfidence: cefr.confidence,
        cefrSource: cefr.source,
        box: 1,
        dueAt: now, // carta nova vence agora
        inDeck: 1,
        addedAt: now,
        normKey: chaveDedup(c.word, c.srcLang ?? null),
        occurrences: 1,
        firstSeenAt: now,
        lastSeenAt: now,
      }
    })

    /* UPSERT: palavra nova entra; palavra repetida INCREMENTA `occurrences` e move `last_seen_at`.
       `occurrences + excluded.occurrences` acontece no banco, não em read-modify-write no JS — é o que torna
       duas gravações simultâneas somarem em vez de uma sobrescrever a outra. */
    const repetidas: string[] = []
    /* UMA INSTRUÇÃO (Fase 2): era um upsert por linha num lote — uma ida ao banco por cartão. Num INSERT só,
       duas linhas com a mesma chave não podem tocar a mesma linha (`cannot affect row a second time`), então
       a repetição DENTRO do lote é juntada aqui com o mesmo resultado que os upserts em sequência davam:
       a primeira linha vale para o que só o INSERT grava, `occurrences` conta todas, e verso/frase seguem
       `COALESCE(NULLIF(atual, ''), nova)` aplicado em ordem (`preencher`). */
    const preencher = (atual: string | null | undefined, nova: string | null | undefined) =>
      atual != null && atual !== '' ? atual : (nova ?? null)
    const agrupadas = new Map<string, (typeof rows)[number]>()
    for (const row of rows) {
      const ja = agrupadas.get(row.normKey!)
      if (!ja) {
        agrupadas.set(row.normKey!, { ...row })
        continue
      }
      ja.occurrences = (ja.occurrences ?? 1) + 1
      ja.back = preencher(ja.back, row.back)
      ja.sentence = preencher(ja.sentence, row.sentence)
    }
    const unicas = [...agrupadas.values()]
    const upsert = (tx: ExecutorDb) =>
      inserirEmLotes(tx, vocabCards, unicas, {
        conflito: {
          alvo: [vocabCards.userId, vocabCards.normKey],
          /* O índice é PARCIAL (`where deleted_at is null`), e o alvo do ON CONFLICT repete o mesmo
             predicado — sem isto o banco não reconhece o índice como árbitro do conflito. Não é detalhe
             de estilo: é o que faz o upsert existir. */
          alvoOnde: sql`${vocabCards.deletedAt} IS NULL`,
          atualizar: {
            occurrences: sql`${vocabCards.occurrences} + excluded.occurrences`,
            lastSeenAt: now,
            updatedAt: now,
            // Preenche buracos sem sobrescrever o que já é bom: tradução e frase só entram se faltarem.
            back: sql`COALESCE(NULLIF(${vocabCards.back}, ''), excluded.back)`,
            sentence: sql`COALESCE(NULLIF(${vocabCards.sentence}, ''), excluded.sentence)`,
          },
          atualizarOnde: sql`${vocabCards.deletedAt} IS NULL`,
        },
      })
    /* Atômico — ou o lote inteiro entra, ou nada: até o teto do schema (500) é uma instrução, atômica por
       si; acima do que cabe numa, uma transação junta as fatias. */
    if (unicas.length <= tamanhoDoLoteDeInsert(vocabCards)) await upsert(db)
    else await emTransacao(upsert)

    // Releitura pela CHAVE, não pelo id gerado: num conflito, o id que vale é o do cartão que já existia.
    const chaves = rows.map((r) => r.normKey!)
    const finais = await db
      .select()
      .from(vocabCards)
      .where(and(eq(vocabCards.userId, userId), isNull(vocabCards.deletedAt), inArray(vocabCards.normKey, chaves)))
    const porChave = new Map(finais.map((c) => [c.normKey!, c]))

    // UMA ocorrência por item aceito — inclusive as repetidas dentro do mesmo lote.
    const ocorrencias = aceitos.flatMap((c) => {
      const card = porChave.get(chaveDedup(c.word, c.srcLang ?? null))
      if (!card) return []
      const o = origemDe(c)
      return [
        {
          id: randomUUID(),
          createdAt: now,
          updatedAt: now,
          userId,
          cardId: card.id,
          occurredAt: now,
          originKind: o.kind,
          originRef: o.ref,
          sentence: c.sentence ?? null,
          utteranceId: null,
        },
      ]
    })
    if (ocorrencias.length) await db.insert(vocabOccurrences).values(ocorrencias)

    const novos = finais.filter((c) => c.occurrences === 1 && c.addedAt === now)
    for (const c of finais) if (!novos.includes(c)) repetidas.push(c.word)
    return { cards: novos, skipped, repetidas }
  },

  /**
   * Listagem PAGINADA por cursor, com busca, filtros e ordenação resolvidos no SERVIDOR.
   *
   * `list()` devolve o baralho inteiro e é chamado a cada fim de rodada (`Play.tsx:787`). Com
   * 2.116 cartões isso é 45,3 ms de full scan por chamada, e a tela não tem como filtrar sem
   * baixar tudo. Aqui o índice trabalha: `idx_vocab_user_added`, `_occ`, `_cefr`, `_dificuldade`.
   *
   * Cursor composto `(chave, id)` em vez de OFFSET: com OFFSET, inserir uma palavra durante a
   * rolagem faz um item repetir na página seguinte.
   */
  async listarPagina(
    userId: UserId,
    opts: {
      limite?: number
      cursor?: { valor: number | string | null; id: string } | null
      busca?: string
      niveis?: string[]
      origens?: string[]
      /** Só os cartões com TODAS estas etiquetas. */
      etiquetas?: string[]
      /** Só os cartões de uma destas forças (1–4). */
      forcas?: number[]
      /** Estados do cartão (`core/palavras/estados`): um OU outro. */
      estados?: EstadoDoCartao[]
      desde?: number
      ate?: number
      ordem?: 'recentes' | 'frequentes' | 'dificuldade' | 'alfabetica' | 'nivel' | 'forca' | 'proximaRevisao'
    } = {},
  ): Promise<{
    itens: Array<VocabCard & { origens: string[] }>
    proximoCursor: { valor: number | string | null; id: string } | null
    total: number
    /** Quantos cartões do acervo (sem filtro) têm cada origem — as contagens das pílulas. */
    porOrigem: Record<string, number>
  }> {
    const limite = Math.min(Math.max(opts.limite ?? 200, 1), 500)
    const ordem = opts.ordem ?? 'recentes'
    const cond = [eq(vocabCards.userId, userId), isNull(vocabCards.deletedAt)]

    if (opts.busca?.trim()) {
      // Busca em palavra E tradução: procurar "alavanc" tem de achar tanto "leverage" quanto o verso.
      const q = `%${opts.busca.trim().toLowerCase()}%`
      cond.push(sql`(${vocabCards.word} ILIKE ${q} OR COALESCE(${vocabCards.back},'') ILIKE ${q})`)
    }
    if (opts.niveis?.length) {
      // 'ausente' é um filtro legítimo: "o que eu tenho sem nível" é uma pergunta real.
      const reais = opts.niveis.filter((n) => n !== 'ausente')
      const querAusente = opts.niveis.includes('ausente')
      if (reais.length && querAusente)
        cond.push(sql`(${vocabCards.cefrLevel} IN ${reais} OR ${vocabCards.cefrLevel} IS NULL)`)
      else if (querAusente) cond.push(isNull(vocabCards.cefrLevel))
      else cond.push(inArray(vocabCards.cefrLevel, reais))
    }
    if (opts.etiquetas?.length) {
      const lista = sql.join(
        opts.etiquetas.map((e) => sql`${e}`),
        sql`, `,
      )
      cond.push(sql`${vocabCards.etiquetas} @> ARRAY[${lista}]::text[]`)
    }
    if (opts.forcas?.length) {
      cond.push(
        sql`${forcaSql} IN (${sql.join(
          opts.forcas.map((f) => sql`${f}`),
          sql`, `,
        )})`,
      )
    }
    if (opts.estados?.length) {
      const noBaralho = sql`(${vocabCards.inDeck} IS NULL OR ${vocabCards.inDeck} = 1)`
      const por: Record<EstadoDoCartao, SQL> = {
        nova: sql`(${noBaralho} AND ${vocabCards.stability} IS NULL)`,
        aprendendo: sql`(${noBaralho} AND ${vocabCards.stability} IS NOT NULL AND coalesce(${vocabCards.reps}, 0) < 2)`,
        revisao: sql`(${noBaralho} AND ${vocabCards.stability} IS NOT NULL AND coalesce(${vocabCards.reps}, 0) >= 2)`,
        hoje: sql`(${noBaralho} AND ${vocabCards.dueAt} IS NOT NULL AND ${vocabCards.dueAt} <= ${Date.now()})`,
        dificeis: sql`(${noBaralho} AND coalesce(${vocabCards.lapses}, 0) >= ${ERROS_DE_DIFICIL})`,
        suspensa: sql`(${vocabCards.inDeck} = 0)`,
      }
      cond.push(
        sql`(${sql.join(
          opts.estados.map((e) => por[e]),
          sql` OR `,
        )})`,
      )
    }
    if (opts.desde) cond.push(sql`${vocabCards.lastSeenAt} >= ${opts.desde}`)
    if (opts.ate) cond.push(sql`${vocabCards.lastSeenAt} <= ${opts.ate}`)
    if (opts.origens?.length) {
      cond.push(sql`EXISTS (SELECT 1 FROM ${vocabOccurrences} o
        WHERE o.user_id = ${userId} AND o.card_id = ${vocabCards.id} AND o.origin_kind IN ${opts.origens})`)
    }

    const colunaDe = {
      recentes: vocabCards.addedAt,
      frequentes: vocabCards.occurrences,
      dificuldade: vocabCards.difficultyScore,
      alfabetica: vocabCards.word,
      // Nível: A1 → C2, e "sem nível" por último (o 'Z' só existe na ordenação e no cursor).
      nivel: sql<string>`coalesce(${vocabCards.cefrLevel}, 'Z')`,
      // Força: as mais fracas primeiro (o que pede estudo); revisão: a mais próxima primeiro, sem data por último.
      forca: forcaSql,
      proximaRevisao: proximaRevisaoSql,
    } as const
    const coluna = colunaDe[ordem]
    const crescente = ordem === 'alfabetica' || ordem === 'nivel' || ordem === 'forca' || ordem === 'proximaRevisao'

    if (opts.cursor) {
      const { valor, id } = opts.cursor
      cond.push(
        crescente
          ? sql`(${coluna} > ${valor} OR (${coluna} = ${valor} AND ${vocabCards.id} > ${id}))`
          : /* Decrescente com NULLS LAST (como o SQLite fazia): depois de um valor vêm os menores e os
               nulos; depois de um nulo, só os nulos de id maior. */
            valor === null
            ? sql`(${coluna} IS NULL AND ${vocabCards.id} > ${id})`
            : sql`(${coluna} < ${valor} OR ${coluna} IS NULL OR (${coluna} = ${valor} AND ${vocabCards.id} > ${id}))`,
      )
    }

    const where = and(...cond)
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)` })
      .from(vocabCards)
      .where(where)
    const itens = await db
      .select()
      .from(vocabCards)
      .where(where)
      .orderBy(crescente ? coluna : sql`${coluna} DESC NULLS LAST`, vocabCards.id)
      .limit(limite + 1)

    const temMais = itens.length > limite
    const pagina = temMais ? itens.slice(0, limite) : itens
    const ultimo = pagina[pagina.length - 1]
    /* O cursor carrega o valor da MESMA coluna que ordena — senão a página seguinte parte de um
       ponto que a ordenação não conhece e itens somem no meio. */
    const valorDoCursor = (c: VocabCard): number | string | null =>
      ordem === 'recentes'
        ? c.addedAt
        : ordem === 'frequentes'
          ? c.occurrences
          : ordem === 'dificuldade'
            ? c.difficultyScore
            : ordem === 'nivel'
              ? (c.cefrLevel ?? 'Z')
              : ordem === 'forca'
                ? forcaDoCartao(c)
                : ordem === 'proximaRevisao'
                  ? (c.dueAt ?? SEM_REVISAO)
                  : c.word
    /* A origem de cada item da página (uma consulta sobre os ids da página, não N+1) e a contagem
       por origem do acervo inteiro — as pílulas de Origem mostram o número, como as de Nível. */
    const ids = pagina.map((c) => c.id)
    const [origensDaPagina, contagem] = await Promise.all([
      ids.length
        ? db
            .selectDistinct({ cardId: vocabOccurrences.cardId, kind: vocabOccurrences.originKind })
            .from(vocabOccurrences)
            .where(
              and(
                eq(vocabOccurrences.userId, userId),
                isNull(vocabOccurrences.deletedAt),
                inArray(vocabOccurrences.cardId, ids),
              ),
            )
        : Promise.resolve([] as Array<{ cardId: string; kind: string | null }>),
      db
        .select({ kind: vocabOccurrences.originKind, n: sql<number>`count(distinct ${vocabOccurrences.cardId})` })
        .from(vocabOccurrences)
        .innerJoin(vocabCards, eq(vocabCards.id, vocabOccurrences.cardId))
        .where(
          and(eq(vocabOccurrences.userId, userId), isNull(vocabOccurrences.deletedAt), isNull(vocabCards.deletedAt)),
        )
        .groupBy(vocabOccurrences.originKind),
    ])
    const origensPorId = new Map<string, string[]>()
    for (const o of origensDaPagina) {
      if (!o.kind) continue
      const l = origensPorId.get(o.cardId)
      if (l) l.push(o.kind)
      else origensPorId.set(o.cardId, [o.kind])
    }
    return {
      itens: pagina.map((c) => ({ ...c, origens: origensPorId.get(c.id) ?? [] })),
      total: Number(n),
      proximoCursor: temMais && ultimo ? { valor: valorDoCursor(ultimo), id: ultimo.id } : null,
      porOrigem: Object.fromEntries(contagem.filter((c) => c.kind).map((c) => [c.kind as string, Number(c.n)])),
    }
  },

  /**
   * Recalcula e MATERIALIZA a dificuldade. Nunca no caminho de leitura da tela.
   *
   * Preguiçoso por desenho: roda quando chega ocorrência nova, quando chega resultado de
   * exercício, ou quando `difficulty_at` passa de 7 dias. Calcular na leitura faria a tela de
   * vocabulário pagar 2.000 cálculos por pageview.
   */
  async recalcularDificuldade(userId: UserId, cardIds?: string[]): Promise<number> {
    const agora = Date.now()
    const cond = [eq(vocabCards.userId, userId), isNull(vocabCards.deletedAt)]
    if (cardIds?.length) cond.push(inArray(vocabCards.id, cardIds))
    else cond.push(sql`(${vocabCards.difficultyAt} IS NULL OR ${vocabCards.difficultyAt} < ${agora - 7 * 86_400_000})`)

    const cartoes = await db
      .select()
      .from(vocabCards)
      .where(and(...cond))
    if (!cartoes.length) return 0

    const desempenho = await exerciseResultsRepo.desempenhoPorCartao(
      userId,
      cartoes.map((c) => c.id),
    )

    const dificuldades = cartoes.map((c) => {
      const d = calcularDificuldade({
        word: c.word,
        cefrLevel: c.cefrLevel,
        cefrSource: (c.cefrSource as 'curado' | 'wordlist' | 'ausente') ?? 'ausente',
        occurrences: c.occurrences ?? 1,
        lastSeenAt: c.lastSeenAt ?? c.addedAt,
        reps: c.reps ?? 0,
        lapses: c.lapses ?? 0,
        stability: c.stability,
        lastReview: c.lastReview,
        acertos: desempenho[c.id]?.acertos ?? 0,
        tentativas: desempenho[c.id]?.tentativas ?? 0,
        agora,
      })
      return { id: c.id, difficultyScore: d.score, difficultyAt: agora, updatedAt: agora }
    })
    /* Um `UPDATE … FROM (VALUES …)` por fatia, e não um UPDATE por cartão (uma ida ao banco por cartão). A
       TRAVA DO USUÁRIO PRIMEIRO, como em `relabel`: isto roda solto depois da rodada (`routes/exercises.ts`)
       e cruzaria com uma revisão do mesmo usuário — ela trava o seu cartão e sobe a linha de versão; o UPDATE
       em lote trava os cartões e os gatilhos sobem a mesma linha, na ordem oposta (40P01). */
    await emTransacao(async (tx) => {
      await travarUsuario(tx, userId)
      return atualizarEmLotes(tx, vocabCards, dificuldades, { chave: 'id', onde: eq(vocabCards.userId, userId) })
    })
    return cartoes.length
  },

  /**
   * Cortes de faixa DESTE usuário (Z3), calculados dos scores materializados.
   *
   * Uma consulta sobre `idx_vocab_user_dificuldade` — a coluna é indexada justamente para isto.
   * Os cortes são relativos ao deck porque, medido, o score é concentrado (78% entre 0,55 e 0,70)
   * e cortes fixos jogam 77,8% numa faixa só. As guardas de `cortesDoDeck` impedem que um deck
   * pequeno ou homogêneo finja separação.
   */
  async cortesDeFaixa(userId: UserId): Promise<CortesDeFaixa> {
    const linhas = await db
      .select({ s: vocabCards.difficultyScore })
      .from(vocabCards)
      .where(
        and(
          eq(vocabCards.userId, userId),
          isNull(vocabCards.deletedAt),
          sql`${vocabCards.difficultyScore} IS NOT NULL`,
        ),
      )
    return cortesDoDeck(linhas.map((l) => Number(l.s)))
  },

  /**
   * Distribuição por faixa — INSTRUMENTAÇÃO (Z3).
   *
   * O drift precisa ser observável: se uma faixa voltar a engolir o deck conforme os dados
   * acumulam, isso tem de aparecer num número, não numa reclamação de usuário.
   */
  async distribuicaoDeDificuldade(userId: UserId) {
    const cortes = await this.cortesDeFaixa(userId)
    const linhas = await db
      .select({ s: vocabCards.difficultyScore })
      .from(vocabCards)
      .where(
        and(
          eq(vocabCards.userId, userId),
          isNull(vocabCards.deletedAt),
          sql`${vocabCards.difficultyScore} IS NOT NULL`,
        ),
      )
    const conta = { facil: 0, medio: 0, dificil: 0 }
    for (const l of linhas) conta[faixaDe(Number(l.s), cortes)] += 1
    const n = linhas.length || 1
    const pct = (x: number) => +((x / n) * 100).toFixed(1)
    return {
      cortes,
      total: linhas.length,
      faixas: conta,
      pct: { facil: pct(conta.facil), medio: pct(conta.medio), dificil: pct(conta.dificil) },
      maiorFaixaPct: pct(Math.max(...Object.values(conta))),
    }
  },

  /**
   * SELEÇÃO PARA JOGO — no servidor, onde os índices trabalham.
   *
   * `cartoesDaFonte` filtrava no cliente sobre o baralho inteiro, que `fetchDeck()` rebaixava a
   * cada fim de rodada. Cada item volta com PROVENIÊNCIA: de onde veio, que nível tem e de que
   * procedência, e por que foi escolhido. "Por que esta palavra apareceu?" passa a ter resposta.
   */
  async selecionarParaJogo(
    userId: UserId,
    opts: {
      fonte?: 'baralho' | 'sessao' | 'trilha'
      fonteRef?: string | null
      dificuldade?: FaixaDificuldade[]
      estrategia?: 'equilibrado' | 'recentes' | 'frequentes' | 'em-dificuldade'
      limite?: number
      evitar?: string[]
      /** Base ISO-639-1 ('en', 'pt'). Vazio/ausente = sem filtro, o comportamento antigo. */
      lang?: string | null
      /**
       * O SELETOR FACETADO (openspec/changes/seletor-facetado). Quando presente, TEM PRECEDÊNCIA
       * sobre `fonte`/`fonteRef`/`lang` — os chamadores de hoje (que não enviam `filtro`) continuam
       * caindo nos ramos antigos, byte a byte.
       */
      filtro?: FiltroFacetado
    } = {},
  ) {
    const limite = Math.min(Math.max(opts.limite ?? 20, 1), 200)
    const estrategia = opts.estrategia ?? 'equilibrado'
    const cortes = await this.cortesDeFaixa(userId)
    const cond = [eq(vocabCards.userId, userId), isNull(vocabCards.deletedAt), eq(vocabCards.inDeck, 1)]

    /**
     * O FILTRO DE IDIOMA, que faltava — e a falta custava a rodada inteira.
     *
     * Sem ele, a seleção gastava os 200 slots com cartões de qualquer idioma, ordenados por
     * vencimento; e como `bulkAdd` grava todo cartão novo com `dueAt = now`, os primeiros da fila
     * eram justamente as capturas antigas nunca revisadas — as que têm frase e não têm tradução.
     * Medido no baralho real: praticando português, dos 200 servidos só 5 tinham tradução, embora
     * o baralho tivesse 323 palavras portuguesas jogáveis.
     *
     * `SUBSTR(...,1,2)` é a normalização de `baseLangDe` ('en-US' → 'en') escrita em SQL. As duas
     * PRECISAM concordar: se divergirem, o servidor manda um conjunto que o cliente descarta, e
     * voltamos ao mesmo lugar por outro caminho. É o que o teste de idioma trava.
     */
    const lang = (opts.lang ?? '').toLowerCase().split('-')[0].trim()
    if (lang && !opts.filtro) {
      // `filtro` (quando presente) faz sua PRÓPRIA interseção de idiomas mais abaixo — este ramo
      // é só para os chamadores ANTIGOS, que continuam intocados.
      cond.push(eq(vocabCards.srcLangBase, lang))
    }

    if (opts.filtro) {
      /**
       * O FILTRO FACETADO (tarefa 2): união DENTRO de cada faceta, interseção ENTRE facetas.
       *
       * `fontes` é a única faceta que é união DE FATO entre membros heterogêneos — os outros
       * campos (`idiomas`, `recorte.niveis`, etc.) já eram "OR dentro do campo" por serem listas
       * passadas a `IN (...)`. Aqui a união vira `OR` entre sub-EXISTS/NOT EXISTS, um por fonte
       * presente em `fontes`; o resultado inteiro entra como UMA condição na interseção do WHERE.
       *
       * TODO EXISTS sobre `vocab_occurrences` carrega `o.user_id = ?` mesmo sendo redundante
       * (card_id já é do usuário): os três índices da tabela começam por `user_id`, e a sonda
       * correlacionada só por `card_id` vira SCAN — medido em 20k cartões, era a diferença entre
       * 4,2 s e milissegundos no filtro padrão (docs/pesquisa/medicao-filtro-20k.md).
       */
      const f = opts.filtro
      const membros: ReturnType<typeof sql>[] = []
      if (f.fontes.includes('trilha')) {
        membros.push(sql`EXISTS (SELECT 1 FROM ${vocabOccurrences} o WHERE o.user_id = ${userId} AND o.card_id = ${vocabCards.id}
          AND o.origin_kind = 'trilha')`)
      }
      if (f.fontes.includes('sessao')) {
        membros.push(
          f.sessoes?.length
            ? sql`EXISTS (SELECT 1 FROM ${vocabOccurrences} o WHERE o.user_id = ${userId} AND o.card_id = ${vocabCards.id}
              AND o.origin_kind = 'sessao' AND o.origin_ref IN ${f.sessoes})`
            : sql`EXISTS (SELECT 1 FROM ${vocabOccurrences} o WHERE o.user_id = ${userId} AND o.card_id = ${vocabCards.id}
              AND o.origin_kind = 'sessao')`,
        )
      }
      if (f.fontes.includes('baralho')) {
        membros.push(
          f.baralhos?.length
            ? sql`EXISTS (SELECT 1 FROM ${vocabOccurrences} o WHERE o.user_id = ${userId} AND o.card_id = ${vocabCards.id}
              AND o.origin_kind = 'anki' AND o.origin_ref IN ${f.baralhos})`
            : // Sem baralhos específicos: "baralho" sozinho significa "não é trilha" — mesma
              // semântica do ramo `else` dos chamadores antigos (o EXISTS de 'anki' exigiria que
              // TODO cartão manual também tivesse ocorrência 'anki', o que nunca foi verdade).
              sql`NOT EXISTS (SELECT 1 FROM ${vocabOccurrences} o WHERE o.user_id = ${userId} AND o.card_id = ${vocabCards.id}
              AND o.origin_kind = 'trilha')`,
        )
      }
      /* `fontes` é obrigatório e não-vazio no schema Zod da rota — na prática sempre há ao menos
         um membro aqui. Mas o REPOSITÓRIO é chamado direto por testes/outros callers sem passar
         pelo Zod, e `sql.join` de uma lista vazia produz SQL inválido (`()`); `1=0` é o WHERE
         "nunca casa", a resposta segura para "nenhuma fonte pedida" em vez de um erro de sintaxe. */
      cond.push(membros.length ? sql`(${sql.join(membros, sql` OR `)})` : sql`1=0`)

      // Interseção: cada faceta abaixo é uma condição A MAIS, sobre índices já existentes
      // (idx_vocab_src_lang_base, idx_vocab_user_due, idx_vocab_user_cefr) — ver relato da migração.
      if (f.idiomas?.length) {
        const bases = f.idiomas.map((l) => l.toLowerCase().split('-')[0].trim()).filter(Boolean)
        if (bases.length) cond.push(inArray(vocabCards.srcLangBase, bases))
      }
      if (f.recorte?.nuncaVistas) cond.push(isNull(vocabCards.dueAt))
      if (f.recorte?.pedindoRevisao) {
        cond.push(sql`(${vocabCards.dueAt} IS NOT NULL AND ${vocabCards.dueAt} <= ${Date.now()})`)
      }
      if (f.recorte?.niveis?.length) cond.push(inArray(vocabCards.cefrLevel, f.recorte.niveis))
      if (f.recorte?.dificeisIds?.length) cond.push(inArray(vocabCards.id, f.recorte.dificeisIds))
      if (f.midia?.comTraducao) cond.push(sql`(${vocabCards.back} IS NOT NULL AND ${vocabCards.back} != '')`)
      if (f.midia?.comFrase) cond.push(sql`(${vocabCards.sentence} IS NOT NULL AND ${vocabCards.sentence} != '')`)
    } else if (opts.fonte === 'sessao' && opts.fonteRef) {
      cond.push(sql`EXISTS (SELECT 1 FROM ${vocabOccurrences} o WHERE o.user_id = ${userId} AND o.card_id = ${vocabCards.id}
        AND o.origin_kind = 'sessao' AND o.origin_ref = ${opts.fonteRef})`)
    } else if (opts.fonte === 'trilha') {
      cond.push(sql`EXISTS (SELECT 1 FROM ${vocabOccurrences} o WHERE o.user_id = ${userId} AND o.card_id = ${vocabCards.id}
        AND o.origin_kind = 'trilha'${opts.fonteRef ? sql` AND o.origin_ref = ${opts.fonteRef}` : sql``})`)
    } else if (opts.fonte === 'baralho' && opts.fonteRef?.startsWith('anki:')) {
      /* "Jogar só com este baralho" (Decisão 2 do design motor-anki-acervo): um ramo NOVO na
         cláusula que já existe, não um mecanismo novo. `fonte='baralho'` SEM ref continua caindo
         no ramo `else` de baixo — comportamento antigo intocado, de propósito (é o acervo inteiro
         do usuário). Só com `fonteRef='anki:<deckId>'` é que recorta por baralho. */
      const deckId = opts.fonteRef.slice('anki:'.length)
      cond.push(sql`EXISTS (SELECT 1 FROM ${vocabOccurrences} o WHERE o.user_id = ${userId} AND o.card_id = ${vocabCards.id}
        AND o.origin_kind = 'anki' AND o.origin_ref = ${deckId})`)
    } else {
      /* "Minhas gravações" EXCLUI a trilha — o mesmo `!daTrilha` que `cartoesDaFonte` aplica no
         cliente. Sem esta linha o servidor priorizaria palavras da trilha que o cliente descarta
         logo em seguida, gastando slots da rodada com material que nunca chega aos jogos. As duas
         pontas têm de concordar sobre o que é "gravações", senão o recorte fica torto de novo. */
      cond.push(sql`NOT EXISTS (SELECT 1 FROM ${vocabOccurrences} o WHERE o.user_id = ${userId} AND o.card_id = ${vocabCards.id}
        AND o.origin_kind = 'trilha')`)
    }
    if (opts.evitar?.length) cond.push(sql`${vocabCards.id} NOT IN ${opts.evitar}`)
    if (opts.dificuldade?.length) {
      const faixas = opts.dificuldade.map((f) =>
        f === 'facil'
          ? sql`${vocabCards.difficultyScore} < ${cortes.corte1}`
          : f === 'medio'
            ? sql`(${vocabCards.difficultyScore} >= ${cortes.corte1} AND ${vocabCards.difficultyScore} < ${cortes.corte2})`
            : sql`${vocabCards.difficultyScore} >= ${cortes.corte2}`,
      )
      cond.push(sql`(${sql.join(faixas, sql` OR `)})`)
    }

    /* NULLS LAST nas colunas que aceitam nulo: o Postgres põe os nulos PRIMEIRO no DESC (o SQLite
       os punha por último), e com o `limit` abaixo a rodada "em dificuldade" se enchia de cartões
       novos sem nota. */
    const ordem =
      estrategia === 'recentes'
        ? sql`${vocabCards.lastSeenAt} DESC NULLS LAST`
        : estrategia === 'frequentes'
          ? desc(vocabCards.occurrences)
          : estrategia === 'em-dificuldade'
            ? sql`${vocabCards.difficultyScore} DESC NULLS LAST`
            : // Equilibrado mantém a prioridade do FSRS: vencido primeiro, como desempate. NULLS FIRST
              // como o SQLite fazia no ASC (no Postgres o padrão do ASC é NULLS LAST).
              sql`${vocabCards.dueAt} ASC NULLS FIRST`

    const cartoes = await db
      .select()
      .from(vocabCards)
      .where(and(...cond))
      .orderBy(ordem)
      .limit(limite * 3)

    // Mistura 50/25/25 só na estratégia equilibrada; nas outras a ordem já é o critério.
    const escolhidos = estrategia === 'equilibrado' ? balancear(cartoes, limite, cortes) : cartoes.slice(0, limite)

    return {
      total: cartoes.length,
      /** Os cortes usados viajam com a resposta — a UI precisa poder explicar a faixa. */
      cortes,
      itens: escolhidos.map((c) => ({
        cardId: c.id,
        word: c.word,
        back: c.back,
        sentence: c.sentence,
        srcLang: c.srcLang,
        tgtLang: c.tgtLang,
        clozePrompt: c.clozePrompt,
        clozeAnswer: c.clozeAnswer,
        dueAt: c.dueAt,
        box: c.box,
        proveniencia: {
          origem: opts.fonte ?? 'baralho',
          origemRef: opts.fonteRef ?? null,
          nivel: c.cefrLevel,
          nivelFonte: c.cefrSource ?? 'ausente',
          dificuldade: c.difficultyScore,
          faixa: c.difficultyScore == null ? null : faixaDe(c.difficultyScore, cortes),
          ocorrencias: c.occurrences,
          porQueSelecionado: (c.dueAt ?? Infinity) <= Date.now() ? 'vencido' : `estrategia:${estrategia}`,
        },
      })),
    }
  },

  /**
   * Quando a contagem de ocorrências passou a ser REAL, e quanto do acervo é anterior a isso.
   *
   * A migração da F2b não teve histórico para reconstruir: cada cartão nasceu com uma ocorrência
   * `legado`. A tela precisa dizer isso — um "1×" que na verdade significa "não medido" é um
   * número falso apresentado como dado (Ajuste 4).
   */
  async inicioDaContagem(userId: UserId): Promise<{ inicioEm: number | null; totalLegado: number; total: number }> {
    const [{ inicio }] = await db
      .select({ inicio: sql<number | null>`min(${vocabOccurrences.occurredAt})` })
      .from(vocabOccurrences)
      .where(
        and(
          eq(vocabOccurrences.userId, userId),
          isNull(vocabOccurrences.deletedAt),
          sql`${vocabOccurrences.originKind} <> 'legado'`,
        ),
      )
    const [{ n: total }] = await db
      .select({ n: sql<number>`count(*)` })
      .from(vocabCards)
      .where(and(eq(vocabCards.userId, userId), isNull(vocabCards.deletedAt)))
    const [{ n: legado }] = await db
      .select({ n: sql<number>`count(*)` })
      .from(vocabCards)
      .where(
        and(
          eq(vocabCards.userId, userId),
          isNull(vocabCards.deletedAt),
          sql`NOT EXISTS (SELECT 1 FROM ${vocabOccurrences} o WHERE o.user_id = ${userId} AND o.card_id = ${vocabCards.id} AND o.origin_kind <> 'legado')`,
        ),
      )
    return { inicioEm: inicio ?? null, totalLegado: Number(legado), total: Number(total) }
  },

  /**
   * "Na sua memória" (gaveta da palavra): quantas revisões o cartão teve e quantas foram acerto
   * (`grade >= 3`, o mesmo critério de `computeProfile`). `idx_review_card` cobre a consulta.
   */
  async memoria(userId: UserId, cardId: string): Promise<{ revisoes: number; acertos: number } | undefined> {
    // Cartão que não é seu (ou não existe) é 404, e não "0 de 0": a contagem não pode falar de um
    // cartão que esta pessoa não enxerga.
    if (!(await this.get(userId, cardId))) return undefined
    const [r] = await db
      .select({
        revisoes: sql<number>`count(*)`,
        acertos: sql<number>`coalesce(sum(case when ${reviewLogs.grade} >= 3 then 1 else 0 end), 0)`,
      })
      .from(reviewLogs)
      .where(and(eq(reviewLogs.userId, userId), eq(reviewLogs.cardId, cardId), isNull(reviewLogs.deletedAt)))
    return { revisoes: Number(r?.revisoes ?? 0), acertos: Number(r?.acertos ?? 0) }
  },

  /**
   * DESFAZER A ÚLTIMA REVISÃO: devolve ao cartão o estado de antes da nota e tira do histórico a
   * revisão mais recente dele (soft delete, como toda remoção aqui) — XP, acerto e ofensiva, que
   * são contados em `review_logs`, voltam junto.
   */
  async desfazerRevisao(
    userId: UserId,
    id: string,
    antes: {
      box: number
      dueAt: number
      stability: number | null
      difficulty: number | null
      reps: number | null
      lapses: number | null
      lastReview: number | null
    },
  ): Promise<CartaoParaCliente | undefined> {
    const card = await this.get(userId, id)
    if (!card) return undefined
    const now = Date.now()
    const [ultimo] = await db
      .select(COLUNAS_DA_REVISAO_AGREGAVEL)
      .from(reviewLogs)
      .where(and(eq(reviewLogs.userId, userId), eq(reviewLogs.cardId, id), isNull(reviewLogs.deletedAt)))
      // `reviewed_at` aceita nulo: NULLS LAST, senão a "última" seria uma revisão sem data.
      .orderBy(sql`${reviewLogs.reviewedAt} DESC NULLS LAST`)
      .limit(1)
    /* A revisão desfeita sai também dos agregados do dia, no mesmo lote (migração 0053). */
    const fuso = ultimo ? await agregadosRepo.fusoGravado(userId) : ''
    await rodarLote([
      (tx: ExecutorDb) => travarUsuario(tx, userId), // a mesma trava da reconstrução dos agregados
      (tx: ExecutorDb) =>
        tx
          .update(vocabCards)
          .set({ ...antes, updatedAt: now })
          .where(and(eq(vocabCards.id, id), eq(vocabCards.userId, userId))),
      ...(ultimo
        ? [
            (tx: ExecutorDb) =>
              tx
                .update(reviewLogs)
                .set({ deletedAt: now, updatedAt: now })
                .where(and(eq(reviewLogs.id, ultimo.id), eq(reviewLogs.userId, userId))),
            ...agregadosRepo.instrucoesDaRevisaoDesfeita(userId, fuso, [revisaoAgregavel(ultimo, card.srcLang)], now),
          ]
        : []),
    ])
    return this.get(userId, id)
  },

  /** Ocorrências de um cartão — a linha do tempo que a tela de detalhe (F5) mostra. */
  async ocorrencias(userId: UserId, cardId: string) {
    return db
      .select()
      .from(vocabOccurrences)
      .where(
        and(
          eq(vocabOccurrences.userId, userId),
          isNull(vocabOccurrences.deletedAt),
          eq(vocabOccurrences.cardId, cardId),
        ),
      )
      .orderBy(desc(vocabOccurrences.occurredAt))
  },

  /**
   * Aplica uma revisão FSRS-5, persiste o novo estado e grava um review_log.
   *
   * `registro` (migração 0052) é só REGISTRO: de onde veio a nota, em que formato o cartão foi
   * mostrado e quanto tempo a pessoa levou. Nada dele entra no agendamento, que continua função de
   * (estado anterior, nota, agora, meta). A retenção prevista é calculada aqui, do estado ANTERIOR.
   *
   * O cartão, o log e os agregados do dia vão num lote só (`rodarLote`, uma transação): eram duas escritas
   * soltas, e uma falha entre elas deixava o cartão reagendado sem a revisão no histórico.
   */
  async review(
    userId: UserId,
    id: string,
    grade: Grade,
    retencao?: number,
    registro: { origem?: string | null; formato?: string | null; respostaMs?: number | null } = {},
  ): Promise<CartaoParaCliente> {
    const card = await this.get(userId, id)
    if (!card) throw new Error('card não encontrado')
    const now = Date.now()
    const prev = toState(card)
    const next = (retencao === undefined ? fsrs : makeFsrs5(undefined, retencao)).review(prev, grade, now)
    const retencaoPrevista = fsrs.predictedRetention(prev, now) ?? null
    const respostaMs = tempoDeRespostaGravavel(registro.respostaMs)
    const fuso = await agregadosRepo.fusoGravado(userId)

    await rodarLote([
      (tx: ExecutorDb) => travarUsuario(tx, userId), // a mesma trava da reconstrução dos agregados
      (tx: ExecutorDb) =>
        tx
          .update(vocabCards)
          .set({
            box: next.box,
            dueAt: next.dueAt,
            stability: next.stability ?? null,
            difficulty: next.difficulty ?? null,
            reps: next.reps ?? null,
            lapses: next.lapses ?? null,
            lastReview: next.lastReview ?? null,
            updatedAt: now,
          })
          .where(and(eq(vocabCards.id, id), eq(vocabCards.userId, userId))),
      (tx: ExecutorDb) =>
        tx.insert(reviewLogs).values({
          id: randomUUID(),
          createdAt: now,
          updatedAt: now,
          userId,
          cardId: id,
          reviewedAt: now,
          grade,
          prevStability: prev.stability ?? null,
          newStability: next.stability ?? null,
          prevDue: prev.dueAt,
          newDue: next.dueAt,
          elapsedDays: prev.lastReview ? (now - prev.lastReview) / 86_400_000 : 0,
          origem: registro.origem ?? null,
          formato: registro.formato ?? null,
          respostaMs,
          metaRetencao: metaDeRetencao(retencao),
          retencaoPrevista,
        }),
      ...agregadosRepo.instrucoesDaRevisao(userId, fuso, {
        em: now,
        srcLang: card.srcLang,
        grade,
        nova: prev.stability === undefined,
        respostaMs,
        retencaoPrevista,
      }),
    ])

    const updated = await this.get(userId, id)
    if (!updated) throw new Error('falha ao reler card')
    return updated
  },

  /**
   * Reetiqueta o idioma de cartões já existentes (Auditoria de idioma). Só toca `srcLang`/`tgtLang`.
   * O `AND user_id` impede reetiquetar cartão de outro usuário.
   */
  async relabel(userId: UserId, items: Array<{ id: string; srcLang: string; tgtLang: string }>): Promise<number> {
    const now = Date.now()
    const validos = items.filter((it) => it?.id && it.srcLang && it.tgtLang)
    if (!validos.length) return 0
    /* A CHAVE DE DEDUP ACOMPANHA O IDIOMA (auditoria 2026-09-26, idioma da sessão). `norm_key` é
       `idioma|palavra`: trocar só `src_lang` deixava o cartão `pt` com a chave `en|…`, e a próxima
       captura da mesma palavra em português criava um SEGUNDO cartão em vez de somar ocorrência.
       Se a chave nova já pertence a outro cartão vivo, este não é reetiquetado: juntar os dois
       seria escolher qual histórico de revisão vale, e reetiquetar não apaga nada. */
    const linhas = await db
      .select({ id: vocabCards.id, word: vocabCards.word })
      .from(vocabCards)
      .where(
        and(
          eq(vocabCards.userId, userId),
          inArray(
            vocabCards.id,
            validos.map((it) => it.id),
          ),
        ),
      )
    const palavraDe = new Map(linhas.map((l) => [l.id, l.word]))
    const chaveNova = new Map(
      validos.filter((it) => palavraDe.has(it.id)).map((it) => [it.id, chaveDedup(palavraDe.get(it.id)!, it.srcLang)]),
    )
    const ocupadas = chaveNova.size
      ? await db
          .select({ id: vocabCards.id, normKey: vocabCards.normKey })
          .from(vocabCards)
          .where(
            and(
              eq(vocabCards.userId, userId),
              isNull(vocabCards.deletedAt),
              inArray(vocabCards.normKey, [...chaveNova.values()]),
            ),
          )
      : []
    const donoDaChave = new Map<string | null, string>(ocupadas.map((o) => [o.normKey, o.id]))
    // Era um UPDATE por item num laço — até 5.000 idas ao banco por requisição (15 s medidos no teto) — e
    // depois um UPDATE por item num lote (uma ida por item). Agora é UM `UPDATE … FROM (VALUES …)` por fatia,
    // numa transação: atômico, e pela chave primária com o `user_id` na condição.
    const alvos = validos
      .filter((it) => {
        const k = chaveNova.get(it.id)
        if (!k) return false
        const dono = donoDaChave.get(k)
        if (dono && dono !== it.id) return false
        // Dois itens do MESMO lote indo para a mesma chave: o primeiro fica com ela.
        donoDaChave.set(k, it.id)
        return true
      })
      .map((it) => ({
        id: it.id,
        srcLang: it.srcLang,
        tgtLang: it.tgtLang,
        normKey: chaveNova.get(it.id)!,
        updatedAt: now,
      }))
    if (!alvos.length) return 0
    /* A TRAVA DO USUÁRIO PRIMEIRO, como nos outros lotes deste arquivo (revisão final da Fase 1, M2). O UPDATE
       trava os cartões e os gatilhos (`marca_*`, `versao_*`) sobem as linhas do usuário; uma revisão ou
       rodada do mesmo usuário trava o SEU cartão e as mesmas linhas na ordem oposta → 40P01 (reproduzido em
       `rodada-e-glossario-concorrentes.test.ts`). Com a trava, as duas transações se enfileiram. */
    const { linhas: reetiquetados } = await emTransacao(async (tx) => {
      await travarUsuario(tx, userId)
      return atualizarEmLotes(tx, vocabCards, alvos, { chave: 'id', onde: eq(vocabCards.userId, userId) })
    })
    return reetiquetados
  },

  /**
   * Edição pontual de um cartão, vinda da CURADORIA. Só toca tradução e presença no baralho —
   * não encosta no agendamento FSRS. Arquivar (`inDeck: false`) tira das rodadas SEM apagar.
   */
  async patch(
    userId: UserId,
    id: string,
    patch: { back?: string; inDeck?: boolean; sentence?: string; cefrLevel?: string | null; adiarAte?: number },
  ): Promise<CartaoParaCliente | undefined> {
    const agora = Date.now()
    const set: Record<string, unknown> = { updatedAt: agora }
    /* ADIAR não é revisar: muda só quando o cartão volta a vencer (no máximo daqui a um ano). Nada
       entra em `review_logs`, então XP, acerto e ofensiva não se mexem, e o "desfazer" é outro adiar
       com a data de antes. */
    if (typeof patch.adiarAte === 'number')
      set.dueAt = Math.min(Math.max(0, Math.round(patch.adiarAte)), agora + UM_ANO_MS)
    if (typeof patch.back === 'string') set.back = patch.back.trim() || null
    if (typeof patch.inDeck === 'boolean') set.inDeck = patch.inDeck ? 1 : 0
    if (typeof patch.sentence === 'string') set.sentence = patch.sentence.trim() || null
    if (patch.cefrLevel !== undefined) {
      set.cefrLevel = patch.cefrLevel
      set.cefrSource = patch.cefrLevel ? 'curado' : null
    }
    await db
      .update(vocabCards)
      .set(set)
      .where(and(eq(vocabCards.id, id), eq(vocabCards.userId, userId)))
    return this.get(userId, id)
  },

  /**
   * A NOTA PESSOAL do cartão (`PUT /api/vocab/:id/nota`): texto aparado, até 500 caracteres; vazio limpa
   * (`null`). Não toca no agendamento. Cartão que não é seu (ou apagado): `undefined`, e a rota responde 404.
   */
  async salvarNota(userId: UserId, id: string, nota: string): Promise<{ id: string; nota: string | null } | undefined> {
    const valor = nota.trim().slice(0, 500) || null
    const r = await db
      .update(vocabCards)
      .set({ nota: valor, updatedAt: Date.now() })
      .where(and(eq(vocabCards.id, id), eq(vocabCards.userId, userId), isNull(vocabCards.deletedAt)))
      .returning({ id: vocabCards.id, nota: vocabCards.nota })
    return r[0]
  },

  /**
   * AS ETIQUETAS do cartão (`PUT /api/vocab/:id/etiquetas`): a lista JÁ normalizada pela rota. Substitui a anterior.
   * Cartão que não é seu (ou apagado): `undefined`, e a rota responde 404. Não toca no agendamento.
   */
  async salvarEtiquetas(
    userId: UserId,
    id: string,
    etiquetas: string[],
  ): Promise<{ id: string; etiquetas: string[] } | undefined> {
    const r = await db
      .update(vocabCards)
      .set({ etiquetas, updatedAt: Date.now() })
      .where(and(eq(vocabCards.id, id), eq(vocabCards.userId, userId), isNull(vocabCards.deletedAt)))
      .returning({ id: vocabCards.id, etiquetas: vocabCards.etiquetas })
    return r[0]
  },

  /**
   * O CLIPE DE ÁUDIO NA CONTA (openspec `cartao-com-audio-do-trecho` 3.1). Tudo com posse por `user_id`; cartão alheio ou removido
   * devolve `undefined` (a rota responde 404 igual nos dois casos, para não confirmar que o id existe).
   */
  async clipeDoCartao(
    userId: UserId,
    id: string,
    opcoes: { ex?: ExecutorDb; travar?: boolean } = {},
  ): Promise<
    | { id: string; chave: string | null; durMs: number | null; bytes: number | null; reservado: number | null }
    | undefined
  > {
    const consulta = (opcoes.ex ?? db)
      .select({
        id: vocabCards.id,
        chave: vocabCards.audioChave,
        durMs: vocabCards.audioDurMs,
        bytes: vocabCards.audioBytes,
        reservado: vocabCards.audioReservado,
      })
      .from(vocabCards)
      .where(and(eq(vocabCards.id, id), eq(vocabCards.userId, userId), isNull(vocabCards.deletedAt)))
      .limit(1)
    /* `travar` = SELECT ... FOR UPDATE: só faz sentido dentro de `emTransacao` (a troca do clipe serializa por cartão). */
    const r = opcoes.travar ? await consulta.for('update') : await consulta
    return r[0]
  },

  /**
   * Grava (ou troca) o clipe do cartão. `false` = o cartão não é desta pessoa, foi removido ou, com `esperado`, a linha já não aponta
   * para o clipe que a reserva leu (COMPARE-AND-SWAP: uma troca concorrente não é sobrescrita com a conta errada).
   */
  async gravarClipe(
    userId: UserId,
    id: string,
    clipe: { chave: string; durMs: number; bytes: number; reservado: number },
    opcoes: {
      ex?: ExecutorDb
      esperado?: { chave: string | null; bytes: number | null; reservado?: number | null }
    } = {},
  ): Promise<boolean> {
    const esperado = opcoes.esperado
    const r = await (opcoes.ex ?? db)
      .update(vocabCards)
      .set({
        audioChave: clipe.chave,
        audioDurMs: clipe.durMs,
        audioBytes: clipe.bytes,
        audioReservado: clipe.reservado,
        updatedAt: Date.now(),
      })
      .where(
        and(
          eq(vocabCards.id, id),
          eq(vocabCards.userId, userId),
          isNull(vocabCards.deletedAt),
          esperado
            ? sql`${vocabCards.audioChave} IS NOT DISTINCT FROM ${esperado.chave} AND ${vocabCards.audioBytes} IS NOT DISTINCT FROM ${esperado.bytes} AND ${vocabCards.audioReservado} IS NOT DISTINCT FROM ${esperado.reservado ?? null}`
            : undefined,
        ),
      )
      .returning({ id: vocabCards.id })
    return r.length > 0
  },

  /**
   * O clipe gravado no cartão, VIVO OU REMOVIDO (soft delete): o objeto no armazenamento é dado do titular e sai junto com o cartão,
   * então a exclusão precisa achá-lo mesmo depois de o cartão sumir da lista. `travar` = FOR UPDATE (dentro de `emTransacao`).
   */
  async clipeGravado(
    userId: UserId,
    id: string,
    opcoes: { ex?: ExecutorDb; travar?: boolean } = {},
  ): Promise<{ chave: string; bytes: number; reservado: number } | undefined> {
    const consulta = (opcoes.ex ?? db)
      .select({ chave: vocabCards.audioChave, bytes: vocabCards.audioBytes, reservado: vocabCards.audioReservado })
      .from(vocabCards)
      .where(and(eq(vocabCards.id, id), eq(vocabCards.userId, userId), sql`${vocabCards.audioChave} IS NOT NULL`))
      .limit(1)
    const r = opcoes.travar ? await consulta.for('update') : await consulta
    return r[0]?.chave ? { chave: r[0].chave, bytes: r[0].bytes ?? 0, reservado: r[0].reservado ?? 0 } : undefined
  },

  /**
   * Tira o clipe do registro do cartão, SÓ se ele ainda aponta para `chave` (uma troca concorrente não é desfeita). `true` = foi ESTA
   * chamada que limpou a linha: só ela devolve a cota (duas exclusões simultâneas não liberam duas vezes).
   */
  async limparClipe(userId: UserId, id: string, chave: string, ex: ExecutorDb = db): Promise<boolean> {
    const r = await ex
      .update(vocabCards)
      .set({ audioChave: null, audioDurMs: null, audioBytes: null, audioReservado: null, updatedAt: Date.now() })
      .where(and(eq(vocabCards.id, id), eq(vocabCards.userId, userId), eq(vocabCards.audioChave, chave)))
      .returning({ id: vocabCards.id })
    return r.length > 0
  },

  /** A soma dos bytes reservados pelos clipes da conta (para o teto de clipes por conta). Inclui os de cartão removido ainda não apagado. */
  async bytesDeClipes(userId: UserId, ex: ExecutorDb = db): Promise<number> {
    const r = await ex
      .select({ total: sql<number>`coalesce(sum(${vocabCards.audioBytes}), 0)::bigint` })
      .from(vocabCards)
      .where(and(eq(vocabCards.userId, userId), sql`${vocabCards.audioChave} IS NOT NULL`))
    return Number(r[0]?.total ?? 0)
  },

  /** Os cartões com clipe de uma sessão (a sessão de origem): o que sai junto quando ela é excluída. Inclui os já removidos. */
  async cartoesComClipeDaSessao(userId: UserId, sessionId: string): Promise<string[]> {
    const r = await db
      .select({ id: vocabCards.id })
      .from(vocabCards)
      .where(
        and(
          eq(vocabCards.userId, userId),
          eq(vocabCards.sessionId, sessionId),
          sql`${vocabCards.audioChave} IS NOT NULL`,
        ),
      )
    return r.map((x) => x.id)
  },

  /** Todos os clipes da conta (nome e bytes), com ou sem cartão removido: a exclusão da conta e a reconciliação da cota leem daqui. */
  async clipesDaConta(userId: UserId): Promise<Array<{ id: string; chave: string; bytes: number }>> {
    const r = await db
      .select({ id: vocabCards.id, chave: vocabCards.audioChave, bytes: vocabCards.audioBytes })
      .from(vocabCards)
      .where(and(eq(vocabCards.userId, userId), sql`${vocabCards.audioChave} IS NOT NULL`))
    return r.flatMap((x) => (x.chave ? [{ id: x.id, chave: x.chave, bytes: x.bytes ?? 0 }] : []))
  },

  /** A BANDEIRA do cartão (`PUT /api/vocab/:id/bandeira`): 1 a 7, ou `null` para tirar. Cartão alheio: `undefined` (404). */
  async salvarBandeira(
    userId: UserId,
    id: string,
    bandeira: number | null,
  ): Promise<{ id: string; bandeira: number | null } | undefined> {
    const r = await db
      .update(vocabCards)
      .set({ bandeira, updatedAt: Date.now() })
      .where(and(eq(vocabCards.id, id), eq(vocabCards.userId, userId), isNull(vocabCards.deletedAt)))
      .returning({ id: vocabCards.id, bandeira: vocabCards.bandeira })
    return r[0]
  },

  /**
   * A AÇÃO EM LOTE (`POST /api/vocab/lote`, openspec `cartoes` 6.2b): suspender, retomar ou etiquetar até 50 cartões numa
   * transação. TUDO OU NADA e sem vazar: se algum id não é da conta (ou foi apagado), nada muda e o retorno é `null`, o mesmo
   * para "de outro usuário" e "não existe" (a rota responde 404). `'etiquetas'` devolve `null` na mesma posição quando alguma
   * etiqueta é inválida ou um cartão passaria de 10: aí `{ erro }`.
   */
  async aplicarLote(
    userId: UserId,
    ids: string[],
    acao: AcaoEmLote,
  ): Promise<{ alterados: number } | { erro: 'etiquetas' | 'baralho' } | null> {
    const unicos = idsDoLote(ids)
    return emTransacao(async (tx) => {
      const donos = await tx
        .select({ id: vocabCards.id, etiquetas: vocabCards.etiquetas })
        .from(vocabCards)
        .where(and(inArray(vocabCards.id, unicos), eq(vocabCards.userId, userId), isNull(vocabCards.deletedAt)))
      if (donos.length !== unicos.length) return null
      const agora = Date.now()
      if (acao.acao === 'etiquetar') {
        const novas = new Map<string, string[]>()
        for (const d of donos) {
          const r = etiquetasDepoisDoLote(d.etiquetas ?? [], acao.adicionar, acao.remover)
          if (!r) return { erro: 'etiquetas' as const }
          novas.set(d.id, r)
        }
        for (const [id, etiquetas] of novas) {
          await tx
            .update(vocabCards)
            .set({ etiquetas, updatedAt: agora })
            .where(and(eq(vocabCards.id, id), eq(vocabCards.userId, userId)))
        }
        return { alterados: novas.size }
      }
      if (acao.acao === 'mover') {
        const nome = acao.baralho == null ? null : normalizarNomeDeBaralho(acao.baralho)
        if (acao.baralho != null && nome === null) return { erro: 'baralho' as const }
        if (nome !== null) {
          /* O teto de baralhos distintos: um nome novo só entra se ainda couber. A contagem e o UPDATE correm sob a trava da conta
             (revisão de segurança da onda A): dois "mover" com nomes novos ao mesmo tempo liam a mesma contagem e passavam do teto. */
          await travarUsuario(tx, userId)
          const [{ n, existe }] = linhas<{ n: number; existe: boolean | null }>(
            await tx.execute(sql`SELECT count(DISTINCT lower(baralho_pessoal))::int AS n,
              bool_or(lower(baralho_pessoal) = lower(${nome})) AS existe
            FROM vocab_cards WHERE user_id = ${userId} AND deleted_at IS NULL AND baralho_pessoal IS NOT NULL`),
          )
          if (!existe && Number(n) >= MAX_BARALHOS_PESSOAIS) return { erro: 'baralho' as const }
        }
        await tx
          .update(vocabCards)
          .set({ baralhoPessoal: nome, updatedAt: agora })
          .where(and(inArray(vocabCards.id, unicos), eq(vocabCards.userId, userId)))
        return { alterados: unicos.length }
      }
      await tx
        .update(vocabCards)
        .set({ inDeck: acao.acao === 'retomar' ? 1 : 0, updatedAt: agora })
        .where(and(inArray(vocabCards.id, unicos), eq(vocabCards.userId, userId)))
      return { alterados: unicos.length }
    })
  },

  /** As etiquetas em uso na conta, com quantos cartões cada uma tem (as mais usadas primeiro): a sugestão e o filtro. */
  async etiquetasEmUso(userId: UserId): Promise<Array<{ etiqueta: string; cartoes: number }>> {
    const r = linhas<{ etiqueta: string; cartoes: number }>(
      await db.execute(sql`SELECT e AS etiqueta, count(*)::int AS cartoes
        FROM vocab_cards, unnest(etiquetas) AS e
        WHERE user_id = ${userId} AND deleted_at IS NULL
        GROUP BY e ORDER BY count(*) DESC, e ASC LIMIT 200`),
    )
    return r.map((l) => ({ etiqueta: String(l.etiqueta), cartoes: Number(l.cartoes) }))
  },

  /**
   * P2-N4: devolve se afetou linha — a rota vira 404 quando o cartão não é do usuário.
   *
   * F3-04: o soft delete PROPAGA para as ocorrências e os review_logs. Antes eles ficavam vivos
   * sob um pai invisível — 4 review_logs neste banco — e toda leitura que filtra só por
   * `deleted_at IS NULL` continuava contando revisões de um cartão que o usuário apagou.
   */
  async remove(userId: UserId, id: string): Promise<boolean> {
    const now = Date.now()
    const alvo = await db
      .select({ id: vocabCards.id, srcLang: vocabCards.srcLang })
      .from(vocabCards)
      .where(and(eq(vocabCards.id, id), eq(vocabCards.userId, userId), isNull(vocabCards.deletedAt)))
      .limit(1)
    if (!alvo.length) return false
    /* As revisões vivas do cartão saem dos agregados do dia no mesmo lote (migração 0053). Se outra
       revisão entrar entre esta leitura e o lote, as marcas deixam de casar e a próxima leitura
       reconta: nada fica errado em silêncio. */
    const vivas = await db
      .select(COLUNAS_DA_REVISAO_AGREGAVEL)
      .from(reviewLogs)
      .where(and(eq(reviewLogs.cardId, id), eq(reviewLogs.userId, userId), isNull(reviewLogs.deletedAt)))
    const fuso = vivas.length ? await agregadosRepo.fusoGravado(userId) : ''
    await rodarLote([
      (tx: ExecutorDb) => travarUsuario(tx, userId), // a mesma trava da reconstrução dos agregados
      ...agregadosRepo.instrucoesDaRevisaoDesfeita(
        userId,
        fuso,
        vivas.map((r) => revisaoAgregavel(r, alvo[0].srcLang)),
        now,
      ),
      (tx: ExecutorDb) =>
        tx
          .update(vocabCards)
          .set({ deletedAt: now, updatedAt: now })
          .where(and(eq(vocabCards.id, id), eq(vocabCards.userId, userId), isNull(vocabCards.deletedAt))),
      (tx: ExecutorDb) =>
        tx
          .update(vocabOccurrences)
          .set({ deletedAt: now, updatedAt: now })
          .where(
            and(
              eq(vocabOccurrences.cardId, id),
              eq(vocabOccurrences.userId, userId),
              isNull(vocabOccurrences.deletedAt),
            ),
          ),
      (tx: ExecutorDb) =>
        tx
          .update(reviewLogs)
          .set({ deletedAt: now, updatedAt: now })
          .where(and(eq(reviewLogs.cardId, id), eq(reviewLogs.userId, userId), isNull(reviewLogs.deletedAt))),
    ])
    return true
  },

  /**
   * PROJEÇÃO (motor-anki-acervo, Fase 3) — transforma nota do acervo em cartão jogável.
   *
   * Reusa o MESMO upsert por `(userId, normKey)` de `bulkAdd` — mesmo `targetWhere`/`setWhere`,
   * porque o índice `uq_vocab_user_norm` é PARCIAL (`deleted_at IS NULL`) e o SQLite só reconhece
   * o índice se o `ON CONFLICT` repetir o predicado (ver comentário de `bulkAdd` acima).
   *
   * Perfil de qualidade `'curado'`: o verso de um baralho pronto é definição de dicionário, não
   * fala transcrita — a régua de `avaliarCartao` calibrada para "Isso é" e "rápida!!" reprovaria
   * quase todo material legítimo (Decisão 6 do design). Nota que não serve fica com
   * `motivo_descarte` gravado e NÃO é projetada — nem cartão, nem ocorrência.
   */
  async projetarDoAnki(
    userId: UserId,
    deckId: string,
    notas: NotaParaProjetar[],
    deckLang: { srcLang?: string | null; tgtLang?: string | null } = {},
  ): Promise<ResultadoProjecao> {
    if (!notas.length) return { criados: 0, reaproveitados: 0, reativados: 0 }
    const now = Date.now()
    let criados = 0
    let reaproveitados = 0
    let reativados = 0

    for (const nota of notas) {
      const palavra = (nota.frente ?? '').trim()
      if (!palavra) continue // sem frente não há palavra — nada para projetar

      /* S8 (auditoria): `avaliarCartao` não tem teto SUPERIOR de tamanho de `word` — a régua de
         qualidade foi calibrada para reprovar ruído (frase curta demais, sem pista), não frase
         LONGA demais. Um deck onde "Front" é a frase inteira (em vez da palavra) passava
         `avaliarCartao` sem problema e virava um botão-parágrafo no Duelo. `foraDoBulkAdd` é a
         MESMA régua que `bulk-add` já aplica no caminho manual (`quality.ts`); rodá-la aqui fecha
         o mesmo buraco no caminho do import. */
      const motivoDeTamanho = foraDoBulkAdd(palavra)
      if (motivoDeTamanho) {
        await db
          .update(ankiNotes)
          .set({ motivoDescarte: motivoDeTamanho, updatedAt: now })
          .where(and(eq(ankiNotes.id, nota.id), eq(ankiNotes.userId, userId)))
        continue
      }

      const veredito = avaliarCartao(
        {
          word: palavra,
          translation: nota.verso ?? '',
          sentence: nota.exemplo ?? '',
          srcLang: deckLang.srcLang,
        } as never,
        { origem: 'curado' },
      )
      if (!veredito.serve) {
        await db
          .update(ankiNotes)
          .set({ motivoDescarte: veredito.motivo ?? null, updatedAt: now })
          .where(and(eq(ankiNotes.id, nota.id), eq(ankiNotes.userId, userId)))
        continue
      }

      const normKey = chaveDedup(palavra, deckLang.srcLang ?? null)

      /* A ARMADILHA (Decisão 4 do design): o índice único é PARCIAL, então o upsert abaixo NUNCA
         vê um cartão soft-deletado — ele criaria uma linha PARALELA e o histórico FSRS (review_logs)
         racharia em dois cartões para a mesma palavra. Por isso, ANTES do upsert, procuramos o
         cartão morto desta normKey. Só ressuscitamos (limpa `deleted_at`, preserva id e histórico)
         quando a NOTA que estamos projetando registra que a baixa veio de DESATIVAR o baralho —
         nunca quando o usuário apagou o cartão manualmente uma vez; aí respeitamos a vontade dele
         e deixamos o upsert criar um cartão novo. */
      let card: VocabCard | undefined
      if (nota.motivoDaBaixa === 'desativacao') {
        const mortos = await db
          .select()
          .from(vocabCards)
          .where(
            and(
              eq(vocabCards.userId, userId),
              eq(vocabCards.normKey, normKey),
              sql`${vocabCards.deletedAt} IS NOT NULL`,
            ),
          )
          .orderBy(desc(vocabCards.deletedAt))
          .limit(1)
        if (mortos[0]) {
          await db
            .update(vocabCards)
            .set({ deletedAt: null, updatedAt: now, occurrences: sql`${vocabCards.occurrences} + 1`, lastSeenAt: now })
            .where(eq(vocabCards.id, mortos[0].id))
          const relidos = await db.select().from(vocabCards).where(eq(vocabCards.id, mortos[0].id)).limit(1)
          card = relidos[0]
          reativados++
        }
      }

      if (!card) {
        garantirNiveis(deckLang.srcLang)
        const cefr = nivelCefr(palavra, deckLang.srcLang ?? '', { curado: null })
        const row: typeof vocabCards.$inferInsert = {
          id: randomUUID(),
          createdAt: now,
          updatedAt: now,
          userId,
          word: palavra,
          back: nota.verso ?? null,
          sentence: nota.exemplo ?? null,
          srcLang: deckLang.srcLang ?? null,
          tgtLang: deckLang.tgtLang ?? null,
          sessionId: null,
          clozePrompt: null,
          clozeAnswer: null,
          cefrLevel: cefr.level,
          cefrConfidence: cefr.confidence,
          cefrSource: cefr.source,
          box: 1,
          /* PALAVRA IMPORTADA NASCE SEM AGENDA, e não "vencida agora".
             Medido no acervo do dono: 2.222 dos 2.225 cartões do baralho tinham `reps = 0` (nunca
             respondidos) e mesmo assim contavam como vencidos, porque o import carimbava
             `dueAt = now`. A tela então dizia "2.225 palavras pedindo revisão" sobre material que
             a pessoa nunca tinha visto, a faceta "Nunca vistas" mostrava ZERO, e o FSRS tratava
             material novo como material esquecido — todos empatados no mesmo instante, o que
             apaga qualquer ordenação por urgência.
             `dueAt = null` é a definição de "nunca vista" no app inteiro (ver `passaRecorte` em
             `core/minigames/filtro.ts` e `isDueNow`), e `dueAt ASC` põe NULL na frente, então
             material novo continua tendo prioridade na fila — sem mentir sobre o que ele é. */
          dueAt: null,
          inDeck: 1,
          addedAt: now,
          normKey,
          occurrences: 1,
          firstSeenAt: now,
          lastSeenAt: now,
        }
        await db
          .insert(vocabCards)
          .values(row)
          .onConflictDoUpdate({
            target: [vocabCards.userId, vocabCards.normKey],
            // Mesmo predicado do índice parcial — ver comentário de `bulkAdd`.
            targetWhere: sql`${vocabCards.deletedAt} IS NULL`,
            set: {
              occurrences: sql`${vocabCards.occurrences} + 1`,
              lastSeenAt: now,
              updatedAt: now,
              back: sql`COALESCE(NULLIF(${vocabCards.back}, ''), ${row.back ?? null})`,
              sentence: sql`COALESCE(NULLIF(${vocabCards.sentence}, ''), ${row.sentence ?? null})`,
            },
            setWhere: sql`${vocabCards.deletedAt} IS NULL`,
          })

        const finais = await db
          .select()
          .from(vocabCards)
          .where(and(eq(vocabCards.userId, userId), isNull(vocabCards.deletedAt), eq(vocabCards.normKey, normKey)))
          .limit(1)
        card = finais[0]
        if (!card) throw new Error('falha ao reler cartão projetado')
        // Nasceu agora nesta chamada (occurrences=1 e addedAt=now) => criado; senão, já existia => reaproveitado.
        if (card.occurrences === 1 && card.addedAt === now) criados++
        else reaproveitados++
      }

      await db.insert(vocabOccurrences).values({
        id: randomUUID(),
        createdAt: now,
        updatedAt: now,
        userId,
        cardId: card.id,
        occurredAt: now,
        originKind: 'anki',
        originRef: deckId,
        sentence: nota.exemplo ?? null,
        utteranceId: null,
      })

      await db
        .update(ankiNotes)
        .set({
          projectedCardId: card.id,
          estado: 'ativa',
          motivoDaBaixa: null,
          motivoDescarte: null,
          updatedAt: now,
        })
        .where(and(eq(ankiNotes.id, nota.id), eq(ankiNotes.userId, userId)))
    }

    return { criados, reaproveitados, reativados }
  },

  /**
   * ATIVAÇÃO EM LOTE (Decisão 3 do design) — a resposta a "3.000 vencidos de uma vez": nota nasce
   * `'arquivada'` (fora da fila) e só entra no jogo quando alguém pede, no máximo
   * `LOTE_DE_ATIVACAO` por chamada.
   *
   * IDEMPOTENTE por construção: `projetarDoAnki` marca a nota `estado='ativa'`, e a consulta abaixo
   * só pega `estado='arquivada'` — chamar duas vezes não pega a mesma nota de novo, mesmo sem
   * nenhum controle explícito de "já processei este id".
   */
  async ativarLote(
    userId: UserId,
    deckId: string,
    limite: number = LOTE_DE_ATIVACAO,
  ): Promise<{ ativadas: number; restantes: number }> {
    const decks = await db
      .select()
      .from(ankiDecks)
      .where(and(eq(ankiDecks.id, deckId), eq(ankiDecks.userId, userId)))
      .limit(1)
    const deckLang = { srcLang: decks[0]?.idiomaOrigem ?? null, tgtLang: decks[0]?.idiomaAlvo ?? null }

    // Só notas sem motivo de descarte já conhecido: uma nota barrada numa chamada anterior não
    // volta a ser tentada a cada lote (ela só sai de `motivo_descarte` se o conteúdo mudar num
    // reimport, que é `gravarNotas` quem decide).
    const condBase = [
      eq(ankiNotes.deckId, deckId),
      eq(ankiNotes.userId, userId),
      isNull(ankiNotes.deletedAt),
      eq(ankiNotes.estado, 'arquivada'),
      isNull(ankiNotes.motivoDescarte),
    ]
    const proximas = await db
      .select()
      .from(ankiNotes)
      .where(and(...condBase))
      .orderBy(ankiNotes.createdAt, ankiNotes.id)
      .limit(Math.max(1, limite))

    const resultado = proximas.length
      ? await this.projetarDoAnki(
          userId,
          deckId,
          proximas.map((n) => ({
            id: n.id,
            frente: n.frente,
            verso: n.verso,
            exemplo: n.exemplo,
            motivoDaBaixa: n.motivoDaBaixa,
          })),
          deckLang,
        )
      : { criados: 0, reaproveitados: 0, reativados: 0 }

    const [{ n: restantes }] = await db
      .select({ n: sql<number>`count(*)` })
      .from(ankiNotes)
      .where(and(...condBase))

    return {
      ativadas: resultado.criados + resultado.reaproveitados + resultado.reativados,
      restantes: Number(restantes),
    }
  },
}
