-- O ÁUDIO DO CARTÃO NA CONTA (openspec `cartao-com-audio-do-trecho` 3.1): par SQLite da PG 0095. Só EXPAND: três colunas anuláveis em
-- `vocab_cards`. O SQLite só existe aqui para o script de migração SQLite → Postgres ler as colunas do schema; a escrita é do Postgres.
-- Faixa reservada: SQLite 0125 e 0126 (a 0126 fica sem uso).
-- REVERSÃO: `ALTER TABLE vocab_cards DROP COLUMN audio_chave; ... DROP COLUMN audio_dur_ms; ... DROP COLUMN audio_bytes;` (antes, desligar `cartao_com_audio`).
ALTER TABLE `vocab_cards` ADD `audio_chave` text;--> statement-breakpoint
ALTER TABLE `vocab_cards` ADD `audio_dur_ms` integer;--> statement-breakpoint
ALTER TABLE `vocab_cards` ADD `audio_bytes` integer;
