## Contexto

`POST /api/billing/assinar` grava só a INTENÇÃO (`trialing`); quem concede é o webhook (`server/lib/billingEventos.ts`).
A linha `subscriptions` guarda o id da cobrança desta tentativa (`providerSubscriptionId` ou `providerInstallmentId`),
com `planoDaCobranca`, `cicloDaCobranca`, `matrizDaCobranca` e `meio`.

## Fluxo de `/assinar` (sob a lease da conta)

1. `jaPagaNoAsaas(atual)` → 409 `ja_assinante` (inalterado).
2. `situacaoDaTentativa(atual, pedido)` (só linhas `trialing`/`canceled` do Asaas):
   - assinatura: `GET /subscriptions/{id}` (404/`deleted`/não `ACTIVE` → nenhuma) e `GET /subscriptions/{id}/payments`;
   - parcelamento: `GET /installments/{id}/payments` (404/vazio → nenhuma; parcela paga numa linha `canceled` é o 12x
     antigo → nenhuma).
3. `em_confirmacao` → 409; `pendente` e `mesma` → devolve o link; `pendente` → `cancelarTentativa` e segue.
4. Cliente: `providerCustomerId` → `GET /customers?externalReference=<conta>` → `POST /customers`.
5. Cria a assinatura/parcelamento e grava a linha (inalterado).

## Webhook

`aplicarEvento` ganha o parâmetro injetável `adocao` (padrão: `adocaoPeloAsaas` quando há `ASAAS_API_KEY`). A adoção
só acontece com o pagamento conferido na API (o dono vem do `externalReference` dela), a linha sem pagamento vigente
pela registrada e a assinatura paga viva. O upsert grava os ids e o plano/ciclo/matriz da cobrança adotada; depois,
`encerrarDeslocada` cancela a tentativa que estava registrada, se ela não tiver pagamento — sem lançar.
