# Tarefas

> Em toda tarefa: `npm run typecheck`, `npm run lint` e os testes dos arquivos tocados.

- [x] 1.1 Todo `Router()` do servidor com `caseSensitive: true`. Verificar: `tests/seguranca/limitadores-sem-caixa.test.ts` (varre o fonte e cobra a opção).
- [x] 1.2 Middleware `caminhoCanonico` no topo do `criarApp` (colapsa `//+` no pathname). Verificar: `/api/me//exportar` conta no balde de 5/h.
- [x] 1.3 `garantirRetryAfterNo429` no topo, espera exata nos tetos de anúncios (dia, mês, IP). Verificar: todo 429 do teste tem `Retry-After`.
- [x] 1.4 `prefix` por balde no store de banco (fim do `ERR_ERL_DOUBLE_COUNT`).
- [x] 1.5 Teste de regressão gerado da matriz: variante em maiúsculas (segmento e mount) = 404; `//` = resposta da canônica; percent-encoding = 404; barra final no mesmo balde.
- [x] 1.6 Atualizar `tests/integration/rate-limit-escrita.test.ts`: o remapear em maiúsculas agora é 404, não 429 no 11º.
