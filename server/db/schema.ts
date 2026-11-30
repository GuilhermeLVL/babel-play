/**
 * Schema do banco (Drizzle, dialeto Postgres via `pg-core`).
 *
 * Tipos de coluna: `text` para ids/JSON; `bigint` (modo número) para timestamps epoch-ms, flags 0/1 e
 * contadores (epoch-ms estoura `integer` de 32 bits); `doublePrecision` para floats; `boolean` só onde
 * já era booleano. Triggers e seeds de `flags` vivem à mão em `migrations-pg/0001_*.sql`.
 *
 * Toda tabela carrega colunas de sync-readiness: created_at, updated_at,
 * user_id (nullable, p/ multiusuário futuro) e deleted_at (soft-delete).
 *
 * FOREIGN KEY (F0-04): as 10 relações reais são declaradas com `.references()`. Todas SEM
 * `onDelete` — ou seja, `NO ACTION`, o default do Postgres. A remoção do app é SOFT (`deleted_at`),
 * então o único DELETE físico é `contaRepo.excluir`, que apaga a árvore inteira num lote
 * (`rodarLote`, uma transação) com os filhos antes dos pais. `CASCADE` faria um erro num
 * repositório apagar a árvore em silêncio; `SET NULL` apagaria a procedência. `NO ACTION` (e não
 * `RESTRICT`) porque é o único que admite ser adiado para o fim da transação (`SET CONSTRAINTS ...
 * DEFERRED`) se algum dia um lote precisar ser reordenado — `RESTRICT` recusa mesmo assim.
 */
import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core'

/** Colunas comuns a toda tabela de domínio (sync-ready). */
const meta = {
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  userId: text('user_id'),
  deletedAt: bigint('deleted_at', { mode: 'number' }),
}

export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    ...meta,
    title: text('title'),
    kind: text('kind'), // 'audio' | 'video' | 'document' | 'live'
    startedAt: bigint('started_at', { mode: 'number' }),
    endedAt: bigint('ended_at', { mode: 'number' }),
    sourceLang: text('source_lang'),
    targetLang: text('target_lang'),
    durationMs: bigint('duration_ms', { mode: 'number' }),
    wordCount: bigint('word_count', { mode: 'number' }),
    status: text('status'),
    meta: text('meta'), // JSON
    /**
     * Id da sessão no NAVEGADOR de onde ela migrou (modo sem conta → conta). É a chave de
     * idempotência da migração: reenviar a mesma sessão devolve a que já existe em vez de duplicar.
     * Mesmo desenho de `seed_spends.spend_id`.
     */
    origemLocalId: text('origem_local_id'),
  },
  (t) => [
    uniqueIndex('uq_sessions_user_origem_local')
      .on(t.userId, t.origemLocalId)
      .where(sql`${t.deletedAt} is null and ${t.origemLocalId} is not null`),
    /**
     * F3-01 da auditoria. `EXPLAIN QUERY PLAN` de `WHERE user_id = ? AND deleted_at IS NULL`
     * devolvia `SCAN sessions` — varredura completa. É a consulta da TELA INICIAL, e sob carga
     * contra o container ela deu **p95 de 790 ms com o banco praticamente vazio** (F6-01).
     *
     * O custo de uma varredura cresce com a BASE INTEIRA, não com o dono dos dados: com 1.000
     * usuários, responder sobre um exige percorrer os mil — inclusive os inativos.
     *
     * `deleted_at` entra como segunda coluna porque toda leitura de domínio filtra por ela; assim
     * o índice cobre o predicado inteiro em vez de mandar o SQLite buscar a linha para conferir.
     */
    index('idx_sessions_user').on(t.userId, t.deletedAt),
    // Retenção de áudio varre por data de criação, de todos os usuários (migração 0030).
    index('idx_sessions_created').on(t.createdAt),
    /* O que a limpeza diária procura (migração 0053): só as linhas apagadas, por data do apagamento.
       O mesmo índice parcial existe em `utterances`, `vocab_cards`, `vocab_occurrences` e `review_logs`. */
    index('idx_sessions_apagadas')
      .on(t.deletedAt)
      .where(sql`${t.deletedAt} is not null`),
  ],
)

export const utterances = pgTable(
  'utterances',
  {
    id: text('id').primaryKey(),
    ...meta,
    sessionId: text('session_id')
      .notNull()
      .references(() => sessions.id),
    idx: bigint('idx', { mode: 'number' }),
    tStartMs: bigint('t_start_ms', { mode: 'number' }),
    tEndMs: bigint('t_end_ms', { mode: 'number' }),
    speakerId: text('speaker_id'),
    speakerName: text('speaker_name'),
    source: text('source'), // 'mic' | 'tab'
    sourceLang: text('source_lang'),
    sourceText: text('source_text'),
    targetLang: text('target_lang'),
    translatedText: text('translated_text'),
    status: text('status'),
    engine: text('engine'),
    confidence: doublePrecision('confidence'),
    /**
     * "POLIR A SESSÃO" (D5 da Fase D, migração 0044): a tradução reescrita pelo nível `polimento`,
     * AO LADO da original — `translated_text` nunca é sobrescrita, e a pessoa alterna entre as duas
     * na Análise. Nulo = ainda não polida (é o que torna o polimento idempotente por bloco: o
     * servidor só manda ao modelo as linhas sem polida). Com ela, o modelo que poliu, a versão do
     * prompt (`server/ai/polimento.ts`) e quando. Corrigir o texto ou a tradução da fala apaga as
     * quatro (`utterancesRepo.update`): a polida era de outro texto.
     */
    traducaoPolida: text('traducao_polida'),
    polimentoModelo: text('polimento_modelo'),
    polimentoVersao: text('polimento_versao'),
    polidoEm: bigint('polido_em', { mode: 'number' }),
  },
  (t) => [
    /** Chave de junção óbvia e sem índice: `computeProfile` fazia full scan por pageview. */
    index('idx_utt_session').on(t.sessionId, t.idx),
    /**
     * F3-01. O índice acima cobre "as falas DESTA sessão"; não cobre "todas as falas DESTE
     * usuário", que é o que a tela de métricas pede — e ali dava `SCAN utterances`. É a maior
     * tabela do banco (3.593 linhas com UM usuário; ~3,6 milhões projetados para 1.000).
     */
    index('idx_utt_user').on(t.userId, t.deletedAt),
    // Limpeza diária (migração 0053): ver `idx_sessions_apagadas`.
    index('idx_utt_apagadas')
      .on(t.deletedAt)
      .where(sql`${t.deletedAt} is not null`),
  ],
)

export const vocabCards = pgTable(
  'vocab_cards',
  {
    id: text('id').primaryKey(),
    ...meta,
    sessionId: text('session_id').references(() => sessions.id),
    word: text('word').notNull(),
    back: text('back'),
    phonetics: text('phonetics'),
    sentence: text('sentence'),
    srcLang: text('src_lang'),
    tgtLang: text('tgt_lang'),
    inDeck: bigint('in_deck', { mode: 'number' }), // 0/1
    box: bigint('box', { mode: 'number' }),
    dueAt: bigint('due_at', { mode: 'number' }),
    stability: doublePrecision('stability'),
    difficulty: doublePrecision('difficulty'),
    reps: bigint('reps', { mode: 'number' }),
    lapses: bigint('lapses', { mode: 'number' }),
    lastReview: bigint('last_review', { mode: 'number' }),
    clozePrompt: text('cloze_prompt'),
    clozeAnswer: text('cloze_answer'),
    cefrLevel: text('cefr_level'),
    cefrConfidence: doublePrecision('cefr_confidence'),
    addedAt: bigint('added_at', { mode: 'number' }),

    // ── F2b ────────────────────────────────────────────────────────────────────────────────────
    /** Chave de dedup normalizada (`lang|palavra-sem-acento-sem-caixa`). Base do UNIQUE e do upsert. */
    normKey: text('norm_key'),
    /** Quantas vezes o usuário encontrou esta palavra. `frequency` nunca foi escrito; este é. */
    occurrences: bigint('occurrences', { mode: 'number' }).notNull().default(0),
    firstSeenAt: bigint('first_seen_at', { mode: 'number' }),
    lastSeenAt: bigint('last_seen_at', { mode: 'number' }),
    /** Procedência do nível CEFR: 'curado' | 'wordlist' | 'ausente'. Nível sem procedência é chute. */
    cefrSource: text('cefr_source'),
    /** Dificuldade calculada (0..1) — materializada, nunca no caminho de leitura. Ver F4. */
    difficultyScore: doublePrecision('difficulty_score'),
    difficultyAt: bigint('difficulty_at', { mode: 'number' }),

    /**
     * Base ISO-639-1 de `src_lang` ('en-US' → 'en'), SARGÁVEL — a mesma normalização que
     * `selecionarParaJogo` já fazia em SQL (`LOWER(SUBSTR(src_lang,1,2))`), agora como coluna.
     *
     * STORED (o Postgres não tem coluna gerada virtual). O ÍNDICE sobre ela é sargável e o valor é
     * mantido pelo banco a cada escrita, então não há linha "desatualizada" possível.
     */
    srcLangBase: text('src_lang_base').generatedAlwaysAs(sql`lower(substr(coalesce(src_lang,''),1,2))`),
    /**
     * A NOTA PESSOAL da palavra (etiquetas de palavras, migração PG 0012): o que a pessoa escreveu para
     * si sobre ela, até 500 caracteres (`PUT /api/vocab/:id/nota`). Nula = sem nota. Sai com o cartão
     * em `GET /api/vocab` e na exportação da conta.
     */
    nota: text('nota'),
    /**
     * AS ETIQUETAS DO USUÁRIO (migração PG 0028): rótulos livres da pessoa (`filme`, `viagem`), normalizados em
     * minúsculas (`src/core/vocabulario/etiquetasDoUsuario.ts`), até 10 por cartão e 32 caracteres cada
     * (`PUT /api/vocab/:id/etiquetas`). Vazio = sem etiquetas. Sai com o cartão em `GET /api/vocab` e na exportação.
     */
    etiquetas: text('etiquetas')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /**
     * A BANDEIRA do cartão (openspec `cartoes` 3.6; migração PG 0073; flag `estudo_revisao_v2`): uma cor de 1 a 7 que a pessoa
     * põe para se lembrar de algo. Nula = sem bandeira. Só marca: não muda agenda, fila nem jogo.
     */
    bandeira: smallint('bandeira'),
    /**
     * O BARALHO PESSOAL (openspec `cartoes` 6.2b "mover"; migração PG 0073; flag `estudo_palavras_v2`): o nome que a pessoa deu a
     * um grupo seu (até 40 caracteres). Nulo = sem baralho pessoal. A ORIGEM do cartão (idioma, sessão, Anki, Trilha) não muda:
     * o baralho pessoal é uma camada a mais, por cima.
     */
    baralhoPessoal: text('baralho_pessoal'),
    /**
     * O CLIPE DA FALA NA CONTA (openspec `cartao-com-audio-do-trecho` 3.1; migração PG 0077; flag `cartao_com_audio`): o nome do objeto
     * no armazenamento de mídia (`clipe-<id>.ogg`), a duração e os bytes RESERVADOS na cota (devolvidos por inteiro ao apagar). Só o adulto
     * declarado com conta que escolheu "Na minha conta" tem isto; o padrão é o clipe só no aparelho. Nulo = sem clipe na conta.
     */
    audioChave: text('audio_chave'),
    audioDurMs: integer('audio_dur_ms'),
    audioBytes: integer('audio_bytes'),
    /** O que ficou RESERVADO na cota de armazenamento (migração PG 0078): `audio_bytes` é sempre o tamanho real (teto de clipes por conta); sem teto no plano este é 0. É o que se devolve ao apagar. */
    audioReservado: integer('audio_reservado'),
  },
  (t) => [
    /* UNIQUE que destrava o upsert atômico. Parcial (`deleted_at is null`) porque um cartão
     removido não pode bloquear o recadastro da mesma palavra. Sem ele, a dedup ficava 100% em
     JS e já havia falhado 213 vezes neste banco. */
    uniqueIndex('uq_vocab_user_norm')
      .on(t.userId, t.normKey)
      .where(sql`deleted_at is null`),
    /* A listagem da tela: `where user_id and deleted_at is null order by added_at desc`.
     Antes: SCAN da tabela inteira + TEMP B-TREE para o ORDER BY, 45,3 ms com 2.116 linhas. */
    index('idx_vocab_user_added').on(t.userId, t.addedAt),
    index('idx_vocab_user_occ').on(t.userId, t.occurrences),
    index('idx_vocab_user_cefr').on(t.userId, t.cefrLevel),
    index('idx_vocab_user_due').on(t.userId, t.dueAt),
    index('idx_vocab_session').on(t.userId, t.sessionId),
    /* Os candidatos da migração Leitner→FSRS do boot (migração 0035). Parcial e quase sempre VAZIO:
       carta nova nasce com `box = 1` e a primeira revisão grava `stability` — só o legado Leitner
       entra aqui. Sem ele o boot varria o acervo inteiro para achar zero (504 ms em 453 mil cartões).
       O texto do WHERE é o mesmo de `migrarLeitnerParaFsrs` (server/db/manutencao.ts), literal. */
    index('idx_vocab_leitner_pendente')
      .on(t.id)
      .where(sql`${t.deletedAt} is null and ${t.stability} is null and ${t.box} > 1`),
    // Lado filho da FK para `sessions` (migração 0034): `idx_vocab_session` começa por `user_id` (skip-scan).
    index('idx_vocab_session_id')
      .on(t.sessionId)
      .where(sql`${t.sessionId} is not null`),
    index('idx_vocab_user_dificuldade').on(t.userId, t.difficultyScore),
    /**
     * O eixo idioma do filtro facetado (tarefa 1). Antes o predicado era uma EXPRESSÃO
     * (`LOWER(SUBSTR(src_lang,1,2))=?`) e não podia usar índice — full scan a cada filtro por
     * idioma. `src_lang_base` é gerada (STORED) e este índice é sobre ela: sargável.
     */
    index('idx_vocab_src_lang_base').on(t.srcLangBase),
    // Limpeza diária (migração 0053): ver `idx_sessions_apagadas`.
    index('idx_vocab_apagadas')
      .on(t.deletedAt)
      .where(sql`${t.deletedAt} is not null`),
  ],
)

