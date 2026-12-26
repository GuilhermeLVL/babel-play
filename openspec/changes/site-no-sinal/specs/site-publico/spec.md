## ADDED Requirements

### Requirement: A home conta o produto com o mesmo desenho do app

A home SHALL usar as partículas e o tema do app, acompanhando a rolagem, e SHALL trazer todo o texto no HTML.

#### Scenario: Sem WebGL 2 ou sem JavaScript

- **WHEN** o desenho não consegue ligar
- **THEN** a página é texto corrido, sem espaço vazio para rolar e sem controle que não funciona

#### Scenario: Menos movimento

- **WHEN** a pessoa pediu menos movimento
- **THEN** nada se mexe sozinho, e as cenas trocam só com a rolagem

### Requirement: O site só anuncia o que existe

Os números da home SHALL sair do código, e a página SHALL NOT dizer que o som nunca sai do aparelho.

#### Scenario: Um jogo novo entra no app

- **WHEN** o build roda depois de um jogo novo
- **THEN** a home anuncia o total novo sem ninguém mexer no texto
