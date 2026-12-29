## ADDED Requirements

### Requirement: Todo tema tem um jeito completo de se mexer

O app SHALL ler o jeito de se mexer de cada tema de uma tabela única (`src/core/sinal/jeitoDoTema.ts`), com as oito peças preenchidas para todo
tema do catálogo, e nenhuma peça do app SHALL decidir por nome de tema.

#### Scenario: Tema novo no catálogo sem jeito

- **WHEN** um tema entra no catálogo e não na tabela
- **THEN** o teste `tests/jeito-do-tema.test.ts` reprova

#### Scenario: Tema desconhecido

- **WHEN** o tema em vigor não está na tabela
- **THEN** vale o jeito da casa, o de antes desta mudança

### Requirement: A pessoa monta o próprio jeito

A tela Estilo SHALL oferecer "Monte o seu", que mostra as oito peças com a opção em vigor, abre uma por vez com a prévia dela, e guarda no aparelho
só as peças trocadas. As outras SHALL continuar seguindo o tema, também depois de trocar de tema.

#### Scenario: Troca uma peça e muda de tema

- **WHEN** a pessoa escolhe a troca de tela "Faixa" e depois veste outro tema
- **THEN** a troca de tela continua "Faixa" e as outras sete peças são as do tema novo

#### Scenario: Volta ao do tema

- **WHEN** a pessoa toca em "Voltar ao do tema"
- **THEN** as oito peças, a fluidez e o tamanho voltam a ser os do tema

### Requirement: O movimento do tema é barato e não carrega informação sozinho

As animações desta mudança SHALL mexer só em `transform`, `opacity`, `filter` e recorte, durar menos de 500 ms na troca de tela, e SHALL NOT rodar com
menos movimento pedido, animações desligadas ou Modo desempenho. O que elas dizem SHALL estar também em texto, cor ou som.

#### Scenario: Narração palavra por palavra sem aviso da voz

- **WHEN** a voz não informa em que palavra está
- **THEN** a palavra da vez é uma estimativa, e a frase inteira continua marcada

#### Scenario: Narração no jeito "Foco"

- **WHEN** o resto da página recua
- **THEN** o texto que recua mantém contraste de pelo menos 4,5:1 em toda cor de página
