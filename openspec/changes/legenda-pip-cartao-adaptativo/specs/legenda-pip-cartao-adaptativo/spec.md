## ADDED Requirements

### Requirement: O cartão nasce atrás de uma flag desligada

O cartão adaptativo SHALL ficar atrás da flag `legenda_pip_cartao`, semeada desligada e sem regra de plano, e SHALL valer só
onde a legenda v2 (`legenda_flutuante_v2`) vale. Com a flag desligada, a janela, o painel sem PiP, o PiP de vídeo e o botão da
captura MUST ser os de hoje, e o código do cartão MUST NOT entrar no JS inicial.

#### Scenario: Flag desligada

- **WHEN** a pessoa abre a legenda flutuante com `legenda_pip_cartao` desligada
- **THEN** a janela renderiza a `LegendaEstudo` da v2, igual ao snapshot de hoje, e nenhum chunk do cartão é baixado

#### Scenario: Flag ligada

- **WHEN** a pessoa abre a legenda flutuante com `legenda_pip_cartao` e `legenda_flutuante_v2` ligadas
- **THEN** a janela renderiza o `LegendaCartao`, carregado sob demanda

### Requirement: Quatro formas pelo tamanho da janela

O cartão SHALL mudar de forma por container queries, sem JS de layout: `tira` (altura ≤ 170 px), `coluna` (proporção ≤ 4/5 e
altura ≥ 380 px), `grande` (largura ≥ 640 px e altura ≥ 380 px) e `quadrado` (o resto). Em todos os tamanhos de 240×120 a
1200×700 nenhum controle MUST ficar fora da área nem haver rolagem lateral.

#### Scenario: Tira em 240×120

- **WHEN** a janela mede 240×120 com uma fala ao vivo
- **THEN** a forma é `tira`, e o disco (pausar), o rever e o "Mais" estão inteiros dentro da janela, sem mouse por cima

#### Scenario: Tamanhos-alvo

- **WHEN** a janela mede 240×120, 360×200, 480×270, 320×560, 800×450 ou 1200×700
- **THEN** nenhum controle tem retângulo fora da janela e `scrollWidth` da raiz é igual a `clientWidth`

### Requirement: Original e tradução da mesma fala sempre juntos e sem corte silencioso

Em todas as formas, inclusive a tira de 240×120, o cartão SHALL mostrar o original e a tradução da MESMA fala. A tradução de
uma fala MUST NOT aparecer junto do original de outra. O texto SHALL ancorar no topo do cartão; o que não cabe SHALL terminar
em reticências com "ver tudo", e o original MUST NOT ser cortado no topo nem esmaecido.

#### Scenario: Tira com as duas línguas

- **WHEN** a janela mede 240×120 e a fala atual tem original e tradução
- **THEN** o original e a tradução dessa fala estão visíveis, uma linha cada, com reticências se não couberem

#### Scenario: Tradução ainda não chegou

- **WHEN** chega uma fala nova e a tradução dela ainda não veio
- **THEN** o lugar da tradução fica reservado com "…" e a tradução da fala anterior não é mostrada no cartão

#### Scenario: Fala longa

- **WHEN** a fala atual não cabe no cartão em 360×200
- **THEN** a primeira linha do original está inteira dentro do cartão, a última linha visível termina em reticências e o botão
  "ver tudo" mostra a fala completa

### Requirement: A letra cresce com a janela, com tradução de no mínimo 16 px

O original e a tradução SHALL crescer com o tamanho da janela e com a escala da pessoa. A tradução MUST ter `font-size`
computado de pelo menos 16 px em qualquer tamanho e escala, e o original MUST ser maior ou igual à tradução.

#### Scenario: Tamanho pequeno e escala mínima

- **WHEN** a janela mede 240×120 e a escala da letra está no mínimo
- **THEN** a tradução tem `font-size` computado ≥ 16 px

#### Scenario: Janela grande

- **WHEN** a janela mede 800×450
- **THEN** o original tem `font-size` maior que em 480×270, e a tradução também

### Requirement: Nada por cima do texto

Selo de estado, avisos, "Continuar", "Voltar ao agora", "N novas", a barra de controles do cinema e o cartão da palavra SHALL
ter faixa própria ou empurrar o conteúdo. Nenhum deles MUST cobrir o original ou a tradução visíveis, e o cartão da palavra
MUST NOT cobrir a linha da palavra tocada.

