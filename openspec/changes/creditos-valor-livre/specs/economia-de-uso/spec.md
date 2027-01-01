## ADDED Requirements

### Requirement: Compra de créditos de valor livre

O sistema SHALL vender créditos de uso por um valor de R$ 10 a R$ 200 em reais inteiros, a 10 créditos por real, com bônus de 10%
a partir de R$ 25, 20% a partir de R$ 50 e 30% a partir de R$ 100. Créditos, bônus e centavos SHALL ser calculados no servidor; o
cliente SHALL informar só os reais. Substitui os pacotes fixos da change `economia-de-uso`.

#### Scenario: Valor com bônus

- **WHEN** uma pessoa adulta, no Grátis ou com plano, compra R$ 50
- **THEN** o pedido é gravado com 600 créditos e a cobrança é de R$ 50,00

#### Scenario: Cliente tenta dizer os créditos

- **WHEN** o pedido chega com créditos, bônus, centavos ou um pacote antigo
- **THEN** é recusado e nada é cobrado

#### Scenario: Valor igual ao de um plano

- **WHEN** uma compra de R$ 149 é paga
- **THEN** só os créditos entram, porque a identificação é pelo pedido

#### Scenario: Durante o teste do Premium

- **WHEN** quem está no teste tenta comprar
- **THEN** nada é cobrado, e a tela diz que a compra abre quando o teste terminar

### Requirement: O Grátis usa a nuvem pagando com créditos

Uma conta Grátis adulta, com login, saldo e permissão de gasto SHALL poder transcrever e traduzir na nuvem, a 1 crédito por minuto na
rápida e 2 na nuance, sem plano. Nenhum outro recurso pago SHALL abrir. O gasto SHALL ser limitado pelos créditos pagos e SHALL falhar
fechado; o orçamento global e a admissão SHALL valer. Sem uma dessas condições, a legenda SHALL seguir no aparelho.

#### Scenario: Sem crédito, sem permissão, menor ou convidado

- **WHEN** um desses pede a nuvem
- **THEN** nada vai ao provedor e nenhum crédito é gasto

#### Scenario: Fala e tradução

- **WHEN** a pessoa fala por um minuto e a fala é traduzida
- **THEN** o minuto é cobrado uma vez, na transcrição

#### Scenario: O provedor falha

- **WHEN** a nuvem não devolve a transcrição
- **THEN** o crédito volta ao saldo

#### Scenario: Só texto

- **WHEN** alguém com saldo pede traduções sem ter falado na nuvem
- **THEN** a tradução na nuvem não abre

#### Scenario: Saiu do Premium

- **WHEN** a assinatura acaba e ainda há saldo
- **THEN** a pessoa continua usando os créditos no Grátis

### Requirement: O bônus não vira dinheiro

Em até 7 dias da compra, o sistema SHALL devolver o que foi pago e não usado. Dentro do pedido, o bônus SHALL ser o último a ser
gasto e SHALL NOT gerar devolução. A tela SHALL dizer isso antes da compra.

#### Scenario: Usou parte

- **WHEN** a pessoa usou 300 dos 1.300 créditos de uma compra de R$ 100 e pede a devolução
- **THEN** voltam R$ 70,00 e os créditos restantes saem do saldo

#### Scenario: Só o bônus sobrou

- **WHEN** restam só os 300 créditos do bônus
- **THEN** não há devolução e os 300 continuam no saldo

### Requirement: O crédito pago não é barrado pelo teto do plano

Quando a conta atinge o teto em dólar do plano, o sistema SHALL somar a ele uma folga por crédito gasto no mês ou ainda no saldo.

#### Scenario: Comprou além do plano

- **WHEN** uma conta no teto do plano tem créditos pagos
- **THEN** a nuvem continua até a folga dos créditos acabar

### Requirement: Aviso de que o Premium compensa mais

A tela SHALL avisar que o Premium sai mais barato a quem não tem plano pago e a quem tem um plano mais barato que ele, quando a
compra já custa a mensalidade do Premium. SHALL NOT mostrar contagem regressiva, urgência nem um valor alto já escolhido.

#### Scenario: Já está no Premium

- **WHEN** quem assina o Premium abre os créditos
- **THEN** o aviso não aparece
