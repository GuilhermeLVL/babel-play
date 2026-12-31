-- FLAG `tradutor_multilingue` (openspec tradutor-multilingue): constante `FLAG_TRADUTOR_MULTILINGUE` em `src/core/planos.ts`. NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Semente idempotente. Par SQLite: 0111.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'tradutor_multilingue'` (flag ausente é desligada).
INSERT INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'tradutor_multilingue',
  'O tradutor multilíngue no aparelho (openspec tradutor-multilingue): um modelo de 73 MB (versorMT-EU10) no lugar de um opus-mt por direção, sem passar pelo inglês, nos pares do português com en, es, fr, de e it (o pt→en segue no Bergamot). Só no aparelho: nenhuma rota, cota ou IA de nuvem. Se não abrir, o opus-mt assume. Nasce DESLIGADA; ligar é ato do dono, com a licença do modelo aceita.',
  false, '{}', NULL, 1796007404878, 'semente')
  ON CONFLICT (chave) DO NOTHING;
