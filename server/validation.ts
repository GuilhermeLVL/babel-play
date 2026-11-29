/**
 * Esquemas Zod das rotas que recebiam `req.body` cru (achado da auditoria de segurança).
 * Objetivo: limites de tamanho/quantidade por campo (anti-DoS dentro do teto global de 5mb)
 * e tipos garantidos ANTES de tocar o repositório — sem mudar o contrato do cliente
 * (`src/data/api.ts` é a fonte dos shapes; campos continuam opcionais onde lá são opcionais).
 */
import type { Response } from 'express'
import { z } from 'zod'

import { TETOS_DA_NOTA as T } from '../src/core/anki/tetos'
import { FILTROS_DE_NOTA_ANKI } from '../src/core/learning/contract'
import { ESTADOS_DO_CARTAO } from '../src/core/palavras/estados'
import { subtipoDeCapaAceito } from './lib/capaDeSessao'

const shortStr = (max: number) => z.string().max(max).optional()

/**
 * S-13: valida a `imageUrl` de capa da sessão. Só aceitamos `https:` ou `data:image/` — sem isso,
 * o `<img src>` da Biblioteca virava um request de saída para um host arbitrário colado pelo usuário
 * (pixel de rastreamento / sonda). `http:`, `javascript:`, `file:`, etc. são rejeitados.
 */
/**
 * Teto de comprimento da capa. P2-N5: `data:image/` era aceito de QUALQUER tamanho, então o
 * teto efetivo virava o do body (5mb) — gravado na coluna `meta` de cada sessão. 8 KB cobre
 * um ícone/thumbnail em base64 com folga; capa de verdade deve ser https.
 */
export const MAX_IMAGE_URL = 8_192

/**
 * F11-03: a comparação de prefixo (`startsWith('data:image/')`) aceitava `data:image/svg+xml`, e
 * o subtipo seguia verbatim até virar o `Content-Type` da resposta em `sessions.ts:87`. Agora o
 * subtipo é extraído e conferido contra a lista fechada de `lib/capaDeSessao`.
 *
 * A guarda existe nos DOIS lados de propósito: aqui, para a capa hostil não ser gravada; e em
 * `lerCapaEmbutida`, para as que já estão no banco não serem servidas. Consertar só a escrita
 * deixaria as antigas passando.
 */
export function isSafeImageUrl(url: string): boolean {
  const u = url.trim()
  if (u.length > MAX_IMAGE_URL) return false
  const data = /^data:image\/([a-z0-9.+-]+)\s*;/i.exec(u)
  if (data) return subtipoDeCapaAceito(data[1])
  // `data:` que não casa o formato acima (sem subtipo, sem `;`) não é capa válida.
  if (u.toLowerCase().startsWith('data:')) return false
  try {
    return new URL(u).protocol === 'https:'
  } catch {
    return false
  }
}

/** Os cenários de captura que a sessão guarda no `meta` (`CaptureScenario` do cliente). */
export const CENARIOS_DE_CAPTURA = ['media', 'conversation', 'mic', 'interprete'] as const

/**
 * PATCH /api/sessions/:id/meta — a rota lia `req.body` cru (resto do P2-1). Só as chaves
 * conhecidas passam; `imageUrl: null` limpa a capa. `scenario` (Fase E): a captura do modo
 * intérprete é salva com `interprete`.
 */
export const patchMetaSchema = z
  .object({
    pinned: z.boolean().optional(),
    imageUrl: z.string().max(MAX_IMAGE_URL).nullable().optional(),
    scenario: z.enum(CENARIOS_DE_CAPTURA).optional(),
  })
  .strip()

export const utteranceSchema = z
  .object({
    idx: z.number().int().min(0).max(1_000_000).optional(),
    source: shortStr(16),
    speakerName: shortStr(120),
    sourceLang: shortStr(20),
    sourceText: shortStr(10_000),
    targetLang: shortStr(20),
    translatedText: shortStr(10_000),
    confidence: z.number().min(0).max(1).optional(),
    engine: shortStr(60),
    tStartMs: z.number().int().min(0).optional(),
    tEndMs: z.number().int().min(0).optional(),
  })
  .strip()

export const createSessionSchema = z
  .object({
    title: shortStr(200),
    kind: shortStr(30),
    sourceLang: shortStr(20),
    targetLang: shortStr(20),
    status: shortStr(30),
    durationMs: z.number().int().min(0).optional(),
    utterances: z.array(utteranceSchema).max(5_000).optional(),
    /** Migração sem conta → conta: chave de idempotência (ver `sessions.origem_local_id`). */
    origemLocalId: z.string().min(8).max(64).optional(),
  })
  .strip()

export const replaceUtterancesSchema = z
  .object({
    utterances: z.array(utteranceSchema).max(5_000),
  })
  .strip()

/**
 * UM LOTE de falas acrescentado a uma sessão (`POST /api/sessions/:id/utterances`).
 *
 * É o que tira o teto de 5.000 falas da captura (2026-09-28): uma aula de horas passava do
 * `max(5_000)` do POST e voltava 400, e a tela reabria o Encerrar sem saída. O cliente agora cria
 * a sessão com o primeiro lote e manda o resto aqui, em pedaços de 500. O teto por PEDIDO continua
 * (o corpo e as variáveis do SQLite têm limite), o da sessão deixa de existir. `idx` é obrigatório:
 * é ele que torna o reenvio de um lote idempotente (a faixa é substituída).
 */
export const appendUtterancesSchema = z
  .object({
    utterances: z
      .array(utteranceSchema.extend({ idx: z.number().int().min(0).max(1_000_000) }))
      .min(1)
      .max(1_000),
  })
  .strip()

/**
 * `word` com no MÍNIMO 2 caracteres. Aceitar 1 deixava passar pontuação solta e sobra de
 * tokenização — e uma palavra de uma letra não vira exercício de jeito nenhum. A régua de
 * conteúdo (tradução vazia, ruído, duplicata) mora em `core/learning/quality.ts` e é aplicada no
 * repositório: aqui é só a fronteira de FORMATO.
 */
