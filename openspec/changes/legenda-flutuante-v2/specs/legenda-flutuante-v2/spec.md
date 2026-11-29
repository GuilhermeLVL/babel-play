## ADDED Requirements

### Requirement: A v2 nasce atrás de uma flag desligada

A legenda flutuante v2 SHALL ficar atrás da flag `legenda_flutuante_v2`, semeada desligada e sem regra de plano. Com a flag
desligada, a janela, o painel sem PiP e o botão da captura MUST ser os de hoje.

#### Scenario: Flag desligada

- **WHEN** a pessoa abre a legenda flutuante com `legenda_flutuante_v2` desligada
- **THEN** a Document PiP é pedida no tamanho do formato de hoje e o painel sem PiP é o de hoje

### Requirement: Lista das falas com original, tradução e marcas da força

Com a flag ligada, a janela SHALL mostrar a lista rolável das falas, cada uma com o original e a tradução alinhados ao começo, e
SHALL marcar as palavras pela força (nova pontilhada, aprendendo tracejada, você sabe contínua). Com `forca_na_legenda` ligada a
marca SHALL sair da força 1 a 4.

#### Scenario: Palavra aprendendo

- **WHEN** uma fala fechada tem uma palavra com força 2
- **THEN** a palavra aparece sublinhada tracejada e com `data-forca="2"`

### Requirement: A fala em curso cresce sem piscar

A fala em curso SHALL crescer no fim da lista sem recriar as palavras já mostradas: só a cauda provisória MAY trocar de estilo, e
uma palavra corrigida SHALL trocar só o próprio texto.

#### Scenario: Parcial que cresce e é corrigido

- **WHEN** o parcial "Yeah the last gold" vira "Yeah the last goal was"
- **THEN** os quatro primeiros nós de palavra são os mesmos e só um nó é acrescentado

### Requirement: Rolagem com âncora e "N novas"

A lista SHALL seguir o fim enquanto a pessoa não rola. Ao rolar para cima, SHALL parar de seguir e mostrar "N novas" quando falas
fecharem, numa linha que não cobre texto; o botão e a tecla `End` SHALL voltar ao fim. A fala longa MUST NOT ser cortada sem
aviso: a lista rola e a borda de cima avisa que há texto acima.

#### Scenario: Rolou para cima

- **WHEN** a pessoa rola a lista para cima e duas falas fecham
- **THEN** aparece "2 novas" e, ao tocá-lo, a lista volta ao fim

### Requirement: Topo com no máximo quatro controles

O topo SHALL mostrar o estado ("Ao vivo" ou "Pausada") e no máximo quatro controles, todos dentro da janela em 320×180, 480×270 e
640×360; letra, atalhos e "Voltar ao Frasy" SHALL ficar no menu "Mais". Espaço, +, −, End e Esc SHALL funcionar.

#### Scenario: Janela pequena

- **WHEN** a janela mede 320×180
- **THEN** nenhum controle sai da janela, só a fala atual e a anterior aparecem e as palavras ficam na gaveta

### Requirement: Palavras desta sessão e salvar

Tocar uma palavra SHALL marcá-la e pô-la em "Palavras desta sessão" (coluna na janela larga, gaveta na estreita, fichas no
celular), com a glosa e o salvar pelo fichamento de hoje, mostrando o que ele respondeu. O marcador da legenda segura MUST NOT
virar palavra.

#### Scenario: Salvar uma palavra

- **WHEN** a pessoa toca "drinks" e depois "Salvar"
- **THEN** o fichamento recebe a palavra, a frase, o idioma e a glosa, e a janela mostra a resposta dele

### Requirement: O mesmo desenho sem Document PiP

Onde não há Document PiP (celular, tablet abaixo de 720 px, Quest e navegador sem PiP), a v2 SHALL aparecer dentro do app com o
mesmo desenho: no computador numa caixa redimensionável; no celular embaixo, acima dos controles da captura, com alvos de 44 px.

#### Scenario: Celular

- **WHEN** a pessoa, no celular com a flag ligada, toca "Legendas flutuantes" durante a captura
- **THEN** a lista aparece embaixo, o "Encerrar" continua à mão e não há rolagem de lado

### Requirement: Nada novo vai ao servidor

A v2 MUST NOT enviar nada novo ao servidor. As palavras da sessão SHALL viver na memória da janela, e a escala da letra SHALL
ficar num armazém do aparelho por conta, apagado ao trocar de conta.

#### Scenario: Troca de conta

- **WHEN** outra conta entra no mesmo aparelho
- **THEN** a escala guardada pela conta anterior é apagada

### Requirement: A janela por cima de tudo sempre com estilo

A Document PiP SHALL receber o CSS que a página já carregou como texto, na ordem da cascata, e as folhas que chegarem depois,
sem depender de a janela baixar nada.

#### Scenario: Rede da janela presa

- **WHEN** os pedidos de rede da janela não completam
- **THEN** a janela ainda mostra a fonte e o fundo do app

### Requirement: O desenho acompanha o formato da janela

A janela SHALL escolher o modo pelo tamanho real: faixa (baixa e larga) só com a fala em exibição e os controles numa pílula,
alto (retrato) com a lista numa coluna, compacto, médio e completo. Em nenhum tamanho um controle MAY sair da janela, cobrir
outro controle ou causar rolagem de lado.

#### Scenario: Faixa de 1200×90

- **WHEN** a pessoa deixa a janela com 1200×90
- **THEN** não há topo, legenda das marcas nem coluna; original e tradução aparecem numa linha cada

### Requirement: A fala não some antes de dar para ler

Na faixa, a fala em exibição SHALL ficar pelo menos o tempo de leitura dela (proporcional ao texto) antes de dar lugar à
seguinte; com o mouse por cima, SHALL ficar; ← e → SHALL navegar fala a fala, e "Ao vivo" SHALL voltar.

#### Scenario: Duas falas rápidas

- **WHEN** uma fala curta fecha e a próxima começa logo
- **THEN** a primeira continua na tela até o tempo de leitura dela passar

### Requirement: Histórico da sessão só no aparelho

A janela SHALL abrir o histórico das falas fechadas da sessão, com busca e copiar, sem parar o ao vivo. O histórico MUST ficar
só no aparelho, num armazém por conta, MUST NOT ser gravado para uma conta diferente da que o produziu e SHALL ser apagado
quando a captura começa ou termina.

#### Scenario: Troca de conta com gravação pendente

- **WHEN** a conta muda antes de o histórico ser gravado
- **THEN** nada é gravado e a memória esquece as falas

### Requirement: Tema da janela

A pessoa SHALL escolher o tema da janela (do app, claro ou escuro) e o que mostrar (os dois, original ou tradução); a escolha
SHALL ficar no aparelho, por conta, com contraste AA.

#### Scenario: Escuro com o app claro

- **WHEN** a pessoa escolhe "Escuro" no "Mais"
- **THEN** a janela fica escura e continua assim ao reabrir
