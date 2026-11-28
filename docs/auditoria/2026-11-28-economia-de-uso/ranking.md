# Ranking dos modelos de planos e economia (28/11/2026)

Régua: `regua.md` (nesta pasta), escrita antes das candidatas e não alterada. Simulador: o `simular.py` original, portado sem mudar número para `scripts/economia/simular.mjs`. Juízes: `claude -p --model opus`, sem ferramentas, 3 papéis (usuários BR, analista financeiro, jurídico/ética), dossiê cego. Os dossiês, os prompts, as respostas brutas e o script de agregação ficaram no rascunho de trabalho e não foram versionados (ver `README.md`).

## Resultado final

| #   | Proposta                                         | Código cego | G1    | G2    | G3        | C1   | C2   | C3   | C4  | C5  | C6  | **Ponderada**      |
| --- | ------------------------------------------------ | ----------- | ----- | ----- | --------- | ---- | ---- | ---- | --- | --- | --- | ------------------ |
| 1   | **H (híbrida: base B, mais ideias de A, C e D)** | P-5         | passa | passa | **passa** | 7,76 | 7,01 | 7,76 | 8,5 | 8,5 | 6,5 | **7,63**           |
| –   | D Educação e família                             | P-2         | passa | passa | reprova   | 8,45 | 5,40 | 6,60 | 8,0 | 8,5 | 6,0 | 7,10 (condicional) |
| –   | B Minutos e créditos                             | P-1         | passa | passa | reprova   | 7,06 | 5,97 | 7,55 | 8,0 | 7,0 | 7,0 | 6,99 (condicional) |
| –   | C Escada de qualidade                            | P-4         | passa | passa | reprova   | 6,76 | 4,85 | 6,60 | 7,5 | 8,0 | 6,5 | 6,47 (condicional) |
| –   | A Grátis generoso e Plus forte                   | P-3         | passa | passa | reprova   | 7,46 | 3,23 | 7,55 | 8,0 | 8,0 | 6,5 | 6,46 (condicional) |

Pesos: C1 25%, C2 25%, C3 15%, C4 15%, C5 10%, C6 10%.

**Vencedora: H.** Na 1ª rodada nenhuma das quatro passou no G3: todas fecham no vermelho no cenário pessimista com 10 mil usuários ativos. Os três juízes também reprovaram as quatro no G3. Pela régua, então, nenhuma vencia. Na ordem condicional, D (7,10) e B (6,99) ficaram a menos de 0,3 uma da outra, e o desempate pela clareza (C3) deu B (7,55 contra 6,60). Por isso H partiu de B. H é a única que passa nos três portões e tem a maior nota ponderada (7,63 contra 7,10 da melhor reprovada). A régua só deixa a híbrida vencer se ela pontuar mais, e H pontuou.

## Números do simulador (R$/mês)

|       | Base 10k: receita / lucro | Base 100k: receita / lucro | Pess. 10k: receita / lucro | Pess. 100k: lucro | Estresse (pess. 10k, 15% de aparelho fraco) | Perda sem anúncio (base 10k) | Itens abaixo do custo (pess.)                 |
| ----- | ------------------------- | -------------------------- | -------------------------- | ----------------- | ------------------------------------------- | ---------------------------- | --------------------------------------------- |
| **H** | 4.906 / **3.408**         | 49.055 / **36.792**        | 1.831 / **+54**            | +4.074            | −305                                        | 12%                          | nenhum                                        |
| A     | 4.089 / 2.236             | 40.890 / 25.071            | 1.529 / −2.631             | −22.780           | −3.839                                      | 18%                          | Plus anual, Família mensal e anual            |
| B     | 4.741 / 3.242             | 47.409 / 35.131            | 1.732 / −331               | +214              | −815                                        | 14%                          | nenhum                                        |
| C     | 4.938 / 2.952             | 49.383 / 32.236            | 1.704 / −1.314             | −9.614            | −1.798                                      | 11%                          | crédito convertido em voz natural (3 pacotes) |
| D     | 4.612 / 3.044             | 46.123 / 33.155            | 1.880 / −743               | −3.905            | −1.468                                      | 13%                          | nenhum                                        |

| Experiência do grátis | % dos dias de Ao vivo acima do teto local | Ações grátis: persona típica (40 / 90 min) | Ações grátis: dia de 180 min | Nuvem grátis em aparelho fraco (min/dia equivalente) |
| --------------------- | ----------------------------------------- | ------------------------------------------ | ---------------------------- | ---------------------------------------------------- |
| **H**                 | 3,1% (teto de 180 min)                    | 0 / 0                                      | 0                            | 2,0, mais legendas prontas traduzidas                |
| A                     | 6,3% (120)                                | 0 / 0                                      | sem saída grátis             | 10,0                                                 |
| B                     | 6,3% (120)                                | 0 / 0                                      | 3                            | 4,0                                                  |
| C                     | 6,3% (120)                                | 0 / 0                                      | sem saída grátis             | 4,0                                                  |
| D                     | 0% (sem teto)                             | 0 / 0                                      | 0                            | 6,0                                                  |

