-- FLAG `ganhos_por_estudo` (openspec economia-de-uso): constante `FLAG_GANHOS_POR_ESTUDO` em `src/core/planos.ts`.
-- NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`). Número 0096 (as sete flags da economia de uso em SQLite 0093 a 0099).
-- Semente idempotente (`INSERT OR IGNORE`). Aditiva: só dado. Par PG: 0057.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'ganhos_por_estudo'` (flag ausente é desligada).
INSERT OR IGNORE INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'ganhos_por_estudo',
  'Flag `ganhos_por_estudo` (openspec economia-de-uso, Fase 1): minutos de Ao vivo ganhos por RESULTADO de estudo (meta do dia, rodada com 80%, 20 revisões certas), conferidos no servidor, com teto de 60 min por dia; no perfil protegido o resultado rende Seeds. Nada por tempo de uso. Nasce DESLIGADA; desligada, nada muda. Ligar é ato do dono.',
  0, '{}', NULL, 1794800015017, 'semente'
);
