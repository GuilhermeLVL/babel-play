# Legenda mais rápida, janela com imagens e o app em computador fraco (31/12/2026)

## Como foi medido

Legenda: Chrome 159 num Mac de 15 núcleos, som do computador, `whisper-base` no aparelho com WebGPU e tradução do Chrome; a mesma narração (Alice, capítulo 1, 16
falas) antes e depois, com `scripts/perf/latencia-legenda/noChrome.ts`. O tempo vai do fim da fala no som até o texto na tela. Uma rodada por linha.

Página: build de produção no Chromium, processador 4× mais lento e SEM placa de vídeo, `visual_sinal` e `cena_viva` ligadas, os 5 s depois de abrir.

## Legenda

|                                     | original, metade | original, 3 de cada 4 | tradução, metade | tradução, 3 de cada 4 |          pior |
| ----------------------------------- | ---------------: | --------------------: | ---------------: | --------------------: | ------------: |
| antes                               |          1064 ms |               1290 ms |          1065 ms |                     — |       2592 ms |
| antecipada                          |           616 ms |                806 ms |           616 ms |                950 ms |             — |
| antecipada, com corte na respiração |           524 ms |                633 ms |           537 ms |                633 ms | 1637 ms (p95) |
| idem, segunda rodada                |           546 ms |                614 ms |           546 ms |                627 ms | 1346 ms (p95) |

O texto durante a fala crescia a cada 2 s e passou a crescer a cada ~1 s. A narração tem 16 falas: a primeira versão partiu em 20, e com o corte na respiração deu 16
e 17.

- **Antecipar**: o texto do fim da fala (o "final especulativo") vai à tela quando o decode acaba, sem esperar os 800 ms de silêncio que fecham a fala.
- **Corte na respiração**: a fala longa era cortada num tempo fixo, no meio da frase. Agora espera a próxima pausa de 190 ms, com limite.
- **Nuvem em pausa**: com a nuvem indisponível, a captura seguia as regras dela (falas de até 12 s, sem final especulativo). Agora usa as do aparelho.
- **Aba escondida**: com a janela por cima de outra aba, o navegador segura os relógios da página. Os textos passam a andar pelos quadros do detector de voz.

## Página

|                                                     |                antes |               depois |
| --------------------------------------------------- | -------------------: | -------------------: |
| tempo livre do processador em 5 s, Início           |                56 ms |              2635 ms |
| tempo livre do processador em 5 s, Ao vivo          |                66 ms |              2460 ms |
| JS baixado ao abrir o Início (com o que vem depois) |              1024 KB |               892 KB |
| JS que o Ao vivo precisa para abrir                 | 655 KB, 140 arquivos | 611 KB, 133 arquivos |

- **Partículas**: sem placa de vídeo a cena fica parada, desenhada uma vez. Com placa fraca ela perde grãos em até ~2 s e, se nem assim anda, para. Antes, intervalos
  acima de 250 ms não contavam (o aparelho mais lento nunca descia) e, se descer não ajudasse, voltava tudo ao máximo.
- **`three`**: era baixado por todo mundo, mesmo com os temas em forma, que não o usam.
- **Ao vivo**: o que só abre com um toque (painel da frase, idiomas, modelo, microfone, "sua vez") saiu do arquivo da tela e chega com o navegador à toa.

## O que não foi medido

A janela flutuante com a aba escondida, com som de verdade (só os testes automáticos); computador fraco de verdade; celular; Safari; voz humana. O ganho da legenda
vale para o Mac acima: aparelho com decode lento antecipa menos, e a regra é pelo decode medido (`src/core/legendas/antecipacao.ts`).
