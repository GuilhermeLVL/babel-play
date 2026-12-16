## Why

A rodada de segurança F4 achou dois furos nos tetos de taxa (`SEC-F4-1`, P2, e `SEC-F4-3`, P3).

**SEC-F4-1.** O app Express é case-sensitive (`app.set('case sensitive routing', true)`), mas cada `Router()` filho casava SEM
caixa, e os limitadores moram em SUB-prefixos (`app.use('/api/me/exportar', ...)`, `/api/images/search`, `/api/anki/imports`,
`/api/anki/decks`). Mudar a caixa de um trecho fazia o app não casar o limitador e o router casar a rota:
`/api/me/EXPORTAR` aceitou 30 pedidos depois do 429 (teto 5/h); `/api/images/SEARCH` 100 sem 429; `/api/anki/IMPORTS/:id/notas`
400 lotes sem limitador. A correção de 27/11 (regex `/i` nos baldes do Anki) foi parcial: tratou o sintoma em dois baldes.
Ao verificar, apareceu o mesmo furo por outra porta: o Express consome o prefixo do mount MAIS UMA barra opcional, então
`/api/me//exportar` também chega à rota e pula o limitador de sub-prefixo.

**SEC-F4-3.** 429 sem `Retry-After` no feedback de IA (`standardHeaders: false`), nos tetos de anúncios, no envio do placar e em
outros tetos escritos à mão. O cliente não sabe quando voltar.

## What Changes

- **Roteamento case-sensitive inteiro (opção a).** Todo `Router()` do servidor passa a `Router({ caseSensitive: true })`. Uma
  variante em outra caixa vira 404 (`rota_inexistente`), nunca chega a uma rota nem pula um limitador. Os ids/tokens em parâmetros
  seguem como estão (parâmetro é valor, não trecho de caminho).
- **Caminho canônico no topo.** Um middleware antes de qualquer roteamento colapsa `//+` do pathname numa barra (query intacta),
  de modo que limitador, portão de segundo fator e router enxerguem a mesma URL.
- **`Retry-After` em todo 429.** Uma rede de segurança no topo (`garantirRetryAfterNo429`) põe `Retry-After: 60` em qualquer 429
  que saia sem o cabeçalho; os tetos que sabem a espera exata (diário, mensal, placar, falhas de auth, upload ocupado, exportação)
  escrevem a própria, que prevalece.
- **Fim do `ERR_ERL_DOUBLE_COUNT`.** O store de banco passa a declarar `prefix` por balde: o `writeLimiter` e o do remapear do Anki
  contam a mesma chave em baldes DIFERENTES, o que não é dupla contagem.
- Teste de regressão `tests/seguranca/limitadores-sem-caixa.test.ts`, com os casos GERADOS da matriz rota × guarda.

## Decisão: (a) case-sensitive, e não (b) normalizar para minúsculas

(b) reescreveria a URL para minúsculas e quebraria todo valor case-sensitive no caminho (ids de exibição, tokens de convite,
`:jogo` e afins); também esconderia o erro do cliente em vez de recusá-lo. (a) é local ao roteamento, não toca em valor nenhum,
e é o que o app já declara; os routers só não herdavam a opção (`Router()` não herda do app no Express 4). Nenhum cliente (`src/`,
scripts, e2e) usa caixa diferente da declarada (verificado por busca).

## Non-Goals

Não muda cotas nem valores de teto, não altera a lógica da rota de lotes do Anki (só o roteamento/limitador), não mexe em billing,
moderação nem cache de tradução. O portão de segundo fator em `/api/admin` segue decidindo pela caixa BAIXA do caminho, de propósito
(mais restritivo).

## Impact

`server/routes/*.ts` e `server/audio/loopback.ts` (uma linha por router), `server/http/app.ts`, `server/http/caminhoCanonico.ts`,
`server/lib/retryAfter.ts`, `server/lib/rateLimitStore.ts`, `server/routes/anuncios.ts` (espera exata). O Worker usa o
mesmo Express, então vale igual. Risco: cliente antigo que usasse caixa errada passa a receber 404 (nenhum conhecido).
