-- FLAG `interprete_ao_vivo`: constante em `src/core/planos.ts`. NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Número 0094 (faixa reservada da frente intérprete; o integrador renumera). Semente idempotente. Par SQLite: 0124.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'interprete_ao_vivo'` (flag ausente é desligada).
INSERT INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'interprete_ao_vivo',
  'Flag `interprete_ao_vivo` (openspec interprete-ao-vivo, decisão do dono de 02/10/2026): nível "Ao vivo" do intérprete (fala para fala simultânea) atrás da interface `ProvedorAoVivo`, com queda para a cascata e teto de minutos. Sem provedor real nem chave: só o modo ensaio gratuito. Nasce DESLIGADA; ligar depende do spike de medição e do custo (referência US$ 0,12 por hora), é ato do dono.',
  false, '{}', NULL, 1795917621418, 'semente')
  ON CONFLICT (chave) DO NOTHING;
