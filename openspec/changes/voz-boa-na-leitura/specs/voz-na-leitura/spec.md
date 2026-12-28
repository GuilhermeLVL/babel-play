## ADDED Requirements

### Requirement: A voz no aparelho lê os idiomas do modelo

Com a voz de alta qualidade baixada, o app SHALL usá-la em todo texto num dos 31 idiomas do modelo; fora deles, a voz do sistema lê.

#### Scenario: Livro em francês

- **WHEN** a pessoa toca em "Ouvir" num livro em francês com a voz baixada
- **THEN** a voz de alta qualidade lê

#### Scenario: Livro em hebraico

- **WHEN** o livro está em hebraico
- **THEN** a voz do sistema lê, sem aviso de erro

### Requirement: A história animada tem dublagem

A história SHALL poder ser ouvida no original ou na tradução, com o texto da língua ouvida aceso no ritmo da voz e a cena sem perder
nenhum momento marcado no original.

#### Scenario: Ouvir em português

- **WHEN** a pessoa escolhe "Português" em "Ouvir em"
- **THEN** a dublagem toca, o português fica grande e o inglês fica embaixo, ainda tocável

#### Scenario: O jogo

- **WHEN** o episódio dublado termina
- **THEN** as frases do jogo continuam no idioma que se aprende
