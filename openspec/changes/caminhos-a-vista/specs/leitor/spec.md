## ADDED Requirements

### Requirement: A palavra tocada ganha forma

Com os desenhos ligados, tocar numa palavra com desenho SHALL formar o objeto dela em partículas: ao lado da página durante a
narração, dentro do cartão da palavra fora dela. O interruptor MUST estar à vista na barra da narração e em "Aparência".

#### Scenario: Sem narração

- **WHEN** a pessoa toca em "fox"
- **THEN** o cartão abre com a raposa em partículas

#### Scenario: Desligado

- **WHEN** os desenhos estão desligados
- **THEN** o cartão abre só com a palavra

### Requirement: Modo limpo

O leitor SHALL ter um modo em que as barras somem sozinhas e voltam ao chegar perto do alto ou do pé da janela, ao tocar nas bordas
da página ou pelo Tab. A escolha fica no aparelho.

#### Scenario: Mexer sobre o texto

- **WHEN** a pessoa move o ponteiro no meio da página
- **THEN** as barras continuam escondidas
