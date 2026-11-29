# Leitura assistida: métricas do `design.md` que dá para medir sem aparelho (29/11/2026)

Tarefa 5.2 da change `leitura-assistida`, frente `bk/midia`. As cinco flags continuam DESLIGADAS; ligar é ato do dono.
Medido com `npx tsx scripts/auditoria/medir-leitura-assistida.ts` (Node, semente fixa, núcleo puro, sem rede e sem crédito).

## Medido

| Fatia | Métrica                                         | Medido                                                                | Meta     | Passou |
| ----- | ----------------------------------------------- | --------------------------------------------------------------------- | -------- | ------ |
| A     | Seleções que exigem refazer (gestos sintéticos) | 0 de 600; 10 caíram só em margem/vão e foram descartadas de propósito | <= 5%    | sim    |
| A     | Seleção que sai do bloco sem intenção           | 0 de 600                                                              | 0        | sim    |
| B     | Balão sobrepondo o trecho (casos aleatórios)    | 0 de 20.000 (celular em pé, deitado e desktop; 1 e 2 colunas)         | 0        | sim    |
| C     | Pintar uma seção de 5 mil palavras (parte pura) | p50 1,2 ms, p95 1,9 ms, máx 3,6 ms (60 rodadas)                       | <= 50 ms | sim    |

O que cada número prova e o que NÃO prova: são as regras puras (`ajusteDeSelecao`, `balaoDaTraducao`, `destaqueDeVocabulario`). A medição do
desenho no documento do livro (iframe, WebKit) e dos gestos reais continua dependendo de aparelho.

## Não medido, e por quê

| Fatia | Métrica                                                          | Motivo                                                                                                                                                          |
| ----- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A     | Seleções reais que exigem refazer (sessões do dono)              | Aparelho real [R]: toque, teclado e seleção do WebKit só existem no celular e no Safari.                                                                        |
| A     | Player cobrindo texto (1280x720 e 390x844)                       | E2E com navegador real [R]; já há e2e do leitor em Chromium e WebKit, a medida de sobreposição fica para a rodada de aparelho.                                  |
| B     | Soltar a seleção até a tradução visível (local e nuvem)          | Depende do motor local no aparelho e da nuvem (crédito): [R] e gasto de API.                                                                                    |
| C     | Mudar a força pelo cartão (<= 100 ms) e pintura no documento     | Mede o DOM do iframe; jsdom não é régua. Aparelho real [R].                                                                                                     |
| D     | Texto dentro do nível, palavras preservadas, custo por parágrafo | Exige modelo de IA (a bancada de 27/11 já mediu 100% fiel e US$ 0,000085 por ajuste com o modelo escolhido; a rodada de 50 parágrafos por nível gasta crédito). |
| D     | Saída barrada que vaza em corpus adversarial                     | Idem: corpus adversarial contra o modelo gasta crédito; o filtro de menores em si tem testes de unidade.                                                        |
