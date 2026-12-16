# F4 — Rate limit e abuso: achados

Data: 16/12/2026. Código: `main` = `7a85f0ae`. Alvo: SÓ o app LOCAL em processo — `criarApp()` pelo harness de
caracterização (`tests/caracterizacao/_app.ts`), PGlite em memória, tokens ES256 assinados no teste, dados sintéticos,
Asaas FALSO em `127.0.0.1` (`ASAAS_BASE_URL`), e-mail pelo enviador de LOG. Nenhuma chamada a staging, produção,
Supabase, Asaas, Resend ou provedor de IA. Nada foi corrigido no app. A carga/capacidade (F5) fica para o staging.

Reproduzir tudo: `security/evidence/F4/rodar.sh` (ou `rodar.sh SEC-F4-1`). Os PoCs usam a config própria
`security/evidence/F4/vitest.f4.config.ts` (arquivos `*.poc.ts`), fora do `include` do `npm test`. Cada pasta tem o
`resultado.txt` da última execução.

## Resumo

| ID       | Sev. | Título                                                                                              | Status     |
| -------- | ---- | --------------------------------------------------------------------------------------------------- | ---------- |
| SEC-F4-1 | P2   | Variação de CAIXA no caminho pula os limitadores montados em sub-prefixo (4 rotas, 1 sem teto)      | Confirmado |
| SEC-F4-2 | P2   | Lote do Anki: regex polinomial em `limparCampo` custa ~6,5 s de CPU por requisição, repetível       | Confirmado |
| SEC-F4-4 | P2   | `/api/billing/assinar` cria assinatura nova no Asaas a cada chamada; clientes duplicados em corrida | Confirmado |
| SEC-F4-3 | P3   | 429 sem `Retry-After` (feedback de IA, placar)                                                      | Confirmado |

Nenhum P0/P1 confirmado. (IDs na ordem em que foram abertos; a tabela está por severidade.)

---

### SEC-F4-1 · P2 · Variação de caixa no caminho pula limitadores de sub-prefixo

- **Categoria:** OWASP API4:2023 Unrestricted Resource Consumption; ASVS 5.0 V2.4 (anti-automação).
- **Onde:** `server/http/app.ts:152` liga `case sensitive routing` só no router do APP; os `Router()` de
  `server/routes/*` nascem com `caseSensitive: false`. Os limitadores montados em sub-prefixo pelo app —
  `app.ts:639` (`/api/anki/imports`, lote 200/min), `:640` (`/api/anki/decks`, remapear 10/min), `:647`
  (`/api/me/exportar`, 5/h), `:648` (`/api/images/search`, 60/min) — não casam `/api/me/EXPORTAR`, mas a rota do
  router filho casa. No lote do Anki é pior: o `writeLimiter` o pula pela regex `/i` de `ehLoteDaImportacaoAnki`
  (`app.ts:144`), então `POST /api/anki/IMPORTS/:id/notas` fica sem limitador NENHUM.
- **PoC:** `security/evidence/F4/rodar.sh SEC-F4-1`. Medido (mesma conta, depois do 429 da forma minúscula):
  `/api/me/EXPORTAR` 30×200; `/api/images/SEARCH?q=` 100×200; `/api/anki/IMPORTS/x/notas` 400 requisições sem 429;
  `/api/anki/DECKS/x/remapear` 60 sem 429 (só o `writeLimiter` de 120/min).
- **Impacto:** exportação da conta inteira (17 tabelas em memória) a 300/min em vez de 5/h; o servidor como
  amplificador de buscas ao Openverse a 300/min; lotes do Anki (até 5 MB cada, ver SEC-F4-2) sem teto de taxa; o
  remapear (reescreve até 50 mil notas) a 120/min. Exige conta (o cadastro é aberto). Os tetos de 300/min restantes
  são em memória e por isolate no Worker (ver H-F4-1).
- **Fix:** criar todos os routers com `Router({ caseSensitive: true })` (ou um fábrica `criarRouter()` usada em
  `server/routes/*`); alternativa: normalizar o caminho para minúsculas num middleware no topo e recusar 404 em
  variação. Montar os limitadores de rota específica NA PRÓPRIA rota, não por prefixo no app.
