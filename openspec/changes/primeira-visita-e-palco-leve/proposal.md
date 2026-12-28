# Primeira visita no desenho de hoje e palco mais leve

## Why

Medido em 27/12/2026 no build de produção (celular simulado, processador 6× mais lento): a primeira pintura levava 2,8 s, porque a
pessoa nova baixava o Início antigo e só trocava para o de hoje quando `GET /api/flags` respondia. O palco de partículas baixava o
leitor de avatar 3D junto com o `three`, abria na nitidez cheia em tablet e desenhava 60 quadros por segundo com a tela parada.

## What Changes

- O build do deploy presume ligadas as flags que já valem para todos (`VITE_FLAGS_DE_FABRICA`); a resposta do servidor manda.
- Só o Início e o cabeçalho do desenho em uso são pedidos no arranque.
- `three` e o leitor de avatar em pedaços separados, e o palco pede do `three` só o que usa (`motor/tres.ts`): de 192 para 124 KB.
- Tela de toque abre dentro de um teto de pontos; o Modo desempenho desenha perto da metade das partículas.
- Vinte segundos sem ninguém mexer: 30 quadros por segundo. Com som ao vivo, o ritmo não cai.

## Impact

Primeira pintura no celular simulado: 2,8 s para 1,0 s; no computador, 0,74 s para 0,4 s.
