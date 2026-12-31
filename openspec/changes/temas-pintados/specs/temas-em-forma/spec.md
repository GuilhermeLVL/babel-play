## ADDED Requirements

### Requirement: Cena pintada

Um tema SHALL poder tirar a sua forma de uma ilustração, com uma versão em que o grão é luz e outra em que ele é tinta, e SHALL mexer só o que na cena se mexe.

#### Scenario: Trocar do escuro para o claro

- **WHEN** a pessoa passa um tema pintado para o modo claro
- **THEN** a cena vira desenho a tinta, sem parecer um negativo

#### Scenario: A imagem não chega

- **WHEN** o arquivo da cena não abre
- **THEN** fica o que estava na tela, e o app segue funcionando

#### Scenario: Menos movimento

- **WHEN** a pessoa pede menos movimento, ou o aparelho não aguenta
- **THEN** a cena aparece inteira e parada

### Requirement: A cena do tema é a casa do Início

No Início a cena do tema SHALL ficar mais tempo que os convites e SHALL voltar depois de cada um. No Ao vivo parado SHALL aparecer a cena do tema.

#### Scenario: Ninguém mexe

- **WHEN** a pessoa só olha o Início
- **THEN** a cena do tema fica 14 segundos, um convite fica cerca de 4, e ela volta
