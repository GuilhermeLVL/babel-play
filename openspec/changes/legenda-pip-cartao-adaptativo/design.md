# Design: legenda na PiP, cartão adaptativo

Fontes: `docs/prototipos/legenda-pip-src/` (C em `c.css`/`c.js`, letra do A em `a.css`, histórico do B em `b.js`, casca e
estados em `casca.js`), `docs/prototipos/legenda-pip-avaliacao.md` e `docs/auditorias/legenda-pip-2026-12-16.md`.

## Peças

```
LiveCapture ── useFlag(legenda_pip_cartao) ──> useJanelaFlutuante({ v2, cartao, quest })
   │                                              │
   │  desligada: v2 de hoje (LegendaEstudo)        │  ligada (exige o caminho v2):
   │                                              │   Document PiP → <LegendaCartao encaixe="janela">  (lazy)
   │                                              │   sem PiP      → <LegendaCartao encaixe="painel|celular"> (lazy, portal)
   │                                              │   PiP de vídeo → LegendaEmVideo com as regras de letra e par
   └──────────────────────────────────────────────┘
core/legendas/legendaCartao.ts (puro): forma pelo tamanho (só para testes e para o JS que precisa saber), par da fala,
    corte com reticências, letra (piso 16 px na tradução), estado da janela (parada/erro/ouvindo/ao vivo), rótulo do falante,
    política de anúncio, "N novas".
```

`LegendaCartao` reaproveita da v2: `historicoDaSessao.ts`, a divisão em palavras sem piscar (chave pelo índice do pedaço), o
`CartaoDaPalavra`, a consulta e o salvar, e as preferências por conta (`frasy.legendaFlutuanteV2`, ganha campos novos com
padrão; nada de chave nova fora dos CONJUNTOS).

## Formas (container queries)

A raiz é `container-type: size; container-name: fx`, posicionada por `position: fixed; inset: 0` (resiste a DOM injetado por
extensão). As faixas abaixo partem do protótipo C e serão afinadas nas medições:

| Forma      | Quando (container)                 | Desenho                                                                                       |
| ---------- | ---------------------------------- | --------------------------------------------------------------------------------------------- |
| `tira`     | altura ≤ 170 px                    | disco (pausa + nível do som) · original e tradução da fala atual, 1 linha cada · rever · mais |
| `quadrado` | o resto                            | topo fino (disco, estado, ações) · cartão com a fala atual · linha "agora" (parcial)          |
| `coluna`   | proporção ≤ 4/5 e altura ≥ 380 px  | quadrado + histórico com "N novas" embaixo + palavras novas                                   |
| `grande`   | largura ≥ 640 px e altura ≥ 380 px | fala à esquerda; histórico e palavras novas à direita                                         |

O JS não decide layout; `formaDoCartao(tamanho)` existe só para os testes de unidade e para o que precisa saber a forma (ex.: o
número de linhas do corte). As faixas ficam numa constante única usada pelo CSS (custom properties não entram em `@container`,
então o teste confere que os números do CSS e da constante batem).

## Par inseparável e corte

