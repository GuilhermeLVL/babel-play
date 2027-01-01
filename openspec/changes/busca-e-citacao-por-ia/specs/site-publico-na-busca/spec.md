## ADDED Requirements

### Requirement: Os robôs de busca leem o site público

As páginas públicas SHALL responder 200 com o texto no HTML aos robôs de busca, inclusive os de busca com IA. O `robots.txt` SHALL manter
fechados `/app`, `/api` e `/auth`.

#### Scenario: Robô de busca com IA

- **WHEN** `OAI-SearchBot`, `Claude-SearchBot` ou `PerplexityBot` pede um guia
- **THEN** recebe 200 e o texto do guia, sem precisar de JavaScript

### Requirement: Medição publicada tem método

Toda página que publica um número medido pelo Frasy SHALL dizer a data, o método, o tamanho da amostra e o limite da conclusão. Célula sem
amostra suficiente SHALL dizer isso em vez de mostrar um número.

#### Scenario: Amostra pequena

- **WHEN** um aparelho ainda não tem amostra suficiente
- **THEN** a página diz que a amostra é pequena, e nenhum número aparece

### Requirement: O guia diz quem escreveu, quem revisou e de onde veio

Um guia publicado SHALL mostrar autor, revisão e data da última mudança, e SHALL citar a fonte de toda afirmação de estudo. Os dados
estruturados SHALL repetir só o que está visível na página.

#### Scenario: Guia sem fonte

- **WHEN** um guia declara uma afirmação de estudo sem fonte
- **THEN** o build falha e diz qual guia

### Requirement: Sem páginas em massa

O site SHALL NOT publicar páginas geradas sem revisão humana. As páginas de livro SHALL ter um teto de 20 até nova decisão.

#### Scenario: A 21ª página de livro

- **WHEN** o catálogo marca um 21º livro para virar página
- **THEN** o build falha
