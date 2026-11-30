-- O QUE FICOU RESERVADO NA COTA pelo clipe do cartão (achado de segurança no teto de clipes por conta), só EXPAND: uma coluna anulável.
--   `audio_bytes` passa a ser SEMPRE o tamanho real do clipe (o teto de clipes por conta soma isto, com ou sem teto de armazenamento no plano);
--   `audio_reservado` guarda o que foi reservado na cota (0 em plano sem teto) e é o que se devolve ao apagar.
-- Linhas existentes: `audio_reservado` = `audio_bytes` (até aqui `audio_bytes` era o reservado). Em self-host as linhas antigas tinham 0 e continuam sem tamanho real.
-- REVERSAO: `ALTER TABLE vocab_cards DROP COLUMN audio_reservado` (o código anterior volta a ler `audio_bytes` como reservado).
ALTER TABLE "vocab_cards" ADD COLUMN "audio_reservado" integer;--> statement-breakpoint
UPDATE "vocab_cards" SET "audio_reservado" = "audio_bytes" WHERE "audio_chave" IS NOT NULL;
