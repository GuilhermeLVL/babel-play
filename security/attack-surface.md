<!-- GERADO por security/scripts/inventario-de-rotas.mjs — não edite a tabela à mão; a seção "Conferência manual" é escrita à mão em security/attack-surface.manual.md e anexada. -->
# Superfície de ataque HTTP do Frasy (F0)

Gerado a partir do código (`server/http/app.ts`, `server/routes/**`, `server/audio/loopback.ts`). `authMiddleware` montado em `server/http/app.ts:552`: tudo o que é montado antes é público.

Total: **182 rotas Express** (12 públicas, 170 atrás de sessão), mais as rotas do Worker, do site estático e do Worker de anúncios (seção ao final).

Legenda: `[app]` = limitador montado por prefixo em `app.ts`; `[rota]` = middleware na declaração da rota; `[handler]` = teto chamado dentro do handler. "não-convidado" = `exigirContaParaEscrever` (o convidado anônimo só escreve em STT/MT/feedback/tutor/exclusão). Toda rota privada passa também por `portaDoCadastro` e `versaoDaChaveNaRequisicao`. `*` = conferir.

## Guardas montadas por prefixo em `server/http/app.ts`

| linha | prefixos | guarda | condição |
| --- | --- | --- | --- |
| 195 |  | requestIdMiddleware | antes do auth |
| 201 | /api | cabeçalho x-babel-versao | antes do auth |
| 210 |  | exigirOrigem() | antes do auth |
| 234 |  | middlewareDeMetricas() | antes do auth |
| 245 |  | jsonAntesDoAuth() | antes do auth |
| 277 |  | helmet (CSP de diretivasDeCsp) | antes do auth |
| 398 |  | isolamento | antes do auth |
| 422 | /api/billing/webhook/asaas | writeLimiter | antes do auth, modo público |
| 426 | /api/ops | limitadorDeLeitura() | antes do auth, modo público |
| 435 | /api/rank | writeLimiter | antes do auth, modo público |
| 438 | /api/rank | limitadorDoPlacar() | antes do auth, modo público |
| 443 | /api/rank/:jogo | POST: opcoes.autenticacao ?? authMiddleware + exigirAdultoDeclarado | antes do auth, modo público |
| 454 | /api/metricas | rateLimit 30/60s (METRIC_RATELIMIT_TELEMETRIA, banco) | antes do auth, modo público |
| 473.5 | /api/erros-do-cliente/falha | tetoDeFalhas [montagem] | antes do auth |
| 486 | /api/flags | rateLimit 60/60s (METRIC_RATELIMIT_FLAGS, banco) | antes do auth, modo público |
| 537 | /api | criarLimitadorDeFalhas (só 401 com credencial) 30/900s (METRIC_RATELIMIT_AUTH, banco) | antes do auth, modo público |
| 552 | /api | authMiddleware (JWT Supabase) | depois do auth |
| 556 | /api | portaDoCadastro | depois do auth |
| 561 | /api | exigirContaParaEscrever | depois do auth |
| 564 | <ROTAS_DE_CORPO_GRANDE> | jsonDepoisDoAuth() | depois do auth |
| 565 | <ROTAS_DE_CORPO_MEDIO> | jsonMedioDepoisDoAuth() | depois do auth |
| 569 | /api | exigirAal2SeTiver2fa() | depois do auth |
| 572 | /api | versaoDaChaveNaRequisicao | depois do auth |
| 575 | /api/ai, /api/import, /api/tutor, /api/leitura/ajustar-nivel | expensiveLimiter | depois do auth |
| 581 | /api/ai, /api/sessions, /api/import, /api/vocab, /api/anki, /api/metrics, /api/exercises, /api/settings, /api/images, /api/tutor, /api/leitura | exigirContaLiberada | depois do auth |
| 601 | /api/sessions, /api/vocab, /api/settings, /api/exercises, /api/metrics, /api/images, /api/me, /api/erros-do-cliente, /api/billing, /api/anki, /api/admin, /api/audio, /api/responsavel, /api/anuncios, /api/leitura | writeLimiter | depois do auth, modo público |
| 639 | /api/anki/imports | loteDeImportLimiter | depois do auth, modo público |
| 640 | /api/anki/decks | remapearAnkiLimiter | depois do auth, modo público |
| 647 | /api/me/exportar | limitadorDeExportacao() | depois do auth, modo público |
| 648 | /api/images/search | limitadorDeBuscaDeImagem() | depois do auth, modo público |
| 649 | /api | limitadorDeLeitura() | depois do auth, modo público |
| 690 | /api/audio | stub 403 (captura de áudio indisponível no hospedado) | depois do auth |
| 708 | /api | 404 JSON da API | depois do auth |

## Rotas públicas (sem sessão) e justificativa

