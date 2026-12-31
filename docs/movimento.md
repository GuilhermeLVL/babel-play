# Movimento

Como as coisas se mexem no Frasy. Vale para tela, menu, jogo, leitor e partícula. Vem de duas fontes lidas em 28/12/2026, ambas MIT: [ui-animation](https://github.com/mblode/agent-skills) (interface) e [disney-motion](https://github.com/BearThreat/disney-motion-skill) (os 12 princípios em números). Nada do código delas foi copiado.

## A regra de base

Movimento explica uma mudança: o que abriu, de onde veio, o que deu certo. O que a pessoa faz toda hora quase não se mexe; o que é raro (terminar um livro, bater a meta) pode comemorar.

## Tempos e curvas (`src/index.css`)

| Uso                                       | Tempo                                            | Curva         |
| ----------------------------------------- | ------------------------------------------------ | ------------- |
| Apertar                                   | na hora (0 ms) ao descer; `--mv-toque` ao soltar | `--mv-entra`  |
| Realce ao passar o ponteiro, troca de cor | `--mv-toque` a `--mv-curto`                      | `ease`        |
| Menu, balão, dica                         | `--mv-curto` a `--mv-medio`                      | `--mv-entra`  |
| Folha, gaveta, diálogo                    | `--mv-longo`                                     | `--mv-gaveta` |
| Troca de tela                             | sai em 90 a 170 ms, entra em 200 ms              | `--mv-entra`  |
| Marca que desliza (menu, seletor)         | `--mv-medio`                                     | `--mv-move`   |
| Sair                                      | dois terços do tempo de entrar                   | `--mv-sai`    |
| Sair, de folha e gaveta                   | dois terços do tempo de entrar                   | `--mv-gaveta` |

Uma interação nunca passa de 500 ms. A saída existe sempre que a entrada existe.

## Como fazer

- Só `transform`, `opacity` e, com moderação, `clip-path`. Nunca `transition: all`, nem largura, altura, `top` ou `left`.
- Interface que a pessoa pode interromper usa `transition` (retoma do ponto); `@keyframes` só para sequência fechada.
- O que abre nasce de quem abriu (`transform-origin` no botão). Sem origem na tela, sobe 8 px.
- Aperta com `scale(0.97)`. Texto nunca estica.
- Lista em cascata: 30 a 50 ms por item, 300 ms no total. Ou o painel entra, ou os filhos entram; não os dois.
- Passar do ponto: até 5 % em interface, 3 % em folha, nada em texto. Jogo e partícula podem mais.
- Realce de ponteiro só em `@media (hover: hover) and (pointer: fine)`.
- Laço que não para (onda, palco) dorme fora da vista e com a aba escondida.

## As peças prontas

- Abre por cima da tela (menu, painel, gaveta, folha): `abrirPeca`, em `src/lib/movimento/superficie.ts`. Dá a entrada a partir do botão, a saída depois que o React já tirou a peça, e abrir e fechar depressa sem pulo.
- Seletor (`Seg`, `.q-abas`): a tinta desliza sozinha, por `porPilula` em `src/lib/polimento/telas.ts`.
- Página de uma grade e texto do que está em vista: `useEntradaDaPagina` e `useTextoEmVista`. Frase que troca no lugar: `TextoQueTroca`.
- Tempo e curva em código: `src/lib/movimento/tempos.ts`, os mesmos do CSS (um teste compara).
- Numa troca de tela só a tela anda; as partes dela esmaecem, também as que chegam depois com os dados. Espera só aparece depois de 180 ms.

## O jeito de cada tema

A troca de tela, a marca do menu, o acerto e o erro, a carta da revisão, a narração, a página do livro e as partículas mudam com o tema. Quem diz como é a tabela `src/core/sinal/jeitoDoTema.ts`, com o que a pessoa escolheu em Estilo > Monte o seu por cima; em código, `jeitoAgora()` (`src/lib/sinal/gosto.ts`). Opção nova entra em `OPCOES_DO_JEITO`; nunca um `if` com nome de tema.

## O lugar de cada tema

Flag `cena_viva` (openspec `temas-em-forma`). Um motor só (`src/lib/sinal/forma/`) desenha toda cena de toda tela com os mesmos grãos: a forma do tema, a gravura, a palavra e o gráfico. `alvo.ts` traduz a cena, `nuvem.ts` faz os pontos, `motor.ts` leva cada grão de um lugar ao outro. Tema novo: a forma em `forma/formas/<id>.glsl`, o que ela faz com o ponteiro e o toque em `forma/toques/<id>.glsl`, uma linha em `forma/temas.ts`, a letra em `forma/letras.ts` e o acabamento em `styles/temasEmForma.css`; `tests/temas-em-forma.test.ts` diz o que faltou.

## Partículas e personagens

Pensamento, antecipação, ação, acomodação, pausa. O corpo é por poses; cauda, orelha e pelo atrasam 1 a 3 quadros. O caminho é em arco. As partes não chegam juntas. Uma pose fica 0,3 a 0,5 s antes da próxima.

## Menos movimento

`prefers-reduced-motion`, o interruptor de animações e o Modo desempenho valem em tudo (`src/lib/movimento/reduzido.ts`): some o deslocamento, fica uma troca de opacidade de 150 ms. O som e o texto dizem o mesmo que o movimento dizia.
