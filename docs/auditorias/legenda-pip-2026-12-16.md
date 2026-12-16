# Auditoria: legenda flutuante na Picture-in-Picture (16/12/2026)

Escopo: a Document PiP de legendas (v2 "Modo estudo", flag `legenda_flutuante_v2`, **ligada em produção**, conferido em
`GET https://frasy.com.br/api/flags`) e os caminhos alternativos (PiP de vídeo no Safari, painel no Firefox/celular). Esta
auditoria não muda código do app: aqui estão as causas, as evidências e as recomendações.

Evidências em `docs/auditorias/legenda-pip-2026-12-16/` (as fotos `NN-*` são as principais; `C-`..`G-` são estados e tamanhos;
`medidas.json` tem as medições de cada foto).

## Resumo

A janela sem estilo **não é regressão nova**: o conserto de 29/11 nunca valeu no HTML que a produção serve. O build público
(com login e Supabase) liga o "esqueleto do Início", e esse plugin **tira a folha principal do app (`index-*.css`) do
`<head>` e a põe no `<body>`**. A `prepararJanela` só copia (e só observa) o `<head>`. Por isso a folha com os tokens
(`--canvas`, `--font-body`…), o Tailwind (`h-screen`) e o `@font-face` da Inter não chegam à PiP. O resto do quadro do dono
vem disso: fonte Times, fundo branco, altura que desaba para 30 px e a legenda que cai no modo "faixa".

Reproduzido na produção real (Chromium com interface, Document PiP de verdade, sem login) e isolado num teste A/B no build
local: a única diferença entre a janela com e sem estilo é onde fica o `<link>` do `index-*.css`.

## Causas raiz

### 1. A folha principal fica no `<body>` em produção, e a cópia só lê o `<head>` (causa do sintoma)

- `scripts/vite/esqueletoDoInicio.ts:163-174` (`comEsqueleto`, desde `ce2eee80`, 17/11) "leva a folha de estilo do app para
  depois" do `#root`, para não bloquear a primeira pintura no 4G. O plugin só liga com `VITE_AUTH_REQUIRED=1`, com
  `VITE_SUPABASE_URL` definido e fora da edição estática (`vite.config.ts:166-170`). Ou seja, liga em produção e no staging,
  e fica desligado no build local, no `dev:local` e na CI.
- `src/lib/legendas/janelaDoNavegador.ts:165` copia só `origem.head.querySelectorAll('style, link[rel~="stylesheet"]')`.
  `:223` observa só `origem.head`. O `<link>` do `index-*.css` no `<body>` nunca é copiado nem acompanhado.
- Evidência (produção, `https://frasy.com.br/app/capturar`, anônimo):
  - o HTML servido tem `<link rel="stylesheet" crossorigin href="/assets/index-CtYCr1he.css">` na linha 33, **dentro do
    `<body>`**, depois do `<script src="/assets/esqueleto-….js">`;
  - na PiP aberta pelo clique em "Legendas flutuantes", 21 folhas foram copiadas como `<style>` e **nenhuma é o `index-*.css`**.
    O resultado medido: `body` em `Times`, `--canvas` vazio, `.le-raiz` com 30 px de altura
    (`01-producao-pip-sem-estilo.png`, igual à captura do dono `00-captura-do-dono.png`).
- A/B no mesmo build local (servido em modo produção): com o `<link>` no `<head>`, a PiP sai com Inter, `--canvas: #e6e2d6`,
  altura cheia e modo `medio` (`02-ab-css-no-head.png`). Basta mover esse mesmo `<link>` para depois do `#root`, como faz o
  esqueleto, e o resultado é Times, `--canvas` vazio, 30 px, modo `faixa` e os 6 botões do topo fora da área
  (`03-ab-css-no-body.png`, `04-ab-css-no-body-1160x440.png`, `medidas.json` → `B-css-no-body-parada`).

### 2. Por que "voltou": o conserto de 29/11 foi validado onde o bug não existe