- **Regressão:** em `tests/seguranca/limites-de-leitura.test.ts`, os quatro pares minúsculo×MAIÚSCULO do PoC
  (a variante tem de dar 404 ou cair no mesmo balde); e um teste que percorre a pilha e exige `caseSensitive` em
  todo router montado.
- **Status:** aberto.

### SEC-F4-2 · P2 · Lote do Anki: custo de CPU polinomial por requisição, repetível sem gastar teto

- **Categoria:** OWASP API4:2023; CWE-1333 (ReDoS, forma polinomial).
- **Onde:** `src/core/anki/campo.ts:61-84` — `/<[^>]+>/g`, `/<img[^>]*>/gi`, `/\[sound:[^\]]*\]/gi` e o da furigana
  `/([Han…])\[[^\]]*\]/gu` voltam a varrer o resto da string a cada `<` (ou `漢[`) sem fechamento: O(n²) por campo.
  Chamado em `server/routes/ankiImports.ts:119-126` para frente (2.000), verso (4.000) e exemplo (4.000) de até 500
  notas, ANTES da reserva do teto (`:169`). Um lote cuja última nota fica vazia depois da limpeza é recusado inteiro
  (400 `nota_invalida`) sem reservar nada, e o mesmo import aceita o lote de novo.
- **PoC:** `security/evidence/F4/rodar.sh SEC-F4-2`. Medido: 480 notas, ~4,8 MB — lote normal 56–76 ms; lote com
  `<` repetido 6,4–6,7 s; repetido no MESMO import, 6,6 s e 400 de novo. Isolado (`limparCampo`, 4.000 chars):
  `<`×4000 ≈ 5,9 ms; `漢[`×2000 ≈ 11,6 ms.
- **NÃO provado:** que o lote bloqueie OUTRAS requisições. Um `GET /api/health` disparado durante o lote respondeu
  em 3 ms nesta medição (registrado no PoC sem assert). O impacto de latência cruzada (Node: laço de eventos; Worker:
  isolate compartilhado) fica como hipótese da F5.
- **Impacto:** ~6,5 s de CPU por requisição autenticada; com o teto do lote (200/min por conta) e mais ainda pela
  variante de SEC-F4-1 (sem teto), uma conta compra minutos de CPU por minuto. No Worker isso é CPU faturada e
  risco de estourar `cpu_ms` (não configurado em `wrangler.jsonc`; vale o padrão da conta).
- **Fix:** trocar os regex por varredura linear (um passe com `indexOf('>')` a partir do `<`, ou `[^<>]` no lugar de
  `[^>]` para a tag não atravessar outro `<`, e o mesmo com `[^\[\]]` na furigana); limitar `<`/`[` por campo; e
  contar o lote recusado no balde do import (ou reservar CPU por import).
- **Regressão:** teste de `limparCampo` com `'<'.repeat(4000)` e `'漢['.repeat(2000)` abaixo de ~1 ms cada; teste de
  rota com o lote patológico abaixo de ~10× o lote normal.
- **Status:** aberto.

### SEC-F4-4 · P2 · `/api/billing/assinar` cria uma cobrança nova no Asaas a cada chamada

- **Categoria:** OWASP API6:2023 Unrestricted Access to Sensitive Business Flows; API4:2023.
- **Onde:** `server/routes/billing.ts:513-541` — só recusa quem já paga (`jaPagaNoAsaas`); a tentativa anterior não
  paga não é reaproveitada nem cancelada (a linha só troca o `providerSubscriptionId`), e cada chamada faz
  `criarAssinatura`. Na primeira chamada da conta, `atual` é nulo e cada pedido simultâneo faz `criarCliente`
  (`:527`). Mesmo padrão em `/comprar` (`:332`, não medido). Único teto: `writeLimiter` 120/min por conta.
- **PoC:** `security/evidence/F4/rodar.sh SEC-F4-4` (Asaas falso em 127.0.0.1). Medido: 30 chamadas em série da
  mesma conta = 30 assinaturas criadas no Asaas, 1 cliente, 0 cancelamentos; 10 simultâneas de uma conta nova = 10
  clientes e 10 assinaturas para o mesmo CPF.
