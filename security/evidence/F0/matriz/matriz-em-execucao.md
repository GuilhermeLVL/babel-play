## Matriz rota × guarda

| Método | Caminho | Acesso | Escrita | Limitador |
| --- | --- | --- | --- | --- |
| GET | `/api/abertura` | PÚBLICA | — | — |
| POST | `/api/admin/armazenamento/reconciliar` | privada | sim | L9 |
| GET | `/api/admin/billing/pendentes` | privada | — | L14 |
| POST | `/api/admin/billing/reprocessar/:id` | privada | sim | L9 |
| GET | `/api/admin/calibracao/:id` | privada | — | L14 |
| GET | `/api/admin/erros` | privada | — | L14 |
| GET | `/api/admin/flags` | privada | — | L14 |
| PUT | `/api/admin/flags/:chave` | privada | sim | L9 |
| GET | `/api/admin/ia` | privada | — | L14 |
| GET | `/api/admin/medicao-de-uso` | privada | — | L14 |
| GET | `/api/admin/resumo` | privada | — | L14 |
| GET | `/api/admin/users` | privada | — | L14 |
| GET | `/api/admin/users/:id` | privada | — | L14 |
| PATCH | `/api/admin/users/:id` | privada | sim | L9 |
| PATCH | `/api/admin/users/:id/plan` | privada | sim | L9 |
| POST | `/api/ai/assistente/como-respondo` | privada | sim | L8 |
| POST | `/api/ai/assistente/correcao` | privada | sim | L8 |
| POST | `/api/ai/assistente/expressoes` | privada | sim | L8 |
| POST | `/api/ai/assistente/termos` | privada | sim | L8 |
| GET | `/api/ai/credentials` | privada | — | L8, L14 |
| POST | `/api/ai/credentials` | privada | sim | L8 |
| DELETE | `/api/ai/credentials/:id` | privada | sim | L8 |
| POST | `/api/ai/diario` | privada | sim | L8 |
| POST | `/api/ai/escrita` | privada | sim | L8 |
| POST | `/api/ai/explicar` | privada | sim | L8 |
| POST | `/api/ai/feedback` | privada | sim | L8 |
| GET | `/api/ai/glossario` | privada | — | L8, L14 |
| POST | `/api/ai/glossario` | privada | sim | L8 |
| DELETE | `/api/ai/glossario/:id` | privada | sim | L8 |
| POST | `/api/ai/leitura/parceiro` | privada | sim | L8 |
| POST | `/api/ai/llm/chat/completions` | privada | sim | L8 |
| POST | `/api/ai/mt` | privada | sim | L8 |
| POST | `/api/ai/mt/alternativas` | privada | sim | L8 |
| POST | `/api/ai/mt/polir` | privada | sim | L8 |
| POST | `/api/ai/providers/test` | privada | sim | L8 |
| POST | `/api/ai/resumir` | privada | sim | L8 |
| POST | `/api/ai/stt` | privada | sim | L8 |
| GET | `/api/ai/stt/available` | privada | — | L8, L14 |
| POST | `/api/ai/tts` | privada | sim | L8 |
| GET | `/api/ai/vozes` | privada | — | L8, L14 |
| GET | `/api/anki/decks` | privada | — | L14 |
| DELETE | `/api/anki/decks/:id` | privada | sim | L9, L11 |
| POST | `/api/anki/decks/:id/ativar` | privada | sim | L9, L11 |
| POST | `/api/anki/decks/:id/desativar` | privada | sim | L9, L11 |
| GET | `/api/anki/decks/:id/estruturas` | privada | — | L14 |
| GET | `/api/anki/decks/:id/notas` | privada | — | L14 |
| POST | `/api/anki/decks/:id/remapear` | privada | sim | L9, L11 |
| GET | `/api/anki/imports/:id` | privada | — | L14 |
| POST | `/api/anuncios/premiado/concluir` | privada | sim | L9 |
| POST | `/api/anuncios/premiado/iniciar` | privada | sim | L9 |
| GET | `/api/anuncios/premiado/minutos-do-dia` | privada | — | L14 |
| POST | `/api/billing/assinar` | privada | sim | L9 |
| POST | `/api/billing/cancelar` | privada | sim | L9 |
| POST | `/api/billing/comprar` | privada | sim | L9 |
| POST | `/api/billing/creditar-passe` | privada | sim | L9 |
| GET | `/api/billing/creditos` | privada | — | L14 |
| GET | `/api/billing/faturas` | privada | — | L14 |
| POST | `/api/billing/gastar` | privada | sim | L9 |
| GET | `/api/billing/status` | privada | — | L14 |
| POST | `/api/billing/teste` | privada | sim | L9 |
| POST | `/api/billing/trocar` | privada | sim | L9 |
| POST | `/api/billing/trocar/cancelar` | privada | sim | L9 |
| POST | `/api/billing/webhook/asaas` | PÚBLICA | sim | L1 |
| POST | `/api/erros-do-cliente` | privada | sim | L9 |
| POST | `/api/erros-do-cliente/falha` | PÚBLICA | sim | L6 |
| GET | `/api/exercises/historico` | privada | — | L14 |
| GET | `/api/exercises/recordes` | privada | — | L14 |
| GET | `/api/exercises/results` | privada | — | L14 |
| POST | `/api/exercises/rodada` | privada | sim | L9 |
| GET | `/api/flags` | PÚBLICA | — | L7 |
| GET | `/api/health` | PÚBLICA | — | — |
| GET | `/api/images/search` | privada | — | L13, L14 |
| POST | `/api/import/web` | privada | sim | L8 |
| POST | `/api/import/youtube` | privada | sim | L8 |
| POST | `/api/leitura/ajustar-nivel` | privada | sim | L8, L9 |
| GET | `/api/leitura/anotacoes` | privada | — | L14 |
| DELETE | `/api/leitura/anotacoes/:id` | privada | sim | L9 |
| POST | `/api/leitura/anotacoes/lote` | privada | sim | L9 |
| GET | `/api/leitura/chave` | privada | — | L14 |
| DELETE | `/api/me` | privada | sim | L9 |
| GET | `/api/me` | privada | — | L14 |
| PATCH | `/api/me` | privada | sim | L9 |
| GET | `/api/me/entitlements` | privada | — | L14 |
| GET | `/api/me/exportar` | privada | — | L12, L14 |
| GET | `/api/me/idade` | privada | — | L14 |
| PUT | `/api/me/idade` | privada | sim | L9 |
| POST | `/api/me/medicao-do-dia` | privada | sim | L9 |
| POST | `/api/me/responsavel/convite` | privada | sim | L9 |
| GET | `/api/me/uso` | privada | — | L14 |
| POST | `/api/metricas/captura` | PÚBLICA | sim | L5 |
| POST | `/api/metricas/ofertas` | PÚBLICA | sim | L5 |
| GET | `/api/metrics/maestria` | privada | — | L14 |
| GET | `/api/metrics/missoes` | privada | — | L14 |
| POST | `/api/metrics/presenca` | privada | sim | L9 |
| GET | `/api/metrics/profile` | privada | — | L14 |
| POST | `/api/metrics/seeds/creditar` | privada | sim | L9 |
| POST | `/api/metrics/seeds/gastar` | privada | sim | L9 |
| POST | `/api/metrics/seeds/reembolso` | privada | sim | L9 |
| GET | `/api/metrics/temporada` | privada | — | L14 |
| GET | `/api/metrics/xp` | privada | — | L14 |
| GET | `/api/ops/saude` | PÚBLICA | — | L2 |
| GET | `/api/rank/:jogo` | PÚBLICA | — | L4 |
| POST | `/api/rank/:jogo` | PÚBLICA | sim | L3 |
| GET | `/api/ready` | PÚBLICA | — | — |
| POST | `/api/responsavel/aceitar` | privada | sim | L9 |
| GET | `/api/responsavel/convite` | privada | — | L14 |
| GET | `/api/responsavel/familia` | privada | — | L14 |
| POST | `/api/responsavel/familia/menores` | privada | sim | L9 |
| DELETE | `/api/responsavel/familia/menores/:menorId` | privada | sim | L9 |
| PATCH | `/api/responsavel/familia/menores/:menorId` | privada | sim | L9 |
| POST | `/api/responsavel/familia/menores/:menorId/apagar` | privada | sim | L9 |
| POST | `/api/responsavel/familia/relato-do-dia` | privada | sim | L9 |
| GET | `/api/responsavel/familia/resumo-semanal` | privada | — | L14 |
| GET | `/api/responsavel/vinculados` | privada | — | L14 |
| GET | `/api/sessions` | privada | — | L14 |
| POST | `/api/sessions` | privada | sim | L9 |
| DELETE | `/api/sessions/:id` | privada | sim | L9 |
| GET | `/api/sessions/:id` | privada | — | L14 |
| PATCH | `/api/sessions/:id` | privada | sim | L9 |
| GET | `/api/sessions/:id/audio` | privada | — | L14 |
| POST | `/api/sessions/:id/audio` | privada | sim | L9 |
| GET | `/api/sessions/:id/capa` | privada | — | L14 |
| PATCH | `/api/sessions/:id/meta` | privada | sim | L9 |
| POST | `/api/sessions/:id/utterances` | privada | sim | L9 |
| PUT | `/api/sessions/:id/utterances` | privada | sim | L9 |
| PATCH | `/api/sessions/utterances/:uid` | privada | sim | L9 |
| GET | `/api/sessions/utterances/all` | privada | — | L14 |
| POST | `/api/sessions/utterances/relabel` | privada | sim | L9 |
| GET | `/api/settings` | privada | — | L14 |
| PUT | `/api/settings` | privada | sim | L9 |
| POST | `/api/tutor/chat` | privada | sim | L8 |
| GET | `/api/vocab` | privada | — | L14 |
| DELETE | `/api/vocab/:id` | privada | sim | L9 |
| PATCH | `/api/vocab/:id` | privada | sim | L9 |
| DELETE | `/api/vocab/:id/audio` | privada | sim | L9 |
| GET | `/api/vocab/:id/audio` | privada | — | L14 |
| PUT | `/api/vocab/:id/audio` | privada | sim | L9 |
| PUT | `/api/vocab/:id/bandeira` | privada | sim | L9 |
| POST | `/api/vocab/:id/desfazer` | privada | sim | L9 |
| PUT | `/api/vocab/:id/etiquetas` | privada | sim | L9 |
| GET | `/api/vocab/:id/memoria` | privada | — | L14 |
| PUT | `/api/vocab/:id/nota` | privada | sim | L9 |
| GET | `/api/vocab/:id/ocorrencias` | privada | — | L14 |
| POST | `/api/vocab/:id/review` | privada | sim | L9 |
| DELETE | `/api/vocab/audio` | privada | sim | L9 |
| POST | `/api/vocab/bulk-add` | privada | sim | L9 |
| GET | `/api/vocab/conteudo` | privada | — | L14 |
| GET | `/api/vocab/distribuicao-dificuldade` | privada | — | L14 |
| GET | `/api/vocab/etiquetas` | privada | — | L14 |
| GET | `/api/vocab/inicio-da-contagem` | privada | — | L14 |
| POST | `/api/vocab/lote` | privada | sim | L9 |
| DELETE | `/api/vocab/marcadas` | privada | sim | L9 |
| GET | `/api/vocab/marcadas` | privada | — | L14 |
| PUT | `/api/vocab/marcadas` | privada | sim | L9 |
| PUT | `/api/vocab/marcadas/lote` | privada | sim | L9 |
| POST | `/api/vocab/marcadas/lote/desfazer` | privada | sim | L9 |
| GET | `/api/vocab/memoria-por-baralho` | privada | — | L14 |
| GET | `/api/vocab/opcoes-da-revisao` | privada | — | L14 |
| PUT | `/api/vocab/opcoes-da-revisao` | privada | sim | L9 |
| GET | `/api/vocab/pagina` | privada | — | L14 |
| GET | `/api/vocab/palavra` | privada | — | L14 |
| GET | `/api/vocab/para-jogo` | privada | — | L14 |
| POST | `/api/vocab/para-jogo` | privada | sim | L9 |
| POST | `/api/vocab/relabel` | privada | sim | L9 |
| GET | `/api/vocab/resumo` | privada | — | L14 |
| GET | `/api/vocab/vistas` | privada | — | L14 |

### Limitadores, na ordem de montagem

| Rótulo | Prefixos cobertos |
| --- | --- |
| L1 (escrita) | `/api/billing/webhook/asaas` |
| L2 (leitura) | `/api/ops` |
| L3 (escrita) | `/api/rank` |
| L4 (leitura) | `/api/rank` |
| L5 (todos) | `/api/metricas` |
| L6 (todos) | `/api/erros-do-cliente/falha` |
| L7 (todos) | `/api/flags` |
| L8 (todos) | `/api/ai`, `/api/import`, `/api/tutor`, `/api/leitura/ajustar-nivel` |
| L9 (escrita) | `/api/sessions`, `/api/vocab`, `/api/settings`, `/api/exercises`, `/api/metrics`, `/api/images`, `/api/me`, `/api/erros-do-cliente`, `/api/billing`, `/api/anki`, `/api/admin`, `/api/audio`, `/api/responsavel`, `/api/anuncios`, `/api/leitura` |
| L10 (escrita) | `/api/anki/imports` |
| L11 (escrita) | `/api/anki/decks` |
| L12 (todos) | `/api/me/exportar` |
| L13 (todos) | `/api/images/search` |
| L14 (leitura) | `/api` |
