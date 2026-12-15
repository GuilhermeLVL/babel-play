## ADDED Requirements

### Requirement: A matriz enxerga routers aninhados

A leitura da matriz rota × guarda SHALL incluir as rotas de routers montados dentro de outros routers, em qualquer
profundidade, com o caminho completo, classificadas pela posição da camada de topo do app (SEC-F0-2).

#### Scenario: Router dentro de router

- **WHEN** um router é montado com `outroRouter.use('/prefixo', router)` e `outroRouter` é montado no app
- **THEN** as rotas dele aparecem na matriz como `/api/<pai>/prefixo/<rota>`, passam pelo portão de limitador e, com
  parâmetro no caminho, exigem semeadura em `tests/seguranca/idor.test.ts`
