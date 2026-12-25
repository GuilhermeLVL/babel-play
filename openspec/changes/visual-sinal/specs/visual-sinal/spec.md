## ADDED Requirements

### Requirement: O desenho do Sinal cobre o app inteiro

Com a flag `visual_sinal` ligada, o app SHALL usar o menu com os nomes das telas, o Início do Sinal e o acabamento dele em todas as telas.
Nenhuma função que existe sem a flag MUST deixar de ter um caminho com ela.

#### Scenario: Flag desligada

- **WHEN** a flag está desligada
- **THEN** o app é igual ao de antes e nada do palco é baixado

#### Scenario: Achar o que saiu do trilho

- **WHEN** a pessoa procura Personalizar, Planos, Ajustes, Perfil, Ajuda ou o assistente
- **THEN** cada um está no alto ou no menu da conta, no computador e no celular

### Requirement: As partículas mostram o som de verdade

Na captura, as partículas SHALL se levantar com o volume do som que está entrando. Sem som, elas MUST ficar em repouso: nenhuma animação pode
simular som.

#### Scenario: Entra som

- **WHEN** a captura está gravando e alguém fala
- **THEN** a linha sobe no ritmo da fala e desce no silêncio

Em Conversar, cada pessoa SHALL ter a sua onda, e só a de quem fala cresce com o volume. A faixa da gravação aberta SHALL sair dos tempos das
falas da própria gravação.

#### Scenario: A outra pessoa fala

- **WHEN** o app está ouvindo a outra pessoa em Conversar
- **THEN** a onda dela acompanha o volume e a de quem segura o aparelho fica rente à linha

### Requirement: Cada livro e cada gravação têm o seu desenho

O desenho de um livro SHALL sair do que ele conta, e o de uma gravação, do assunto do título. Sem assunto reconhecido, MUST valer o desenho da
categoria ou do tipo de mídia. A capa que a PESSOA escolheu SHALL vencer o desenho.

#### Scenario: A mesma obra em outro idioma

- **WHEN** a pessoa vê a edição de um livro em outro idioma
- **THEN** o desenho é o mesmo

### Requirement: O gráfico da memória não mexe na agenda

A curva da memória SHALL usar a mesma conta que agenda as revisões, e mover os pontos dela MUST NOT mudar a agenda.

#### Scenario: Arrastar uma revisão

- **WHEN** a pessoa arrasta uma revisão na curva
- **THEN** a chance de lembrar é recalculada e nenhum cartão muda de data

### Requirement: A informação nunca está só nas partículas

Tudo o que o palco mostra SHALL estar também em texto na tela, e o palco MUST ser invisível para o leitor de tela.

#### Scenario: Aparelho sem WebGL

- **WHEN** o navegador não cria o contexto
- **THEN** a tela funciona igual, sem o desenho

### Requirement: O palco descansa

O palco SHALL parar de desenhar quando nenhuma cena está à vista, e SHALL parar com a cena assentada para quem pediu menos movimento.

#### Scenario: Tela sem cena

- **WHEN** a pessoa abre os Ajustes
- **THEN** a poeira baixa e nenhum quadro novo é desenhado

### Requirement: O tema escolhido é respeitado

Quem já escolheu um tema MUST continuar com ele. Quem nunca escolheu SHALL ver o Sinal enquanto a flag estiver ligada.

#### Scenario: Tema já escolhido

- **WHEN** a flag liga para quem usa outro tema
- **THEN** o desenho muda e as cores continuam as do tema da pessoa
