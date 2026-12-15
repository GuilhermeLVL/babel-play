# F0 — Reconhecimento e inventário: achados

Data: 15/12/2026. Código: `origin/main` = `52a1bb41`. Staging: `https://frasy-staging.guigui-cruzeiro.workers.dev`, versão
`0.1.0+76b528e` (atrás da `main`: sem #258, #259, #260, #261). Produção: só um GET de cabeçalhos da home.

Método: só leitura de código, ferramentas locais (Docker/OrbStack) e GETs passivos no staging. Nada foi atacado, nada
foi corrigido. Ponto de partida: a auditoria somente-leitura de 14/12 (M1, M2, B1–B3); o que ela já cobriu não foi
refeito às cegas, só reconferido quando havia como executar.

Inventário de rotas: `security/attack-surface.md` (182 rotas Express + Worker, site e Worker de anúncios), gerado por
`security/scripts/inventario-de-rotas.mjs` e conferido contra a matriz em execução (`security/scripts/matriz-em-execucao.ts`).

## Achados confirmados por execução

| ID       | Sev. | Título                                                                                                     | Status |
| -------- | ---- | ---------------------------------------------------------------------------------------------------------- | ------ |
| SEC-F0-1 | P1   | Staging usa o Auth (projeto Supabase) da produção, com cadastro aberto                                     | Aberto |
| SEC-F0-2 | P3   | Matriz rota × guarda não enxerga sub-routers: 15 rotas (3 de dinheiro) fora do portão e do gerador de IDOR | Aberto |
| SEC-F0-3 | P3   | Versão exata (commit) e detalhes de infraestrutura em resposta pública                                     | Aberto |
| SEC-F0-4 | P3   | Dependências com aviso moderado (`css-what`, `protobufjs`)                                                 | Aberto |
| SEC-F0-5 | P3   | Sem `/.well-known/security.txt` e HSTS sem `preload`                                                       | Aberto |

Nenhum P0. Nenhum segredo real no histórico, no bundle ou em URL pública.

---

### SEC-F0-1 · P1 · Staging usa o Auth da produção, com cadastro aberto

- **Categoria:** OWASP API8:2023 Security Misconfiguration; ASVS 5.0 V13 (Configuração: separação de ambientes e segredos).
- **Evidência:**
  - `wrangler.jsonc:113` (staging "no mesmo Supabase SP"); `scripts/cloudflare/hyperdrive-staging.mjs:133` (`user: 'postgres'`).
  - Bundle do staging: o único JWT é `role=anon` do projeto `bqfj…` (o da produção), em `security/evidence/F0/bundle/resumo.md`.
  - CSP do staging: `connect-src … https://bqfjvcfjkyeehizydqfw.supabase.co` (`security/evidence/F0/staging/headers_app.txt`).
  - `GET /api/abertura` no staging = `{"cadastro":true,"checkout":true,"anual":false}` (`security/evidence/F0/staging/body_api_abertura.txt`).
- **PoC (passivo):**
  ```sh
  S=https://frasy-staging.guigui-cruzeiro.workers.dev
  curl -sI "$S/app" | grep -io 'https://[a-z0-9]*\.supabase\.co'   # = o projeto da produção
  curl -s  "$S/api/abertura"                                          # cadastro:true
  security/scripts/f0-varreduras.sh bundle                            # jwt role=anon do mesmo projeto
  ```
- **Impacto:** uma conta real (inclusive de menor) entra no staging com o login da produção e passa a gravar dados no
  banco de staging, fora das garantias de retenção e LGPD; e um teste ativo de autenticação no staging (força bruta,
  enumeração, reset de senha, todos itens da F1) é, na prática, um ataque ao Auth da PRODUÇÃO.
- **Parte não verificada (hipótese):** que os secrets do Worker de staging guardem a `SUPABASE_SERVICE_ROLE_KEY` da
  produção (há uma só por projeto, então é o esperado) e que o papel `postgres` do Hyperdrive de staging alcance o banco
  da produção. Exige acesso ao painel; não testado.
- **Fix proposto:** projeto Supabase separado para o staging (Auth, chaves, banco e papel próprios). Enquanto isso:
  `SIGNUP_ENABLED=0` no staging e contas de teste criadas pelo dono; papel Postgres dedicado ao `frasy_staging`.
  OpenSpec: `staging-isolado` (nova).
- **Regressão sugerida:** teste em `tests/` que lê `wrangler.jsonc` e as variáveis de build por ambiente e falha se o
  `VITE_SUPABASE_URL`/`SUPABASE_URL` do `env.staging` for igual ao da produção; e um passo do deploy de staging que
  confere `GET /api/abertura` com `cadastro:false`.
- **Bloqueia F1:** os testes ativos de login, reset e enumeração da F1 só podem rodar depois disso (ou contra um Auth
  local/mockado).

### SEC-F0-2 · P3 · A matriz rota × guarda não enxerga sub-routers

- **Categoria:** OWASP API9:2023 Improper Inventory Management; ASVS 5.0 V1 (documentação/inventário de componentes).
- **Evidência:** `tests/seguranca/_matriz.ts:151-163` desce um único nível (`camada.handle.stack`) e ignora o router
  montado dentro de outro (`ankiRouter.use(ankiImportsRouter)` em `server/routes/anki.ts:311-312`,
  `meRouter.use(minutosAoVivoRouter)` em `server/routes/me.ts:61`, `billingRouter.use('/uso-creditos', creditosDeUsoRouter)`
  em `server/routes/billing.ts:93`). A conferência do inventário (`security/attack-surface.md`, seção "Conferência")
  lista 15 rotas que existem no código e não aparecem na matriz em execução, entre elas
  `POST /api/billing/uso-creditos/comprar`, `POST /api/billing/uso-creditos/estornar` e `POST /api/anki/imports/:id/notas`.
- **PoC:**
  ```sh
  AUTH_REQUIRED=1 NODE_ENV=production npx tsx security/scripts/matriz-em-execucao.ts > /tmp/m.md
  grep -c 'uso-creditos' /tmp/m.md          # 0
  grep -n 'uso-creditos' server/routes/creditosDeUso.ts | head -3   # as rotas existem
  ```
- **Impacto:** se uma dessas 15 rotas sair de trás do `authMiddleware` ou do `writeLimiter` numa refatoração, o portão
  `matriz-de-rotas.test.ts` e o gerador de casos de `tests/seguranca/idor.test.ts` não percebem. Hoje, pela leitura do
  `app.ts`, todas estão protegidas pelo prefixo-pai: é lacuna de regressão, não exposição.
- **Fix proposto:** `lerMatriz` recursiva (descer em `interna.handle.stack` quando a camada interna não tem `route`,
  somando o prefixo da camada). OpenSpec: `matriz-de-rotas-recursiva`.
- **Regressão sugerida:** em `matriz-de-rotas.test.ts`, `expect(chaves).toContain('POST /api/billing/uso-creditos/estornar')`
  e um teste que compara o total da matriz com o do inventário estático (`inventario-de-rotas.mjs --json`).

### SEC-F0-3 · P3 · Versão exata e detalhes de infraestrutura em resposta pública

- **Categoria:** ASVS 5.0 V13.4 (vazamento de informação de versão/infraestrutura); API8:2023.
- **Evidência:** `server/http/app.ts:201-204` (cabeçalho `x-babel-versao` em toda resposta `/api`);
  `server/routes/health.ts` (corpo público com `versao`, `banco`, `boot`). No staging:
  `x-babel-versao: 0.1.0+76b528e` e `{"status":"ok","db":"up","banco":"postgres","boot":"ok","versao":"0.1.0+76b528e",…}`
  (`security/evidence/F0/staging/headers_api_health.txt`, `body_api_health.txt`). Já registrado como B3 em 14/12.
- **PoC:** `curl -sD- https://frasy-staging.guigui-cruzeiro.workers.dev/api/health`
- **Impacto:** um estranho sabe o commit exato que está no ar (e o motor do banco) e escolhe, no histórico público, o
  bug que ainda não foi corrigido ali.
- **Fix proposto:** manter a versão semântica no cabeçalho e tirar o SHA (ou entregá-lo só a quem tem sessão); tirar
  `banco` do `/api/health` público. Decisão de produto: o cliente compara versões.
- **Regressão sugerida:** teste de caracterização de `/api/health` sem token que proíbe `+[0-9a-f]{7}` e a chave `banco`.

### SEC-F0-4 · P3 · Dependências com aviso moderado

- **Categoria:** ASVS 5.0 V15 (componentes de terceiros); OWASP A06:2021.
- **Evidência:** `security/evidence/F0/osv-scanner/osv-scanner.json` e `security/evidence/F0/npm-audit/npm-audit-omit-dev.json`:
  `css-what@8.0.0` (GHSA-2xp8-p559-r942, GHSA-4x64-245j-54h4, GHSA-9j36-46c5-8qff, moderados; servidor, via
  `linkedom` em `/api/import/web`), `protobufjs@7.6.5` (GHSA-vr58-973w-rrxh moderado, GHSA-85hq-9rm8-3w8q baixo; só no
  navegador, via `onnxruntime-web`), `minimatch@11.0.9` (baixo, só desenvolvimento). Zero alto/crítico.
- **PoC:** `security/scripts/f0-varreduras.sh osv` e `npm audit --omit=dev`.
- **Impacto:** nenhum alcançável hoje (triagem de 14/12, B2: o `css-what` precisa de seletor controlado pelo atacante e
  o `Readability` usa seletores fixos; o `protobufjs` decodifica modelos dos próprios hosts no aparelho).
- **Fix proposto:** `npm update css-what protobufjs` num PR de dependências.
- **Regressão sugerida:** o `audit:gate` e o Trivy da CI já cobrem; nada novo.

### SEC-F0-5 · P3 · Sem `security.txt`; HSTS sem `preload`

- **Categoria:** ASVS 5.0 V3.4 (cabeçalhos de segurança do navegador); RFC 9116.
- **Evidência:** `/.well-known/security.txt` dá 404 no staging (`security/evidence/F0/staging/caminhos-expostos.txt`);
  `strict-transport-security: max-age=31536000; includeSubDomains` no staging e na home da produção
  (`security/evidence/F0/staging/producao-home-cabecalhos.txt`).
- **Impacto:** quem achar uma falha não tem canal publicado para avisar; o primeiro acesso de um navegador novo ao
  domínio ainda pode ser rebaixado para HTTP.
- **Fix proposto:** gerar `/.well-known/security.txt` no build do site (`scripts/site/`) com contato e `Expires`;
  avaliar `preload` depois de confirmar HTTPS em todos os subdomínios de `frasy.com.br`.
- **Regressão sugerida:** teste do gerador do site que exige o arquivo com `Contact:` e `Expires:` no futuro.

---

## Triagem das ferramentas

### gitleaks (histórico inteiro, 2.796 commits, todas as refs)

- Com a allowlist do repositório (`.gitleaks.toml` + `.gitleaksignore`, o que a CI usa): **0 achados**.
- Sem a allowlist (regras padrão): **32 achados, todos falsos positivos**, triados um a um em
  `security/evidence/F0/gitleaks/gitleaks-sem-config.json` (campo `triagem`): 23 são `sha256` de arquivos de modelo em
  `scripts/models-hashes.json`; 5 são literais de teste (`tests/…`: senha de exemplo com Supabase mockado, `SECRET_KEY`
  curta de propósito, `key=AIza…` falso no teste de redação de log, segredo HS256 de teste e2e, chave de `localStorage`);
  3 são comentários do commit `ad94cffb` do próprio `.gitleaksignore`; 1 é a variável da chave anon exportada vazia
  (`construir.sh`). Os relatórios de auditoria antigos que citam o literal de teste entram na mesma conta.
- Nenhum segredo real. Nada para rotacionar.

### osv-scanner e npm audit

1.114 pacotes no `package-lock.json`. Só o que está em SEC-F0-4. O Trivy da CI (`ci.yml`, HIGH/CRITICAL, reprova só PR
que mexe em dependência) e o `audit:gate` cobrem o mesmo terreno.

### Semgrep 1.188 (`p/owasp-top-ten`, `p/secrets`, `p/typescript`, `p/nodejsscan`, `p/javascript`)

`p/express` não existe mais no registro (HTTP 404); `p/nodejsscan` + `p/javascript` cobrem Express. 5.951 arquivos,
244 resultados, 85 erros de análise (arquivos que o parser não entende; nenhum em `server/`). Saída saneada em
`security/evidence/F0/semgrep/semgrep-resultados.json`.

| regra                                            | qtd | onde                                                                                              | triagem                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------ | --- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node_insecure_random_generator`                 | 105 | quase tudo em `src/` (jogos, embaralhar)                                                          | falso positivo: `Math.random` sem uso criptográfico. Os 3 de `server/` (`premiadoPorIp.ts:84` poda por amostra, `metrics.ts:360` sorteio de jogo, `telemetriaDeIa.ts:259` amostragem) também não geram segredo nem token                                                                                                                                               |
| `regex_dos`                                      | 102 | `src/core`, `src/lib`, `scripts/`                                                                 | falso positivo nos de servidor conferidos: `^Bearer\s+(.+)$` (`auth.ts:167`), UUID ancorado (`flags.ts:172`), `^bytes=(\d*)-(\d*)$` (`sessions.ts:540`), `^\d{1,4}$` (`admin.ts:53`), termo escapado (`glossario.ts:88`) — todos lineares. As listas de moderação (`moderarSaidaDoTutor.ts:133`) rodam sobre saída do modelo já limitada; ficam como hipótese de F3/F4 |
| `node_timing_attack`                             | 9   | `scripts/`, `src/gateway`, `src/core`                                                             | falso positivo: comparam hash de arquivo/modelo ou estado de jogo, não segredo. Os segredos de servidor usam `timingSafeEqual` (`billing.ts`, `ops.ts`)                                                                                                                                                                                                                |
| `node_api_key` / `node_secret` / `node_password` | 11  | `server/lib/preflightProducao.ts`, `server/lib/armazenamento.ts:218`, `src/core/reembolso.ts:254` | falso positivo: NOMES de variável de ambiente (o preflight confere se estão preenchidas), a assinatura SigV4 que lê o segredo do ambiente e uma constante chamada `…PASSE…`                                                                                                                                                                                            |
| `eval_nodejs`                                    | 3   | `server/ai/llmClient.ts:351`, `src/lib/voz/filaDeFala.ts:206`, `scripts/perf/…`                   | falso positivo: `setTimeout` com função, não com string                                                                                                                                                                                                                                                                                                                |
| `regex_injection_dos`                            | 4   | `scripts/vite/precomprimir.ts:41`, `scripts/perf/…`, `src/gateway/adapters/*Worker.ts`            | falso positivo: padrão vem de configuração do build ou do próprio código, não do usuário                                                                                                                                                                                                                                                                               |
| `run-shell-injection`                            | 2   | `.github/workflows/publicar-modelos.yml:55`, `publicar-supertonic.yml:51`                         | falso positivo: `${{ inputs.ambiente }}` é `type: choice` (`staging`/`production`) num `workflow_dispatch`, que só quem tem escrita dispara                                                                                                                                                                                                                            |
| `dangerous-subprocess-use-tainted-env-args`      | 2   | `scripts/eval-fala/baixar-bancada.py:215`                                                         | falso positivo: script de bancada local, fora do produto                                                                                                                                                                                                                                                                                                               |
| `generic_error_disclosure`, `node_username`      | 4   | `scripts/` e `src/lib/captura/tiposDaFala.ts:149`                                                 | falso positivo: ferramentas de bancada; nome de campo                                                                                                                                                                                                                                                                                                                  |
| `node_sha1`                                      | 1   | `server/routes/flags.ts:49`                                                                       | falso positivo: SHA-1 só para o ETag do corpo de flags (não é segurança)                                                                                                                                                                                                                                                                                               |
| `helmet_header_check_csp`                        | 1   | `server/http/app.ts:278`                                                                          | informativo: a CSP existe, é bloqueante em produção e só `Report-Only` fora dela (de propósito)                                                                                                                                                                                                                                                                        |

Nenhum achado de Semgrep vira achado de F0. A CI já roda Semgrep (`seguranca.yml`) com `--error` sobre `server server.ts src`.

### Leitura dirigida dos pontos quentes (no lugar do `/security-review`, que não está disponível neste agente)

Lido e sem achado novo: verificação do JWT (`server/lib/auth.ts:139-147`: `aud=authenticated`, `iss` com
`SUPABASE_URL`, lista explícita de algoritmos, `exp` obrigatório); ordem da pilha (`server/http/app.ts`: 12 rotas
públicas: 11 na allowlist do teste com justificativa e o `/metrics`, que só existe no Node com `METRICS_ENABLED`; `case sensitive routing`); IP da borda no Worker
(`server/http/ipDaBorda.ts`: apaga `X-Forwarded-For`/`X-Real-IP`/`Forwarded` do cliente e usa `CF-Connecting-IP`); chave de
limitador por usuário ou por IP com `ipKeyGenerator` (agrupa IPv6) em `server/lib/rateLimitStore.ts:94-98`; correção da
M1 presente na `main` (`src/core/flags.ts:183-189`: a instalação só casa com entrada `inst:<uuid>`); proxy BYOK com
schema, teto de `max_tokens` no servidor e `redirect: 'manual'` (`server/ai/proxy.ts:43-90`); nenhum CORS no servidor
(nem `cors()` nem `Access-Control-Allow-*` no código).

## Exposição passiva no staging (cobertura que deu limpo)

| verificação                                                                                                                                                                                                 | resultado                                                                                                        | evidência                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| CORS com `Origin: https://evil.example` em `/api/health`, `/api/flags`, `/api/me`, `/api/vocab` (GET e preflight)                                                                                           | nenhum `Access-Control-Allow-Origin`; preflight 401                                                              | `staging/cors-evil-origin.txt`                      |
| Source maps (`index-*.js.map`, `sw.js.map`) e `sourceMappingURL` em 424 chunks                                                                                                                              | 404 / nenhum                                                                                                     | `staging/caminhos-expostos.txt`, `bundle/resumo.md` |
| Segredo de servidor no bundle (OpenRouter, Groq, `sb_secret_`, Asaas, AWS, chave privada, `service_role`, GitHub, Google, webhook)                                                                          | nenhum; só a anon do Supabase, o DSN do Sentry e a site key do Turnstile (públicos por desenho)                  | `bundle/resumo.md`                                  |
| `VITE_*` usados no código e `gh variable list --env staging` (só nomes)                                                                                                                                     | só URLs, chave anon, DSN, site key do Turnstile e código da rede de anúncios; nenhum segredo com prefixo público | `.env.production.example`, comando no README        |
| Rotas de debug/admin/docs: `/docs`, `/openapi.json`, `/swagger.json`, `/graphql`, `/metrics`, `/.env`, `/.git/config`, `/package.json`, `/wrangler.jsonc`, `/api/docs`, `/api/openapi.json`, `/api/admin/*` | 404 (estático) ou 401 (API, sem dizer se a rota existe)                                                          | `staging/caminhos-expostos.txt`                     |
| `/admin` e `/app/admin`                                                                                                                                                                                     | redireciona para a SPA (o painel é cliente; a API dele é 401 sem sessão e exige papel + AAL2)                    | idem                                                |
| Variantes de caixa e barra (`/API/health`, `/api`, `/api/health/`)                                                                                                                                          | 404 JSON; a barra final cai na mesma rota (esperado)                                                             | idem                                                |
| Buckets R2 públicos (`pub-e3b1…`, `pub-ac5a…`), raiz e `?list-type=2`                                                                                                                                       | 404, sem listagem                                                                                                | `staging/r2-e-anuncios.txt`                         |
| Worker de anúncios do staging                                                                                                                                                                               | só `/espaco.html`; raiz 404                                                                                      | idem                                                |
| Cabeçalhos do app (`/app`)                                                                                                                                                                                  | CSP bloqueante, HSTS, COOP/COEP/DIP, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `x-robots-tag: noindex` | `staging/headers_app.txt`                           |
| Cabeçalhos da API (`/api/health`)                                                                                                                                                                           | helmet completo (XFO, CORP, `no-referrer`, `script-src-attr 'none'`)                                             | `staging/headers_api_health.txt`                    |
| `Set-Cookie`                                                                                                                                                                                                | nenhum (sessão é Bearer; CSRF não se aplica)                                                                     | todos os `headers_*.txt`                            |

## O que NÃO foi testado, e por quê

- **Tudo o que é ativo** (BOLA, mass assignment, corrida, injeção, prompt injection, rate limit): é F1–F4, fora da F0.
- **Rotas autenticadas no staging**: sem conta de teste, e o SEC-F0-1 recomenda não criar conta no Auth da produção
  para isso.
- **Secrets do Worker, Hyperdrive, Supabase (redirect URLs, política de senha, rate limit do Auth), WAF da Cloudflare**:
  exigem painel; fora do repositório.
- **trufflehog `--results=verified`**: não rodado localmente (ele testa cada candidato contra o provedor, ou seja,
  chama terceiros). Roda na CI a cada push (`seguranca.yml`).
- **ZAP baseline**: não disparado (é workflow manual na CI; última execução em 21/10/2026, com `fail_action: false`).
  Recomendo rodar de novo contra o staging antes da F1.
- **Domínios de produção** (`frasy.com.br` além da home, `modelos.`, `livros.`, `audio.`, `ads.`): fora do escopo.
- **Imagem de container e runtime**: em produção não há container (Worker); o `Dockerfile` do self-host não foi varrido
  nesta fase (o Trivy da CI faz `fs`).

## Hipóteses para F1–F4 (não são achados: sem execução)

**F1 — autenticação, autorização e lógica**

- H1. Placar aceita pontuação do cliente até o teto (`server/routes/rank.ts:63-75`): um adulto declarado publica o
  máximo sem jogar. Impacto baixo (integridade do ranking), mas é o caso de "economia confiando no cliente".
- H2. BOLA nas 15 rotas fora da matriz (SEC-F0-2), sobretudo `POST /api/billing/uso-creditos/estornar`
  (`server/routes/creditosDeUso.ts`), `POST /api/anki/imports/:id/notas` (`server/routes/ankiImports.ts`) e
  `PUT`/`DELETE /api/anki/perfis/:hash` (`server/routes/ankiPerfis.ts`): o gerador do `idor.test.ts` não as cobre.
- H3. Corrida em quem gasta ou concede valor: `POST /api/billing/gastar` (`server/routes/billing.ts:385`),
  `uso-creditos/comprar` e `estornar`, `POST /api/me/ganhos-de-minutos` (`server/routes/minutosAoVivo.ts`), conclusão
  do premiado (`server/routes/anuncios.ts`).
- H4. Idade autodeclarada (`PUT /api/me/idade`, `server/routes/me.ts:130`): dá para trocar depois de definida e virar
  "adulto" (premiado, créditos, placar)?
- H5. Sessão sem revogação no servidor (`server/lib/auth.ts:139`, só `jwtVerify`): token roubado vale até o `exp`
  mesmo depois do logout. Medir a validade configurada no Supabase.
- H6. O `ASAAS_WEBHOOK_TOKEN` do staging é diferente do da produção? (`server/routes/billing.ts:1325`; não verificável
  sem painel).

**F2 — injeção e uploads**

- H7. SSRF autenticado por BYOK: `POST /api/ai/providers/test` (`server/ai/proxy.ts:120-160`) faz POST a uma URL
  pública escolhida pelo usuário e devolve 160 caracteres da resposta; no Worker não há `despachanteSeguro`, só a
  conferência por DoH antes do `fetch` (`server/ai/ssrf.ts:248-253`), com janela para DNS rebinding. Mesmo vetor em
  `POST /api/import/web`.
- H8. HTML vindo de dado do usuário: 22 componentes de minijogo usam `dangerouslySetInnerHTML={{ __html: textos.instr }}`
  (ex.: `src/components/minigames/DitadoDoPrototipo.tsx:259`). Conferir se `instr` interpola palavra do baralho
  (que pode vir de `.apkg` importado).
- H9. Importação Anki: o servidor reaplica limpeza (`server/routes/ankiImports.ts`); testar HTML/JS nos campos e
  lotes no teto.
- H10. Upload de clipe de áudio (`PUT /api/vocab/:id/audio`, `server/routes/vocab.ts:767`): tipo pelos bytes, teto por conta;
  testar poliglota Ogg/HTML e o `Range` (`server/routes/sessions.ts:540`).

**F3 — IA**

- H11. Tradutor como chatbot grátis e prompt injection no texto/legenda (`server/ai/nucleo/traduzirNoNivel.ts:150`,
  delimitadores + `system`).
- H12. Moderação da saída do tutor para menores por lista de regex (`server/ai/moderacao/moderarSaidaDoTutor.ts:133`):
  medir bypass (ofuscação, outro idioma).

**F4 — rate limit e abuso**

- H13. Limitadores em memória por isolate no Worker (`server/lib/limitesDeLeitura.ts:68-120`; B1 de 14/12): o teto de
  leitura vira "por isolate".
- H14. Rotação de contas: os baldes caros são por usuário (`chaveDoRequest`), e o cadastro está aberto no staging e na
  produção; medir quanto uma pessoa com N contas gasta da IA da plataforma.
- H15. Rotas públicas pré-auth que escrevem no banco a cada requisição para contar o balde
  (`/api/metricas/*`, `/api/flags`, `/api/erros-do-cliente/falha`; `createDbRateLimitStore`): custo de escrita de uma
  inundação anônima, inclusive no Hyperdrive.
