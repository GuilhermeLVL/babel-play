-- A MEDIÇÃO DE USO DA FASE 0 (openspec `economia-de-uso`, tarefas 1.1 e 1.2), só EXPAND: duas tabelas de CONTAGEM, sem
-- `user_id` e sem texto livre, como `gasto_de_ia` (conta do serviço, fora de `TABELAS_DO_TITULAR`).
--   `medicao_de_uso_diaria`: (dia, dimensão, valor) → quantas PESSOAS-DIA caíram ali. O relato de cada pessoa é somado na
--     hora e some; ninguém é guardado. A dedução de "já relatou hoje" fica em `usage_counters` (métrica do dia, podada em 3 dias).
--     SEM coluna de horário: a hora exata da escrita, cruzada com a marca em `usage_counters`, ligaria a conta às células.
--     A leitura só publica blocos fixos de 28 dias, suprimidos e arredondados (`src/core/economia/medicaoDeUso.ts`).
--   `gasto_de_ia_por_nivel`: (dia UTC, categoria) → microdólares, chamadas e unidades (tokens, segundos de áudio ou caracteres)
--     por nível da tradução (`rapida`, `nuance`, `polimento`), voz natural e STT. Sem pessoa nenhuma.
-- Só escrevem com a flag `medicao_de_uso` ligada (PG 0054); desligada, nada é gravado. Par SQLite: nenhum (só Postgres, como
-- `opcoes_da_revisao`). RLS e REVOKE como em 0005: o PostgREST do Supabase não pode enxergá-las com a chave `anon`.
-- REVERSÃO: `DROP TABLE "medicao_de_uso_diaria"; DROP TABLE "gasto_de_ia_por_nivel"` (só contagens agregadas; nada de titular
--   se perde). Antes, desligar `medicao_de_uso`.
CREATE TABLE "medicao_de_uso_diaria" (
	"dia" text NOT NULL,
	"dimensao" text NOT NULL,
	"valor" text NOT NULL,
	"pessoas" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "medicao_de_uso_diaria_dia_dimensao_valor_pk" PRIMARY KEY("dia","dimensao","valor")
);
--> statement-breakpoint
CREATE TABLE "gasto_de_ia_por_nivel" (
	"dia" text NOT NULL,
	"categoria" text NOT NULL,
	"micro_usd" bigint DEFAULT 0 NOT NULL,
	"chamadas" bigint DEFAULT 0 NOT NULL,
	"unidades" bigint DEFAULT 0 NOT NULL,
	"atualizado_em" bigint NOT NULL,
	CONSTRAINT "gasto_de_ia_por_nivel_dia_categoria_pk" PRIMARY KEY("dia","categoria")
);
--> statement-breakpoint
ALTER TABLE "medicao_de_uso_diaria" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "gasto_de_ia_por_nivel" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE medicao_de_uso_diaria FROM anon, authenticated';
    EXECUTE 'REVOKE ALL ON TABLE gasto_de_ia_por_nivel FROM anon, authenticated';
  END IF;
END $$;
