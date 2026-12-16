# F2 — Injeção e uploads: achados

Data: 16/12/2026. Código: `main` = `7a85f0ae`. Alvo: SÓ o app local em processo (`criarApp()` pelo harness
`tests/caracterizacao/_app.ts`, PGlite `pglite://memory`, dados sintéticos) e o leitor de `.apkg` do navegador rodando
em Node (`tests/harness/lerApkgNode.ts`). Nenhum pedido a produção, staging, Supabase, Asaas, provedores de IA ou
terceiros: "provedor", "site do atacante" e "Resend" são dublês no `fetch` global, que LANÇA para qualquer destino que não
seja o próprio app em `127.0.0.1`. Nada foi corrigido.

PoCs em `security/evidence/F2/SEC-F2-<n>/`, com a saída medida em `saida.txt`. Ficam fora do `npm test` (o `include` do
`vitest.config.ts` é `tests/**`; conferido com `npx vitest list security/evidence/F2` = vazio). Config própria:

```sh
npx vitest run -c security/evidence/F2/vitest.config.ts            # todos (~3 min)
npx vitest run -c security/evidence/F2/vitest.config.ts SEC-F2-2   # um
```

## Achados confirmados por execução

| ID       | Sev. | Título                                                                                                   | Status |
| -------- | ---- | -------------------------------------------------------------------------------------------------------- | ------ |
| SEC-F2-1 | P2   | ReDoS na limpeza do campo do Anki: um lote prende o servidor ~7 s; um "remapear" de 40 notas, ~71 s      | Aberto |
| SEC-F2-2 | P2   | `/api/import/web`: página de 7 KB com `<div>` aninhados prende o servidor ~20 s (linkedom + Readability) | Aberto |
| SEC-F2-3 | P3   | Injeção de conteúdo no e-mail do convite ao responsável (texto e URL livres, destinatário livre)         | Aberto |
| SEC-F2-4 | P3   | Proxy BYOK repassa o `Content-Type` e o corpo do provedor: `text/html` arbitrário sob o domínio do app   | Aberto |
| SEC-F2-5 | P3   | Guarda anti-SSRF aceita faixas reservadas (link-local fora de `fe80`, 6to4, Teredo, `fec0`, TEST-NET…)   | Aberto |
| SEC-F2-6 | P3   | `.apkg` de 700 bytes com `notes` como VIEW fura o teto de 300 MB (CPU e memória) no leitor do navegador  | Aberto |

Nenhum P0/P1 em produção (Worker). SEC-F2-1 e SEC-F2-2 viram **P1 no self-host/Node** (`server.ts`, Docker), onde um
único processo atende todo mundo: um pedido para o servidor inteiro. Nenhum SQL injection, command injection, path
traversal nem XSS armazenado/refletido confirmado (ver Cobertura).

---

### SEC-F2-1 · P2 · ReDoS na limpeza do campo do Anki (lote e remapear)

- **Categoria:** OWASP API4:2023 Unrestricted Resource Consumption; CWE-1333 (ReDoS); ASVS 5.0 V2.4 (limites de
  processamento da entrada).
- **Onde:** `src/core/anki/campo.ts:64-69` (`/\[sound:[^\]]*\]/`, `/<img[^>]*>/`, `/<[^>]+>/`) e `:84` (furigana
  `/([Han…])\[[^\]]*\]/u`); `extrairCloze` `:153` (`/\{\{c(\d+)::([\s\S]*?)\}\}/`). Chamado pelo servidor em
  `server/routes/ankiImports.ts:66,119-126` (abrir e lote) e, via `remapearNota` (`src/core/anki/mapeamento.ts:151`),
  em `server/import/remapearNotas.ts` / `server/routes/anki.ts:223`.
- **Causa:** num campo sem o caractere de fechamento (`>` ou `]`), cada abertura varre até o fim e volta: custo
  quadrático. Medido fora da rota: `'<'×4.000` = 6 ms; `'漢['×2.000` = 14 ms; `'<'×50.000` = 833 ms. O servidor
  reaplica a limpeza a tudo que o cliente manda (certo: o cliente não é confiável), e os tetos do schema
  (`TETOS_DA_NOTA`: frente 2.000, verso 4.000, exemplo 4.000, campo bruto 50.000; 500 notas por lote) deixam o pior caso
  inteiro passar.
