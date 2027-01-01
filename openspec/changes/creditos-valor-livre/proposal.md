# Créditos de valor livre, com bônus por faixa

## Why

O dono quer que a pessoa coloque quanto crédito quiser, com um incentivo para valores maiores (decisão de 01/01/2027). Os três
pacotes fixos da change `economia-de-uso` (D7) não permitem isso. Nenhum foi vendido: a flag `creditos_de_uso` nunca foi ligada.

## What Changes

- Valor livre de R$ 10 a R$ 200, em reais inteiros. R$ 1 = 10 créditos.
- Bônus sobre a compra inteira: 10% a partir de R$ 25, 20% a partir de R$ 50 e 30% a partir de R$ 100.
- Os pacotes `u60`, `u150` e `u330` saem da venda. Um pedido antigo deles segue válido.
- O servidor recebe só os reais e conta créditos e bônus.
- A devolução em 7 dias volta o que foi pago e não usado; o bônus não vale dinheiro.
- A devolução só é dita como feita quando o Asaas conclui o estorno.
- A tela avisa quando o Premium sai mais barato.
- Só compra quem tem um plano pago valendo.
- O crédito pago aumenta o teto em dólar da conta.

Não mudam: 1 crédito por minuto na rápida, 2 na nuance e 4 no polimento; não vencem; só adulto; identificação pelo pedido.

## Impact

`src/core/planos.ts`, `src/core/economia/creditosDeUso.ts`, `server/routes/creditosDeUso.ts`, `server/lib/{creditosDeUso,tetoUsdDaConta}.ts`, `PainelDeCreditosDeUso.tsx`. Sem migração. A flag continua desligada.
