## ADDED Requirements

### Requirement: O plano Grátis só promete a nuvem que existe

A tela Planos e a página `/planos` SHALL citar as horas de nuvem do Grátis só com a flag `nuvem_gratuita_alivio` ligada.

#### Scenario: Flag desligada

- **WHEN** alguém abre os planos com a flag desligada
- **THEN** o Grátis não cita horas de nuvem, e a comparação diz "não incluído"