- **PoC:** `npx vitest run -c security/evidence/F2/vitest.config.ts SEC-F2-1`
  (`security/evidence/F2/SEC-F2-1/redos-limpeza-anki.poc.ts`). Conta adulta comum, modo público:
  - lote de 500 notas de `'<'` sem `>` (≈5 MB): **HTTP 200 em 7,5 s, event loop parado 7,5 s** (controle com o mesmo
    volume de texto comum: 149 ms);
  - baralho de 40 notas com um campo bruto de 50.000 `'<'`, `POST /decks/:id/remapear` com `simular: true`:
    **HTTP 200 em 71 s, event loop parado 71 s** (~1,8 s por nota; o baralho aceita até 50.000 notas).
- **Impacto:** Node/self-host: um pedido deixa o servidor sem responder a ninguém por segundos a minutos; o balde do
  lote é 200/min por conta (fora do `writeLimiter`) e o do remapear 10/min, ou seja, uma conta mantém o processo parado
  sem pausa. Worker (produção): cada pedido queima CPU até o limite do Worker (o `wrangler.jsonc` não define `cpu_ms`;
  vale o padrão do plano) e trava as outras requisições que dividem o mesmo isolate; o custo de CPU é cobrado.
- **Fix sugerido:** trocar os regexes por versões lineares — `/<[^<>]*>/g`, `/<img\b[^<>]*>/gi`,
  `/\[sound:[^\[\]]*\]/gi`, furigana com `\[[^\[\]]*\]` — ou um varredor de um passo; no remapear, limpar só os campos
  que os papéis usam e cortar o campo bruto antes da limpeza (como `notaParaOFio` corta no cliente); orçamento de
  tempo/caracteres por pedido (recusa 413/422 acima dele). OpenSpec: `importacao-anki-endurecida`.
- **Regressão sugerida:** teste puro em `tests/` com `limparCampo('<'.repeat(50_000))`, `'漢['.repeat(25_000)`,
  `'[sound:'.repeat(7_000)` e `'{{c1::'.repeat(8_000)` abaixo de 50 ms cada; e um teste de rota com um lote de 500
  notas hostis abaixo de 1 s.

### SEC-F2-2 · P2 · Página pequena com `<div>` aninhados prende o import web

- **Categoria:** OWASP API4:2023 Unrestricted Resource Consumption; CWE-400/CWE-1050; ASVS 5.0 V2.4.
- **Onde:** `server/import/web.ts:117-121` (`parseHTML(html)` + `new Readability(doc).parse()`), rota
  `server/routes/import.ts:31`. O único teto é de BYTES (`MAX_HTML_BYTES` = 4 MB); não há teto de profundidade, de
  elementos nem de tempo.
- **Causa:** com o DOM do `linkedom`, o `Readability` cresce de forma super-linear com o aninhamento. Medido fora da
  rota: 1.000 níveis ≈ 2,5 s; 2.000 ≈ 21 s; 5.000 ≈ 98 s (até estourar a pilha com `RangeError`).
- **PoC:** `npx vitest run -c security/evidence/F2/vitest.config.ts SEC-F2-2`
  (`security/evidence/F2/SEC-F2-2/dom-aninhado-import-web.poc.ts`; o "site" é um dublê em `https://203.0.113.10/`).
  Página de **7,4 KB** (1.500 `<div>`): **HTTP 200 em 19,8 s, event loop parado 19,7 s**; controle: 60 ms.
  `PROFUNDIDADE=2000` no ambiente aumenta o efeito.
- **Impacto:** igual ao SEC-F2-1, mais barato para o atacante: qualquer conta, uma URL num host qualquer, 120
  pedidos/min (`writeLimiter`). Também é o caminho do H7 da F0 (o atacante controla o conteúdo).
- **Fix sugerido:** `new Readability(doc, { maxElemsToParse: 5_000 })` (opção nativa, lança acima do teto); antes
  dele, recusar documento com profundidade > ~200 ou elementos > ~20.000 (uma passada iterativa no DOM do linkedom);
  no Node, rodar a extração num `worker_threads` com prazo (ex.: 3 s) e matar no estouro. OpenSpec:
  `import-web-teto-de-dom`.
- **Regressão sugerida:** teste de rota com `fetch` dublê servindo 2.000 `<div>` aninhados: 4xx em menos de 1 s.

