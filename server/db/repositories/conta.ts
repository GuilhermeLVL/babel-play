/**
 * A CONTA INTEIRA — exportação e exclusão (LGPD art. 18, F5-03 da auditoria).
 *
 * Os demais repositórios respondem "os dados DESTE domínio"; este responde "TODOS os dados desta
 * pessoa", que é a pergunta que a LGPD faz. Por isso ele é o único que enxerga o schema inteiro:
 * uma tabela esquecida aqui é dado do titular que sobrevive a um pedido de exclusão.
 *
 * `profiles` entra apenas pelas linhas do usuário — as builtin têm `user_id` NULL e são globais
 * (mesma exceção documentada em `tenancy.ts`); um filtro por `user_id` já as preserva.
 */
import { and, eq, getTableColumns, getTableName, inArray, is, sql } from 'drizzle-orm'
import { PgTable } from 'drizzle-orm/pg-core'

import type { UserId } from '../../lib/authContext'
import { db, travarUsuario } from '../db'
import { type InstrucaoDeBatch, rodarLote } from '../lotes'
import * as schema from '../schema'
import {
  admissaoDeIa,
  agregadosDiarios,
  ankiDecks,
  ankiImports,
  ankiNotes,
  ankiPerfisDeMapeamento,
  anotacoesDeLeitura,
  anunciosPremiados,
  billingEvents,
  convidados,
  creditPurchases,
  creditSpends,
  estadoDaConta,
  estadoDosAgregados,
  estadoPorItem,
  exerciseResults,
  familiaAtividadeDia,
  familiaMembros,
  ganhosDeMinutos,
  glossario,
  idadesDeclaradas,
  opcoesDaRevisao,
  palavrasMarcadas,
  palavrasVistas,
  presencas,
  providerCredentials,
  reviewLogs,
  secrets,
  seedCredits,
  seedSpends,
  sessions,
  settings,
  subscriptions,
  testesPremium,
  usageCounters,
  userInterests,
  users,
  usoCreditosEventos,
  usoCreditosPedidos,
  utterances,
  versoesDeDados,
  vinculosDeResponsavel,
  vocabCards,
  vocabOccurrences,
} from '../schema'
import { chaveDeVoo, TIPOS_DE_IA } from './admissaoDeIa'
import { agregadosRepo } from './agregados'

/**
 * Toda tabela com `user_id` do titular. `secrets` e `users` são tratadas à parte (chave própria).
 *
 * A ORDEM É FILHO ANTES DE PAI, e agora ela é obrigatória: com as FOREIGN KEY declaradas (F0-04),
 * o DELETE de `sessions` antes do de `utterances` viola a constraint e o lote inteiro sobe erro.
 * `memoryEmbeddings` saiu da lista junto com a tabela (F1-05), e `analyses`, `profiles`,
 * `ankiMedia` e `ankiNoteMedia` saíram pelo mesmo motivo na 0026.
 *
 * A LISTA CONTINUA ESCRITA À MÃO — a ordem de FK não se deduz do schema sem um grafo — mas deixou
 * de ser a única fonte: `conferirCobertura()` abaixo compara com o schema no carregamento do
 * módulo e `tests/integration/tabelas-do-titular.test.ts` faz o mesmo no CI. A auditoria de
 * 2026-09-07 (achado A06) encontrou SEIS tabelas com `user_id` fora daqui (`seed_credits`,
 * `credit_purchases`, `credit_spends`, `presencas`, `anki_media`, `anki_note_media`): créditos,
 * presenças e mídia do baralho sobreviviam a `DELETE /api/me`, e a exportação não os mostrava.
 * Uma lista à mão sem conferência é exatamente como isso acontece de novo.
 */
