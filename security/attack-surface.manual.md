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
