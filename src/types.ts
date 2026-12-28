export interface Recording {
  id: string;
  title: string;
  date: string;
  /** Quando foi criada (ms): decide se ela é a coisa mais recente do Início. */
  criadaEm?: number;
  durationStr: string;
  wordCount: number;
  type: 'audio' | 'video' | 'document';
  tags: string[];
  status: 'Processado' | 'Processando';
  isNew?: boolean;
  /** URL do áudio real gravado da sessão (se houver) — o player do Analysis reproduz. */
  audioUrl?: string;
  /** Capa personalizada do card (URL de imagem ou data URL colada). Persistida em `meta.imageUrl`. */
  imageUrl?: string;
  /** Sessão fixada aparece primeiro na grade. Persistida em `meta.pinned`. */
  pinned?: boolean;
  /** Idioma do conteúdo (`sessions.source_lang`, ex.: 'en', 'en-US'). Filtro "Idioma" da Biblioteca. */
  idioma?: string;
  /**
   * Pronta para estudar: terminou (`done`/`ready`) E tem texto. Uma importação que ficou no meio
   * (a transcrição falhou depois de a sessão existir) ou uma sessão em branco não está. Filtro
   * "Situação" da Biblioteca.
   */
  pronta?: boolean;
  /** O cenário da captura (`meta.scenario`): `interprete` = uma conversa do modo intérprete (Fase E). */
  cenario?: CenarioDaSessao;
}

/** Os cenários que uma sessão de captura guarda (o `CaptureScenario` da captura). */
export type CenarioDaSessao = 'media' | 'conversation' | 'mic' | 'interprete';

/**
 * Palavra em análise no Analista de Vocabulário — o contrato compartilhado por TODAS as telas
 * (Captura, Análise, Leitura, Estudo, Métricas) via `<VocabularyPanel/>`.
 *
 * INVARIANTE DE HONESTIDADE: só `word` é garantido. Os campos ricos (cefr/phonetics/explanation/
 * example) são OPCIONAIS e só existem quando uma fonte REAL os fornece — nunca fabricados. O painel
 * omite a seção inteira quando o campo está ausente.
 */
export interface VocabWord {
  word: string;
  translation: string;
  cefr?: string;
  phonetics?: string;
  explanation?: string;
  example?: string;
  /**
   * Idioma REAL da palavra (código curto, ex.: 'en'). Cada tela já sabia disso e recalculava por
   * conta própria; agora viaja junto — é o que permite consultar o verbete certo no dicionário e
   * pronunciar com a voz certa.
   */
  lang?: string;
  /**
   * Motor que produziu `translation` ('opus-mt-local' | 'chrome-translator' | 'mymemory' | …).
   * O gateway SEMPRE devolveu isto em `MtResult.engine` e o cliente SEMPRE jogou fora — então a app
   * mostrava uma tradução sem dizer quem a fez. Ausente = tradução de origem desconhecida, e o
   * painel diz exatamente isso em vez de fingir procedência.
   */
  mtEngine?: string;
}

export type ExerciseKind = 'mc' | 'typing' | 'active-production' | 'read-aloud' | 'blocks' | 'dictation' | 'compose';
export type ExerciseFormat = 'mc' | 'typing' | 'active-production';

