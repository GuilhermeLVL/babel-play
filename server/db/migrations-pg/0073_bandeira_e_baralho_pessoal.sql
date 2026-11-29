-- A BANDEIRA E O BARALHO PESSOAL DO CARTÃO (openspec `cartoes` 3.6 e 6.2b), só EXPAND: duas colunas anuláveis em `vocab_cards`.
--   `bandeira` (smallint, 1 a 7): a cor que a pessoa põe no cartão; nula = sem bandeira. Flag `estudo_revisao_v2`.
--   `baralho_pessoal` (text, até 40 caracteres): o grupo próprio da pessoa ("mover" da seleção em massa); nulo = nenhum. Flag `estudo_palavras_v2`.
-- Nenhuma muda agenda, fila ou jogo. Entram sozinhas na exportação da conta (a tabela já está em `TABELAS_DO_TITULAR`). Par SQLite: nenhum
-- (só Postgres; a faixa SQLite 0120 e 0121 fica sem uso). Faixa reservada: PG 0089 a 0091.
-- REVERSÃO: `ALTER TABLE vocab_cards DROP COLUMN bandeira, DROP COLUMN baralho_pessoal` (antes, desligar as duas flags).
ALTER TABLE "vocab_cards" ADD COLUMN "bandeira" smallint;--> statement-breakpoint
ALTER TABLE "vocab_cards" ADD COLUMN "baralho_pessoal" text;