export const bulkAddCardsSchema = z
  .object({
    cards: z
      .array(
        z
          .object({
            word: z.string().trim().min(2).max(200),
            back: shortStr(2_000),
            sentence: shortStr(4_000),
            srcLang: shortStr(20),
            tgtLang: shortStr(20),
            clozePrompt: shortStr(4_000),
            clozeAnswer: shortStr(400),
            sessionId: shortStr(64),
            /* Nível CEFR vindo de lista curada. Sem estes dois campos o servidor sempre sobrescrevia com
       `estimateCefr`, que é comprimento de palavra — ou seja, um dado medido por linguistas era
       rebaixado a chute na hora de entrar. A confiança distingue os dois: 1 = medido, ~0,3 = chute. */
            cefrLevel: z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']).optional(),
            cefrConfidence: z.number().min(0).max(1).optional(),
          })
          .strip(),
      )
      .max(500),
  })
  .strip()

export const createCredentialSchema = z
  .object({
    label: shortStr(120),
    kind: shortStr(40),
    baseUrl: z.string().max(500).url().optional(),
    defaultModel: shortStr(120),
    secret: shortStr(4_000),
  })
  .strip()

/**
 * Um item de exercício. Os campos a partir de `roundId` chegaram com a migração 0001: antes,
 * uma rodada de 8 itens virava 8 linhas indistinguíveis e o `ItemOutcome` (attempts/ms/hinted)
 * era medido no cliente e descartado no POST. Todos opcionais — o contrato antigo continua
 * válido e as linhas já gravadas não têm esses dados.
 */
/**
 * Uma RODADA inteira (F3). Substitui N chamadas de `exerciseResultSchema`, uma por item.
 * Teto de 200 itens: o maior jogo tem 20; 200 é folga para não virar campo livre.
 */
export const rodadaSchema = z.object({
  roundId: z.string().min(1).max(64),
  exerciseKind: shortStr(60),
  origem: shortStr(80),
  sessionId: shortStr(64),
  score: z.number().min(0).max(100_000).optional(),
  /* O combo da rodada. O cliente já o enviava desde a economia v2 e este schema o descartava por
     não declará-lo (`.strip()` do Zod): a conquista "Duelista" media o combo, mandava o combo, e
     o servidor nunca via combo nenhum. O teto acompanha o de `itens` — não há combo maior que o
     número de itens da rodada. */
  melhorSequencia: z.number().int().min(0).max(200).optional(),
  /* DURAÇÃO DA RODADA (recompensas v2, onda 5): o servidor grava `created_at` como o INÍCIO
     (`inicioDaRodada`, teto de 2 h) — a rodada conta no dia em que começou, mesmo gravada depois
     da meia-noite. O teto aqui é só de sanidade; o do core é o que vale. */
  duracaoMs: z.number().int().min(0).max(86_400_000).optional(),
  /* SÓ REGISTRO (migração 0052): o nível em que a rodada foi jogada e a fonte separada do
     identificador dela. Opcionais: a aba antiga não manda e a rodada vale igual. */
  nivel: z.enum(['facil', 'medio', 'dificil']).optional(),
  fonte: z.enum(['baralho', 'sessao', 'trilha', 'dificeis', 'estudo']).optional(),
  fonteRef: shortStr(80),
  itens: z
    .array(
      z.object({
        cardId: shortStr(64),
        itemRef: shortStr(400),
        correct: z.number().int().min(0).max(1).optional(),
        attempts: z.number().int().min(0).max(1000).optional(),
        ms: z.number().int().min(0).max(3_600_000).optional(),
        hinted: z.number().int().min(0).max(1).optional(),
        kind: shortStr(60),
      }),
    )
    .min(1)
    .max(200),
})

/* `exerciseResultSchema` SAIU com a rota `POST /exercises/results` (achado A53): era o gravador
   por item, anterior a `/rodada`, e sobreviveu roteado so para o Estudo. O teto de `score` que ele
   documentava — 100.000, folga deliberada porque o duelo relampago perfeito passa de 900 — vive em
   `rodadaSchema` acima, e `tests/pontuacao.test.ts` amarra os dois lados. */

/** Filtros do histórico agregado (`GET /api/exercises/historico`), ambos opcionais. */
export const historicoQuerySchema = z
  .object({
    origem: shortStr(80),
    desde: z.coerce.number().int().min(0).optional(),
  })
  .strip()

/** Filtro do recorde por jogo (`GET /api/exercises/recordes`). Sem `origem` = todas as fontes. */
export const recordesQuerySchema = z
  .object({
    origem: shortStr(80),
  })
  .strip()

/**
 * Um gasto de seeds. `spendId` é OBRIGATÓRIO e é a chave da idempotência — sem ele o servidor não
 * teria como distinguir "o usuário comprou duas vezes" de "a mesma compra chegou duas vezes".
 *
 * O teto de `amount` é baixo de propósito: os sinks desta entrega custam dezenas, e um valor
 * absurdo vindo do cliente indica bug ou adulteração, não uma compra grande.
 */
export const seedSpendSchema = z
  .object({
    spendId: z.string().min(8).max(64),
    amount: z.number().int().min(1).max(10_000),
    reason: z.string().min(1).max(40),
    ref: shortStr(120),
  })
  .strip()

/**
 * Crédito avulso (conquista) — economia v2, endurecido em 01/09.
 *
 * `amount` e `xp` SAÍRAM do contrato: a rota resolve o `creditoId` no catálogo de conquistas e
 * credita a recompensa DA REGRA. Enquanto vinham do corpo, com teto de 10.000 cada, um laço de
 * requisições cunhava 1,2 milhão de Seeds e de XP por minuto — e XP vira nível, que destrava o
 * catálogo. Continuam ACEITOS e ignorados (`.strip()` os descarta) para o cliente antigo não
 * quebrar no meio de um deploy; o `reason` idem, porque quem o escreve agora é o servidor.
 */
export const seedCreditSchema = z
  .object({
    creditoId: z.string().min(8).max(80),
    /** Fuso IANA do usuário (recompensas v2): o dia da meta e o teto do baú são do dia LOCAL dele.
        Inválido ou ausente vira `America/Sao_Paulo` (`fusoOuPadrao`) — nunca 400. */
    fuso: z.string().max(64).optional(),
  })
  .strip()

