# Três frentes em paralelo (29/12/2026)

Pedido do dono: cobrir as palavras com desenhos, seguir nas animações e efeitos do app, e terminar Alice no estilo de bolinhas. Cada frente
tem seu ramo e seu PR em rascunho. O ramo `feat/tres-frentes` junta as três para a cópia local. **Nada vai para produção sem o OK dele.**

## 1. Desenhos das palavras (#301, #302)

Como se decide: gera a folha, recorta, e quem nunca viu diz o que cada desenho é. Entra o que foi reconhecido; quando já havia desenho, novo e
antigo disputam a mesma palavra. Depois entram as palavras nos dez idiomas e as regras de sentido pela frase.

| Palavras de conteúdo mais usadas do inglês | Antes | Agora |
| ------------------------------------------ | ----- | ----- |
| 500                                        | 62%   | 73%   |
| 1.000                                      | 60%   | 68%   |
| 2.000                                      | 57%   | 65%   |
| 3.000                                      | 52%   | 59%   |

- [x] As que confundiam e as mais usadas que faltavam: 181 novos
- [x] Cores: a mancha na cor de verdade, em qualquer tema
- [x] Meses: a folhinha com o número e o lugar no ano (os dias da semana seguem no calendário, porque a semana começa em dias diferentes conforme o país)
- [x] Número, mês e cor pintados na hora: qualquer número e qualquer tom, sem arquivo e sem crédito
- [ ] Regras de sentido pela frase nos outros idiomas (hoje só no inglês)
- [ ] Mais uma rodada pelas palavras de 1.000 a 3.000

O que não ganha desenho de propósito: palavra gramatical (other, thing, use), nome próprio e palavrão. Desenho que não ensina atrapalha.

## 2. Animações e efeitos do app (#299, #304)

- [x] Movimento da casca, das telas e dos jogos (#299)
- [x] Jeito próprio de cada tema: partícula, grão, troca de tela, virar página, acerto e erro
- [x] "Monte o seu" no Estilo: a pessoa mistura as peças e vê na hora
- [ ] Conferir em celular fraco e com "menos movimento" ligado

## 3. Alice em bolinhas (#300, #303)

- [x] Capítulo 1
- [x] Capítulos 2 a 12: 99 cenas e 695 desenhos soltos, dia e noite, fina e grande
- [x] Ritmo medido pela voz nos 12 capítulos: a luz não troca em menos de seis segundos
- [x] Uma chegada para cada cena, com três viagens novas
- [ ] Safari e um celular de verdade

## Antes de publicar

1. O dono olha na cópia local e diz sim.
2. Safari (`playwright.webkit.config.ts`) e um celular de verdade.
3. CI verde nos ramos, juntar na ordem #299, #300, #301, #302, #303, #304, homologação e produção.
