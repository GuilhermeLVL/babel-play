## ADDED Requirements

### Requirement: Assinar de novo depois de cancelar o mensal

O checkout SHALL permitir nova assinatura a quem cancelou o plano mensal e SHALL avisar, antes do pagamento, que a cobrança é imediata.

#### Scenario: Mensal cancelado com período à frente

- **WHEN** a pessoa cancelou o mensal e abre o checkout antes do fim do período
- **THEN** o formulário de pagamento aparece com a data do acesso atual e o aviso da cobrança hoje

#### Scenario: Anual ou 12x cancelado

- **WHEN** a pessoa cancelou o anual ou o 12x e ainda tem período
- **THEN** o checkout não abre uma segunda cobrança
