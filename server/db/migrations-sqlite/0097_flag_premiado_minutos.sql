-- FLAG `premiado_minutos` (openspec economia-de-uso): constante `FLAG_PREMIADO_MINUTOS` em `src/core/planos.ts`.
-- NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`). Número 0097 (as sete flags da economia de uso em SQLite 0093 a 0099).
-- Semente idempotente (`INSERT OR IGNORE`). Aditiva: só dado. Par PG: 0058.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'premiado_minutos'` (flag ausente é desligada).
INSERT OR IGNORE INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'premiado_minutos',
  'Flag `premiado_minutos` (openspec economia-de-uso, Fase 2): o anúncio premiado `minutos-20` (+20 min de Ao vivo no aparelho, até 3 por dia, sempre opcional, só adulto com idade conferida). Nasce DESLIGADA; desligada, nada muda. Ligar é ato do dono, junto com `anuncios`.',
  0, '{}', NULL, 1794800016017, 'semente'
);
