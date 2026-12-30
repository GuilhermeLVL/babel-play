## ADDED Requirements

### Requirement: Uma forma por tema

Com a flag `cena_viva`, o app SHALL desenhar todas as cenas num canvas só, e cada tema SHALL ter uma forma própria, sem cenário atrás.

#### Scenario: Trocar de tela

- **WHEN** a pessoa vai do Início para Jogar
- **THEN** os grãos da forma do tema viajam até o desenho do jogo, do jeito escolhido para o tema

#### Scenario: Flag desligada

- **WHEN** a flag está desligada
- **THEN** o palco, as letras, os cartões e a tela Jogar são os de antes

### Requirement: A voz move a forma sem fingir

A forma SHALL reagir ao som que está entrando, e em silêncio SHALL só respirar.

#### Scenario: Conversa

- **WHEN** a outra pessoa começa a falar
- **THEN** a forma anda até o lado dela

### Requirement: Descanso e menos movimento

O motor SHALL parar com a aba escondida e depois de 90 segundos sem ninguém e sem som. Com movimento reduzido SHALL mostrar um quadro parado.

#### Scenario: Movimento reduzido

- **WHEN** o aparelho pede menos movimento
- **THEN** cada cena aparece pronta, sem viagem nem gesto

### Requirement: Jogos novos

Em Jogar, a prateleira "Novos" SHALL abrir cada jogo por cima do app e SHALL dizer que só existem em inglês.

#### Scenario: Sair do jogo

- **WHEN** a pessoa toca em "Jogos" ou aperta Esc
- **THEN** ela volta à prateleira, no mesmo lugar