O que pesou no G3 de A a D foi a nuvem grátis: a franquia do aparelho fraco somada aos minutos ganhos estudando, que custam de R$ 0,5 mil a 1,9 mil por mês no pessimista com 10 mil usuários. Também pesaram os preços anuais baixos (A), a voz natural vendida por crédito abaixo do custo (C) e os custos fixos de ~R$ 609.

## Como foi agregado (regras fixadas antes de ler as notas)

- **Nota do juiz por critério:** a mediana dos três.
- **C1** = 0,5 × mediana + 0,5 × S1. S1 = 10 − 0,25 × (% dos dias acima do teto local) − (1,5 se o dia de 180 min não tem saída grátis; senão, 0,3 × número de ações) − 0,15 × max(0, 10 − min/dia de nuvem grátis no aparelho fraco).
- **C2** = 0,5 × mediana + 0,5 × S2. S2 = 0,4 × n(lucro base 100k; 0 a 40 mil) + 0,3 × n(lucro base 10k; 0 a 4 mil) + 0,3 × n(lucro pessimista 10k; −3 mil a +1 mil).
- **C3** = 0,7 × mediana + 0,3 × S3. S3 vale 10 com até 3 assinaturas, 8 com 4 e 0 com mais de 4.
- **C4, C5 e C6:** só a mediana.
- **Portões:**
  - G3 = simulador (lucro pessimista com 10k ≥ 0 e nenhum item abaixo do custo no pessimista).
  - G1 reprova se o juiz jurídico reprovar ou se 2 dos 3 juízes reprovarem.
  - G2 = checagem do simulador e não ter reprovação de 2 dos 3 juízes.
- **Votos:** os três juízes deram "passa" em G1 e G2 para todas. Em G3 votaram "reprova" para A a D e "passa" para H, o mesmo veredito do simulador.

## O que H pegou de cada uma (apontado pelos juízes como "melhor ideia")

- **De B (a base):**
  - minutos de Ao vivo local (custo zero) como moeda de recompensa por estudo e por anúncio premiado;
  - modo leve depois do teto, com 3 saídas (esperar, estudar, créditos);
  - créditos sem validade.
- **De A:** nuvem ganha por resultado e guardada como saldo, agora só para quem tem aparelho sem IA local (até 2 min/dia, teto de 20 min/mês).
- **De C:**
  - ordem de consumo franquia → créditos → nível inferior → local;
  - avisos neutros a 80% e 100%, com a data de renovação;
  - voz natural com teto, depois a voz do sistema.
- **De D:**
  - nenhum anúncio para menor nem para quem ainda não teve a idade conferida (corrige o risco do anúncio sem conta);
  - Família com teto por menor e relatório sem transcrição;
  - oferta uma única vez e só para adulto.
- **Ajustes para passar no G3:**
  - Família (R$ 29,90 / 279) no lugar do Pro;
  - Essencial a R$ 11,90 / 99,90;
  - Plus a R$ 19,90 / 189;
  - voz natural com teto de 2 h/mês;
  - franquia do aparelho fraco reduzida para 1 h/mês, mais legendas prontas traduzidas de graça;
  - teto local do grátis subiu para 180 min/dia.

## Ressalvas dos juízes sobre H

1. **A margem pessimista é quase zero:** R$ 54/mês com 10 mil usuários. Ela vira −R$ 305 se 15% dos usuários tiverem aparelho fraco, o que os três juízes acham plausível no parque Android do Brasil.
2. **Caminho grátis magro no aparelho fraco:** 1 h/mês mais 20 min ganhos, e 91,5% dos dias passam da franquia. O caminho depende de o conteúdo já ter legenda pronta. É o público do Android de entrada.
3. **"Meta do dia":** tem de ser medida por acertos, nunca por minutos estudados, senão vira recompensa por tempo de uso (Decreto 12.880, art. 9º). Os juízes também citam que receita de créditos e eCPM não foram medidos.

## Limites deste julgamento

- Produção sem uso real: as premissas são de mercado e iguais para todas as candidatas. Não foram medidos o custo por minuto da nuance e do polimento (estimados pelo preço de lista do gpt-oss-120b), o custo real da voz (o pessimista usa o teto de US$ 0,22/h) nem o custo das legendas prontas (premissa de R$ 0,05 por usuário de aparelho fraco por mês).
- **Uma premissa ajustada depois da 1ª execução, antes dos juízes:** a fatia do MAU que esgota a franquia do aparelho fraco passou de 15% para 7,5%, para ficar coerente com o DAU/MAU de 10% (ativos semanais ~25% × aparelho fraco 30%). Os 15% ficam como teste de estresse. Com 15%, todas reprovavam por mais, inclusive H.
- Depois dos juízes corrigi o cálculo do estresse (passou a herdar o mix e as regras do pessimista). Os valores de estresse de A a D mudaram um pouco (B: de −740 para −815) e não entram nas notas. S2 usa só lucro base e pessimista.
- Algumas respostas de juiz vieram com chaves `}` a mais. P-2/financeiro e P-3/financeiro saíram válidas na 2ª tentativa. P-3/jurídico, P-4/usuários e P-5/financeiro continuaram inválidas depois de 2 tentativas e passaram por um reparo sintático que só remove as chaves sobrando e não muda o conteúdo. Os brutos `*.try*.txt` ficaram guardados.