/**
 * OCORRÊNCIAS — a tabela que faltava, e que destrava as telas C e D.
 *
 * Antes, cartão e ocorrência estavam fundidos: a 2ª vez que o usuário via uma palavra era
 * DESCARTADA como 'duplicada' (`vocab.ts:113`), então "quantas vezes vi isto" e "onde vi" não
 * existiam como dado. `frequency` ficou 0 de 2.126 linhas, e `sentence` guardava só a primeira
 * frase. Separar as duas é o que permite contar repetições, listar origens e datar a primeira e a
 * última vez.
 */
export const vocabOccurrences = pgTable(
  'vocab_occurrences',
  {
    id: text('id').primaryKey(),
    /* F3-04: a tabela só tinha `user_id`. Sem `deleted_at` ela não participava do apagamento em
     cascata — apagar o cartão deixava a ocorrência viva; e sem `created_at`/`updated_at` não havia
     como datar a linha independentemente do evento que ela descreve (`occurred_at`). */
    ...meta,
    userId: text('user_id').notNull(),
    cardId: text('card_id')
      .notNull()
      .references(() => vocabCards.id),
    /** Quando ESTA ocorrência aconteceu (epoch-ms). */
    occurredAt: bigint('occurred_at', { mode: 'number' }).notNull(),
    /** 'sessao' | 'trilha' | 'manual' | 'anki' | 'import' | 'legado'. */
    originKind: text('origin_kind').notNull(),
    /** id da sessão, ou o idioma da trilha ('en'). Resolve a origem que virava NULL. */
    originRef: text('origin_ref'),
    /** A frase DESTA ocorrência — antes só a primeira sobrevivia. */
    sentence: text('sentence'),
    utteranceId: text('utterance_id').references(() => utterances.id),
  },
  (t) => [
    index('idx_occ_user_card').on(t.userId, t.cardId),
    index('idx_occ_user_time').on(t.userId, t.occurredAt),
    /* LADO FILHO DA FK para `utterances` (migração 0034, auditoria de performance 26/09): sem ele,
       cada fala APAGADA varria a tabela inteira de ocorrências — 15,5 s para as 100 falas de uma
       sessão no banco semeado. Parcial: só ocorrências de fala têm `utterance_id`. */
    index('idx_occ_utterance')
      .on(t.utteranceId)
      .where(sql`${t.utteranceId} is not null`),
    /* Lado filho da FK para `vocab_cards` (migração 0034). `idx_occ_user_card` começa por `user_id` e
       só servia por skip-scan: ~51 ms por cartão apagado no banco semeado. */
    index('idx_occ_card').on(t.cardId),
    index('idx_occ_origem').on(t.userId, t.originKind, t.originRef),
    /* A SONDA DO FILTRO FACETADO (migração 0020): os EXISTS de `selecionarParaJogo` correlacionam
     por (user_id, card_id) e ainda filtram origin_kind/origin_ref. Sem as quatro colunas em UM
     índice, o planner escolhia `idx_occ_origem` e visitava milhares de ocorrências POR candidato
     — medido em 20k cartões: 2,7–46 s por seleção (docs/pesquisa/medicao-filtro-20k.md). */
    index('idx_occ_probe').on(t.userId, t.cardId, t.originKind, t.originRef),
    // Limpeza diária (migração 0053): ver `idx_sessions_apagadas`.
    index('idx_occ_apagadas')
      .on(t.deletedAt)
      .where(sql`${t.deletedAt} is not null`),
  ],
)

export const reviewLogs = pgTable(
  'review_logs',
  {
    id: text('id').primaryKey(),
    ...meta,
    cardId: text('card_id')
      .notNull()
      .references(() => vocabCards.id),
    reviewedAt: bigint('reviewed_at', { mode: 'number' }),
    grade: bigint('grade', { mode: 'number' }), // 1..4 (FSRS)
    prevStability: doublePrecision('prev_stability'),
    newStability: doublePrecision('new_stability'),
    prevDue: bigint('prev_due', { mode: 'number' }),
    newDue: bigint('new_due', { mode: 'number' }),
    elapsedDays: doublePrecision('elapsed_days'),
    /* MEDIR SEM MUDAR COMPORTAMENTO (migração 0052). Nulas nas revisões antigas; nenhuma entra no
       agendamento. */
    /** De onde veio a nota: 'revisao' ou 'jogo:<id do jogo>'. */
    origem: text('origem'),
    /** Como o cartão foi mostrado: 'lembrar' | 'digitar' | 'escolha' na Revisão; nos jogos, o id do jogo. */
    formato: text('formato'),
    /** Do cartão na tela até a nota (ms), com teto (`TETO_DA_RESPOSTA_MS`): abandono não é lentidão. */
    respostaMs: bigint('resposta_ms', { mode: 'number' }),
    /** A meta de retenção usada para agendar ESTA revisão. */
    metaRetencao: doublePrecision('meta_retencao'),
    /** A retenção que o FSRS previa no momento da resposta (do estado anterior); nula na primeira revisão. */
    retencaoPrevista: doublePrecision('retencao_prevista'),
  },
  (t) => [
    /** "histórico desta palavra" — usado pela tela de detalhe (F5) e pelo modelo da F4. */
    index('idx_review_card').on(t.cardId, t.reviewedAt),
    /**
     * F3-01. O índice acima responde por CARTÃO; a tela de métricas pergunta por USUÁRIO e caía em
     * `SCAN review_logs`. `reviewed_at` como segunda coluna porque as métricas leem por janela de
     * tempo (streak, evolução semanal) e assim o índice também ordena.
     */
    index('idx_review_user').on(t.userId, t.reviewedAt),
    // Limpeza diária (migração 0053): ver `idx_sessions_apagadas`.
    index('idx_review_apagadas')
      .on(t.deletedAt)
      .where(sql`${t.deletedAt} is not null`),
  ],
)

/**
 * Resultados de exercício, um item por linha.
 *
 * Até aqui a tabela guardava só `session_id, kind, correct, score, exercise_kind` — sem nenhuma
 * referência ao item jogado e sem id de rodada. Uma partida de 8 itens virava 8 linhas
 * indistinguíveis entre si, gravadas em `Promise.all` (mesmo milissegundo, nem `created_at`
 * desempata). Consequência prática: era impossível responder "quais palavras eu já vi", repetir
 * uma rodada, ou evitar repetição. As colunas abaixo existem para desfazer exatamente isso.
 *
 * Todas ANULÁVEIS de propósito: as ~1.500 linhas já gravadas não têm esses dados e precisam
 * continuar válidas (`ALTER TABLE ADD COLUMN` sem default, nada é reescrito).
 */
export const exerciseResults = pgTable(
  'exercise_results',
  {
    id: text('id').primaryKey(),
    ...meta,
    sessionId: text('session_id').references(() => sessions.id),
    kind: text('kind'),
    correct: bigint('correct', { mode: 'number' }), // 0/1
    /**
     * ATENÇÃO — esta coluna carrega o placar DA RODADA, repetido em cada item dela.
     *
     * Não é o ponto daquele item, e "consertar" isso para gravar o ponto do item transformaria o
     * recorde (`listarRecordes`) no melhor ITEM em vez da melhor rodada. A duplicação é intencional.
     *
     * E ela guarda TRÊS unidades diferentes, conforme `exercise_kind`: pontos de rodada nos nove
     * minijogos, 0–100 no `read-aloud` (acurácia de pronúncia) e 0/1 nos exercícios de estudo. Por
     * isso toda leitura agregada precisa filtrar por `exercise_kind`.
     */
    score: doublePrecision('score'),
    exerciseKind: text('exercise_kind'),
    /** Amarra os itens de UMA rodada. Sem isto, 8 linhas simultâneas não se reagrupam. */
    roundId: text('round_id'),
    /**
     * COMBO MÁXIMO DA RODADA — repetido em cada item dela, como `score`, e pelo mesmo motivo: a
     * linha é o item e o recorde é da rodada.
     *
     * NULL = rodada gravada antes da migração 0025, não combo zero. `listarRecordes` usa `MAX`,
     * que ignora NULL; um `COALESCE(..., 0)` diria que aquelas rodadas tiveram combo zero.
     */
    combo: bigint('combo', { mode: 'number' }),
    /**
     * O item jogado: a palavra (jogos de baralho) ou o id da fala (jogos de frase). É a coluna que
     * responde "o que eu já vi". Guardamos a palavra, e não só um `card_id`, porque os cartões da
     * TRILHA nascem em memória e não têm id no banco (ver `ItemOutcome.palavra`).
     */
    itemRef: text('item_ref'),
    /** Tentativas até acertar (1 = de primeira). O `ItemOutcome` já produz e o app descartava. */
    attempts: bigint('attempts', { mode: 'number' }),
    /** Tempo até responder, em ms. Idem: era medido e jogado fora. */
    ms: bigint('ms', { mode: 'number' }),
    /** Usou dica/revelação (0/1). Um acerto com dica não é o mesmo acerto — separa os dois. */
    hinted: bigint('hinted', { mode: 'number' }),
    /** De onde os itens vieram: 'baralho' | 'sessao:<id>' | 'trilha:<nivel>'. */
    origem: text('origem'),
    /* F3: referência POR ID ao cartão. `item_ref` guarda a PALAVRA, e por isso só 14,9% dos 215
     resultados eram correlacionáveis (0 casavam por id). Sem isto, desempenho não realimenta a
     dificuldade. */
    cardId: text('card_id').references(() => vocabCards.id),
    /* Migração 0052: o nível em que a rodada foi jogada e a fonte separada do identificador dela
       (`origem` junta os dois num texto). Nulas nas rodadas antigas. */
    /** 'facil' | 'medio' | 'dificil'. */
    nivel: text('nivel'),
    /** 'baralho' | 'sessao' | 'trilha' | 'dificeis' | 'estudo'. */
    fonte: text('fonte'),
    /** O id da sessão ou o nível da trilha; nulo nas outras fontes. */
    fonteRef: text('fonte_ref'),
  },
  (t) => [
    // As duas únicas consultas previstas: "o que eu já vi deste conjunto" (item_ref) e
    // "me devolva a rodada X" (round_id). Sem índice viram varredura da tabela inteira.
    index('idx_exercise_results_item_ref').on(t.itemRef),
    index('idx_exercise_results_round_id').on(t.roundId),
    /* O RECORDE POR JOGO (`listarRecordes`): `where exercise_kind in (…) and round_id is not null
     group by exercise_kind`. Sem este índice a consulta varre a tabela toda — e ela cresce rápido
     justamente quando alguém emenda uma corrente de rodadas, que é quando o recorde importa. */
    index('idx_exercise_results_kind_round').on(t.exerciseKind, t.roundId),
    /** F3: "como me saí com esta palavra" — a consulta que a tela C e o modelo da F4 fazem. */
    index('idx_exercise_results_card').on(t.userId, t.cardId, t.createdAt),
    // Histórico do usuário por data, sem `card_id` (migração 0030, auditoria de prontidão).
    index('idx_exercise_results_user_created').on(t.userId, t.createdAt),
    // Lado filho da FK para `sessions` (migração 0034): apagar uma sessão varria a tabela inteira.
    index('idx_exercise_results_session')
      .on(t.sessionId)
      .where(sql`${t.sessionId} is not null`),
    // Lado filho da FK para `vocab_cards` (migração 0034); `idx_exercise_results_card` começa por `user_id`.
    index('idx_exercise_results_card_id')
      .on(t.cardId)
      .where(sql`${t.cardId} is not null`),
  ],
)