- O diagnóstico de 29/11 ("a janela tinha de baixar o `<link>`") estava errado. Antes do conserto, a cópia já era só do
  `document.head` (diff de `8ee8d444`: `document.head.querySelectorAll('link[rel="stylesheet"], link[rel="preconnect"], style')`).
  No staging, o esqueleto já estava ligado desde 17/11, então o `index-*.css` já faltava pelo mesmo motivo. Trocar `<link>`
  por `<style>` não mexeu na causa.
- `tests/e2e/legenda-pip-real.e2e.ts:18` diz que, contra "um `npm run build` servido", o teste "é a regressão exata". Mas o
  build local não liga o esqueleto (falta `VITE_AUTH_REQUIRED=1` e Supabase), então o `index-*.css` fica no `<head>` e o teste
  passa. `legenda-pip.e2e.ts` e `legenda-flutuante-v2.e2e.ts` usam a PiP simulada por `<iframe>`. Ali o iframe é de mesma
  origem e as medições rodam também em build sem esqueleto. `tests/prepararJanela.test.ts` só monta folhas no `<head>`.
  Nenhum teste reproduz o HTML de produção.

### 3. Sem a folha principal, nada tem reserva: a falha é total, não parcial

- `src/components/DocumentPiP.tsx:42`: o contêiner da janela depende do Tailwind (`w-screen h-screen overflow-hidden relative`).
  Sem a folha, a altura vira `auto`, a `.le-raiz` (`height: 100%`) mede 30 px e a `LegendaEstudo` lê essa medida
  (`LegendaEstudo.tsx:257-274`). Com isso, `modoDaJanela` decide **faixa** (`legendaEstudo.ts:164`, altura ≤ 120). Por isso o
  dono vê só uma tira, a pílula "Captura parada" quebrada em duas linhas (`legendaEstudo.css:723-731`, `max-width: 104px`) e
  os controles fora da área.
- `DocumentPiP.tsx:40` e `useJanelaFlutuante.tsx:455`: o fundo do `body` é `var(--canvas)` sem valor de reserva. Sem o token,
  o fundo fica branco.
- `legendaEstudo.css:29` e outros: `font-family: var(--font-body)` sem reserva. Sem o token, a fonte cai na padrão do
  navegador (Times).

### 4. O tamanho e a posição de abertura não são do app (contribui para o "estranho")

- O app pede 480×270 (`ABERTURA_DO_ESTUDO`, `legendaEstudo.ts:15`) ou o último tamanho guardado
  (`LIMITES.max` = 2400×1600, `janelaFlutuante.ts:43`). Na captura do dono, a janela tem cerca de 1160 px de largura e cobre a
  própria aba do app. Dois fatores possíveis: o Chrome reaproveita o tamanho e a posição da última PiP da origem, a menos que
  se peça `preferInitialWindowPlacement: true` no `requestWindow`; e um tamanho grande guardado em
  `babel.legendasFlutuantes.tamanhos`. Não consegui medir o tamanho nativo pelo Playwright, porque ele aplica o viewport à
  página da PiP. Este item fica **[R]** (conferir no Chrome do dono: `localStorage['babel.legendasFlutuantes.tamanhos']`).

### Itens do print que não são da PiP

- O tooltip "Abre uma janela que fica por cima de tudo (Alt+L)" é o `title` nativo do botão da página
  (`LiveCapture.tsx:2467` e o `q-fica` da faixa de controles). O cursor estava sobre o botão no clique, a PiP abriu por cima e
  o tooltip do sistema ficou à vista.
- O botão "…r captura" é o "Iniciar captura" da página, atrás da PiP (a janela começa em x≈184 px e corta o botão).
- O botão rosa de tradução à direita **não é do Frasy**. Ele não aparece nas fotos da PiP no Chromium limpo, sem extensões
  (`01`–`04`), e não há esse componente no app. É uma extensão de tradução que injeta um botão lateral também no documento da
  PiP. Vale para o desenho: extensões podem injetar DOM e CSS na janela, então o layout não pode depender de "nada mais no
  `body`".

## Problemas de UX (com o CSS chegando, build local; fotos `C-`..`G-`)

