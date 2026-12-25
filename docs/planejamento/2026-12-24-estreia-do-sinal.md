# Estreia do visual Sinal

O desenho novo está inteiro atrás da flag `visual_sinal`, que nasce desligada. O código pode ir para produção sem mudar nada
para quem usa: sem a flag, a tela é a de antes (a suíte e2e de sempre roda com as flags da produção).

## Ordem

1. PR de `feat/visual-sinal` para a `main`, com a CI verde. Merge: ato do dono.
2. `deploy-worker.yml` em produção (faz o backup, a migração `0080` da flag, a fumaça e o rollback). Disparo: ato do dono.
3. Ligar só para a conta do dono: `{"habilitada":true,"regras":{"ids":["<id da conta>"],"percentual":0}}`.
4. O dono usa no celular dele, no site de verdade: legenda com voz real, Conversar, uma revisão, um jogo, um livro.
5. Ligar aos poucos (`percentual` 10, 50, 100), olhando erros e LCP entre um passo e outro. Ato do dono.

O dono decidiu em 25/12/2026 ligar para todo mundo de uma vez, sem a rampa dos passos 3 a 5. O jeito sem a tela de admin é o
workflow `ligar-flag` (Actions → ligar-flag → `production`, `visual_sinal`, `ligar`).

Voltar atrás é desligar a flag (o mesmo workflow, com `desligar`): a tela de antes volta no próximo carregamento, sem deploy.

## O que não dá para provar fora do aparelho

- A legenda e a conversa com voz real (os modelos não baixam no ambiente de desenvolvimento em nuvem).
- A fluidez das partículas num celular médio. O palco já baixa a resolução quando engasga e, no mínimo dela, desenha um
  quadro sim e um não.
