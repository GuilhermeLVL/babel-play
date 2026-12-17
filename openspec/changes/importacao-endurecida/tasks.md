> IDs da F2/F4 da auditoria de segurança (`security/F2-findings.md`, `security/F4-findings.md` na branch
> `security/f1-f4-local`). Cada item tem um teste de regressão que falha antes da mudança e passa depois.

## 1. SEC-F2-1 / SEC-F4-2: limpeza do campo do Anki em tempo linear

- [x] 1.1 `limparCampo`: regexes com fechamento só até o último fechamento (`ateOUltimo`); `extrairCloze` e imagens de
      `extrairMidia` por `indexOf`. Diferencial contra a versão antiga: 300 mil entradas aleatórias, zero diferenças.
- [x] 1.2 `remapearNota`: campo bruto cortado em `TETOS_DA_NOTA.campoBruto` antes de limpar.
- [x] 1.3 Regressão pura (`importacao-endurecida-campo.test.ts`): `<`, `<a`, `<img`, `[sound:`, `漢[`, `か[`, `{{c1::`
      repetidos (50 mil) abaixo de 200 ms em `limparCampo`/`extrairMidia`/`extrairCloze`. Antes: 1,4 s a 13 s.
- [x] 1.4 Regressão pela rota (`importacao-endurecida-lote.test.ts`, conta real, modo público): lote de 500 notas de `<`
      abaixo de 2,5 s (antes ~11 s neste Mac); remapear de 40 notas com campo de 50 mil `<` abaixo de 3 s (antes ~100 s).

## 2. SEC-F2-2: import web com tetos de DOM

- [x] 2.1 `server/import/web.ts`: teto de tags de abertura no HTML cru (30.000) antes do `parseHTML`; elementos (15.000),
      profundidade (64) e peso (150.000) no DOM antes do `Readability`; `maxElemsToParse`.
- [x] 2.2 Regressão pela rota (`importacao-endurecida-web.test.ts`, servidor em loopback): 1.500 `<div>` aninhados → 400
      em menos de 1 s (antes ~47 s neste Mac); acima de cada teto → 400; artigo comum → 200; artigo longo → 200.
- [x] 2.4 CI: o pior caso dentro dos tetos antigos levou 4–9 s com cobertura. Tetos apertados (pior caso local ~1 s → ~300
      ms) e o teste passou a comparar com uma linha de base medida no mesmo processo (o artigo longo): cinco formas de pior
      caso e a cadeia no teto de tags abaixo de max(4× a linha de base, 1,5 s). Com cobertura: ~550 ms contra ~410 ms.
- [x] 2.5 CI da main: a cadeia de 29.990 `<div>` passava o teto de tags e o parse (~3 s com cobertura) vinha antes da recusa
      por profundidade. `profundidadeEstimadaAcimaDe` (teto 1.024 = 16 × 64) recusa antes do `parseHTML`; testes unitários
      em `importacao-endurecida-profundidade.test.ts` e a rota recusa em menos de 200 ms.
- [x] 2.3 Revisão de segurança: a conta de profundidade/peso parte do DOCUMENTO (todos os elementos do topo), não do
      `documentElement`. Regressão: cadeia de 1.500 `<div>` irmã do `<html>` (ou ao lado de um fragmento sem `<html>`) →
      400 em menos de 1 s (antes: 3,6 s e 6,5 s).

## 3. SEC-F2-6: `.apkg` com VIEW no leitor do navegador

- [x] 3.1 `lerApkg`: `conferirTabelas` recusa view, tabela virtual e coluna gerada/oculta nas tabelas que a leitura consulta.
- [x] 3.1b Revisão de segurança: o tipo vem de `pragma_table_list` (schema já interpretado; o `sql.js` traz SQLite 3.54),
      não da coluna `type` do `sqlite_master` (gravável com `writable_schema`); a linha crua ainda exige `rootpage > 0` e
      `CREATE TABLE`; schema incoerente ("malformed") vira a mesma recusa clara. Regressão: `writable_schema` com `type`
      mentindo → recusa com mensagem (antes: erro cru do SQLite).
- [x] 3.2 `lerBaralhoNoNavegador`: prazo de 3 minutos, com `worker.terminate()` e mensagem amigável.
- [x] 3.3 Regressão (`importacao-endurecida-campo.test.ts`, com `tests/harness/lerApkgNode.ts`): `notes` como VIEW recursiva
      recusada em menos de 1 s; `NOTES` em maiúsculas, coluna gerada e `cards` como VIEW recusados; coleção comum segue lida.

## 4. Verificação

- [x] 4.1 Testes de anki/import/segurança verdes; `npm run typecheck`; eslint/prettier nos arquivos tocados.
