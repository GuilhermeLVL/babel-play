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
