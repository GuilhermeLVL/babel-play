> **O visual Sinal no app:** o tema (papel cru, tinta preta, uma cor só) e a onda de partículas no Início e na captura. Peças 2 e 3 de
> `docs/planejamento/2026-12-24-frasy-sinal-no-app.md`, vindas do protótipo aprovado pelo dono.

## Why

O dono aprovou no protótipo um app em que o som é visível: a onda respira em repouso e se levanta com a voz. Na captura isso também informa:
dá para ver que o som está entrando antes de a primeira legenda sair.

## What Changes

- Tema `sinal`, de graça, na coleção de temas (claro e escuro), com som e partículas próprios.
- `OndaSinal` no Início e na captura, atrás da flag `visual_sinal`. Na captura ela lê o volume real que as fontes já medem.
- WebGL puro (`src/lib/sinal/onda.ts`), sem three.js. Para com a aba escondida ou fora da tela e cai para 20 quadros por segundo em repouso.

Fora daqui: trocar o tema padrão, e o redesenho de Conversar, Cartões, Jogar e Biblioteca.

## Impact

- Só desenho. A captura, a transcrição e a tradução não mudam nem esperam pela onda.
- No Quest a onda da captura não aparece. Com menos movimento pedido, ela fica parada.
- Reverter: desligar a flag. Quem já equipou o tema continua com ele.
