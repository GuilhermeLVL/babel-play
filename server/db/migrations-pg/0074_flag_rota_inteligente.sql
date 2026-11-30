-- FLAG `rota_inteligente` (openspec rota-inteligente-valendo 1.1): constante `FLAG_ROTA_INTELIGENTE` em `src/core/planos.ts`. NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Número 0074 (renumerada na integração). Semente idempotente. Par SQLite: 0103.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'rota_inteligente'` (flag ausente é desligada).
INSERT INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'rota_inteligente',
  'Flag `rota_inteligente` (openspec rota-inteligente-valendo 1.1): a política de rota (`src/core/rota/politicaDeRota.ts`) passa a DECIDIR a transcrição, a tradução e o selo, em vez de só rodar em sombra. Só cliente. Nasce DESLIGADA; desligada, a rota é a de hoje (zero divergência). Perfil protegido e privado seguem só no aparelho em qualquer estado. Ligar por percentual é ato do dono; reverter é desligar a flag.',
  false, '{}', NULL, 1795917614418, 'semente')
  ON CONFLICT (chave) DO NOTHING;
