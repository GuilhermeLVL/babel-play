## ADDED Requirements

### Requirement: O health público não descreve a infraestrutura

`GET /api/health` SHALL responder sem o tipo nem o endereço do banco; o tipo do banco SHALL sair só em
`GET /api/ops/saude`, que exige `OPS_SAUDE_TOKEN`. O campo `versao` SHALL continuar no health (o deploy o confere) (SEC-F0-3).

#### Scenario: Estranho consulta o health

- **WHEN** alguém sem token chama `GET /api/health`
- **THEN** o corpo não tem a chave `banco` nem menciona `pglite`/`postgres`, e tem `versao`

#### Scenario: Operador consulta o tipo do banco

- **WHEN** o vigia chama `GET /api/ops/saude` com o Bearer certo
- **THEN** o corpo traz `banco: 'pglite' | 'postgres'`
