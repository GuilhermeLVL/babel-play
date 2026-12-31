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

### Requirement: A forma responde à mão do jeito dela

Cada tema SHALL ter a sua resposta ao ponteiro, ao toque e ao arrasto, própria da coisa que ele desenha, e não uma repulsão igual para todos. O desenho e a palavra SHALL responder com a matéria do tema.

#### Scenario: Ponteiro na forma do tema

- **WHEN** a pessoa leva o ponteiro até a forma no Início
- **THEN** ela responde do seu jeito (a borboleta voa até a mão, a chuva abre um guarda-chuva) e a ronda do Início espera

#### Scenario: Arrastar

- **WHEN** a pessoa arrasta uma forma que gira
- **THEN** ela gira junto e segue um pouco depois de solta

#### Scenario: No leitor

- **WHEN** a pessoa toca no texto de um livro
- **THEN** nenhuma onda sai do toque

### Requirement: Ao vivo e na Conversa quem manda é o texto

Nessas telas a cena SHALL ser um selo pequeno, de beira macia, perto do texto e com menos luz. Tema de paisagem SHALL mostrar só um detalhe.

#### Scenario: Noite Estrelada na conversa

- **WHEN** a pessoa abre Conversar com o tema Noite Estrelada
- **THEN** aparece um redemoinho do céu, com menos de 160 px de altura, logo acima do título

### Requirement: A cena não trava a tela

A conta dos pontos e a preparação do programa de vídeo SHALL acontecer fora da linha da tela, e o número de grãos SHALL descer sozinho quando o aparelho não acompanha.

#### Scenario: Aparelho fraco

- **WHEN** a maioria dos quadros de dois segundos seguidos atrasa
- **THEN** os grãos diminuem um degrau, e cada um acende um pouco mais

### Requirement: O Início tem vida própria

No Início a cena SHALL trocar sozinha entre a forma, cumprimentos em vários idiomas e objetos do tema, e a forma SHALL ter pequenos atos próprios de tempos em tempos.

#### Scenario: Ninguém mexe

- **WHEN** a pessoa só olha o Início
- **THEN** a cena muda a cada poucos segundos, até o descanso do motor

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