/**
 * Presença do dia — economia v2. O `dia` vem do CLIENTE porque o fuso é o dele; a janela de ±2
 * dias em torno do relógio do servidor aceita qualquer fuso real e barra um dia inventado (que
 * fabricaria sequência retroativa).
 */
export const presencaSchema = z
  .object({
    dia: z.number().int().optional(),
  })
  .strip()

/* ────────────────────────────────────────────────────────────────────────────
 * P2-1 — rotas que liam `req.body`/`req.query` cru, agora com fronteira de formato.
 * ──────────────────────────────────────────────────────────────────────────── */

/**
 * Nota de revisão do FSRS. Era o pior caso do achado: `(req.body?.grade ?? 3) as Grade`,
 * um cast sem checagem — qualquer valor entrava no cálculo do agendador e era persistido
 * em `review_logs.grade`, corrompendo o histórico de aprendizado do usuário.
 * O default 3 preserva o contrato do cliente.
 */
export const reviewGradeSchema = z
  .object({
    grade: z.number().int().min(1).max(4).default(3),
    /** Meta de retenção escolhida nas Opções da revisão (0,80–0,97). Ausente = 90%. */
    retencao: z.number().min(0.8).max(0.97).optional(),
    /* SÓ REGISTRO (migração 0052), nada disto entra no agendamento. Tudo opcional: o cliente de uma
       aba antiga não manda, e a revisão vale do mesmo jeito (as colunas ficam nulas). */
    /** De onde veio a nota: 'revisao', 'jogo:<id do jogo>' ou 'pratica:<falar|ditado|completar>'. */
    origem: z
      .string()
      .max(60)
      .regex(/^(revisao|(jogo|pratica):[a-z0-9-]{1,40})$/)
      .optional(),
    /** Como o cartão foi mostrado ('lembrar' | 'digitar' | 'escolha'; nos jogos, o id do jogo). */
    formato: z
      .string()
      .max(40)
      .regex(/^[a-z0-9-]+$/)
      .optional(),
    /** Do cartão na tela até a nota (ms). O servidor aplica o teto de 60 s ao gravar. */
    respostaMs: z.number().int().min(0).max(86_400_000).optional(),
  })
  .strip()

/**
 * DESFAZER A ÚLTIMA REVISÃO (Revisão, tecla Z): o estado do agendador de ANTES da nota, que o
 * cliente guardou ao dar a nota. É o cartão da própria pessoa: quem manda um estado falso só
 * bagunça a própria agenda.
 */
export const desfazerRevisaoSchema = z
  .object({
    box: z.number().int().min(1).max(5),
    dueAt: z.number().int().min(0),
    stability: z.number().min(0).max(100_000).nullable(),
    difficulty: z.number().min(0).max(10).nullable(),
    reps: z.number().int().min(0).nullable(),
    lapses: z.number().int().min(0).nullable(),
    lastReview: z.number().int().min(0).nullable(),
  })
  .strip()

/**
 * Patch de settings. `ui` ia cru para `JSON.stringify` — um blob de até 5mb (o teto global
 * do body) por usuário, gravado sem limite próprio.
 */
const MAX_UI_BYTES = 64_000
export const settingsPatchSchema = z
  .object({
    activeProfileId: z.string().max(64).nullable().optional(),
    targetLanguage: z.string().max(20).nullable().optional(),
    ui: z
      .unknown()
      .refine((v) => v === undefined || v === null || JSON.stringify(v).length <= MAX_UI_BYTES, {
        message: `preferências de UI acima do teto (${MAX_UI_BYTES} caracteres)`,
      })
      .optional(),
  })
  .strip()

/**
 * Patch do PERFIL do usuário (`PATCH /api/me`).
 *
 * `.strip()` faz o trabalho de segurança aqui, e não é detalhe de estilo: sem ele, `role` e
 * `status` chegariam intactos ao repositório, e um `set(patch)` cru promoveria a si mesmo a admin
 * — OWASP A01, escalada de privilégio pelo caminho mais banal possível. Os dois campos NÃO
 * aparecem neste esquema exatamente por isso; quem os muda é o endpoint de admin.
 *
 * `nullable` em toda parte porque apagar o próprio nome é uma operação legítima, e distinta de
 * "não mandei este campo" (que é `undefined` e não toca a coluna).
 */
export const perfilPatchSchema = z
  .object({
    displayName: z.string().max(60).nullable().optional(),
    locale: z.string().max(16).nullable().optional(),
    bio: z.string().max(280).nullable().optional(),
    goal: z.string().max(120).nullable().optional(),
    /* O teto de 32 é anti-abuso, não a regra de produto: o repositório corta em `MAX_INTERESSES` (8)
     usando o vocabulário fechado. Aqui só se impede que alguém mande dez mil strings. */
    interests: z.array(z.string().max(40)).max(32).optional(),
  })
  .strip()

/**
 * DELETE /api/me — exclusão da conta (F5-03). `confirmar: true` é OBRIGATÓRIO.
 *
 * Não é cerimônia: a exclusão é DELETE físico em todas as tabelas, então não existe soft delete
 * para desfazer nem lixeira de onde recuperar. Um DELETE disparado por engano (retry de cliente,
 * prefetch, botão duplicado) apagaria a conta inteira sem que ninguém tivesse dito nada.
 */
export const excluirContaSchema = z
  .object({
    confirmar: z.literal(true),
  })
  .strip()

/**
 * Reetiquetagem em lote: sem teto, virava um UPDATE por item num laço.
 * Dois esquemas porque os repositórios usam nomes diferentes para o mesmo par de idiomas —
 * utterances fala `sourceLang/targetLang`, vocab fala `srcLang/tgtLang`.
 */
const MAX_RELABEL = 5_000
export const relabelUtterancesSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            id: z.string().min(1).max(64),
            sourceLang: z.string().min(1).max(20),
            targetLang: z.string().min(1).max(20),
          })
          .strip(),
      )
      .max(MAX_RELABEL),
  })
  .strip()

