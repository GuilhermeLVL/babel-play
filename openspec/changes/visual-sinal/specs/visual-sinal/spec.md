## ADDED Requirements

### Requirement: A onda mostra o som de verdade

Com a flag `visual_sinal` ligada, a captura SHALL mostrar uma onda de partículas que se levanta com o volume do som que está entrando. Sem som,
ela MUST ficar em repouso: nenhuma animação pode simular som.

#### Scenario: Entra som

- **WHEN** a captura está gravando e alguém fala
- **THEN** a onda sobe no ritmo da fala e desce no silêncio

#### Scenario: Flag desligada

- **WHEN** a flag está desligada
- **THEN** o Início e a captura são iguais aos de antes e nada da onda é baixado

### Requirement: A onda não custa a legenda

A onda SHALL parar com a aba escondida ou fora da tela, e a falta de WebGL MUST deixar a tela funcionando sem ela.

#### Scenario: Aparelho sem WebGL

- **WHEN** o navegador não cria o contexto
- **THEN** a faixa some e a captura segue normal

### Requirement: O tema Sinal é uma escolha

O tema SHALL estar disponível de graça na coleção, com a flag ligada, e o app MUST NOT trocar o tema de ninguém sozinho.

#### Scenario: Equipar

- **WHEN** a pessoa escolhe o Sinal
- **THEN** o app inteiro passa às cores dele, no claro e no escuro
