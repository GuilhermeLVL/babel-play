-- FLAG `venda_planos_v5` (openspec economia-de-uso): constante `FLAG_VENDA_PLANOS_V5` em `src/core/planos.ts`.
-- NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`). Número 0094 (as sete flags da economia de uso em SQLite 0093 a 0099).
-- Semente idempotente (`INSERT OR IGNORE`). Aditiva: só dado. Par PG: 0055.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'venda_planos_v5'` (flag ausente é desligada).
INSERT OR IGNORE INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'venda_planos_v5',
  'Flag `venda_planos_v5` (openspec economia-de-uso, Fase 1): abre a venda dos planos v5 (Essencial R$ 11,90, Plus R$ 19,90, Família R$ 29,90, só mensal) e encerra a v3 e a v4, com garantia de legado para quem já assina. Nasce DESLIGADA e nenhum plano a lê ainda: desligada, nada muda. Ligar é ato do dono, depois do pedido jurídico.',
  0, '{}', NULL, 1794800013017, 'semente'
);
