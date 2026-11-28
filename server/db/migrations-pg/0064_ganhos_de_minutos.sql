-- OS GANHOS DE AO VIVO POR ESTUDO E A PERMISSÃO DE USAR CRÉDITOS (openspec `economia-de-uso`, tarefas 2.7 e 2.8), só EXPAND.
--   `ganhos_de_minutos`: o razão dos minutos de Ao vivo ganhos por RESULTADO (meta do dia, rodada com 80% ou mais, 20 revisões
--     certas). Um evento por ganho, idempotente por (user_id, ganho_id); o saldo do dia é a soma dos eventos do `dia`. Dado do titular
--     (entra em `TABELAS_DO_TITULAR`). Nenhuma coluna guarda duração, tempo de tela ou presença (Decreto 12.880/2026, art. 9º).
--     Só é escrita com a flag `ganhos_por_estudo` ligada (PG 0057); desligada, a tabela fica vazia.
--   `estado_da_conta.permite_creditos_de_uso`: a permissão de gastar créditos quando a franquia da nuvem acaba. NULL = nunca
--     perguntada; 1 = permitiu; 0 = recusou. Só tem efeito com `creditos_de_uso` ligada (PG 0060).
-- Par SQLite: nenhum (só Postgres, como `opcoes_da_revisao` e a 0061). RLS e REVOKE como em 0005: o PostgREST do Supabase não
-- pode enxergar a tabela com a chave `anon`.
-- REVERSÃO: `ALTER TABLE "estado_da_conta" DROP COLUMN "permite_creditos_de_uso"; DROP TABLE "ganhos_de_minutos"` (o razão é só de
--   minutos ganhos no dia, sem valor monetário; nada de dinheiro se perde). Antes, desligar `ganhos_por_estudo`.
CREATE TABLE "ganhos_de_minutos" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"user_id" text,
	"deleted_at" bigint,
	"ganho_id" text NOT NULL,
	"dia" text NOT NULL,
	"tipo" text NOT NULL,
	"minutos" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "estado_da_conta" ADD COLUMN "permite_creditos_de_uso" bigint;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_ganhos_de_minutos_user_ganho" ON "ganhos_de_minutos" USING btree ("user_id","ganho_id") WHERE "ganhos_de_minutos"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_ganhos_de_minutos_user_dia" ON "ganhos_de_minutos" USING btree ("user_id","dia");--> statement-breakpoint
ALTER TABLE "ganhos_de_minutos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE ganhos_de_minutos FROM anon, authenticated';
  END IF;
END $$;
