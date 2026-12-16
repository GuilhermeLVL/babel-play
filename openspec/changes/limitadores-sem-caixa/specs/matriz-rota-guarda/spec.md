## ADDED Requirements

### Requirement: O roteamento não depende de caixa nem de barras repetidas

Todo router do servidor SHALL casar o caminho com diferença de caixa (`caseSensitive: true`), e o servidor SHALL colapsar barras
repetidas do pathname antes de qualquer roteamento, para que nenhuma variante da URL escape de um limitador montado em sub-prefixo.

#### Scenario: Caixa trocada num trecho

- **WHEN** um pedido autenticado vai a `/api/me/EXPORTAR` ou `/api/images/SEARCH`
- **THEN** a resposta é 404 `rota_inexistente` e nenhuma rota executa

#### Scenario: Barra repetida

- **WHEN** o pedido vai a `/api/me//exportar` mais de 5 vezes na hora
- **THEN** o 6º recebe 429, no mesmo balde de `/api/me/exportar`

### Requirement: Todo 429 diz quando voltar

Toda resposta 429 do app SHALL levar o cabeçalho `Retry-After` em segundos, escrito pela rota quando ela sabe a espera, e `60` quando não.

#### Scenario: Teto escrito à mão

- **WHEN** o feedback de IA, o placar ou o teto de anúncios responde 429
- **THEN** a resposta traz `Retry-After`
