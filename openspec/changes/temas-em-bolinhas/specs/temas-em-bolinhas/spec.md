## ADDED Requirements

### Requirement: Temas feitos de bolinhas

O app SHALL oferecer os temas Cordel, Giz, Neve, Areia, Vinil, Vaga-lume, Origami e Cinema na tela Estilo, sem preço nem nível, cada um com cenário só de
bolinhas, grão próprio e cores no claro e no escuro. O texto SHALL manter 4,5:1 por cima do cenário.

#### Scenario: Veste um tema novo

- **WHEN** a pessoa toca em "Vaga-lume"
- **THEN** as cores, o cenário e o grão mudam na hora e a escolha fica guardada

### Requirement: Quem não usa não paga

A folha de cores desses temas SHALL chegar só para quem usa um deles ou abre a tela Estilo, e a primeira pintura SHALL esperar por ela no máximo 1,5 s.

#### Scenario: Abre o app com um tema de folha à parte

- **WHEN** a pessoa abre o app com o tema "Giz" guardado
- **THEN** a primeira tela já aparece com as cores do Giz

#### Scenario: A folha não chega

- **WHEN** a rede falha ao trazer a folha
- **THEN** o app abre com as cores da casa e continua funcionando