/**
 * GASTOS DE SEEDS — a metade que faltava para a moeda existir de verdade.
 *
 * Seeds sempre foi uma ESTATÍSTICA: `deriveProgress` a recalculava de `wordsCaptured` e
 * `correctReviews` a cada carregamento. Estatística não se gasta — recalcular devolveria o valor
 * cheio no reload seguinte, e a compra evaporaria. O ganho pode continuar derivado (é função de
 * fatos que só acumulam); o GASTO, não: é um evento, e evento precisa ser gravado.
 *
 * `(user_id, spend_id)` é ÚNICO, e é o que torna o débito idempotente. Sem isso, um duplo-clique
 * (ou o retry de uma rede instável, ou o StrictMode chamando o efeito duas vezes em desenvolvimento)
 * cobraria duas vezes pela mesma ação. O cliente gera o id ANTES de enviar; o servidor ignora a
 * segunda chegada em vez de somar. É a mesma forma do `round_id`, pela mesma razão.
 *
 * O unique é POR USUÁRIO, não global (auditoria P1-5): o `spend_id` é escolhido pelo cliente, então
 * um unique global deixava o usuário A negar o gasto de B só por ter usado o id antes — a busca de
 * idempotência filtra por `(spendId, userId)` mas a constraint barrava pelo id sozinho.
 */
export const seedSpends = pgTable(
  'seed_spends',
  {
    id: text('id').primaryKey(),
    ...meta,
    /** Id gerado pelo CLIENTE. Reenvio do mesmo id pelo MESMO dono = mesma cobrança. */
    spendId: text('spend_id').notNull(),
    /** Quanto custou, em seeds. Sempre positivo — devolução seria outra coisa, com outro nome. */
    amount: bigint('amount', { mode: 'number' }).notNull(),
    /** O que foi comprado: 'pular-rodada' | … Serve para saber no que a moeda é gasta de verdade. */
    reason: text('reason').notNull(),
    /** Contexto opcional (o jogo, a rodada). Diagnóstico, não regra. */
    ref: text('ref'),
  },
  (t) => [
    index('idx_seed_spends_spend_id').on(t.spendId),
    // Índice PARCIAL: a unicidade vale só entre linhas VIVAS. Com unique comum, um gasto
    // soft-deletado ocupava o slot para sempre — o INSERT conflitava, o SELECT (que filtra
    // deletedAt) não achava, e o débito estourava sem caminho de recuperação (P2-N2).
    uniqueIndex('uq_seed_spends_user_spend')
      .on(t.userId, t.spendId)
      .where(sql`${t.deletedAt} is null`),
  ],
)

/**
 * ECONOMIA v2 — a metade servidor que faltava (A7, 2026-08-30/31).
 *
 * O cliente foi escrito em 2026-08-28 chamando `POST /api/metrics/presenca` e
 * `POST /api/metrics/seeds/creditar` — e as rotas só existiam no servidor EFÊMERO (modo sem
 * conta), então na conta logada as conquistas nunca desbloqueavam: a falha era 404 permanente,
 * não rede. O desenho aqui ESPELHA o efêmero, que é a implementação de referência já em produção:
 * crédito é evento idempotente por (user_id, credito_id) — mesmo argumento de `seed_spends`, um
 * crédito que se recalcula não é crédito — e presença é uma linha por (user_id, dia local).
 */
export const seedCredits = pgTable(
  'seed_credits',
  {
    id: text('id').primaryKey(),
    ...meta,
    /** Id gerado pelo CLIENTE (ex.: 'conquista:primeira-captura'). Reenvio = mesmo crédito. */
    creditoId: text('credito_id').notNull(),
    /** Seeds creditadas. Zero é válido: há conquistas que só dão XP. */
    amount: bigint('amount', { mode: 'number' }).notNull(),
    /** XP creditado junto (conquistas dão os dois). */
    xp: bigint('xp', { mode: 'number' }).notNull().default(0),
    /** De onde veio: 'conquista:<id>' | … Diagnóstico e auditoria do saldo. */
    reason: text('reason').notNull(),
  },
  (t) => [
    index('idx_seed_credits_credito_id').on(t.creditoId),
    // Parcial pelo mesmo motivo de uq_seed_spends_user_spend (P2-N2): unicidade só entre vivas.
    uniqueIndex('uq_seed_credits_user_credito')
      .on(t.userId, t.creditoId)
      .where(sql`${t.deletedAt} is null`),
  ],
)

/**
 * CRÉDITOS — a moeda COMPRADA (spec economia-de-creditos + economia-legivel-e-moedas).
 *
 * A regra que separa isto de `seed_credits`: Seeds são GANHAS e o cliente pode calculá-las;
 * Créditos são comprados com dinheiro e por isso vivem SÓ aqui — "nada comprado com dinheiro
 * pode viver em localStorage". O saldo nunca é campo mutável: é `compras pagas − gastos`, do
 * mesmo jeito que o saldo de Seeds, para que reembolso seja um evento inverso e não um UPDATE.
 *
 * `provider_payment_id` é único porque é a chave de idempotência do webhook: o Asaas reentrega
 * o mesmo evento quando não recebe 200, e crédito duplicado é dinheiro de graça.
 */
export const creditPurchases = pgTable(
  'credit_purchases',
  {
    id: text('id').primaryKey(),
    ...meta,
    /** O pacote comprado ('c100' | 'c300' | 'c700' | 'passe-t1'). */
    sku: text('sku').notNull(),
    /** Quantos créditos a compra concede quando confirmar. */
    creditos: bigint('creditos', { mode: 'number' }).notNull(),
    /** Em CENTAVOS: dinheiro em ponto flutuante é como se perde um centavo por transação. */
    valorCentavos: bigint('valor_centavos', { mode: 'number' }).notNull(),
    provider: text('provider').notNull().default('asaas'),
    /** Id da cobrança no provedor. É por ele que o webhook encontra esta linha. */
    providerPaymentId: text('provider_payment_id'),
    /** 'pendente' até o webhook confirmar; 'pago' concede; 'cancelado' não concede nada. */
    status: text('status').notNull().default('pendente'),
    paidAt: bigint('paid_at', { mode: 'number' }),
  },
  (t) => [
    index('idx_credit_purchases_user').on(t.userId),
    uniqueIndex('uq_credit_purchases_payment')
      .on(t.providerPaymentId)
      .where(sql`${t.deletedAt} is null`),
  ],
)

/** O outro lado: gasto de créditos. Mesmo desenho de `seed_spends` — evento, idempotente por id. */
export const creditSpends = pgTable(
  'credit_spends',
  {
    id: text('id').primaryKey(),
    ...meta,
    /** Id gerado pelo cliente; reenvio do mesmo id pelo mesmo dono não cobra de novo. */
    spendId: text('spend_id').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    reason: text('reason').notNull(),
    ref: text('ref'),
  },
  (t) => [
    index('idx_credit_spends_spend_id').on(t.spendId),
    uniqueIndex('uq_credit_spends_user_spend')
      .on(t.userId, t.spendId)
      .where(sql`${t.deletedAt} is null`),
  ],
)

export const presencas = pgTable(
  'presencas',
  {
    id: text('id').primaryKey(),
    ...meta,
    /** Dia LOCAL do usuário (inteiro de `diaLocal`) — o fuso é o dele, não o do servidor. */
    dia: bigint('dia', { mode: 'number' }).notNull(),
  },
  (t) => [
    uniqueIndex('uq_presencas_user_dia')
      .on(t.userId, t.dia)
      .where(sql`${t.deletedAt} is null`),
  ],
)

/*
 * F1-05 / auditoria 2026-09-07: CINCO TABELAS FORAM REMOVIDAS AQUI, todas pelo mesmo motivo, e a
 * regra vale para a próxima.
 *
 * `memory_embeddings` saiu primeiro: estava em 4 migrações com 0 linhas e nenhum leitor ou
 * escritor, provisionada para uma change que não foi implementada. `analyses`, `profiles`,
 * `anki_media` e `anki_note_media` saíram pela migração 0026, com a mesma medição: 0 operações em
 * `server/`, 0 linhas no banco real.
 *
 * SCHEMA NÃO É LUGAR DE INTENÇÃO. Uma tabela vazia não é neutra: ela afirma que o produto guarda
 * aquilo (`analyses` dizia que a análise de sessão é persistida — ela vive no cliente), entra em
 * toda varredura de exclusão de conta e de tenancy, e faz quem lê o schema entender errado o
 * sistema. Quando a funcionalidade existir, a tabela volta com a change que a define — e com o
 * desenho daquele dia, não com o de dois meses antes.
 *
 * `settings.active_profile_id` continua e nunca teve FK: os perfis de IA são código
 * (`src/gateway/profiles.ts`).
 *
 * O invariante que impede a próxima: `tests/integration/schema-usado.test.ts`.
 */

export const providerCredentials = pgTable(
  'provider_credentials',
  {
    id: text('id').primaryKey(),
    ...meta,
    label: text('label'),
    kind: text('kind'), // 'anthropic' | 'openai' | 'gemini' | 'groq' | 'openrouter' | 'hf' | 'custom'
    baseUrl: text('base_url'),
    defaultModel: text('default_model'),
    secretRef: text('secret_ref').references(() => secrets.ref), // segredo write-only no server
  },
  // Lado filho da FK para `secrets` (migração 0034).
  (t) => [
    index('idx_provider_credentials_secret')
      .on(t.secretRef)
      .where(sql`${t.secretRef} is not null`),
  ],
)

/**
 * F3-04: ganhou `user_id` e `deleted_at`. Sem eles a tabela ficava FORA de toda operação por
 * titular — `backfillNullOwner` a pulava, e um segredo só era alcançável pela `secret_ref` de uma
 * credencial; se a credencial sumisse primeiro, a chave cifrada ficava órfã e inalcançável para
 * sempre. `user_id` continua ANULÁVEL (linhas legadas sem credencial dona) e não é o controle de
 * acesso — este segue sendo o escopo da credencial em `credentialsRepo.getSecret`.
 */
export const secrets = pgTable('secrets', {
  ref: text('ref').primaryKey(),
  valueEncrypted: text('value_encrypted').notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  userId: text('user_id'),
  deletedAt: bigint('deleted_at', { mode: 'number' }),
})

/**
 * Configurações por usuário. `unique(user_id)` é o BACKSTOP do provisionamento: sem ele,
 * `ensure()` (get-then-insert) duplicava linha sob concorrência e `get()` — que usa
 * `limit(1)` sem `ORDER BY` — passava a devolver qualquer uma delas (auditoria P1-4).
 */
export const settings = pgTable(
  'settings',
  {
    id: text('id').primaryKey(),
    ...meta,
    activeProfileId: text('active_profile_id'),
    targetLanguage: text('target_language'),
    ui: text('ui'), // JSON
  },
  (t) => [
    // Parcial pelo mesmo motivo do seed_spends: uma linha soft-deletada travaria o
    // ensure() do usuário para sempre (INSERT conflita, get() não acha).
    uniqueIndex('uq_settings_user')
      .on(t.userId)
      .where(sql`${t.deletedAt} is null`),
  ],
)

/**
 * SaaS Fatia 1 — CONTA de usuário (espelho do `sub` do Supabase). NÃO confundir com `profiles`
 * (perfis de IA/persona). `id` É o próprio UserId (o `sub`, ou `LOCAL_OWNER` no self-host); por isso
 * NÃO usa `...meta` (a coluna `user_id` seria redundante) — segue o enxuto de `secrets`.
 * Eixo RBAC: `role` (quem você é) ≠ plano (o que pagou, em `subscriptions`).
 */
export const users = pgTable('users', {
  id: text('id').primaryKey(), // = UserId (sub do Supabase / LOCAL_OWNER)
  createdAt: bigint('created_at', { mode: 'number' }).notNull(),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  email: text('email'),
  role: text('role').notNull().default('user'), // 'user' | 'admin' | 'support'
  status: text('status').notNull().default('active'), // 'active' | 'suspended'

  /**
   * PERFIL (migração 0008). Até aqui a conta só tinha id, e-mail, papel e status — a aplicação não
   * sabia o NOME de ninguém, e nenhuma tela mostrava quem estava logado.
   *
   * Todas nulas e sem default, e isso é a decisão: ausente significa **"não perguntamos"**, que é
   * diferente de um valor presumido. Um `locale` com default 'pt-BR' seria indistinguível de uma
   * escolha real do usuário, e o app passaria a afirmar algo que ninguém disse.
   *
   * Sem `avatar_url`: a foto é derivada das INICIAIS do nome. Upload exigiria Supabase Storage, que
   * não é usado em lugar nenhum do projeto, e não há quota de armazenamento por usuário.
   */
  displayName: text('display_name'),
  locale: text('locale'),
  bio: text('bio'),
  /** Para que a pessoa usa o app — o objetivo que o Onboarding nunca chegou a perguntar. */
  goal: text('goal'),
  /** Quando o perfil foi preenchido pela primeira vez. Epoch ms. */
  onboardedAt: bigint('onboarded_at', { mode: 'number' }),
})

