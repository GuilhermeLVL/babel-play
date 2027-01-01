## ADDED Requirements

### Requirement: Cancelar não concede período sem pagamento

Ao encerrar uma assinatura, o sistema SHALL manter no máximo o período já pago e SHALL NOT estender o que o webhook concedeu.

#### Scenario: Checkout não pago

- **WHEN** a pessoa abre o checkout, não paga e cancela
- **THEN** a assinatura é cancelada no Asaas e a conta continua no Grátis

#### Scenario: Cobrança seguinte já gerada

- **WHEN** quem pagou cancela depois dos 7 dias e a cobrança do mês seguinte já existe em aberto
- **THEN** o acesso vale até o vencimento dessa cobrança