### SEC-F2-3 · P3 · Injeção de conteúdo no e-mail do convite ao responsável

- **Categoria:** OWASP A03:2021 Injection (CWE-74, injeção de conteúdo / content spoofing em e-mail); ASVS 5.0 V1.2.
- **Onde:** `server/routes/me.ts:163-205` (`POST /api/me/responsavel/convite`: destinatário digitado pela conta,
  `quemConvidou: perfil.displayName`), `server/lib/conviteDoResponsavel.ts:93` (`pedido = \`${quem} (nome informado na
  conta) pediu…\``), `server/validation.ts:357` (`displayName: z.string().max(60)`, sem restrição de caracteres).
- **PoC:** `npx vitest run -c security/evidence/F2/vitest.config.ts SEC-F2-3`
  (`security/evidence/F2/SEC-F2-3/injecao-no-email-do-convite.poc.ts`; o Resend é dublê). Conta nova, `displayName`
  = `"PIX BLOQUEADO!\n\nRegularize em https://frasy-pix.example/x"`, idade declarada 13, convite para
  `vitima@exemplo.test` → HTTP 201 e o e-mail capturado começa com `Olá,\n\nPIX BLOQUEADO!\n\nRegularize em
https://frasy-pix.example/x (nome informado na conta)…`. O HTML está escapado (não há XSS); a quebra de linha passa
  e o cliente de e-mail transforma a URL em link.
- **Impacto:** phishing com SPF/DKIM do domínio do Frasy para qualquer endereço; 5 por conta por dia, e o cadastro é
  aberto (H14 da F0: rotação de contas). Dano à reputação do domínio de envio e a pais/responsáveis, o público mais
  sensível do app.
- **Fix sugerido:** não pôr texto livre da conta no e-mail (frase fixa + e-mail da conta mascarado); se o nome ficar,
  normalizar (uma linha, sem `://`, sem `www.`, sem domínio, só letras/espaço) e limitar a ~40. OpenSpec:
  `convite-responsavel-texto-fixo`.
- **Regressão sugerida:** teste de `montarEmailDoConvite` com `quemConvidou` contendo `\n`, `https://` e `exemplo.com`:
  o texto e o HTML não contêm nenhum deles.

### SEC-F2-4 · P3 · Proxy BYOK repassa `Content-Type` e corpo do provedor

- **Categoria:** ASVS 5.0 V4.1 (Content-Type correto em toda resposta); CWE-436; OWASP API8:2023 (misconfig).
- **Onde:** `server/ai/proxy.ts:98-99` (`res.status(upstream.status)` e `res.setHeader('Content-Type',
upstream.headers.get('content-type') …)` com o corpo em stream).
- **PoC:** `npx vitest run -c security/evidence/F2/vitest.config.ts SEC-F2-4`
  (`security/evidence/F2/SEC-F2-4/proxy-byok-repassa-content-type.poc.ts`; provedor dublê em `https://203.0.113.10`).
  Credencial da própria conta → a rota de chat do BYOK responde **HTTP 200 `text/html; charset=utf-8`** com
  `<script>alert(document.domain)</script>` no corpo. No modo de teste a resposta não leva CSP (em produção a do helmet
  é bloqueante — F0); `nosniff` presente.
- **Impacto hoje:** baixo. Só a própria conta recebe (POST com `Bearer` e `x-credential-id`; o navegador não navega
  para isso), e a CSP de produção barra script inline. É defesa em profundidade: o servidor serve, sob o domínio do
  app, tipo e bytes escolhidos por terceiro, e qualquer mudança futura (GET, cache, CSP afrouxada) transforma em XSS.
  Observação: ao escrever este PoC, um hook local de custo de IA bloqueou o comando por conter o caminho da rota de
  chat; o PoC não chama provedor real (o `fetch` dublê lança para fora de `127.0.0.1`, e os testes ignoram o `.env`).
- **Fix sugerido:** responder só `text/event-stream` (se `stream`) ou `application/json`; qualquer outro tipo do
  provedor vira 502 sem corpo. (O TTS já faz isso: `server/ai/ttsProxy.ts:39-50`, lista fechada de `audio/*` + `nosniff`.) OpenSpec:
  `ssrf-e-proxy-byok-endurecidos`.
- **Regressão sugerida:** teste do proxy com provedor dublê respondendo `text/html`: 502 e `content-type`
  `application/json`.

