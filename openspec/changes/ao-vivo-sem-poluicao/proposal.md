# Ao vivo sem poluição e troca de tema na hora

## Why

O dono olhou a versão local em 28/12/2026 e achou a tela do Ao vivo poluída, a troca de tema lenta e alguns defeitos no painel
da frase. Medido: toda troca de tema deixava a tela parada por cerca de 4 s, porque a mudança esperava um quadro que o
navegador só desenha depois de recebê-la.

## What Changes

- A troca de tema chega ao documento dentro da própria chamada; o círculo dura 450 ms e o cenário não repete outro efeito.
- No Ao vivo o cenário recua (tela pronta) e quase some (legendando).
- O aviso de que a IA de nuvem está desligada vira uma linha curta, dispensável, só na tela pronta. Ele volta por "Ajustes".
- Menos contornos: "Legenda flutuante", "Ouvir" e "Ideias de resposta" viram texto. A palavra em destaque não se repete na lista.
- Defeitos: pontos soltos entre as palavras, faixa escura no alto do painel da frase, "Ir para a fala atual" por cima da tradução,
  aviso que cobria a primeira legenda, última linha cortada na janela flutuante, caixa visível atrás dos cartões do Estilo.
- "Pronto para conversar" explica o modo uma vez só e não cita mais um botão que ali tem outro nome.

## Impact

- Specs: `visual-sinal`
- Código: `useAparencia.ts`, `revelar.ts`, `CenarioDoTema.tsx`, `AoVivoSinal.tsx`, `AvisoDeNuvemSemConsentimento.tsx`,
  `avisoDeNuvem.ts`, `LegendaEstudo.tsx`, `sinalApp.css`, `sinalTelas.css`, `sinalFolha.css`
