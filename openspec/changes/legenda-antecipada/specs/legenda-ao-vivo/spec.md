## ADDED Requirements

### Requirement: O texto do fim da fala não espera o silêncio

Com a flag `legenda_antecipada`, o sistema SHALL mostrar o texto do fim da fala assim que o reconhecimento no aparelho acabar, e SHALL traduzi-lo só no aparelho até o final
confirmar.

#### Scenario: A pessoa continua depois de uma pausa

- **WHEN** a fala segue depois de o texto antecipado aparecer
- **THEN** a fala continua na mesma linha, e o texto na tela não encolhe

#### Scenario: O final é igual ao antecipado

- **WHEN** o final chega com o mesmo texto
- **THEN** a tradução já feita é usada, sem outro pedido

### Requirement: A fala longa é cortada na respiração

Passado o tempo máximo, o sistema SHALL esperar uma pausa curta para cortar, até um limite fixo.

#### Scenario: Ninguém respira

- **WHEN** não há pausa até o limite
- **THEN** a fala é cortada no limite