const TABELAS_DO_TITULAR: ReadonlyArray<readonly [string, any]> = [
  ['vocabOccurrences', vocabOccurrences],
  ['reviewLogs', reviewLogs],
  ['exerciseResults', exerciseResults],
  ['utterances', utterances],
  /* O ACERVO ANKI ENTRA AQUI, E ANTES DE `vocabCards` — não é ordem alfabética, é a FOREIGN KEY.
     `anki_notes.projected_card_id` referencia `vocab_cards`, e com `foreign_keys = ON` apagar o
     cartão antes da nota derruba o lote INTEIRO: o pedido de exclusão falharia com erro de
     constraint, e a promessa da LGPD viraria a mesma promessa não cumprida que este arquivo
     existe para consertar. Esquecer as três tabelas seria pior ainda em silêncio — o baralho
     importado (com o conteúdo que a pessoa escolheu trazer) sobreviveria ao pedido de eliminação. */
  ['ankiNotes', ankiNotes],
  ['ankiImports', ankiImports],
  ['ankiDecks', ankiDecks],
  ['vocabCards', vocabCards],
  /* O índice das palavras vistas (migração PG 0012): derivado das falas, filho de `sessions` (FK com
     CASCADE). Antes dela, como toda filha — o CASCADE o levaria junto, mas a lista é também a da
     EXPORTAÇÃO, e o relatório da exclusão conta as linhas por tabela. */
  ['palavrasVistas', palavrasVistas],
  ['sessions', sessions],
  ['settings', settings],
  ['userInterests', userInterests],
  // Antes de `secrets` (apagada fora do laço): é a filha de `secret_ref`.
  ['providerCredentials', providerCredentials],
  // Os dois lados de cada moeda: sem FK entre si, mas são dado do titular como qualquer outro.
  ['seedSpends', seedSpends],
  ['seedCredits', seedCredits],
  ['creditPurchases', creditPurchases],
  ['creditSpends', creditSpends],
  ['presencas', presencas],
  ['subscriptions', subscriptions],
  /* Eventos de cobrança apontam para o titular quando o provedor identifica o pagador. São
     auditoria, mas auditoria COM o id da pessoa — e o pedido de eliminação alcança isso também. A
     idempotência do webhook não sofre: o evento de uma conta apagada não tem mais a quem promover. */
  ['billingEvents', billingEvents],
  ['usageCounters', usageCounters],
  /* O vínculo com o responsável é do MENOR (o titular): convite, aceite e o consentimento
     específico registrado. Sai com a conta do menor, como todo dado dele. */
  ['vinculosDeResponsavel', vinculosDeResponsavel],
  ['idadesDeclaradas', idadesDeclaradas],
  /* Fase 7: o registro do convidado com nuvem (id anônimo + IP pseudonimizado do dia). Sai com a
     conta como o resto — a conversão mantém o id, então a linha passa a ser da conta convertida. */
  ['convidados', convidados],
  /* Revisão de 27/09 das recompensas v2: o fuso gravado e o aviso do reembolso (migração 0037). */
  ['estadoDaConta', estadoDaConta],
  /* O razão dos ganhos de Ao vivo por estudo (migração 0064, economia-de-uso 2.7): só o resultado e o minuto creditado. */
  ['ganhosDeMinutos', ganhosDeMinutos],
  /* Os créditos de uso (migração 0070, economia-de-uso fase 3): pedidos e razão por eventos. Do titular; saem com a conta. */
  ['usoCreditosPedidos', usoCreditosPedidos],
  ['usoCreditosEventos', usoCreditosEventos],
  /* D3 da Fase D: o glossário pessoal da Tradução Nuance (migração 0042) — as traduções que a pessoa
     fixou. Sem FOREIGN KEY para ninguém: a posição na lista não importa. */
  ['glossario', glossario],
  /* C6: o teste de 3 dias do Premium (início e fim) é da conta e sai com ela. A MARCA do teste
     (`marcas_de_teste`, o HMAC do e-mail) NÃO entra aqui de propósito: não tem `user_id` e existe
     para sobreviver à exclusão — senão apagar e recriar a conta renovaria o teste. Ver o schema. */
  ['testesPremium', testesPremium],
  /* As exibições do anúncio premiado (migração 0006): os tetos do dia e o bônus de nuvem do mês. */
  ['anunciosPremiados', anunciosPremiados],
  /* As anotações do leitor (migração 0013): grifos, notas e palavras salvas de cada livro, com a citação
     curta (≤ 500 caracteres). Sem FOREIGN KEY: o livro não é linha do banco (o arquivo nunca sobe). */
  ['anotacoesDeLeitura', anotacoesDeLeitura],
  /* As palavras marcadas sem cartão (migração 0027): "Já sei" e "Ignorar". Sem FOREIGN KEY para ninguém. */
  ['palavrasMarcadas', palavrasMarcadas],
  /* As opções da revisão na conta (migração 0035, provisória): limites diários, ordem, tipo e meta de retenção. */
  ['opcoesDaRevisao', opcoesDaRevisao],
  /* A Família (migração PG 0067): o grupo do RESPONSÁVEL (`user_id` dele) e as três contagens por dia do MENOR. Sem
     FOREIGN KEY. A linha do menor no grupo de OUTRA pessoa (`membro_user_id`) sai em `excluir`, à parte. */
  ['familiaMembros', familiaMembros],
  ['familiaAtividadeDia', familiaAtividadeDia],
  /* Os perfis de mapeamento do Anki na conta (migração PG 0072): hash da estrutura e papéis, nenhum conteúdo de nota. */
  ['ankiPerfisDeMapeamento', ankiPerfisDeMapeamento],
  /* A contabilidade derivada (versões dos dados, agregados diários e estado por item): sem FOREIGN
     KEY para ninguém, mas com o id do titular. Por ÚLTIMO, depois das tabelas brutas, porque os
     gatilhos delas mexem nestas a cada DELETE. Os DELETEs incondicionais em `excluir` (depois do
     laço) pegam a linha que um gatilho recriar no meio do lote. */
  ['versoesDeDados', versoesDeDados],
  ['agregadosDiarios', agregadosDiarios],
  ['estadoPorItem', estadoPorItem],
  ['estadoDosAgregados', estadoDosAgregados],
]

