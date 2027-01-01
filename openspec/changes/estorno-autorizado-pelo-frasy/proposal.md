# Estorno autorizado pelo Frasy

## Why

O estorno por Pix fica parado no Asaas até o dono digitar um código no painel. Com assinantes de verdade, o dinheiro de
cada desistência esperaria por uma pessoa. O dono liberou a construção e o teste no sandbox em 01/01/2027.

## What Changes

- Rota `POST /api/billing/saque/asaas` para a validação de saque do Asaas, com segredo próprio e fechada sem ele.
- Todo estorno passa por `pedirEstorno`, que grava o pedido antes de chamar o Asaas.
- A conferência diária acompanha também os pedidos sem arrependimento na conta (créditos e conta excluída).

## Decisões

- **Só aprova o que pediu.** O valor e a cobrança são conferidos na API; o corpo da consulta não prova nada sozinho.
- **Na dúvida, recusa.** O pior caso é o de hoje: o dono refaz. Aprovar errado tira dinheiro da conta.
- **O pedido não guarda o titular.** Excluir a conta apaga as linhas dele segundos antes de o Asaas perguntar.
- **Sem migração:** pedidos e decisões usam `billing_events` e saem depois de 45 dias.

## Aberto

A documentação do Asaas não diz se a validação dispensa o código por SMS ou app. O teste no sandbox decide se isto liga.

## Impact

`server/lib/pedidosDeEstorno.ts`, `server/routes/saqueDoAsaas.ts`, `server/lib/{situacaoDoEstorno,encerramentoDeAssinatura,creditosDeUso,billingEventos}.ts`, `server/http/app.ts`. Nada muda em produção até o segredo existir e a opção ser ligada no painel.
