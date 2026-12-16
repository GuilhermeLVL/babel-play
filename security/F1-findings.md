# F1 — Autenticação, autorização e lógica de negócio: achados

Data: 16/12/2026. Fase F1 da auditoria red team autorizada do Frasy. Alvo: SOMENTE o app LOCAL em processo
(`criarApp()` + harness `tests/caracterizacao/_app.ts`, PGlite `pglite://memory` e um Postgres 17 descartável em Docker
para concorrência). Nenhuma rede para produção, staging, Supabase, Asaas ou provedores de IA. Provedores de IA e Asaas
não foram chamados. Nenhum código do app foi corrigido — só exploração, PoC e documentação.

Método: leitura dirigida das rotas + PoCs HTTP reproduzíveis contra o servidor real. Cada PoC vive em
`security/evidence/F1/` e NÃO é coletado pelo `npm test` (o `vitest.config.ts` do projeto só varre `tests/**`; os PoCs
usam `security/evidence/F1/vitest.poc.config.ts`, que herda os aliases e troca o `include` para `*.poc.ts`).

Comando base dos PoCs:

```sh
npx vitest run --config security/evidence/F1/vitest.poc.config.ts security/evidence/F1/<arquivo>.poc.ts
```

Concorrência real (Postgres em Docker):

```sh
docker run -d --name frasy-f1-pg -e POSTGRES_PASSWORD=f1 -e POSTGRES_USER=f1 -e POSTGRES_DB=f1 -p 55433:5432 postgres:17
BANCO_DE_TESTE=postgres TESTE_POSTGRES_URL=postgres://f1:f1@localhost:55433/f1 \
  npx vitest run --config security/evidence/F1/vitest.poc.config.ts security/evidence/F1/corrida.poc.ts
```

## Achados

| ID       | Sev. | Categoria                                                                                      | Título                                                                                                                                       | Status                |
| -------- | ---- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| SEC-F1-1 | P3   | OWASP API6:2023 (Unrestricted Access to Sensitive Business Flows) / ASVS V11 lógica de negócio | A economia confia na RODADA auto-reportada: cliente adulterado fabrica rodadas vencedoras e colhe Seeds de maestria, baús e meta sem estudar | Aberto (PoC confirma) |

Nenhum P0/P1/P2. O grosso da superfície de autenticação/autorização/cobrança já está endurecido e foi CONFIRMADO limpo
(seção Cobertura). O único achado é de abuso da economia gamificada (moeda virtual/itens cosméticos; sem impacto em
dinheiro real), e a fronteira de dinheiro de verdade (`seeds/gastar`, `billing/gastar`, créditos, webhook) resiste.

---

### SEC-F1-1 · P3 · A economia confia na rodada de jogo auto-reportada pelo cliente

- **Categoria:** OWASP API6:2023 (Unrestricted Access to Sensitive Business Flows); ASVS 5.0 V11 (lógica de negócio).
- **Arquivo:linha:**
  - `server/routes/exercises.ts:82` (`POST /api/exercises/rodada`) — grava a rodada que o cliente afirma.
  - `server/db/repositories/exerciseResults.ts:472-496` (`addRodada`) — só valida que `cardId` é do usuário (zera se
    não); `correct`, `combo`/`melhorSequencia`, `exerciseKind` e `itemRef` vêm do corpo, e a rodada NÃO precisa de
    cartão nenhum (`itemRef` é string livre, `server/validation.ts:194-206`).
  - `server/routes/metrics.ts:543` (`POST /api/metrics/seeds/creditar`) + `src/core/maestria.ts:138` (`maestriaPorJogo`)
    e `src/core/economiaAutoridade.ts:458` (`rodadaRendeBau`, estrelas derivadas do `correct` reportado).
- **O que é (e o que NÃO é):** a auditoria de 01/09 já fechou a injeção DIRETA de `amount`/`xp`/item no crédito — hoje
  o valor e o objeto saem da regra do servidor, conferidos contra conquista, maestria, XP de temporada e missões. Mas a
  PROVA DE TRABALHO sobre a qual tudo isso é conferido — a rodada gravada — continua sendo um auto-relato do cliente. Um
  cliente adulterado não precisa jogar: `POST /api/exercises/rodada` com 20 itens `correct:1` (e `itemRef` inventado)
  rende 40 pontos de maestria (≥ 30 do nível 1) e 3 estrelas, e o servidor passa a ATESTAR essa maestria e a liberar o
  baú. Nenhum teto de rodadas por dia para maestria; só o teto de escrita genérico (120/min) e os 3 baús/dia.
- **PoC:** `security/evidence/F1/SEC-F1-1/farm.poc.ts` (2 testes, ambos passam):
  - (A) uma rodada fabricada de `memory` → `GET /api/metrics/maestria` mostra `memory` nível ≥ 1 → `POST
/seeds/creditar {creditoId:"maestria:memory:1"}` concede (`jaExistia:false`) e o reenvio é idempotente;
  - (B) uma rodada fabricada de `blitz` (3 estrelas) → `POST /seeds/creditar {creditoId:"drop:<roundId>"}` abre o baú
    (item ou Seeds), sem jogo real.
  ```sh
  npx vitest run --config security/evidence/F1/vitest.poc.config.ts security/evidence/F1/SEC-F1-1/farm.poc.ts
  ```
