-- A FAMÍLIA (openspec `economia-de-uso`, tarefa 2.10), só EXPAND: duas tabelas novas, nenhuma existente é tocada.
--   `familia_membros`: uma linha por MENOR no grupo do responsável (`user_id` = responsável, `membro_user_id` = menor) com o
--     teto diário de nuvem dele em minutos (padrão 30). O menor está em UM grupo só (índice único). O limite de pessoas
--     (5 contando o responsável) é conferido na própria instrução de inserção (`server/db/repositories/familia.ts`).
--   `familia_atividade_dia`: três CONTAGENS por menor e dia (minutos de Ao vivo, revisões, metas do dia), sem coluna de
--     texto: é o que alimenta o resumo semanal do responsável. Apagada com a conta do menor e podada em 14 dias.
-- As duas têm `user_id` (titular) e entram em `TABELAS_DO_TITULAR` (exportação e exclusão da conta). Par SQLite: nenhum (só
-- Postgres, como `medicao_de_uso_diaria`; o self-host não tem Família). Reservada: PG 0067 a 0069, SQLite 0105 a 0107.
-- RLS e REVOKE como em 0061: o PostgREST do Supabase não pode enxergá-las com a chave `anon`.
-- REVERSÃO: `DROP TABLE "familia_membros"; DROP TABLE "familia_atividade_dia"` (o vínculo com o responsável e o resto da
--   conta não dependem delas). Antes, desligar `venda_familia`.
CREATE TABLE "familia_atividade_dia" (
	"user_id" text NOT NULL,
	"dia" text NOT NULL,
	"ao_vivo_min" bigint DEFAULT 0 NOT NULL,
	"revisoes" bigint DEFAULT 0 NOT NULL,
	"metas" bigint DEFAULT 0 NOT NULL,
	"atualizado_em" bigint NOT NULL,
	CONSTRAINT "familia_atividade_dia_user_id_dia_pk" PRIMARY KEY("user_id","dia")
);
--> statement-breakpoint
CREATE TABLE "familia_membros" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"membro_user_id" text NOT NULL,
	"teto_nuvem_min" bigint DEFAULT 30 NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_familia_membro" ON "familia_membros" USING btree ("membro_user_id");--> statement-breakpoint
CREATE INDEX "idx_familia_responsavel" ON "familia_membros" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "familia_atividade_dia" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "familia_membros" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE familia_atividade_dia FROM anon, authenticated';
    EXECUTE 'REVOKE ALL ON TABLE familia_membros FROM anon, authenticated';
  END IF;
END $$;
