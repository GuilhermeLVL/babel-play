## ADDED Requirements

### Requirement: Ver a frase em imagens

O sistema SHALL mostrar, ao toque na frase, os desenhos das palavras dela na ordem em que são ditas, um de cada vez, com a palavra e a tradução.

#### Scenario: A conversa continua

- **WHEN** outra fala chega enquanto a pessoa vê as imagens de uma
- **THEN** a frase escolhida fica na tela até ela voltar ao ao vivo

#### Scenario: Desenhos desligados

- **WHEN** a pessoa desligou os desenhos
- **THEN** nenhuma imagem aparece, e a janela diz como ligar

### Requirement: Grifar e anotar

O sistema SHALL deixar grifar e anotar uma palavra ou a frase, e SHALL guardar isso só no aparelho e só quando a sessão for salva.

#### Scenario: Captura descartada

- **WHEN** a captura não é salva
- **THEN** os grifos e as notas dela somem
