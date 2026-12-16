## Why

A F3 da auditoria red team (`security/F3-findings.md`, ramo `security/f1-f4-local`) achou o **SEC-F3-2 (P1)**: o
`contexto` da fala (texto do cliente, 3 × 300 caracteres) ia ao prompt da tradução FORA dos delimitadores de dado, sem
saneamento, mas a fala de até 4 palavras não o levava na chave do cache (`chaveDeTraducao`). Um adulto mandava
"thank you" com uma instrução no contexto; a resposta obediente era gravada sob a chave de "thank you" puro, no L1 e no
L2 (disco, 30 dias, compartilhado por todas as contas), e qualquer conta, inclusive de menor, que dissesse "Thank you!"
no modo intérprete a recebia do cache. Nem a resposta nova nem o acerto de cache passavam pela moderação de saída para
perfil protegido, e a gravação no L2 sobrescrevia linha viva (`onConflictDoUpdate`).

## What Changes

- **O que vai ao prompt é o que entra na chave.** `contextoDoPedido` (`server/ai/cacheDeTraducao.ts`) decide uma vez:
  texto escrito e fala de até 4 palavras vão ao modelo SEM contexto (a premissa que já justificava a chave sem
  contexto); a fala mais longa vai com as linhas saneadas, e a chave leva exatamente essas linhas.
- **Contexto delimitado e saneado.** `userComunicativo` põe o contexto como JSON numa linha entre `<<< >>>`, e cada
  linha passa por `sanearDado` (a regra do glossário, agora com nome geral: sem `<` `>`, sem quebra de linha nem
  formatação invisível). O `system` da fala diz que o contexto também é dado. Os dois textos fixos mudaram, então a
  `VERSAO_DO_PROMPT` (hash calculado) muda sozinha e o L2 de antes deixa de ser servido.
- **Só se compartilha saída limpa.** `guardarTraducao` só grava (L1 e L2) o que passa em `podeCompartilhar`: forma
  (tradução de até 4× a fonte + 40 caracteres), a mesma moderação do tutor como para perfil protegido
  (`moderarSaidaDoTutor`) e, no L2, o filtro de dado pessoal aplicado à TRADUÇÃO.
- **O L2 não sobrescreve linha viva.** `cacheDeTraducaoRepo.gravar` só regrava a linha da chave se ela já venceu
  (`setWhere` no `onConflictDoUpdate`); sem o limite, nunca sobrescreve. Em vez de `doNothing` puro, para a linha
  vencida ainda não podada não travar a chave até a poda diária.
- **Perfil protegido modera a tradução.** `traduzirNoNivel` passa a tradução servida, nova OU vinda do cache, por
  `recusaSeSaidaBarrada` (o mesmo filtro das outras funções e do parceiro de leitura). Barrada: 502 `saida_filtrada`,
  nada vai ao cache. Adulto não muda.

## Decisões e riscos aceitos

- **Fala curta perde o contexto no prompt.** Escolhido em vez de pôr o contexto na chave sempre: a fala curta é a que
  mais se repete e o acerto de cache dela é o motivo do L2; o design do cache já assumia que ela não depende de contexto.
  Risco: pronome ambíguo em fala de até 4 palavras pode sair menos preciso.
- **A checagem de forma pode recusar tradução legítima longa** (idioma que expande muito a partir de 1–2 caracteres).
  Custo: a frase é paga de novo, nada é servido errado.
- **O texto da fala em si** (`<<<texto>>>`) continua sem saneamento de `>>>`: mudar o texto a traduzir altera a
  tradução. A injeção pelo próprio texto (H-F3-b) fica contida pela checagem antes do cache e pela moderação do menor;
  a cerca única para todo dado de prompt é a change `contencao-de-prompt-unica` (SEC-F3-5).
- **Moderação no hot path.** Uma leitura de idade (`ehMenor`) por tradução servida e o filtro local (sem rede) em cada
  gravação. Se o moderador ganhar a opção C (classificador por IA), reavaliar o custo na gravação do cache.

## Nao-escopo

A moderação v2 (SEC-F3-1: normalização, confusáveis, classificador), o cancelamento em laço (SEC-F3-3), o proxy BYOK
(SEC-F3-4) e a cerca única de prompt (SEC-F3-5).

## Impact

- `server/ai/cacheDeTraducao.ts`, `server/ai/nucleo/traduzirNoNivel.ts`, `server/db/repositories/cacheDeTraducao.ts`,
  `src/lib/traducao/promptComunicativo.ts`.
- Testes: `tests/seguranca/cache-de-traducao-envenenado.test.ts` (novo, pela rota HTTP real), ajustes em
  `tests/promptComunicativo.test.ts`, `tests/integration/cache-de-traducao-persistente.test.ts`,
  `tests/integration/nuance-registro-e-variante.test.ts` (versão do prompt nova) e `tests/saida-filtrada-cobertura.test.ts`
  (a tradução saiu da lista de exceções).
- Operação: no deploy, o L2 atual deixa de ser servido (versão nova do prompt) e é podado pelo TTL; o custo de tradução
  sobe até o cache se refazer.
