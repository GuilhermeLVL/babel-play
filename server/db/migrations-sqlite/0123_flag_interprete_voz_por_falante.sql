-- FLAG `interprete_voz_por_falante`: constante em `src/core/planos.ts`. NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Número 0123 (faixa reservada da frente intérprete; o integrador renumera). Semente idempotente. Par PG: 0093.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'interprete_voz_por_falante'` (flag ausente é desligada).
INSERT OR IGNORE INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'interprete_voz_por_falante',
  'Flag `interprete_voz_por_falante` (openspec interprete-vozes-por-falante, decisão do dono de 02/10/2026 e decisões assumidas de 29/11/2026): catálogo de vozes por idioma e gênero (`GET /api/ai/vozes`), escolha de voz por falante no modo intérprete e voz parecida estimada no aparelho (só dica, sem clonar). Nasce DESLIGADA; desligada, o intérprete lê com a voz de sempre. Vozes selecionáveis exigem Qwen3-TTS ou Chirp 3 HD (20 a 30 vezes o custo do Chatterbox): ligar depende de custo, é ato do dono.',
  0, '{}', NULL, 1794800030017, 'semente');
