# Temas em forma

> **Uma forma só, muito vazio, grão finíssimo.** Pedido do dono (30/12/2026), depois de ver os lugares vivos: "ficou informação demais na tela e com
> uma pegada bem infantil... muito distante da nossa ideia inicial de ser algo clean e fluido com animações bonitas". Ele viu os 33 temas num
> protótipo com todas as telas e pediu para trazê-los para o app.

## Why

Os lugares vivos (`cena-viva-por-tema`, retirada por esta mudança) enchiam a tela de cenário, com bolinha grande e contada no processador.

## What Changes

- Um motor só (`src/lib/sinal/forma/`): 130 mil grãos na placa de vídeo, num canvas, para **toda** cena de **toda** tela. Forma do tema, gravura,
  palavra e gráfico são os mesmos grãos, que viajam de um para o outro.
- Cada tema tem uma forma (`formas/<tema>.glsl`), cinco objetos do acervo, um jeito de o desenho viver em repouso, a letra dos títulos e o corte dos
  cartões (`styles/temasEmForma.css`).
- Dez temas novos: Noite Estrelada, Grande Onda, Ninfeias, Árvore da Vida, Água-viva, Saturno, Fogueira, Chuva, Vitral e Borboleta. As quatro obras
  que os inspiram são de domínio público.
- Três jeitos novos de viajar: dobra, chuva e pincelada.
- Na conversa a forma vai para o lado de quem fala. Acerto e erro mexem nos grãos.
- Jogar ganha a prateleira "Novos": treze jogos em bolinhas (`public/jogos-tinta/`), em inglês, que ainda não contam no progresso.

## Impact

- Flag `cena_viva` (a mesma, PG 0081 e SQLite 0110), desligada em produção e ligada no `npm run dev:local`. Desligada, tudo volta: palco, letras,
  cartões e a prateleira. Os dez temas novos continuam no catálogo, só com as cores.
- 23 pacotes `@fontsource`; cada letra só é baixada por quem veste o tema. O motor é um pedaço à parte, fora do JS inicial.
