# Design: legenda flutuante v2 (modo estudo)

## Peças

```
LiveCapture ── useFlag(legenda_flutuante_v2) ──> useJanelaFlutuante({ v2, quest })
   │                                                │
   │  desligada: LegendasFlutuantes (Document PiP)  │  ligada:
   │             LegendaFlutuanteDoPrototipo        │   Document PiP  → <LegendaEstudo encaixe="janela">   (lazy)
   │             (painel)                           │   sem PiP       → <LegendaEstudoNoApp celular?>      (lazy, portal)
   └────────────────────────────────────────────────┘
core/legendas/legendaEstudo.ts (puro): P/M/G, falas na lista, letra, controles do topo (≤ 4), marca da palavra,
                                       palavras da sessão, "está no fim".
lib/legendas/preferenciasDaLegendaEstudo.ts: a escala da letra (chave nos CONJUNTOS por conta).
```

- **Caminho**: com a v2, Quest e tela estreita (`max-width: 719.98px`) vão para o caminho `painel`; o resto segue
  `caminhoDaJanela`. O botão da captura ganha `q-fica` (fica na faixa compacta, só o ícone) e o Quest passa a tê-lo.
- **Abertura**: a Document PiP abre no último tamanho guardado do formato `estudo` ou em 480×270 (M), já com a lista (sem a
  abertura baixa de 96 px da v1). O tamanho segue guardado por `guardarTamanho`.
- **Tamanho**: medido na própria caixa (`ResizeObserver` da janela dona, como a v1): P abaixo de 400×220, G a partir de 600×320.

## Nada pisca

Cada fala é um `<li>` com chave pelo id; o original é dividido em pedaços (`texto.split(/(\s+)/)` + `palavrasDoPedaco`), e cada
palavra é um `<span>` com chave pelo ÍNDICE do pedaço. O texto que cresce só acrescenta nós; a palavra corrigida troca só o texto
do seu nó; a cauda provisória (`original` depois de `confirmado`) só troca a classe `le-prov`. A v1 punha a cauda num `span`
separado, e a palavra que passava a confirmada era desmontada e remontada. Teste: as referências dos nós não mudam enquanto a fala
cresce, é corrigida e fecha.

## Rolagem com âncora

A lista segue o fim (`scrollTop = scrollHeight` a cada quadro) enquanto a pessoa não rola. Rolar para cima (fora da folga de 24 px)
para de seguir e marca quantas falas fechadas havia; as que chegam depois viram "N novas ↓", numa linha própria embaixo da lista
(não cobre texto). Pausar congela as falas à vista (a captura continua) e conta do mesmo jeito; continuar e `End` voltam ao fim.
Com texto acima (a fala longa, a anterior), a borda de cima esmaece (`mask-image`), e a barra de rolagem mostra o resto: a fala
nunca é cortada sem aviso.

## Topo e menu

No máximo quatro botões (36 px; 44 px no toque e no celular): pausar, palavras (só onde as palavras não estão à vista), mais e
fechar. O "Mais" tem a letra (− 100% +), "Voltar ao Frasy" (só na Document PiP: `window.focus()` da janela do app; o Chrome pode
ignorar sem gesto, então fica [R]) e os atalhos escritos. O aviso do salvar ocupa o lugar da legenda das marcas, no topo.

## Teclado

Na Document PiP o ouvinte fica no documento da janela (o foco costuma ficar no `body` dela). Dentro do app, só na própria caixa:
o Espaço da página continua da página.

## Acessibilidade

`role="region"` na raiz, `role="log"` com `aria-live="off"` na lista e uma região `polite` que anuncia só a fala que FECHA; a
cauda provisória nunca é anunciada. As marcas são forma (pontilhado, tracejado, contínuo) além da cor; `forced-colors` usa
`CanvasText`. Pausada, o ponto do estado vira quadrado.

## Cores

Tokens do app (`--canvas`, `--surface`, `--ink`, `--accent`, `--good`, `--warn`, `--border-subtle`, Archivo e Inter). A tradução
é o tom quente do acento misturado à tinta (`color-mix`), um no claro e outro no escuro.

## Alternativas descartadas

- **Reaproveitar `LinhaDaLegenda`**: ela separa a cauda num `span` próprio (remonta palavras) e traz as ações da fala por cima
  do texto (S1-2).
- **Trocar `LegendasFlutuantes` por dentro, com `if (v2)`**: misturaria os dois desenhos num arquivo de 880 linhas e levaria o
  código novo para o pacote da v1; um componente à parte, sob demanda, deixa a flag desligada idêntica e o JS inicial no teto.
