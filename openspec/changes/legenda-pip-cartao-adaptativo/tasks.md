> Fatias pequenas, cada uma com o seu teste. A CI não abre a Document PiP real em todos os casos: onde marcado [manual], a
> conferência no Chrome real (Document PiP de verdade) fica registrada no PR com fotos em `docs/auditorias/`.
> Tamanhos-alvo: 240×120, 360×200, 480×270, 320×560, 800×450 e 1200×700. Cenários: chamada, filme/série, jogo, aula.

## 1. Flag

- [ ] 1.1 `legenda_pip_cartao`: sementes PG e SQLite (próximos números livres na `main`, reconferidos antes do push; desligada,
      `regras = '{}'`, idempotentes, com snapshot e journal), constante `FLAG_LEGENDA_PIP_CARTAO` em `src/core/planos.ts`,
      `PainelFlags` (sensível), `docs/flags.md` e a contagem do baseline PG. Verificar: `tests/legenda-pip-cartao-flag.test.ts`,
      `npm run migracoes:conferir`, `tests/integration/schema-pg-baseline.test.ts`.

## 2. Núcleo puro (`src/core/legendas/legendaCartao.ts`)

- [ ] 2.1 `formaDoCartao(tamanho)` e a constante das faixas (tira/quadrado/coluna/grande). Verificar:
      `tests/legendaCartao.test.ts` (os 6 tamanhos-alvo e as bordas de cada faixa).
- [ ] 2.2 `parDaFala(falas)`: a fala do cartão com a própria tradução (ou reserva "…"), nunca a de outra; `historicoSemRepetir`.
      Verificar: unidade com falas fora de ordem, tradução atrasada e parcial.
- [ ] 2.3 `estadoDaJanela(entrada)` com a prioridade (erro > parada > permissão > sem internet > sem som > ouvindo > ao vivo) e
      os códigos de motivo. Verificar: unidade, uma linha por estado e as combinações.
- [ ] 2.4 `rotuloDoFalante`, `politicaDeAnuncio(cenario, preferencia)` e `cinemaLigado(cenario, preferencia)`. Verificar: unidade.

## 3. Componente (`LegendaCartao.tsx` + `legendaCartao.css`, lazy)

- [ ] 3.1 Esqueleto: raiz `fixed; inset: 0` com `container-type: size`, grid com faixas reservadas, as quatro formas, disco
      com nível do som. Verificar: `tests/legendaCartao.test.tsx` (render por forma) e teste que confere que os números das
      `@container` no CSS batem com a constante de 2.1.
- [ ] 3.2 Par e corte: texto ancorado no topo, `line-clamp` com reticências, "ver tudo", reserva da tradução. Verificar:
      e2e de medidas (seção 5) sem linha cortada no topo e com 1 tradução visível em 240×120.
- [ ] 3.3 Letra do A nas duas línguas com piso de 16 px na tradução, multiplicada pela escala. Verificar: e2e de medidas
      (`font-size` computado nos 6 tamanhos, escala mínima e máxima).
- [ ] 3.4 Palavras sem piscar (reaproveitar a divisão da v2), cartão da palavra sem cobrir a linha. Verificar: unidade (nós
      estáveis) e e2e geométrico.
- [ ] 3.5 Histórico com "N novas" (coluna/grande) e por cima (tira/quadrado), barra fina. Verificar: unidade (contagem, `End`,
      sem repetição) e e2e em 320×560.
- [ ] 3.6 Modo cinema (cenário `media`, preferência no "Mais", tempo de leitura, sumir no silêncio, controles que empurram).
      Verificar: unidade com relógio falso e e2e no cenário `media`.
- [ ] 3.7 Estados: parada, cota, modelo, compartilhamento encerrado, permissão, sem internet, sem som, cada um com a ação. Textos
      revisados com `copy-br-etica` (cota). Verificar: unidade por estado e e2e em 240×120 com a ação dentro da janela.
- [ ] 3.8 Acessibilidade: `lang` por trecho, anunciador com a política, ordem de Tab, roving tabindex no histórico, alvos,
      `prefers-reduced-motion`, `forced-colors`. Verificar: unidade (ordem e número de paradas com 3 e 30 falas) e axe no e2e.
- [ ] 3.9 Preferências novas (cinema, anúncios) no armazém por conta da v2. Verificar:
      `tests/armazens-do-aparelho-da-conta.test.ts`, `tests/seguranca/chaves-locais-por-conta.test.ts`.

## 4. Integração

- [ ] 4.1 `useJanelaFlutuante({ cartao })`: escolhe o `LegendaCartao` (janela e painel) com as duas flags; repassa cenário,
      estado e motivo da captura (código) e as ações (iniciar, tentar de novo, compartilhar, voltar). Desligada = v2 (snapshot).
      Verificar: `tests/legendaCartaoJanela.test.tsx`, `tests/useJanelaFlutuante.test.tsx`.
- [ ] 4.2 `LiveCapture`: motivo de parada como código (cota, modelo, `track.onended`, permissão), sem texto livre. Verificar:
      unidade do mapeamento e o teste existente da captura.
- [ ] 4.3 `janelaDoNavegador.ts`: `lang`/`dir`/`<title>` no documento e teto 1200×700 do tamanho do cartão (só com a flag).
      Verificar: `tests/prepararJanela.test.ts` e unidade do `requestWindow` com tamanho guardado 2400×1600.
- [ ] 4.4 `LegendaEmVideo` (Safari): par da mesma fala, tradução ≥ 16 px na escala do canvas, reticências (só com a flag).
      Verificar: unidade do desenho do quadro (texto e medidas lidos do canvas falso).
- [ ] 4.5 Textos em `public/i18n/{en,es,ar}.json` e `npm run i18n`. Verificar: portões de i18n da CI.
- [ ] 4.6 Rede: teste que a sessão com o cartão não faz requisição nova em relação à flag desligada (sem IA, sem telemetria de
      conteúdo). Verificar: e2e com contagem de `request` na página e na janela.

## 5. Verificação

- [ ] 5.1 e2e de medidas no painel (`tests/e2e/legenda-cartao.e2e.ts`): os 6 tamanhos × 4 cenários × claro/escuro; controles
      dentro, sem rolagem lateral, tradução ≥ 16 px, nada por cima do texto (`elementsFromPoint`), alvos ≥ 24 px.
- [ ] 5.2 e2e com a Document PiP real (`legenda-pip-real.e2e.ts` e `legenda-pip-esqueleto.e2e.ts` com a flag), contra HTML com o
      esqueleto ligado.
- [ ] 5.3 [manual] Chrome real com Document PiP: os 6 tamanhos, os estados de erro provocados (cota, modelo, parar de
      compartilhar), "Voltar ao Frasy", abertura sem cobrir o app, leitor de tela (VoiceOver) numa chamada. Fotos no PR.
- [ ] 5.4 WebKit (`playwright.webkit.config.ts`): PiP de vídeo e painel. Firefox: painel com o cartão [manual se não houver
      projeto Firefox na CI].
- [ ] 5.5 `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` (o chunk do cartão fora do JS inicial) e `npx knip`.
- [ ] 5.6 Teste com um adolescente numa chamada e num episódio (pedido da avaliação), antes de o dono ligar a flag.
