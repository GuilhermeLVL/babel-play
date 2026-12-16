> SEC-F4-4 da auditoria de segurança (`security/F4-findings.md`, branch `security/f1-f4-local`). Cada item tem um teste de
> regressão que falha antes da mudança e passa depois (`tests/seguranca/checkout-idempotente.test.ts`, Asaas falso local).

## 1. Trava do checkout por conta

- [x] 1.1 `comTravaDeCheckout` (lease em `travas`, `g:checkout:<conta>`, prazo 120 s, espera até 25 s) em `server/lib/checkoutIdempotente.ts`.
- [x] 1.2 `/assinar` e `/comprar` rodam sob a trava; lease não obtida → 409 `checkout_em_andamento`.
- [x] 1.3 Regressão: 10 `/assinar` simultâneos de conta nova = 1 cliente e 1 assinatura; 10 `/comprar` simultâneos = 1 cobrança e 1 cliente
      (PGlite e Postgres 17 real com `BANCO_DE_TESTE=postgres`).

## 2. `/assinar` reaproveita ou cancela a tentativa anterior

- [x] 2.1 `situacaoDaTentativa` pergunta ao Asaas se a tentativa registrada está viva, paga ou pendente.
- [x] 2.2 Mesma cobrança pendente → mesmo link (`reaproveitada: true`). Regressão: 30 chamadas em série = 1 assinatura.
- [x] 2.3 Outra cobrança pendente → cancelada no Asaas antes da nova. Regressão: mensal → anual cancela a mensal.
- [x] 2.4 Tentativa com pagamento confirmado → 409 `pagamento_em_confirmacao`, nada criado nem cancelado.
- [x] 2.5 Um cliente Asaas por conta (`buscarClientePorReferencia`). Regressão: `/comprar` e depois `/assinar` = 1 cliente.

## 3. `/comprar` reaproveita a cobrança pendente do pacote

- [x] 3.1 `creditsRepo.comprasPendentesDoPacote` + conferência no Asaas (`PENDING`). Regressão: 5 compras em série = 1 cobrança.

## 4. Webhook: a tentativa paga que não é a registrada

- [x] 4.1 `aplicarEvento` adota a assinatura paga (conferida na API, mesma conta, viva) quando a linha não está paga pela registrada,
      e cancela a tentativa não paga deslocada. Regressão: órfã paga concede o Premium, vira a registrada e a outra é cancelada.
- [x] 4.2 Suítes de billing e planos existentes verdes (PGlite e Postgres real).

## 5. Revisão do PR #274

- [x] 5.1 Linha `canceled`: só pagamento recente (3 dias) conta como "em confirmação"; a assinatura viva sem fatura pendente é cancelada antes da nova.
      Regressão: estornada com mensalidades antigas recebidas não trava em 409.
- [x] 5.2 Webhook: registrada também paga (duas cobranças pagas, renovação atrasada) → `nao-aplicado`, nada adotado nem concedido.
- [x] 5.3 Prazo da trava 300 s; `/comprar` confere no máximo 2 compras pendentes.
- [x] 5.4 Testes: duas pagas, `viva=false`, `encerrarDeslocada` paga/falhou, 12x na situação e na adoção, trava solta quando `fn` lança.
- [x] 5.5 `tests/seguranca/checkout-idempotente.test.ts` na lista `ARQUIVOS` do job `postgres-real` (`.github/workflows/ci.yml`).
