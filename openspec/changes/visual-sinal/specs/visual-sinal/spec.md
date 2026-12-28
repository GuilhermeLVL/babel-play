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

### Requirement: Os objetos do app são gravuras detalhadas

Cada objeto do palco (`ObjetoDoSinal`) SHALL ter a sua gravura em `public/sinal/objetos`, com fundo transparente, e os traços finos dela MUST
aparecer nas partículas, no claro e no escuro.

#### Scenario: Pronto para legendar

- **WHEN** a pessoa abre o Ao vivo
- **THEN** as partículas formam o fone com as costuras, as hastes e as almofadas visíveis

#### Scenario: A gravura não chegou

- **WHEN** a imagem do objeto falha no site público
- **THEN** a onda fica no lugar dela e a página segue inteira

### Requirement: O Ao vivo dá a tela à legenda quando a pessoa quer

O painel das palavras do Ao vivo SHALL poder ser recolhido e continuar assim nas próximas vezes, neste aparelho. Com o painel da frase aberto ao
lado numa janela de menos de 1600 px, as palavras MUST dar lugar.

#### Scenario: Recolher

- **WHEN** a pessoa toca em "Esconder as palavras"
- **THEN** a legenda ocupa a largura toda, o palco das partículas para e "Mostrar palavras" aparece na barra

### Requirement: A figura diz o que a palavra diz

O desenho mostrado com uma palavra SHALL ser do sentido que a tradução ao lado dá. Palavra sem desenho certo MUST aparecer escrita. O desenho da
legenda ao vivo MUST ser da frase que está na tela.

#### Scenario: Outra frase começa

- **WHEN** a legenda passa para a frase seguinte com desenhos da anterior ainda na fila
- **THEN** os da anterior não aparecem

### Requirement: A frase tocada vem contada em figuras

O painel da frase SHALL mostrar até quatro figuras das palavras dela, e o da palavra a figura dela; tocar numa figura abre a palavra.

#### Scenario: Frase sem nenhuma palavra desenhada

- **WHEN** nenhuma palavra da frase tem desenho
- **THEN** o painel começa pela frase, sem espaço vazio

### Requirement: A janela flutuante mostra primeiro a fala de agora

No desenho do Sinal, a última fala da janela flutuante SHALL ser a maior, as anteriores menores e mais claras, e a figura do que está sendo dito
MUST ficar ao lado da fala, nunca por cima.

#### Scenario: Janela pequena

- **WHEN** a janela tem menos de 400 px de largura ou 220 de altura
- **THEN** a figura não aparece e o texto usa a largura toda

### Requirement: O gráfico da memória não mexe na agenda

A curva da memória SHALL usar a mesma conta que agenda as revisões, e mover os pontos dela MUST NOT mudar a agenda.

#### Scenario: Arrastar uma revisão

- **WHEN** a pessoa arrasta uma revisão na curva
- **THEN** a chance de lembrar é recalculada e nenhum cartão muda de data

### Requirement: A informação nunca está só nas partículas

Tudo o que o palco mostra SHALL estar também em texto na tela, e o palco MUST ser invisível para o leitor de tela.

#### Scenario: Aparelho sem WebGL

- **WHEN** o navegador não cria o contexto
- **THEN** a tela funciona igual, com o desenho parado no lugar que o palco ocuparia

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

### Requirement: As partículas viram o que está sendo dito

No Ao vivo, na conversa e no audiolivro, cada palavra dita que tem desenho SHALL virar o objeto dela no palco, e entre uma e
outra o palco SHALL voltar a ser a onda. Os desenhos são do aparelho: nada disso MUST pedir rede de IA nem gastar cota.

#### Scenario: Audiolivro

- **WHEN** a narração chega numa palavra com desenho
- **THEN** as partículas formam o objeto ao lado da página, com a palavra embaixo, e a pessoa pode esconder o painel

#### Scenario: Conversa

- **WHEN** uma das pessoas diz uma palavra com desenho
- **THEN** o lado dela vira o objeto e o da outra continua onda

#### Scenario: A mão no cartão

- **WHEN** a pessoa está com o ponteiro ou o foco no cartão da palavra do Ao vivo
- **THEN** o objeto e os botões não trocam debaixo da mão dela
