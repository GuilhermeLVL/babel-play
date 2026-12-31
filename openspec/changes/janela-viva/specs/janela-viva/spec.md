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

A pessoa SHALL poder ver a mesma ideia em frases curtas e no registro formal, traduzida no próprio aparelho, sem custo e sem rede. A versão com IA MUST
sair só com o toque dela, com consentimento de nuvem.

#### Scenario: conta grátis, sem internet

- **WHEN** o tradutor do par já está no aparelho e a pessoa toca em "Outros jeitos de dizer"
- **THEN** as versões aparecem sem nenhuma chamada de rede

#### Scenario: a fala não tem outro jeito que valha

- **WHEN** as regras não mudam nada na fala ("Bom dia.")
- **THEN** o botão não aparece
