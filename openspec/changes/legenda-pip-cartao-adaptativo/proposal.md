# Legenda na PiP: cartão adaptativo

> **Decisão do dono (17/12/2026):** dos três protótipos (`docs/prototipos/legenda-pip.html`), a base é o **C "Cartão que se
> adapta"**, como recomenda a avaliação independente (`docs/prototipos/legenda-pip-avaliacao.md`), com a letra e o modo cinema
> do **A** e o histórico com "N novas" do **B**. As "ideias de resposta" do B ficam fora.
>
> **Evolui** a change `legenda-flutuante-v2` (ligada em produção). Com a flag nova desligada, a janela é a v2 de hoje.

## Por quê

A auditoria de 16/12/2026 (`docs/auditorias/legenda-pip-2026-12-16.md`) separou a janela sem estilo (o P0, já corrigido em
#279: folhas do documento inteiro, contêiner com estilo crítico e `preferInitialWindowPlacement`) de **14 problemas de UX** que
continuam na v2 com o CSS chegando. Os que mais pesam:

- **Beco sem saída e erros mudos** (itens 1 e 2): parada, a janela não oferece "Iniciar" nem "Voltar ao Frasy" à vista; cota
  esgotada, modelo que não baixou e compartilhamento encerrado aparecem só na página.
- **Fala cortada e janela pequena só com a tradução** (itens 4 e 5): na faixa a fala é cortada sem reticências; em 320×180 o
  original sai por cima. Quem estuda precisa das duas línguas da MESMA fala.
- **Letra pequena** (item 8): 14–16 px em qualquer tamanho fora da faixa, inclusive em 640×360, por cima de um vídeo.
- **Controles e acessibilidade** (itens 6, 7, 10, 11, 12): "Fechar" fora da área em 240×140, topo cheio de legenda de marca
  vazia, barra de rolagem nativa, atalhos invisíveis, documento sem `lang`/`dir`.
- **Abre por cima do app** (item 14) num tamanho herdado que pode chegar a 2400×1600.

O protótipo C foi o único com **controles sempre alcançáveis de 240×120 a 800×450** e frase estável para ler, mas a avaliação
mediu cinco falhas nele que precisam ser corrigidas antes de virar produto (tira sem tradução, original cortado no topo,
tradução presa em 12 px, peças por cima do texto e estados que faltam).

## O que muda (atrás da flag nova `legenda_pip_cartao`, nascida DESLIGADA)

- **Um cartão que muda de forma com a janela** por `container queries` (sem JS de layout): **tira** (janela baixa), **quadrado**
  (o padrão), **coluna** (alta e estreita) e **grande** (larga e alta). O mesmo componente serve a Document PiP e o painel
  dentro do app (Firefox, celular, tablet estreito, Quest).
- **Par inseparável**: o original e a tradução da MESMA fala ficam sempre juntos, em todos os formatos, inclusive na tira de
  240×120. O que não cabe termina em reticências com "ver tudo"; nada é esmaecido nem cortado no topo.
- **Letra que cresce com a janela** (do A), no original E na tradução, com tradução de no mínimo 16 px em qualquer tamanho.
- **Modo cinema** (do A) para filme e série: sem moldura, fala com travessão, some no silêncio, tempo mínimo de leitura.
- **Histórico com "N novas"** (do B) no lugar do "Antes" do C: a coluna e a grande mostram a lista das falas anteriores sem
  repetir a do cartão; rolar para cima congela e conta as novas numa faixa própria.
- **Faixas reservadas**: estado, avisos, "Continuar", "Voltar ao agora" e o cartão da palavra têm lugar próprio ou empurram o
  conteúdo; nada fica por cima do texto, e o cartão da palavra nunca cobre a palavra tocada.
- **Estados completos com ação**: parada ("Iniciar captura" e "Voltar ao Frasy" à vista), cota esgotada, modelo que não
  baixou, compartilhamento encerrado, permissão negada, aba sem som e sem internet.
- **Abertura que não cobre o app**: tamanho inicial 480×270, teto de 1200×700 no tamanho guardado, `preferInitialWindowPlacement`.
- **Acessibilidade**: `lang` certo por trecho (o original no idioma da fala, a tradução no da pessoa), `dir` e `<title>` no
  documento, anúncios do leitor de tela que não competem com a chamada (configuráveis), ordem de Tab com Pausar antes do
  histórico, alvos de 44 px (mínimo 24 px), falantes como "Pessoa 1/2" (o rótulo que a diarização local entrega).

Com a flag desligada, a janela, o painel e o botão são os da v2 de hoje (retrato em snapshot).

Placar contra os 14 itens da auditoria: 1, 2 (estados); 4, 5, 9 (par inseparável, sem esmaecer); 6, 3 (controles dentro em
240×120, disco no lugar da pílula); 7 (topo fino, sem legenda de marca vazia); 8 (letra); 10 (barra fina); 11 (dica curta dos
atalhos no "Mais" e Esc); 12 (`lang`/`dir`/`<title>` e anúncios); 14 (abertura). O 13 (tema sem a folha) já saiu no #279.

## O que não muda

- O pipeline de fala, a tradução, a legenda segura (`•••`), as etiquetas e a força, a consulta da glosa e o fichamento.
- **Sem custo de IA novo**: nenhuma chamada nova a provedor; a glosa e a tradução são as de hoje.
- **Sem telemetria nova de conteúdo**: nada do que foi dito, traduzido ou tocado sai do aparelho. O histórico continua o da v2
  (`historicoDaSessao.ts`, memória + armazém por conta, fail-closed, 12 h).
- O PiP de vídeo do Safari continua só leitura; ganha só as regras de letra e de par (ver design).

## Não-objetivos

- **"Ideias de resposta" do protótipo B.** Exige chamada de IA extra (custo, plano, `custo-de-ia`) e sugere a um menor o que
  dizer numa conversa com terceiros: precisa de decisão de produto e de ECA Digital própria. Fica para outra proposta.
- **Trilho colorido por falante do C** e qualquer nome de pessoa inventado: só "Pessoa N" ou o rótulo que a captura já dá.
- Transparência real da janela e escolha da posição (limites da API).
- O Assistente ao vivo e o Personalizar dentro do cartão.

## Impacto

- Código novo sob demanda (`LegendaCartao.tsx` + `legendaCartao.css` em `src/components/views/captura/legendas/`, núcleo puro
  em `src/core/legendas/legendaCartao.ts`), carregado só com a flag.
- Ajustes pequenos em `useJanelaFlutuante.tsx` (escolher o componente, repassar o estado da captura), em
  `janelaDoNavegador.ts` (`lang`/`dir` no documento, teto do tamanho) e em `LegendaEmVideo.tsx` (letra e par).
- Migrações de semente PG e SQLite (próximos números livres na `main`, reconferidos antes do push), constante em
  `src/core/planos.ts`, `PainelFlags`, `docs/flags.md`.
- Textos novos em `public/i18n/{en,es,ar}.json` + `npm run i18n`.
- Ligar é ato do dono, depois de conferir no Chrome real (Document PiP) e de um teste com um adolescente numa chamada e num
  episódio, como pede a avaliação.
