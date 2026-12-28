## ADDED Requirements

### Requirement: A troca de tema não congela a tela

Ao escolher um tema, o app SHALL aplicar as cores novas no mesmo passo em que a transição as pede, sem esperar um quadro do
navegador dentro dela.

#### Scenario: Escolher um tema no Estilo

- **WHEN** a pessoa toca no cartão de outro tema
- **THEN** o tema está aplicado em menos de 2,5 s, mesmo num computador lento

### Requirement: No Ao vivo a legenda vem primeiro

O cenário do tema SHALL recuar na tela pronta e quase desaparecer enquanto a pessoa lê a legenda, e nenhum aviso que não
dependa da captura em curso SHALL ocupar uma linha durante ela.

#### Scenario: Plano com nuvem ainda não autorizada

- **WHEN** a tela está pronta e falta só a autorização
- **THEN** uma linha curta oferece "Autorizar IA de nuvem" e "Agora não"

#### Scenario: Legendando

- **WHEN** a captura começa
- **THEN** a linha some, e "IA de nuvem" em "Ajustes" a traz de volta

#### Scenario: Agora não

- **WHEN** a pessoa dispensa a linha
- **THEN** ela não volta sozinha neste aparelho
