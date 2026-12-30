> **Cada tema é um lugar, feito das próprias bolinhas.** Pedido do dono (30/12/2026): "você escolhe um tema de neve e ficam vários pontilhados no
> fundo e, por cima, partículas formando objetos que não têm nada a ver com o tema".

## Why

Trocar de tema mudava a cor, o cenário parado e o formato do grão, mas as partículas contavam sempre a mesma história: a mesma onda no Início e o
mesmo troféu, fone, livro e controle nas outras telas, por cima de um cenário com que não conversavam.

## What Changes

- Uma cena só por tema (`src/lib/sinal/cenaViva/`), viva, no lugar das duas camadas. Ela traz o lugar, o jeito como o som passa por ele e os objetos
  dos momentos do app: tudo em dia, nada ainda, ouvir, ler e jogar.
- Seis temas primeiro: Neve, Água, Cinema, Vinil, Jardim e Sinal. Os outros ficam como estão e ganham a cena criando um arquivo.
- Onde a partícula tem função (palavra, gráfico, mapa, conversa, legenda, leitor), ela é a única. Sob um desenho da tela fica só um pedaço de chão.
- Nenhuma bolinha passa por trás de título, parágrafo ou botão.
- Os cartões da tela Estilo mostram o lugar novo. "Monte o seu" segue com as mesmas peças.

## Impact

- Flag `cena_viva` (PG 0081, SQLite 0110), desligada; ligada no `npm run dev:local`. Só vale com `visual_sinal`.
- Só desenho. Sem dependência, rota, cota ou IA. O motor e cada tema são pedaços à parte, fora do JS inicial.