/**
 * DATA DE NASCIMENTO DECLARADA (migração 0028, Fase 4 — ECA Digital e LGPD art. 14). Uma linha por
 * conta; `nascimento` em `AAAA-MM-DD`. Sem linha = "ainda não perguntamos", nunca "adulto".
 * Imutável pelo titular (índice único + INSERT … DO NOTHING): corrigir é pelo suporte, senão um
 * menor viraria adulto trocando a data. A faixa etária é DERIVADA (server/lib/idade.ts), nunca
 * guardada — ela muda com o tempo. `createdAt` é quando a pessoa declarou.
 */
export const idadesDeclaradas = pgTable(
  'idades_declaradas',
  {
    id: text('id').primaryKey(),
    ...meta,
    nascimento: text('nascimento').notNull(),
  },
  (t) => [uniqueIndex('uq_idade_user').on(t.userId)],
)

/**
 * VÍNCULO COM O RESPONSÁVEL (migração 0028). `userId` é o MENOR (o titular). Nasce como CONVITE
 * (e-mail do responsável + hash de um token de uso único com expiração) e vira VÍNCULO quando um
 * adulto logado o aceita (`usadoEm`, `responsavelUserId`). Para menores de 12, o aceite grava o
 * consentimento ESPECÍFICO: quem, quando e o texto aceito (LGPD art. 14 §1º).
 */
export const vinculosDeResponsavel = pgTable(
  'vinculos_de_responsavel',
  {
    id: text('id').primaryKey(),
    ...meta,
    emailDoResponsavel: text('email_do_responsavel').notNull(),
    /** SHA-256 do token do convite. O token em si só existe no link enviado. */
    tokenHash: text('token_hash').notNull(),
    expiraEm: bigint('expira_em', { mode: 'number' }).notNull(),
    usadoEm: bigint('usado_em', { mode: 'number' }),
    responsavelUserId: text('responsavel_user_id'),
    nomeDoResponsavel: text('nome_do_responsavel'),
    consentimentoVersao: text('consentimento_versao'),
    consentimentoTexto: text('consentimento_texto'),
    consentimentoEm: bigint('consentimento_em', { mode: 'number' }),
    revogadoEm: bigint('revogado_em', { mode: 'number' }),
  },
  (t) => [
    uniqueIndex('uq_vinculo_token').on(t.tokenHash),
    index('idx_vinculo_menor').on(t.userId, t.usadoEm),
    index('idx_vinculo_responsavel').on(t.responsavelUserId),
  ],
)

/**
 * INTERESSES do usuário (migração 0008) — tabela, e não uma coluna JSON.
 *
 * O caminho barato seria enfiar um array no blob `settings.ui`. Três razões contra: aquele blob é
 * read-modify-write NÃO atômico (duas telas gravando se sobrescrevem, defeito já documentado);
 * interesse é um conjunto que se conta e se filtra, e em SQLite isso viraria `json_each`; e a
 * tabela transforma a de-duplicação em CONSTRAINT em vez de código que alguém precisa lembrar de
 * escrever.
 *
 * `slug` vem de um vocabulário FECHADO (`@core/learning/interesses`), não de texto livre: um campo
 * aberto viraria uma lista de mil grafias da mesma coisa, inútil para agrupar ou recomendar.
 *
 * O índice único é PARCIAL (`where deleted_at is null`), o mesmo padrão de `uq_settings_user` e
 * `uq_vocab_user_norm` — senão remover e readicionar um interesse esbarraria no fantasma do antigo.
 */
export const userInterests = pgTable(
  'user_interests',
  {
    id: text('id').primaryKey(),
    ...meta,
    slug: text('slug').notNull(),
  },
  (t) => [
    uniqueIndex('uq_user_interest')
      .on(t.userId, t.slug)
      .where(sql`${t.deletedAt} is null`),
  ],
)

/**
 * SaaS Fatia 1 — ASSINATURA (o "que você pagou"), eixo SEPARADO do `role`. Fonte da verdade do plano
 * server-side (o billing escreve aqui via webhook — Fatia 6). Uma assinatura por usuário.
 *
 * MATRIZ V3 (ADR 0013): `plan` é `free | essencial | premium | aovivo | selfhost` — linha antiga com
 * `pro` é LIDA como `premium` (`normalizarPlano`) — e, desde a 0041, a assinatura diz o CICLO (mensal ou
 * anual) e o MEIO do Asaas que cobra (assinatura recorrente, parcelamento do 12x ou Pix Automático),
 * com o id do parcelamento quando é ele (C5).
 */
export const subscriptions = pgTable(
  'subscriptions',
  {
    id: text('id').primaryKey(),
    ...meta,
    plan: text('plan').notNull().default('free'), // 'free' | 'essencial' | 'premium' | 'aovivo' | 'selfhost' (PlanoDeAssinatura)
    status: text('status').notNull().default('active'), // 'trialing'|'active'|'past_due'|'canceled'
    currentPeriodEnd: bigint('current_period_end', { mode: 'number' }),
    cancelAtPeriodEnd: bigint('cancel_at_period_end', { mode: 'number' }), // 0/1
    provider: text('provider'), // 'asaas' | null (concedida pelo admin)
    providerCustomerId: text('provider_customer_id'),
    providerSubscriptionId: text('provider_subscription_id'),
    ciclo: text('ciclo').notNull().default('mensal'), // CicloDeCobranca: 'mensal' | 'anual'
    meio: text('meio'), // MeioDeCobranca: 'assinatura' | 'parcelamento' | 'pix_automatico'; null = sem cobrança
    providerInstallmentId: text('provider_installment_id'), // o parcelamento do Asaas (12x), quando é ele
    /* TROCA DE PLANO PENDENTE (migração 0050): o plano de destino e o vencimento (`AAAA-MM-DD`) da primeira
       cobrança no valor novo. `plan` continua sendo o que está PAGO; as duas nulas = sem troca pendente. */
    trocaPara: text('troca_para'),
    trocaAPartirDe: text('troca_a_partir_de'),
    /* O PLANO DA COBRANÇA REGISTRADA (planos v4, migração 0008): o plano que o fluxo do Asaas guardado nesta
       linha (`providerSubscriptionId`/`providerInstallmentId`) cobra, gravado por `/assinar` junto com o id.
       NÃO concede nada (quem concede é `plan`, pelo webhook): só desempata a parcela de valor ambíguo do 12x
       (R$ 12,49 = Plus e Premium). Nulo = linha de antes da 0008. */
    planoDaCobranca: text('plano_da_cobranca'),
    /* O INÍCIO DO PERÍODO PAGO (migração 0019, change `cota-pelo-periodo-pago`): o vencimento da cobrança que
       concedeu o período em vigor (no 12x, o da 1ª parcela), em ms. Gravado SÓ pela aplicação de um pagamento
       (`aplicarEvento`), junto com `currentPeriodEnd` — o cancelamento, o estorno e o admin mexem no fim, nunca aqui.
       É a âncora da janela da cota de quem paga (`janelaDaCota`). Nulo = sem pagamento aplicado desde a 0019. */
    periodoPagoDesde: bigint('periodo_pago_desde', { mode: 'number' }),
    /* O CICLO DA COBRANÇA REGISTRADA (migração 0019): `mensal` | `anual`, gravado por `/assinar` junto com o id e o
       `planoDaCobranca`. `ciclo` é o do período CONCEDIDO e `/assinar` numa linha existente não o toca: o mensal que
       assina o anual por boleto e paga com juros teria o valor lido contra o preço do mês. Nulo = linha de antes
       da 0019 (vale `ciclo`).*/
    cicloDaCobranca: text('ciclo_da_cobranca'),
    /* A VERSÃO DA MATRIZ (migração 0069; revisão de segurança da economia de uso): `atual` | `v5`.
       `matrizDaCobranca`: a versão vigente PARA ESTE PEDIDO no `/assinar`, gravada junto do `planoDaCobranca` — é por ela que o
       webhook lê o valor pago (nunca pela flag de agora). `matrizDoPlano`: a versão do plano CONCEDIDO, gravada pelo webhook
       quando o pagamento concede — é por ela que as cotas são lidas. Nulo = linha de antes da 0069 (vale `atual`). */
    matrizDaCobranca: text('matriz_da_cobranca'),
    matrizDoPlano: text('matriz_do_plano'),
  },
  (t) => [unique('uq_subscriptions_user').on(t.userId)],
)

/**
 * SaaS Fatia 1 — CONTADORES de uso de IA gerenciada (fair-use), por janela mensal. O enforcement
 * (bloquear+avisar no teto) entra na Fatia 1b/3; aqui só a estrutura. `unique(user_id, metric, window)`
 * torna o upsert idempotente.
 */
/**
 * E3 — EVENTOS DE BILLING recebidos por webhook. A entrega do provedor é *at-least-once* (a doc do
 * Asaas manda implementar idempotência pelo id do evento): o INSERT nesta tabela é o teste-e-marca
 * atômico — evento repetido conflita na PK e vira 200 sem efeito, nunca uma segunda promoção.
 * `userId` fica NULL quando o evento não aponta usuário (é registro de auditoria mesmo assim).
 */
/**
 * FALHAS DO BOOT — no banco, e nao na memoria do processo (auditoria de 2026-09-07, achado A34).
 *
 * `bootStatus` era um array de modulo. Em cluster, so o primario roda migracao e backfill, entao
 * uma falha ficava registrada NELE e invisivel nos workers: `/api/health` respondia `degraded` ou
 * `ok` conforme o processo que o balanceador escolhesse. Um orquestrador vendo saude alternada nao
 * consegue decidir nada — e a falha que a probe existe para denunciar (linhas com `user_id` NULL,
 * cartoes Leitner nao migrados) e exatamente uma que atravessa os processos, porque esta no dado.
 *
 * Uma linha por passo: gravar de novo atualiza, e o passo que passa a dar certo APAGA a linha. Sem
 * isso a saude ficaria degradada para sempre depois de uma falha transitoria.
 */
export const bootFalhas = pgTable('boot_falhas', {
  /** Identificador curto do passo: 'migracao-fsrs' | 'backfill-tenancy'. */
  passo: text('passo').primaryKey(),
  em: bigint('em', { mode: 'number' }).notNull(),
  /** Qual instancia registrou — hostname:pid. So para diagnostico; a saude nao depende disto. */
  instancia: text('instancia'),
})

