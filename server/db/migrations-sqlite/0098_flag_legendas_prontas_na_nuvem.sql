-- FLAG `legendas_prontas_na_nuvem` (openspec economia-de-uso): constante `FLAG_LEGENDAS_PRONTAS_NA_NUVEM` em `src/core/planos.ts`.
-- NASCE DESLIGADA, SEM REGRA DE PLANO (`regras = '{}'`). Número 0098 (as sete flags da economia de uso em SQLite 0093 a 0099).
-- Semente idempotente (`INSERT OR IGNORE`). Aditiva: só dado. Par PG: 0059.
-- REVERSÃO: `DELETE FROM flags WHERE chave = 'legendas_prontas_na_nuvem'` (flag ausente é desligada).
INSERT OR IGNORE INTO flags (chave, descricao, habilitada, regras, payload, atualizado_em, atualizado_por) VALUES (
  'legendas_prontas_na_nuvem',
  'Flag `legendas_prontas_na_nuvem` (openspec economia-de-uso, Fase 2): a legenda que o vídeo já traz é traduzida na nuvem como TEXTO (nunca áudio), no nível rápida e com o cache de tradução, fora da franquia do aparelho fraco, até 60 mil tokens e US$ 0,01 por conta por mês, dentro do pool do alívio. Nasce DESLIGADA; desligada, nada muda. Ligar é ato do dono.',
  0, '{}', NULL, 1794800017017, 'semente'
);
