## ADDED Requirements

### Requirement: Uma camada só

Num tema com cena própria e a flag `cena_viva` ligada, o app SHALL desenhar o lugar do tema OU a partícula com função, e SHALL NOT desenhar o cenário
parado nem a onda e os objetos genéricos.

#### Scenario: Tudo em dia na Neve

- **WHEN** a pessoa abre Cartões sem nada para revisar, no tema Neve
- **THEN** um pinheiro aceso se ergue da neve, no mesmo vale do Início, e não há troféu

#### Scenario: A partícula tem função

- **WHEN** a tela mostra uma palavra, um gráfico, o mapa ou a conversa em partículas
- **THEN** o lugar do tema some, e só ela aparece

#### Scenario: Tema sem cena própria

- **WHEN** o tema não tem arquivo em `cenaViva/temas/`, ou a flag está desligada
- **THEN** o app desenha o cenário e os objetos de antes

### Requirement: O texto fica em silêncio

O motor SHALL apagar as bolinhas atrás e em volta de título, parágrafo e controle à vista, com transição suave, no claro e no escuro.

#### Scenario: Aviso acima da cena

- **WHEN** aparece um aviso no alto da tela
- **THEN** o lugar desce para baixo dele e o objeto não o toca

### Requirement: O som passa pelo lugar

A cena SHALL reagir ao nível real do som do jeito do tema, e em silêncio SHALL NOT fingir que ouviu.

#### Scenario: Voz no tema Cinema

- **WHEN** chega som
- **THEN** a linha que cruza a contagem na tela vira a onda dele

### Requirement: Barata e respeitosa

A cena SHALL ser baixada só por quem usa o tema (ou abre a tela Estilo), rodar a no máximo 30 quadros por segundo e parar com a aba escondida. Com menos
movimento pedido, animações desligadas ou Modo desempenho, SHALL mostrar um quadro parado.

#### Scenario: Modo desempenho

- **WHEN** a pessoa liga o Modo desempenho
- **THEN** o lugar e o objeto aparecem prontos e parados
