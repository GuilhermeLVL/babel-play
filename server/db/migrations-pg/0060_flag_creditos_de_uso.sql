-- FLAG `creditos_de_uso` (openspec economia-de-uso): constante `FLAG_CREDITOS_DE_USO` em `src/core/planos.ts`. NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Número 0060 (as sete flags da economia de uso em PG 0054 a 0060, renumeradas a partir da `main`). Semente idempotente. Par SQLite: 0099.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'creditos_de_uso'` (flag ausente é desligada).
INSERT INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'creditos_de_uso',
  'Flag `creditos_de_uso` (openspec economia-de-uso, Fase 3): os pacotes de créditos de uso (R$ 6,90 = 60, R$ 14,90 = 150, R$ 29,90 = 330) por Pix de taxa percentual, a mesada de 60 do Plus e o estorno do não usado em 7 dias. Só adulto compra. Nasce DESLIGADA; desligada, nada muda. Ligar é ato do dono, depois do parecer jurídico.',
  false, '{}', NULL, 1795616238198, 'semente')
  ON CONFLICT (chave) DO NOTHING;