export const billingEvents = pgTable(
  'billing_events',
  {
    /** O id do EVENTO no provedor (`evt_…` no Asaas) — a chave da idempotência. */
    id: text('id').primaryKey(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    provider: text('provider').notNull(), // 'asaas'
    event: text('event').notNull(), // 'PAYMENT_CONFIRMED' | 'PAYMENT_OVERDUE' | …
    userId: text('user_id'),
    /** Id da cobrança/assinatura no provedor, para auditoria cruzada. */
    providerRef: text('provider_ref'),
    /**
     * O QUE ACONTECEU com o evento (auditoria de 2026-09-07, achado A05). Antes, um pagamento
     * confirmado cuja assinatura divergia da registrada, ou um avulso que não casava com compra
     * nenhuma, caía num `break` e respondia 200: o Asaas não reentrega e o pagante ficava sem o
     * plano, sem trilha para reprocessar. Agora todo evento termina `aplicado` ou `nao-aplicado`
     * com `motivo`, e o payload fica guardado para um administrador reaplicar.
     */
    estado: text('estado').notNull().default('aplicado'), // 'aplicado' | 'nao-aplicado' | 'ignorado'
    motivo: text('motivo'),
    /**
     * O JSON do evento REDUZIDO aos campos que a reaplicação usa — ids, evento, valor, status e datas
     * (GAP-017 / S26-13). O corpo do Asaas traz dado pessoal do pagador (nome, CPF, cartão, link da
     * fatura), e ele ficava aqui cru e sem prazo. A lista de campos permitidos está em
     * `repositories/billingEvents.ts` (`reduzirPayload`); a migração 0047 limpou as linhas antigas.
     */
    payload: text('payload'),
  },
  (t) => [
    /* Migração 0019: os pagamentos de um titular por tipo de evento (a duplicata do estorno,
       `pagamentosConfirmadosDoUsuario`) e os eventos de uma cobrança (a reconciliação procura por `provider_ref`). */
    index('idx_billing_events_user_event').on(t.userId, t.event),
    index('idx_billing_events_provider_ref').on(t.providerRef),
  ],
)

export const usageCounters = pgTable(
  'usage_counters',
  {
    id: text('id').primaryKey(),
    ...meta,
    metric: text('metric').notNull(), // 'stt_seconds' | 'llm_tokens' | 'stt_seconds_dia' | 'llm_tokens_dia' | …
    window: text('window').notNull(), // 'YYYY-MM' (o mês) ou 'YYYY-MM-DD' (o dia local do uso justo)
    count: bigint('count', { mode: 'number' }).notNull().default(0),
  },
  (t) => [
    unique('uq_usage_user_metric_window').on(t.userId, t.metric, t.window),
    // A poda dos baldes filtra por métrica e janela, sem usuário (migração 0030).
    index('idx_usage_counters_metric_window').on(t.metric, t.window),
  ],
)

/**
 * MOTOR ANKI — ACERVO (`openspec/changes/motor-anki-acervo`).
 *
 * Decisão 1 do design: acervo PRÓPRIO, não uma quinta `FonteId`. `vocab_cards` não muda uma
 * vírgula — o vínculo mora em `anki_notes.projected_card_id`, e se a projeção inteira for
 * revertida o app continua de pé. As três tabelas abaixo são ADITIVAS: nenhuma tabela existente
 * é alterada por esta migração.
 *
 * Política de rollback (Decisão 7): o repositório não tem rollback automático (zero `down`
 * existentes). Para tabela nova, reverter é seguro — `down.sql` manual em
 * `openspec/changes/motor-anki-acervo/down.sql` faz só `DROP TABLE`, antes de haver adoção.
 */

/** Um baralho `.apkg` importado. `arquivoOrigem` + `nome` é a chave de idempotência de reimport. */
export const ankiDecks = pgTable(
  'anki_decks',
  {
    id: text('id').primaryKey(),
    ...meta,
    /** Nome exibido no app — pode ser editado pelo usuário. */
    nome: text('nome').notNull(),
    /** Nome do baralho tal como veio de dentro do `.apkg` (auditoria/diagnóstico). */
    nomeNoArquivo: text('nome_no_arquivo'),
    /** Nome do arquivo `.apkg` enviado. Junto com `nome` forma a chave de `criarOuAcharDeck`. */
    arquivoOrigem: text('arquivo_origem').notNull(),
    /** 'ativo' | 'desativado'. Desativado não deleta — as notas viram 'arquivada'. */
    estado: text('estado').notNull().default('ativo'),
    idiomaOrigem: text('idioma_origem'),
    idiomaAlvo: text('idioma_alvo'),
  },
  (t) => [index('idx_anki_decks_user').on(t.userId, t.deletedAt)],
)

/**
 * Uma nota Anki — o registro CANÔNICO, sobrevive independente de virar cartão jogável ou não.
 *
 * `guid` é o identificador estável do Anki (sobrevive a reexport); o par `(deck_id, guid)` é
 * ÚNICO e é a chave do upsert de `gravarNotas` — reimportar o mesmo baralho não duplica.
 *
 * `campos_brutos` guarda TODOS os campos da nota como JSON (`{nome: valor}`), íntegros, mesmo os
 * que o app não usa hoje — é o que permite a Decisão 4 (fusão de duas notas no mesmo cartão) não
 * perder nada: a nota original continua inspecionável.
 */
export const ankiNotes = pgTable(
  'anki_notes',
  {
    id: text('id').primaryKey(),
    ...meta,
    deckId: text('deck_id')
      .notNull()
      .references(() => ankiDecks.id),
    /** Id estável do Anki — sobrevive a reexport do mesmo baralho. */
    guid: text('guid').notNull(),
    /** Nome do notetype no Anki ('Basic', 'Cloze', …) — diagnóstico do mapeamento de campos. */
    notetype: text('notetype'),
    /** Hash da ESTRUTURA de campos (nomes+ordem) — detecta notetype que mudou de forma entre imports. */
    estruturaHash: text('estrutura_hash'),
    /** JSON `{nomeDoCampo: valor}` — todos os campos, íntegros. Ver comentário da tabela. */
    camposBrutos: text('campos_brutos'),
    /** Campos mapeados para o jogo (podem ser derivados de `campos_brutos` por heurística/config). */
    frente: text('frente'),
    verso: text('verso'),
    exemplo: text('exemplo'),
    tags: text('tags'),
    /** 'arquivada' (fora da fila) | 'ativa' (projetada em vocab_cards) | 'ausente_no_arquivo'. */
    estado: text('estado').notNull().default('arquivada'),
    /** FK anulável: só existe enquanto a nota está projetada como cartão jogável. */
    projectedCardId: text('projected_card_id').references(() => vocabCards.id),
    /** 'desativacao' | 'manual' | null — decide se um reimport REATIVA o cartão soft-deletado ou
     *  cria um novo (Decisão 4: a aresta perigosa do índice parcial). */
    motivoDaBaixa: text('motivo_da_baixa'),
    /** Por que a nota não é jogável (lixo detectado por `avaliarCartao`), quando aplicável. */
    motivoDescarte: text('motivo_descarte'),
    importId: text('import_id'),
  },
  (t) => [
    index('idx_anki_notes_user_deck').on(t.userId, t.deckId),
    uniqueIndex('uq_anki_notes_deck_guid').on(t.deckId, t.guid),
    index('idx_anki_notes_deck_estado').on(t.deckId, t.estado),
    // Lado filho da FK para `vocab_cards` (migração 0034): apagar um cartão varria o acervo Anki inteiro.
    index('idx_anki_notes_projected_card')
      .on(t.projectedCardId)
      .where(sql`${t.projectedCardId} is not null`),
  ],
)

/**
 * LEDGER de importação (Decisão 5): não há scheduler no servidor, então "job" é uma sequência de
 * requisições pequenas dirigidas pelo cliente, e o progresso precisa ser consultável entre elas.
 * `porMotivo` é JSON com a contagem de descarte por `motivoDescarte`, para a tela explicar o total.
 */
export const ankiImports = pgTable(
  'anki_imports',
  {
    id: text('id').primaryKey(),
    ...meta,
    deckId: text('deck_id')
      .notNull()
      .references(() => ankiDecks.id),
    arquivo: text('arquivo'),
    bytes: bigint('bytes', { mode: 'number' }),
    hashDoArquivo: text('hash_do_arquivo'),
    /** 'lendo' | 'gravando' | 'concluido' | 'parcial' | 'falhou'. */
    estado: text('estado').notNull().default('lendo'),
    notasLidas: bigint('notas_lidas', { mode: 'number' }).notNull().default(0),
    notasNovas: bigint('notas_novas', { mode: 'number' }).notNull().default(0),
    notasAtualizadas: bigint('notas_atualizadas', { mode: 'number' }).notNull().default(0),
    notasDescartadas: bigint('notas_descartadas', { mode: 'number' }).notNull().default(0),
    /** JSON `{motivo: contagem}`. */
    porMotivo: text('por_motivo'),
    erro: text('erro'),
  },
  (t) => [
    index('idx_anki_imports_user_deck').on(t.userId, t.deckId),
    // Lado filho da FK para `anki_decks` (migração 0034).
    index('idx_anki_imports_deck').on(t.deckId),
  ],
)

/*
 * MOTOR ANKI — MÍDIA: `anki_media` e `anki_note_media` foram REMOVIDAS pela migração 0026.
 *
 * Elas descreviam um desenho cuidadoso (dedupe por usuário e não global, por decisão jurídica
 * registrada em `motor-anki-midia/design.md`; referência anulável para "citado mas ainda não
 * enviado") de uma entrega que não aconteceu: a change está 9/23, a negociação de upload nunca
 * foi escrita, e `server/lib/ankiMidia.ts` — 165 linhas com o storage e a detecção por magic
 * bytes — não tinha um único importador, nem em teste.
 *
 * O que existe e continua: `lerApkg`/`extrairMidia` LEEM a mídia de dentro do pacote e o
 * importador deliberadamente não a grava (`server/routes/import.ts` diz isso em comentário).
 *
 * As decisões não se perdem — elas estão na change, que continua aberta. O que sai é o andaime no
 * banco, porque tabela vazia afirma que o produto guarda algo que ele não guarda. Quando a mídia
 * for entregue, as tabelas voltam com o desenho daquele dia.
 */

/**
 * RANKING GLOBAL — o placar público dos minijogos.
 *
 * ELA VEIO DO CLOUDFLARE D1 (07/09), quando a edição leve foi encerrada. O ranking era servido por
 * uma Pages Function contra um banco D1 separado, e essa era a única funcionalidade que só existia
 * na versão hospedada no Pages — que nunca chegou a ser publicada (o workflow de deploy nunca foi
 * armado). Encerrar a edição leve sem trazer o ranking teria apagado uma tela que o app já mostra.
 *
 * SEM `...meta`, e é deliberado: esta tabela NÃO TEM DONO. O placar é público e anônimo por
 * desenho — sai o apelido que a pessoa escolheu, os pontos e o combo, e nada mais. Ela não entra
 * em `TABELAS_DO_TITULAR` porque não há titular: não existe coluna que ligue uma linha a uma
 * conta, e `conferirCobertura()` só cobra as tabelas que têm `user_id`.
 *
 * `ipHash` E NÃO O IP. A versão D1 guardava o endereço em claro para a trava de um envio por
 * minuto. Um identificador de rede, guardado sem prazo e sem caminho de exclusão, é dado pessoal
 * atrás de uma tabela que se apresenta como anônima. O hash (do IP com a chave do servidor)
 * serve exatamente à mesma trava — comparar dois envios do mesmo lugar em 60 segundos — sem
 * guardar de quem eles são.
 */
export const rank = pgTable(
  'rank',
  {
    id: text('id').primaryKey(),
    criadoEm: bigint('criado_em', { mode: 'number' }).notNull(),
    jogo: text('jogo').notNull(),
    apelido: text('apelido').notNull(),
    pontos: bigint('pontos', { mode: 'number' }).notNull(),
    /* `DEFAULT 0` está no banco desde a 0027 e faltava aqui: o teste de schema-contra-banco
       (`tests/integration/schema-igual-ao-banco.test.ts`) pegou a divergência, que faria o
       `drizzle-kit generate` propor recriar a tabela `rank` inteira. */
    combo: bigint('combo', { mode: 'number' }).notNull().default(0),
    /** SHA-256 de (ip + SECRET_KEY), truncado. Só existe para a trava de flood. */
    ipHash: text('ip_hash'),
  },
  (t) => [
    // A leitura é sempre "o topo de UM jogo": índice pela chave da ordenação.
    index('idx_rank_jogo_pontos').on(t.jogo, t.pontos),
    // Uma linha por (jogo, apelido): o placar é de RECORDES, não de tentativas.
    uniqueIndex('uq_rank_jogo_apelido').on(t.jogo, t.apelido),
    index('idx_rank_ip').on(t.ipHash, t.criadoEm),
  ],
)

/**
 * GASTO DE IA DO MÊS — o orçamento global da nuvem (Fase 2 do lançamento; migração 0029).
 *
 * Uma linha por PERÍODO — `AAAA-MM` (mês) e, desde a Fase 5 de prontidão, também `AAAA-MM-DD` (dia
 * UTC, para o teto diário) na mesma coluna `mes`; sem `user_id`: é conta do serviço, não dado de titular. Microdólares inteiros
 * porque a soma de milhares de custos minúsculos em ponto flutuante acumula erro, e o gatilho de
 * 100% é uma comparação exata. Quem lê e escreve: `server/db/repositories/gastoDeIa.ts`.
 */
export const gastoDeIa = pgTable('gasto_de_ia', {
  mes: text('mes').primaryKey(),
  microUsd: bigint('micro_usd', { mode: 'number' }).notNull().default(0),
  chamadas: bigint('chamadas', { mode: 'number' }).notNull().default(0),
  alerta80Em: bigint('alerta_80_em', { mode: 'number' }),
  esgotadoEm: bigint('esgotado_em', { mode: 'number' }),
  atualizadoEm: bigint('atualizado_em', { mode: 'number' }).notNull(),
})

/**
 * O GASTO DE IA POR NÍVEL E POR VOZ (openspec `economia-de-uso`, tarefa 1.2; migração PG 0061). Conta do serviço, como
 * `gasto_de_ia`: uma linha por (dia UTC, categoria), sem `user_id`. `categoria` é um nível da tradução (`rapida`, `nuance`,
 * `polimento`), `voz` ou `stt`; `unidades` é tokens (níveis), caracteres (voz) ou segundos faturados (STT). Só escreve com a flag
 * `medicao_de_uso` ligada. Quem lê e escreve: `server/db/repositories/medicaoDeUso.ts`.
 */
export const gastoDeIaPorNivel = pgTable(
  'gasto_de_ia_por_nivel',
  {
    dia: text('dia').notNull(),
    categoria: text('categoria').notNull(),
    microUsd: bigint('micro_usd', { mode: 'number' }).notNull().default(0),
    chamadas: bigint('chamadas', { mode: 'number' }).notNull().default(0),
    unidades: bigint('unidades', { mode: 'number' }).notNull().default(0),
    atualizadoEm: bigint('atualizado_em', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.dia, t.categoria] })],
)

