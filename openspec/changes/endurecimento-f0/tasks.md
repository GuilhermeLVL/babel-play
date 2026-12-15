> IDs da F0 da auditoria de segurança (`security/F0-findings.md`, PR da branch `security/f0-recon`). Cada item tem
> um teste de regressão que falha antes da mudança e passa depois.

## 1. SEC-F0-2: matriz rota × guarda recursiva

- [x] 1.1 `lerMatriz` desce em routers aninhados em qualquer profundidade, com o caminho completo (`tests/seguranca/_matriz.ts`).
- [x] 1.2 Regressão: `matriz-de-rotas.test.ts` › "enxerga rotas de routers aninhados" exige `POST /api/billing/uso-creditos/comprar`,
      `…/estornar`, `POST /api/anki/imports/:id/notas`, `PUT /api/anki/perfis/:hash` e `POST /api/me/ganhos-de-minutos`, privadas.
      Verificado: falha com o `_matriz.ts` antigo, passa com o novo.
- [x] 1.3 `idor.test.ts`: semeadura das 4 rotas com parâmetro que entraram (imports `notas`/`fechar`, perfis `PUT`/`DELETE`); os perfis
      registrados em `STATUS_FORA_DO_PADRAO` (chave por conta, B mexe só no dele).
- [x] 1.4 Portões de escrita e leitura com limitador: verdes com as rotas novas (nenhuma falha real encontrada).

## 2. SEC-F0-3: infraestrutura fora da resposta pública

- [x] 2.1 `banco` sai do `/api/health` e entra no `/api/ops/saude` (token).
- [x] 2.2 Regressão: `tests/integration/health-banco.test.ts` (health sem `banco` e sem nome de motor; `versao` presente; ops/saude com token
      devolve `banco`). Verificado: 3 falhas com o código antigo, verde com o novo.
- [x] 2.3 Consumidores ajustados: snapshot `health.get.json`, `prontidao.test.ts`, `scripts/worker/fumaca.mjs`, `scripts/producao/conferencia.mjs`,
      `tests/conferir-producao.test.ts`, `docs/deploy.md`.
- [x] 2.4 `x-babel-versao` e `versao` ficam (risco aceito, ver proposal).

## 3. SEC-F0-5: security.txt

- [x] 3.1 `scripts/site/gerar.ts` gera `.well-known/security.txt` (Contact, Expires < 1 ano, Preferred-Languages, Canonical).
- [x] 3.2 Regressão: `tests/site-publico.test.ts` › "security.txt (RFC 9116)". Verificado: falha com o gerador antigo, passa com o novo.
- [x] 3.3 Servir: `tests/worker/site-publico.test.ts` (Worker → ASSETS) e `tests/integration/cache-da-spa.test.ts` (self-host, texto e não o `index.html`).
- [ ] 3.4 **[D]** HSTS `preload`: decisão do dono, com os pré-requisitos listados no proposal. Nada alterado.
