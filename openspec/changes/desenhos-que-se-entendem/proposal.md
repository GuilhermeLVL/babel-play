> **Desenhos que se entendem sem ler:** as palavras mais comuns de Alice ganham desenho novo, a palavra errada sai do desenho certo e a
> frase decide se o desenho serve. Pedido do dono de 29/12/2026.

## Why

O dono notou que alguns desenhos "não são intuitivos" e pediu para entender por quê. Olhando os 1.198 desenhos em uso sem ler a palavra, 74
não se entendiam, quase todos de ideia ou ação: "keep" era um coração num pote, "turn" um velocímetro. Outros eram bons, mas
apareciam para a palavra errada ("bank", em Alice, é a beira do rio).

## What Changes

- 14 desenhos novos (find, turn, want, put, wonder, hold, low, stand, kind, improve, forget, curious, interesting, know), nos dez idiomas.
  Só entrou o que ganhou do antigo num teste cego. "Go", "first", "best", "live" e "up" ficam com o desenho que tinham.
- "Never", "why", "use" e "keep" ficam sem desenho: nenhuma ideia foi reconhecida.
- 24 desenhos perdem as palavras que não mostram (as ofensas do palhaço, os continentes do globo, "logo" e "antes" da ampulheta).
- A frase é lida antes de escolher (`src/core/sinal/sentidoDaPalavra.ts`), por enquanto só em inglês.

Fora daqui: os outros desenhos da lista de 74 e o teste com alunos.

## Impact

- Arquivos estáticos e cliente. Nenhuma rota, cota, IA nem dado novo.
- Reverter: voltar `public/sinal/` e a chamada de `emOutroSentido`.