/** Os nomes, para o teste de invariante e para quem precise listar sem tocar nas tabelas. */
export const NOMES_DAS_TABELAS_DO_TITULAR: readonly string[] = TABELAS_DO_TITULAR.map(([n]) => n)

/**
 * Tabelas com `user_id` que a exclusão trata FORA do laço, com chave própria: `secrets` é
 * alcançada pela `secret_ref` das credenciais E pelo `user_id` (ver `refsDeSegredo`), e apagada
 * depois de `providerCredentials` por causa da FOREIGN KEY. `travas` não tem `user_id` (a chave é
 * `u:<userId>`): está aqui só como DOCUMENTAÇÃO — `conferirCobertura` olha apenas tabelas com `user_id`
 * e não é afetada por ela. A exclusão a apaga por último, com chave própria (ver `excluir`); a limpeza
 * diária (`limpezaDiaria.ts`) poda as chaves `u:` que sobrarem de quem não existe mais em `users`.
 * `admissao_de_ia` também não tem `user_id`: a vaga em voo leva o id na chave (`voo:<id>:<tipo>`) e sai
 * na exclusão, com chave própria; o resto da tabela (baldes por provedor) não é de ninguém.
 */
export const EXCECOES_DO_TITULAR: Readonly<Record<string, string>> = {
  secrets:
    'Chave própria: alcançada pela `secret_ref` das credenciais e pelo `user_id`, apagada depois de `provider_credentials` (FOREIGN KEY); a exportação leva só o metadado.',
  travas:
    'Sem `user_id`: a chave é `u:<id>`, apagada por último na exclusão (o próprio lote a segura) e podada pela limpeza diária.',
  admissao_de_ia:
    'Sem `user_id`: a vaga em voo leva o id na chave (`voo:<id>:<tipo>`), apagada na exclusão por chave exata; o resto da tabela não é de ninguém.',
}

/** Os nomes NO BANCO das exceções, na ordem acima (o teste de invariante confere a lista). */
export const TABELAS_TRATADAS_A_PARTE: readonly string[] = Object.keys(EXCECOES_DO_TITULAR)

/** Os nomes NO BANCO das tabelas de `TABELAS_DO_TITULAR` (a regra estática compara com o schema e com as migrações por eles). */
export const TABELAS_DO_TITULAR_NO_BANCO: readonly string[] = TABELAS_DO_TITULAR.map(([, t]) =>
  getTableName(t as PgTable),
)

/**
 * As tabelas (nome NO BANCO) de um módulo de schema que têm uma coluna `user_id`. Pelo NOME DA COLUNA, não pela chave do objeto:
 * `dono: text('user_id')` é dado do titular igual, e a conferência antiga (`'userId' in colunas`) a deixava passar (revisão de
 * segurança da onda B, achado 8).
 */
export function tabelasComUserIdNoModulo(modulo: Record<string, unknown>): string[] {
  return Object.values(modulo)
    .filter((v): v is PgTable => is(v, PgTable))
    .filter((t) => Object.values(getTableColumns(t)).some((c) => c.name === 'user_id'))
    .map((t) => getTableName(t))
    .sort()
}

