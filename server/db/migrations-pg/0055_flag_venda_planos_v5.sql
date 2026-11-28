-- FLAG `venda_planos_v5` (openspec economia-de-uso): constante `FLAG_VENDA_PLANOS_V5` em `src/core/planos.ts`. NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Número 0055 (as sete flags da economia de uso em PG 0054 a 0060, renumeradas a partir da `main`). Semente idempotente. Par SQLite: 0094.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'venda_planos_v5'` (flag ausente é desligada).
INSERT INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'venda_planos_v5',
  'Flag `venda_planos_v5` (openspec economia-de-uso, Fase 1): abre a venda dos planos v5 (Essencial R$ 11,90, Plus R$ 19,90, Família R$ 29,90, só mensal) e encerra a v3 e a v4, com garantia de legado para quem já assina. Nasce DESLIGADA e nenhum plano a lê ainda: desligada, nada muda. Ligar é ato do dono, depois do pedido jurídico.',
  false, '{}', NULL, 1795616233198, 'semente')
  ON CONFLICT (chave) DO NOTHING;