Com o estilo carregado, a v2 funciona. Nas medições, nenhum controle fica fora da área em 320×180, 480×270, 640×360, 300×600
e 900×120. Os problemas abaixo são de desenho e de estados.

1. **Estado "Captura parada" sem saída** (`C-parada-*`): a janela diz "A captura está parada" e não oferece "Iniciar" nem
   "Voltar ao Frasy" à vista (o "Voltar" fica escondido no "Mais"). Quem abre a PiP antes de começar, como o dono, fica num
   beco sem saída.
2. **Erros não chegam à janela**: modelo que não baixou, permissão de microfone ou de tela negada e cota esgotada aparecem na
   página (ex.: "Não foi possível preparar o modelo" em `05-producao-pagina-erro-do-modelo.png`), mas a PiP mostra só "A captura está parada". Não
   existe estado de erro na `LegendaEstudo` nem no `EstadoVazio`.
3. **Pílula de estado quebrando** na faixa parada (`C-parada-900x120.png`): "Captura parada" em duas linhas dentro de uma
   caixa de 104 px.
4. **A faixa corta a fala no meio sem reticências** (`F-falas-900x120.png`: "So what I was trying to say before we got" /
   "Então, o que eu estava tentando dizer antes"). Na faixa não há controle à vista (a pílula só aparece com o mouse) e o
   fechar fica só no X do navegador.
5. **Janela pequena mostra só a tradução** (`F-falas-320x180.png`, `F-falas-240x140.png`): numa fala longa, o original sai
   por cima e a lista fica ancorada no fim da tradução. Para quem estuda o idioma, o original é a parte principal.
6. **Em 240×140, o "Fechar" fica fora da área** com a captura parada (`medidas.json` → `C-parada` 240x140: `fora: ["Fechar as
legendas flutuantes"]`), e sobram 4 ícones de 36 px num topo de 240 px.
7. **Hierarquia do topo**: "Ao vivo" + a legenda das marcas ("nova", "aprendendo", "você sabe") ocupam o topo mesmo quando
   nenhuma palavra está marcada (`F-falas-640x360.png`). Em G, a coluna "Palavras desta sessão" ocupa ~30% da largura com um
   texto de instrução enquanto está vazia.
8. **Letra pequena para ler de longe, por cima de vídeo**: 16/15 px (G: 17,5/16), com mínimo de 14 px
   (`legendaEstudo.ts:49-56`). A letra só cresce com o tamanho da janela no modo faixa. Em 640×360 sobra área e o texto
   continua em 16 px.
9. **Contraste da fala anterior**: a fala anterior aparece desbotada sob o topo (`F-falas-480x270.png`, a linha cortada no
   alto) e fica ilegível. No escuro (`G-falas-escuro-*`), a tradução em laranja sobre `#17130f` passa no contraste, mas a fala
   "antiga" esmaecida não.
10. **Rolagem**: a barra de rolagem nativa (8 px) aparece dentro de uma janela de 240–320 px e compete com o texto.
11. **Atalhos invisíveis**: Espaço, ←/→, H, ?, + e − só existem na ajuda dentro do "Mais". O Alt+L fecha a janela também de
    dentro dela, sem confirmação.
12. **Acessibilidade e idioma**: o documento da PiP não recebe `lang`/`dir` nem `<title>` (`prepararJanela` copia tema e
    classes, `appearanceSync.ts:97` não inclui `lang`/`dir`). Com a interface em árabe, a moldura sai em LTR, e o leitor de
    tela pronuncia a janela no idioma padrão. A barra da PiP mostra só "frasy.com.br".
13. **Tema**: a v2 tem tema próprio (claro, escuro, do app). Sem a folha principal, nenhum dos três funciona, porque todos
    dependem dos tokens do `index-*.css`.
14. **Abre por cima do próprio app**: a janela tem o tamanho e a posição da última PiP e cobre o botão "Iniciar captura" e
    a página. Esse é o primeiro contato, e o dono descreveu como "estranho, pouco usual".

## Problemas por caso de uso

