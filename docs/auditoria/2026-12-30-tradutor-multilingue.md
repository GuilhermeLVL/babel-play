# Um tradutor para vários idiomas no aparelho: comparação

Critério escrito ANTES de medir (30/12/2026).

**Frases:** 40 falas do dia a dia, paralelas em pt-BR, en, es, fr, de e it (`tests/eval/fixtures/gold-traducao-conversa-v1.jsonl`, escritas para isto, sem dado
de usuário). Dez direções: pt→X (a pessoa quer FALAR) e X→pt (ela quer ENTENDER).

**Candidatos:** o de hoje (o que o app escolhe em cada par); EuroNano Base e Tiny (Apache 2.0, motor Bergamot); versorMT-EU10 (45 M, direto,
grátis até US$ 1 milhão por ano); os modelos do Firefox também na volta do inglês (MPL 2.0, motor Bergamot).

**Medidas:** chrF++ por frase com reamostragem pareada (IC 95%); leitura CEGA (sistemas embaralhados, sem nome) marcando erro grave, isto é, sentido
trocado, frase sem sentido ou idioma errado; português de Portugal nas saídas em pt; tempo por frase no Chrome; tamanho do download.

**Troca-se só se**, na média das direções em que o candidato entra: (1) o chrF++ não cai (limite de baixo do IC acima de −1,5) E o download cai, OU o
chrF++ sobe (limite de baixo acima de 0); (2) os erros graves não aumentam; (3) o português não fica mais europeu; (4) p95 abaixo de 500 ms.

## Resultado (30/12/2026, Chrome num Mac com Apple Silicon)

| direção | chrF++ hoje     | versorMT | diferença (IC 95%)  | erros graves, hoje → versorMT (de 40) |
| ------- | --------------- | -------- | ------------------- | ------------------------------------- |
| pt→en   | 78,9 (Bergamot) | 72,8     | −6,1 (−11,8 a −0,4) | 3 → 4                                 |
| en→pt   | 71,1            | 72,5     | +1,4 (−3,1 a 6,3)   | 2 → 2                                 |
| pt→es   | 71,4            | 78,6     | +7,3 (0,7 a 13,7)   | 6 → 6                                 |
| es→pt   | 73,2            | 77,6     | +4,5 (−1,1 a 10,4)  | 5 → 3                                 |
| pt→fr   | 68,4            | 73,5     | +5,1 (−1,0 a 11,3)  | 8 → 4                                 |
| fr→pt   | 66,2            | 71,3     | +5,1 (−1,5 a 11,5)  | 5 → 1                                 |
| pt→de   | 68,2            | 71,3     | +3,1 (−2,1 a 8,2)   | 7 → 8                                 |
| de→pt   | 66,7            | 68,5     | +1,8 (−3,5 a 7,3)   | 3 → 3                                 |
| pt→it   | 65,3            | 80,4     | +15,2 (10,4 a 20,0) | 13 → 4                                |
| it→pt   | 65,5            | 74,9     | +9,4 (4,7 a 14,1)   | 2 → 2                                 |

**Nos nove pares em que ele entra** (todos menos pt→en): 51 → 33 erros graves em 360 frases, preferido em 105 e preterido em 63; saídas com cara de
português europeu, 5 → 4. Pelo caminho real do app, as dez direções juntas (com o pt→en igual) deram +5,3 (3,6 a 6,9), com as mesmas saídas da bancada
e p95 de 199 a 256 ms.

**Download:** 73 MB uma vez, para todos esses pares. Antes, só pt↔es pedia 31 MB (Bergamot) e mais três opus-mt de cerca de 119 MB.

**Inglês com es, fr, de, it:** −1,7 (−3,7 a 0,3) contra o opus-mt, e pior em en→es e en→de. Não entra; esses pares seguem como estavam.

**EuroNano:** não foi avaliado. No motor 0.4.9 que o app usa, a saída foi texto sem sentido em todos os pares. Pelos números dos próprios autores ele fica
abaixo dos modelos do Firefox, então não valeu trocar o motor por ele. **Firefox na volta do inglês (en→X):** não medido, para não baixar mais
~250 MB no computador do dono; a rodada anterior já tinha achado português europeu no en→pt dele.

## Limites

- 40 frases por direção, escritas por uma IA, com UMA referência cada. A leitura cega também foi de uma IA, um leitor só; não houve falante nativo.
- As regras de fala (`remarcar`, `deixa comigo`) foram ajustadas DEPOIS, vendo os erros desta rodada. A tabela é de antes delas.
- Só um computador rápido. Falta celular, computador fraco, Safari e a memória com a transcrição ligada.
- Repetir: `scripts/eval-ia/mtNoNavegador.ts` (os modelos descem de novo).

## Licença

Software Mansion AI License 1.0: uso comercial grátis até US$ 1 milhão de receita por ano; acima disso, licença paga em 30 dias. O crédito tem de ficar
visível no app (está em Ajustes, Modelos no aparelho). Se os pesos forem para o R2, a cópia da licença e o NOTICE vão junto.
Built with versorMT-EU10 by Software Mansion S.A. ([ai.swmansion.com](https://ai.swmansion.com)).