/**
 * A MEDIÇÃO DE USO DA FASE 0 (openspec `economia-de-uso`, tarefa 1.1; migração PG 0061): (dia, dimensão, valor) → quantas
 * PESSOAS-DIA caíram ali. Sem `user_id` e sem texto livre: o relato de cada pessoa é somado na hora e some (fica fora de
 * `TABELAS_DO_TITULAR`, como `gasto_de_ia`). Sem horário de escrita, de propósito. A leitura publica só blocos de 28 dias, suprimidos e
 * arredondados (`src/core/economia/medicaoDeUso.ts`).
 */
export const medicaoDeUsoDiaria = pgTable(
  'medicao_de_uso_diaria',
  {
    dia: text('dia').notNull(),
    dimensao: text('dimensao').notNull(),
    valor: text('valor').notNull(),
    pessoas: bigint('pessoas', { mode: 'number' }).notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.dia, t.dimensao, t.valor] })],
)

/**
 * FEATURE FLAGS E CONFIGURAÇÃO REMOTA (Fase 6b; migração 0031) — `docs/flags.md`.
 *
 * Configuração do SERVIÇO, sem `user_id`: fica fora de `TABELAS_DO_TITULAR` como `rank` e
 * `gasto_de_ia`. `regras` e `payload` são JSON em TEXT; a forma das regras é a de
 * `src/core/flags.ts`. `atualizado_por` é o id do admin que escreveu (ou `cli`/`semente`). Quem lê
 * e escreve: `server/db/repositories/flags.ts`; a política (cache, validação) mora em
 * `server/lib/flags.ts`.
 */
export const flags = pgTable('flags', {
  chave: text('chave').primaryKey(),
  descricao: text('descricao').notNull().default(''),
  habilitada: boolean('habilitada').notNull().default(false),
  regras: text('regras').notNull().default('{}'),
  payload: text('payload'),
  atualizadoEm: bigint('atualizado_em', { mode: 'number' }).notNull(),
  atualizadoPor: text('atualizado_por'),
})

/**
 * CONVIDADOS COM NUVEM (Fase 7 — modo convidado; migração 0033). `openspec/audits/2026-09-25-prontidao/fase7-convidado.md`.
 *
 * Uma linha por usuário ANÔNIMO do Supabase (`is_anonymous`) que chegou a usar a IA de nuvem. O
 * convidado sem nuvem nunca aparece aqui: o app dele é 100% local.
 *
 * Serve a três coisas: (1) o LIMITE DE CRIAÇÃO por IP — conta quantos ids anônimos distintos
 * estrearam na nuvem pelo mesmo IP no dia; (2) a EXPIRAÇÃO — `visto_em` diz quem está inativo há 30
 * dias, e a limpeza diária apaga os contadores e o usuário anônimo; (3) rastreio da conversão.
 *
 * `ip_hash` é PSEUDÔNIMO: HMAC do IP com a chave do servidor e o DIA — não dá para voltar ao IP, e o
 * mesmo IP em dias diferentes não se liga. `user_id` é o id do titular (anônimo): a linha entra em
 * `TABELAS_DO_TITULAR` e sai com a exclusão da conta.
 */
/**
 * O ESTADO DA CONTA QUE SÓ O SERVIDOR ESCREVE (revisão de 27/09 das recompensas v2, migração 0037).
 *
 * `fuso` / `fuso_desde`: o fuso IANA do usuário, gravado no primeiro uso e trocado no máximo uma vez
 * a cada 24 h (`decidirFuso`, `src/core/learning/economia.ts`) — é o dia da meta, das missões, da
 * ofensiva e do teto do baú. `aviso_reembolso_em`: quando o aviso do corte do catálogo foi entregue,
 * uma vez por CONTA.
 *
 * Tabela própria, e não colunas em `settings`, por dois motivos: `PUT /api/settings` é do cliente e
 * isto não pode ser; e a migration fica `CREATE TABLE IF NOT EXISTS` — reaplicável, como toda
 * migration desde a 0030 (`tests/integration/migracoes-sobre-estado-atual`). Uma linha por usuário;
 * entra em `TABELAS_DO_TITULAR`.
 */
export const estadoDaConta = pgTable('estado_da_conta', {
  userId: text('user_id').primaryKey(),
  fuso: text('fuso'),
  fusoDesde: bigint('fuso_desde', { mode: 'number' }),
  avisoReembolsoEm: bigint('aviso_reembolso_em', { mode: 'number' }),
  /**
   * A PERMISSÃO DE GASTAR CRÉDITOS DE USO quando a franquia da nuvem acaba (economia-de-uso, 2.8; migração 0064). `null` = nunca
   * perguntada; 1 = permitiu; 0 = recusou. Só o servidor decide o que ela vale; pedida UMA vez e mudável em Ajustes.
   */
  permiteCreditosDeUso: bigint('permite_creditos_de_uso', { mode: 'number' }),
  atualizadoEm: bigint('atualizado_em', { mode: 'number' }).notNull(),
})

/**
 * O RAZÃO DOS GANHOS DE AO VIVO POR ESTUDO (economia-de-uso, 2.7; migração 0064). Um evento por ganho (`ganho_id` estável:
 * `meta:<dia>`, `rodada:<roundId>`, `revisoes:<dia>:<k>`), idempotente por conta: o reenvio não credita de novo. O saldo do dia
 * é a soma dos eventos do `dia` (no fuso gravado da conta), nunca um campo mutável. É dado do titular (`user_id`). Só RESULTADO
 * entra aqui: nenhuma coluna guarda duração, tempo de tela ou presença (Decreto 12.880/2026, art. 9º).
 */
export const ganhosDeMinutos = pgTable(
  'ganhos_de_minutos',
  {
    id: text('id').primaryKey(),
    ...meta,
    ganhoId: text('ganho_id').notNull(),
    dia: text('dia').notNull(),
    tipo: text('tipo').notNull(),
    minutos: bigint('minutos', { mode: 'number' }).notNull(),
  },
  (t) => [
    uniqueIndex('uq_ganhos_de_minutos_user_ganho')
      .on(t.userId, t.ganhoId)
      .where(sql`${t.deletedAt} is null`),
    index('idx_ganhos_de_minutos_user_dia').on(t.userId, t.dia),
  ],
)

/**
 * OS PEDIDOS DE CRÉDITOS DE USO (economia-de-uso, fase 3; migração 0070). Um pedido por cobrança avulsa do Asaas (Pix ou cartão):
 * nasce `pendente` e só o webhook confirmado o passa a `pago` (e lança a compra no razão). Identificado pelo id do pagamento, nunca
 * pelo valor (R$ 14,90 e R$ 29,90 coincidem com mensalidades). Sem CPF nem dado de cartão: isso fica no provedor.
 */
export const usoCreditosPedidos = pgTable(
  'uso_creditos_pedidos',
  {
    id: text('id').primaryKey(),
    ...meta,
    sku: text('sku').notNull(),
    creditos: bigint('creditos', { mode: 'number' }).notNull(),
    valorCentavos: bigint('valor_centavos', { mode: 'number' }).notNull(),
    /** 'pix' | 'cartao' | 'indefinida' (o pagador escolhe no link do Asaas). */
    forma: text('forma').notNull().default('indefinida'),
    providerPaymentId: text('provider_payment_id').notNull(),
    /** 'pendente' | 'pago' | 'estornado' | 'cancelado'. */
    status: text('status').notNull().default('pendente'),
    paidAt: bigint('paid_at', { mode: 'number' }),
  },
  (t) => [
    uniqueIndex('uq_uso_creditos_pedidos_payment')
      .on(t.providerPaymentId)
      .where(sql`${t.deletedAt} is null`),
    index('idx_uso_creditos_pedidos_user').on(t.userId),
  ],
)

/**
 * O RAZÃO DOS CRÉDITOS DE USO (economia-de-uso, D7; migração 0070): eventos, nunca saldo mutável. `creditos` tem sinal (compra e
 * mesada somam; débito e estorno subtraem; devolução por falha soma de volta). `origem` separa o comprado (que tem estorno) da
 * mesada do Plus (que é a última a ser gasta). `chave` é a idempotência por conta. `segundos` e `nivel` só existem nos débitos de
 * nuvem (a conta do custo por crédito); nenhuma coluna guarda presença nem tempo de tela.
 */
export const usoCreditosEventos = pgTable(
  'uso_creditos_eventos',
  {
    id: text('id').primaryKey(),
    ...meta,
    /** 'compra' | 'mesada' | 'debito' | 'devolucao' | 'estorno'. */
    tipo: text('tipo').notNull(),
    /** 'comprado' | 'mesada'. */
    origem: text('origem').notNull(),
    creditos: bigint('creditos', { mode: 'number' }).notNull(),
    chave: text('chave').notNull(),
    pedidoId: text('pedido_id'),
    nivel: text('nivel'),
    segundos: bigint('segundos', { mode: 'number' }),
  },
  (t) => [
    uniqueIndex('uq_uso_creditos_eventos_user_chave')
      .on(t.userId, t.chave)
      .where(sql`${t.deletedAt} is null`),
    index('idx_uso_creditos_eventos_user').on(t.userId, t.createdAt),
  ],
)

export const convidados = pgTable(
  'convidados',
  {
    userId: text('user_id').primaryKey(),
    ipHash: text('ip_hash').notNull(),
    criadoEm: bigint('criado_em', { mode: 'number' }).notNull(),
    vistoEm: bigint('visto_em', { mode: 'number' }).notNull(),
  },
  (t) => [index('idx_convidados_ip_criado').on(t.ipHash, t.criadoEm), index('idx_convidados_visto').on(t.vistoEm)],
)

/**
 * CACHE DE TRADUÇÃO PERSISTENTE — o nível 2 (L2) de `server/ai/cacheDeTraducao.ts` (migração 0038;
 * auditoria de eficiência da IA de 28/09). O L1 em memória perde tudo num deploy; este guarda a frase
 * CURTA que se repete ("thank you", "let's go") por 30 dias, para ninguém pagar por ela de novo.
 *
 * NÃO É DADO DO TITULAR, e é por construção: não há `user_id`, IP nem nada que diga QUEM pediu, e a
 * frase de origem não é guardada — só o hash dela (`chave`). A tradução fica em claro (é o que se
 * serve), e por isso só entra frase de até 12 palavras (fala: até 4) sem cara de dado pessoal
 * (`podePersistir`). Fica fora de `TABELAS_DO_TITULAR` de propósito: uma linha é compartilhada por
 * todos que dizem a mesma frase curta, não pertence a ninguém — apagar a conta não tem o que apagar
 * aqui, e a exportação não teria como atribuir uma linha a alguém.
 */
export const cacheDeTraducaoPersistente = pgTable(
  'cache_de_traducao',
  {
    /** SHA-256 da frase normalizada + par + natureza + modelo + versão do prompt (`chaveDeTraducao`). */
    chave: text('chave').primaryKey(),
    /** Código do idioma de origem ('' = detectado pelo modelo) — o idioma, nunca o texto. */
    origem: text('origem').notNull(),
    destino: text('destino').notNull(),
    /** O modelo que REALMENTE traduziu (procedência); o planejado já está na chave. */
    modelo: text('modelo').notNull(),
    versaoPrompt: text('versao_prompt').notNull(),
    traducao: text('traducao').notNull(),
    criadoEm: bigint('criado_em', { mode: 'number' }).notNull(),
    usadoEm: bigint('usado_em', { mode: 'number' }).notNull(),
    acertos: bigint('acertos', { mode: 'number' }).notNull().default(0),
  },
  (t) => [index('idx_cache_de_traducao_criado').on(t.criadoEm), index('idx_cache_de_traducao_usado').on(t.usadoEm)],
)

/**
 * O GLOSSÁRIO PESSOAL DA TRADUÇÃO NUANCE (D3 da Fase D, migração 0042) — `server/ai/glossario.ts`.
 *
 * "Sempre traduzir assim": a pessoa fixa a tradução de uma palavra salva (a folha da palavra) ou de
 * uma frase (a escolha entre as "Outras formas"), e o servidor injeta no prompt as entradas que
 * aparecem no texto — no máximo 12 por pedido, como DADO delimitado. Até 500 por pessoa.
 *
 * `origem`/`destino` são o IDIOMA base (`en`, `pt`), sem a variante: o termo inglês que a pessoa
 * fixou em português vale para pt-BR e pt-PT. `termo_norm` (NFC, minúsculas, espaços colapsados) é a
 * chave do UNIQUE — "Deadline" e "deadline" são a mesma entrada. É dado do titular: entra em
 * `TABELAS_DO_TITULAR` (exportação e exclusão), e o resultado de uma tradução com glossário NUNCA
 * vai para o cache compartilhado (`cache_de_traducao`), que é de todos.
 */
