-- O ÁUDIO DO CARTÃO NA CONTA (openspec `cartao-com-audio-do-trecho` 3.1), só EXPAND: três colunas anuláveis em `vocab_cards`.
--   `audio_chave` (text): o nome do objeto do clipe no armazenamento de mídia (disco ou R2); nulo = sem clipe na conta.
--   `audio_dur_ms` (integer): a duração do clipe, para a tela.
--   `audio_bytes` (integer): o tamanho reservado na cota da conta, para devolver EXATAMENTE o que foi reservado ao apagar.
-- Só o adulto declarado com conta e com a flag `cartao_com_audio` grava (`PUT /api/vocab/:id/audio`); o padrão continua sendo SÓ no aparelho.
-- Entram sozinhas na exportação da conta (a tabela já está em `TABELAS_DO_TITULAR`). Faixa reservada: PG 0095 e 0096 (a 0096 fica sem uso).
-- REVERSÃO: `ALTER TABLE vocab_cards DROP COLUMN audio_chave, DROP COLUMN audio_dur_ms, DROP COLUMN audio_bytes` (antes, desligar `cartao_com_audio`
-- e apagar os objetos `clipe-*` do armazenamento de mídia).
ALTER TABLE "vocab_cards" ADD COLUMN "audio_chave" text;--> statement-breakpoint
ALTER TABLE "vocab_cards" ADD COLUMN "audio_dur_ms" integer;--> statement-breakpoint
ALTER TABLE "vocab_cards" ADD COLUMN "audio_bytes" integer;