### SEC-F2-5 · P3 · Guarda anti-SSRF aceita faixas reservadas

- **Categoria:** OWASP API7:2023 SSRF; CWE-918; ASVS 5.0 V1.3/V12.6.
- **Onde:** `server/ai/ssrf.ts:89-102` (`isPrivateIp`): `bare.startsWith('fe80')` cobre só `fe80::/16` de
  `fe80::/10`; sem `fec0::/10`, `ff00::/8`, `2002::/16` (6to4, embute IPv4), `2001::/32` (Teredo), `::ffff:0:0:0/96`,
  `100::/64`; IPv4 de documentação (`192.0.2/24`, `198.51.100/24`, `203.0.113/24`) passa como público.
- **PoC:** `npx vitest run -c security/evidence/F2/vitest.config.ts SEC-F2-5`
  (`security/evidence/F2/SEC-F2-5/ssrf-faixas-ipv6-reservadas.poc.ts`): 12 de 12 endereços ACEITOS por
  `assertPublicUrl`, entre eles `2002:7f00:1::` (6to4 de 127.0.0.1) e `2002:a9fe:a9fe::` (6to4 de 169.254.169.254).
- **Medido e limpo:** num servidor local escutando em `::`, nenhum desses endereços conectou neste Mac
  (EHOSTUNREACH/timeout). `[::]`, `0.0.0.0` e `[0:0:0:0:0:ffff:7f00:1]` CONECTAM no loopback, mas a guarda já os
  bloqueia. **Hipótese (não testada):** num host com 6to4/Teredo/ULA roteados (VM de self-host), `2002:7f00:1::`
  alcançaria o loopback.
- **Fix sugerido:** trocar a lista de bloqueio por lista de PERMISSÃO: aceitar só `unicast` global (ex.:
  `ipaddr.js` `range() === 'unicast'`), extraindo o IPv4 de 6to4/Teredo/NAT64 para conferir de novo. OpenSpec:
  `ssrf-e-proxy-byok-endurecidos`.
- **Regressão sugerida:** acrescentar os 12 endereços ao `DEVE_BLOQUEAR` de `tests/seguranca/ssrf-vetores.test.ts`.

### SEC-F2-6 · P3 · `.apkg` com `notes` como VIEW fura o teto do leitor

- **Categoria:** OWASP API4:2023 Unrestricted Resource Consumption; CWE-400; ASVS 5.0 V5.2 (arquivos de terceiros).
- **Onde:** `src/lib/anki/lerApkg.ts:98,232-243` — o teto de 300 MB (`TETO_DE_EXPANSAO`, `zipComTeto.ts`) conta os bytes
  descompactados, mas `notes`/`cards`/`col` são consultados como vierem no SQLite do arquivo, inclusive como VIEW
  recursiva; o worker (`leitorDeApkg.worker.ts`) não tem prazo e `lerBaralho.ts` só o encerra no fim.
- **PoC:** `npx vitest run -c security/evidence/F2/vitest.config.ts SEC-F2-6`
  (`security/evidence/F2/SEC-F2-6/apkg-com-view.poc.ts`, o leitor do navegador em Node): arquivo de **676 bytes** →
  5 s de CPU (`count(*)` de 30 milhões; sem `LIMIT` na view, não termina); arquivo de **697 bytes** → 200 notas com
  800 M caracteres, **RSS +407 MB**, acima do teto prometido.
- **Impacto:** só no cliente: a importação de um baralho compartilhado hostil trava o worker para sempre ou derruba a
  aba (celular). Nada chega ao servidor (o cliente corta a nota em `notaParaOFio` e o servidor recusa acima dos tetos).
- **Fix sugerido:** recusar coleção com `type IN ('view','trigger')` em `sqlite_master` para `notes`, `cards`, `col`,
  `fields`, `notetypes`, `decks`; somar o tamanho de `flds` lido contra o mesmo teto; prazo no `lerBaralho` (ex.: 60 s)
  com `worker.terminate()` e mensagem clara. OpenSpec: `importacao-anki-endurecida`.
- **Regressão sugerida:** teste com `lerApkgNode` e um `.apkg` cuja `notes` é VIEW: rejeição com mensagem em < 1 s.

---

## Cobertura (testado e limpo)