- **Impacto (1 frase):** um cliente adulterado colhe toda a economia gamificada (Seeds de maestria/missões/meta, baús e
  itens, XP de conta e de temporada) sem usar o produto — abuso de moeda virtual e cosméticos, sem perda de dinheiro real.
- **Limites que contêm o dano:** maestria é idempotente por (jogo, nível) e finita pelo catálogo; baús têm teto de 3/dia;
  meta é 1/dia; nada disto é conversível em dinheiro, em plano pago (só o webhook concede) nem em Créditos pagos. É abuso
  de engajamento/cosmético, não fraude financeira — daí P3.
- **Fix sugerido:** reduzir a confiança na rodada crua. Opções (de menor a maior esforço): (a) teto diário de rodadas
  que contam para maestria/baú por jogo, com janela deslizante no servidor; (b) exigir que a rodada referencie itens de
  conteúdo reais do usuário (cartões/sessão/trilha) — `itemRef`/`cardId` resolvíveis — em vez de string livre, pelo menos
  para a rodada RENDER baú/maestria; (c) sinais de plausibilidade no servidor (duração mínima por item, correlação
  attempts/ms) tratados como teto, não como verdade. Nenhuma corrige "cliente mente"; todas elevam o custo do abuso.
- **Teste de regressão sugerido:** um teste em `tests/` que fabrica N rodadas vencedoras sem cartões num curto intervalo
  e exige que o servidor limite quantas contam para maestria/baú (hoje ele aceita todas) — vira teste verde quando o teto
  (a) existir; e um que recuse render baú a rodada cujos `itemRef`/`cardId` não resolvem para conteúdo do usuário (fix b).
- **Status:** Aberto — PoC confirma.

---

## Cobertura (testado e CONFIRMADO limpo)

Todos os vetores abaixo foram exercitados pelo caminho HTTP real e a defesa resistiu. PoCs em
`security/evidence/F1/confirmacoes.poc.ts` (8), `corrida.poc.ts` (2) e `webhook.poc.ts` (3).

### Autenticação / sessão / JWT — `confirmacoes.poc.ts`

| Vetor                                | Resultado         | Onde                                                                                              |
| ------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------- |
| JWT `alg=none` (sem assinatura)      | 401               | `server/lib/auth.ts:139-147` lista explícita de algoritmos (`ES256/RS256`/`HS256`)                |
| Token forjado (assinatura aleatória) | 401               | idem                                                                                              |
| Conta SUSPENSA com JWT válido        | 403               | `server/lib/auth.ts:240-243` (`isSuspended`, fail-closed)                                         |
| Mesmo token reusado após "logout"    | 200 (por desenho) | JWT stateless; revogação server-side só por suspensão. Documentado, não é defeito — ver Hipóteses |

`exp` obrigatório (`requiredClaims:['exp']`, `server/lib/auth.ts:145`) e `iss`/`aud` validados: lidos no código e já
cobertos pela sonda citada no próprio arquivo (F15-01/GAP-021). Não re-PoC-ado por não ter como assinar um token
válido-sem-`exp` sem a chave privada do harness.

### Autorização / BFLA / IDOR

- **IDOR:** já coberto, de forma geradora, por `tests/seguranca/idor.test.ts` (todas as rotas privadas com `:id` fora de
  `/api/admin`) — não refiz; reconferi que a matriz cobre as rotas de economia. Rotas `/api/admin` → 403 para conta sem
  papel (o mesmo teste, bloco admin).
- **BFLA / mass assignment em perfil** — `confirmacoes.poc.ts`: `PATCH /api/me` com `{role:'admin', status, plan,
is_admin, seeds}` → 200 mas campos STRIPADOS (`perfilPatchSchema` só aceita displayName/locale/bio/goal/interests,
  `server/validation.ts:355-366`); a conta continua SEM admin (`GET /api/admin/users` → 403). Sem escalada.
- **Creates escopados:** sessões, vocab, anki, glossário, anotações gravam sempre por `req.userId` nos repositórios (o
  corpo não carrega `user_id`/`owner_id`); confirmado por leitura e pelo gerador de IDOR.

### Lógica de negócio / economia / cobrança

