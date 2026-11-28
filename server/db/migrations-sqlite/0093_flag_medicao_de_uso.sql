-- FLAG `medicao_de_uso` (openspec economia-de-uso): constante `FLAG_MEDICAO_DE_USO` em `src/core/planos.ts`.
-- NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`). Número 0093 (as sete flags da economia de uso em SQLite 0093 a 0099).
-- Semente idempotente (`INSERT OR IGNORE`). Aditiva: só dado. Par PG: 0054.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'medicao_de_uso'` (flag ausente é desligada).
INSERT OR IGNORE INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'medicao_de_uso',
  'Flag `medicao_de_uso` (openspec economia-de-uso, Fase 0): o app envia, uma vez por dia, só números e datas (minutos de Ao vivo do dia, aparelho sem IA local sim ou não) e o servidor soma em contagens diárias por faixa, sem guardar quem mandou; o gasto de IA passa a ser somado também por nível (rápida, nuance, polimento) e voz. Grupos com menos de 5 pessoas são suprimidos na leitura; perfil protegido entra só na contagem total. Desligada, nada é enviado nem gravado. Ligar é ato do dono, depois do parecer de privacidade.',
  0, '{}', NULL, 1794800012017, 'semente'
);
