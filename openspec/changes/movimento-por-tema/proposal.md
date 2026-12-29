> **Cada tema se mexe do seu jeito, e a pessoa monta o dela.** Pedido do dono (29/12/2026) depois de ver o "Laboratório de movimento": gostou
> de todas as variações e quis que cada tema tivesse as suas partículas, animações e detalhes, mais um menu para montar o próprio.

## Why

Os temas do Sinal trocavam a cor, a letra e o cenário, mas quase todos se mexiam igual: o mesmo ponto redondo, a mesma troca de tela, a mesma
marca no menu. Trocar de tema parecia trocar de tinta.

## What Changes

- Uma tabela pura (`src/core/sinal/jeitoDoTema.ts`) diz, para cada tema do catálogo, oito peças: transformação e grão das partículas, troca de
  tela, marca do menu, acerto e erro, carta da revisão, narração e página do livro. Diz também o passo da troca de tela e a física do grão.
- As variações do laboratório que faltavam entram no app: cinco viagens novas e cinco grãos novos no palco, quatro trocas de tela, três marcas,
  três respostas, três saídas de carta, quatro narrações e três viradas de página.
- "Monte o seu", na tela Estilo: a pessoa troca só as peças que quiser, com prévia ali mesmo, e volta ao do tema com um botão.
- "Matéria do som", que aparecia em duas abas, vira a peça "Grão" do menu novo. A escolha antiga continua valendo.

## Impact

- Só movimento e desenho. A escolha fica no aparelho (`frasy.particulas`), junto da fluidez e do tamanho.
- Fora do desenho do Sinal nada muda. Com menos movimento pedido, animações desligadas ou Modo desempenho, nada rico roda.
- Sem dependência nova, sem rota, sem banco.