| Vetor                                                             | Resultado                                                                                | Onde                                                                                                                     |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Idade: trocar a data já declarada (menor vira adulto)             | 409 `nascimento_ja_informado`                                                            | `server/routes/me.ts:130-146` (declare-once)                                                                             |
| Convidado (token anônimo) escrevendo na economia                  | 403 `exige_conta`                                                                        | `server/lib/convidado.ts:406` (lista de permissão)                                                                       |
| Ranking: score do cliente                                         | aceito dentro do teto (5000), acima → 400; publicar exige conta de ADULTO (modo público) | `server/routes/rank.ts`, `server/http/app.ts:443` — placar público, SEM vínculo com a economia                           |
| Gasto direto de Seeds/XP/item pelo corpo                          | recusado                                                                                 | `server/routes/metrics.ts:149,543` (valor é da regra, não do corpo)                                                      |
| OVERSPEND: 50 gastos simultâneos com saldo para 1 (Postgres real) | exatamente 1 cobra, 49 → 402, total ≤ saldo                                              | `server/db/repositories/credits.ts` / `seedSpends` INSERT com WHERE de saldo sob `travarUsuario` (`server/db/db.ts:361`) |
| REPLAY: 50 créditos de recompensa idênticos (Postgres real)       | credita 1 vez só                                                                         | `economiaRepo.creditar` `ON CONFLICT (user_id, credito_id)`                                                              |
| Webhook Asaas sem segredo configurado                             | 501                                                                                      | `server/routes/billing.ts:1326-1332`                                                                                     |
| Webhook Asaas token ausente / errado                              | 401                                                                                      | `billing.ts:1333-1337` (`timingSafeEqual`) + limitador de falhas por IP                                                  |
| Plano por parâmetro do cliente (`/assinar`,`/comprar`,`/trocar`)  | impossível                                                                               | nenhuma rota de cliente muda `subscriptions.plan`; só o webhook, PELO VALOR pago (`billing.ts` + `billingEventos.ts`)    |

A idempotência/assinatura/replay do webhook e a concessão de plano por valor já têm cobertura própria e forte do projeto
(`tests/integration/billing-webhook*.test.ts`, `billing-events-payload-minimo.test.ts`, `planos-v*-venda.test.ts`); o PoC
da F1 cobre só o gate de autenticação para a atestação ficar autocontida.

## Hipóteses (não confirmadas / refutadas)

- **"Token válido após logout" (`auth.ts`):** NÃO é defeito. O JWT é stateless; não há logout server-side, e a única
  revogação é a SUSPENSÃO (confirmada acima). É o comportamento esperado de Bearer e está documentado no código. Hipótese
  REFUTADA como vulnerabilidade.
- **"Menor vira adulto no `me.ts`":** a TROCA depois de declarada é recusada (409). Permanece como questão de PRODUTO/ECA
  — e não de autorização — o fato de a PRIMEIRA declaração de idade ser auto-informada e sem verificação (um menor pode se
  declarar adulto no primeiro acesso). Isso é inerente ao modelo de idade auto-declarada e deve ser decidido fora da F1.
  Hipótese sobre a troca REFUTADA; a auto-declaração inicial fica registrada como risco de produto.
- **"rank.ts aceita score do cliente":** CONFIRMADO que aceita (dentro do teto), mas o ranking é um placar público/anônimo
  SEM qualquer vínculo com a economia da conta (Seeds, XP, planos). Não é caminho de abuso econômico. Reclassificado como
  cobertura, não achado.
- **Corridas em `billing.ts` / `uso-creditos` / `ganhos-de-minutos`:** as defesas (trava por usuário + conferência de
  saldo dentro do INSERT; `ON CONFLICT` por idempotência; apuração server-side em `ganhosDeMinutos` que NÃO lê nada do
  cliente) resistiram ao teste de 50 requisições no Postgres real. Sem dupla concessão nem overspend. Limpo.

## O que NÃO foi testado, e por quê

- **Força bruta / enumeração / reset de senha reais:** o Auth é do Supabase (mockado/local no harness); o staging usa o
  Auth de PRODUÇÃO (SEC-F0-1), então teste ativo de login está bloqueado até o staging isolado. O limitador de falhas de
  auth (`METRIC_RATELIMIT_AUTH`, 30/15min por IP) já tem teste próprio (`tests/seguranca/limitador-de-falhas-de-auth.test.ts`).
- **AAL2 nas rotas sensíveis:** já coberto por `tests/seguranca/aal2-rotas-sensiveis.test.ts`; não refeito.
- **Webhook fim-a-fim (evento válido promovendo plano):** exige montar `eventoSchema` + assinatura — já há cobertura de
  integração do projeto; a F1 cobriu o gate de autenticação.
- **Merge convidado→conta duplicando saldo:** o convidado NÃO escreve economia no servidor (403 `exige_conta`), e o
  saldo pago/Seeds nasce e morre no servidor por conta (`user_id`); não há endpoint de "merge" de saldo no servidor (o
  estado do convidado é local). Sem superfície server-side para duplicar — não há o que PoC-ar.
- **PGlite x concorrência:** PGlite serializa (um processo/conexão) e não reproduz corrida; por isso os PoCs de corrida
  rodaram também no Postgres 17 em Docker, que é onde o invariante foi de fato exercitado.

## Correções propostas, agrupadas em changes OpenSpec

1. **`economia-rodada-confiavel`** (SEC-F1-1) — teto diário server-side de rodadas que contam para maestria/baú por jogo;
   exigir que a rodada referencie conteúdo real do usuário para RENDER baú/maestria; sinais de plausibilidade tratados
   como teto. Specs tocadas: a da economia/recompensas v2. Teste de regressão conforme o achado.

Nada mais exige change: os demais vetores estão endurecidos e com teste.
