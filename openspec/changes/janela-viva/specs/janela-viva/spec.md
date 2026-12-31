# janela-viva

## ADDED Requirements

### Requirement: A janela flutuante segue o tema

Com `cena_viva` ligada, no computador, a janela flutuante SHALL usar a letra, as cores e as partículas do tema em uso, sem nada por cima da frase.

#### Scenario: a janela muda de tamanho

- **WHEN** a pessoa deixa a janela baixa, em pé, larga ou no tamanho comum
- **THEN** ela passa a tira, coluna, grande ou cartão, e a fala de agora continua inteira ou com o fim à vista

### Requirement: Os desenhos são opcionais

A pessoa SHALL poder desligar e religar os desenhos e as partículas a qualquer momento, e a escolha MUST ficar guardada no aparelho.

#### Scenario: desligar no meio de um filme

- **WHEN** a pessoa toca no botão dos desenhos ou aperta D
- **THEN** o canvas sai da janela, o motor para e o texto ocupa o lugar

### Requirement: As duas vozes ficam separadas

A fala da pessoa SHALL aparecer num lugar próprio, com a frase a dizer em destaque, e não no meio das falas dos outros.

#### Scenario: a pessoa fala no idioma dela

- **WHEN** o microfone capta uma fala no idioma da pessoa
- **THEN** "Diga assim" mostra grande a tradução no idioma da conversa e, pequeno, o que ela falou

#### Scenario: a pessoa lê a frase em voz alta

- **WHEN** o microfone capta a leitura, já no idioma da conversa
- **THEN** a frase que ela está lendo continua à vista

#### Scenario: só o microfone está ligado

- **WHEN** não há som do computador e alguém fala outro idioma na sala
- **THEN** essa fala entra na legenda dos outros

### Requirement: Outros jeitos de dizer

A pessoa SHALL poder pedir a mesma ideia mais simples, natural e formal. A chamada MUST sair só com o toque dela, com consentimento de nuvem.

#### Scenario: conta sem o assistente

- **WHEN** o plano ou a flag não dão o assistente
- **THEN** o botão não aparece, e a tradução e as vozes continuam
