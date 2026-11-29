# Frase por frase: desvio de pausa (régua escrita ANTES de medir)

Change `repetir-e-pausar-por-frase`, tarefa 1.2. Data: 29/11/2026. Este arquivo é commitado antes de qualquer resultado; mudar a régua depois de medir exige nova data e o motivo, no fim do arquivo.

## O que é o desvio

`desvio = currentTime do <audio> no instante em que o modo chama pause() para esperar a pessoa repetir, menos o começo da fala seguinte (o fim da frase, `fimDaFrase`)`. Positivo = a fala seguinte já começou a soar antes da pausa. Medido por instrumentação do `HTMLMediaElement.prototype.pause` na página; NÃO inclui a latência de saída de áudio do aparelho (só a medição em aparelho real, 1.3 [R], vê isso).

## Régua

| Régua                                                              | Limite    |
| ------------------------------------------------------------------ | --------- |
| Desvio de pausa, p95 em Chromium desktop                           | <= 150 ms |
| Desvio de pausa, máximo                                            | <= 300 ms |
| Pausas que ficam ANTES do fim (desvio < -150 ms, cortaria a frase) | 0 de 10   |

## Método

- Áudio fake: tom sintético (WAV, 8 kHz) de 20 s, 10 falas contíguas de 2 s (`scripts/eval-fala/desvio-de-pausa.mjs`).
- Chromium headless (Playwright), tela de Análise com a flag `frase_por_frase` ligada por `page.route('**/api/flags')`.
- Modo: 1 repetição, pausa de repetir 0,5 (a máquina chama `pause()` ao fim de cada fala e segue sozinha).
- 10 frases por rodada, 3 rodadas; as 30 amostras entram no p50/p95.
- Parar na régua reprovada: se p95 > 150 ms, o desenho passa a parar um quadro antes do fim (design) e a régua é repetida.
