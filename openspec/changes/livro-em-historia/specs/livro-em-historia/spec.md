## ADDED Requirements

### Requirement: A entrada só aparece onde há história

Com a flag `livro_em_historia` ligada, a página do livro SHALL mostrar "Ver a história" quando o livro tem um pacote com tradução no idioma
da pessoa. O motor de partículas e o conteúdo MUST NOT ser baixados antes do toque.

#### Scenario: Livro com história

- **WHEN** a pessoa, com o app em português, abre a página de Alice com a flag ligada
- **THEN** o botão "Ver a história" aparece ao lado de "Ler"

#### Scenario: Flag desligada

- **WHEN** a flag está desligada
- **THEN** a página do livro é igual à de antes

### Requirement: O capítulo é contado inteiro, em episódios

Cada episódio SHALL trazer o texto original sem cortes, com a tradução, e as palavras SHALL acender no instante em que são ditas. A pessoa
SHALL poder pausar, voltar, avançar e desligar a voz ou a tradução, e retomar depois do trecho em que parou.

#### Scenario: Retomar

- **WHEN** a pessoa fecha a história no trecho 11 e a abre de novo
- **THEN** o menu oferece "Continuar do trecho 11"

#### Scenario: O áudio não abre

- **WHEN** o arquivo de voz falha
- **THEN** a história segue no ritmo da leitura e a tela avisa que está sem voz

### Requirement: O livro pode ter mais de um capítulo animado

O sistema SHALL listar os capítulos animados do livro na entrada da história, guardar o lugar da pessoa em cada um e, ao
abrir, mostrar o mais adiantado que ela já começou.

#### Scenario: Trocar de capítulo

- **WHEN** a pessoa escolhe outro capítulo na entrada
- **THEN** os episódios dele aparecem, com o progresso que ela já tinha nele

#### Scenario: Fim do último episódio

- **WHEN** o último episódio de um capítulo termina e há um próximo capítulo animado
- **THEN** o botão principal leva a ele; sem próximo, leva ao livro

### Requirement: As interações nunca prendem a história

Alguns trechos SHALL oferecer uma interação na cor de destaque (tocar no desenho certo ou pescar a palavra). Sem resposta, a história MUST
seguir sozinha.

#### Scenario: Sem resposta

- **WHEN** o trecho termina e a pessoa não tocou em nada
- **THEN** a história espera no máximo 3 segundos e segue

### Requirement: O episódio termina com um jogo curto

O episódio SHALL terminar com cinco rodadas feitas só com palavras e frases dele, sem tempo e sem perda; depois, a pessoa SHALL poder
guardar as palavras nos cartões.

#### Scenario: Palavra que já estava nos cartões

- **WHEN** a pessoa guarda uma palavra que já tinha
- **THEN** ela aparece como guardada e nenhum cartão repetido é criado

### Requirement: O desenho é apoio

Sem WebGL 2, ou se uma imagem não abrir, o texto, a voz, as interações de palavra e o jogo SHALL funcionar igual. Com menos movimento
pedido, as cenas SHALL trocar sem viagem de partículas.

#### Scenario: Aparelho sem WebGL 2

- **WHEN** o motor não consegue abrir
- **THEN** a história começa com a cena em imagem parada, o texto e a voz, e cada desenho solto aparece quando é dito