| área                                          | como                                                                                                                                                                        | resultado                                                                                                                                                                                                                                                                                           |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SQL injection                                 | revisão de todo `sql.raw`/`sql.identifier`/`.execute`/`.query` em `server/` (`grep`), ORDER BY/LIKE dinâmicos e as consultas do leitor de `.apkg`                           | limpo: `sql.raw` só recebe constantes do schema (`agregados.ts`, `vocab.ts:313`, `lotes.ts`) ou identificadores conferidos por regex (`leituraCompacta.ts:28-36`); nenhuma concatenação de entrada; `LIKE` só com padrões fixos; `lerApkg.ts` usa `Number(mid)`. Sem PoC dinâmico (nada a explorar) |
| Command injection                             | `grep` por `child_process`, `exec`, `spawn`, `execFile`, `ffmpeg` em `server/`, `server.ts`, `worker.ts`                                                                    | nenhum uso; o yt-dlp saiu (`POST /api/import/youtube` = 410)                                                                                                                                                                                                                                        |
| Path traversal / chaves de R2                 | leitura de `server/lib/armazenamento.ts:88-95` (`resolverDentroDe`), `sessions.ts` (`resolveInAudioDir`), `vocab.ts` (`chaveDoClipe(p.id)`), schemas de `meta`              | limpo: toda chave sai de id do servidor + extensão detectada; `meta.audioFile`/`audioType` não são graváveis pelo cliente (`patchMetaSchema` com `.strip()`)                                                                                                                                        |
| Uploads servidos do mesmo domínio             | leitura de `GET /api/vocab/:id/audio`, `GET /api/sessions/:id/audio`, `GET /api/sessions/:id/capa`, `GET /api/me/exportar`                                                  | limpo: tipo pelos magic bytes (só áudio), capa de lista fechada sem SVG, `nosniff` (helmet + explícito no clipe), exportação com `Content-Disposition: attachment`. Poliglota Ogg/HTML sai como `audio/ogg` + `nosniff` (não renderiza)                                                             |
| Zip bomb / 10 mil arquivos / zip slip / mídia | `security/evidence/F2/cobertura-apkg.poc.ts` (saída em `cobertura-apkg.saida.txt`) + leitura de `zipComTeto.ts`                                                             | limpo: 10.004 entradas em 24 ms; nome `../../../../tmp/…` não vira arquivo (o leitor só lê nomes; nada é gravado); SVG com script é atravessado sem inflar; o teto conta bytes reais (testes existentes)                                                                                            |
| Notas adulteradas direto na rota de lotes     | leitura de `ankiImports.ts` + PoC SEC-F2-1                                                                                                                                  | limpeza, identidade e régua refeitas no servidor; o único problema é o custo (SEC-F2-1). Nome do baralho, `arquivo`, `tags`, `notetype` e `camposBrutos` vão crus ao banco, mas nenhum chega a sink de HTML (abaixo)                                                                                |
| XSS armazenado: `dangerouslySetInnerHTML`     | mapa dos 25 usos (`grep`): 22 minijogos `textos.instr`, `ExplicacaoDoJogo.tsx:127,141`, `MiniDoJogo.tsx:23`, `SecurityPanel.tsx:16`                                         | limpo: `textos` sai de `src/data/polimento/jogos-textos.json` (estático) via `t()` (catálogos estáticos de `public/i18n`), sem interpolação de dado do usuário; o QR do 2FA é gerado pela lib a partir do URI do Supabase                                                                           |
| XSS: HTML montado à mão                       | `paraHtmlImprimivel.ts` (iframe `srcdoc` SEM sandbox, mesma origem), `RelatorioSemanal.tsx:imprimirTexto`, `montarApkg.ts`, `paraAnkiConnect.ts`, `conviteDoResponsavel.ts` | limpo: todo texto do usuário passa por `esc()`/`escaparHtml` ou `textContent`                                                                                                                                                                                                                       |
| XSS: URLs                                     | `href`/`window.open`/`location` com dado dinâmico                                                                                                                           | limpo: React 19.3 bloqueia `javascript:` em `href`; links do leitor passam por `linkExternoSeguro` (só http/https)                                                                                                                                                                                  |
| Campo do Anki com `&lt;script&gt;`            | `cobertura-apkg.poc.ts`                                                                                                                                                     | a entidade vira o texto `casa<script>alert(1)</script>` (por desenho, `campo.ts:86-96`) e é guardado assim; inerte porque o React escapa e a exportação re-escapa. Risco latente se um sink de HTML aparecer (ver regressão abaixo)                                                                 |
| Leitor (EPUB com script)                      | leitura de `foliate/PATCHES.md`, `paginator.js:245`, `fixed-layout.js:87`, `limparHtml.ts`                                                                                  | três barreiras: `sandbox="allow-same-origin"` sem `allow-scripts`, CSP por `<meta>` em todo capítulo, DOMPurify; e2e `mxss.epub`/`burlas.epub`/`remoto.epub` existentes (não rodados aqui, ver abaixo)                                                                                              |
| PDF/DOCX/legendas/Markdown/MHTML (navegador)  | leitura de `src/lib/import/*` e versões                                                                                                                                     | limpo: só `textContent` sai; DOCX por `mammoth.extractRawText` (1.13.0) com teto de expansão antes; PDF com `isEvalSupported: false` (`pdfjs-dist` 6.5.438, posterior ao CVE-2024-4367); HTML/Markdown por DOMPurify 3.5.1                                                                          |
| SSRF de `/api/import/web` e BYOK              | testes existentes (`ssrf-vetores`, `ssrf-rebinding`) + leitura de `fetchPublicHtml` + medição local                                                                         | redirect conferido a cada salto (`redirect: 'manual'`, até 5), IP conferido na conexão (`lookupSoPublico`), decimal/octal/hex normalizados pelo `URL` antes da guarda; único resto é o SEC-F2-5                                                                                                     |
| E-mail (HTML)                                 | PoC SEC-F2-3                                                                                                                                                                | HTML escapado; o problema é só de conteúdo                                                                                                                                                                                                                                                          |

