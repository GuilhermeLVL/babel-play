> **O site público no desenho do Sinal**, como o protótipo "Frasy Sinal" (site): pedido do dono em 25/12/2026, depois que o app inteiro
> passou para o visual novo e a página inicial ficou para trás.

## Why

Quem chegava em frasy.com.br via um filme e uma marca que não existem mais dentro do app. A página inicial é a primeira tela do
produto: tem de ser a mesma coisa.

## What Changes

- Home nova: um campo de partículas que acompanha a rolagem (ouvir, traduzir, conversar, guardar, jogar, histórias, revisar, temas).
- Todas as páginas públicas com as cores, a letra e os botões do tema Sinal, claro e escuro.
- Saem o filme gerado por IA, os vídeos do app antigo e o motor de rolagem deles (33 MB).
- Imagem de compartilhamento nova (`og.png`).

## Impact

- Só arquivos estáticos do build. Nenhuma rota, cota ou dado.
- Um script de cerca de 660 KB (170 KB comprimido), só na home e com `defer`: o texto não espera por ele.
- Reverter: desfazer o commit e publicar de novo.
