## ADDED Requirements

### Requirement: O crédito de IA avisa antes de acabar

O vigia da saúde do negócio SHALL conferir o limite que resta na chave do OpenRouter e SHALL ficar vermelho abaixo do mínimo ou com a chave recusada. O valor da
chave MUST NOT aparecer na resposta nem no log.

#### Scenario: Pouco crédito

- **WHEN** restam menos de US$ 5 na chave
- **THEN** a checagem `credito_ia` fica vermelha com o valor que resta

#### Scenario: O provedor não respondeu

- **WHEN** a consulta falha por rede
- **THEN** a checagem segue verde e diz que não deu para conferir

#### Scenario: Acabou no meio do uso

- **WHEN** o provedor responde 402 a uma chamada real
- **THEN** sai um erro `ia_credito_esgotado`, no máximo um por hora em cada instância
