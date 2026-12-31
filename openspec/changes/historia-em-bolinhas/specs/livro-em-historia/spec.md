## ADDED Requirements

### Requirement: A cena pintada em bolinhas

Quando o pacote do capítulo diz `bolinhas: true`, o palco SHALL desenhar cada cena com bolinhas coloridas que pertencem às peças do corpo
dos personagens, e a troca de cena SHALL levar as bolinhas de uma para a outra. As telas, a voz, as interações e o jogo MUST NOT mudar.

#### Scenario: Capítulo com bolinhas

- **WHEN** a pessoa abre um capítulo com `bolinhas: true`
- **THEN** as cenas e os desenhos soltos aparecem coloridos, no ritmo da voz

#### Scenario: O palco novo não abre

- **WHEN** o aparelho não consegue ligar o palco em bolinhas
- **THEN** o palco de uma tinta entra no lugar, e sem WebGL 2 a cena vira imagem parada

### Requirement: A luz e o tamanho seguem a história

Cada trecho SHALL poder dizer se é dia ou noite e se a bolinha é fina ou grande. O papel, o texto e os botões SHALL acompanhar a luz da cena
com contraste de leitura, em qualquer tema do app.

#### Scenario: Da tarde para a toca

- **WHEN** a história passa da beira do rio para a queda no poço
- **THEN** a tela escurece, o texto fica claro e as bolinhas são tragadas pelo buraco

### Requirement: O desenho não pesa no aparelho

Telas estreitas SHALL usar a bolinha grande. Quando os quadros atrasam, o palco SHALL baixar a nitidez e, se não bastar, usar a bolinha
grande. Com menos movimento pedido, as cenas SHALL trocar sem viagem e nada SHALL ficar em movimento.

#### Scenario: Menos movimento

- **WHEN** a pessoa pediu menos movimento no sistema
- **THEN** cada cena aparece pronta e parada, e os desenhos surgem sem animação
