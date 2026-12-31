# tradutor-multilingue

## ADDED Requirements

### Requirement: Um modelo para os pares do português

Com `tradutor_multilingue` ligada, o tradutor local SHALL usar o modelo multilíngue só nos pares medidos e aprovados, sem passar pelo inglês.

#### Scenario: conversa em espanhol

- **WHEN** o par é pt→es ou es→pt
- **THEN** um único download de 73 MB atende os dois sentidos

#### Scenario: o modelo não abre

- **WHEN** o modelo multilíngue falha ao carregar neste aparelho
- **THEN** o opus-mt do mesmo par começa a carregar na hora, com a mesma barra, e a pessoa não vê erro

### Requirement: O crédito do modelo aparece

A tela dos modelos no aparelho MUST mostrar o crédito que a licença do modelo pede.

#### Scenario: a pessoa abre Modelos no aparelho

- **WHEN** a tela abre
- **THEN** o crédito aparece com o link

### Requirement: Regras de fala são dados

Cada idioma da pessoa SHALL ter as regras num arquivo de dados próprio, lidas pelo mesmo motor. Idioma sem arquivo MUST continuar funcionando, com a fala como veio.

#### Scenario: fala hesitante em espanhol

- **WHEN** a pessoa diz "eh, bueno, yo quería pedir un café porfa"
- **THEN** o tradutor recebe "Me gustaría pedir un café por favor."

### Requirement: A frase pronta não troca o que foi dito

Uma frase pronta SHALL aparecer só quando a fala inteira é uma das cadastradas, e MUST NOT acrescentar promessa, elogio ou pedido.

#### Scenario: fala parecida

- **WHEN** a pessoa diz "a conta de luz chegou"
- **THEN** nenhuma frase pronta aparece
