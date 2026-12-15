## ADDED Requirements

### Requirement: Canal publicado para avisar de falha de segurança

O build do site público SHALL gerar `/.well-known/security.txt` (RFC 9116) com `Contact` igual a um canal já
publicado pelo projeto, `Expires` a menos de um ano do build, `Preferred-Languages: pt, en` e `Canonical` da URL do
site; o Worker e o self-host SHALL servi-lo como texto (SEC-F0-5).

#### Scenario: Build do site

- **WHEN** o build gera o site público
- **THEN** `dist/.well-known/security.txt` existe com `Contact: mailto:contato@frasy.com.br` e `Expires` no futuro e a menos de um ano

#### Scenario: Pedido ao Worker

- **WHEN** alguém pede `https://frasy.com.br/.well-known/security.txt`
- **THEN** o Worker entrega o arquivo do `ASSETS`, sem redirecionar ao app nem responder 404
