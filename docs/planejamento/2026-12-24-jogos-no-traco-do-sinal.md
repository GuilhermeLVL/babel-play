# Os jogos em 3D no traço do Sinal: viabilidade

Pergunta do dono: dá para reler os jogos do repositório de protótipos no estilo pontilhado, com melhorias? **Dá.** Um
conversor só (`docs/prototipos/jogos-pontilhado-src/pontilhado.js`) entra na frente do desenho de cada cena three.js e troca
cada malha por pontos de tinta, sem mexer nas regras do jogo. Os treze jogos em 3D rodaram nele.

## O que cada um pede

| Jogo      | Situação   | Por quê                                                               | Peso para baixar |
| --------- | ---------- | --------------------------------------------------------------------- | ---------------- |
| Corredor  | levar      | o mais forte e o mais leve; pista, nave e portão leem na hora         | 1 MB             |
| Safári    | levar      | os bichos viram desenho a tinta em movimento                          | 7 MB             |
| Martelo   | levar      | treina o ouvido; a criatura se forma em pontos ao sair do buraco      | 3 MB             |
| Pesca     | levar      | o laranja mostra o que se toca; as etiquetas agora se afastam         | 9 MB             |
| Meteoro   | levar      | treina a escrita; falta aceitar respostas parecidas (_stairs/ladder_) | 8 MB             |
| Arena     | levar      | cenário ótimo; personagens pequenos no celular e pacote grande        | 18 MB            |
| Travessia | ajustar    | as pedras quase somem no chão                                         |                  |
| Feitiço   | ajustar    | depende da voz, nunca testada em aparelho                             |                  |
| Escalada  | ajustar    | falta mostrar a lava subindo                                          |                  |
| Fatia     | redesenhar | os objetos dependiam da cor                                           |                  |
| Memória   | redesenhar | melhor com os nossos desenhos nas cartas                              |                  |
| Onde está | redesenhar | o lugar das coisas é a pergunta, e a sala ficou confusa               |                  |
| Defesa    | redesenhar | o caminho sumiu no piso, e é o mais pesado (1,9 milhão de triângulos) |                  |

## Medidas (navegador automatizado, janela de 1200×750)

Triângulos por quadro, original e pontilhado: Safári 12 mil e 92 mil; Pesca 18 e 246 mil; Meteoro 19 e 224 mil; Arena 15 e
526 mil. O pontilhado já desenha só os pontos que a distância pede. **Falta medir em celular de verdade.**

## Antes de entrar no app

1. Medir quadros por segundo e aquecimento num celular intermediário.
2. Trocar o vocabulário fixo pelas palavras da pessoa (cartões, transcrições, livros).
3. Filtrar por idade: a lista tinha arma de fogo, bebida alcoólica, bomba, adaga, caixão e lápide.
4. Reduzir os pacotes: a Arena baixa dois personagens que somam 11 MB.
5. Cada jogo novo nasce atrás de uma flag desligada, com OpenSpec.

**25/12/2026:** o Corredor entrou no app, escrito do zero (`src/components/minigames/corredor/`, openspec `jogo-corredor`): canvas 2D
em pontos, sem three.js e sem modelo para baixar, com as palavras da pessoa, e só no visual do Sinal.

Ordem sugerida: Corredor; Safári e Martelo; Pesca, Meteoro e Arena.