export interface VocabCard {
  id: string;
  word: string;
  phonetics: string;
  translation: string;
  explanation: string;
  sentence?: string; // Sentence context for Cloze
  /** Idioma REAL da frente do cartão (`word`), como gravado no banco. Ausente em cartões antigos. */
  srcLang?: string;
  /** Idioma REAL do verso (`translation`). Ausente em cartões antigos. */
  tgtLang?: string;
  /**
   * Nível CEFR do cartão e o quanto ele é confiável (1 = veio da lista curada, 0,3 = estimado por
   * comprimento). O banco sempre teve as duas colunas e o cliente as DESCARTAVA em
   * `rowToVocabCard` — por isso a trilha não conseguia filtrar por nível: o dado nunca chegava
   * aqui. `cartoesDaFonte` depende deles.
   */
  cefrLevel?: string;
  cefrConfidence?: number;
  sourceSessionId?: string; // ID of the session it came from
  sourceSessionTitle?: string;
  /**
   * Veio da trilha curada, e não de uma gravação sua.
   *
   * NÃO é derivável de `sourceSessionId`: o servidor sanea o id da sessão e `trilha:<lang>` vira
   * NULL, indistinguível de um cartão manual. A procedência real mora em
   * `vocab_occurrences.origin_kind` e chega até aqui por este campo — é o que permite a escolha
   * "minhas gravações OU trilha" ser exclusiva de verdade.
   */
  daTrilha?: boolean;
  /** Quantas vezes o cartão foi errado (o `lapses` do agendador). "Difícil" é `>= ERROS_DE_DIFICIL`. */
  lapses?: number;
  /**
   * Veio de um baralho Anki importado. MESMA razão de `daTrilha`: a procedência real mora em
   * `vocab_occurrences.origin_kind` e não é derivável do cartão.
   *
   * O QUE ISTO DECIDE, e por que sem ele o baralho entra e não joga: a régua de qualidade tem dois
   * perfis (fala capturada × material curado), e o CLIENTE reavalia todo cartão antes da rodada.
   * Sem saber a origem, ele aplicava a régua de captura — teto de 42 caracteres — a definições de
   * dicionário. Medido no baralho real: 299 cartões importados, e o lobby anunciava 8.
   */
  daAnki?: boolean;
  /**
   * Ids dos baralhos Anki de origem (fecha a tarefa 1.3 de motor-anki-jogos). MESMA razão de
   * `daAnki`: a procedência real mora em `vocab_occurrences.origin_ref` e não é derivável do
   * cartão. Ausente ou vazio quando o cartão não é anki (ou é anki sem `origin_ref` legado).
   *
   * É o que permite ao filtro facetado OFFLINE (recorte local sem ida ao servidor) não mentir
   * sobre "quais baralhos este cartão pertence" — sem isto ele só sabia dizer "é anki", nunca QUAL.
   */
  baralhosAnki?: string[];
  /* `frequency: 'high' | 'medium' | 'low'` FOI REMOVIDO (auditoria 2026-09-07).
     Era um campo OBRIGATÓRIO que ninguém lia e que `rowToVocabCard` preenchia com `'medium'`
     cravado — um rótulo de frequência que não media frequência nenhuma, custando uma linha em
     cada uma das 15 fixtures de teste. Quem conta encontro de palavra é `occurrences`, que vem
     do banco. A coluna `vocab_cards.frequency`, também nunca escrita, saiu na migração 0026. */
  leitnerBox: number; // 1 to 5
  leitnerDueAt: string; // ISO date or descriptive
  fsrsState: 'New' | 'Learning' | 'Review' | 'Relearning';
  fsrsStability: number; // in days
  fsrsDifficulty: number; // 1 to 10
  fsrsPredictedRetention: number; // 0.0 to 1.0 (probabilistic)
  fsrsDueAt: string; // ISO date or descriptive
  /** O `dueAt` CRU do banco, em ms — a verdade que o filtro facetado consome ("pedindo revisão",
   *  "nunca vistas"). `fsrsDueAt` acima é string de EXIBIÇÃO; filtrar por ela exigiria parse de
   *  rótulo, que é como contadores passam a mentir. `null` = nunca agendado. */
  dueAtMs?: number | null;
  /** Quando o cartão entrou no caderno, em ms (a curva "palavras no caderno" das Estatísticas). */
  createdAtMs?: number | null;
  inDeck: boolean;
  stability?: number; // mapped or alternative for fsrsStability
  /**
   * Epoch ms da última revisão FSRS. O banco sempre gravou esta coluna (`last_review`), mas
   * `rowToVocabCard` a descartava — mesma classe de bug já corrigida para `cefrLevel`/`cefrConfidence`.
   * Sem ela, retenção real por cartão (`retrievability`) não tem como ser calculada na UI: falta o
   * segundo insumo (o primeiro é `fsrsStability`). Ausente = cartão nunca revisado pelo FSRS.
   */
  lastReview?: number;
  /** nº de revisões FSRS já aplicadas ao cartão. Ausente/0 = ainda não revisado. */
  reps?: number;
  /**
   * CAMPOS QUE O SERVIDOR SEMPRE MANDOU E O CLIENTE DESCARTAVA (auditoria de 2026-09-07, achado
   * A19). `rowToVocabCard` listava campo a campo o que copiar, e estes quatro ficaram de fora
   * quando as colunas nasceram. `Play.tsx` os lia por `cast` — `(c as { difficultyScore?: number })`
   * — e recebia `undefined` para todo mundo: o recorte "as que mais escapam" mostrava zero
   * palavras num baralho de 2.818, e a distribuição por faixa colapsava tudo em "médio".
   *
   * O `cast` no ponto de uso é o sintoma: quando o tipo não descreve o dado, quem precisa dele
   * mente para o compilador em vez de corrigir o contrato.
   */
  /** Quantas vezes a palavra apareceu (`vocab_cards.occurrences`). */
  occurrences?: number | null;
  /** Escore de dificuldade derivado (0..1), base do recorte por faixa. */
  difficultyScore?: number | null;
  /** De onde veio o nível CEFR: `curado` | `wordlist` | `frequencia` | `ausente`. */
  cefrSource?: string | null;
  /** Epoch ms da última vez que a palavra foi vista numa captura. */
  lastSeenAt?: number | null;
  /** As etiquetas do usuário neste cartão (minúsculas, até 10). Ausente em cartão local ou de servidor antigo. */
  etiquetas?: string[];
  /** A bandeira do cartão (1 a 7), ou nula. Só com a flag `estudo_revisao_v2`; sem efeito na agenda. */
  bandeira?: number | null;
  /** O baralho pessoal em que a pessoa pôs o cartão (flag `estudo_palavras_v2`). */
  baralhoPessoal?: string | null;
  exerciseFormat?: ExerciseFormat;
}

