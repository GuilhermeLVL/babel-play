## ADDED Requirements

### Requirement: O desenho mostra a palavra

A palavra SHALL ter desenho só quando ele mostra o que ela diz. Palavra sem desenho que se entenda SHALL aparecer escrita, e palavra
ofensiva MUST NOT ter desenho.

#### Scenario: Palavra que não se desenha

- **WHEN** a fala traz "never", "why", "use" ou "keep"
- **THEN** nenhuma figura aparece para ela

### Requirement: A frase decide o sentido

Quando a palavra tem mais de um sentido e a frase mostra que não é o do desenho, o app SHALL deixar a palavra sem figura. Sem frase, ou
sem pista, SHALL valer o desenho.

#### Scenario: A beira do rio

- **WHEN** a frase é "sitting by her sister on the bank"
- **THEN** o banco de dinheiro não aparece

#### Scenario: O banco de dinheiro

- **WHEN** a frase é "I need to go to the bank to get some money"
- **THEN** o banco de dinheiro aparece

### Requirement: A cor é a que a palavra diz

O desenho de uma palavra de cor SHALL aparecer na cor de verdade, em qualquer tema, no palco e nas miniaturas. Os outros desenhos
SHALL seguir o destaque do tema.

#### Scenario: "Red" num tema verde

- **WHEN** a pessoa toca em "red" com o tema Jardim
- **THEN** a mancha é vermelha, e o desenho seguinte volta ao verde do tema

### Requirement: Número, mês e cor são feitos na hora

O app SHALL pintar números, meses e cores a partir da palavra, sem um arquivo para cada um. O que é uma ideia só SHALL sair uma vez
e inteiro, mesmo escrito em mais de uma palavra.

#### Scenario: número por extenso

- **WHEN** a fala diz "thirty-seven" ou "trinta e sete"
- **THEN** aparece o 37, e não o 30 e depois o 7

#### Scenario: número em algarismos

- **WHEN** a fala traz "1995", "10:30" ou "50%", em qualquer idioma
- **THEN** ele aparece como está escrito

#### Scenario: tom da cor

- **WHEN** a fala diz "light blue" ou "azul-claro"
- **THEN** a mancha aparece num azul mais claro que o de "blue"

#### Scenario: a luz não é um tom

- **WHEN** a frase diz "a red light"
- **THEN** a mancha é vermelha, e não vermelho-clara
