-- FLAG `jogos_do_aluno_v2` (openspec modelo-do-aluno-e-dados 3.4 e 3.6): constante `FLAG_JOGOS_DO_ALUNO_V2` em `src/core/planos.ts`. NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Número 0089 (faixa reservada 0089 a 0091 da frente estudo). Semente idempotente. Par SQLite: 0119.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'jogos_do_aluno_v2'` (flag ausente é desligada).
INSERT INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'jogos_do_aluno_v2',
  'Flag `jogos_do_aluno_v2` (openspec modelo-do-aluno-e-dados 3.4 e 3.6, decisões D.1 e D.2 assumidas em 29/11/2026): nos jogos, só a recordação sem alternativas (Termo) manda nota ao agendador (reconhecer não mexe na agenda), com um efeito por palavra por dia; e a dificuldade automática passa a mirar 85% de acerto (faixa de 80 a 90%). Só cliente. Nasce DESLIGADA; desligada, os jogos são os de hoje. Ligar é ato do dono.',
  false, '{}', NULL, 1795917610418, 'semente')
  ON CONFLICT (chave) DO NOTHING;
