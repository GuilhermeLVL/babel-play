-- FLAG `legenda_flutuante_v2` (openspec legenda-flutuante-v2): constante `FLAG_LEGENDA_FLUTUANTE_V2` em `src/core/planos.ts`. NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`).
-- Número 0068 (próximo livre na `main`; reconferido antes do push). Semente idempotente. Par SQLite: 0100.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'legenda_flutuante_v2'` (flag ausente é desligada).
INSERT INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'legenda_flutuante_v2',
  'Flag `legenda_flutuante_v2` (openspec legenda-flutuante-v2, direção C "Modo estudo", decisão do dono de 28/11/2026): a legenda flutuante vira a lista rolável das falas (original e tradução), com as palavras marcadas pela força, "N novas" ao rolar para cima e as palavras desta sessão; o mesmo desenho na Document PiP e dentro do app (celular, tablet estreito, Quest e navegador sem PiP). Só cliente: nada novo vai ao servidor. Nasce DESLIGADA; desligada, a janela é a de hoje. Ligar é ato do dono.',
  false, '{}', NULL, 1795902073225, 'semente')
  ON CONFLICT (chave) DO NOTHING;