#### Scenario: Aviso de letra

- **WHEN** a pessoa muda a escala e aparece o aviso "Letra em 110%" em 480×270
- **THEN** `elementsFromPoint` nos retângulos das linhas do original e da tradução não devolve o aviso antes do texto

#### Scenario: Palavra tocada

- **WHEN** a pessoa toca uma palavra do original em 480×270
- **THEN** o cartão da palavra abre sem interseção com o retângulo da linha dessa palavra

#### Scenario: Pausada

- **WHEN** a pessoa pausa a janela com falas à vista
- **THEN** "Continuar" fica no lugar do disco e não intersecta nenhuma fala

### Requirement: Modo cinema para filme e série

Com o cenário da captura `media`, o cartão SHALL entrar no modo cinema, que a pessoa MAY desligar e ligar no "Mais". No
cinema, a fala SHALL aparecer sem moldura, com travessão, centrada embaixo, SHALL sumir depois de 1,5 s de silêncio e SHALL
ficar pelo menos o `tempoDeLeitura` da v2; os controles SHALL aparecer com mouse ou foco numa faixa que empurra o texto.

#### Scenario: Filme

- **WHEN** a captura está no cenário `media` e a pessoa não desligou o cinema
- **THEN** a raiz tem o modo cinema, sem moldura, e a fala é precedida de travessão

#### Scenario: Fala curta seguida de outra

- **WHEN** uma fala de 20 caracteres é seguida de outra 500 ms depois
- **THEN** a primeira continua à vista até completar o tempo de leitura (2 s)

#### Scenario: Chamada

- **WHEN** a captura está no cenário `conversation`
- **THEN** o cinema fica desligado e os controles ficam sempre à vista

### Requirement: Histórico com "N novas" sem repetir a fala do cartão

Nas formas `coluna` e `grande`, o histórico SHALL listar só as falas fechadas anteriores à do cartão, cada uma com o par e o
rótulo do falante, e MUST NOT repetir a fala do cartão nem a parcial. Rolar para cima SHALL congelar a lista e contar as falas
que chegam em "N novas", numa linha própria; o botão ou `End` SHALL voltar ao fim. Nas formas `tira` e `quadrado`, o histórico
SHALL abrir por cima do cartão inteiro (H ou "rever"), com fechar e Esc.

#### Scenario: Coluna sem repetição

- **WHEN** a janela mede 320×560 com cinco falas fechadas e uma parcial
- **THEN** o histórico tem quatro itens, nenhum com o id da fala do cartão nem da parcial

#### Scenario: Novas enquanto revê

- **WHEN** a pessoa rola o histórico para cima e chegam três falas fechadas
- **THEN** aparece "3 novas ↓" numa linha que não cobre texto, e `End` volta ao fim e zera a contagem

### Requirement: Estados de parada e de erro com ação na janela

