## ADDED Requirements

### Requirement: A pessoa responde passando pela porta

O sistema SHALL mostrar a tradução e até três portas com palavras do mesmo idioma, uma delas a certa, e SHALL contar como resposta a
porta da faixa em que a pessoa está quando chega nela.

#### Scenario: Mudar de faixa e passar

- **WHEN** a pessoa muda de faixa e a porta chega
- **THEN** a palavra daquela faixa vale como resposta, a certa é mostrada e dita, e a próxima pergunta entra

#### Scenario: Ir logo

- **WHEN** a pessoa confirma a faixa em que já está (toca de novo na palavra ou aperta a seta para cima)
- **THEN** a pista corre até a porta sem esperar o tempo

### Requirement: O ritmo segue o acerto

A pista SHALL apertar o passo a cada três acertos seguidos, até um teto, e SHALL voltar ao passo calmo no erro. Errar não tira vida
nem encerra a rodada.

#### Scenario: Erro depois de uma sequência

- **WHEN** a pessoa erra depois de seis acertos seguidos
- **THEN** a próxima porta chega no tempo do nível, sem aceleração

### Requirement: Joga-se sem ver a pista e sem movimento

As palavras SHALL ser botões de verdade, alcançáveis por teclado e leitor de tela. Com menos movimento pedido, a pista SHALL ficar
parada e sem relógio, e tocar na palavra responde.

#### Scenario: Menos movimento

- **WHEN** a pessoa pediu menos movimento
- **THEN** não há contagem nem pista correndo, e a escolha da palavra é a resposta

### Requirement: O jogo é do desenho do Sinal

O sistema SHALL mostrar o Corredor na grade apenas com o visual do Sinal ligado.

#### Scenario: Sinal desligado

- **WHEN** a flag `visual_sinal` está desligada para a pessoa
- **THEN** a grade é a de antes
