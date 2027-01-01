## ADDED Requirements

### Requirement: Estorno aceito não é dinheiro devolvido

Ao estornar, o sistema SHALL ler a situação em `refunds[].status` do pagamento e SHALL dizer que o valor foi devolvido só
com `DONE` cobrindo o valor inteiro. Leitura que falha, lista vazia, `PENDING` e `AWAITING_CRITICAL_ACTION_AUTHORIZATION`
SHALL contar como em andamento; `CANCELLED` SHALL voltar à fila do admin.

#### Scenario: Parado na autorização do painel

- **WHEN** o Asaas aceita o pedido e o deixa aguardando autorização
- **THEN** o acesso termina, a tela diz que a devolução está em processamento em até 7 dias e o dono recebe o alerta

#### Scenario: Conferência diária

- **WHEN** um estorno pedido há até 45 dias ainda não consta como devolvido
- **THEN** o job diário o lê de novo e alerta, sem pedir outro estorno

### Requirement: Lembrete da cobrança pelo próprio Frasy

Com o Resend configurado, o sistema SHALL criar o cliente com os avisos do Asaas desligados e SHALL mandar um e-mail por
cobrança, até 3 dias antes do vencimento, com valor, data, link da fatura e como cancelar. Sem o Resend, os avisos do Asaas
SHALL ficar como estão.

#### Scenario: Passada repetida

- **WHEN** o job roda de novo antes do vencimento
- **THEN** a mesma cobrança não gera outro e-mail

#### Scenario: Assinatura cancelada ou nunca paga

- **WHEN** a assinatura está cancelada, com cancelamento marcado ou é um checkout não pago
- **THEN** nenhum lembrete é enviado

### Requirement: O cancelamento mostra o que vale agora

A tela SHALL reler as faturas quando a assinatura muda e SHALL NOT prometer o plano até o fim do período a quem está dentro
dos 7 dias do primeiro pagamento.

#### Scenario: Quem assina de novo

- **WHEN** a pessoa paga uma nova assinatura e abre Sua assinatura
- **THEN** a fatura nova aparece sem recarregar a página
