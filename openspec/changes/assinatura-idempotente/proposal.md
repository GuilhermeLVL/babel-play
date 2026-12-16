## Why

A F4 da auditoria de segurança (`security/F4-findings.md` na branch `security/f1-f4-local`) confirmou o **SEC-F4-4 (P2)**:
`POST /api/billing/assinar` criava uma assinatura NOVA no Asaas a cada chamada e não reaproveitava nem cancelava a
anterior. Contra um Asaas falso local: 30 chamadas da mesma conta = 30 assinaturas e 1 cliente; 10 chamadas
simultâneas de uma conta nova = 10 clientes para o mesmo CPF. As órfãs são RECORRENTES (geram fatura todo mês, com
o e-mail que veio no corpo do pedido), e a linha só guardava o id da última: se a pessoa pagasse o link de uma
tentativa antiga, o "Cancelar" do app cancelava a tentativa não paga e a paga seguia cobrando. `/comprar` tinha o
mesmo padrão (uma cobrança avulsa e, sem assinatura, um cliente Asaas novo por clique).

## What Changes

- **Trava do checkout por conta:** `/assinar` e `/comprar` rodam sob uma lease na tabela `travas` (linha
  `g:checkout:<conta>`, `server/lib/checkoutIdempotente.ts`), o mesmo mecanismo dos jobs. Quem chega com a lease
  tomada espera (até 25 s) e então vê o que o primeiro criou; passado isso, 409 `checkout_em_andamento`.
- **`/assinar` reaproveita ou cancela a tentativa anterior**, perguntando ao Asaas (a linha não sabe se o link foi pago):
  - viva, sem pagamento, mesmo plano, ciclo, meio, versão da matriz e preço → devolve o MESMO link (`reaproveitada: true`);
  - viva, sem pagamento, outra cobrança (ou só com fatura vencida) → é CANCELADA no Asaas antes de a nova nascer; se o
    cancelamento falhar, 502 e nada novo é criado;
  - viva e com pagamento confirmado → 409 `pagamento_em_confirmacao` (o webhook vai conceder; não se abre outra);
  - removida/inativa no Asaas → nada a fazer, cria a nova.
- **Um cliente Asaas por conta:** o da linha, senão o que o Asaas já tem com o nosso `externalReference`
  (`buscarClientePorReferencia`), senão um novo.
- **`/comprar` reaproveita a cobrança PENDENTE do mesmo pacote** (conferida no Asaas); vencida, removida ou paga não é
  tocada (a vencida ainda pode ser paga e creditar) e uma nova nasce.
- **Webhook — adoção da tentativa paga:** um pagamento confirmado (conferido na API) de uma assinatura desta MESMA conta
  que não é a registrada continua concedendo pelo valor pago, como já fazia; e, se a linha não está paga pela
  registrada (`trialing`/`canceled`/período vencido) e a paga segue viva no Asaas, ela passa a ser a registrada e a
  tentativa não paga que estava registrada é cancelada no Asaas (se tiver pagamento, ou o cancelamento falhar, fica
  no motivo do evento, para o admin).

Sem migração: a lease usa a tabela `travas` que já existe.

## Decisões e riscos aceitos

- **Lease, não `SELECT … FOR UPDATE` nem trava consultiva.** O checkout conversa com o Asaas (até 15 s por chamada);
  segurar uma transação aberta por isso prenderia uma conexão do Hyperdrive (e o PGlite inteiro), e o Hyperdrive não
  suporta trava consultiva. A lease vence em 300 s (mais que o dobro do pior caso: 8 chamadas de 15 s) se o processo morrer no meio.
- **O webhook decide pelo valor pago, como antes.** Um valor fora da matriz numa assinatura que não é a registrada
  continua `nao-aplicado` (fila do admin, com o motivo) — registrado, não perdido.
- **Duas cobranças pagas da mesma conta** (a registrada também tem pagamento): nada é adotado nem concedido; o evento
  fica `nao-aplicado` (fila do admin) para estornar uma delas. Numa linha `canceled`, só pagamento dos últimos 3 dias
  conta como "em confirmação" — os antigos (antes de um estorno/chargeback) não travam a conta.
- **Corrida residual de milissegundos** entre conferir que a tentativa não tem pagamento e cancelá-la: se o pagamento
  entrar exatamente aí, o webhook concede pelo valor (a tentativa foi removida, então não é adotada nem renova).
- **Linha cancelada cuja assinatura antiga segue VIVA e paga no Asaas** (cancelada só no nosso banco): `/assinar` responde
  409 `pagamento_em_confirmacao` até alguém resolver no painel — preferimos travar a abrir uma segunda cobrança para
  quem já está sendo cobrado. O cancelamento do app remove a assinatura no Asaas, então isso só acontece por fora dele.
- **Fora do escopo:** o e-mail do cliente Asaas continua vindo do corpo do pedido (H-F4-6, notificação a terceiro) e
  não há teto próprio de checkouts por hora além do `writeLimiter`; com a idempotência, um teto deixa de ser
  necessário para conter órfãs.