export const glossario = pgTable(
  'glossario',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    origem: text('origem').notNull(),
    destino: text('destino').notNull(),
    termo: text('termo').notNull(),
    termoNorm: text('termo_norm').notNull(),
    traducao: text('traducao').notNull(),
    criadoEm: bigint('criado_em', { mode: 'number' }).notNull(),
    atualizadoEm: bigint('atualizado_em', { mode: 'number' }).notNull(),
  },
  (t) => [uniqueIndex('uq_glossario_termo').on(t.userId, t.origem, t.destino, t.termoNorm)],
)

/**
 * O TESTE DE 3 DIAS DO PREMIUM (C6 da change `planos-v2`, migração 0043). Uma linha por conta que
 * testou: quando começou e quando termina. Enquanto `termina_em` estiver no futuro, o servidor
 * concede o Premium nos entitlements (`resolverPlano`), mas a admissão da nuvem trata a conta como
 * GRÁTIS (`planoDeAdmissao(..., teste = true)`) — quem ainda não paga não disputa a capacidade de quem
 * paga.
 *
 * NÃO É `subscriptions` e NÃO REUSA `trialing`: `trialing` continua querendo dizer "checkout
 * iniciado, não pago" (GAP-001), e misturar os dois faria um checkout abandonado virar teste (ou o
 * teste virar "assinatura" na tela). Sem cartão, sem cobrança, sem renovação: nada aqui fala com o
 * Asaas. É DADO DO TITULAR (`user_id`): sai com a exclusão da conta e entra na exportação.
 */
export const testesPremium = pgTable('testes_premium', {
  userId: text('user_id').primaryKey(),
  iniciadoEm: bigint('iniciado_em', { mode: 'number' }).notNull(),
  terminaEm: bigint('termina_em', { mode: 'number' }).notNull(),
  /* O PLANO DO TESTE (planos v4, migração 0008): `planoDoTeste(flag)` avaliado no INÍCIO e gravado — quem
     começou no Premium segue nele até o fim, mesmo com a v4 ligada depois. Nulo = teste de antes da 0008
     (Premium). */
  plano: text('plano'),
  /* A VERSÃO DA MATRIZ do plano do teste (migração 0069), gravada no início com o plano. Nulo = `atual`. */
  matriz: text('matriz'),
})

/**
 * A MARCA DO TESTE (C6, migração 0043) — o que impede apagar a conta e criar outra para ganhar mais
 * 3 dias. `marca` é o HMAC-SHA256 do e-mail NORMALIZADO com a chave de hash do servidor
 * (`obterChaveDeHash()`, `server/lib/testePremium.ts`): não guarda o e-mail, não volta a ele sem o
 * segredo, e NÃO tem `user_id` — por isso sobrevive à exclusão da conta, que é exatamente o objetivo.
 *
 * É dado PSEUDONIMIZADO (LGPD art. 13 §4º: continua dado pessoal para quem tem a chave), tratado por
 * legítimo interesse (prevenir o abuso do benefício gratuito) e guardado por 730 dias, com poda
 * diária (`podarMarcasDeTeste`). Fica fora de `TABELAS_DO_TITULAR` de propósito — documentado em
 * `docs/lgpd/ropa.csv` (T12) e em `public/privacidade.html`.
 */
export const marcasDeTeste = pgTable(
  'marcas_de_teste',
  {
    marca: text('marca').primaryKey(),
    criadoEm: bigint('criado_em', { mode: 'number' }).notNull(),
  },
  (t) => [index('idx_marcas_de_teste_criado').on(t.criadoEm)],
)

/*
 * CONTABILIDADE INTERNA (não é dado do titular a exportar): tabelas que nasceram só em migração SQL
 * (0032 e 0053 do SQLite) e agora são declaradas aqui para o drizzle-kit gerar o baseline Postgres.
 * Os gatilhos que as mantêm vivem à mão em `migrations-pg/0001_triggers_e_flags.sql`.
 */

/** Contadores por usuário que dizem se o vocabulário/atividade mudou (mantidos por gatilhos `versao_*`). */
export const versoesDeDados = pgTable('versoes_de_dados', {
  userId: text('user_id').primaryKey(),
  vocab: bigint('vocab', { mode: 'number' }).notNull().default(0),
  atividade: bigint('atividade', { mode: 'number' }).notNull().default(0),
  /**
   * A versão do CONJUNTO de palavras vistas (etiquetas de palavras, migração PG 0012): o ETag de
   * `GET /api/vocab/vistas`. Não é gatilho: sobe em `palavrasVistasRepo` só quando nasce ou some uma linha
   * do índice (ou numa reconstrução) — somar ocorrência numa palavra já vista não invalida a lista.
   */
  palavras: bigint('palavras', { mode: 'number' }).notNull().default(0),
})

/** Uma linha por (usuário, idioma, dia local): agregados derivados de review_logs e exercise_results. */
export const agregadosDiarios = pgTable(
  'agregados_diarios',
  {
    userId: text('user_id').notNull(),
    idioma: text('idioma').notNull().default(''),
    dia: bigint('dia', { mode: 'number' }).notNull(),
    revisoes: bigint('revisoes', { mode: 'number' }).notNull().default(0),
    acertos: bigint('acertos', { mode: 'number' }).notNull().default(0),
    revisoesVivas: bigint('revisoes_vivas', { mode: 'number' }).notNull().default(0),
    nota1: bigint('nota1', { mode: 'number' }).notNull().default(0),
    nota2: bigint('nota2', { mode: 'number' }).notNull().default(0),
    nota3: bigint('nota3', { mode: 'number' }).notNull().default(0),
    nota4: bigint('nota4', { mode: 'number' }).notNull().default(0),
    novas: bigint('novas', { mode: 'number' }).notNull().default(0),
    tempoRevisaoMs: bigint('tempo_revisao_ms', { mode: 'number' }).notNull().default(0),
    comPrevisao: bigint('com_previsao', { mode: 'number' }).notNull().default(0),
    somaPrevista: doublePrecision('soma_prevista').notNull().default(0),
    lembradasComPrevisao: bigint('lembradas_com_previsao', { mode: 'number' }).notNull().default(0),
    itensDeJogo: bigint('itens_de_jogo', { mode: 'number' }).notNull().default(0),
    itensCertos: bigint('itens_certos', { mode: 'number' }).notNull().default(0),
    itensDrill: bigint('itens_drill', { mode: 'number' }).notNull().default(0),
    itensDrillCertos: bigint('itens_drill_certos', { mode: 'number' }).notNull().default(0),
    tempoJogoMs: bigint('tempo_jogo_ms', { mode: 'number' }).notNull().default(0),
    rodadas: bigint('rodadas', { mode: 'number' }).notNull().default(0),
    revisoesPurgadas: bigint('revisoes_purgadas', { mode: 'number' }).notNull().default(0),
    acertosPurgados: bigint('acertos_purgados', { mode: 'number' }).notNull().default(0),
    atualizadoEm: bigint('atualizado_em', { mode: 'number' }).notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.idioma, t.dia] })],
)

/** Uma linha por usuário: fuso dos dias contados e marcas que dizem se os agregados acompanham o bruto. */
export const estadoDosAgregados = pgTable('estado_dos_agregados', {
  userId: text('user_id').primaryKey(),
  fuso: text('fuso').notNull(),
  marcaBruto: bigint('marca_bruto', { mode: 'number' }).notNull().default(0),
  marcaVista: bigint('marca_vista', { mode: 'number' }).notNull().default(0),
  reconstruidoEm: bigint('reconstruido_em', { mode: 'number' }).notNull().default(0),
})

/** Uma linha por (usuário, cartão, jogo): acertos, erros e o último resultado. */
export const estadoPorItem = pgTable(
  'estado_por_item',
  {
    userId: text('user_id').notNull(),
    cardId: text('card_id').notNull(),
    jogo: text('jogo').notNull(),
    acertos: bigint('acertos', { mode: 'number' }).notNull().default(0),
    erros: bigint('erros', { mode: 'number' }).notNull().default(0),
    ultimoResultado: bigint('ultimo_resultado', { mode: 'number' }),
    ultimoEm: bigint('ultimo_em', { mode: 'number' }).notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.cardId, t.jogo] })],
)

/**
 * Travas de linha por transação (`travarUsuario`/`travarGlobal` em `db.ts`): uma linha por chave, `u:<userId>`
 * ou `g:<nome>`, travada pelo `INSERT … ON CONFLICT DO UPDATE` até o fim da transação. Substitui o
 * advisory lock (trava consultiva), que o Hyperdrive (pool por transação) não suporta. Sem dado além da chave; a
 * limpeza diária poda as `u:` de quem não existe mais em `users`.
 */
export const travas = pgTable('travas', {
  chave: text('chave').primaryKey(),
  criadoEm: bigint('criado_em', { mode: 'number' }).notNull(),
})

/**
 * Contadores da ADMISSÃO DE IA (`server/ai/admissao.ts`, ADR 0007 revisto na Fase 2): o estado que era da
 * memória do processo, compartilhado entre instâncias (isolates do Worker, réplicas). Uma linha por chave e
 * janela, reservada numa instrução só (`admissaoDeIaRepo.reservar`):
 *
 *  - `bucket:<provedor>:<modelo>:<tipo>` (pedidos) e `tokens:<provedor>:<modelo>:<tipo>` (tokens), na janela
 *    `min` (token bucket do minuto: `usado` no instante `atualizado_em`, reabastecido preguiçosamente por quem
 *    reserva) ou do dia UTC (`YYYY-MM-DD`, janela fixa): `usado` é o que foi reservado nela;
 *  - `bucket:…` na janela `bloqueio`: `bloqueado_ate` é o fim do `Retry-After` do 429 do provedor;
 *  - `voo:<userId>:<tipo>` na janela `total`: `em_voo` são as chamadas do usuário em andamento.
 *
 * Sem `user_id`: a vaga em voo leva o id na chave e sai na exclusão de conta. A limpeza diária poda o que não
 * foi tocado há 2 dias.
 */
export const admissaoDeIa = pgTable(
  'admissao_de_ia',
  {
    chave: text('chave').notNull(),
    janela: text('janela').notNull(),
    /* Fracionário: o balde do minuto escorre continuamente (limite / 60.000 por ms). */
    usado: doublePrecision('usado').notNull().default(0),
    emVoo: bigint('em_voo', { mode: 'number' }).notNull().default(0),
    bloqueadoAte: bigint('bloqueado_ate', { mode: 'number' }).notNull().default(0),
    atualizadoEm: bigint('atualizado_em', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.chave, t.janela] })],
)

/**
 * AS EXIBIÇÕES DO ANÚNCIO PREMIADO (spec `anuncios-no-gratis`; `server/routes/anuncios.ts`). Na web não há
 * verificação servidor a servidor da rede de anúncios: a recompensa é um aperto de mão em dois passos. `iniciar`
 * cria a linha com um `exibicao_id` aleatório; `concluir` credita só se a linha é desta conta, ainda não foi
 * concluída e foi iniciada há menos de 10 minutos — e grava `concluido_em` e `dia` (o dia UTC da CONCLUSÃO,
 * nulo enquanto pendente). Os tetos do dia (`LIMITE_DE_PREMIADOS_POR_DIA`, `TETO_GLOBAL_DE_PREMIADOS_POR_DIA`)
 * contam as linhas concluídas por `dia`; o bônus de nuvem do mês (`nuvem-30`) também sai daqui, e por isso
 * creditar a nuvem e marcar a conclusão são a MESMA escrita.
 *
 * DADO DO TITULAR (`user_id`): sai com a exclusão da conta e entra na exportação. A limpeza diária poda as
 * pendentes de mais de um dia e as concluídas antes do mês anterior.
 */
export const anunciosPremiados = pgTable(
  'anuncios_premiados',
  {
    userId: text('user_id').notNull(),
    /** 32 hex aleatórios, gerados pelo servidor no `iniciar`. */
    exibicaoId: text('exibicao_id').notNull(),
    /** O espaço premiado (`fim-premiado`, `loja-seeds`, `nuvem-30`, `tema-24h`, `ajuda-premiada`). */
    espaco: text('espaco').notNull(),
    /** `AAAA-MM-DD` UTC da conclusão; nulo enquanto pendente. */
    dia: text('dia'),
    iniciadoEm: bigint('iniciado_em', { mode: 'number' }).notNull(),
    concluidoEm: bigint('concluido_em', { mode: 'number' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.exibicaoId] }), index('idx_anuncios_premiados_dia').on(t.dia)],
)

