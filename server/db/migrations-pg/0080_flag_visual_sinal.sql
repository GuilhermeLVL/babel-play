-- FLAG `visual_sinal` (openspec visual-sinal): constante `FLAG_VISUAL_SINAL` em `src/core/planos.ts`. NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Semente idempotente. Par SQLite: 0109.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'visual_sinal'` (flag ausente é desligada).
INSERT INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'visual_sinal',
  'Flag `visual_sinal` (openspec visual-sinal): o tema Sinal na coleção e a onda de partículas no Início e na captura, que se mexe com o volume real do som. Só desenho: nenhuma rota, cota ou IA, e a legenda não espera por ela. Nasce DESLIGADA; ligar é ato do dono.',
  false, '{}', NULL, 1796007402878, 'semente')
  ON CONFLICT (chave) DO NOTHING;