export const relabelVocabSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            id: z.string().min(1).max(64),
            srcLang: z.string().min(1).max(20),
            tgtLang: z.string().min(1).max(20),
          })
          .strip(),
      )
      .max(MAX_RELABEL),
  })
  .strip()

/** PATCH de uma fala. O POST já limitava a 10.000/120 via `utteranceSchema`; o PATCH não. */
export const patchUtteranceSchema = z
  .object({
    sourceText: shortStr(10_000),
    translatedText: shortStr(10_000),
    speakerName: shortStr(120),
  })
  .strip()

/**
 * PATCH de sessão: `kind`/`status` sem teto e números negativos passavam.
 *
 * O TETO SUPERIOR entrou em 01/09. `wordCount` só tinha piso, e cada palavra capturada vale 2 XP
 * (`core/learning/xp.ts`) — um `wordCount: 1e9` eram dois bilhões de XP, gravados e permanentes,
 * pela porta de uma rota que ninguém associava a economia. Os tetos são generosos de propósito:
 * 200 mil palavras e 24 horas não recusam nenhuma sessão real, e barram a ordem de grandeza que
 * só aparece em adulteração.
 */
export const patchSessionSchema = z
  .object({
    title: shortStr(200),
    kind: shortStr(30),
    status: shortStr(30),
    durationMs: z
      .number()
      .int()
      .min(0)
      .max(24 * 60 * 60 * 1000)
      .optional(),
    wordCount: z.number().int().min(0).max(200_000).optional(),
  })
  .strip()

/** Busca de imagem: `q` sem teto virava chave do cache em memória (200 entradas). */
export const imageSearchQuerySchema = z
  .object({
    q: z.string().min(1).max(120),
    /* Quantos resultados pedir ao Openverse. 8 é o que o seletor de capa mostra; a folha da palavra
       pede 20 (o teto de quem não tem chave) porque filtra quase tudo antes de mostrar. */
    n: z.coerce.number().int().min(1).max(20).default(8),
  })
  .strip()

/* ══════════════════ F11-04 · schemas de PARÂMETRO, QUERY e CABEÇALHO ══════════════════
 *
 * Medido antes: 21 dos 42 handlers com entrada do usuário não tinham schema — 50 %. Os dois
 * piores montavam consulta a partir de `req.query` cru e forçavam o tipo com `as never`
 * (`vocab.ts:26,27,50`), o que desliga o typechecker exatamente na fronteira onde ele seria mais
 * útil: o compilador passa a acreditar no que o cliente mandou.
 *
 * O que estes schemas fazem, e o que deliberadamente NÃO fazem: eles fecham enums, impõem tetos e
 * convertem números — sem apertar o contrato do cliente. Todo campo continua opcional onde já era,
 * porque o objetivo é tipar a borda, não recusar quem já funcionava.
 */

/** `:id` de recurso. Os ids são gerados pelo servidor (UUID/nanoid); o teto é folgado de propósito. */
export const idParamSchema = z.object({ id: z.string().min(1).max(128) }).strip()

/** Lista separada por vírgula, com teto de itens e de tamanho por item. */
const csv = (maxItens: number, maxCada = 64) =>
  z
    .string()
    .max(maxItens * (maxCada + 1))
    .optional()
    .transform((v) =>
      v
        ? v
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
            .slice(0, maxItens)
        : undefined,
    )

const FAIXAS = ['facil', 'medio', 'dificil'] as const

/**
 * O FILTRO FACETADO (openspec/changes/seletor-facetado) — fio FIXADO pelo agente do núcleo
 * cliente; nomes não mudam. Tetos ("sensatos"): baralhos/sessões/idiomas/níveis não passam de
 * dezenas na prática de qualquer conta real; `dificeisIds` é o único que pode ser grande porque
 * vem de uma seleção manual na tela.
 */
const filtroFonteSchema = z.enum(['baralho', 'sessao', 'trilha'])
export const filtroFacetadoSchema = z
  .object({
    fontes: z.array(filtroFonteSchema).min(1).max(3),
    baralhos: z.array(z.string().max(128)).max(50).optional(),
    sessoes: z.array(z.string().max(128)).max(50).optional(),
    idiomas: z.array(z.string().max(16)).max(20).optional(),
    recorte: z
      .object({
        nuncaVistas: z.boolean().optional(),
        pedindoRevisao: z.boolean().optional(),
        niveis: z.array(z.string().max(16)).max(20).optional(),
        dificeisIds: z.array(z.string().max(128)).max(200).optional(),
      })
      .strip()
      .optional(),
    midia: z
      .object({
        comTraducao: z.boolean().optional(),
        comFrase: z.boolean().optional(),
      })
      .strip()
      .optional(),
  })
  .strip()

/**
 * `filtro` chega como JSON serializado num query param — a rota já é GET (o corpo semântico é
 * uma leitura, não uma escrita) e `vocabParaJogoQuerySchema` já é toda `req.query`; um objeto
 * aninhado não cabe em `csv()`. Teto de 20 KB é generoso para os tetos acima (~200 ids de 128
 * chars cada já cabe em ~26 KB no pior caso isolado, mas o filtro real nunca combina os tetos
 * máximos de TODOS os campos ao mesmo tempo — 20 KB cobre o uso real com folga sem abrir a porta
 * para um payload absurdo dentro da URL).
 */
const filtroQuerySchema = z
  .string()
  .max(20_000)
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined
    let parsed: unknown
    try {
      parsed = JSON.parse(v)
    } catch {
      ctx.addIssue({ code: 'custom', message: 'filtro: JSON inválido' })
      return z.NEVER
    }
    const r = filtroFacetadoSchema.safeParse(parsed)
    if (!r.success) {
      ctx.addIssue({
        code: 'custom',
        message: `filtro: ${r.error.issues[0]?.path.join('.') || '?'} — ${r.error.issues[0]?.message ?? 'inválido'}`,
      })
      return z.NEVER
    }
    return r.data
  })

