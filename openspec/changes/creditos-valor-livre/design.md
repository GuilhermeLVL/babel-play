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

## 2. O Grátis compra e gasta

O dono quer o crédito para "quem usa pouco ou passou do limite". Quem usa pouco está no Grátis.

**Quem entra.** Conta Grátis com login, adulta, com a flag `creditos_de_uso`, a permissão de gasto e saldo. Convidado e perfil
protegido ficam fora. As capacidades do Grátis não mudam: a porta (`creditosAbremANuvem`) é por pedido, como a da nuvem de alívio, e só
a transcrição e a tradução a consultam. Tutor, voz natural, polimento e glossário seguem fechados.

**Quem cobra é a transcrição.** 1 crédito por minuto na rápida, 2 na nuance. A tradução não cobra de novo: ela só abre até 10 minutos
depois de um minuto debitado, e no nível dele. Traduzir só texto, com o saldo cheio, não abre.

**O limite é o que foi pago**, sem mês (`contadoresDosCreditos.ts`):

| Freio                | Transcrição                     | Tradução                     |
| -------------------- | ------------------------------- | ---------------------------- |
| Dólar por crédito    | US$ 0,002 × (debitados + saldo) | US$ 0,002 × debitados        |
| Tokens por crédito   | não usa                         | 5.000 × debitados            |
| Portão e orçamento   | valem                           | valem                        |
| Admissão             | faixa de quem paga              | faixa de quem paga           |
| Pool gratuito do dia | não entra, porque é uso pago    | não entra, porque é uso pago |

A tradução não conta o saldo: se contasse, quem comprasse e nunca gastasse traduziria de graça. Contador que não responde devolve o
crédito e recusa com 503. Se o provedor falha, o crédito volta.

**O último crédito entrega o minuto inteiro.** Ele é cobrado no primeiro segundo; o resto do minuto continua aberto com saldo zero.

**Ordem com a nuvem grátis de alívio.** Quem a aceitou gasta ela primeiro. Os créditos entram quando ela não pode atender.

**Quem sai do Premium** continua usando o saldo. **Quem está no teste** compra depois que ele acaba: durante o teste valem os limites
dele, que o crédito não abre.

**Importar arquivo não gasta crédito.** Um vídeo de uma hora levaria 60 créditos de uma vez, e a permissão fala da legenda ao vivo.

## 3. O crédito pago aumenta o teto em dólar

O teto do Premium (US$ 2,20) fica só US$ 0,44 acima do pior caso do plano. Sem folga, uns 230 créditos já bateriam nele, e quem
comprou 1.300 ficaria barrado até o mês virar. Isto vale para quem tem plano; no Grátis o teto é o do item 2. Cada crédito gasto no mês ou ainda no saldo soma US$ 0,002 (o pior minuto custa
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

No Grátis a conta é a mesma: não há custo de plano por baixo, e o teto de US$ 0,002 por crédito (R$ 0,0112) limita o gasto mesmo que o
provedor encareça. Pelo teto, a pior margem é a de R$ 10: R$ 7,41 − R$ 1,12 = R$ 6,29.

Fora da conta: a taxa de Pix que não volta (R$ 1,99 por compra devolvida) e o chargeback de cartão depois de gastar tudo, que perde o
custo da nuvem e o valor da compra.

## 5. O Premium é muito mais barato por minuto

R$ 19,90 no Premium dão até 1.200 minutos no mês. Os mesmos R$ 20 em crédito dão 200. O aviso aparece para quem não tem plano, e
para quem tem um plano mais barato quando a compra já custa a mensalidade. Quem está no Premium não vê.

## 6. Escolas e revenda

Ficam fora. As contas recebem a tabela como parâmetro, e o `sku` do pedido diz qual tabela valeu: outra venda entra com a sua.
Pelo mesmo motivo, mudar R$ 1 = 10 créditos exige um sku novo.
