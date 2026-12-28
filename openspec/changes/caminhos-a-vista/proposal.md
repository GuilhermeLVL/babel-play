# Caminhos à vista: menu direto, guia em partículas e leitor limpo

## Why

Pedido do dono (28/12/2026): os Livros são um dos recursos mais fortes e estavam numa aba dentro de "Biblioteca"; "Ler", "Ouvir" e "Ver a
história" passavam despercebidos; o guia do protótipo não tinha vindo para o app; o leitor tinha botões demais; e a tela mal
aproveitada mudava de problema a cada aparelho. Medido em dez telas e oito tamanhos de janela: no celular pequeno e no deitado o
botão principal ficava fora da tela, e num monitor de 2560 px a letra ficava miúda com metade da tela vazia.

## What Changes

- Livros e Gravações têm nome próprio no menu; a aba "Biblioteca" sai. No celular, a barra de baixo leva seis telas e o Progresso
  fica no Início e no menu da conta. O Início ganha "Ler um livro".
- "Ouvir" aparece ao lado de "Ler" na estante e na página do livro, e abre o livro já narrando.
- O guia do protótipo: as partículas contornam o botão que vale a pena, com uma frase. A tela se apresenta na primeira visita;
  depois, só ajuda quem ficou parado, tocou no vazio ou vai e volta entre telas. Cada dica uma vez; desliga no menu da conta.
- No leitor: a palavra tocada vira o objeto dela, ao lado da página ou dentro do cartão, com um interruptor à vista; o "Modo
  limpo" esconde os botões; a barra da narração fica com o que se usa a cada frase, e o resto vai para "Voz e modo".
- A interface cresce em monitores grandes; no celular deitado a vitrine tem dois lados; em tela baixa o botão vem antes do desenho.

## Impact

- Specs: `visual-sinal`, `leitor`
- Código: `CabecalhoSimples.tsx`, `lib/sinal/guia.ts`, `GuiaDoSinal.tsx`, `LeitorDoLivro.tsx`, `BarraDoNarrador.tsx`,
  `useModoImersivo.ts`, `PalcoDoAudiolivro.tsx`, `CartaoDaPalavra.tsx`, `crescimentoDaTela.ts`, `sinalApp.css`, `sinalTelas.css`
