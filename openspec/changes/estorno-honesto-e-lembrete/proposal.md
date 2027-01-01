# Estorno honesto e lembrete da cobrança

## Why

Na prova real de 01/01/2027 o Asaas aceitou o estorno do Pix e a tela disse "já foi enviado", mas o dinheiro estava parado
na "autorização crítica" do painel. Aceitar o pedido não é devolver. No mesmo teste, a lista de faturas de quem assina de
novo ficava a da assinatura antiga, e o primeiro passo do cancelamento prometia o plano até uma data que não valia. E os
avisos do Asaas ao pagador são pagos por cobrança.

## What Changes

- A situação do estorno é lida em `refunds[].status`; só `DONE` é devolvido. A resposta do cancelamento ganha `situacao`.
- O estorno parado na autorização vira alerta ao dono; o job diário confere os pedidos dos últimos 45 dias.
- As faturas são relidas quando a assinatura muda e ao abrir Sua assinatura ou Cancelar.
- Dentro dos 7 dias, o passo 1 do cancelamento não promete o plano até o fim do período.
- Com o Resend, o cliente nasce sem os avisos do Asaas, e o Frasy manda um lembrete até 3 dias antes do vencimento.
- Termos (versão 6) e Privacidade (versão 4) descrevem o que está à venda hoje e a devolução em processamento.

## Impact

`server/lib/{situacaoDoEstorno,encerramentoDeAssinatura,lembreteDeCobranca,asaas}.ts`, `server/jobs/registro.ts` (sem cron
novo), `Cancelar.tsx`, `Planos.tsx`, páginas legais. Sem migração. O protocolo, a idempotência e a revogação do acesso não
mudam.