export const vocabParaJogoQuerySchema = z
  .object({
    fonte: z.enum(['baralho', 'sessao', 'trilha']).optional(),
    fonteRef: z.string().max(128).optional(),
    // Enum fechado no lugar do `as never`: valor fora da lista vira 400, não uma consulta torta.
    dificuldade: csv(3, 16).pipe(z.array(z.enum(FAIXAS)).max(3).optional()),
    estrategia: z.enum(['equilibrado', 'recentes', 'frequentes', 'em-dificuldade']).optional(),
    // O repositório já faz clamp em 1..200; declarar aqui recusa `limite=1e9` antes da consulta.
    limite: z.coerce.number().int().min(1).max(200).optional(),
    evitar: csv(200),
    lang: z.string().max(16).optional(),
    // Presente => tem PRECEDÊNCIA sobre fonte/fonteRef/lang, no repositório (não aqui).
    filtro: filtroQuerySchema,
  })
  .strip()

export const vocabPaginaQuerySchema = z
  .object({
    limite: z.coerce.number().int().min(1).max(500).optional(),
    cursorValor: z.string().max(128).optional(),
    cursorId: z.string().max(128).optional(),
    q: z.string().max(200).optional(),
    niveis: csv(20),
    origens: csv(20),
    /** Etiquetas do usuário (normalizadas no servidor): só os cartões com TODAS. */
    etiquetas: csv(10),
    /** Forças 1–4: só os cartões de uma delas. */
    forcas: csv(4)
      .transform((v) => v?.map(Number))
      .pipe(z.array(z.number().int().min(1).max(4)).max(4).optional()),
    /** Estados do cartão (`ESTADOS_DO_CARTAO`): um OU outro. Só vale com a flag `estudo_palavras_v2`; nome desconhecido: 400. */
    estados: csv(6).pipe(z.array(z.enum(ESTADOS_DO_CARTAO)).max(6).optional()),
    desde: z.coerce.number().int().min(0).optional(),
    ate: z.coerce.number().int().min(0).optional(),
    ordem: z
      .enum(['recentes', 'frequentes', 'dificuldade', 'alfabetica', 'nivel', 'forca', 'proximaRevisao'])
      .optional(),
  })
  .strip()

/**
 * `GET /api/vocab/resumo`: o começo do dia de QUEM PEDE (epoch-ms), porque o servidor não sabe o
 * fuso do navegador e os dias do resumo (hoje, a previsão, o calendário) contam a partir dele.
 *
 * Obrigatório e a no máximo 36 h do relógio do servidor: o começo do dia local fica até 24 h atrás,
 * e o resto é folga para relógio torto. Sem o teto, um valor arbitrário faria a rota varrer o
 * histórico inteiro de revisões como se fosse "os últimos 84 dias".
 */
const FOLGA_DO_INICIO_DO_DIA_MS = 36 * 3_600_000
export const vocabResumoQuerySchema = z
  .object({
    inicioDoDia: z.coerce
      .number()
      .int()
      .refine((v) => Math.abs(v - Date.now()) <= FOLGA_DO_INICIO_DO_DIA_MS, {
        message: 'inicioDoDia longe demais do relógio do servidor',
      }),
    /** Revisão v2 (flag `estudo_revisao_v2`): pede também o tempo médio e a sequência com congelamento. */
    v2: z.enum(['1']).optional(),
  })
  .strip()

/**
 * `GET /api/vocab/conteudo`: o idioma pedido ao seletor de conteúdo (`en`, ou `pt-BR`, que o
 * handler reduz à base). Ausente = o maior idioma da conta.
 */
export const vocabConteudoQuerySchema = z
  .object({
    idioma: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, 'idioma inválido')
      .optional(),
  })
  .strip()

/** Idioma das etiquetas de palavras (`en`, ou `pt-BR`, que o handler reduz à base). Obrigatório. */
const idiomaDaPalavra = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, 'idioma inválido')

/** `GET /api/vocab/vistas?lang=xx`: as chaves das palavras já vistas nesse idioma. */
export const palavrasVistasQuerySchema = z.object({ lang: idiomaDaPalavra }).strip()

/**
 * `GET /api/vocab/palavra?lang=xx&chave=yy`: o histórico de UMA palavra. `chave` pode vir como a palavra
 * escrita (`Água`): o servidor a reduz com `chaveDaPalavra`.
 */
export const palavraQuerySchema = z.object({ lang: idiomaDaPalavra, chave: z.string().trim().min(1).max(100) }).strip()

/**
 * `PUT /api/vocab/opcoes-da-revisao`: as opções da revisão na conta (cartões, 2.2), PARCIAL: só o que mudou.
 * Fora da faixa é 400 (os limites são os do diálogo, `LIMITES_DAS_OPCOES` do núcleo). Ao menos um campo.
 */
export const opcoesDaRevisaoSchema = z
  .object({
    novas: z.number().int().min(0).max(200).optional(),
    revisoes: z.number().int().min(10).max(999).optional(),
    ordem: z.enum(['vencidas', 'misturar']).optional(),
    tipo: z.enum(['lembrar', 'digitar', 'escolha']).optional(),
    ouvir: z.boolean().optional(),
    retencao: z.number().int().min(80).max(97).optional(),
    botoes: z.union([z.literal(2), z.literal(4)]).optional(),
  })
  .strip()
  .refine((o) => Object.keys(o).length > 0, { message: 'nenhuma opção enviada' })

/** `GET /api/vocab/marcadas?lang=xx`: as palavras marcadas ("Já sei"/"Ignorar"); sem `lang`, todos os idiomas. */
export const palavrasMarcadasQuerySchema = z.object({ lang: idiomaDaPalavra.optional() }).strip()

/**
 * `PUT /api/vocab/marcadas`: marca (ou troca a marcação de) UMA palavra. `chave` pode vir escrita (`Água`): o
 * servidor a reduz com `chaveDaPalavra`. Curta de propósito: é uma palavra, não um texto.
 */
export const marcarPalavraSchema = z
  .object({
    lang: idiomaDaPalavra,
    chave: z.string().trim().min(1).max(100),
    estado: z.enum(['conhecida', 'ignorada']),
  })
  .strip()

/** Quantas chaves cabem num lote de marcação (o teste rápido de vocabulário semeia até ~2.800 de uma vez). */
export const TETO_DO_LOTE_DE_MARCADAS = 3_000

