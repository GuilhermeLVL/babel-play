-- O QUE FICOU RESERVADO NA COTA pelo clipe do cartão: par SQLite da PG 0078. Só EXPAND: uma coluna anulável em `vocab_cards`.
-- REVERSAO: `ALTER TABLE vocab_cards DROP COLUMN audio_reservado;`
ALTER TABLE `vocab_cards` ADD `audio_reservado` integer;--> statement-breakpoint
UPDATE `vocab_cards` SET `audio_reservado` = `audio_bytes` WHERE `audio_chave` IS NOT NULL;
