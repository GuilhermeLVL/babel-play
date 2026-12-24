> **O visual Sinal no app:** o tema (papel cru, tinta preta, uma cor só) e a onda de partículas no Início e na captura. Peças 2 e 3 de
> `docs/planejamento/2026-12-24-frasy-sinal-no-app.md`, vindas do protótipo aprovado pelo dono.

## Why

O dono aprovou no protótipo um app em que o som é visível: a onda respira em repouso e se levanta com a voz. Na captura isso também informa:
dá para ver que o som está entrando antes de a primeira legenda sair.

## What Changes

- Tema `sinal`, de graça, na coleção de temas (claro e escuro), com som e partículas próprios.
- Com a flag `visual_sinal`, o DESENHO DO PROTÓTIPO vira o do app (decisão do dono, 24/12/2026): menu com seis nomes, Início próprio, vitrine em
  Jogar e na Biblioteca, a palavra do dia em Cartões, o microfone no Ao vivo, e o mesmo acabamento em todas as outras telas.
- Um palco de partículas só, atrás do app (`src/lib/sinal/palcoDoApp.ts`), com o motor das histórias (three.js, pedaço à parte).
- Quem nunca escolheu tema vê o Sinal enquanto a flag estiver ligada; quem escolheu fica com o seu.
- Nenhuma função do app sai: a lista e o lugar de cada uma estão em `docs/planejamento/2026-12-24-inventario-do-app-no-sinal.md`.

## Impact

- Só desenho. A captura, a transcrição e a tradução não mudam nem esperam pelas partículas.
- No Quest as partículas da captura não aparecem. Com menos movimento pedido, a cena assenta e o palco para.
- Reverter: desligar a flag. Quem já equipou o tema continua com ele.
