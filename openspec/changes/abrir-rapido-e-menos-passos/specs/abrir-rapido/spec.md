## ADDED Requirements

### Requirement: A tela aberta vem antes do resto

O app SHALL pedir o código e os dados da tela do endereço no começo da carga, e SHALL esperar essa tela aparecer com os dados antes de baixar o que não é dela.

#### Scenario: abrir o Jogar direto pelo endereço

- **WHEN** a pessoa abre `/jogar` num celular simples
- **THEN** o baralho é pedido uma vez só, antes de o React montar, e o palco de partículas e o código das outras telas só descem depois da grade

#### Scenario: a Trilha não é o conteúdo

- **WHEN** a pessoa joga com as próprias palavras
- **THEN** o arquivo da Trilha não é baixado

### Requirement: Guardar para usar sem internet não atrasa a tela

O service worker SHALL responder com o arquivo da rede sem esperar a gravação no cache, e SHALL gravar depois que os pedidos do app sossegarem.

#### Scenario: primeira abertura depois de uma atualização

- **WHEN** há uma versão nova do service worker instalando ou esperando
- **THEN** o cache da versão velha não recebe mais arquivos

### Requirement: Uma tela não fica pesada sem ninguém ver

A CI SHALL reprovar quando o JS que uma tela principal precisa para abrir passar em 20 % do anotado em `scripts/perf/suite/slo.json`, em tamanho ou em número de arquivos.

#### Scenario: uma mudança engorda o Início

- **WHEN** o Início passa de 34 para 43 arquivos de JS
- **THEN** o orçamento do bundle falha e diz qual tela e quanto
