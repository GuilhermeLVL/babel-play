## ADDED Requirements

### Requirement: Um lugar só para o visual, todo de graça

O app SHALL ter uma única tela para o visual, o Estilo. Tudo o que ela oferece MUST valer para qualquer pessoa, com ou sem conta, em qualquer
plano, sem nível, moeda ou conquista.

#### Scenario: Escolher um tema

- **WHEN** a pessoa toca num tema no Estilo
- **THEN** o app veste o tema na hora, e a escolha continua ao voltar

#### Scenario: O resto do visual

- **WHEN** a pessoa abre Efeitos, Legendas, Jogos, Conjuntos ou Leitura
- **THEN** as opções aparecem na própria tela, sem folha por cima e sem cadeado

### Requirement: Quem comprou recebe de volta

Toda compra feita na Loja com Seeds SHALL voltar ao saldo uma única vez, e a peça MUST continuar disponível. O servidor MUST recusar compra nova.

#### Scenario: Compra antiga

- **WHEN** quem comprou um tema abre o app
- **THEN** as Seeds voltam ao saldo, e abrir de novo não devolve outra vez

#### Scenario: Aba com o app antigo

- **WHEN** uma aba antiga tenta comprar uma peça com Seeds ou Créditos
- **THEN** o servidor recusa e nada é cobrado

### Requirement: Endereço antigo não vira beco

Os endereços das telas que saíram SHALL abrir a tela onde o conteúdo ficou.

#### Scenario: Link guardado

- **WHEN** a pessoa abre `/loja/temporada`, `/personalizar`, `/cartoes/memoria` ou `/sessao/<id>/leitura`
- **THEN** abre o Estilo, o Estilo, o Progresso ou a gravação, e nunca "Esta página não existe"
