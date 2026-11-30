# Decisão do dono — 2026-11-29

**A árvore-alvo e a ordem da `proposal.md` estão APROVADAS como escritas** (tarefa 2.1). O dono
delegou a decisão e a execução das tarefas 3.1–3.3 na branch `integracao/backlog`.

## O que a decisão encontrou já feito

A proposta é de 09/09 e três das changes que ela abre foram executadas e arquivadas no mesmo dia,
sem que o `tasks.md` desta proposta fosse marcado:

| tarefa | change arquivada                                     | estado em 29/11                                                                                                                                                                     |
| ------ | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3.1    | `archive/2026-09-09-dividir-arquivos-deus` (1.1)     | `criarApp()` em `server/http/app.ts`; a rota do chat saiu para `server/routes/tutor.ts`; `server.ts` tem 139 linhas; `tests/caracterizacao/montagem-espelha-o-server.test.ts` verde |
| 3.2    | `archive/2026-09-09-portoes-cobram-por-camada`       | globs por camada nas três regras; prova negativa REFEITA hoje em `evidencias/`                                                                                                      |
| 3.3    | `archive/2026-09-09-dividir-arquivos-deus` (1.2–1.7) | `api.ts` (50 linhas), o espelho (134) e `server.ts` seguem divididos; `LiveCapture`, `Play` e `App` CRESCERAM de novo                                                               |

## Os arquivos-deus em 29/11

| arquivo                                | 09/09 (antes) | 29/11 |
| -------------------------------------- | ------------: | ----: |
| `src/components/views/LiveCapture.tsx` |         4.260 | 4.942 |
| `src/components/views/Play.tsx`        |         3.522 | 4.106 |
| `src/App.tsx`                          |         1.030 | 1.012 |
| `src/components/views/Analysis.tsx`    |         2.886 | 1.043 |

O que sobra em `LiveCapture` e `Play` é UM fechamento só: 421 e ~300 declarações no corpo do
componente, e o `return` do `LiveCapture` (1.060 linhas) cita 188 nomes desse fechamento. As fatias
do `mapa.csv` que eram separáveis sem mudar a ordem dos hooks já saíram em setembro. A rodada de
29/11 tira o que ainda é separável sem mudar comportamento (topo de módulo, funções puras de
derivação e de texto, telas sob demanda do App) e REGISTRA o resto em `tasks.md`, 3.3.
