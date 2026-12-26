> **O Corredor:** a tradução vai no alto, três portas chegam pela pista, e a pessoa passa pela palavra certa. É o primeiro jogo
> nascido no traço de pontos do Sinal (`docs/planejamento/2026-12-24-jogos-no-traco-do-sinal.md`), pedido do dono em 25/12/2026.

## Why

Os jogos rápidos de hoje são de tocar em botão parado. O Corredor treina a mesma lembrança (da tradução para a palavra) com
movimento e ritmo, que é o que o protótipo mostrou prender mais.

## What Changes

- Jogo novo `corredor` na grade do Jogar, só com a flag `visual_sinal`.
- A pista é um canvas 2D em pontos: sem three.js, sem modelo para baixar e sem disputar a placa de vídeo com o palco do app.
- As palavras, os distratores, a nota de revisão, a maestria, as ajudas e o placar são os comuns a todos os jogos.

Fora daqui: os outros jogos em 3D do protótipo e o modo VR.

## Impact

- Só cliente. Nenhuma rota, cota, IA ou dado novo no servidor.
- Menores: sem moeda e sem vida perdida; errar mostra a palavra certa e devolve o passo calmo.
- Reverter: tirar o jogo de `JOGOS` (`src/components/views/play/jogos.tsx`).
