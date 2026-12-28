## ADDED Requirements

### Requirement: Os recursos fortes ficam a um toque

O menu SHALL levar a Livros e a Gravações sem passar por outra tela, e o livro escolhido SHALL oferecer ler e ouvir lado a lado.

#### Scenario: Ouvir um livro

- **WHEN** a pessoa toca em "Ouvir" na estante
- **THEN** o livro abre com a narração já aberta

### Requirement: A tela mostra o que dá para fazer

O guia SHALL apontar um botão de cada vez, com uma frase curta, sem prender o foco nem o toque, e cada dica MUST aparecer uma vez
só por aparelho. Ele MUST NOT aparecer com um diálogo aberto, uma captura em curso ou uma palavra aberta.

#### Scenario: Primeira visita a Livros

- **WHEN** a pessoa chega à estante e não toca em nada
- **THEN** as partículas apresentam Ler, Ouvir e, se houver, Ver a história, nessa ordem

#### Scenario: Dispensar

- **WHEN** a pessoa toca em qualquer lugar ou aperta uma tecla
- **THEN** a apresentação termina e não volta

#### Scenario: Menos movimento

- **WHEN** o aparelho pede menos movimento
- **THEN** aparece só a frase, encostada no botão

### Requirement: O botão principal cabe na primeira dobra

Em qualquer janela a partir de 360 × 640, e no celular deitado, o botão principal da tela SHALL aparecer sem rolar.

#### Scenario: Ao vivo num celular pequeno

- **WHEN** a tela tem 360 × 640 e há um aviso no alto
- **THEN** o desenho sai e "Começar" fica inteiro à vista

### Requirement: Monitor grande não encolhe a letra

Em janelas a partir de 1800 × 900 a interface SHALL crescer por igual, por cima do tamanho de texto que a pessoa escolheu.

#### Scenario: Monitor de 27 polegadas

- **WHEN** a janela tem 2560 × 1440
- **THEN** a interface aparece a 135%
