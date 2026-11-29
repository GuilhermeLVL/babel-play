# Frase por frase: desvio de pausa em Chromium (resultado)

Change `repetir-e-pausar-por-frase`, tarefa 1.2. Régua: `2026-11-29-frase-por-frase-desvio-reguas.md` (commitada antes). Script: `scripts/eval-fala/desvio-de-pausa.mjs`. Chromium headless (Playwright), áudio fake (tom de 20 s, 10 falas de 2 s), modo 1 repetição + pausa 0,5, 3 rodadas.

| Medida                             | Régua     | Resultado      |
| ---------------------------------- | --------- | -------------- |
| Amostras (9 pausas por rodada x 3) |           | 27             |
| p50 do desvio                      |           | -31 ms         |
| p95 do desvio                      | <= 150 ms | -25 ms (passa) |
| Máximo                             | <= 300 ms | -24 ms (passa) |
| Pausas antes do fim (< -150 ms)    | 0         | 0 (passa)      |

Faixa observada: -39 a -24 ms. O sinal é negativo porque o modo age `FOLGA_S` (40 ms) antes do começo da fala seguinte: a pausa chega um fio ANTES da próxima fala, nunca depois. Nenhuma amostra deixou a fala seguinte começar a soar.

## Limites desta medição

- Só o relógio do `<audio>` no instante do `pause()`. A latência de saída do dispositivo de áudio (Bluetooth chega a 150-300 ms) não aparece aqui: é o que 1.3 [R] mede em Safari/iOS, Chrome Android e Quest.
- Tom sintético contínuo, sem fala de verdade, e CPU de desktop sem carga. Em aparelho fraco o quadro (`requestAnimationFrame`) pode atrasar.
- Aba em primeiro plano. Em segundo plano o relógio é estrangulado (a vigia usa `timeupdate` como reserva; coberto por teste com relógio falso, não medido aqui).

Conclusão: passa a régua em Chromium desktop. 1.3 [R] segue aberta.
