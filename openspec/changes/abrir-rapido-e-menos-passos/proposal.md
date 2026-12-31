# Abrir rápido e menos passos

## Why

O plano de 28/12/2026 mediu duas coisas que atrapalham o uso. No celular simples (CPU 6×, 1,6 Mb/s, 150 ms) o Jogar só mostrava a grade em 9,5 s, Livros em 8,7 s e o Ao vivo em 9,6 s. E o app se contradizia: o Início pedia "Revisar 804 palavras, uns 281 min" e Cartões, um toque depois, "20 palavras".

## What Changes

- O menu, o Início e os ícones descem junto com a entrada; a letra pré-carregada é a do visual de fábrica (Geist).
- Quem abre direto numa tela pede o código e os dados dela no começo. O palco de partículas, o guia e a pré-carga das outras telas esperam a tela aparecer com os dados.
- A Trilha só baixa quando é o conteúdo do jogo.
- O service worker guarda arquivos depois que a rede do app sossega; o precache de uma atualização começa depois.
- A CI reprova uma tela principal 20 % mais pesada, ou com 20 % mais arquivos, que o anotado.
- Um número só de palavras para hoje: Início, menu e Cartões.
- Um "Continuar" no Início, o mais recente entre livro e gravação, que abre direto nele.
- "Sobre o livro" abre a ficha por cima da estante, que continua como estava.
- Ajustes reúne o Perfil e a voz de leitura, com busca (com o avatar 3D ligado, o Perfil segue à parte).
- O Progresso de quem nunca estudou mostra os três primeiros passos em vez de um gráfico vazio.

## Impact

`scripts/vite/preCarregarCasca.ts`, `scripts/vite/serviceWorker.ts`, `scripts/perf/orcamento-bundle.mjs`, `src/app/telas.ts`, `src/components/TelaMontada.tsx`, `src/data/{funil,memoriaDeLeituras}.ts`, `src/lib/cartoes/revisaoDeHoje.ts`, `src/components/views/{Livros,Settings,Estatisticas}.tsx`, `src/components/views/sinal/*`, `src/components/shell/CabecalhoSimples.tsx`.
