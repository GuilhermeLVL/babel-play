# Decisões

## 1. O bônus é o último a ser gasto e não vale dinheiro

Dentro de um pedido, os créditos pagos saem primeiro. A devolução é proporcional aos pagos que sobraram.

| R$ 100 = 1.000 pagos + 300 de bônus | Volta                       |
| ----------------------------------- | --------------------------- |
| Nada usado                          | R$ 100,00                   |
| 300 usados                          | R$ 70,00                    |
| 1.000 usados (sobra só o bônus)     | nada; os 300 ficam no saldo |

A alternativa era dividir o dinheiro por todos os 1.300. Com ela, gastar 1.000 e devolver os 300 do bônus renderia R$ 23: o bônus
viraria dinheiro. Ao devolver, o bônus que restava sai junto do saldo. A tela diz a regra **antes** da compra.

## 2. Só compra quem tem plano pago

A nuvem só gasta crédito de quem tem um plano com nuvem (`abrirConsumoDeNuvem` e `managedCloudStt`). Vender para o Grátis seria
vender algo que não funciona. Para ele a tela explica isso e mostra o Premium. Quem voltar ao Grátis mantém o saldo, parado.

Abrir o crédito para o Grátis pede outra change: liberar transcrição e tradução na nuvem sem plano, com cotas e admissão próprias.

## 3. O crédito pago aumenta o teto em dólar

O teto do Premium (US$ 2,20) fica só US$ 0,44 acima do pior caso do plano. Sem folga, uns 230 créditos já bateriam nele, e quem
comprou 1.300 ficaria barrado até o mês virar. Cada crédito gasto no mês ou ainda no saldo soma US$ 0,002 (o pior minuto custa
US$ 0,0019). O orçamento global do mês continua valendo para todos.

## 4. A conta, no pior caso

Compra gasta por inteiro, no nível mais caro para nós (rápida, R$ 0,65 por hora), com a pior taxa entre Pix (R$ 1,99) e cartão
(2,99% + R$ 0,49) e imposto estimado de 6%. `npm run ia:custo` imprime a tabela, e um teste cobra margem positiva em todo valor.

| Compra | Créditos | Líquido   | Custo    | Margem    |
| ------ | -------- | --------- | -------- | --------- |
| R$ 10  | 100      | R$ 7,41   | R$ 1,08  | R$ 6,33   |
| R$ 25  | 275      | R$ 21,51  | R$ 2,98  | R$ 18,53  |
| R$ 50  | 600      | R$ 45,01  | R$ 6,50  | R$ 38,51  |
| R$ 100 | 1.300    | R$ 90,52  | R$ 14,08 | R$ 76,44  |
| R$ 200 | 2.600    | R$ 181,53 | R$ 28,17 | R$ 153,36 |

Fora da conta: a taxa de Pix que não volta (R$ 1,99 por compra devolvida) e o chargeback de cartão depois de gastar tudo, que perde o
custo da nuvem e o valor da compra.

## 5. O Premium é muito mais barato por minuto

R$ 19,90 no Premium dão até 1.200 minutos no mês. Os mesmos R$ 20 em crédito dão 200. O aviso aparece para quem não tem plano, e
para quem tem um plano mais barato quando a compra já custa a mensalidade. Quem está no Premium não vê.

## 6. Escolas e revenda

Ficam fora. As contas recebem a tabela como parâmetro, e o `sku` do pedido diz qual tabela valeu: outra venda entra com a sua.
Pelo mesmo motivo, mudar R$ 1 = 10 créditos exige um sku novo.