/**
 * `PUT /api/vocab/marcadas/lote` (marca como `conhecida`) e `POST /api/vocab/marcadas/lote/desfazer`: várias chaves
 * de UM idioma. As chaves vêm como palavra escrita ou já reduzidas; o servidor as reduz e tira as repetidas. Chave
 * mais curta que a da rota unitária (30): no pior caso 3.000 × (30 + aspas e vírgula = 3) = 99.000 bytes, abaixo
 * dos 102.400 (100 KB) do corpo padrão. As palavras da lista de referência têm bem menos de 30 letras.
 */
export const loteDeMarcadasSchema = z
  .object({
    lang: idiomaDaPalavra,
    chaves: z.array(z.string().trim().min(1).max(30)).min(1).max(TETO_DO_LOTE_DE_MARCADAS),
    estado: z.literal('conhecida').optional(),
  })
  .strip()

/** `PUT /api/vocab/:id/nota`: a nota pessoal do cartão, até 500 caracteres; `''` limpa. */
export const notaDoCartaoSchema = z.object({ nota: z.string().max(500) }).strip()

/**
 * `PUT /api/vocab/:id/etiquetas`: a lista inteira de etiquetas do cartão (substitui; `[]` limpa). Cada uma é uma
 * string curta aqui; a NORMALIZAÇÃO e os tetos (10 etiquetas, 32 caracteres, minúsculas) são de
 * `normalizarEtiquetas` (`src/core/vocabulario/etiquetasDoUsuario.ts`), aplicada pela rota, que responde 400 com o motivo.
 */
export const etiquetasDoCartaoSchema = z.object({ etiquetas: z.array(z.string().max(64)).max(40) }).strip()

/**
 * `POST /api/vocab/lote` (openspec `cartoes` 6.2b, flag `estudo_palavras_v2`): uma ação para até 50 cartões. Os ids vêm do
 * cliente e NÃO são confiáveis: a posse é conferida no repositório (id de outra conta = 404, igual a id que não existe).
 */
export const loteDeCartoesSchema = z.discriminatedUnion('acao', [
  z.object({ acao: z.literal('suspender'), ids: z.array(z.string().min(1).max(128)).min(1).max(50) }).strip(),
  z.object({ acao: z.literal('retomar'), ids: z.array(z.string().min(1).max(128)).min(1).max(50) }).strip(),
  z
    .object({
      acao: z.literal('etiquetar'),
      ids: z.array(z.string().min(1).max(128)).min(1).max(50),
      adicionar: z.array(z.string().max(64)).max(40).default([]),
      remover: z.array(z.string().max(64)).max(40).default([]),
    })
    .strip(),
  z
    .object({
      acao: z.literal('mover'),
      ids: z.array(z.string().min(1).max(128)).min(1).max(50),
      /** O nome do baralho pessoal; `null` tira do baralho pessoal. O nome é limpo de novo no repositório. */
      baralho: z.string().max(120).nullable(),
    })
    .strip(),
])

/** `PUT /api/vocab/:id/bandeira` (openspec `cartoes` 3.6, flag `estudo_revisao_v2`): a cor de 1 a 7, ou `null` para tirar. */
export const bandeiraDoCartaoSchema = z.object({ bandeira: z.number().int().min(1).max(7).nullable() }).strip()

/**
 * PATCH de cartão: o handler fazia `typeof` + `slice(0,2000)` à mão.
 *
 * Só `back` e `inDeck`, porque é só isso que a rota aceita hoje — o resto do cartão (agendamento,
 * idioma, frase) tem donos próprios. Um schema mais largo aqui AMPLIARIA o contrato em vez de
 * apenas tipá-lo, que é o oposto do que este achado pede.
 */
export const patchVocabSchema = z
  .object({
    back: z.string().max(2_000).optional(),
    inDeck: z.boolean().optional(),
    /* A gaveta da palavra (Vocabulário) edita também a frase de exemplo e o nível — o "Editar" do
       protótipo aprovado. Nível escolhido à mão vira nível curado; `null` volta ao da wordlist. */
    sentence: z.string().max(2_000).optional(),
    cefrLevel: z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']).nullable().optional(),
    /* "Deixar para amanhã" e "Descansar 30 dias" (revisão, 10/10/2026): o cartão só volta a vencer
       nesta data. Não é uma revisão: nada entra em `review_logs`, e a memória do cartão (estabilidade,
       dificuldade, erros) fica como está. O teto de um ano é o do repositório, contado de agora. */
    adiarAte: z.number().int().min(0).max(4_102_444_800_000).optional(),
  })
  .strip()

export const exerciseResultsQuerySchema = z
  .object({
    sessionId: z.string().max(128).optional(),
    origem: z.string().max(80).optional(),
    /* `limite` ja era MANDADO pelos scripts de medicao e silenciosamente descartado pelo `.strip()`
       — a rota devolvia a tabela inteira e ninguem percebia, porque o 200 era o mesmo. Agora ele
       existe no contrato e o handler o respeita. `coerce` porque query string e texto. */
    limite: z.coerce.number().int().min(1).max(1000).optional(),
  })
  .strip()

export const metricsProfileQuerySchema = z
  .object({
    sessao: z.string().max(128).optional(),
  })
  .strip()

export const metricsXpQuerySchema = z
  .object({
    balde: z.enum(['dia', 'semana']).optional(),
    desde: z.coerce.number().int().min(0).optional(),
  })
  .strip()

/** Importação por URL (YouTube e web). O `assertPublicUrl` continua sendo a guarda de SSRF. */
export const importUrlSchema = z
  .object({
    url: z.string().min(1).max(2_048),
  })
  .strip()

/* ══════════════════ motor-anki-acervo — schemas das rotas do acervo (`/api/anki`) ══════════════════
 *
 * Diferença deliberada do `bulkAddCardsSchema` (achado citado no brief): ali a validação é do LOTE
 * INTEIRO — uma palavra ruim derruba a rodada com 500. Aqui os schemas validam só os PARÂMETROS da
 * rota (query/params/body de ação); o CONTEÚDO de cada nota é tratado item a item no repositório e
 * no `avaliarCartao`, que devolve motivo por nota em vez de recusar o lote.
 */

