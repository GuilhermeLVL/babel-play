-- FLAG `minutos_ao_vivo` (openspec economia-de-uso): constante `FLAG_MINUTOS_AO_VIVO` em `src/core/planos.ts`.
-- NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`). Número 0095 (as sete flags da economia de uso em SQLite 0093 a 0099).
-- Semente idempotente (`INSERT OR IGNORE`). Aditiva: só dado. Par PG: 0056.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'minutos_ao_vivo'` (flag ausente é desligada).
INSERT OR IGNORE INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'minutos_ao_vivo',
  'Flag `minutos_ao_vivo` (openspec economia-de-uso, Fase 1): teto diário de 180 min de Ao vivo no aparelho no Grátis, renovado à meia-noite do fuso gravado, com o modo leve depois do teto (a legenda continua; a tradução vem ao tocar). Nasce DESLIGADA; desligada, o Ao vivo é o de hoje. Ligar é ato do dono.',
  0, '{}', NULL, 1794800014017, 'semente'
);
