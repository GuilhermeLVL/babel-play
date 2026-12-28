## ADDED Requirements

### Requirement: Um número só de palavras para hoje

O Início, o menu e Cartões SHALL mostrar o mesmo número: a rodada de hoje, com o conteúdo escolhido, os limites do dia e o que já foi feito.

#### Scenario: muita palavra vencida

- **WHEN** 804 palavras estão vencidas e a rodada de hoje leva 20
- **THEN** o Início diz "Revisar 20 palavras" e o menu mostra 20

#### Scenario: o número ainda não chegou

- **WHEN** a conta de hoje ainda não foi lida
- **THEN** o Início oferece "Revisar", sem número

### Requirement: Continuar de onde parou com um toque

O Início SHALL ter um só "Continuar", o mais recente entre o último livro aberto e a última gravação, que abre direto nele. Para quem é menor, o título de um livro do catálogo SHALL ficar de fora.

#### Scenario: o livro é o mais recente

- **WHEN** a pessoa abriu um livro depois da última gravação e toca em "Continuar"
- **THEN** o leitor abre nesse livro

### Requirement: A ficha do livro abre na estante

No desenho do Sinal, a ficha SHALL abrir por cima da estante, com endereço próprio, e fechar SHALL devolver a prateleira, a busca e a página como estavam.

#### Scenario: fechar com Esc

- **WHEN** a ficha está aberta e a pessoa aperta Esc, toca fora, no voltar da ficha ou no do navegador
- **THEN** a estante volta igual, em `/livros`

### Requirement: Ajustes num lugar só, com busca

No desenho do Sinal, com conta e sem o avatar 3D, `/perfil` SHALL abrir a aba "Você" dos Ajustes, e a busca SHALL levar à linha do ajuste pelo nome ou por um sinônimo.

#### Scenario: procurar "letra"

- **WHEN** a pessoa digita "letra" e aperta Enter
- **THEN** a aba Aparência abre e a linha "Tamanho do texto" fica à vista, marcada por um instante

### Requirement: O Progresso de quem está começando

Sem nenhuma resposta em 90 dias, o Progresso SHALL mostrar os três primeiros passos, quanto de cada um já foi feito e o botão do que falta.

#### Scenario: já guardou cinco palavras

- **WHEN** a pessoa tem 5 palavras e nenhuma rodada
- **THEN** o botão é "Jogar agora"