A janela SHALL mostrar, com uma ação principal à vista em qualquer forma (inclusive 240×120): parada ("Iniciar captura" e
"Voltar ao Frasy"), cota esgotada, modelo que não baixou ("Tentar de novo"), compartilhamento encerrado ("Compartilhar de
novo"), permissão negada, sem internet e sem som. O motivo SHALL chegar à janela como código, sem texto livre, e o erro SHALL
ter prioridade sobre os demais estados.

#### Scenario: Parada

- **WHEN** a janela abre com a captura parada em 240×120
- **THEN** "Iniciar captura" e "Voltar ao Frasy" estão visíveis e dentro da janela

#### Scenario: Cota esgotada

- **WHEN** a captura para porque a cota do dia acabou
- **THEN** a janela mostra o estado de cota esgotada com "Voltar ao Frasy", e não "A captura está parada"

#### Scenario: Modelo não baixou

- **WHEN** a preparação do modelo de fala falha
- **THEN** a janela mostra o estado de modelo com "Tentar de novo", que chama a mesma preparação da página

#### Scenario: Compartilhamento encerrado

- **WHEN** a trilha de áudio da aba termina pelo botão "Parar de compartilhar" do navegador
- **THEN** a janela mostra o estado de compartilhamento encerrado com "Compartilhar de novo"

### Requirement: A janela abre sem cobrir o app

Com a flag, a Document PiP SHALL abrir no gesto com `preferInitialWindowPlacement: true`, em 480×270 na primeira abertura da
sessão, e o tamanho guardado SHALL ser limitado a 1200×700.

#### Scenario: Tamanho guardado enorme

- **WHEN** o tamanho guardado do formato é 2400×1600
- **THEN** `requestWindow` é chamado com no máximo 1200×700 e com `preferInitialWindowPlacement: true`

### Requirement: Idioma, direção e anúncios acessíveis

O documento da janela SHALL ter `lang` e `dir` da interface e `<title>` "Legendas · Frasy". O original SHALL ter `lang` do
idioma da fala e a tradução o da pessoa, também dentro da região de anúncios. Os anúncios SHALL seguir a preferência `todas`,
`so-traducao` ou `desligado`, com padrão `desligado` no cenário `conversation` e `so-traducao` nos outros; a cauda provisória
MUST NOT ser anunciada, e estados e erros SHALL ser sempre anunciados.

#### Scenario: Interface em árabe

- **WHEN** a interface está em árabe e a janela abre
- **THEN** o `documentElement` da janela tem `lang="ar"` e `dir="rtl"`

#### Scenario: Anúncio do original

- **WHEN** a preferência é `todas` e fecha uma fala em inglês
- **THEN** o trecho do original na região viva tem `lang="en"` e o da tradução tem o idioma da pessoa

#### Scenario: Chamada

- **WHEN** o cenário é `conversation` e a pessoa não mudou a preferência
- **THEN** nenhuma fala é escrita na região viva, e um erro de captura é anunciado

### Requirement: Teclado e alvos

A ordem de Tab SHALL começar pelo disco (Pausar/Continuar) e pela ação do estado, antes do histórico e das palavras, e o número
de paradas de Tab MUST NOT crescer com o número de falas do histórico. Todo controle e palavra tocável SHALL ter área de pelo
menos 24×24 px em qualquer forma, 32 px no mouse a partir do quadrado e 44 px no toque e no celular. Esc SHALL fechar a
sobreposição aberta ou, sem ela, a janela.

#### Scenario: Primeira parada

- **WHEN** a janela abre ao vivo e a pessoa aperta Tab
- **THEN** o foco vai ao disco de Pausar

#### Scenario: Histórico longo

- **WHEN** o histórico tem 3 ou 30 falas
- **THEN** o número de paradas de Tab da janela é o mesmo

#### Scenario: Alvo mínimo

- **WHEN** a janela mede 240×120
- **THEN** todo botão e palavra tocável tem retângulo de pelo menos 24×24 px

### Requirement: Falantes anônimos

O rótulo do falante SHALL ser o `quem` que a captura já entrega ou, sem ele, "Pessoa N" pela ordem de chegada. O cartão MUST
NOT inventar nomes nem depender só de cor para distinguir falantes.

#### Scenario: Dois falantes sem rótulo

- **WHEN** chegam falas de dois grupos da diarização local sem rótulo
- **THEN** aparecem como "Pessoa 1" e "Pessoa 2", com texto além da cor

### Requirement: Sem custo de IA nem telemetria de conteúdo

O cartão MUST NOT fazer chamada nova a provedor de IA nem mandar ao servidor texto falado, traduzido, tocado ou o histórico. As
únicas chamadas SHALL ser as da v2 (glosa e salvar, por ação da pessoa). As preferências novas (cinema, anúncios) SHALL ficar no
armazém por conta da v2.

#### Scenario: Sessão inteira

- **WHEN** a pessoa usa o cartão por uma sessão com 20 falas, sem tocar em palavras
- **THEN** nenhuma requisição nova sai da janela além das que a captura já fazia com a flag desligada

### Requirement: Fallbacks com as mesmas regras

Sem Document PiP (Firefox, celular, tablet estreito, Quest), o mesmo `LegendaCartao` SHALL ser usado no painel dentro da página,
com as mesmas formas, estados e regras de par e letra. No Safari, o PiP de vídeo (`LegendaEmVideo`) SHALL mostrar o par da mesma
fala, tradução de pelo menos 16 px na escala do vídeo e reticências no que não couber.

#### Scenario: Firefox

- **WHEN** a pessoa abre a legenda no Firefox com a flag ligada
- **THEN** o painel dentro da página mostra o `LegendaCartao`, com o estado parado e "Iniciar captura" se a captura não começou

#### Scenario: Safari

- **WHEN** a pessoa abre a legenda no Safari com a flag ligada
- **THEN** o quadro do PiP de vídeo traz o original e a tradução da mesma fala, sem cortar o original no topo