/** Query de `GET /api/anki/decks/:id/notas` — cursor + filtros, mesmo padrão de `vocabPaginaQuerySchema`. */
export const ankiNotasQuerySchema = z
  .object({
    /* CURSOR OPACO, um parametro so (`valor:id`). Eram dois — `cursor` e `cursorId` — e o cliente
     mandava so o primeiro, com o objeto serializado como `[object Object]`: a segunda pagina
     repetia a primeira para sempre (achado A21). Ver `cursorDeNotas` em `contract.ts`. */
    cursor: z.string().max(256).optional(),
    estado: z.enum(FILTROS_DE_NOTA_ANKI).optional(),
    busca: z.string().max(200).optional(),
    limite: z.coerce.number().int().min(1).max(500).optional(),
  })
  .strip()

/** Body de `POST /api/anki/decks/:id/ativar` — `limite` é opcional; o repositório aplica o teto default. */
export const ankiAtivarSchema = z
  .object({
    limite: z.coerce.number().int().min(1).max(1000).optional(),
  })
  .strip()

/**
 * `DELETE /api/anki/decks/:id` — purga física (notas + import + deck). `confirmar: true` é
 * OBRIGATÓRIO, mesmo contrato de `excluirContaSchema`: sem confirmação explícita a rota nunca apaga.
 */
export const ankiPurgarSchema = z
  .object({
    confirmar: z.literal(true),
  })
  .strip()

/**
 * `POST /api/anki/decks/:id/remapear` — papéis por campo para cada tipo de nota do baralho (`estruturaHash`).
 * `papeis` tem um papel por campo, na ordem do tipo de nota; `simular` só conta, sem gravar. Tetos: 50 tipos de nota
 * por pedido e 100 campos por tipo (um tipo de nota do Anki não passa disso).
 */
const PAPEIS_DO_REMAPEAR = ['palavra', 'significado', 'frase', 'leitura', 'audio', 'imagem', 'nenhum'] as const
export const ankiRemapearSchema = z
  .object({
    mapeamentos: z
      .array(
        z
          .object({
            estruturaHash: z.string().min(1).max(64),
            papeis: z.array(z.enum(PAPEIS_DO_REMAPEAR)).min(2).max(100),
          })
          .strip(),
      )
      .min(1)
      .max(50),
    simular: z.boolean().optional(),
  })
  .strip()

/* ══════════════════ Fase 3 da migração · importação do Anki EM LOTES (`/api/anki/imports`) ══════════════════
 *
 * O navegador lê o `.apkg` e manda as notas; estes schemas são o teto de cada pedaço do protocolo
 * (abrir, um lote, fechar). O CONTEÚDO de cada nota ainda passa pela limpeza, identidade e régua do
 * servidor na rota (`server/routes/ankiImports.ts`) — o schema só garante forma e tamanho.
 */

/** Código de idioma como o cliente manda (`en`, `pt-BR`): o mesmo formato dos antigos cabeçalhos `x-src-lang`. */
const idiomaDoBaralho = z.string().regex(/^[A-Za-z-]{2,20}$/)

/** `POST /api/anki/imports` — o que o leitor do navegador sabe do arquivo antes do primeiro lote. */
export const abrirImportAnkiSchema = z
  .object({
    arquivo: z.string().min(1).max(400),
    bytes: z.number().int().min(0),
    formato: z.string().max(80),
    nomeNoArquivo: z.string().max(400).nullable().optional(),
    baralhos: z.array(z.string().max(400)).max(200).optional(),
    campos: z.array(z.string().max(T.nomeDeCampo)).max(T.campos),
    totalNoArquivo: z.number().int().min(0),
    truncado: z.boolean(),
    idiomaOrigem: idiomaDoBaralho.nullable().optional(),
    idiomaAlvo: idiomaDoBaralho.nullable().optional(),
    /** Até 200 notas para conferir o idioma (S11) e detectar baralho monolíngue. */
    amostra: z.array(z.object({ frente: z.string().max(T.frente), verso: z.string().max(T.verso) }).strip()).max(200),
  })
  .strip()

/**
 * Uma nota como o leitor do navegador a monta (`NotaAnki` de `src/core/anki`). Os tetos vêm de
 * `TETOS_DA_NOTA` (`src/core/anki/tetos.ts`), a mesma fonte em que `notaParaOFio` corta no cliente:
 * o cliente corta para o import nunca morrer por tamanho, e o servidor continua RECUSANDO acima deles
 * porque o cliente não é confiável.
 */
export const notaRecebidaSchema = z
  .object({
    guid: z.string().max(T.guid).optional(),
    notetype: z.string().max(T.notetype).nullable().optional(),
    campos: z.array(z.string().max(T.nomeDeCampo)).max(T.campos),
    /* Por NOME do campo e ainda com HTML: sustenta remapear sem reimportar. Nomes livres (um baralho
       pode ter `campo7`), por isso `record` com teto de chaves em vez de lista fechada. */
    camposBrutos: z
      .record(z.string().max(T.nomeDeCampo), z.string().max(T.campoBruto))
      .refine((c) => Object.keys(c).length <= T.chavesDeCamposBrutos, {
        message: `no máximo ${T.chavesDeCamposBrutos} campos por nota`,
      }),
    frente: z.string().min(1).max(T.frente),
    verso: z.string().min(1).max(T.verso),
    exemplo: z.string().max(T.exemplo).optional(),
    tags: z.array(z.string().max(T.tag)).max(T.tags),
    midia: z
      .object({
        sons: z.array(z.string().max(T.nomeDeMidia)).max(T.midia),
        imagens: z.array(z.string().max(T.nomeDeMidia)).max(T.midia),
      })
      .strip()
      .optional(),
    lacunas: z
      .array(
        z
          .object({
            ordinal: z.number().int().min(0),
            resposta: z.string().max(T.lacuna),
            dica: z.string().max(T.lacuna).optional(),
          })
          .strip(),
      )
      .max(T.lacunas)
      .optional(),
  })
  .strip()

