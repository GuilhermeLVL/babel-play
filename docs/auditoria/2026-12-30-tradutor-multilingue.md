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