- **Chamada de vídeo (Meet/Zoom)**: a PiP fica sobre a grade de rostos. A faixa (≤120 px) é o formato certo, mas corta a fala
  e não tem controles à vista. Erros de captura da aba, como compartilhamento interrompido, não aparecem na janela. O
  histórico (H) pede gesto para crescer a janela.
- **Filme/série**: o formato ideal é a faixa larga e baixa no rodapé. Hoje: corte sem reticências, letra que só cresce na
  faixa, fala longa trocada antes de terminar a leitura (a fila da faixa pula para a penúltima com atraso), e nenhum ajuste de
  fundo translúcido (a PiP não fica transparente, o que é limite do navegador e está dito em `PainelDaLegenda.tsx:75`).
- **Jogo**: tela cheia exclusiva esconde a PiP em alguns jogos (limite do sistema). Na janela, os ícones de 36 px no canto são
  difíceis de acertar com o jogo rodando. O Alt+L pode colidir com atalhos de jogo.
- **Aula/podcast**: fala longa e contínua. Nas janelas pequenas sobra só a tradução (item 5). A coluna de palavras vazia em G
  rouba espaço. O histórico com busca é o ponto forte e fica escondido atrás da tecla H.

## Recomendações priorizadas

**P0, conserto do sintoma (pequeno, um PR):**

1. `prepararJanela`: copiar as folhas de **todo o documento** (`origem.querySelectorAll('style, link[rel~="stylesheet"]')`,
   na ordem do documento) e observar `origem.documentElement` (com `subtree`), não só o `head`. Alternativa mais robusta:
   iterar `origem.styleSheets` (a ordem da cascata do próprio navegador) e usar o `ownerNode` para acompanhar.
2. Reservas que não dependem de folha nenhuma: `DocumentPiP` com contêiner em **estilo inline** (`position:fixed; inset:0;
overflow:hidden`) em vez de classes Tailwind; fundo do `body` com cor concreta (lida por `getComputedStyle` da página na
   abertura) em vez de `var(--canvas)`; `font-family` com reserva (`var(--font-body, system-ui, sans-serif)`) nas regras da
   `.le-raiz`.
3. Teste que pega o bug: um e2e com a Document PiP real contra um HTML **com o esqueleto ligado** (build com
   `VITE_AUTH_REQUIRED=1` + Supabase fictício, ou aplicar `comEsqueleto` ao `dist/index.html`), que verifica na PiP:
   `getComputedStyle(body).fontFamily` contém "Inter", `--canvas` não vazio e `.le-raiz` com a altura da janela. Mais um
   teste unitário do `prepararJanela` com `<link>` no `<body>`.
4. Guarda em tempo de execução: depois de `prepararJanela`, se `--canvas` vier vazio na janela, registrar falha (telemetria
   anônima) e aplicar um tema mínimo inline. Uma janela sem estilo nunca deve passar em silêncio de novo.

**P1, estados e primeiro contato:** 5. Estado parado com ação: "Iniciar captura" e "Voltar ao Frasy" à vista na janela, ou não abrir a PiP antes de a captura
começar e oferecer "abrir ao começar". 6. Estados de erro na janela: permissão, modelo, cota e compartilhamento encerrado, cada um com uma ação. 7. `requestWindow({ width, height, preferInitialWindowPlacement: true })` na primeira abertura da sessão, e `LIMITES.max`
menor (ex.: 1200×700) para não abrir cobrindo a tela. 8. `lang`, `dir` e `<title>` ("Legendas · Frasy") no documento da PiP.

**P2, desenho (redesenho "adaptativo e amigável"):** 9. A letra acompanha a janela em todos os modos (`clamp` pela altura e largura), com mínimo de 16 px e alvo de 20–28 px em
janelas médias e grandes. 10. Janela pequena: original sempre visível (as duas línguas com corte por reticências e "ver tudo"), nunca só a tradução. 11. Faixa: reticências no fim da linha, tempo mínimo de leitura por fala, pílula de estado sem quebra e o fechar acessível
pelo teclado. 12. Esconder a legenda das marcas e a coluna de palavras enquanto estão vazias; uma dica curta dos atalhos na primeira
abertura.

