# Legenda flutuante v2: modo estudo

> **Decisão do dono (28/11/2026):** entre as três direções prototipadas (A "Faixa de legenda", B "Cartão de tradução", C "Modo
> estudo"), o dono escolheu a **C**. A recomendação da auditoria era a A; a escolha do dono vence.
>
> **Substitui** a change `polir-legenda-flutuante` (o que ela entregou continua valendo com a flag desligada; o que faltava dela
> não será feito na janela de hoje).

## Por quê

A auditoria de 28/11/2026 (código em `50234d75`) achou a janela "feia e pouco usual" por quatro problemas S1:

1. **A barra estoura a janela.** São 13 controles em `flex-wrap: nowrap` (`legendasFlutuantes.css:404`); em 320×180 o seletor de
   formato fica cortado e em 480×270 o Personalizar e o Fechar saem para fora.
2. **Peças por cima do texto.** As abas "Legendas | Assistente", o "Como respondo?" e as ações da fala cobrem as linhas.
3. **A fala longa é cortada no meio da linha, sem aviso** (`overflow: hidden` ancorado embaixo, `legendasFlutuantes.css:509-518`);
   em 320×180 o original some.
4. **Sem porta no celular, no tablet abaixo de 720 px e no Quest**, e o caminho sem Document PiP do computador usa outro desenho
   (`LegendaFlutuanteDoPrototipo`): duas linguagens visuais para a mesma função.

## O que muda (atrás da flag nova `legenda_flutuante_v2`, nascida DESLIGADA)

- A janela vira a **lista rolável das falas**, cada uma com o original e a tradução, alinhadas ao começo.
- As palavras ganham a **marca da força**: pontilhado = nova, tracejado = aprendendo, contínuo = você sabe (forma, não só cor). Com
  `forca_na_legenda`, a marca sai da força 1 a 4 (`data-forca`); sem ela, da etiqueta de hoje. Uma legenda das marcas fica no topo.
- A **fala em curso cresce no fim sem piscar**: só a cauda provisória (parciais vivos, LocalAgreement) troca de classe; nenhuma
  palavra é recriada.
- **"N novas ↓"** quando a pessoa rola para cima (a lista para de seguir); o botão ou `End` voltam ao fim.
- **Palavras desta sessão**: coluna na janela larga (G), gaveta na estreita (P e M), fichas no rodapé no celular. Tocar uma
  palavra a marca e a põe na lista, com a glosa, ouvir e salvar pelo fichamento de hoje.
- **Topo fino**: estado "Ao vivo" ou "Pausada" e no máximo quatro controles (pausar, palavras, mais, fechar). A letra (+ e −), os
  atalhos e "Voltar ao Frasy" ficam no "Mais". Teclado: Espaço, +, −, End, Esc.
- **O mesmo desenho dentro do app** onde não há Document PiP: celular, tablet abaixo de 720 px, Quest e navegador sem PiP (no
  computador, uma caixa no canto que se redimensiona; no celular, a faixa de baixo, acima dos controles da captura).
- **Janela pequena (320×180)**: só a fala atual e a anterior, letra de pelo menos 14 px, palavras na gaveta.

Com a flag desligada, o app é idêntico ao de hoje (o painel sem PiP tem retrato em snapshot).

## O que não muda

- O pipeline: parciais vivos, LocalAgreement, legenda segura (o `•••` nunca vira palavra), etiquetas e força, consulta da glosa e
  fichamento. **Nada novo vai ao servidor**: as palavras da sessão vivem na memória da janela; só a escala da letra fica no aparelho,
  num armazém por conta (`frasy.legendaFlutuanteV2`, nos CONJUNTOS de `armazensDoAparelhoDaConta.ts`).
- O PiP de vídeo do Safari (só leitura) segue como hoje.
- Limites da plataforma: a Document PiP não tem transparência, a página não escolhe a posição, `resizeTo` só com gesto, e no celular
  não existe janela por cima de outros apps no navegador.

## Fora do escopo

- O Assistente ao vivo (abas, marcas e "Como respondo?") na janela v2: continua na página e na janela de hoje.
- O Personalizar (fundo, ritmo, cores, predefinições) na v2: a v2 segue o tema do app.
- Lembrar a posição da janela (limite da API).

## Impacto

- Código novo sob demanda (`LegendaEstudo.tsx`, `legendaEstudo.css`), carregado só com a flag: o JS inicial só ganha a constante.
- Migrações de semente PG 0068 e SQLite 0100 (`legenda_flutuante_v2`, desligada, `regras = '{}'`).
- Ligar é ato do dono, depois de conferir no Chrome real (Document PiP) tocar a palavra e "Voltar ao Frasy".
