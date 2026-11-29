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

## V2 premium (29/11/2026)

### Causa raiz da janela sem estilo

No build de produção o CSS são `<link rel="stylesheet">`; `prepararJanela` copiava o `<link>`, e a PiP (um `about:blank`)
tinha de BAIXAR cada folha. Pedido que não completa = janela crua ("Times", fundo branco, a captura do dono). Reproduzido na
bancada: com a interceptação de rede do Playwright ligada, os pedidos da PiP ficam presos e a janela sai exatamente assim; no
dev o CSS é `<style>` do Vite e o `<iframe>` simulado não dependia de rede, por isso os testes passavam. Correção: as regras
que a página JÁ carregou vão como `<style>` (com os `url()` absolutos pela URL da folha), na mesma ordem da cascata; a folha
que chega depois (o chunk da v2, HMR) entra quando carrega (até lá, um `<link>` provisório); as `FontFace` carregadas vão
para o `document.fonts` da janela.

### Modos pelo formato (`modoDaJanela`)

| Modo       | Quando                                 | Desenho                                                                                                                                                                                 |
| ---------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `faixa`    | altura ≤ 120, ou ≤ 200 e 5× mais larga | só a fala em exibição, letra que cabe na altura (`letraDaFaixa`), original e tradução numa linha cada (só a tradução abaixo de 76 px); pílula de controles que aparece ao mexer o mouse |
| `alto`     | largura < 520 e altura ≥ 1,25×         | lista inteira numa coluna, gaveta, sem a legenda das marcas                                                                                                                             |
| `compacto` | o P                                    | a fala atual e a anterior                                                                                                                                                               |
| `medio`    | o M                                    | a lista com gaveta                                                                                                                                                                      |
| `completo` | o G                                    | a lista e a coluna de palavras                                                                                                                                                          |

Na faixa a fala só cede o lugar depois do `tempoDeLeitura` (1,5 s + 55 ms/caractere, 2–9 s, contado da última mudança do
texto ou da tradução); o mouse por cima e a pausa seguram; com 3+ falas esperando, pula para a penúltima. A fala que não foi
vista crescendo e não cabe pagina linha a linha (legenda de TV). ← e → navegam pelo histórico; "Ao vivo" e End voltam.

### Histórico da sessão (`lib/legendas/historicoDaSessao.ts`)

Todas as falas fechadas desta captura, na memória e numa chave nos CONJUNTOS por conta, para sobreviver a um recarregar.
Fail-closed: cada gravação confere o dono (marcador da conta) de quando as falas entraram; sem dono nada vai ao aparelho;
guardado de outro dono, sem dono ou com mais de 12 h é apagado ao ler; `EVENTO_DE_ARMAZENS_LIMPOS` e `storage` de outra aba
esquecem a memória e o relógio. Apagado quando a captura começa ou termina e ao sair da tela. Abre por cima (H, botão na
grande, primeiro item do "Mais", pílula da faixa) com busca sem acento e copiar; na faixa a janela cresce no clique e volta ao
fechar. Tocar numa fala a mostra na legenda.

### Tema, o que mostrar e extras

`data-tema` claro/escuro com os tokens Babel em AA (sem atributo = segue o app). "Mostrar": os dois, original, tradução (T).
Letra separada para a faixa. Opacidade do fundo só dentro do app (a janela do sistema é opaca). Estado honesto: "Captura
parada", "Sem som há N s" (a partir de 30 s, de 10 em 10). Ajuda dos atalhos (?). Fica de fora: posição da janela (a API da
Document PiP não deixa escolher; o Chrome lembra) e transparência real na PiP.
