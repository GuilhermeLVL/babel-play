-- FLAG `rota_inteligente` (openspec rota-inteligente-valendo 1.1): NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Número 0121 (faixa reservada 0121 a 0122 da frente rota; o integrador renumera). Semente idempotente (`INSERT OR IGNORE`). Aditiva: só dado.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'rota_inteligente'` (flag ausente é desligada).
INSERT OR IGNORE INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'rota_inteligente',
  'Flag `rota_inteligente` (openspec rota-inteligente-valendo 1.1): a política de rota (`src/core/rota/politicaDeRota.ts`) passa a DECIDIR a transcrição, a tradução e o selo, em vez de só rodar em sombra. Só cliente. Nasce DESLIGADA; desligada, a rota é a de hoje (zero divergência). Perfil protegido e privado seguem só no aparelho em qualquer estado. Ligar por percentual é ato do dono; reverter é desligar a flag.',
  0, '{}', NULL, 1794800022017, 'semente'
);