- **Impacto:** uma conta cria até 120 assinaturas/min no Asaas da plataforma (com rotação de contas, mais), cada uma
  com cobrança pendente órfã que nenhum fluxo cancela: poluição do cadastro do Asaas, consumo da cota da API do
  Asaas (que é por chave da plataforma e derrubaria o checkout de todos) e, HIPÓTESE não testada, notificações de
  cobrança do Asaas para o e-mail informado no pedido (um terceiro). Clientes duplicados por CPF.
- **Fix:** reaproveitar a tentativa pendente (mesmo plano/ciclo → devolver o link dela; outro → cancelar a anterior
  no Asaas antes de criar); trava por conta durante o checkout (linha `pendente` com `INSERT … ON CONFLICT`); teto
  próprio de checkouts por conta por hora (ex.: 5) em balde do banco; `notificationDisabled` no cliente do Asaas.
- **Regressão:** teste de integração com o Asaas simulado: duas chamadas seguidas → 1 assinatura criada (ou a 1ª
  cancelada); 10 simultâneas de conta nova → 1 cliente.
- **Status:** aberto.

### SEC-F4-3 · P3 · 429 sem `Retry-After`

- **Categoria:** OWASP API4:2023 (contrato de limitação); RFC 6585 §4.
- **Onde:** `server/ai/feedback.ts:46-50` (`standardHeaders: false`, `legacyHeaders: false` → o express-rate-limit
  não escreve `Retry-After`); `server/routes/rank.ts:86` (trava de envio do placar). Por leitura, também sem o
  cabeçalho: `server/routes/anuncios.ts:243-365` (tetos do dia/mês/IP). Controle: os limitadores com
  `standardHeaders: true` mandam (`/api/me/exportar` → `Retry-After: 221`).
- **PoC:** `security/evidence/F4/rodar.sh SEC-F4-3`. Medido: feedback 31º = 429, `Retry-After` ausente; placar 2º
  envio = 429, ausente.
- **Impacto:** cliente (e integrações) não sabe quando tentar de novo; retentativa imediata em laço gasta o balde e
  o banco. Baixo.
- **Fix:** `standardHeaders: 'draft-7'` no `tetoDoFeedback`; `Retry-After` nos 429 manuais (placar: segundos até o
  fim do minuto; anúncios: até a virada do dia/mês).
- **Regressão:** teste que faz cada rota chegar ao 429 e exige `Retry-After` numérico.
- **Status:** aberto.

---

## Hipóteses que continuam abertas (sem PoC que as prove)

- **H-F4-1 · Limitadores em memória por isolate no Worker** (F0-H13). `limitadorDeLeitura` (300/min) e
  `limitadorDoPlacar` (120/min) usam o `MemoryStore` (`server/lib/limitesDeLeitura.ts:68-120`), e o Worker monta o
  app UMA vez por isolate (`worker.ts:97`). Pelo código, o teto efetivo é o declarado × nº de isolates que atendem
  a mesma conta/IP (Cloudflare distribui por colo e escala isolates sob carga). Não dá para medir localmente; medir
  no staging (F5). Os baldes do banco (`createDbRateLimitStore`) não têm esse problema.
- **H-F4-2 · Corrida no teto de convites do responsável** (`server/routes/me.ts:186`: conta e só depois insere,
  sem transação). PoC em `security/evidence/F4/HIPOTESES/H-F4-convite`: em série o 6º é 429; 30 em paralelo deram
  exatamente 5 aceitos — **não reproduzido** no PGlite, que serializa as consultas numa conexão só. Rodar com
  `TESTE_POSTGRES_URL` (Postgres real) antes de fechar.
- **H-F4-3 · Corrida na trava de um envio por minuto do placar** (`server/routes/rank.ts:85`). PoC em
  `security/evidence/F4/HIPOTESES/H-F4-placar`: 20 em paralelo = 1 gravado — **não reproduzido** no PGlite, mesma
  razão. Impacto seria só integridade do ranking.
- **H-F4-4 · Rotação de contas** (F0-H14). Os baldes caros são por usuário e o cadastro é aberto; o convidado tem
  tetos por IP pseudonimizado (`server/lib/convidado.ts`, travas 2–4), mas a conta Grátis comum não tem teto por IP.
  Quanto N contas gastam do pool gratuito depende do Auth do Supabase (captcha, limite de cadastro) — fora do local.