- O cartão mostra UMA fala: o original e a tradução dela. A tradução de uma fala nunca aparece com o original de outra (o "par
  trocado" do A). Enquanto a tradução da fala atual não chega, o lugar dela fica reservado (altura mínima de uma linha, `…`),
  e a anterior não é reaproveitada.
- O texto ancora no TOPO do cartão (fim do buraco entre o nome e a frase do C). O que não cabe é cortado no fim com
  `-webkit-line-clamp` (reticências) e um botão "ver tudo" que abre a fala inteira na área do cartão (rolável, com fechar).
- O número de linhas de cada língua sai da altura disponível; o original tem prioridade, mas a tradução tem sempre pelo menos 1
  linha (2 a partir do quadrado). Em 240×120: original 1 linha, tradução 1 linha, os dois com reticências.

## Letra

Do A, aplicada às duas línguas, multiplicada pela escala da pessoa (`--escala`, − 100% +):

- original: `clamp(18px, 4.1cqw + 2cqh, 34px)`;
- tradução: `clamp(16px, 3.1cqw + 1.4cqh, 26px)` (piso 16 px DEPOIS da escala: `max(16px, …)`);
- na tira, a letra sai da altura (as duas linhas têm de caber com o topo da tira).

O teste mede o `font-size` computado em 240×120, 360×200, 480×270, 320×560 e 800×450 e exige tradução ≥ 16 px e original ≥
tradução.

## Modo cinema

Liga sozinho quando o cenário da captura é `media` (som da aba) e a pessoa não o desligou; dá para ligar e desligar no "Mais"
(preferência por conta). No cinema: sem moldura nem topo (os controles aparecem com mouse ou foco, numa faixa reservada que
EMPURRA o texto para cima, nunca por cima), fala com travessão, texto centrado embaixo, some depois de 1,5 s de silêncio, e a
fala só cede o lugar depois do `tempoDeLeitura` da v2 (1,5 s + 55 ms/caractere, 2–9 s). Fora do cinema, os controles da tira e
do topo ficam sempre à vista.

## Histórico com "N novas"

Do B, no lugar do "Antes" do C: a lista mostra as falas FECHADAS anteriores à do cartão (nunca a do cartão nem a parcial), cada
uma com o par e o rótulo do falante. Segue o fim enquanto a pessoa não rola; rolar para cima congela e conta as que chegam
("3 novas ↓", numa linha própria abaixo da lista). O botão ou `End` voltam. Na tira e no quadrado, o histórico abre por cima
do cartão inteiro (H ou "rever"), como a v2, com fechar e Esc. Rolagem com barra fina (`scrollbar-width: thin`), nunca a nativa
de 8 px numa janela de 240–320 px.

## Faixas reservadas (nada por cima do texto)

Layout em grid com linhas próprias: topo (estado + ações), aviso (toast de letra, "salvo", erro curto), cartão, "agora",
histórico, "N novas". O aviso ocupa a sua linha (altura 0 quando vazio) e empurra; "Continuar" fica no lugar do Pausar (o disco),
nunca sobre as falas. O cartão da palavra abre na linha do histórico (coluna/grande) ou por cima do CARTÃO INTEIRO com fundo
opaco e fechar (tira/quadrado), ancorado de modo a não cobrir a linha da palavra tocada quando abre como balão. O teste
geométrico (`elementsFromPoint` nos retângulos do texto) exige que nenhum controle ou aviso cubra o original ou a tradução.

## Estados

O estado vem de uma função pura, `estadoDaJanela(entrada)`, com prioridade: erro > parada > sem permissão > sem internet > sem
som > ouvindo > ao vivo. Entradas novas no `useJanelaFlutuante`: o motivo de parada que a `LiveCapture` já conhece (cota, modelo,
compartilhamento encerrado pelo navegador `track.onended`, permissão) passa à janela como um código, sem texto livre:

| Estado                     | Mensagem curta (i18n)                | Ação principal                    | Secundária      |
| -------------------------- | ------------------------------------ | --------------------------------- | --------------- |
| parada                     | "A captura está parada"              | Iniciar captura (gesto na janela) | Voltar ao Frasy |
| cota esgotada              | "Seus minutos de hoje acabaram"      | Voltar ao Frasy (ver o plano)     | Fechar          |
| modelo não baixou          | "O modelo de fala não baixou"        | Tentar de novo                    | Voltar ao Frasy |
| compartilhamento encerrado | "O compartilhamento da aba terminou" | Compartilhar de novo (gesto)      | Voltar ao Frasy |
| permissão negada           | "O Frasy não tem acesso ao som"      | Voltar ao Frasy (instruções)      | Fechar          |
| sem internet / sem som     | os da v2                             | os da v2                          |                 |

A mensagem da cota segue a skill `copy-br-etica` (tom de ajuda, sem pressão de compra para menor). "Iniciar" e "Compartilhar de
novo" chamam a função da página dentro do clique da janela; se o navegador recusar sem gesto da página, cai em "Voltar ao Frasy"
com a dica. Todos os estados cabem em 240×120 com a ação à vista (cartaz da casca dos protótipos).

## Abertura

`abrirJanelaDocumento` já usa `preferInitialWindowPlacement: true` (#279). Com a flag: primeira abertura da sessão em 480×270;
o tamanho guardado é limitado a 1200×700 (`LIMITES.max` da forma `cartao`, sem mexer no da v1/v2); a janela só abre no gesto.
O documento recebe `lang` e `dir` da interface e `<title>` "Legendas · Frasy" em `prepararJanela` (parâmetros opcionais;
sem a flag, nada muda).

## Acessibilidade

- `lang` por trecho: o original com o idioma da fala (`LegendaAoVivo.lang` ou o idioma de origem da captura), a tradução com o
  da pessoa; o anunciador cria um `<span lang>` por trecho dentro da região viva.
- Anúncios (região `polite` única, fora da área visível, nunca a cauda provisória): preferência "Ler as falas em voz alta" =
  `todas` | `so-traducao` | `desligado`. Padrão: `desligado` no cenário `conversation` (a fala da chamada já está tocando) e
  `so-traducao` nos outros. Estados e erros são sempre anunciados (`role="status"`, assertivo só para erro).
- Ordem de Tab: disco (Pausar/Continuar) → ação do estado → rever/histórico → mostrar (EN/PT/EN+PT) → mais → fechar → palavras
  do cartão → histórico. A ordem não cresce com a conversa: as palavras do histórico têm `tabindex=-1` e são navegadas com as
  setas dentro da lista (roving tabindex).
- Alvos: 44 px na janela de toque e no celular; 32 px no mouse; nada abaixo de 24 px em nenhuma forma (inclusive as palavras,
  com área de toque maior que o texto via `padding` + margem negativa).
- `prefers-reduced-motion`: sem fade do cinema nem deslize; `forced-colors` com `CanvasText`.
- Falante: `quem` se a captura já deu um rótulo; senão "Pessoa N" pela ordem de chegada do agrupamento local. Diferenciação
  por forma e texto, não só por cor.

## Fallbacks

- **Firefox, celular, tablet estreito, Quest** (sem Document PiP): o mesmo `LegendaCartao` no painel dentro da página. As
  container queries valem igual (o contêiner é a caixa do painel). Teclado só dentro da caixa.
- **Safari (WebKit)**: PiP de vídeo, só leitura (`LegendaEmVideo`, canvas → `captureStream`). Ganha as regras puras: par da
  mesma fala, tradução ≥ 16 px (escalada pelo tamanho do canvas), reticências. Sem controles (limite da API).

## Alternativas descartadas

- **A como base** (melhor nota em filme/jogo): sem controle visível sem mouse e com par trocado; a avaliação escolheu C.
- **Mudar `LegendaEstudo` por dentro com `if`**: o arquivo já tem ~1.200 linhas e a flag desligada tem de ser idêntica;
  componente à parte, sob demanda, como a v2 fez com a v1.
- **Layout por JS (`ResizeObserver` decidindo a forma)**: a v2 fazia assim e quebrou quando a medida veio errada (30 px sem CSS);
  container queries não dependem de medida em JS.

## Riscos

- Container queries na janela da PiP dependem do CSS chegar: a reserva inline do contêiner (#279) continua valendo; o teste
  do esqueleto (`legenda-pip-esqueleto.e2e.ts`) roda também com a flag.
- A Document PiP real não abre no navegador sem tela da CI em todos os casos: o e2e real roda no Chromium do Playwright quando
  disponível e há uma conferência manual registrada no PR (Chrome real, 5 tamanhos, 4 cenários).
- Quatro formas para manter e testar (apontado na avaliação): o teste de medidas roda as quatro em todos os tamanhos-alvo.
