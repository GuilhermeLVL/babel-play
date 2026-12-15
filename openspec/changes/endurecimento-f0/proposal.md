## Why

A F0 da auditoria de segurança (reconhecimento passivo, `security/F0-findings.md` no PR da branch
`security/f0-recon`) abriu três achados P3 que o dono aprovou corrigir juntos. Nenhum é exposição explorável
hoje; os três são lacunas de regressão, de inventário ou de higiene que encarecem o próximo erro.

- **SEC-F0-2** — a matriz rota × guarda (`tests/seguranca/_matriz.ts`) descia um nível de router só. As rotas
  de um router montado dentro de outro (`billingRouter.use('/uso-creditos', …)`, `ankiRouter.use(ankiImportsRouter)`,
  `ankiRouter.use(ankiPerfisRouter)`, `meRouter.use(minutosAoVivoRouter)`) ficavam fora do portão "toda escrita
  tem limitador" e do gerador de casos de `idor.test.ts`, entre elas `POST /api/billing/uso-creditos/comprar`,
  `…/estornar` e `POST /api/anki/imports/:id/notas`.
- **SEC-F0-3** — o `/api/health` público dizia o motor do banco (`"banco":"postgres"`) e, com o cabeçalho
  `x-babel-versao`, o commit exato no ar.
- **SEC-F0-5** — não havia `/.well-known/security.txt` (RFC 9116): quem achasse uma falha não tinha canal
  publicado para avisar.

## What Changes

- **SEC-F0-2:** `lerMatriz` desce em routers aninhados em qualquer profundidade, somando o prefixo de cada
  camada. A posição (pública/privada, limitadores alcançados) continua sendo a da camada de topo do app.
  `matriz-de-rotas.test.ts` ganha um caso que exige as rotas aninhadas na matriz, e `idor.test.ts` ganha a
  semeadura das quatro rotas com parâmetro que passaram a aparecer.
- **SEC-F0-3:** o campo `banco` sai do `/api/health` público e passa a sair em `GET /api/ops/saude` (atrás do
  `OPS_SAUDE_TOKEN`). A fumaça do Worker confere `db: 'up'` (no Worker sem disco, banco de pé é o Postgres da
  `DATABASE_URL`); o snapshot de caracterização do health e o contrato de `prontidao.test.ts` perdem a chave.
- **SEC-F0-5:** o build do site público (`scripts/site/gerar.ts`) gera `.well-known/security.txt` com `Contact`
  (o `contato@frasy.com.br`, que o site, o rodapé e `public/privacidade.html` já publicam), `Expires` a 364 dias
  do build (cada deploy renova), `Preferred-Languages: pt, en` e `Canonical`. O Worker o serve pelo `ASSETS`
  (o `wrangler` sobe pasta com ponto; só `.assetsignore`, `_headers` e `_redirects` ficam de fora) e o
  self-host, pelo `express.static` (que só recusa ARQUIVO com ponto no nome, não pasta).

## Decisões e riscos aceitos

- **`versao` fica no `/api/health`, e o cabeçalho `x-babel-versao` também fica (diferente da proposta inicial de
  removê-lo).** O deploy (`deploy-worker.yml`) e o staging automático conferem o sha no `versao` do health, então
  ele não sai; e o cabeçalho carrega exatamente o mesmo valor. Tirar só o cabeçalho não reduz a exposição em
  nada (o sha continua a um `curl` do health) e quebraria o aviso de "nova versão disponível" do app: o
  `apiFetch` (`src/data/funil.ts`) compara o `x-babel-versao` de cada resposta com a versão do bundle
  (`src/lib/versao.ts`); sem o cabeçalho, uma aba aberta antes de um deploy nunca mais é avisada. Trocar o valor
  por só o semver também mata o aviso (`mesmaVersao` trata "sem sha de um lado" como igual, e todo deploy é
  `0.1.0+<sha>`). **Risco aceito:** o sha curto de um repositório privado não é segredo; quem o lê não tem o
  histórico para escolher um bug ainda não corrigido. Se o repositório ficar público, reabrir: a saída é trocar
  o sha por um identificador opaco do build (no health, no cabeçalho e no bundle) e ajustar o deploy.
- **HSTS `preload` NÃO entra aqui (pendência do dono).** É decisão difícil de desfazer (sair da lista de preload
  dos navegadores leva meses) e vale para TODOS os subdomínios de `frasy.com.br`, inclusive `ads.frasy.com.br`.
  Pré-requisitos antes de submeter em hstspreload.org: (1) `max-age` ≥ 31536000 (hoje já é); (2) `includeSubDomains`
  (hoje já é); (3) a diretiva `preload` no cabeçalho; (4) TODO subdomínio, presente e futuro, servindo HTTPS válido
  (conferir o DNS inteiro, inclusive registros de e-mail e de anúncio); (5) o redirecionamento de HTTP para HTTPS no
  domínio raiz. Nada disso foi alterado.
- **Sem `Policy:` no `security.txt`:** o projeto não tem página de política de divulgação. Quando houver, entra
  como `Policy: <url>`.

## Nao-escopo

Os outros achados da F0 (SEC-F0-1 staging com o Auth da produção, SEC-F0-4 dependências), o `security/F0-findings.md`
(está no PR da F0; os IDs são citados aqui e no PR) e qualquer mudança de rota além das acima.

## Impact

- `tests/seguranca/_matriz.ts`, `tests/seguranca/matriz-de-rotas.test.ts`, `tests/seguranca/idor.test.ts`.
- `server/routes/health.ts`, `server/routes/ops.ts`, `scripts/worker/fumaca.mjs`, `scripts/producao/conferencia.mjs`,
  `tests/integration/health-banco.test.ts`, `tests/integration/prontidao.test.ts`, `tests/conferir-producao.test.ts`,
  `tests/caracterizacao/__snapshots__/health.get.json`, `docs/deploy.md`.
- `scripts/site/gerar.ts`, `tests/site-publico.test.ts`, `tests/worker/site-publico.test.ts`,
  `tests/integration/cache-da-spa.test.ts`.