- **H-F4-5 · Inundação anônima de escritas** (F0-H15). `/api/flags` e `/api/metricas` gravam um UPSERT por
  requisição no balde por IP; no Worker o IP é o real (não forjável), então o custo é por IP de origem. Medir no
  staging.
- **H-F4-6 · Notificações do Asaas** a terceiros pelas assinaturas órfãs de SEC-F4-4: depende da configuração da
  conta Asaas (sandbox), não testado.

## Cobertura (o que foi olhado e deu limpo)

| verificação                                  | como                                                                           | resultado                                                                                                           |
| -------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Forja de IP no Worker                        | leitura de `server/http/ipDaBorda.ts` e `app.ts` (`trust proxy` = 1 no Worker) | apaga `X-Forwarded-For`, `X-Real-IP` e `Forwarded` do cliente e usa `CF-Connecting-IP`; sem achado                  |
| Forja de IP no Node                          | leitura + teste existente `trust-proxy-e-origem.test.ts`                       | `TRUST_PROXY` obrigatória em produção; sem proxy na frente, confiar em XFF é decisão de deploy documentada          |
| Barra final, `//`, `%xx` no caminho          | leitura do roteamento do Express 4                                             | barra final cai na mesma rota e no mesmo balde; `//` e percent-encoding não casam rota nenhuma                      |
| HEAD/OPTIONS                                 | leitura dos `skip`                                                             | HEAD conta no limitador de leitura; OPTIONS conta no `writeLimiter` e não executa handler                           |
| AAL2 com caixa variada                       | leitura de `server/lib/aal.ts:36,48`                                           | normaliza para minúsculas; sem achado                                                                               |
| Paginação (`limite`, `offset`)               | leitura de `server/validation.ts` e `rank.ts:46`                               | todos com teto no zod ou clamp; nenhum offset negativo aceito                                                       |
| Corpo por rota                               | teste existente `limites-de-corpo.test.ts`                                     | não refeito                                                                                                         |
| Falhas de auth, leitura, janela fixa, matriz | testes existentes em `tests/seguranca/`                                        | não refeitos                                                                                                        |
| Limite antes da IA                           | leitura de `app.ts:575`                                                        | `expensiveLimiter` montado antes dos routers de IA; cotas dentro do handler antes do provedor (não medido por rota) |
| Retry-After nos limitadores padrão           | PoC SEC-F4-1/3 (controle)                                                      | presente nos `rateLimit` com `standardHeaders: true` e no `limitadorDeFalhas`                                       |

## NÃO testado, e por quê

- Carga, concorrência real e multi-isolate (F5, staging).
- Login, reset de senha, cadastro e criação de convidado: são do Auth do Supabase (fora do app; SEC-F0-1 proíbe
  testar contra ele).
- Corridas em Postgres real (H-F4-2, H-F4-3): só rodam com `TESTE_POSTGRES_URL`; não havia um Postgres descartável
  configurado nesta sessão.
- STT/MT/tutor com provedor real: só com provedor falso e não exercitados por rota nesta fase.
- `/comprar` (créditos/Pix avulso): mesmo padrão de SEC-F4-4 por leitura, sem PoC.

## Correções agrupadas (changes OpenSpec sugeridas)

1. **`roteamento-sensivel-a-caixa`** — SEC-F4-1: `Router({ caseSensitive: true })` em todo router, limitadores
   específicos na própria rota, teste de pares minúsculo×MAIÚSCULO e de `caseSensitive` na pilha.
2. **`limpeza-anki-linear`** — SEC-F4-2: regex lineares em `src/core/anki/campo.ts`, teto de marcadores por campo,
   lote recusado conta no balde; testes de tempo.
3. **`checkout-idempotente`** — SEC-F4-4 (+ H-F4-6): reaproveitar/cancelar a tentativa pendente, trava por conta,
   teto de checkouts por hora, cliente Asaas único por conta; também em `/comprar`.
4. **`retry-after-em-todo-429`** — SEC-F4-3: cabeçalho em todo 429 + teste que varre as rotas.
5. **`limites-por-isolate`** (depois da medição da F5) — H-F4-1/H-F4-5: decidir se os baldes de leitura migram
   para o banco, para Durable Objects ou para o Rate Limiting da Cloudflare.
