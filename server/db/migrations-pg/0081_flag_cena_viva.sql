-- FLAG `cena_viva` (openspec cena-viva-por-tema): constante `FLAG_CENA_VIVA` em `src/core/planos.ts`. NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Semente idempotente. Par SQLite: 0110.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'cena_viva'` (flag ausente é desligada).
INSERT INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'cena_viva',
  'Flag `cena_viva` (openspec cena-viva-por-tema): cada tema do Sinal com o lugar dele feito de bolinhas, que reage ao som, no lugar da onda, dos objetos genéricos e do cenário parado. Só desenho: nenhuma rota, cota ou IA. Só vale com `visual_sinal`. Nasce DESLIGADA; ligar é ato do dono.',
  false, '{}', NULL, 1796007403878, 'semente')
  ON CONFLICT (chave) DO NOTHING;
