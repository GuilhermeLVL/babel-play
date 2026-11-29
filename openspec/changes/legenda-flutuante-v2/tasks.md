## 1. Flag

- [x] 1.1 `legenda_flutuante_v2`: sementes PG 0068 e SQLite 0100 (desligada, `regras = '{}'`, idempotentes, com snapshot e
      journal), constante `FLAG_LEGENDA_FLUTUANTE_V2` em `src/core/planos.ts`, `PainelFlags` (sensível), `docs/flags.md` e a
      contagem do baseline PG (63). `FLAGS_LIGADAS_NO_DEV=legenda_flutuante_v2` liga no dev. Verificar:
      `tests/legenda-flutuante-v2-flag.test.ts`, `npm run migracoes:conferir`.

## 2. Núcleo

- [x] 2.1 `src/core/legendas/legendaEstudo.ts`: P/M/G, falas na lista (2 na pequena), letra (mínimo 14 px), controles do topo
      (≤ 4), marca da palavra (força ou etiqueta), palavras da sessão, "está no fim". Verificar: `tests/legendaEstudo.test.tsx`.

## 3. Componente

- [x] 3.1 `LegendaEstudo` (lista, marcas, cauda sem piscar, "N novas", pausar, gaveta/coluna/fichas, menu, teclado, anúncio só
      da fala fechada, legenda segura) e `LegendaEstudoNoApp` (caixa no canto ou faixa do celular acima dos controles da
      captura). Verificar: `tests/legendaEstudo.test.tsx`.
- [x] 3.2 A escala da letra num armazém por conta (`frasy.legendaFlutuanteV2` nos CONJUNTOS). Verificar:
      `tests/armazens-do-aparelho-da-conta.test.ts`, `tests/seguranca/chaves-locais-por-conta.test.ts`.

## 4. Integração

- [x] 4.1 `useJanelaFlutuante({ v2, quest })`: Document PiP com a v2 (480×270 ou o último tamanho), caminho dentro do app no
      celular, Quest, tela estreita e navegador sem PiP; código sob demanda. Desligada = hoje (snapshot). Verificar:
      `tests/legendaFlutuanteV2Janela.test.tsx`, `tests/useJanelaFlutuante.test.tsx`.
- [x] 4.2 `LiveCapture`/`CapturaDoPrototipo`: o botão fica na faixa compacta (só o ícone) e no Quest, com a flag.
- [x] 4.3 Textos novos em `public/i18n/{en,es,ar}.json` e `npm run i18n`.

## 5. Verificação

- [x] 5.1 e2e `tests/e2e/legenda-flutuante-v2.e2e.ts`: Document PiP simulada (iframe) em P/M/G no desktop-1280 (nenhum controle
      fora, ≤ 4, alvos ≥ 36 px, fala longa rola com aviso, pequena com 2 falas, palavra salva, "N novas", teclado, menu); sem PiP
      no computador; celular mobile-375 (botão à vista, faixa acima do Encerrar, fichas, alvos de 44 px, sem rolagem de lado).
- [ ] 5.2 **[R]** No Chrome real (Document PiP): tocar a palavra na janela e salvar; "Voltar ao Frasy" traz a aba do app.
- [ ] 5.3 **[Dono]** Decidir se liga a flag (staging primeiro).

## 6. V2 premium (29/11/2026)

- [x] 6.1 Causa raiz da PiP sem estilo: `prepararJanela` leva o CSS como texto, na ordem, com a folha tardia e as fontes.
      Verificar: `tests/prepararJanela.test.ts` (falhava antes), `tests/e2e/legenda-pip-real.e2e.ts` (Document PiP real).
- [x] 6.2 Modos pelo formato (faixa, alto, compacto, médio, completo), pílula da faixa, tempo de leitura, ← →. Verificar:
      `tests/legendaV2Premium.test.tsx`, e2e real em 1200×90, 800×60, 320×180, 480×270, 640×360 e 360×640, claro e escuro.
- [x] 6.3 Histórico da sessão (busca, copiar, mostrar na legenda), fail-closed por conta, apagado com a sessão. Verificar:
      `tests/legendaV2Premium.test.tsx` (troca de conta com gravação pendente, limpeza dos armazéns, outra aba).
- [x] 6.4 Tema (do app, claro, escuro), "Mostrar", letra da faixa, fundo dentro do app, estado sem som/parada, ajuda (?).
- [ ] 6.5 **[R]** No Chrome real do dono: a janela com estilo no staging; redimensionar até a faixa; histórico na faixa
      (a janela cresce no clique).
