-- A VERSÃO DA MATRIZ POR CONTA (revisão de segurança da economia de uso, 28/11/2026), só EXPAND: três colunas anuláveis.
--   `subscriptions.matriz_da_cobranca`: a versão da matriz (`atual` | `v5`) vigente PARA O PEDIDO no `/assinar`, gravada junto
--     do `plano_da_cobranca`. O webhook lê o valor pago por ela, nunca pela flag `venda_planos_v5` de agora.
--   `subscriptions.matriz_do_plano`: a versão do plano CONCEDIDO, gravada pelo webhook quando o pagamento concede. As cotas
--     (nuvem do mês, voz) são lidas por ela.
--   `testes_premium.matriz`: a versão do plano do teste, gravada no início com o plano.
-- Nulo = linha de antes desta migração, quando só existia a matriz `atual` (todas as flags da v5 desligadas). Sem backfill.
-- Par SQLite: nenhum (as três entram em `COLUNAS_SO_DO_POSTGRES`, `scripts/migracao/sqlite-para-postgres.ts`).
-- REVERSÃO: `ALTER TABLE "subscriptions" DROP COLUMN "matriz_da_cobranca"`, `DROP COLUMN "matriz_do_plano"` e
--   `ALTER TABLE "testes_premium" DROP COLUMN "matriz"` — só depois de voltar o código que as lê.
ALTER TABLE "subscriptions" ADD COLUMN "matriz_da_cobranca" text;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "matriz_do_plano" text;--> statement-breakpoint
ALTER TABLE "testes_premium" ADD COLUMN "matriz" text;
