## ADDED Requirements

### Requirement: O checkout é idempotente por conta

`POST /api/billing/assinar` e `POST /api/billing/comprar` SHALL rodar serializados por conta de destino (lease em `travas`,
`server/lib/checkoutIdempotente.ts`) e MUST NOT criar uma segunda cobrança no Asaas enquanto a anterior da conta ainda
se paga: a mesma tentativa (plano, ciclo, meio, versão da matriz e preço) MUST devolver o mesmo link; outra tentativa
pendente MUST ser cancelada no Asaas antes de a nova ser criada; uma tentativa com pagamento confirmado MUST fazer a rota
responder 409 `pagamento_em_confirmacao` sem criar nem cancelar nada. Cada conta SHALL ter no máximo um cliente no Asaas,
achado pela linha ou pelo `externalReference` (SEC-F4-4).

#### Scenario: Cliques repetidos

- **WHEN** a mesma conta chama `/assinar` 30 vezes seguidas com o mesmo plano
- **THEN** o Asaas recebe 1 cliente e 1 assinatura, e as 30 respostas trazem o mesmo link

#### Scenario: Pedidos simultâneos de uma conta nova

- **WHEN** uma conta sem linha em `subscriptions` dispara 10 `/assinar` ao mesmo tempo
- **THEN** nasce 1 cliente e 1 assinatura no Asaas, e todas as respostas são 200 com o mesmo link

#### Scenario: Troca de ciclo antes de pagar

- **WHEN** a conta tem uma assinatura mensal pendente e pede o anual
- **THEN** a mensal é removida no Asaas antes de o anual ser criado, e a linha passa a apontar o anual

#### Scenario: Tentativa já paga

- **WHEN** a assinatura registrada tem pagamento confirmado e o webhook ainda não chegou
- **THEN** `/assinar` responde 409 `pagamento_em_confirmacao` e nada é criado nem cancelado no Asaas

#### Scenario: Compra de créditos repetida

- **WHEN** a conta chama `/comprar` várias vezes com o mesmo pacote e a cobrança anterior segue `PENDING`
- **THEN** a resposta devolve a mesma cobrança, e só uma existe no Asaas

### Requirement: O pagamento de uma tentativa antiga da mesma conta concede e passa a ser a registrada

Um pagamento confirmado, conferido na API do Asaas, de uma assinatura desta MESMA conta que não é a registrada SHALL
conceder pelo valor pago. Se a linha não estiver paga pela cobrança registrada (`trialing`, `canceled` ou período
vencido) e a assinatura paga seguir viva no Asaas, ela MUST passar a ser a registrada (ids, plano, ciclo e matriz da
cobrança) e a tentativa não paga que estava registrada MUST ser cancelada no Asaas; se ela tiver pagamento ou o
cancelamento falhar, o evento SHALL registrar isso no motivo, sem deixar de conceder (SEC-F4-4).

#### Scenario: Órfã paga

- **WHEN** a linha aponta uma tentativa `trialing` não paga e chega o `PAYMENT_RECEIVED` de outra assinatura viva da mesma conta
- **THEN** o plano pago é concedido, a linha passa a apontar a assinatura paga (o "Cancelar" do app a alcança) e a
  tentativa não paga é removida no Asaas