## Requisitos técnicos para qualquer redesenho na Document PiP

- **CSS que chega**: a janela é um `about:blank` sem folhas. Tudo o que ela precisa tem de ser copiado do documento **inteiro**
  (cabeça e corpo, na ordem da cascata), incluindo `@font-face`, `@layer` e as folhas sob demanda que entram depois. A CSP da
  página vale na janela (hoje `style-src 'self' 'unsafe-inline'`: `<style>` copiado é permitido). Se um dia sair o
  `unsafe-inline`, a cópia por `<style>` quebra e será preciso `adoptedStyleSheets` (construir `CSSStyleSheet` na janela) ou
  nonce.
- **Sem dependência frágil**: o esqueleto da janela (contêiner, fundo, fonte) não pode depender de Tailwind nem de token sem
  reserva. Use estilo inline ou uma folha mínima própria da PiP, injetada antes de tudo.
- **Fontes**: a Inter vem do `@font-face` do `index-*.css`. Também copiar as `FontFace` carregadas (já feito) e ter uma pilha
  de reserva (`system-ui`).
- **Tamanhos**: nada pode quebrar de 160×80 (o `LIMITES.min`) até 2400×1600. Projetar e testar pelo menos 240×140, 320×180,
  480×270, 640×360, 900×120 (faixa), 300×600 (alto) e 1200×700. Sem controle fora da área, alvos de 36 px no mouse e 44 px no
  toque, e o fechar sempre alcançável (também pelo Esc).
- **Medida e eventos**: `ResizeObserver` e `resize` **da janela da PiP** (já feito). `requestWindow` e `resizeTo` só no gesto.
  O `pagehide` da janela avisa o fechamento. Teclado no `document` da janela.
- **Foco**: a PiP recebe o foco ao abrir. Atalhos não podem roubar teclas de quem está em outro app (só valem com a PiP em
  foco), e "Voltar ao Frasy" depende de `window.focus()` (o Chrome pode ignorar sem gesto).
- **Extensões**: extensões podem injetar DOM e CSS na janela. O layout precisa resistir a filhos estranhos no `body`
  (posicionar a raiz por `fixed`/`inset`, não pelo fluxo).
- **Fallbacks**: Safari usa PiP de vídeo (canvas → `captureStream`, só leitura, `legendaEmVideo`) e precisa do mesmo cuidado
  com letra e corte. Firefox e celular usam o painel dentro da página (`LegendaEstudoNoApp`). Os três precisam dos mesmos
  estados (parada, erro, ouvindo, sem som).
- **Testes**: um e2e com a Document PiP real **contra o HTML de produção** (esqueleto ligado) entra no portão antes de mexer
  na janela. A PiP simulada por `<iframe>` não reproduz o isolamento de CSS.

## Como reproduzir

1. `npx vite build` (sem `VITE_AUTH_REQUIRED`: o esqueleto fica desligado) e subir em modo produção:
   `SECRET_KEY=<aleatório> TRUST_PROXY=false SELF_HOST=1 NODE_ENV=production AUTH_REQUIRED=0 DATABASE_URL=pglite:/tmp/x PORT=3177 node node_modules/tsx/dist/cli.mjs server.ts`.
2. Playwright, Chromium com interface (`headless: false`), `/api/flags` interceptado para ligar `legenda_flutuante_v2`, abrir
   `/capturar` e clicar em `button[data-px=flutuante]`. A janela aparece como uma nova `Page` do contexto, e
   `documentPictureInPicture.window` dá o documento para medir.
3. Para ver o bug: antes do clique, mover o `<link href*="/assets/index-">` para depois do `#root`, como o esqueleto faz. Ou
   abrir `https://frasy.com.br/app/capturar` sem login e clicar no mesmo botão.
4. Limite: o Playwright aplica o viewport do contexto à página da PiP, então o tamanho nativo da janela não se mede por ele.
   As fotos por tamanho usam `setViewportSize` na página da PiP.
