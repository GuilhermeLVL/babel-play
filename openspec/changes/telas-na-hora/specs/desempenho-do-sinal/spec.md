## ADDED Requirements

### Requirement: Abrir com conta não espera à toa

O app SHALL seguir assim que a resposta de `/api/me/idade` chegar, sem esperar o teto de tempo.

#### Scenario: Carregamento com sessão guardada

- **WHEN** a resposta da idade chega
- **THEN** as leituras do Início saem em seguida

### Requirement: Voltar a uma tela não repete a rede

A mesma leitura, feita de novo em até 90 s e sem nenhuma escrita da pessoa no meio, SHALL responder da memória do aparelho.

#### Scenario: Ir e voltar no menu

- **WHEN** a pessoa sai do Jogar e volta em seguida
- **THEN** só o sorteio da rodada vai ao servidor

#### Scenario: Depois de estudar

- **WHEN** a pessoa guarda, revisa ou apaga algo
- **THEN** a próxima leitura vai ao servidor

#### Scenario: Troca de conta

- **WHEN** a conta muda
- **THEN** nada do que foi lido antes continua na memória

### Requirement: Entrar é claro para quem já entrou

O site e o app SHALL dizer que a pessoa já está conectada, em vez de abrir o Início sem explicação.

#### Scenario: Clicar em "Entrar" já conectado

- **WHEN** alguém com sessão chega a `/app?entrar=login`
- **THEN** o app abre e avisa "Você já está conectado à sua conta."
