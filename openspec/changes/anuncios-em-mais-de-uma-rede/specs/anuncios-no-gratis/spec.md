## MODIFIED Requirements

### Requirement: Anúncio só onde a política permite

Todo espaço de anúncio SHALL consultar a função pura `podeMostrar(...)`, qualquer que seja a fonte do anúncio. Ela SHALL negar quando: o
plano tem `semAnuncios` ou está no teste; o perfil é protegido, em qualquer formato; o aparelho é o Quest; há captura, intérprete, rodada
ou revisão em andamento; a conta tem menos de três dias; ou não há consentimento de anúncios. O anúncio comum SHALL aparecer só numa pausa
natural (fim de rodada, fim da revisão, volta ao Início, fim de episódio ou capítulo), no máximo 2 por dia e com 10 minutos entre eles.

#### Scenario: Assinante

- **WHEN** o plano concede `semAnuncios`
- **THEN** nenhum espaço renderiza nem pede rede

#### Scenario: Perfil protegido

- **WHEN** a pessoa é menor, não tem idade conferida ou usa sem conta
- **THEN** nenhum anúncio aparece, comum, premiado ou de patrocínio próprio

#### Scenario: Durante a captura

- **WHEN** há captura ativa ou o intérprete está aberto
- **THEN** nenhum anúncio é mostrado, nem premiado

#### Scenario: Fim de capítulo

- **WHEN** um adulto do Grátis termina um capítulo, com o narrador parado e dentro dos limites do dia
- **THEN** um anúncio comum pode aparecer abaixo do botão de continuar

#### Scenario: Avanço automático

- **WHEN** o capítulo seguinte começa sozinho
- **THEN** nenhum anúncio aparece entre os dois

## ADDED Requirements

### Requirement: Mais de uma fonte de anúncio

O app SHALL aceitar mais de uma fonte por espaço, numa ordem fixa. Se nenhuma responder, o espaço SHALL sumir sem deixar buraco. Nenhuma
fonte SHALL contornar a política.

#### Scenario: Rede sem anúncio

- **WHEN** não há patrocínio válido e a rede não devolve nada
- **THEN** o espaço não aparece, e a tela não pula

### Requirement: Patrocínio próprio não rastreia

O patrocínio próprio SHALL ser servido pelo Frasy, sem script, cookie ou pixel de terceiro, com o rótulo "Patrocinado". SHALL contar só
exibições e cliques somados por dia.

#### Scenario: Patrocínio na tela

- **WHEN** um patrocínio próprio aparece
- **THEN** nenhum pedido sai para outro domínio até a pessoa tocar no link
