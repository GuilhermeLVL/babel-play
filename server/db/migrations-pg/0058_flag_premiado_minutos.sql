-- FLAG `premiado_minutos` (openspec economia-de-uso): constante `FLAG_PREMIADO_MINUTOS` em `src/core/planos.ts`. NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Número 0058 (as sete flags da economia de uso em PG 0054 a 0060, renumeradas a partir da `main`). Semente idempotente. Par SQLite: 0097.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'premiado_minutos'` (flag ausente é desligada).
INSERT INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'premiado_minutos',
  'Flag `premiado_minutos` (openspec economia-de-uso, Fase 2): o anúncio premiado `minutos-20` (+20 min de Ao vivo no aparelho, até 3 por dia, sempre opcional, só adulto com idade conferida). Nasce DESLIGADA; desligada, nada muda. Ligar é ato do dono, junto com `anuncios`.',
  false, '{}', NULL, 1795616236198, 'semente')
  ON CONFLICT (chave) DO NOTHING;