/**
 * O ÍNDICE DAS PALAVRAS VISTAS (etiquetas de palavras, migração PG 0012): por sessão, quantas vezes cada
 * palavra apareceu nas falas, para a legenda marcar "já vi" e o histórico da palavra dizer onde.
 *
 * DADO DERIVADO das falas (`utterances.source_text`), mantido no MESMO lote de toda escrita nelas
 * (`palavrasVistasRepo`, chamado por `sessionsRepo`/`utterancesRepo`), e reconstruível a qualquer momento
 * (`operacao.cjs palavras reindexar`). A chave é `chaveDaPalavra` com o idioma BASE da fala, então
 * `lang|chave` é o `norm_key` do cartão da mesma palavra (`src/core/texto/palavrasVistas.ts`).
 *
 * `exemplo_idx` é o `idx` de UMA fala da sessão que contém a palavra — estável entre "retomar a captura"
 * e os lotes da captura longa, ao contrário do id da fala. O texto não é copiado para cá: a rota lê a
 * fala e confere se ela ainda contém a palavra.
 *
 * FOREIGN KEY COM CASCADE, desvio declarado da regra do cabeçalho: a linha não tem sentido sem a sessão,
 * e a limpeza diária (que apaga a sessão de vez) e a exclusão de conta não precisam conhecê-la. A remoção
 * SOFT da sessão apaga as linhas daqui no mesmo lote (`sessionsRepo.remove`). Sem FK para `users`: nenhuma
 * tabela a tem (sessões existem sem linha em `users` no self-host e nos testes). Dado do titular:
 * `TABELAS_DO_TITULAR` (exclusão e exportação).
 */
export const palavrasVistas = pgTable(
  'palavras_vistas',
  {
    userId: text('user_id').notNull(),
    sessionId: text('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    lang: text('lang').notNull(),
    chave: text('chave').notNull(),
    vezes: bigint('vezes', { mode: 'number' }).notNull().default(0),
    primeiraEm: bigint('primeira_em', { mode: 'number' }).notNull(),
    ultimaEm: bigint('ultima_em', { mode: 'number' }).notNull(),
    exemploIdx: bigint('exemplo_idx', { mode: 'number' }),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.sessionId, t.lang, t.chave] }),
    /* As duas leituras: as chaves vistas num idioma (`GET /api/vocab/vistas`) e o histórico de uma chave
       (`GET /api/vocab/palavra`). A PK começa por `session_id` depois do usuário e não serve a nenhuma. */
    index('idx_palavras_vistas_chave').on(t.userId, t.lang, t.chave),
    // Lado filho da FK (o CASCADE e o DELETE por sessão procuram por ela).
    index('idx_palavras_vistas_sessao').on(t.sessionId),
  ],
)

/**
 * AS ANOTAÇÕES DO LEITOR (L2 da spec `docs/specs/2026-10-26-livros-e-leitura.md`, migração 0013) — grifos,
 * notas e palavras salvas de um livro, no modelo W3C Web Annotation: CFI + `TextQuoteSelector`
 * (`exact`/`prefixo`/`sufixo`). O modelo e a validação moram em `src/core/leitura/anotacao.ts`, os mesmos do
 * cliente.
 *
 * `exact` ≤ 500 caracteres para TODO livro (o servidor não sabe se o livro é do catálogo ou trazido, e não
 * pode virar cópia da obra trazida); o arquivo do livro nunca sobe. A sincronização é por `atualizado_em`
 * (última escrita vence) com lápide em `apagado_em`. DADO DO TITULAR: entra em `TABELAS_DO_TITULAR`
 * (exportação e exclusão), grátis para todo plano — é dado de estudo como o deck.
 */
export const anotacoesDeLeitura = pgTable(
  'anotacoes_de_leitura',
  {
    userId: text('user_id').notNull(),
    id: text('id').notNull(),
    livroId: text('livro_id').notNull(),
    tipo: text('tipo').notNull(),
    cfi: text('cfi').notNull().default(''),
    exact: text('exact').notNull().default(''),
    prefixo: text('prefixo').notNull().default(''),
    sufixo: text('sufixo').notNull().default(''),
    capitulo: text('capitulo'),
    cor: text('cor').notNull(),
    nota: text('nota').notNull().default(''),
    palavra: text('palavra'),
    criadoEm: bigint('criado_em', { mode: 'number' }).notNull(),
    atualizadoEm: bigint('atualizado_em', { mode: 'number' }).notNull(),
    apagadoEm: bigint('apagado_em', { mode: 'number' }),
    /* O RELÓGIO DO SERVIDOR (e não o do aparelho): posto pelo servidor a cada inserção, edição e lápide, sob a
       trava do usuário e sempre crescente por pessoa. É o cursor da sincronização, com o `id` de desempate. */
    sincronizadoEm: bigint('sincronizado_em', { mode: 'number' }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.id] }),
    index('idx_anotacoes_de_leitura_livro').on(t.userId, t.livroId, t.sincronizadoEm, t.id),
  ],
)

/**
 * O CACHE DO PARCEIRO DE LEITURA (L4 de Livros & Leitura, migração 0014) — `server/ai/leitura/cacheDoParceiro.ts`.
 *
 * Só livro DO CATÁLOGO (domínio público): a resposta do parceiro a um trecho é a mesma para todo mundo que manda o
 * mesmo capítulo, o mesmo trecho, o mesmo modo e o mesmo nível — a primeira pessoa paga a chamada e as outras leem
 * daqui. A CHAVE é o SHA-256 de tudo que vai ao prompt (versão do prompt, livro, hash do texto do capítulo, modo, hash
 * do trecho, nível, idiomas, público adulto/menor e a ficha), então uma linha nunca serve a outro pedido e não dá para
 * "envenenar" o cache: quem manda texto diferente cai noutra chave. A pergunta livre NUNCA entra aqui (é texto da
 * pessoa), nem o livro trazido por ela. Sem `user_id`: a linha não é de ninguém (fora de `TABELAS_DO_TITULAR`).
 */
export const cacheDoParceiro = pgTable(
  'cache_do_parceiro',
  {
    chave: text('chave').primaryKey(),
    /** O id do catálogo (PD) — para auditar e podar por livro; nunca texto da pessoa. */
    livroId: text('livro_id').notNull(),
    modo: text('modo').notNull(),
    /** O modelo que REALMENTE respondeu (procedência). */
    modelo: text('modelo').notNull(),
    versaoPrompt: text('versao_prompt').notNull(),
    /** A resposta já LIDA e validada (JSON), a mesma que a pessoa recebeu. */
    resposta: text('resposta').notNull(),
    criadoEm: bigint('criado_em', { mode: 'number' }).notNull(),
    usadoEm: bigint('usado_em', { mode: 'number' }).notNull(),
    acertos: bigint('acertos', { mode: 'number' }).notNull().default(0),
  },
  (t) => [index('idx_cache_do_parceiro_criado').on(t.criadoEm), index('idx_cache_do_parceiro_usado').on(t.usadoEm)],
)

/**
 * AS PALAVRAS MARCADAS SEM CARTÃO (migração PG 0027, openspec `vocab-conhecidas-e-ignoradas`) — "Já sei"
 * (`conhecida`: conta como palavra que a pessoa conhece e nunca entra em revisão) e "Ignorar" (`ignorada`:
 * nome, ruído; não pinta nem ganha o ponto "nova para você"). A regra (precedência, contagem, marcos) mora em
 * `src/core/vocabulario/marcadas.ts`.
 *
 * A chave é `chaveDaPalavra` com o idioma BASE (`lang|chave` casa com o `norm_key` do cartão da mesma palavra), e
 * o servidor a recalcula: o cliente não é confiável. Desmarcar APAGA a linha (sem lápide): o cliente sempre relê a
 * lista inteira, não há sincronização incremental que precise saber o que saiu. DADO DO TITULAR: entra em
 * `TABELAS_DO_TITULAR` (exportação e exclusão) e some com a conta.
 */
export const palavrasMarcadas = pgTable(
  'palavras_marcadas',
  {
    userId: text('user_id').notNull(),
    lang: text('lang').notNull(),
    chave: text('chave').notNull(),
    /** `conhecida` | `ignorada` (validado na rota; sem CHECK, como as outras colunas de estado do schema). */
    estado: text('estado').notNull(),
    atualizadoEm: bigint('atualizado_em', { mode: 'number' }).notNull(),
  },
  /* A PK serve às duas leituras: a lista da pessoa (prefixo `user_id`) e a de um idioma (`user_id`, `lang`). */
  (t) => [primaryKey({ columns: [t.userId, t.lang, t.chave] })],
)

/**
 * AS OPÇÕES DA REVISÃO NA CONTA (openspec `cartoes`, tarefas 2.1 e 2.2; migração PG 0035, número PROVISÓRIO): uma
 * linha por pessoa, com os dois limites diários (novas e revisões), a ordem, o tipo de cartão, a voz ao mostrar, a
 * meta de retenção e os botões de nota. Valem em todos os aparelhos. Sem linha = as opções padrão
 * (`src/core/learning/opcoesDaRevisao.ts`). Os valores são validados pela rota; sem CHECK, como as outras colunas de
 * estado. O contador do dia NÃO mora aqui: vem de `agregados_diarios`. DADO DO TITULAR: exportação e exclusão.
 */
export const opcoesDaRevisao = pgTable('opcoes_da_revisao', {
  userId: text('user_id').primaryKey(),
  novas: bigint('novas', { mode: 'number' }).notNull(),
  revisoes: bigint('revisoes', { mode: 'number' }).notNull(),
  ordem: text('ordem').notNull(),
  tipo: text('tipo').notNull(),
  ouvir: boolean('ouvir').notNull(),
  retencao: bigint('retencao', { mode: 'number' }).notNull(),
  botoes: bigint('botoes', { mode: 'number' }).notNull(),
  atualizadoEm: bigint('atualizado_em', { mode: 'number' }).notNull(),
})

/**
 * A FAMÍLIA (openspec `economia-de-uso`, tarefa 2.10; migração PG 0067): uma linha por MENOR que o responsável pôs no
 * grupo. `userId` é o RESPONSÁVEL (o titular do grupo: sai com a conta dele) e `membroUserId` é o menor (o vínculo
 * aceito em `vinculos_de_responsavel` continua sendo o que prova a autoridade). O grupo tem no máximo
 * `FAMILIA.maxPessoas` pessoas contando o responsável; cada menor tem um teto diário de nuvem em minutos, definido
 * pelo responsável (padrão 30, de 0 a 120). Sem texto livre: só ids e um número.
 */
export const familiaMembros = pgTable(
  'familia_membros',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    membroUserId: text('membro_user_id').notNull(),
    tetoNuvemMin: bigint('teto_nuvem_min', { mode: 'number' }).notNull().default(30),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  (t) => [uniqueIndex('uq_familia_membro').on(t.membroUserId), index('idx_familia_responsavel').on(t.userId)],
)

/**
 * A ATIVIDADE DO DIA de um menor da Família (tarefa 2.10; migração PG 0067): só TRÊS CONTAGENS por dia (minutos de
 * Ao vivo, revisões e metas do dia fechadas), enviadas pelo aparelho do menor. É o que alimenta o resumo semanal do
 * responsável. Sem transcrição, sem palavra, sem nome de vídeo: a tabela não tem coluna de texto. `userId` é o MENOR
 * (titular: sai com a conta dele); a linha mais velha que `FAMILIA.diasDeAtividadeGuardados` é apagada a cada relato.
 */
export const familiaAtividadeDia = pgTable(
  'familia_atividade_dia',
  {
    userId: text('user_id').notNull(),
    dia: text('dia').notNull(),
    aoVivoMin: bigint('ao_vivo_min', { mode: 'number' }).notNull().default(0),
    revisoes: bigint('revisoes', { mode: 'number' }).notNull().default(0),
    metas: bigint('metas', { mode: 'number' }).notNull().default(0),
    atualizadoEm: bigint('atualizado_em', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.dia] })],
)

/**
 * OS PERFIS DE MAPEAMENTO DO ANKI NA CONTA (openspec `motor-anki-mapeador` 3.3; migração PG 0072; decisão assumida em 29/11/2026,
 * flag `anki_mapeador`): `hash da estrutura -> papel de cada campo`, para o mapeamento confirmado seguir a pessoa entre aparelhos.
 * SÓ nomes de papel e o hash (16 hexadecimais): nenhum conteúdo de nota, nenhum nome de baralho. `userId` é o titular (sai com a
 * conta e entra na exportação). Chave: `(user_id, estrutura_hash)`. Há um teto de perfis por conta.
 */
export const ankiPerfisDeMapeamento = pgTable(
  'anki_perfis_de_mapeamento',
  {
    userId: text('user_id').notNull(),
    estruturaHash: text('estrutura_hash').notNull(),
    /** Os papéis por índice de campo (JSON em texto; validado por Zod na entrada e na saída). */
    papeis: text('papeis').notNull(),
    atualizadoEm: bigint('atualizado_em', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.estruturaHash] })],
)
