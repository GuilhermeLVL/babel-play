/**
 * REGRA ESTÁTICA (revisão de segurança da onda B, achado 8): toda tabela do Postgres com coluna `user_id` está em `TABELAS_DO_TITULAR`
 * (exportação e exclusão da conta, LGPD art. 18) ou em `EXCECOES_DO_TITULAR`, com o motivo escrito.
 *
 * Duas fontes, porque cada uma tem um ponto cego:
 *  - o SCHEMA Drizzle, pelo NOME DA COLUNA no banco. A conferência antiga olhava a CHAVE do objeto (`'userId' in colunas`): uma tabela
 *    com `dono: text('user_id')` passava calada;
 *  - as MIGRAÇÕES do Postgres, lidas do SQL: uma tabela criada só por migração, sem par no `schema.ts`, não aparece no schema.
 *
 * Cada fonte acusa uma violação PLANTADA: uma regra que nunca reprova nada não protege ninguém.
 */
import { getTableColumns } from 'drizzle-orm'
import { pgTable, text } from 'drizzle-orm/pg-core'
import { describe, expect, it } from 'vitest'

import {
  EXCECOES_DO_TITULAR,
  TABELAS_DO_TITULAR_NO_BANCO,
  tabelasComUserIdNoModulo,
  tabelasDoTitularDescobertas,
} from '../../server/db/repositories/conta'
import * as schema from '../../server/db/schema'
import { sqlDasMigracoesPg, tabelasComUserIdNasMigracoes } from './_tabelasNasMigracoes'

describe('regra: tabela com user_id é do titular ou exceção justificada', () => {
  it('o schema Drizzle (pelo nome da coluna) não tem tabela com user_id descoberta', () => {
    const comUserId = tabelasComUserIdNoModulo(schema)
    // Sanidade: a leitura acha as tabelas que importam (senão "nada descoberto" seria trivial).
    expect(comUserId).toEqual(
      expect.arrayContaining([
        'vocab_cards',
        'uso_creditos_eventos',
        'uso_creditos_pedidos',
        'anki_perfis_de_mapeamento',
      ]),
    )
    expect(tabelasDoTitularDescobertas(comUserId)).toEqual([])
  })

  it('as migrações do Postgres não deixam tabela com user_id descoberta', () => {
    const comUserId = tabelasComUserIdNasMigracoes(sqlDasMigracoesPg())
    // As duas fontes concordam hoje: o leitor de SQL acha exatamente as tabelas do schema (nem uma a mais, nem uma a menos).
    expect(comUserId).toEqual(tabelasComUserIdNoModulo(schema))
    expect(comUserId).toEqual(
      expect.arrayContaining(['sessions', 'uso_creditos_eventos', 'uso_creditos_pedidos', 'anki_perfis_de_mapeamento']),
    )
    expect(tabelasDoTitularDescobertas(comUserId)).toEqual([])
  })

  it('as três tabelas novas desde a main (créditos de uso e perfis do Anki) estão na exportação e na exclusão', () => {
    for (const t of ['uso_creditos_eventos', 'uso_creditos_pedidos', 'anki_perfis_de_mapeamento']) {
      expect(TABELAS_DO_TITULAR_NO_BANCO, t).toContain(t)
    }
  })

  it('toda exceção tem motivo escrito e não repete uma tabela da lista', () => {
    for (const [tabela, motivo] of Object.entries(EXCECOES_DO_TITULAR)) {
      expect(motivo.trim().length, `motivo de ${tabela}`).toBeGreaterThan(40)
      expect(TABELAS_DO_TITULAR_NO_BANCO, tabela).not.toContain(tabela)
    }
  })

  it('acusa a violação plantada no schema: coluna user_id sob outra chave', () => {
    const plantada = pgTable('planta_do_titular', { id: text('id').primaryKey(), dono: text('user_id') })
    // O ponto cego da conferência antiga: a chave do objeto não é `userId`.
    expect('userId' in getTableColumns(plantada)).toBe(false)
    const comUserId = tabelasComUserIdNoModulo({ ...schema, plantada })
    expect(comUserId).toContain('planta_do_titular')
    expect(tabelasDoTitularDescobertas(comUserId)).toEqual(['planta_do_titular'])
  })

  it('acusa a violação plantada nas migrações: tabela criada só por SQL, e coluna somada depois', () => {
    const plantadas = [
      ...sqlDasMigracoesPg(),
      `-- uma migração nova que esqueceu a LGPD; "user_id" num comentário não conta
CREATE TABLE IF NOT EXISTS "planta_sql" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "planta_sql_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id")
);
--> statement-breakpoint
CREATE TABLE "planta_sem_dono" ("id" text PRIMARY KEY NOT NULL);
--> statement-breakpoint
ALTER TABLE "planta_sem_dono" ADD COLUMN "user_id" text;
--> statement-breakpoint
CREATE TABLE "planta_apagada" ("user_id" text);
--> statement-breakpoint
DROP TABLE "planta_apagada";`,
    ]
    const comUserId = tabelasComUserIdNasMigracoes(plantadas)
    expect(tabelasDoTitularDescobertas(comUserId)).toEqual(['planta_sem_dono', 'planta_sql'])
  })
})
