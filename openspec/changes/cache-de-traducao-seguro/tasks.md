> SEC-F3-2 da F3 da auditoria red team (`security/F3-findings.md`, ramo `security/f1-f4-local`). O teste de regressão
> falha no código antigo (5 de 5) e passa no novo.

## 1. O que vai ao prompt entra na chave

- [x] 1.1 `contextoDoPedido` em `server/ai/cacheDeTraducao.ts`: fala ≤ 4 palavras e texto escrito sem contexto; fala longa com `linhasDeContexto`.
- [x] 1.2 `chaveDeTraducao` usa as linhas exatas de `contextoDoPedido`; `traduzirNoNivel` monta o prompt com elas.

## 2. Contexto delimitado e saneado

- [x] 2.1 `sanearDado` (a regra do glossário, nome geral; `sanearDoGlossario` fica como apelido) e `linhasDeContexto` em `promptComunicativo.ts`.
- [x] 2.2 `userComunicativo`: contexto como JSON entre `<<< >>>`; `system` da fala diz que o contexto é dado.
- [x] 2.3 `VERSAO_DO_PROMPT` muda sozinha (hash do texto fixo); `nuance-registro-e-variante.test.ts` fixa o valor novo.

## 3. Só se compartilha saída limpa

- [x] 3.1 `podeCompartilhar`: forma (≤ 4× a fonte + 40), `moderarSaidaDoTutor` como perfil protegido, `PARECE_DADO_PESSOAL` na tradução (L2).
- [x] 3.2 `cacheDeTraducaoRepo.gravar` só regrava linha vencida (`setWhere`); sem limite, nunca sobrescreve.

## 4. Perfil protegido

- [x] 4.1 `traduzirNoNivel`: `recusaSeSaidaBarrada(ctx, 'traducao', ehMenor, texto)` no acerto do cache e na resposta nova; barrada não vai ao cache.
- [x] 4.2 `saida-filtrada-cobertura.test.ts`: `traduzirNoNivel.ts` sai da lista de exceções.

## 5. Regressão

- [x] 5.1 `tests/seguranca/cache-de-traducao-envenenado.test.ts`, pela rota HTTP real (JWT, `exigirContaLiberada`): cache vazio + contexto
      malicioso (fala curta e longa), cache já preenchido, perfil menor (16 anos), linha viva não sobrescrita.
- [x] 5.2 Verificado: 5 falhas em `origin/main`, verde com a mudança.