/**
 * A REGRA: toda tabela com `user_id` está em `TABELAS_DO_TITULAR` (exportação e exclusão) ou em `EXCECOES_DO_TITULAR`, com o motivo
 * escrito. Devolve as que faltam (nome no banco). Usada no carregamento deste módulo e por `tests/seguranca/regra-tabelas-do-titular`,
 * que também a aplica às tabelas criadas pelas migrações do Postgres.
 */
export function tabelasDoTitularDescobertas(comUserId: readonly string[]): string[] {
  return comUserId.filter((n) => !TABELAS_DO_TITULAR_NO_BANCO.includes(n) && !(n in EXCECOES_DO_TITULAR))
}

/**
 * Falha ALTO no carregamento se o schema tiver tabela com `user_id` fora da lista. Melhor um
 * servidor que não sobe com o nome da tabela no erro do que uma exclusão que "funciona" e deixa
 * a tabela nova para trás.
 */
function conferirCobertura(): void {
  const faltando = tabelasDoTitularDescobertas(tabelasComUserIdNoModulo(schema))
  if (faltando.length) {
    throw new Error(`conta.ts: tabelas com user_id fora de TABELAS_DO_TITULAR: ${faltando.join(', ')}`)
  }
}
conferirCobertura()

/**
 * O rate limit grava em `usage_counters` com o prefixo `u:` (`server/lib/rateLimitStore.ts`),
 * fora do `WHERE user_id = ?` comum. É pouco dado, mas é dado do titular — e ficava para trás.
 */
function chavesDoTitular(nome: string, userId: UserId): string[] {
  return nome === 'usageCounters' ? [userId, `u:${userId}`] : [userId]
}

export interface ExportacaoDaConta {
  /**
   * Versão do formato do arquivo. Muda quando a forma do JSON mudar. As quatro tabelas derivadas
   * (`versoesDeDados`, `agregadosDiarios`, `estadoPorItem`, `estadoDosAgregados`) entraram na
   * migração para o Postgres SEM subir o formato: é acréscimo de chaves, quem lia o formato 1 segue lendo.
   */
  formato: number
  exportadoEm: number
  userId: string
  usuario: Record<string, unknown> | null
  /** Uma chave por tabela, com as linhas cruas (inclusive as soft-deletadas, que ainda existem). */
  dados: Record<string, unknown[]>
  /** Nomes dos arquivos de áudio referenciados pelas sessões (o binário não vai no JSON). */
  arquivosDeMidia: string[]
}

export interface RelatorioDeExclusao {
  linhasPorTabela: Record<string, number>
  totalDeLinhas: number
}

/**
 * Só o METADADO da credencial. A lista de campos é explícita (e não um spread com omissão) para
 * que uma coluna nova no schema não entre na exportação por acidente.
 */
function credencialSemSegredo(c: typeof providerCredentials.$inferSelect) {
  return {
    id: c.id,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    deletedAt: c.deletedAt,
    label: c.label,
    kind: c.kind,
    baseUrl: c.baseUrl,
    defaultModel: c.defaultModel,
    temSegredo: !!c.secretRef,
  }
}

/**
 * As `ref` de segredo do titular, incluindo as de credenciais já soft-deletadas (o segredo
 * continua lá). Duas fontes: a `secret_ref` da credencial e — desde F3-04 — o `secrets.user_id`,
 * que alcança o segredo cuja credencial já foi apagada fisicamente e que antes ficava órfão e
 * inalcançável para sempre.
 */
async function refsDeSegredo(userId: UserId): Promise<string[]> {
  const [porCredencial, porDono] = await Promise.all([
    db
      .select({ ref: providerCredentials.secretRef })
      .from(providerCredentials)
      .where(eq(providerCredentials.userId, userId)),
    db.select({ ref: secrets.ref }).from(secrets).where(eq(secrets.userId, userId)),
  ])
  return [...new Set([...porCredencial, ...porDono].map((l) => l.ref).filter((r): r is string => !!r))]
}

function arquivosEmMeta(linhas: { meta: string | null }[]): string[] {
  const nomes: string[] = []
  for (const s of linhas) {
    if (!s.meta) continue
    try {
      const m = JSON.parse(s.meta) as Record<string, unknown>
      if (typeof m.audioFile === 'string' && m.audioFile) nomes.push(m.audioFile)
    } catch {
      /* meta ilegível não pode impedir a exclusão do resto da conta */
    }
  }
  return [...new Set(nomes)]
}