export type SchedulerType = 'fsrs' | 'leitner';

/**
 * `play` é a tela dos minigames. Ela existe como view PRÓPRIA (e não como sub-aba da Análise)
 * porque minigame vive do BARALHO, que é global — sob a Análise ele herdaria a exigência de uma
 * sessão gravada e, sem nenhuma, a tela renderizava em branco.
 */
export type ViewType =
  | 'hub'
  | 'capture'
  /** O modo intérprete com porta própria: a mesma captura, aberta na tela de começar a conversa. */
  | 'interprete'
  | 'study'
  | 'play'
  | 'library'
  /** Livros (`/livros`): o catálogo de domínio público, o detalhe e a leitura de cada livro. */
  | 'livros'
  | 'analysis'
  | 'settings'
  | 'metrics'
  /** Cartões (`/cartoes`): a casa da revisão, dos baralhos e do catálogo de palavras. */
  | 'cartoes'
  | 'profile'
  | 'sobre'
  | 'loja'
  | 'planos'
  | 'estatisticas'
  | 'ajuda'
  /** O diagnóstico do aparelho (`/diagnostico`): o que o navegador entrega, medido nele. */
  | 'diagnostico'
  /** A administração do dono (`/admin`): só para a conta com papel admin; o servidor decide de verdade. */
  | 'admin'
  /** O leitor de livros (`/leitor/<livroId>`): EPUB, PDF e texto, com anotações (L2 de Livros & Leitura). */
  | 'leitor'
  /** A Leitura ativa (`/leitura`, flag `leitura_ativa`): textos curtos para ouvir, ler em voz alta e responder. */
  | 'leituraAtiva'
  | 'diario'
  | 'naoencontrado';
