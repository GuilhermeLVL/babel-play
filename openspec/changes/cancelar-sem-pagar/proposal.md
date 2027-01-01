# Cancelar não dá período que não foi pago

## Why

`encerrarAssinatura` usava o `nextDueDate` do Asaas como fim do período mesmo sem nenhum pagamento, e ele nasce um ciclo à frente.
Achado em 31/12/2026, na conferência do painel do Asaas antes de abrir a venda (a venda está fechada em produção).

## What Changes

- Sem pagamento confirmado na assinatura, cancelar mantém só o período que a linha já tinha.
- Com pagamento, o fim é o vencimento da primeira cobrança em aberto; sem nenhuma, o `nextDueDate`.
- Cancelar (ou repetir o pedido) nunca estende o período concedido pelo webhook.

## Impact

`server/lib/encerramentoDeAssinatura.ts` (rota de cancelar e exclusão de conta). Sem migração. Quem pagou mantém o que pagou.