/** Os nomes dos clipes dos cartões do titular (inclusive de cartão já removido: o objeto continua lá até sair). */
async function clipesDosCartoes(userId: UserId): Promise<string[]> {
  const r = await db
    .select({ chave: vocabCards.audioChave })
    .from(vocabCards)
    .where(and(eq(vocabCards.userId, userId), sql`${vocabCards.audioChave} IS NOT NULL`))
  return r.flatMap((x) => (x.chave ? [x.chave] : []))
}

export const contaRepo = {
  /**
   * Os arquivos de mídia do titular. Sem filtro de `deleted_at`: uma sessão soft-deletada cujo
   * arquivo resistiu à remoção (P1-9) ainda tem o áudio no disco, e ele é dado do titular.
   */
  async midia(userId: UserId): Promise<string[]> {
    const linhas = await db.select({ meta: sessions.meta }).from(sessions).where(eq(sessions.userId, userId))
    return [...arquivosEmMeta(linhas), ...(await clipesDosCartoes(userId))]
  },

  /**
   * Tudo o que o sistema guarda sobre o titular, em JSON.
   *
   * Segredos saem como METADADO: `value_encrypted` nunca é selecionado, então o valor (cifrado ou
   * decifrado) não tem como sair por aqui nem por engano — exportar uma chave de API por um
   * endpoint de leitura seria o mesmo vazamento que o proxy existe para impedir (S-01).
   */
  async exportar(userId: UserId): Promise<ExportacaoDaConta> {
    const dados: Record<string, unknown[]> = {}
    for (const [nome, tabela] of TABELAS_DO_TITULAR) {
      const linhas = await db
        .select()
        .from(tabela)
        .where(inArray(tabela.userId, chavesDoTitular(nome, userId)))
      /* `TABELAS_DO_TITULAR` é heterogênea, então `linhas` chega como a união das linhas de todas
         as tabelas; dentro do ramo já sabemos QUAL tabela é, e o cast só diz isso ao compilador. */
      dados[nome] =
        nome === 'providerCredentials'
          ? (linhas as (typeof providerCredentials.$inferSelect)[]).map(credencialSemSegredo)
          : linhas
    }

    const refs = await refsDeSegredo(userId)
    dados.secrets = refs.length
      ? (
          await db
            .select({ ref: secrets.ref, createdAt: secrets.createdAt, updatedAt: secrets.updatedAt })
            .from(secrets)
            .where(inArray(secrets.ref, refs))
        ).map((s) => ({ ...s, temValor: true }))
      : []

    const conta = await db.select().from(users).where(eq(users.id, userId)).limit(1)

    return {
      formato: 1,
      exportadoEm: Date.now(),
      userId,
      usuario: conta[0] ?? null,
      dados,
      /* Os clipes de áudio dos cartões na conta (openspec `cartao-com-audio-do-trecho` 3.2) entram pelo NOME; o binário é
         `GET /api/vocab/:id/audio`, como o áudio da sessão. */
      arquivosDeMidia: [
        ...arquivosEmMeta((dados.sessions ?? []) as { meta: string | null }[]),
        ...((dados.vocabCards as { audioChave?: string | null }[] | undefined) ?? []).flatMap((c) =>
          c.audioChave ? [c.audioChave] : [],
        ),
      ],
    }
  },

  /**
   * Apaga a conta. DELETE FÍSICO em todas as tabelas — não soft delete.
   *
   * Soft delete é o mecanismo de sync do projeto, não de exclusão: uma linha com `deleted_at`
   * continua com o texto, o áudio transcrito e o e-mail da pessoa dentro do banco. Para um pedido
   * de eliminação (LGPD art. 18, VI) isso é a mesma promessa não cumprida do P1-9 — confirmar o
   * que não aconteceu.
   *
   * As refs de segredo são coletadas ANTES, e tudo vai num lote (`rodarLote`: uma transação, em
   * sequência), com os filhos antes dos pais para não esbarrar nas FOREIGN KEY.
   *
   * A contagem é feita por SELECT antes do DELETE, e não pelo `rowsAffected` do driver, pelo mesmo
   * motivo de `backfillNullOwner`: o relatório do que foi apagado não pode depender do driver.
   */
  async excluir(userId: UserId): Promise<RelatorioDeExclusao> {
    const refs = await refsDeSegredo(userId)
    const linhasPorTabela: Record<string, number> = {}
    const instrucoes: InstrucaoDeBatch[] = []

    /* A FAMÍLIA, ANTES do laço: o RESPONSÁVEL que sai leva as contagens dos menores do grupo (que ficariam soltas) e
       isto precisa ler o grupo antes de o laço apagá-lo; o MENOR que sai apaga a própria linha no grupo de OUTRA
       pessoa (`membro_user_id`). Sem FOREIGN KEY: a ordem só importa por causa da leitura. */
    instrucoes.push((tx) =>
      tx.execute(sql`DELETE FROM familia_atividade_dia WHERE user_id IN
        (SELECT membro_user_id FROM familia_membros WHERE user_id = ${userId})`),
    )
    instrucoes.push((tx) => tx.execute(sql`DELETE FROM familia_membros WHERE membro_user_id = ${userId}`))

    for (const [nome, tabela] of TABELAS_DO_TITULAR) {
      const chaves = chavesDoTitular(nome, userId)
      const linhas = await db.select({ dono: tabela.userId }).from(tabela).where(inArray(tabela.userId, chaves))
      linhasPorTabela[nome] = linhas.length
      if (linhas.length) instrucoes.push((tx) => tx.delete(tabela).where(inArray(tabela.userId, chaves)))
    }

    const segredos = refs.length
      ? await db.select({ ref: secrets.ref }).from(secrets).where(inArray(secrets.ref, refs))
      : []
    linhasPorTabela.secrets = segredos.length
    if (segredos.length) instrucoes.push((tx) => tx.delete(secrets).where(inArray(secrets.ref, refs)))

    /* AS VERSÕES DOS DADOS (migração 0032) — contabilidade interna, fora do schema e do relatório,
       mas com o id do titular. Vem DEPOIS das tabelas acima porque os gatilhos delas recriam a
       linha a cada DELETE; apagada aqui, no mesmo lote, não sobra nada com o id da pessoa. */
    instrucoes.push((tx) => tx.execute(sql`DELETE FROM versoes_de_dados WHERE user_id = ${userId}`))
    /* OS AGREGADOS DIÁRIOS E O ESTADO POR ITEM (migração 0053) — a mesma situação: contabilidade
       derivada, fora do schema, com o id do titular. Depois das tabelas brutas, pelo mesmo motivo
       (os gatilhos de `review_logs` e `exercise_results` mexem em `estado_dos_agregados`). */
    instrucoes.push(...agregadosRepo.instrucoesDeExclusao(userId))

    const conta = await db.select({ id: users.id }).from(users).where(eq(users.id, userId))
    linhasPorTabela.users = conta.length
    if (conta.length) instrucoes.push((tx) => tx.delete(users).where(eq(users.id, userId)))
    /* A TRAVA DO USUÁRIO (`u:<id>` em `travas`), por ÚLTIMO: o próprio lote a cria/trava no começo, e ela
       leva o id da pessoa. Apagar a linha que esta transação segura é legítimo; quem estiver esperando por
       ela refaz a inserção depois do COMMIT, sem erro. A poda da limpeza diária fica como rede. */
    instrucoes.push((tx) => tx.execute(sql`DELETE FROM travas WHERE chave = ${`u:${userId}`}`))
    /* AS VAGAS EM VOO DA ADMISSÃO DE IA (`voo:<id>:<tipo>` em `admissao_de_ia`): contador sem conteúdo, mas
       com o id da pessoa na chave. Chaves exatas, sem LIKE (um `%` ou `_` no id não alcança outra conta). */
    const voos = TIPOS_DE_IA.map((tipo) => chaveDeVoo(userId, tipo))
    instrucoes.push((tx) => tx.delete(admissaoDeIa).where(inArray(admissaoDeIa.chave, voos)))

    /* A trava do usuário primeiro: uma revisão ou rodada simultânea (que toma a mesma trava) não
       recria agregados nem versões depois dos DELETEs deste lote. */
    await rodarLote([(tx) => travarUsuario(tx, userId), ...instrucoes])

    return {
      linhasPorTabela,
      totalDeLinhas: Object.values(linhasPorTabela).reduce((a, b) => a + b, 0),
    }
  },
}
