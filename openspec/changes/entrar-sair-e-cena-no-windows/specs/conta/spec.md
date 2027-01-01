## ADDED Requirements

### Requirement: Sair vale para este aparelho

O "Sair" SHALL encerrar só a sessão deste aparelho.

#### Scenario: outro aparelho conectado

- **WHEN** a pessoa sai num aparelho
- **THEN** a sessão dos outros continua valendo

### Requirement: O segundo fator vem antes do app

Com verificação em duas etapas ativa, o app SHALL NOT aparecer antes do código, e a tela SHALL dizer que o código vem do app autenticador.

#### Scenario: entrar com outra conta

- **WHEN** a pessoa escolhe "Sair e entrar com outra conta" no desafio
- **THEN** a sessão acaba e a tela de entrar aparece, e não o app sem conta
