-- A BANDEIRA E O BARALHO PESSOAL DO CARTÃO (openspec `cartoes` 3.6 e 6.2b): par SQLite da PG 0091. Só EXPAND: duas colunas anuláveis em
-- `vocab_cards`. O SQLite só existe aqui para o script de migração SQLite → Postgres ler as colunas do schema; a escrita é do Postgres.
-- REVERSÃO: `ALTER TABLE vocab_cards DROP COLUMN bandeira; ALTER TABLE vocab_cards DROP COLUMN baralho_pessoal;` (antes, desligar `estudo_revisao_v2` e `estudo_palavras_v2`).
ALTER TABLE `vocab_cards` ADD `bandeira` integer;--> statement-breakpoint
ALTER TABLE `vocab_cards` ADD `baralho_pessoal` text;
