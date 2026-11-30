# Prova negativa dos três portões — refeita em 2026-11-29

Refeita na árvore de hoje (`integracao/backlog` em `55d15e19`), porque a de 09/09 é de antes de
dois meses de mudanças em `eslint.config.js` e `sgconfig.yml`. Três arquivos temporários no layout
da árvore-alvo, um por camada:

- `server/dominios/prova/rotas/prova.ts`: `process.env`, `console.log` e `db.select()` direto.
- `server/dominios/prova/servico/s.ts` e `server/dominios/prova/repositorio/r.ts`: `console.log`.

```
=== ast-grep scan server/dominios
server/dominios/prova/rotas/prova.ts:6:10: warning[rota-fala-com-o-banco]: Rota chamando o Drizzle direto. `server/db/repositories/` existe para concentrar a aplicação do `userId`; contornar esse ponto é a classe de falha que F3-06 mediu (vazamento entre contas). Se a chamada é legítima (health probe, por exemplo), ela precisa de motivo escrito.
server/dominios/prova/rotas/prova.ts:4:17: warning[env-fora-de-config]: `process.env` lido dentro de uma rota. Configuração espalhada pelos handlers torna o deploy irreprodutível e esconde de qualquer inventário quais variáveis o servidor realmente exige.
saida=0
=== eslint server/dominios

server/dominios/prova/repositorio/r.ts
  2:3  error  Unexpected console statement  no-console

server/dominios/prova/rotas/prova.ts
  5:3  error  Unexpected console statement  no-console

server/dominios/prova/servico/s.ts
  2:3  error  Unexpected console statement  no-console

✖ 3 problems (3 errors, 0 warnings)
```

As três regras ACUSAM na árvore que ainda não existe. Depois, `server/dominios/` foi apagado e
`git status server` voltou vazio.

**O que esta prova também mostra, e não muda aqui:** `env-fora-de-config` e `rota-fala-com-o-banco`
têm `severity: warning`, e o `ast-grep scan` da CI sai com 0 mesmo acusando (`saida=0` acima). É
desenho (censo, com cinco avisos legítimos hoje em `erros.ts`, `anuncios.ts`, `ops.ts` e
`health.ts`), não regressão; promover a `error` é change própria. O `no-console` é `error` e reprova.
