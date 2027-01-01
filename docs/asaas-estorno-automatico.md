# Estorno por Pix sem esperar o código no painel

**Estado: construído e DESLIGADO.** Sem o segredo `ASAAS_SAQUE_TOKEN` a rota fica fechada, e cada estorno por Pix espera o
dono autorizar no painel do Asaas (como na prova real de 01/01/2027).

## O que faz

O Asaas pode perguntar a um sistema nosso antes de soltar um saque ([documentação](https://docs.asaas.com/docs/mecanismo-para-validacao-de-saque-via-webhooks)).
O Frasy responde em `POST /api/billing/saque/asaas` e diz **sim** só quando tudo bate:

- é estorno Pix (`PIX_REFUND`); transferência, conta, QR Code, recarga e split são **sempre recusados**;
- o próprio Frasy pediu o estorno daquela cobrança nos últimos 30 minutos, com o valor exato;
- a cobrança existe no Asaas, é Pix, está paga e ainda tem aquele valor a devolver;
- o pedido não foi usado por outro estorno.

Toda recusa vira alerta (`billing_saque_recusado`). Uma recusa que você não reconhece pode ser a chave da API na mão de
outra pessoa: troque a chave no painel.

## O que ainda NÃO se sabe

**A documentação não diz se essa validação dispensa o código por SMS ou app nos estornos.** Ela descreve a validação como um
controle a mais. Só o teste real no sandbox responde. Se o estorno continuar "Aguardando autorização crítica" mesmo com a
resposta `APPROVED`, isto não resolve, e o caminho é pedir ao Asaas a liberação para a conta (a outra opção deles exige IP
fixo, que o Worker não tem).

## Testar no sandbox

1. Gere um segredo novo, de 32 caracteres ou mais, **diferente** do `ASAAS_WEBHOOK_TOKEN`. Não cole em chat, issue ou PR.
2. Grave no staging: `npx wrangler secret put ASAAS_SAQUE_TOKEN -c wrangler.jsonc --env staging`.
3. No painel do **sandbox**: menu do usuário → Integrações → Mecanismos de segurança. Informe a URL do staging com
   `/api/billing/saque/asaas`, o e-mail para erros e o mesmo segredo. Marque **"Ativar autorização de saque para estornos
   Pix"**.
4. **Desmarque "Validar também saques via interface".** Com ela marcada, o Frasy recusa também as transferências que você
   mesmo fizer pelo painel.
5. Assine no staging por Pix, pague com a simulação do sandbox e cancele.
6. Confira a cobrança no painel do sandbox. Esperado: estorno concluído **sem** pedir código. Nos logs do Worker:
   `billing_saque_aprovado`.
7. Faça uma transferência pela API do sandbox, se puder: ela tem de ser recusada.

## Ligar em produção (só depois do sandbox passar)

Os mesmos passos 1 a 4, com outro segredo, no Worker de produção e na conta real. Se o firewall da Cloudflare tiver regra
para `/api/billing/webhook/asaas`, inclua `/api/billing/saque/asaas` nela: um desafio de robô ali conta como falha.

## O que muda no dia a dia

- **Estorno feito à mão no painel também pode ser recusado**, porque o Frasy não o pediu. Use Admin → Cobrança, ou desligue
  a validação antes.
- **Transferência pela API** passa a ser sempre recusada.
- **Se o Frasy ficar fora do ar**, o Asaas tenta três vezes e cancela o estorno. A conferência diária acha e alerta
  (`billing_estorno_falhou`).

## Desligar

No painel, desmarque a opção de estornos Pix **primeiro**; depois apague o segredo (`npx wrangler secret delete
ASAAS_SAQUE_TOKEN -c wrangler.jsonc`). Na ordem inversa, o Asaas pergunta a uma rota fechada e cancela os estornos.
