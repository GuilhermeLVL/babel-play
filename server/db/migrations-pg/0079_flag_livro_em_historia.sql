-- FLAG `livro_em_historia` (openspec livro-em-historia): constante `FLAG_LIVRO_EM_HISTORIA` em `src/core/planos.ts`. NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Semente idempotente. Par SQLite: 0108.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'livro_em_historia'` (flag ausente é desligada).
INSERT INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'livro_em_historia',
  'Flag `livro_em_historia` (openspec livro-em-historia): o botão "Ver a história" na página do livro que tem história animada (hoje o capítulo 1 de Alice, para quem usa o app em português) e a tela cheia em episódios, com partículas, voz gravada e jogo no fim. Só cliente e arquivos estáticos: nenhuma rota, cota ou IA. Nasce DESLIGADA; desligada, a página do livro é a de hoje. Ligar é ato do dono.',
  false, '{}', NULL, 1796007401878, 'semente')
  ON CONFLICT (chave) DO NOTHING;
