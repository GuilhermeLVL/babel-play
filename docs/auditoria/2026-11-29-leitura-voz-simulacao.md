# Leitura em voz alta com Moonshine: simulação offline (resultado)

Change `leitura-ativa-com-moonshine`, tarefa 1.2. Método e réguas: `2026-11-29-leitura-voz-simulacao-reguas.md` (commitado antes). Script: `scripts/eval-fala/leitura-voz-simulacao.ts`. 5 textos, Samantha a 160 ppm, ruído branco a 25 dB, 10 execuções "pulando uma palavra" por modelo e cadência. Quatro processos em paralelo no mesmo Mac (CPU compartilhada): os atrasos são otimistas para desktop e NÃO valem para o aparelho fraco.

| modelo         | cadência  | sensibilidade (>= 90%) | falso positivo (<= 5%) | atraso p50 | atraso p95 (<= 1,5 s) | "pulada" por texto inteiro | parciais descartados |
| -------------- | --------- | ---------------------- | ---------------------- | ---------- | --------------------- | -------------------------- | -------------------- |
| moonshine-tiny | 0,5 s     | 84,8%                  | 10% (1/10)             | -0,36 s    | 0,28 s                | 18,2                       | 0/332                |
| moonshine-tiny | 0,7 s     | 90,4%                  | 10% (1/10)             | -0,23 s    | 0,69 s                | 10,2                       | 0/221                |
| moonshine-tiny | 1,0 s     | 86,2%                  | 10% (1/10)             | -0,09 s    | 0,68 s                | 15,8                       | 0/148                |
| moonshine-tiny | por pausa | 93,4%                  | 10% (1/10)             | 1,06 s     | 5,04 s                | 5,8                        | n/a                  |
| moonshine-base | 0,5 s     | 66,3%                  | 10% (1/10)             | -0,28 s    | 0,61 s                | 20,4                       | 2/332                |
| moonshine-base | 0,7 s     | 44,4%                  | 10% (1/10)             | -0,17 s    | 0,71 s                | 15,6                       | 0/221                |
| moonshine-base | 1,0 s     | 68,6%                  | 10% (1/10)             | 0,00 s     | 1,08 s                | 16,2                       | 0/148                |
| moonshine-base | por pausa | 43,4%                  | 10% (1/10)             | 1,24 s     | 4,60 s                | 16,8                       | n/a                  |

## Leitura contra as réguas

- **Nada passa inteiro.** Só o tiny passa a sensibilidade, e só em 0,7 s (90,4%, no limite) e no modo por pausa (93,4%); o falso positivo é 10% (1 de 10) em todas as combinações, acima dos 5%: é sempre o MESMO caso, o que aponta para uma palavra específica (a repetida ou parecida com outra da janela do alinhador) e não para o modelo; precisa de olhar o caso antes de concluir.
- **O atraso não é o problema na cadência viva.** p95 <= 1,08 s em todas as cadências (régua 1,5 s). Os p50 negativos são artefato da estimativa do fim da palavra (duração do prefixo sintetizado): a decodificação "ouve" a palavra um pouco antes do fim estimado. No modo por pausa o p95 é 4,6 a 5,0 s (a palavra espera o fim da frase), como o design já previa: a régua desse modo é "no fim de cada frase".
- **O Moonshine base se saiu pior que o tiny aqui** (sensibilidade de 43% a 69% contra 85% a 93%), ao contrário do esperado. Hipótese não verificada: o base q8 decodifica janelas crescentes truncadas no meio de uma palavra com mais invenção, e o alinhador "só avança" marca como puladas (16 a 20 por texto) o que ficou para trás. Antes de a bancada [B] pesada ou das 3 pessoas (1.3), vale investigar com o cache de decodificações (`resultado-*.json`): quais palavras viram `pulada` e que parcial as perdeu.
- **Muitas marcas "pulada" mesmo no texto inteiro** (6 a 20 por texto de ~60 palavras): mesmo no melhor caso, a tela mostraria muito "O Frasy não ouviu bem". É o número a atacar (janela do alinhador, ou aplicar só parciais estáveis) antes de ligar a flag.

## Limites

TTS americano, ruído branco leve, frase como trecho (o VAD real fecha trechos por pausa de ~400 ms e pode partir ou juntar frases), fim de palavra estimado, CPU de desktop compartilhada. Sensibilidade e "pulada" são sensíveis à estimativa de segmentação; usar como direção, não como veredito. As réguas seguem as de 25/11 (sem mudança). Spearman, sotaque brasileiro e aparelhos reais: 1.3, 4.2 e 4.3.