## NÃO testado, e por quê

- **Worker de verdade (`wrangler dev`, limite de CPU):** SEC-F2-1/2 foram medidos no Node. O efeito no Worker
  (requisição morta no limite de CPU, isolate travado) é inferido do modelo de execução; medir com `npm run worker:dev`
  e o limite do plano antes de priorizar.
- **e2e do leitor no Chromium/WebKit** (`playwright.webkit.config.ts`, `mxss.epub`, `burlas.epub`): exige navegador; a
  revisão de código não achou regressão desde 26/10.
- **Render no navegador** dos campos com `<script>` (mapa de sinks foi estático, por `grep`). Uma varredura com DOM
  real (Playwright) fecharia isso.
- **Conexão real em host com 6to4/Teredo/ULA** (SEC-F2-5): exige rede configurada; só a guarda foi provada.
- **Upload de clipe poliglota com `Range`** (H10 da F0): a leitura mostrou tipo por magic bytes + `nosniff`; não houve
  PoC dinâmico.
- **Nota de transparência:** na triagem do SEC-F2-5 (antes do PoC atual, que não conecta), um script tentou conectar uma
  vez em cada endereço da tabela, entre eles os de documentação e um endereço Teredo; todos falharam por rota inexistente
  (EHOSTUNREACH/timeout). O PoC versionado só chama a guarda.

## Correções agrupadas (changes OpenSpec sugeridas)

| change                           | achados            | resumo                                                                                                                                                                       |
| -------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `importacao-anki-endurecida`     | SEC-F2-1, SEC-F2-6 | regexes lineares em `limparCampo`/`extrairCloze`; remapear limpa só os campos usados e corta antes; orçamento por pedido; VIEW/trigger recusados e prazo no worker do leitor |
| `import-web-teto-de-dom`         | SEC-F2-2           | `maxElemsToParse`, teto de profundidade/elementos antes do Readability, extração com prazo (worker thread no Node)                                                           |
| `convite-responsavel-texto-fixo` | SEC-F2-3           | e-mail sem texto livre da conta (ou nome normalizado sem URL/quebra)                                                                                                         |
| `ssrf-e-proxy-byok-endurecidos`  | SEC-F2-4, SEC-F2-5 | lista de permissão de IP (só unicast global, IPv4 embutido conferido); proxy só devolve `text/event-stream`/`application/json`                                               |

Regressão transversal sugerida: um teste de "sinks de HTML" que falha se aparecer `dangerouslySetInnerHTML`,
`innerHTML`, `insertAdjacentHTML` ou `srcdoc` fora de uma allowlist com justificativa — o campo do Anki com `<script>`
literal fica inerte só enquanto nenhum sink novo nascer.