| método | caminho | auth | rate limit | validação | justificativa (allowlist de `tests/seguranca/matriz-de-rotas.test.ts`) | arquivo:linha |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/api/abertura` | nenhuma | NENHUM | sem entrada | devolve dois booleanos lidos do ambiente — nem consulta faz. A tela de login cai em "aberto" se a resposta falhar, então um balde só acrescentaria um jeito de degradar o login. | server/http/app.ts:478 |
| POST | `/api/billing/webhook/asaas` | webhook-token (asaas-access-token, tempo constante) | writeLimiter [app]; limitadorDeTokenErrado() [handler] | zod: eventoSchema | o Asaas não tem JWT de usuário nenhum. A autenticação é própria (header `asaas-access-token`, comparação em tempo constante) e sem o segredo configurado ela recusa tudo. | server/routes/billing.ts:1320 |
| POST | `/api/erros-do-cliente/falha` | nenhuma | tetoDeFalhas [montagem] | zod: falhaSchema | o contador ANÔNIMO de falhas de preparo do visitante (change `modelos-confiaveis-e-offline`, opção "a" do dono): só `{tipo, aparelho, modelo}` de listas fechadas, com `.strict()`; quem mais precisa ser visto é quem não tem conta, e ficar antes do auth garante que a rota não conhece identidade. Corpo de 8 KB, balde próprio por HMAC do IP (o IP não é gravado); só incrementa `cliente_falha_total`. | server/routes/erros.ts:136 |
| GET | `/api/flags` | opcional (token só define o plano) | rateLimit 60/60s (METRIC_RATELIMIT_FLAGS, banco) [app] | sem entrada | feature flags (Fase 6b), lidas também por quem não tem conta (servidor em memória do modo anônimo, convidado da Fase 7). Token opcional só escolhe o plano; sai o resultado avaliado (ligada + payload), nunca regras, listas de ids ou percentual. Balde próprio por IP no modo público. | server/http/app.ts:498 |
| GET | `/api/health` | nenhuma | NENHUM | sem entrada | liveness do HEALTHCHECK do Dockerfile e do uptime.yml. Um 429 aqui faria o orquestrador REINICIAR um processo vivo — e, atrás de proxy sem TRUST_PROXY, um estranho esgotaria o balde de todos. O custo é um `SELECT 1 FROM sessions LIMIT 1`. | server/http/app.ts:402 |
| POST | `/api/metricas/captura` | nenhuma | rateLimit 30/60s (METRIC_RATELIMIT_TELEMETRIA, banco) [app] | validador próprio: validarRelatorioDeCaptura | telemetria ANÔNIMA de qualidade da captura (latências, fator de tempo real, quedas de motor): funciona igual com e sem conta, e ficar antes do auth é o que garante que ela não conhece identidade. Corpo de 8 KB, balde próprio por IP no modo público, nada é gravado — só observado em histograma. | server/routes/metricasCaptura.ts:277 |
| POST | `/api/metricas/ofertas` | nenhuma | rateLimit 30/60s (METRIC_RATELIMIT_TELEMETRIA, banco) [app] | validador próprio: validarLoteDeOfertas | o funil de conversão das ofertas de planos (Fase 8): evento, gatilho, componente, plano atual/sugerido e variante — nenhum id de pessoa. Precisa funcionar sem conta (a conversão convidado → conta é a que mais importa) e ficar antes do auth garante que não conhece identidade. Mesmo corpo de 8 KB e balde por IP de `/api/metricas`; labels de alfabeto fechado; nada é gravado. | server/routes/metricasOfertas.ts:109 |
| GET | `/api/ops/saude` | bearer OPS_SAUDE_TOKEN (tempo constante) | limitadorDeLeitura() [app] | sem entrada | o vigia agendado da saúde do negócio (workflow `saude-do-negocio.yml`) não tem JWT de ninguém. A autenticação é própria (`Authorization: Bearer` com `OPS_SAUDE_TOKEN`, comparação em tempo constante) e sem o segredo configurado ela recusa tudo (501). A resposta é só checagens e contagens, nenhum dado de pessoa. | server/routes/ops.ts:37 |
| GET | `/api/rank/:jogo` | nenhuma | limitadorDoPlacar() [app] | coerção/teto manual (Number/String + clamp) | placar global, anônimo por desenho: sai apelido, pontos e combo, e precisa funcionar igual com e sem conta. Exigir token o quebraria no modo para o qual ele foi feito. | server/routes/rank.ts:39 |
| POST | `/api/rank/:jogo` | sessão (auth próprio no app.ts) + adulto declarado | writeLimiter [app] | coerção/teto manual (Number/String + clamp) | o envio do mesmo placar. Montado antes do auth geral, mas no modo público ele passa por um auth PRÓPRIO + adulto declarado (perfil protegido, Fase 4 — ECA Digital): menor e idade desconhecida não publicam. No self-host segue sem identidade, com as guardas de fliperama (teto de pontos, apelido saneado, um envio por minuto por origem). | server/routes/rank.ts:56 |
| GET | `/api/ready` | nenhuma | NENHUM | sem entrada | readiness do Fly. Mesmo motivo do health (um 429 tiraria a máquina do balanceador); a proteção é o veredicto guardado por 5 s em `server/routes/health.ts`, que limita as sondas (banco, migrações, HEAD no R2) a uma por janela, venha quantas chamadas vierem. | server/http/app.ts:409 |
| GET | `/metrics` | nenhuma | NENHUM | sem entrada | SEM JUSTIFICATIVA | server/http/app.ts:240 |

## Todas as rotas Express

| método | caminho | auth | papel | plano/cota/flag | rate limit | validação | dono do recurso | arquivo:linha | handler resolvido |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| GET | `/api/abertura` | nenhuma | — | — | NENHUM | sem entrada | n/a (sem identidade) | server/http/app.ts:478 | server/lib/abertura.ts:39 |
| POST | `/api/admin/armazenamento/reconciliar` | sessão (JWT Supabase) + AAL2 obrigatório | role ∈ {admin}; não-convidado | — | writeLimiter [app] | sem entrada lida | cross-tenant por desenho (admin) | server/routes/admin.ts:211 | server/lib/rbac.ts:14 |
| GET | `/api/admin/billing/pendentes` | sessão (JWT Supabase) + AAL2 obrigatório | role ∈ {admin,support} | — | limitadorDeLeitura() [app] | sem entrada | cross-tenant por desenho (admin) | server/routes/admin.ts:246 | server/lib/rbac.ts:14 |
| POST | `/api/admin/billing/reprocessar/:id` | sessão (JWT Supabase) + AAL2 obrigatório | role ∈ {admin}; não-convidado | — | writeLimiter [app] | zod: idParamSchema, eventoSchema | cross-tenant por desenho (admin) | server/routes/admin.ts:250 | server/lib/rbac.ts:14 |
| GET | `/api/admin/calibracao/:id` | sessão (JWT Supabase) + AAL2 obrigatório | role ∈ {admin,support} | — | limitadorDeLeitura() [app] | zod: idParamSchema | cross-tenant por desenho (admin) | server/routes/admin.ts:95 | server/lib/rbac.ts:14 |
| GET | `/api/admin/erros` | sessão (JWT Supabase) + AAL2 obrigatório | role ∈ {admin} | — | limitadorDeLeitura() [app] | coerção/teto manual (Number/String + clamp) | cross-tenant por desenho (admin) | server/routes/admin.ts:222 | server/lib/rbac.ts:14 |
| GET | `/api/admin/flags` | sessão (JWT Supabase) + AAL2 obrigatório | role ∈ {admin,support} | — | limitadorDeLeitura() [app] | zod inline | cross-tenant por desenho (admin) | server/routes/admin.ts:287 | server/lib/rbac.ts:14 |
| PUT | `/api/admin/flags/:chave` | sessão (JWT Supabase) + AAL2 obrigatório | role ∈ {admin}; não-convidado | — | writeLimiter [app] | zod: alteracaoDeFlagSchema | cross-tenant por desenho (admin) | server/routes/admin.ts:305 | server/lib/rbac.ts:14 |
| GET | `/api/admin/ia` | sessão (JWT Supabase) + AAL2 obrigatório | role ∈ {admin,support} | — | limitadorDeLeitura() [app] | sem entrada | cross-tenant por desenho (admin) | server/routes/admin.ts:43 | server/lib/rbac.ts:14 |
| GET | `/api/admin/medicao-de-uso` | sessão (JWT Supabase) + AAL2 obrigatório | role ∈ {admin,support} | — | limitadorDeLeitura() [app] | coerção/teto manual (Number/String + clamp) | cross-tenant por desenho (admin) | server/routes/admin.ts:51 | server/lib/rbac.ts:14 |
| GET | `/api/admin/resumo` | sessão (JWT Supabase) + AAL2 obrigatório | role ∈ {admin} | — | limitadorDeLeitura() [app] | sem entrada | cross-tenant por desenho (admin) | server/routes/admin.ts:233 | server/lib/rbac.ts:14 |
| GET | `/api/admin/users` | sessão (JWT Supabase) + AAL2 obrigatório | role ∈ {admin,support} | — | limitadorDeLeitura() [app] | sem entrada | cross-tenant por desenho (admin) | server/routes/admin.ts:71 | server/lib/rbac.ts:14 |
| GET | `/api/admin/users/:id` | sessão (JWT Supabase) + AAL2 obrigatório | role ∈ {admin,support} | — | limitadorDeLeitura() [app] | zod: idParamSchema | cross-tenant por desenho (admin) | server/routes/admin.ts:75 | server/lib/rbac.ts:14 |
| PATCH | `/api/admin/users/:id` | sessão (JWT Supabase) + AAL2 obrigatório | role ∈ {admin}; não-convidado | — | writeLimiter [app] | zod: idParamSchema, patchSchema | cross-tenant por desenho (admin) | server/routes/admin.ts:109 | server/lib/rbac.ts:14 |
| PATCH | `/api/admin/users/:id/plan` | sessão (JWT Supabase) + AAL2 obrigatório | role ∈ {admin}; não-convidado | — | writeLimiter [app] | zod: idParamSchema, planSchema | cross-tenant por desenho (admin) | server/routes/admin.ts:160 | server/lib/rbac.ts:14 |
| POST | `/api/ai/assistente/como-respondo` | sessão (JWT Supabase) | não-convidado | flag: FLAG_ASSISTENTE_AO_VIVO, exigirFlagDoAssistente | expensiveLimiter [app]; tetoDoAssistente [rota] | sem entrada lida | sem recurso por usuário | server/routes/ai.ts:69 | server/ai/assistente.ts:57, server/ai/assistente.ts:65, server/ai/assistente.ts:202 |
| POST | `/api/ai/assistente/correcao` | sessão (JWT Supabase) | não-convidado | flag: FLAG_ASSISTENTE_AO_VIVO, exigirFlagDoAssistente | expensiveLimiter [app]; tetoDoAssistente [rota] | sem entrada lida | sem recurso por usuário | server/routes/ai.ts:70 | server/ai/assistente.ts:57, server/ai/assistente.ts:65, server/ai/assistente.ts:202 |
| POST | `/api/ai/assistente/expressoes` | sessão (JWT Supabase) | não-convidado | flag: FLAG_ASSISTENTE_AO_VIVO, exigirFlagDoAssistente | expensiveLimiter [app]; tetoDoAssistente [rota] | sem entrada lida | sem recurso por usuário | server/routes/ai.ts:67 | server/ai/assistente.ts:57, server/ai/assistente.ts:65, server/ai/assistente.ts:202 |
| POST | `/api/ai/assistente/termos` | sessão (JWT Supabase) | não-convidado | flag: FLAG_ASSISTENTE_AO_VIVO, exigirFlagDoAssistente | expensiveLimiter [app]; tetoDoAssistente [rota] | sem entrada lida | sem recurso por usuário | server/routes/ai.ts:68 | server/ai/assistente.ts:57, server/ai/assistente.ts:65, server/ai/assistente.ts:202 |
| GET | `/api/ai/credentials` | sessão (JWT Supabase) | — | — | expensiveLimiter [app]; limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/ai.ts:152 | — |
| POST | `/api/ai/credentials` | sessão (JWT Supabase) + AAL2 se 2FA | não-convidado | — | expensiveLimiter [app] | zod: createCredentialSchema | escopo req.userId | server/routes/ai.ts:156 | — |
| DELETE | `/api/ai/credentials/:id` | sessão (JWT Supabase) + AAL2 se 2FA | não-convidado | — | expensiveLimiter [app] | zod: idParamSchema | req.userId + :id | server/routes/ai.ts:168 | — |
| POST | `/api/ai/diario` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | sem entrada lida | sem recurso por usuário | server/routes/ai.ts:85 | server/ai/diario.ts:23 |
| POST | `/api/ai/escrita` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | sem entrada lida | sem recurso por usuário | server/routes/ai.ts:80 | server/ai/escrita.ts:23 |
| POST | `/api/ai/explicar` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | sem entrada lida | sem recurso por usuário | server/routes/ai.ts:58 | server/ai/explicar.ts:24 |
| POST | `/api/ai/feedback` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app]; tetoDoFeedback [rota] | zod: feedbackSchema | sem recurso por usuário | server/routes/ai.ts:88 | server/ai/feedback.ts:46, server/ai/feedback.ts:64 |
| GET | `/api/ai/glossario` | sessão (JWT Supabase) | — | — | expensiveLimiter [app]; limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/ai.ts:99 | server/ai/rotasDoGlossario.ts:36 |
| POST | `/api/ai/glossario` | sessão (JWT Supabase) | não-convidado | cota/plano: entitlement | expensiveLimiter [app] | validador próprio: validarEntrada | escopo req.userId | server/routes/ai.ts:100 | server/ai/rotasDoGlossario.ts:41 |
| DELETE | `/api/ai/glossario/:id` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | zod: idParamSchema | req.userId + :id | server/routes/ai.ts:101 | server/ai/rotasDoGlossario.ts:76 |
| POST | `/api/ai/leitura/parceiro` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | sem entrada lida | sem recurso por usuário | server/routes/ai.ts:75 | server/ai/parceiro.ts:80 |
| POST | `/api/ai/llm/chat/completions` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | sem entrada lida | sem recurso por usuário | server/routes/ai.ts:36 | server/ai/proxy.ts:33 |
| POST | `/api/ai/mt` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | MANUAL/NENHUMA (conferir) | sem recurso por usuário | server/routes/ai.ts:48 | server/ai/mtProxy.ts:55 |
| POST | `/api/ai/mt/alternativas` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | sem entrada lida | sem recurso por usuário | server/routes/ai.ts:51 | server/ai/alternativas.ts:22 |
| POST | `/api/ai/mt/polir` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | sem entrada lida | sem recurso por usuário | server/routes/ai.ts:54 | server/ai/polimento.ts:19 |
| POST | `/api/ai/providers/test` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | zod: providerTestSchema | escopo req.userId | server/routes/ai.ts:37 | server/ai/proxy.ts:120 |
| POST | `/api/ai/resumir` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | sem entrada lida | sem recurso por usuário | server/routes/ai.ts:62 | server/ai/resumir.ts:24 |
| POST | `/api/ai/stt` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | sem entrada lida | sem recurso por usuário | server/routes/ai.ts:41 | server/ai/sttProxy.ts:91, server/ai/sttProxy.ts:120 |
| GET | `/api/ai/stt/available` | sessão (JWT Supabase) | — | flag: nuvem_convidado | expensiveLimiter [app]; limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/ai.ts:112 | — |
| POST | `/api/ai/tts` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | sem entrada lida | sem recurso por usuário | server/routes/ai.ts:93 | server/ai/ttsProxy.ts:26 |
| GET | `/api/ai/vozes` | sessão (JWT Supabase) | — | flag: FLAG_INTERPRETE_VOZ_POR_FALANTE | expensiveLimiter [app]; limitadorDeLeitura() [app] | zod: esquemaDaConsulta | escopo req.userId | server/routes/ai.ts:96 | server/ai/rotaDeVozes.ts:25 |
| GET | `/api/anki/decks` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/anki.ts:57 | — |
| DELETE | `/api/anki/decks/:id` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app]; remapearAnkiLimiter [app] | zod: idParamSchema, ankiPurgarSchema | req.userId + :id (deckDoUsuario) | server/routes/anki.ts:137 | — |
| POST | `/api/anki/decks/:id/ativar` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app]; remapearAnkiLimiter [app] | zod: idParamSchema, ankiAtivarSchema | req.userId + :id (deckDoUsuario) | server/routes/anki.ts:92 | — |
| POST | `/api/anki/decks/:id/desativar` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app]; remapearAnkiLimiter [app] | zod: idParamSchema | req.userId + :id (deckDoUsuario) | server/routes/anki.ts:115 | — |
| GET | `/api/anki/decks/:id/estruturas` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: idParamSchema | req.userId + :id (deckDoUsuario) | server/routes/anki.ts:165 | server/routes/anki.ts:189 |
| GET | `/api/anki/decks/:id/notas` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: idParamSchema, ankiNotasQuerySchema | req.userId + :id (deckDoUsuario) | server/routes/anki.ts:67 | — |
| POST | `/api/anki/decks/:id/remapear` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app]; remapearAnkiLimiter [app] | zod: idParamSchema, ankiRemapearSchema | req.userId + :id (deckDoUsuario) | server/routes/anki.ts:223 | server/routes/anki.ts:215 |
| POST | `/api/anki/imports` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app]; loteDeImportLimiter [app] | zod: abrirImportAnkiSchema | escopo req.userId | server/routes/ankiImports.ts:60 | — |
| GET | `/api/anki/imports/:id` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: idParamSchema | req.userId + :id | server/routes/anki.ts:291 | — |
| POST | `/api/anki/imports/:id/fechar` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app]; loteDeImportLimiter [app] | zod: idParamSchema | req.userId + :id | server/routes/ankiImports.ts:201 | — |
| POST | `/api/anki/imports/:id/notas` | sessão (JWT Supabase) | não-convidado | cota/plano: reservarNotasDoImport | writeLimiter [app]; loteDeImportLimiter [app]; teto_de_notas [rota] | zod: idParamSchema, lotesDeNotasSchema | req.userId + :id | server/routes/ankiImports.ts:105 | server/routes/ankiImports.ts:119, server/routes/ankiImports.ts:119, server/routes/ankiImports.ts:120, server/routes/ankiImports.ts:133, server/routes/ankiImports.ts:182, server/routes/ankiImports.ts:186 |
| GET | `/api/anki/perfis` | sessão (JWT Supabase) | — | flag: FLAG_ANKI_MAPEADOR | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/ankiPerfis.ts:40 | — |
| DELETE | `/api/anki/perfis/:hash` | sessão (JWT Supabase) | não-convidado | flag: FLAG_ANKI_MAPEADOR | writeLimiter [app] | zod: ankiPerfilHashParamSchema | req.userId + :hash | server/routes/ankiPerfis.ts:62 | — |
| PUT | `/api/anki/perfis/:hash` | sessão (JWT Supabase) | não-convidado | flag: FLAG_ANKI_MAPEADOR | writeLimiter [app] | zod: ankiPerfilHashParamSchema, ankiPerfilSchema | req.userId + :hash | server/routes/ankiPerfis.ts:49 | — |
| POST | `/api/anuncios/premiado/concluir` | sessão (JWT Supabase) + turnstile | não-convidado | cota/plano: reservarConclusaoNoIp, tetoDoMes | writeLimiter [app]; tetoDoIp [rota]; teto_do_ip [rota]; tetoGlobal [rota]; tetoDoMes [rota]; teto_do_mes [rota]; teto_do_dia [rota] | zod: concluirSchema | escopo req.userId | server/routes/anuncios.ts:281 | server/routes/anuncios.ts:230, server/routes/anuncios.ts:369 |
| POST | `/api/anuncios/premiado/iniciar` | sessão (JWT Supabase) + turnstile | não-convidado | cota/plano: tetoDoMes, reservarConclusaoNoIp | writeLimiter [app]; tetoDoMes [rota]; teto_do_mes [rota]; teto_do_dia [rota] | zod: iniciarSchema, concluirSchema | escopo req.userId | server/routes/anuncios.ts:221 | server/routes/anuncios.ts:230, server/routes/anuncios.ts:403, server/db/repositories/anunciosPremiados.ts:68, server/routes/anuncios.ts:273 |
| GET | `/api/anuncios/premiado/minutos-do-dia` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/anuncios.ts:393 | — |
| GET | `/api/audio/loopback/stream` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | sem recurso por usuário | server/audio/loopback.ts:67 | — |
| GET | `/api/audio/loopback/support` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | sem recurso por usuário | server/audio/loopback.ts:53 | — |
| POST | `/api/billing/assinar` | sessão (JWT Supabase) + AAL2 se 2FA | não-convidado | cota/plano: planoDaCobranca, gastar, gastarCreditoSchema | writeLimiter [app] | zod: assinarSchema, gastarCreditoSchema | escopo req.userId (autorizarPagamento, comprasDoUsuario) | server/routes/billing.ts:446 | server/lib/abertura.ts:29, server/routes/billing.ts:331, server/routes/billing.ts:504, src/core/planos.ts:94, server/routes/billing.ts:331, server/routes/billing.ts:504, server/routes/billing.ts:528, server/routes/billing.ts:1204, server/routes/billing.ts:1204 |
| POST | `/api/billing/cancelar` | sessão (JWT Supabase) + AAL2 se 2FA | não-convidado | — | writeLimiter [app]; criarLimitadorDeFalhas() [handler] | sem entrada lida | escopo req.userId | server/routes/billing.ts:1236 | — |
| POST | `/api/billing/comprar` | sessão (JWT Supabase) + AAL2 se 2FA | não-convidado | cota/plano: gastar, gastarCreditoSchema, planoDaCobranca | writeLimiter [app] | zod: comprarSchema, gastarCreditoSchema, assinarSchema | escopo req.userId (autorizarPagamento, comprasDoUsuario) | server/routes/billing.ts:313 | server/routes/billing.ts:331, src/core/creditos.ts:57 |
| POST | `/api/billing/creditar-passe` | sessão (JWT Supabase) + AAL2 se 2FA | não-convidado | — | writeLimiter [app] | sem entrada lida | sem recurso por usuário | server/routes/billing.ts:442 | — |
| GET | `/api/billing/creditos` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | escopo req.userId (comprasDoUsuario) | server/routes/billing.ts:354 | — |
| GET | `/api/billing/faturas` | sessão (JWT Supabase) | — | cota/plano: planoDaCobranca | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/billing.ts:1190 | server/routes/billing.ts:528 |
| POST | `/api/billing/gastar` | sessão (JWT Supabase) + AAL2 se 2FA | não-convidado | cota/plano: gastar, gastarCreditoSchema | writeLimiter [app] | zod: gastarCreditoSchema | escopo req.userId | server/routes/billing.ts:385 | — |
| GET | `/api/billing/status` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | sem recurso por usuário | server/routes/billing.ts:1113 | — |
| POST | `/api/billing/teste` | sessão (JWT Supabase) + AAL2 se 2FA | adulto declarado; não-convidado | cota/plano: planoDoTesteParaOPedido, planoDoTesteGravado, reservarTesteDoIp, planoDaCobranca | writeLimiter [app] | zod: testeSchema | escopo req.userId (responsavelVigente) | server/routes/billing.ts:944 | server/lib/abertura.ts:24, server/routes/billing.ts:1021, server/routes/billing.ts:863, server/routes/billing.ts:457 |
| POST | `/api/billing/trocar` | sessão (JWT Supabase) + AAL2 se 2FA | não-convidado | — | writeLimiter [app] | zod: trocarSchema, cancelarTrocaSchema | sem recurso por usuário | server/routes/billing.ts:712 | server/routes/billing.ts:739, server/routes/billing.ts:619, server/routes/billing.ts:616, server/routes/billing.ts:739 |
| POST | `/api/billing/trocar/cancelar` | sessão (JWT Supabase) + AAL2 se 2FA | adulto declarado; não-convidado | cota/plano: planoDoTesteParaOPedido | writeLimiter [app] | zod: cancelarTrocaSchema | escopo req.userId (autorizarPagamento) | server/routes/billing.ts:814 | server/routes/billing.ts:619, server/routes/billing.ts:616 |
| GET | `/api/billing/uso-creditos` | sessão (JWT Supabase) | — | cota/plano: creditosDeUsoRouter | limitadorDeLeitura() [app] | zod: comprarSchema, estornarSchema | escopo req.userId | server/routes/creditosDeUso.ts:65 | server/routes/creditosDeUso.ts:82 |
| POST | `/api/billing/uso-creditos/comprar` | sessão (JWT Supabase) + AAL2 se 2FA | não-convidado | cota/plano: creditosDeUsoRouter | writeLimiter [app] | zod: comprarSchema | escopo req.userId | server/routes/creditosDeUso.ts:116 | server/lib/abertura.ts:24 |
| POST | `/api/billing/uso-creditos/estornar` | sessão (JWT Supabase) + AAL2 se 2FA | não-convidado | cota/plano: creditosDeUsoRouter | writeLimiter [app] | zod: estornarSchema | escopo req.userId | server/routes/creditosDeUso.ts:144 | server/routes/creditosDeUso.ts:154, server/routes/creditosDeUso.ts:163 |
| POST | `/api/billing/webhook/asaas` | webhook-token (asaas-access-token, tempo constante) | — | — | writeLimiter [app]; limitadorDeTokenErrado() [handler] | zod: eventoSchema | n/a (sem identidade) | server/routes/billing.ts:1320 | server/routes/billing.ts:1351, server/routes/billing.ts:1352 |
| POST | `/api/erros-do-cliente` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app]; tetoDeRelatorios [rota] | zod: relatorioSchema | sem recurso por usuário | server/routes/erros.ts:146 | server/routes/erros.ts:74 |
| POST | `/api/erros-do-cliente/falha` | nenhuma | — | — | tetoDeFalhas [montagem] | zod: falhaSchema | n/a (sem identidade) | server/routes/erros.ts:136 | — |
| GET | `/api/exercises/historico` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: historicoQuerySchema | escopo req.userId | server/routes/exercises.ts:32 | — |
| GET | `/api/exercises/recordes` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: recordesQuerySchema | escopo req.userId | server/routes/exercises.ts:53 | — |
| GET | `/api/exercises/results` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: exerciseResultsQuerySchema | escopo req.userId | server/routes/exercises.ts:64 | — |
| POST | `/api/exercises/rodada` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: rodadaSchema | escopo req.userId | server/routes/exercises.ts:82 | — |
| GET | `/api/flags` | opcional (token só define o plano) | — | — | rateLimit 60/60s (METRIC_RATELIMIT_FLAGS, banco) [app] | sem entrada | n/a (sem identidade) | server/http/app.ts:498 | server/routes/flags.ts:35 |
| GET | `/api/health` | nenhuma | — | — | NENHUM | sem entrada | n/a (sem identidade) | server/http/app.ts:402 | server/routes/health.ts:36 |
| GET | `/api/images/search` | sessão (JWT Supabase) | — | — | limitadorDeBuscaDeImagem() [app]; limitadorDeLeitura() [app] | zod: imageSearchQuerySchema | sem recurso por usuário | server/routes/images.ts:74 | server/routes/images.ts:102, server/routes/images.ts:91 |
| POST | `/api/import/web` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | zod: importUrlSchema | sem recurso por usuário | server/routes/import.ts:31 | — |
| POST | `/api/import/youtube` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | sem entrada lida | sem recurso por usuário | server/routes/import.ts:26 | — |
| POST | `/api/leitura/ajustar-nivel` | sessão (JWT Supabase) | não-convidado | flag: FLAG_IA_AJUSTAR_NIVEL · cota/plano: entitlements | expensiveLimiter [app]; writeLimiter [app] | validador próprio: lerPedidoDeAjuste | escopo req.userId | server/routes/ajustarNivel.ts:23 | — |
| GET | `/api/leitura/anotacoes` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: consultaSchema | escopo req.userId | server/routes/leitura.ts:43 | — |
| DELETE | `/api/leitura/anotacoes/:id` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: idParamSchema | req.userId + :id | server/routes/leitura.ts:110 | — |
| POST | `/api/leitura/anotacoes/lote` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app]; tetos [rota] | validador próprio: validarAnotacao | escopo req.userId | server/routes/leitura.ts:73 | — |
| GET | `/api/leitura/chave` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/leitura.ts:66 | — |
| DELETE | `/api/me` | sessão (JWT Supabase) + AAL2 se 2FA | não-convidado | — | writeLimiter [app] | zod: excluirContaSchema | escopo req.userId (estornosPendentesDoUsuario) | server/routes/me.ts:315 | server/routes/me.ts:396, server/routes/me.ts:396 |
| GET | `/api/me` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/me.ts:75 | — |
| PATCH | `/api/me` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: perfilPatchSchema | escopo req.userId | server/routes/me.ts:89 | — |
| GET | `/api/me/entitlements` | sessão (JWT Supabase) | — | cota/plano: entitlements | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/me.ts:557 | server/lib/entitlements.ts:171 |
| GET | `/api/me/exportar` | sessão (JWT Supabase) + AAL2 se 2FA | — | — | limitadorDeExportacao() [app]; limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/me.ts:251 | — |
| POST | `/api/me/ganhos-de-minutos` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: ganhosSchema | sem recurso por usuário | server/routes/minutosAoVivo.ts:45 | — |
| GET | `/api/me/idade` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/me.ts:121 | — |
| PUT | `/api/me/idade` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | validador próprio: validarNascimento | escopo req.userId | server/routes/me.ts:130 | — |
| POST | `/api/me/medicao-do-dia` | sessão (JWT Supabase) | não-convidado | cota/plano: entitlements | writeLimiter [app] | MANUAL/NENHUMA (conferir) | escopo req.userId | server/routes/me.ts:108 | server/routes/me.ts:485 |
| GET | `/api/me/minutos-ao-vivo` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | MANUAL/NENHUMA (conferir) | sem recurso por usuário | server/routes/minutosAoVivo.ts:33 | — |
| GET | `/api/me/permissao-de-creditos` | sessão (JWT Supabase) | — | flag: FLAG_CREDITOS_DE_USO | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/minutosAoVivo.ts:59 | — |
| PUT | `/api/me/permissao-de-creditos` | sessão (JWT Supabase) | não-convidado | flag: FLAG_CREDITOS_DE_USO | writeLimiter [app] | zod: permissaoSchema | escopo req.userId | server/routes/minutosAoVivo.ts:73 | — |
| POST | `/api/me/responsavel/convite` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | MANUAL/NENHUMA (conferir) | escopo req.userId | server/routes/me.ts:163 | server/routes/me.ts:197 |
| GET | `/api/me/uso` | sessão (JWT Supabase) | — | cota/plano: tetoDoMesUsd, tetoDoDiaUsd, orcamento_esgotado, orcamento_diario_esgotado, orcamento_indisponivel | limitadorDeLeitura() [app]; tetoDoMesUsd() [handler]; tetoDoDiaUsd() [handler] | sem entrada | escopo req.userId | server/routes/me.ts:473 | server/lib/orcamentoDeIa.ts:218, server/routes/me.ts:478, server/routes/me.ts:478, server/routes/me.ts:528, server/routes/me.ts:515 |
| POST | `/api/metricas/captura` | nenhuma | — | — | rateLimit 30/60s (METRIC_RATELIMIT_TELEMETRIA, banco) [app] | validador próprio: validarRelatorioDeCaptura | n/a (sem identidade) | server/routes/metricasCaptura.ts:277 | — |
| POST | `/api/metricas/ofertas` | nenhuma | — | — | rateLimit 30/60s (METRIC_RATELIMIT_TELEMETRIA, banco) [app] | validador próprio: validarLoteDeOfertas | n/a (sem identidade) | server/routes/metricasOfertas.ts:109 | — |
| GET | `/api/metrics/maestria` | sessão (JWT Supabase) | — | flag: FLAG_LEITURA_ATIVA | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/metrics.ts:450 | — |
| GET | `/api/metrics/missoes` | sessão (JWT Supabase) | — | flag: FLAG_LEITURA_ATIVA | limitadorDeLeitura() [app] | zod: seedCreditSchema | escopo req.userId (fusoDoUsuario, economiaDoUsuario) | server/routes/metrics.ts:486 | server/routes/metrics.ts:477, server/routes/metrics.ts:325 |
| POST | `/api/metrics/presenca` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: presencaSchema | escopo req.userId (fusoDoUsuario) | server/routes/metrics.ts:235 | server/routes/metrics.ts:240 |
| GET | `/api/metrics/profile` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: metricsProfileQuerySchema | escopo req.userId | server/routes/metrics.ts:74 | — |
| POST | `/api/metrics/seeds/creditar` | sessão (JWT Supabase) | não-convidado | flag: FLAG_LEITURA_ATIVA | writeLimiter [app] | zod: seedCreditSchema | escopo req.userId (economiaDoUsuario, fusoDoUsuario) | server/routes/metrics.ts:543 | server/routes/metrics.ts:549, server/routes/metrics.ts:477, server/routes/metrics.ts:325 |
| POST | `/api/metrics/seeds/gastar` | sessão (JWT Supabase) | não-convidado | cota/plano: gastar, tetoDeGasto | writeLimiter [app]; tetoDeGasto [rota] | zod: seedSpendSchema | escopo req.userId (economiaDoUsuario) | server/routes/metrics.ts:149 | — |
| POST | `/api/metrics/seeds/reembolso` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | sem entrada lida | escopo req.userId | server/routes/metrics.ts:431 | — |
| GET | `/api/metrics/temporada` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: seedCreditSchema | escopo req.userId (economiaDoUsuario, fusoDoUsuario) | server/routes/metrics.ts:518 | server/lib/entitlements.ts:241, server/routes/metrics.ts:527 |
| GET | `/api/metrics/xp` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: metricsXpQuerySchema | escopo req.userId | server/routes/metrics.ts:111 | — |
| GET | `/api/ops/saude` | bearer OPS_SAUDE_TOKEN (tempo constante) | — | — | limitadorDeLeitura() [app] | sem entrada | n/a (sem identidade) | server/routes/ops.ts:37 | server/routes/ops.ts:22 |
| GET | `/api/rank/:jogo` | nenhuma | — | — | limitadorDoPlacar() [app] | coerção/teto manual (Number/String + clamp) | n/a (sem identidade) | server/routes/rank.ts:39 | — |
| POST | `/api/rank/:jogo` | sessão (auth próprio no app.ts) + adulto declarado | adulto declarado | — | writeLimiter [app] | coerção/teto manual (Number/String + clamp) | n/a (sem identidade) | server/routes/rank.ts:56 | server/routes/rank.ts:64, server/routes/rank.ts:65, server/routes/rank.ts:66, server/routes/rank.ts:84 |
| GET | `/api/ready` | nenhuma | — | — | NENHUM | sem entrada | n/a (sem identidade) | server/http/app.ts:409 | server/routes/health.ts:157 |
| POST | `/api/responsavel/aceitar` | sessão (JWT Supabase) | adulto declarado; não-convidado | — | writeLimiter [app] | zod: aceiteSchema | escopo req.userId | server/routes/responsavel.ts:102 | — |
| GET | `/api/responsavel/convite` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod inline | escopo req.userId | server/routes/responsavel.ts:70 | server/routes/responsavel.ts:75, server/routes/responsavel.ts:76 |
| GET | `/api/responsavel/familia` | sessão (JWT Supabase) | — | flag: FLAG_VENDA_FAMILIA | limitadorDeLeitura() [app]; tetoPadraoMin [rota]; tetoMaximoMin [rota] | zod: incluirSchema, tetoDoMenorSchema, apagarSchema, relatoSchema | escopo req.userId (responsavelVigente, membroVigente, menorDoGrupoOuErro) | server/routes/responsavel.ts:259 | server/routes/responsavel.ts:263 |
| POST | `/api/responsavel/familia/menores` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app]; tetoNuvemMin [rota]; tetoPadraoMin [rota] | zod: incluirSchema | escopo req.userId (responsavelVigente, membroVigente) | server/routes/responsavel.ts:278 | server/routes/responsavel.ts:74 |
| DELETE | `/api/responsavel/familia/menores/:menorId` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | validador próprio: menorDoGrupoOuErro | req.userId + :menorId (menorDoGrupoOuErro) | server/routes/responsavel.ts:333 | — |
| PATCH | `/api/responsavel/familia/menores/:menorId` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app]; tetoDoMenorSchema [rota]; tetoNuvemMin [rota] | zod: tetoDoMenorSchema | req.userId + :menorId (menorDoGrupoOuErro) | server/routes/responsavel.ts:306 | server/routes/responsavel.ts:74 |
| POST | `/api/responsavel/familia/menores/:menorId/apagar` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: apagarSchema | req.userId + :menorId (menorDoGrupoOuErro) | server/routes/responsavel.ts:366 | — |
| POST | `/api/responsavel/familia/relato-do-dia` | sessão (JWT Supabase) | não-convidado | flag: FLAG_VENDA_FAMILIA | writeLimiter [app] | zod: relatoSchema, incluirSchema, tetoDoMenorSchema, apagarSchema | escopo req.userId (membroVigente, responsavelVigente, menorDoGrupoOuErro) | server/routes/responsavel.ts:413 | server/routes/responsavel.ts:279 |
| GET | `/api/responsavel/familia/resumo-semanal` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/responsavel.ts:350 | — |
| GET | `/api/responsavel/vinculados` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: menorIdSchema | escopo req.userId (menorDoGrupoOuErro, membroVigente) | server/routes/responsavel.ts:188 | — |
| GET | `/api/sessions` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/sessions.ts:124 | — |
| POST | `/api/sessions` | sessão (JWT Supabase) | não-convidado | cota/plano: reservar, cota, reservarArmazenamento | writeLimiter [app] | zod: createSessionSchema, idParamSchema | escopo req.userId | server/routes/sessions.ts:209 | server/routes/sessions.ts:291 |
| DELETE | `/api/sessions/:id` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: idParamSchema | req.userId + :id | server/routes/sessions.ts:765 | — |
| GET | `/api/sessions/:id` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: idParamSchema | req.userId + :id | server/routes/sessions.ts:194 | — |
| PATCH | `/api/sessions/:id` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: idParamSchema, patchSessionSchema | req.userId + :id | server/routes/sessions.ts:583 | — |
| GET | `/api/sessions/:id/audio` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: idParamSchema | req.userId + :id | server/routes/sessions.ts:501 | — |
| POST | `/api/sessions/:id/audio` | sessão (JWT Supabase) | não-convidado | cota/plano: reservar, cota, reservarArmazenamento | writeLimiter [app] | zod: idParamSchema, patchSessionSchema, replaceUtterancesSchema, appendUtterancesSchema, patchUtteranceSchema | req.userId + :id | server/routes/sessions.ts:280 | server/lib/corposGrandes.ts:120, server/routes/sessions.ts:387 |
| GET | `/api/sessions/:id/capa` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: idParamSchema | req.userId + :id | server/routes/sessions.ts:134 | — |
| PATCH | `/api/sessions/:id/meta` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: idParamSchema, patchMetaSchema | req.userId + :id | server/routes/sessions.ts:714 | — |
| POST | `/api/sessions/:id/utterances` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: idParamSchema, appendUtterancesSchema | req.userId + :id | server/routes/sessions.ts:651 | — |
| PUT | `/api/sessions/:id/utterances` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: idParamSchema, replaceUtterancesSchema, appendUtterancesSchema, patchUtteranceSchema, patchMetaSchema | req.userId + :id | server/routes/sessions.ts:618 | server/routes/sessions.ts:624 |
| PATCH | `/api/sessions/utterances/:uid` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: patchUtteranceSchema, idParamSchema | req.userId + :uid | server/routes/sessions.ts:676 | — |
| GET | `/api/sessions/utterances/all` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/sessions.ts:170 | — |
| POST | `/api/sessions/utterances/relabel` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: relabelUtterancesSchema | escopo req.userId | server/routes/sessions.ts:176 | — |
| GET | `/api/settings` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/settings.ts:47 | — |
| PUT | `/api/settings` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: settingsPatchSchema | escopo req.userId | server/routes/settings.ts:51 | — |
| POST | `/api/tutor/chat` | sessão (JWT Supabase) | não-convidado | — | expensiveLimiter [app] | MANUAL/NENHUMA (conferir) | sem recurso por usuário | server/routes/tutor.ts:130 | server/routes/tutor.ts:76 |
| GET | `/api/vocab` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: vocabParaJogoQuerySchema, opcoesDaRevisaoSchema | escopo req.userId | server/routes/vocab.ts:95 | server/routes/vocab.ts:363 |
| DELETE | `/api/vocab/:id` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: idParamSchema | req.userId + :id | server/routes/vocab.ts:1001 | — |
| PATCH | `/api/vocab/:id` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: idParamSchema, patchVocabSchema | req.userId + :id | server/routes/vocab.ts:593 | — |
| DELETE | `/api/vocab/:id/audio` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: idParamSchema | req.userId + :id | server/routes/vocab.ts:924 | — |
| GET | `/api/vocab/:id/audio` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: idParamSchema | req.userId + :id | server/routes/vocab.ts:868 | — |
| PUT | `/api/vocab/:id/audio` | sessão (JWT Supabase) | não-convidado | cota/plano: cota, reservarArmazenamento | writeLimiter [app] | zod: idParamSchema, opcoesDaRevisaoSchema, duracaoDoClipeSchema | req.userId + :id | server/routes/vocab.ts:767 | server/routes/vocab.ts:363 |
| PUT | `/api/vocab/:id/bandeira` | sessão (JWT Supabase) | adulto declarado; não-convidado | flag: FLAG_ESTUDO_REVISAO_V2, FLAG_CARTAO_COM_AUDIO | writeLimiter [app] | zod: idParamSchema, bandeiraDoCartaoSchema | req.userId + :id | server/routes/vocab.ts:717 | — |
| POST | `/api/vocab/:id/desfazer` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: idParamSchema, desfazerRevisaoSchema | req.userId + :id | server/routes/vocab.ts:977 | — |
| PUT | `/api/vocab/:id/etiquetas` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: idParamSchema, etiquetasDoCartaoSchema | req.userId + :id | server/routes/vocab.ts:646 | — |
| GET | `/api/vocab/:id/memoria` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: idParamSchema | req.userId + :id | server/routes/vocab.ts:532 | — |
| PUT | `/api/vocab/:id/nota` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: idParamSchema, notaDoCartaoSchema | req.userId + :id | server/routes/vocab.ts:625 | — |
| GET | `/api/vocab/:id/ocorrencias` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: idParamSchema | req.userId + :id | server/routes/vocab.ts:547 | — |
| POST | `/api/vocab/:id/review` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: reviewGradeSchema, idParamSchema | req.userId + :id | server/routes/vocab.ts:953 | — |
| DELETE | `/api/vocab/audio` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | sem entrada lida | escopo req.userId (clipesDaConta) | server/routes/vocab.ts:895 | — |
| POST | `/api/vocab/bulk-add` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: bulkAddCardsSchema | escopo req.userId | server/routes/vocab.ts:559 | — |
| GET | `/api/vocab/conteudo` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: vocabConteudoQuerySchema, palavrasVistasQuerySchema, palavraQuerySchema, opcoesDaRevisaoSchema | escopo req.userId | server/routes/vocab.ts:259 | server/db/repositories/contagensDeConteudo.ts:44, server/routes/vocab.ts:270, server/routes/vocab.ts:363 |
| GET | `/api/vocab/distribuicao-dificuldade` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/vocab.ts:501 | — |
| GET | `/api/vocab/etiquetas` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/vocab.ts:943 | — |
| GET | `/api/vocab/inicio-da-contagem` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/vocab.ts:521 | — |
| POST | `/api/vocab/lote` | sessão (JWT Supabase) | não-convidado | flag: FLAG_ESTUDO_PALAVRAS_V2 | writeLimiter [app] | zod: loteDeCartoesSchema | escopo req.userId | server/routes/vocab.ts:691 | — |
| DELETE | `/api/vocab/marcadas` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: palavraQuerySchema, palavrasMarcadasQuerySchema, marcarPalavraSchema | escopo req.userId | server/routes/vocab.ts:484 | server/routes/vocab.ts:388 |
| GET | `/api/vocab/marcadas` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: palavrasMarcadasQuerySchema | escopo req.userId | server/routes/vocab.ts:390 | — |
| PUT | `/api/vocab/marcadas` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: marcarPalavraSchema, palavrasVistasQuerySchema, palavraQuerySchema, opcoesDaRevisaoSchema | escopo req.userId | server/routes/vocab.ts:407 | server/routes/vocab.ts:277, src/core/vocabulario/marcadas.ts:25 |
| PUT | `/api/vocab/marcadas/lote` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: loteDeMarcadasSchema, palavrasVistasQuerySchema, palavraQuerySchema, opcoesDaRevisaoSchema | escopo req.userId | server/routes/vocab.ts:447 | server/routes/vocab.ts:263 |
| POST | `/api/vocab/marcadas/lote/desfazer` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: loteDeMarcadasSchema, palavrasVistasQuerySchema, palavraQuerySchema, opcoesDaRevisaoSchema | escopo req.userId | server/routes/vocab.ts:470 | server/routes/vocab.ts:263 |
| GET | `/api/vocab/memoria-por-baralho` | sessão (JWT Supabase) | — | flag: FLAG_ESTUDO_PALAVRAS_V2 | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/vocab.ts:674 | — |
| GET | `/api/vocab/opcoes-da-revisao` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | sem entrada | escopo req.userId | server/routes/vocab.ts:352 | — |
| PUT | `/api/vocab/opcoes-da-revisao` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: opcoesDaRevisaoSchema | escopo req.userId | server/routes/vocab.ts:362 | — |
| GET | `/api/vocab/pagina` | sessão (JWT Supabase) | — | flag: FLAG_ESTUDO_PALAVRAS_V2 | limitadorDeLeitura() [app] | zod: vocabPaginaQuerySchema, vocabResumoQuerySchema | escopo req.userId | server/routes/vocab.ts:157 | server/routes/vocab.ts:164 |
| GET | `/api/vocab/palavra` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: palavraQuerySchema | escopo req.userId | server/routes/vocab.ts:331 | — |
| GET | `/api/vocab/para-jogo` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | MANUAL/NENHUMA (conferir) | sem recurso por usuário | server/routes/vocab.ts:147 | — |
| POST | `/api/vocab/para-jogo` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | MANUAL/NENHUMA (conferir) | sem recurso por usuário | server/routes/vocab.ts:154 | — |
| POST | `/api/vocab/relabel` | sessão (JWT Supabase) | não-convidado | — | writeLimiter [app] | zod: relabelVocabSchema | escopo req.userId | server/routes/vocab.ts:575 | — |
| GET | `/api/vocab/resumo` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: vocabResumoQuerySchema | escopo req.userId (resumoDaConta) | server/routes/vocab.ts:202 | server/db/repositories/metrics.ts:834 |
| GET | `/api/vocab/vistas` | sessão (JWT Supabase) | — | — | limitadorDeLeitura() [app] | zod: palavrasVistasQuerySchema | escopo req.userId | server/routes/vocab.ts:305 | — |
| GET | `/metrics` | nenhuma | — | — | NENHUM | sem entrada | n/a (sem identidade) | server/http/app.ts:240 | server/http/metricas.ts:1084 |

## Pendências que o script não resolve (conferir à mão)

- `POST /api/ai/mt` (server/routes/ai.ts:48): validação não detectada
- `POST /api/me/medicao-do-dia` (server/routes/me.ts:108): validação não detectada
- `GET /api/me/minutos-ao-vivo` (server/routes/minutosAoVivo.ts:33): validação não detectada
- `POST /api/me/responsavel/convite` (server/routes/me.ts:163): validação não detectada
- `POST /api/tutor/chat` (server/routes/tutor.ts:130): validação não detectada
- `GET /api/vocab/para-jogo` (server/routes/vocab.ts:147): validação não detectada
- `POST /api/vocab/para-jogo` (server/routes/vocab.ts:154): validação não detectada
- `GET /metrics` (server/http/app.ts:240): pública SEM JUSTIFICATIVA na allowlist

## Conferência: inventário estático × matriz em execução

Matriz lida de `security/evidence/F0/matriz/matriz-em-execucao.md` (166 rotas, `criarApp()` em modo público). Estático: 182.

- Só no estático: `POST /api/anki/imports`, `POST /api/anki/imports/:id/fechar`, `POST /api/anki/imports/:id/notas`, `GET /api/anki/perfis`, `DELETE /api/anki/perfis/:hash`, `PUT /api/anki/perfis/:hash`, `GET /api/audio/loopback/stream`, `GET /api/audio/loopback/support`, `GET /api/billing/uso-creditos`, `POST /api/billing/uso-creditos/comprar`, `POST /api/billing/uso-creditos/estornar`, `POST /api/me/ganhos-de-minutos`, `GET /api/me/minutos-ao-vivo`, `GET /api/me/permissao-de-creditos`, `PUT /api/me/permissao-de-creditos`, `GET /metrics`
- Só em execução: nenhuma
- Público × privado divergente: nenhuma

## Conferência manual (escrita à mão; o script anexa esta seção)

### Fora do Express: Worker, site estático e Worker de anúncios

O `worker.ts` decide antes do Express. Só `/api/*` chega ao app; o resto vai para o `ASSETS` (build do Vite).

| método | caminho                                                                                               | quem responde                  | auth           | observação                                                                                             | arquivo:linha                  |
| ------ | ----------------------------------------------------------------------------------------------------- | ------------------------------ | -------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------ |
| \*     | `www.<host>/*`                                                                                        | Worker                         | nenhuma        | 301 para o host sem `www` (API inclusive)                                                              | worker.ts:249                  |
| \*     | `/metrics`                                                                                            | Worker                         | nenhuma        | 404 JSON fixo; o Prometheus só existe no Node                                                          | worker.ts:254                  |
| \*     | `/api`, `/API/...` (qualquer caixa fora de `/api/`)                                                   | Worker                         | nenhuma        | 404 JSON, para não cair na SPA                                                                         | worker.ts:258                  |
| GET    | `/robots.txt`                                                                                         | Worker                         | nenhuma        | fora de `HOST_DE_PRODUCAO`: `Disallow: /` + `x-robots-tag: noindex`                                    | worker.ts:226                  |
| GET    | `/app`, `/app/*`, `/auth/callback`                                                                    | `ASSETS` (`index.html` da SPA) | nenhuma        | a SPA; autenticação acontece no cliente (Supabase) e na API                                            | server/http/siteNoWorker.ts:64 |
| GET    | `/<segmento do app>/*` (`capturar`, `admin`, `plano`…)                                                | Worker                         | nenhuma        | 302 para `/app/<segmento>` (`SEGMENTOS_DO_APP`)                                                        | server/http/siteNoWorker.ts:66 |
| GET    | `/`, `/inicio*`, `/index.html`                                                                        | `ASSETS` (site público)        | nenhuma        | home estática; apelidos dão 301 para `/`                                                               | server/http/siteNoWorker.ts:69 |
| GET    | qualquer outro caminho                                                                                | `ASSETS`                       | nenhuma        | arquivo do build ou o 404 HTML; a CSP ganha `frame-src` da origem de anúncios só com a flag `anuncios` | worker.ts:201                  |
| —      | cron (`scheduled`)                                                                                    | Worker                         | n/a (sem HTTP) | jobs agendados (`executarJobsDoCron`)                                                                  | worker.ts:297                  |
| GET    | `/espaco.html` (Worker `frasy-anuncios`, `ads.frasy.com.br` / `frasy-anuncios-staging.*.workers.dev`) | assets-only                    | nenhuma        | só arquivos estáticos, sem código, banco ou bucket; o resto é 404                                      | wrangler.anuncios.jsonc:9      |
| GET    | buckets R2 públicos `pub-e3b1…r2.dev` (modelos Bergamot) e `pub-ac5a…r2.dev`                          | R2                             | nenhuma        | conteúdo público por desenho (modelos/livros); listagem não responde (404, evidência F0)               | docs/deploy.md:789             |

Só no Node (self-host / dev), não no Worker: `GET /metrics` (com `METRICS_ENABLED`, `server/http/app.ts:240`; em
produção é Worker, que devolve 404), `GET /api/audio/loopback/{support,stream}` (só sem `AUTH_REQUIRED`;
hospedado = stub 403, `server/http/app.ts:690`) e o fallback `app.get('*')` da SPA (`server/http/estaticos.ts:140`).

### Pendências do script, resolvidas à mão

| rota                               | validação de fato                                                                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/ai/mt`                  | `lerPedidoDeTraducao(req.body)` em `server/ai/mtProxy.ts:66` (validador próprio)                                                                             |
| `POST /api/me/medicao-do-dia`      | `registrarRelatoDoDia` → 400 `payload_invalido` fora do contrato (`server/routes/me.ts:108`)                                                                 |
| `GET /api/me/minutos-ao-vivo`      | só `fusoDaConsulta(req.query.fuso)` (`server/routes/minutosAoVivo.ts:35`)                                                                                    |
| `POST /api/me/responsavel/convite` | `z.string().email().safeParse` inline (`server/routes/me.ts:170`)                                                                                            |
| `POST /api/tutor/chat`             | `lerPedidoDoTutor(req.body)` (`server/routes/tutor.ts:87`)                                                                                                   |
| `GET`/`POST /api/vocab/para-jogo`  | `parseOr400(vocabParaJogoQuerySchema, …)` na função local `paraJogo` (`server/routes/vocab.ts:118`)                                                          |
| `GET /metrics`                     | só Node com `METRICS_ENABLED`; no Worker é 404 (evidência `staging/caminhos-expostos.txt`). Não está na allowlist do teste porque não existe no modo padrão. |

### Rotas que a matriz em execução NÃO enxerga (ver SEC-F0-3)

`tests/seguranca/_matriz.ts` desce só UM nível de router. Os sub-routers montados dentro de outro router ficam
fora da matriz, e portanto fora do portão "toda escrita tem limitador / toda pública tem justificativa" e do
gerador de casos de `tests/seguranca/idor.test.ts`:

- `ankiImportsRouter` (via `ankiRouter.use`, `server/routes/anki.ts:311`): `POST /api/anki/imports`, `POST /api/anki/imports/:id/notas`, `POST /api/anki/imports/:id/fechar`
- `ankiPerfisRouter` (`server/routes/anki.ts:312`): `GET /api/anki/perfis`, `PUT`/`DELETE /api/anki/perfis/:hash`
- `minutosAoVivoRouter` (`server/routes/me.ts:61`): `GET /api/me/minutos-ao-vivo`, `POST /api/me/ganhos-de-minutos`, `GET`/`PUT /api/me/permissao-de-creditos`
- `creditosDeUsoRouter` (`server/routes/billing.ts:93`): `GET /api/billing/uso-creditos`, `POST /api/billing/uso-creditos/comprar`, `POST /api/billing/uso-creditos/estornar`

Pela leitura do `app.ts`, todas estão atrás do `authMiddleware` e do `writeLimiter` do prefixo-pai; a lacuna é
de TESTE (a regressão não pegaria se uma delas saísse de trás da guarda), não de exposição hoje.
