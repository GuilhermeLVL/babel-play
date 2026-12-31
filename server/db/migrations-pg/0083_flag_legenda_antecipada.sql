-- FLAG `legenda_antecipada` (openspec legenda-antecipada): constante `FLAG_LEGENDA_ANTECIPADA` em `src/core/planos.ts`. NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Semente idempotente. Par SQLite: 0112.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'legenda_antecipada'` (flag ausente é desligada).
INSERT INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'legenda_antecipada',
  'A legenda não espera o silêncio fechar a fala (openspec legenda-antecipada): o texto do fim da fala vai à tela assim que o decode acaba, já traduzido no aparelho, e o final o confirma; o texto durante a fala cresce mais vezes onde o decode medido é rápido. A segmentação e o texto final não mudam. Só no aparelho: nenhum pedido a mais à nuvem. Nasce DESLIGADA; ligar é ato do dono.',
  false, '{}', NULL, 1796007405878, 'semente')
  ON CONFLICT (chave) DO NOTHING;
