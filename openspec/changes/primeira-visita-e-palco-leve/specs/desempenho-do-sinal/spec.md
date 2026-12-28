## ADDED Requirements

### Requirement: A primeira visita abre no desenho em vigor

O app SHALL presumir, antes da primeira resposta de `GET /api/flags`, as flags que o build declara, e SHALL obedecer à resposta do servidor quando ela chegar.

#### Scenario: Pessoa nova

- **WHEN** alguém abre o app pela primeira vez, sem flags guardadas
- **THEN** o primeiro desenho é o de hoje, e o Início antigo não é baixado

#### Scenario: Flag desligada no servidor

- **WHEN** a resposta do servidor traz a flag desligada
- **THEN** o app passa ao desenho anterior e guarda essa resposta

### Requirement: O palco descansa quando ninguém mexe

O palco de partículas SHALL desenhar no máximo 30 quadros por segundo depois de 20 s sem gesto da pessoa, exceto com som ao vivo.

#### Scenario: Voltou a mexer

- **WHEN** a pessoa move o ponteiro, toca ou digita
- **THEN** o palco volta ao ritmo da tela no quadro seguinte