/**
 * `POST /api/anki/imports/:id/notas` — um lote de até 500 notas. O PIOR CASO deste schema (500 notas
 * com 60 campos brutos de 50.000 caracteres) passa MUITO de 5 MB: o teto real do corpo é o
 * `LIMITE_GRANDE` do parser (`server/http/limitesDeCorpo.ts`), e um lote acima dele recebe 413 antes
 * de chegar aqui. Por isso o cliente fatia o lote também por BYTES, não só por contagem.
 */
export const lotesDeNotasSchema = z
  .object({
    notas: z.array(notaRecebidaSchema).min(1).max(500),
  })
  .strip()

/* ══════════════════ Fase 4 · fronteira dos PROXIES DE IA (`/api/ai`) ══════════════════
 *
 * ACHADO: os três proxies de IA eram a maior superfície sem schema do servidor. O corpo de
 * `/llm/chat/completions` era ESPALHADO (`{ ...req.body }`) e reenviado ao provedor; o de
 * `/providers/test` era desestruturado cru; e os cabeçalhos `x-model`/`x-language` do STT iam
 * verbatim para dentro do `FormData` do Whisper. Em todos os casos o servidor era um encaminhador
 * de campo arbitrário: quem chamava escolhia o que o provedor recebia (e o que a fatura paga).
 */

/** Teto de mensagens por requisição de chat. Nenhuma tela do app monta conversa maior. */
const MAX_MENSAGENS_DE_CHAT = 200
/** Teto por mensagem (custo/DoS). Esta rota é BYOK: a chave e a conta são do próprio usuário. */
const MAX_CONTEUDO_DE_MENSAGEM = 100_000

/**
 * Corpo OpenAI-compatible de `POST /api/ai/llm/chat/completions`.
 *
 * `strictObject` (recusa campo desconhecido) é a parte que importa: com `.strip()` o campo
 * estranho seria só descartado, mas o achado é justamente que o cliente ditava o pedido ao
 * provedor — `logprobs`, `n`, `tools`, `response_format` e qualquer parâmetro caro entravam de
 * carona. Recusar em vez de descartar torna a ampliação do contrato uma decisão, não um acidente.
 *
 * `max_tokens` NÃO tem teto aqui de propósito: quem o impõe é o clamp de 4096 do proxy (S-07),
 * que também cobre a ausência do campo. Recusar 999_999 com 400 quebraria clientes que hoje
 * mandam um número grande e recebem a resposta clampada.
 */
export const llmChatCompletionsSchema = z.strictObject({
  model: z.string().min(1).max(200).optional(),
  messages: z
    .array(
      z.strictObject({
        role: z.enum(['system', 'developer', 'user', 'assistant']),
        content: z.string().max(MAX_CONTEUDO_DE_MENSAGEM),
      }),
    )
    .min(1)
    .max(MAX_MENSAGENS_DE_CHAT),
  temperature: z.number().min(0).max(2).optional(),
  top_p: z.number().min(0).max(1).optional(),
  max_tokens: z.number().int().min(1).optional(),
  stream: z.boolean().optional(),
})

/**
 * Corpo de `POST /api/ai/providers/test`. `baseUrl` é opcional porque `credentialId` a substitui
 * (e, com credencial, o host vem EXCLUSIVAMENTE dela — ver S-01 em `ai/proxy.ts`); a ausência dos
 * dois continua sendo o 400 "baseUrl ausente" que a rota já respondia.
 */
export const providerTestSchema = z.strictObject({
  baseUrl: z.string().max(2_048).url().optional(),
  apiKey: z.string().max(1_000).optional(),
  model: z.string().max(200).optional(),
  credentialId: z.string().max(128).optional(),
})

/**
 * Cabeçalhos de `POST /api/ai/stt`. Os dois viajavam sem checagem alguma até o `FormData` do
 * provedor: `x-model` escolhia (e pagava) o modelo, e `x-language` entrava no campo `language`.
 * `.strip()` — e não `strictObject` — porque o que se valida aqui é um recorte de `req.headers`,
 * que sempre traz dezenas de cabeçalhos alheios.
 *
 * O formato do modelo espelha o que os provedores OpenAI-compatible aceitam (`whisper-large-v3`,
 * `openai/whisper-1`); o do idioma reusa a regra de `x-src-lang` acima.
 */
export const sttHeadersSchema = z
  .object({
    'x-model': z
      .string()
      .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$/)
      .optional(),
    'x-language': z
      .string()
      .regex(/^[A-Za-z-]{2,20}$/)
      .optional(),
  })
  .strip()

/**
 * Valida sem responder: o dado, ou a PRIMEIRA razão legível — o texto do 400 de `parseOr400`. Existe
 * para quem não fala com `res` (o núcleo de IA, Fase F) dar a mesma mensagem que a rota dava.
 */
export function parseOuMotivo<T>(
  schema: z.ZodType<T>,
  body: unknown,
): { ok: true; data: T } | { ok: false; error: string } {
  const r = schema.safeParse(body ?? {})
  if (r.success) return { ok: true, data: r.data }
  const first = r.error.issues[0]
  return { ok: false, error: `payload inválido: ${first?.path?.join('.') || '?'} — ${first?.message || 'malformado'}` }
}

/**
 * Valida e responde 400 com a PRIMEIRA razão legível quando o payload não passa.
 * Devolve `null` nesse caso — o handler deve retornar imediatamente.
 */
export function parseOr400<T>(schema: z.ZodType<T>, body: unknown, res: Response): T | null {
  const r = parseOuMotivo(schema, body)
  if (r.ok === true) return r.data
  res.status(400).json({ error: r.error })
  return null
}

/**
 * `PUT /api/anki/perfis/:hash` (openspec `motor-anki-mapeador` 3.3): o perfil de mapeamento na conta. O hash é o da estrutura
 * (16 hexadecimais, o mesmo de `hashDaEstrutura`); os papéis são os mesmos do remapear, de 2 a 200 campos.
 */
export const ankiPerfilHashParamSchema = z.object({ hash: z.string().regex(/^[0-9a-f]{16}$/) }).strip()
export const ankiPerfilSchema = z.object({ papeis: z.array(z.enum(PAPEIS_DO_REMAPEAR)).min(2).max(200) }).strip()
