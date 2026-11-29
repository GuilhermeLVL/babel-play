-- OS PERFIS DE MAPEAMENTO DO ANKI NA CONTA (openspec `motor-anki-mapeador` 3.3), só EXPAND: uma tabela nova, nenhuma existente é tocada.
--   `anki_perfis_de_mapeamento`: `(user_id, estrutura_hash) -> papeis` (JSON de texto com o papel de cada campo). Só o hash da estrutura
--   (16 hexadecimais) e nomes de papel: nenhum conteúdo de nota, nenhum nome de baralho. Entra em `TABELAS_DO_TITULAR` (exportação e
--   exclusão da conta). Par SQLite: nenhum (só Postgres, como `familia_membros`). Faixa reservada: PG 0089 a 0091.
-- RLS e REVOKE como em 0061 e 0067: o PostgREST do Supabase não pode enxergá-la com a chave `anon`.
-- REVERSÃO: `DROP TABLE "anki_perfis_de_mapeamento"` (o perfil local do aparelho continua valendo). Antes, desligar `anki_mapeador`.
CREATE TABLE "anki_perfis_de_mapeamento" (
	"user_id" text NOT NULL,
	"estrutura_hash" text NOT NULL,
	"papeis" text NOT NULL,
	"atualizado_em" bigint NOT NULL,
	CONSTRAINT "anki_perfis_de_mapeamento_user_id_estrutura_hash_pk" PRIMARY KEY("user_id","estrutura_hash")
);
--> statement-breakpoint
ALTER TABLE "anki_perfis_de_mapeamento" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE anki_perfis_de_mapeamento FROM anon, authenticated';
  END IF;
END $$;
