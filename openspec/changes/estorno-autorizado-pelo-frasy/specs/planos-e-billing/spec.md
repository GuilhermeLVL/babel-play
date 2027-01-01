## ADDED Requirements

### Requirement: Só o estorno pedido pelo Frasy é autorizado

Quando o Asaas consultar sobre um saque, o sistema SHALL aprovar somente um estorno Pix que ele próprio pediu há até 30
minutos, com o valor exato, conferido na API do Asaas e ainda não usado por outro estorno. Qualquer outro caso, inclusive
erro ao conferir, SHALL ser recusado com alerta. Sem o segredo próprio, a rota SHALL ficar fechada.

#### Scenario: Estorno pedido pelo cancelamento

- **WHEN** a pessoa cancela dentro dos 7 dias e o Asaas consulta sobre o estorno
- **THEN** a resposta é `APPROVED`, e a repetição da mesma consulta recebe a mesma resposta

#### Scenario: Saque que o Frasy não pediu

- **WHEN** chega uma transferência, um pagamento de conta, um QR Code, uma recarga ou um estorno sem pedido
- **THEN** a resposta é `REFUSED` e o dono recebe o alerta

#### Scenario: Conta excluída logo depois do pedido

- **WHEN** a pessoa exclui a conta dentro dos 7 dias e o Asaas consulta segundos depois
- **THEN** o pedido ainda existe, sem o titular, e o estorno é aprovado
