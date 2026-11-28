-- FLAG `ganhos_por_estudo` (openspec economia-de-uso): constante `FLAG_GANHOS_POR_ESTUDO` em `src/core/planos.ts`. NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Número 0057 (as sete flags da economia de uso em PG 0054 a 0060, renumeradas a partir da `main`). Semente idempotente. Par SQLite: 0096.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'ganhos_por_estudo'` (flag ausente é desligada).
INSERT INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'ganhos_por_estudo',
  'Flag `ganhos_por_estudo` (openspec economia-de-uso, Fase 1): minutos de Ao vivo ganhos por RESULTADO de estudo (meta do dia, rodada com 80%, 20 revisões certas), conferidos no servidor, com teto de 60 min por dia; no perfil protegido o resultado rende Seeds. Nada por tempo de uso. Nasce DESLIGADA; desligada, nada muda. Ligar é ato do dono.',
  false, '{}', NULL, 1795616235198, 'semente')
  ON CONFLICT (chave) DO NOTHING;
