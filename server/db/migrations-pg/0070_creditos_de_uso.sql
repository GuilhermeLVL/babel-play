-- OS CRÉDITOS DE USO (openspec `economia-de-uso`, fase 3, tarefas 4.2 a 4.7), só EXPAND. Faixa reservada: PG 0080 a 0082.
--   `uso_creditos_pedidos`: um pedido por cobrança avulsa do Asaas (Pix ou cartão). Nasce `pendente`; só o webhook confirmado o passa a
--     `pago`. Identificado pelo id do pagamento, nunca pelo valor. Sem CPF nem dado de cartão (ficam no provedor).
--   `uso_creditos_eventos`: o razão por eventos (compra, mesada, débito, devolução, estorno), idempotente por (user_id, chave). O saldo
--     é a soma dos eventos, nunca um campo mutável. Dado do titular (entra em `TABELAS_DO_TITULAR`).
--   Só é escrita com a flag `creditos_de_uso` (PG 0060) ligada, exceto o fechamento de um pedido que já existe (o dinheiro entrou).
-- Par SQLite: nenhum (só Postgres, como a medição e a Família). RLS e REVOKE como em 0005.
-- REVERSÃO: `DROP TABLE "uso_creditos_eventos"; DROP TABLE "uso_creditos_pedidos"` SÓ com a flag desligada e depois de estornar os
--   pedidos pagos (a tabela guarda dinheiro recebido). Antes, desligar `creditos_de_uso`.
CREATE TABLE "uso_creditos_eventos" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"user_id" text,
	"deleted_at" bigint,
	"tipo" text NOT NULL,
	"origem" text NOT NULL,
	"creditos" bigint NOT NULL,
	"chave" text NOT NULL,
	"pedido_id" text,
	"nivel" text,
	"segundos" bigint
);
--> statement-breakpoint
CREATE TABLE "uso_creditos_pedidos" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"user_id" text,
	"deleted_at" bigint,
	"sku" text NOT NULL,
	"creditos" bigint NOT NULL,
	"valor_centavos" bigint NOT NULL,
	"forma" text DEFAULT 'indefinida' NOT NULL,
	"provider_payment_id" text NOT NULL,
	"status" text DEFAULT 'pendente' NOT NULL,
	"paid_at" bigint
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_uso_creditos_eventos_user_chave" ON "uso_creditos_eventos" USING btree ("user_id","chave") WHERE "uso_creditos_eventos"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_uso_creditos_eventos_user" ON "uso_creditos_eventos" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_uso_creditos_pedidos_payment" ON "uso_creditos_pedidos" USING btree ("provider_payment_id") WHERE "uso_creditos_pedidos"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "idx_uso_creditos_pedidos_user" ON "uso_creditos_pedidos" USING btree ("user_id");
--> statement-breakpoint
ALTER TABLE "uso_creditos_pedidos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "uso_creditos_eventos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE uso_creditos_pedidos FROM anon, authenticated';
    EXECUTE 'REVOKE ALL ON TABLE uso_creditos_eventos FROM anon, authenticated';
  END IF;
END $$;
