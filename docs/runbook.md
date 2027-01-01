# Runbook — operar o Frasy em produção

Este documento responde perguntas de **plantão**: o serviço está de pé? por que caiu? o que faço
agora? Ele não substitui [`docs/deploy.md`](deploy.md), que explica como **subir** e o que cada
variável faz — aqui é o que se lê com o serviço já rodando, e às vezes já quebrado.

Tudo abaixo foi verificado por execução na rodada de saneamento de 2026-09-09, salvo onde estiver
escrito "inferido". As seções 0, 0.1 a 0.5 e 12 entraram na Fase 6 do lançamento (2026-09-24), para
a produção no Worker da Cloudflare (+ Supabase e R2); a decisão está no
[ADR 0015](adr/0015-cloudflare-workers-no-lugar-do-fly.md).

---

## 0. INCIDENTE — uma página

Algo quebrou, vazou, ou está gastando dinheiro sem parar. Faça nesta ordem, e anote a HORA de cada
passo num arquivo (`incidentes/AAAA-MM-DD.md` fora do repositório público) — a ANPD e o pós-mortem
vão pedir a linha do tempo.

**1. DETECTAR — o que está errado, desde quando, quem é afetado.**

- Sinais: e-mail do UptimeRobot (queda), falha do `backup-pg-dump.yml`, issue `producao-caiu` aberta pelo
  `uptime.yml`, alerta do Sentry, alerta de gasto do Groq/OpenRouter, reclamação de usuário.
- Primeiro olhar: `curl -s https://<domínio>/api/ready | jq .` · `npx wrangler tail -c wrangler.jsonc`
  (ou o painel da Cloudflare → Workers → `frasy` → Logs, a observabilidade está ligada) · Sentry → Issues das últimas 24 h.

**2. CONTER — as chaves de emergência** (cada uma é um secret do Worker; para trocar UMA, rode
`npx wrangler secret put NOME -c wrangler.jsonc` (produção é o ambiente raiz do `wrangler.jsonc`; o staging leva
`--env staging`) e digite o valor; vale a partir da próxima requisição, sem reiniciar nada. Para VOLTAR uma chave posta pelo `scripts/cloudflare/secrets.ts`, use `wrangler secret put NOME` com `1` ou `wrangler secret delete NOME [--env staging]`; tirar a chave do `.secrets.*.json` e reenviar NÃO apaga o secret (o `secret bulk` só cria ou atualiza).):

| situação                                                       | chave                                               |
| -------------------------------------------------------------- | --------------------------------------------------- |
| IA gastando demais, abuso de prompt, provedor respondendo lixo | `AI_ENABLED=0` (o app volta para os modelos locais) |
| cobrança errada, webhook suspeito, preço errado na tela        | `CHECKOUT_ENABLED=0` (quem já assina segue)         |
| enxurrada de contas falsas, ataque de cadastro                 | `SIGNUP_ENABLED=0`                                  |

O que cada chave faz, exatamente (as três ficam no inventário `server/lib/config.ts`; ausente = ligada):

- `AI_ENABLED=0` — desliga TODA IA de nuvem na hora (tradução, transcrição, tutor em `/api/tutor/chat`,
  com `/api/gemini/chat` como alias temporário); o app segue com os modelos locais. Volte com `1`.
- `CHECKOUT_ENABLED=0` — assinar e comprar respondem 503 com mensagem clara; quem já paga continua
  com o plano e o webhook do Asaas continua processando o que chegar.
- `SIGNUP_ENABLED=0` — conta que o banco ainda não conhece recebe 403 `cadastro_fechado` em qualquer
  rota e a tela esconde `Criar conta`. **Desligue também o cadastro no painel do Supabase**
  (Authentication → Providers → _Allow new users to sign up_), senão o login cria a identidade lá.
  | deploy novo quebrou | rollback (§0.3) |
  | suspeita de vazamento de chave | trocar a chave NO PROVEDOR primeiro, depois `wrangler secret put` ou `scripts/cloudflare/secrets.ts` (§6) |
  | tráfego hostil | Cloudflare → Security → "Under Attack Mode"; bloquear o país/ASN/IP na WAF |

**3. COMUNICAR.**

- Página de status do UptimeRobot: incidente aberto com uma frase ("tradução por IA indisponível;
  transcrição local funciona") — sem culpar ninguém, sem prometer hora.
- **Incidente com dado pessoal** (vazamento, acesso indevido, perda): isto é um incidente de
  segurança da LGPD (art. 48). O Frasy é **agente de pequeno porte** (Res. CD/ANPD 2/2022), e a
  Res. CD/ANPD 15/2024 dá a ele prazo **em dobro: 6 dias úteis** a partir de quando se soube do
  incidente para comunicar a ANPD (formulário no site da ANPD) e os titulares afetados — quando o
  incidente puder causar risco ou dano relevante. Na dúvida, comunique. A comunicação diz: o que
  aconteceu, quais dados, quantos titulares, o que foi feito, o que o titular pode fazer, e o contato
  do encarregado. Guarde o registro do incidente por **5 anos**, mesmo o que não for comunicado.
- Operador envolvido (Supabase, Groq, Asaas…): abra chamado com o operador e peça o relatório dele.

**4. CORRIGIR** — a causa, não só o sintoma. Teste que reproduz o defeito ANTES do conserto (TDD),
deploy pelo workflow, e só então desligue a chave de emergência.

**5. PÓS-MORTEM** em até 5 dias úteis, sem culpados: linha do tempo, impacto (usuários, minutos,
reais), causa raiz, o que detectou (e o que deveria ter detectado antes), ações com dono e data.

### 0.1 SLO e os dois alertas

- **SLO: 99,5 % de disponibilidade por mês** (≈ 3 h 36 min de indisponibilidade tolerada), medido
  pelo UptimeRobot em `GET /api/ready` a cada 5 min, de fora (passa pelo Cloudflare).
- **Alerta 1 — indisponibilidade:** o monitor HTTP do UptimeRobot em `/api/ready` falhou 2 vezes
  seguidas → e-mail + app. (O `uptime.yml` do GitHub, com `HEALTH_URL`, é o segundo par de olhos.)
- **Alerta 2 — backup parado:** o workflow `backup-pg-dump.yml` (segunda, 06:00 UTC) reprova em vez de ficar verde
  sem backup, e o GitHub avisa por e-mail quem o dispara. Olhe também o último `semanal/AAAA-MM-DD.dump` no
  bucket `frasy-backups`: com mais de 8 dias, o backup parou. Backup que falha em silêncio é o pior tipo de falha.

Os erros de aplicação (Sentry) não são alerta de página: são revisados todo dia útil.

### 0.1-bis Os alertas do servidor: o que chega, de onde, e o que fazer

No Worker (produção e staging) os erros e avisos do servidor chegam por **e-mail** (`ALERTA_EMAIL_DESTINO`, via
Resend; `server/lib/alertaPorEmail.ts`) e o vigia `saude-do-negocio.yml` abre uma **issue** `saude-do-negocio` quando
algo importante está vermelho (cobrança pendente, cron parado, orçamento de IA, backup velho). Um e-mail por evento por
hora (por dia nos avisos de estado); o `requestId` do e-mail amarra a linha nos **Workers Logs** (Cloudflare → Workers →
`frasy` → Logs). O Sentry não está configurado; o diário em disco não existe no Worker.

| O que chegou (assunto do e-mail ou item da issue)                                              | O que significa                                                                                                                                             | O que fazer                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `billing_webhook_token_invalido`                                                               | O Asaas (ou alguém) chamou o webhook com token errado. 15 falhas seguidas **param a fila do Asaas**: nenhum pagamento concede plano.                        | Confira `ASAAS_WEBHOOK_TOKEN` no Worker contra o token do webhook no painel do Asaas (Integrações → Webhooks). Se a fila foi pausada, reative-a no Asaas e reaplique os eventos pendentes (item abaixo).                             |
| `cobranca_pendente` (issue) ou `billing_evento_nao_aplicado`                                   | Um pagamento chegou e o plano **não** foi concedido (compra não encontrada, parcela desconhecida…).                                                         | Admin › Cobrança lista os pendentes; corrija a causa (ex.: registrar a compra) e use "Reprocessar". É idempotente. Se o cliente pagou e não recebeu, conceda o plano à mão (Admin › Contas) e registre o motivo.                     |
| `billing_assinatura_divergente`, `billing_plano_divergente`, `billing_parcelamento_divergente` | O que o Asaas diz não bate com o que está no banco (valor, ciclo, assinatura).                                                                              | Abra a cobrança no Asaas pelo `requestId`/id do evento nos logs; vale o que foi **pago**. Se o plano ficou errado, corrija em Admin › Contas e anote.                                                                                |
| `billing_parcela_ambigua`, `billing_valor_ambiguo`                                             | O valor pago serve a dois planos (a parcela de R$ 12,49 é do Plus e do Premium). O sistema não adivinha.                                                    | Veja qual plano a pessoa escolheu (histórico da compra) e reaplique o evento ou conceda o plano certo.                                                                                                                               |
| `billing_reconciliacao_divergente`                                                             | A reconciliação diária achou um pagamento confirmado no Asaas (últimos 45 dias) que nunca gerou evento: o webhook se perdeu.                                | Em `BILLING_RECONCILE_MODE=report` (padrão) confira o pagamento no Asaas e reaplique em Admin › Cobrança; com `apply` o job já reaplica e o log `job_fim` traz `reaplicadas`. Se repetir, o webhook está fora: veja o token e a URL. |
| `billing_webhook_marca_presa`                                                                  | Falhou aplicar o pagamento **e** falhou desmarcar o evento: o Asaas não vai reentregar.                                                                     | Reprocesse o evento em Admin › Cobrança. É o único caso em que um pagamento pode ficar sem efeito sem aviso na tela.                                                                                                                 |
| `job:<nome>` (issue) ou `job_falhou` / `cron_falhou`                                           | Um cron não termina há mais de 1,5 ciclo + 2 h, ou lançou erro.                                                                                             | Veja `job_falhou` nos logs (campo `error`); rode o job à mão (`npm run job -- <nome>`) e confira a lease (linha `g:job:<nome>` em `travas`). Falha repetida de retenção de áudio é questão de LGPD: não deixe passar.                |
| `ia_orcamento_alerta_80`, `ia_orcamento_diario_alerta_80`                                      | O orçamento de IA do mês/dia chegou a 80%. A 100% a nuvem fecha para todos (a legenda segue no aparelho).                                                   | Veja `0.5` abaixo; suba `AI_BUDGET_USD_*` ou investigue o gasto (`ia_gasto_anomalo_usuario`).                                                                                                                                        |
| `credito_ia` (issue) ou `ia_credito_esgotado`                                                  | O crédito do OpenRouter está no fim (menos de US$ 5 na chave), acabou (402) ou a chave foi recusada. O dinheiro das assinaturas não recarrega o OpenRouter. | Recarregue em openrouter.ai → Credits e suba o limite da chave junto. A legenda segue no aparelho enquanto isso.                                                                                                                     |
| `ia_sem_reserva`                                                                               | Produção sobe com a IA de nuvem **sem provedor de reserva** (ADR 0008): a próxima queda do principal chega a todo assinante. Sai no máximo 1 vez por dia.   | Configure o provedor de reserva (`LLM_RESERVA_*` ou um segundo em `IA_PROVEDORES`) ou aceite o risco por escrito.                                                                                                                    |
| `ia_provedor_limite`                                                                           | O provedor de IA respondeu 429: a camada contratada não aguenta o tráfego.                                                                                  | Suba o limite/plano no provedor ou ative a reserva.                                                                                                                                                                                  |
| `r2_teto_alerta_80`                                                                            | 80% de um teto do R2 (armazenamento ou operações do mês).                                                                                                   | Veja `docs/deploy.md` ("R2"); apague o que venceu ou suba o teto.                                                                                                                                                                    |
| `erro_do_cliente`                                                                              | Erro do **navegador** de alguém (tela, promessa, modelo vetado). Um e-mail por hora; a contagem real está nos logs.                                         | Procure `erro_do_cliente` nos Workers Logs, agrupe por `tela`/`route` e reproduza.                                                                                                                                                   |
| `backup` (issue)                                                                               | O último dump em `frasy-backups/semanal/` tem mais de 9 dias, ou o bucket não respondeu.                                                                    | Rode `backup-pg-dump.yml` à mão e leia o motivo; confira os segredos `R2_S3_*` e `SUPABASE_DB_*`.                                                                                                                                    |
| `vigia` (issue)                                                                                | `/api/ops/saude` não respondeu 200: o servidor não consegue se avaliar (banco fora, deploy quebrado, token trocado).                                        | `/api/health` e `/api/ready` primeiro; depois `OPS_SAUDE_TOKEN` (Worker × secret do repositório).                                                                                                                                    |

**Como ler um evento.** Pegue o `requestId` do e-mail; nos Workers Logs filtre por ele para ver a requisição inteira (as
linhas são JSON saneado: sem e-mail, sem token, só o pseudônimo `u_…` da pessoa). Retenção dos Workers Logs: confira o
prazo do plano no painel da Cloudflare (Workers → Observability) — se for curto, anote o `requestId` na hora.

**Webhook do Asaas falhando de forma repetida.** Sintoma: `billing_webhook_token_invalido` ou o Asaas mostrando o webhook
"interrompido". (1) token certo nos dois lados; (2) `/api/health` 200; (3) no painel do Asaas, reative a fila; (4) os
eventos que ele reentregar entram idempotentes; (5) os que ficaram `nao-aplicado` você reaplica em Admin › Cobrança.

### 0.2 Restaurar o banco

O banco é o Postgres do Supabase (ADR 0014). Restaure um dump semanal do R2 (`frasy-backups`,
`semanal/AAAA-MM-DD.dump`, ver §8) ou use o PITR do Supabase, com as credenciais no AMBIENTE (`PG*` do libpq, como
`scripts/db/comando-pg-dump.mjs`), nunca no argv — a linha de comando aparece em `ps` e no log do host — e só os
schemas da aplicação: `--clean` sem `--schema` apagaria e recriaria também `auth`, `storage` e os demais schemas do
Supabase.

```bash
export PGHOST=<host> PGPORT=5432 PGUSER=<usuario> PGDATABASE=<banco> PGSSLMODE=verify-full PGSSLROOTCERT=ca.pem
read -rs PGPASSWORD && export PGPASSWORD   # digitada, fora do histórico
pg_restore --list <arquivo> | head          # abre e lista, antes de tocar em qualquer banco
pg_restore --clean --if-exists --schema=public --schema=drizzle -d "$PGDATABASE" <arquivo>
```

Num banco NOVO (ensaio ou troca de banco), o `--schema` não restaura o `CREATE SCHEMA drizzle`: rode antes
`psql -c 'create schema if not exists drizzle'`, senão `drizzle.__drizzle_migrations` some e o boot reaplicaria todas as
migrações. Fora do Supabase, some `--no-owner --no-privileges` (os GRANT citam `anon`, `service_role`,
`supabase_admin`, que não existem num Postgres comum); no próprio Supabase os papéis existem e não precisa.

Com `pglite:<dir>` (dev), pare o servidor e copie de volta o diretório do backup.

**Antes de trocar o banco vivo**, restaure num banco NOVO e confira: `pg_restore --list` sem erro e as contagens das
tabelas principais (`usuarios`, `sessoes`, …) compatíveis com o esperado. Só então:

1. ligue `CHECKOUT_ENABLED=0 SIGNUP_ENABLED=0` (`wrangler secret put`, como em §0 passo 2; ninguém
   escreve algo que vai se perder);
2. restaure sobre o banco vivo (comando acima) ou aponte o Hyperdrive para o banco novo;
3. conferir `/api/ready`, religar as chaves, e anotar no pós-mortem o intervalo de dados perdido (o dump é semanal;
   o PITR do Supabase cobre o intervalo entre dumps).

Para ensaiar a restauração sem tocar na produção, repita o `pg_restore` acima num banco descartável e registre o
resultado na tabela abaixo (um ensaio por mês, como em §8).

| data       | exercício                                                                                                                                                                         | quem                          | resultado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 15/11/2026 | dump `semanal/2026-11-09.dump` (155 055 bytes, o mais recente de 2 no bucket) restaurado num Postgres 17.11 descartável (Docker, OrbStack); dump de PG 17.11, 363 entradas no TOC | Claude Code, a pedido do dono | **OK.** Comando do runbook ao pé da letra: 62 erros (9 por falta do schema `drizzle`, 53 de GRANT a papéis do Supabase). Com `create schema drizzle` antes e `--no-owner --no-privileges`: 0 erros, 0,34 s. 44 tabelas em `public` + 1 em `drizzle`, 120 índices, 12 FKs; 16 tabelas com linhas, 767 linhas no total; `__drizzle_migrations` com 19 entradas, a última `0018_flag_voz_no_aparelho` (a `0019_periodo_pago_desde`, de 14/11, é posterior ao dump: esperado, o boot aplica). Dump e container apagados no fim. |

### 0.3 Rollback de deploy

Há duas coisas que podem voltar, e só a primeira é rotineira.

**1. O Worker (segundos, sem perda de dado).** O `deploy-worker.yml` já faz sozinho quando a fumaça final
falha: `wrangler rollback` para a versão anterior e o job vermelho. À mão, para um defeito que a fumaça não pega:

- Pelo terminal (produção é o ambiente raiz do `wrangler.jsonc`; no staging acrescente `--env staging`): `npx wrangler deployments list -c wrangler.jsonc` mostra as versões; então
  `npx wrangler versions deploy <id-da-versão-anterior>@100% -y -c wrangler.jsonc`.
- Pelo GitHub: Actions → **deploy-worker** → Run workflow → ambiente `production`, `ref` = o SHA (ou tag) anterior.
  Isso rebuilda e publica o código antigo como versão nova.

**O banco não volta junto**, e é por isso que o CI cobra expand/contract (`docs/versionamento.md` §3):
uma migration nova só ACRESCENTA, então a versão anterior roda sobre o banco migrado. Uma migration
de CONTRATO (`-- CONTRATO:`) vem sempre sozinha, num deploy próprio, depois de o código já ter parado
de usar o que ela remove — voltar a versão de antes dela continua funcionando. Se ainda assim for
preciso desfazer a migration, o comentário `REVERSAO:` dela diz como.

**2. O banco a um instante.** Para "o deploy das 14h05 estragou dado": use o PITR do Supabase (se contratado) para
o momento anterior ao deploy num banco novo, confira e troque pelo procedimento de §0.2. Sem PITR, o último dump
semanal é a fonte (§0.2). A hora exata do deploy está no resumo da execução do `deploy-worker.yml`. Tudo que foi
escrito DEPOIS do instante se perde: anote o intervalo no pós-mortem.

A ordem de preferência é 1 → 2: o segundo passo perde dado.

### 0.4 Quando um fornecedor cai

| cai                      | o que o usuário vê                                                                | o que fazer                                                                                                                                                                                                                                                            |
| ------------------------ | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Groq**                 | tradução/tutor ficam mais lentos por 30 s e passam para a reserva                 | nada — o disjuntor (§5) manda para a OpenRouter. Se a reserva também cair: `AI_ENABLED=0` e aviso na página de status                                                                                                                                                  |
| **OpenRouter** (reserva) | nada, enquanto a Groq estiver de pé                                               | conferir o crédito pré-pago (sem recarga automática, ele acaba)                                                                                                                                                                                                        |
| **Asaas**                | checkout e cancelamento falham com mensagem; quem assina continua com acesso      | `CHECKOUT_ENABLED=0` se passar de 30 min; o Asaas reentrega os webhooks que não receberam 200 (idempotente)                                                                                                                                                            |
| **Supabase**             | ninguém novo entra; quem está logado segue até o token vencer (1 h)               | nada a fazer do nosso lado; página de status. O servidor valida o token pelo JWKS em cache                                                                                                                                                                             |
| **Cloudflare** (Workers) | fora do ar                                                                        | cloudflarestatus.com; não há segunda hospedagem no ar. O plano de contingência é subir a imagem Docker (`Dockerfile`, Node + Postgres por `DATABASE_URL`) em uma VPS e apontar o DNS para ela                                                                          |
| **R2**                   | áudio novo não grava (upload 503); o resto do app segue no ar; backup atrasa      | `/api/ready` segue 200 com `status: degradado` e `armazenamento: indisponivel` (ADR 0009); alerta pela métrica `ready_dependencia_degradada_total` / log warn `ready_armazenamento_indisponivel`; página de status; o upload volta a gravar sozinho quando o R2 voltar |
| **Resend** (e-mail)      | e-mail de confirmação, recuperação de senha e o convite ao responsável não chegam | status do Resend; o Supabase reenvia pelo botão "reenviar"; se passar de horas, troque o SMTP do Supabase para outro provedor (SES)                                                                                                                                    |

### 0.5 Custo fora do previsto — o orçamento de IA

`AI_BUDGET_USD_MONTH` é o teto de gasto **estimado** com IA de nuvem no mês, em US$ (padrão US$ 20 no
modo público; `0` desliga a nuvem). Cada chamada entregue soma tokens ou segundos × preço do modelo
na tabela `gasto_de_ia` (`server/lib/orcamentoDeIa.ts`; preços embutidos, sobreponíveis por
`AI_PRECOS_MODELOS`). Dois eventos de log, um de cada por mês:

| evento                   | nível | o que significa                                                                  | alerta                                                                   |
| ------------------------ | ----- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `ia_orcamento_alerta_80` | warn  | 80 % do orçamento gasto                                                          | chega ao Sentry como _warning_ (é um dos `AVISOS_QUE_ALERTAM` do logger) |
| `ia_orcamento_esgotado`  | error | 100 %: a nuvem fecha sozinha até o mês virar; o app volta para os modelos locais | chega ao Sentry como _error_                                             |

No Sentry, crie **uma regra de alerta** no projeto do servidor: _"A new issue is created" OU "The
issue changes state"_ com o filtro `tags.event` em `ia_orcamento_alerta_80, ia_orcamento_esgotado`
→ e-mail imediato. (No Axiom, se entrar: monitor de contagem `event == "ia_orcamento_*"` > 0 em 5 min.)

Ao receber o de 80 %: olhe o painel do Groq/OpenRouter (quem está gastando? abuso?) e decida entre
subir o orçamento (`npx wrangler secret put AI_BUDGET_USD_MONTH -c wrangler.jsonc`) ou deixar fechar. O teto do painel do
Groq e o crédito pré-pago sem recarga da OpenRouter são a segunda e a terceira barreira: mesmo que a
estimativa erre, o provedor corta.

### 0.6 Abrir e fechar portas

Sete portas decidem o que a produção oferece. Quatro são secrets do Worker (o inventário está em
`server/lib/config.ts`) e três são flags de banco. Trocar um secret: `npx wrangler secret put NOME -c wrangler.jsonc`
(produção é o ambiente raiz; staging leva `--env staging`), vale na próxima requisição; apagar:
`npx wrangler secret delete NOME -c wrangler.jsonc`. Para VOLTAR uma chave posta pelo `scripts/cloudflare/secrets.ts`, use `wrangler secret put NOME` com `1` ou `wrangler secret delete NOME [--env staging]`; tirar a chave do `.secrets.*.json` e reenviar NÃO apaga o secret (o `secret bulk` só cria ou atualiza). Flag: **Admin → Flags** no app (admin com 2FA) ou
`node dist-server/operacao.cjs flags ligar|desligar <chave>` com a `DATABASE_URL` de produção; vale em até 30 s
([flags.md](flags.md)). O procedimento ordenado de **abrir** pela primeira vez é o
[LANCAMENTO.md §11-bis](LANCAMENTO.md#11-bis-abrir-a-venda--passo-a-passo).

| porta              | onde                       | abrir                                                                                     | fechar                                                                         | o que acontece fechada                                                                                                                     |
| ------------------ | -------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `SIGNUP_ENABLED`   | secret                     | `1` ou sem o secret (ausente = aberto) **e** Supabase "Allow new users to sign up" ligado | `0` **e** desligar o cadastro no Supabase (Authentication → Providers → Email) | conta nova recebe 403 `cadastro_fechado`; a tela esconde "Criar conta"; quem já tem conta entra normalmente                                |
| `CHECKOUT_ENABLED` | secret                     | `1` ou sem o secret                                                                       | `0`                                                                            | assinar e comprar respondem 503 com mensagem; quem já paga segue; o webhook do Asaas continua processando; força `vender_planos` desligada |
| `ANUAL_ENABLED`    | secret                     | `1` (**só depois dos Termos §3–§4 validados**)                                            | `0` ou apagar o secret (ausente = fechado)                                     | o anual (à vista e 12x) some da tela e o servidor responde 503 `anual_indisponivel`; quem já tem o anual não é afetado                     |
| `venda_planos_v3`  | flag                       | `flags ligar venda_planos_v3` (Essencial à venda)                                         | `flags desligar venda_planos_v3`                                               | `POST /api/billing/assinar` recusa o Essencial com 503 `plano_indisponivel`; o Premium segue; quem já tem o Essencial o mantém             |
| `stt_ao_vivo`      | flag                       | `flags ligar stt_ao_vivo`, só com o serviço de fluxo (a rota ao vivo) escolhido e no ar   | `flags desligar stt_ao_vivo`                                                   | o Ao Vivo some da venda (`POST /api/billing/assinar` recusa com 503 `plano_indisponivel`); quem já tem o plano o mantém                    |
| `anuncios`         | flag (+ `ANUNCIOS_ORIGEM`) | `flags ligar anuncios`, só depois do jurídico e da rede (LANCAMENTO §11-bis, passo 6)     | `flags desligar anuncios` (a CSP volta ao normal em até 60 s)                  | nenhum espaço renderiza e nada é pedido a terceiros                                                                                        |
| `AI_ENABLED`       | secret                     | `1` ou sem o secret                                                                       | `0`                                                                            | toda IA de nuvem para; o app segue com os modelos locais                                                                                   |

**Tetos em dólar por conta (aprovados em 03/11/2026, ainda NÃO ligados).** Última rede de gasto por plano pago
(`server/lib/tetoUsdDaConta.ts`; ao atingir: 402 `teto_usd_da_conta`, a legenda segue no aparelho). Valor = custo no pior caso
da cota cheia (`npm run ia:custo`, câmbio 5,6) × 1,25. Ligue **junto com a venda** (começa a contar do momento em que o
secret existe), com `npx wrangler secret put NOME -c wrangler.jsonc`:

| secret                   | US$/mês |
| ------------------------ | ------- |
| `TETO_USD_MES_ESSENCIAL` | 0,40    |
| `TETO_USD_MES_PREMIUM`   | 2,20    |
| `TETO_USD_MES_PLUS`      | 2,00    |
| `TETO_USD_MES_FAMILIA`   | 3,40    |
| `TETO_USD_MES_PRO4`      | 5,50    |

O Pro fica acima da receita líquida do anual (~US$ 4,8/mês): o pior caso é ~US$ 0,7 de prejuízo, só com a cota inteira usada.
Plano `aovivo` ainda sem número (o simulador não o traz).

Regras de bolso: **abra na ordem** cadastro → venda → anual → anúncios e **feche na ordem inversa do problema** (cobrança
errada: `CHECKOUT_ENABLED=0`; conta falsa em massa: `SIGNUP_ENABLED=0`; IA gastando: `AI_ENABLED=0`, §0 item 2). Fechar
`CHECKOUT_ENABLED` ou `venda_planos_v3` nunca tira o plano de quem já pagou. As chaves de emergência e o orçamento de IA
(`AI_BUDGET_USD_MONTH`) estão no §0 e no §0.5.

## Cloudflare, Supabase e Sentry têm alerta de fatura no painel — ligue os três (LANCAMENTO.md).

## 1. As duas perguntas de saúde, e por que são duas

| rota              | responde                                                                         | quem lê decide           |
| ----------------- | -------------------------------------------------------------------------------- | ------------------------ |
| `GET /api/health` | o processo está vivo e o boot terminou                                           | **reiniciar**            |
| `GET /api/ready`  | ele consegue **atender** — migrações aplicadas, banco respondendo, boot completo | **tirar do balanceador** |

As duas são **públicas**: uma sonda de orquestrador não tem token. `ready` responde `200` quando
pronto e `503` quando não.

**O armazenamento externo (R2) não reprova o `ready`** (ADR 0009). Com uma máquina só, reprovar
tirava o serviço inteiro do balanceador porque o áudio não gravava. Agora, com o R2 fora, o
`ready` segue `200` com `status: "degradado"` e `armazenamento: "indisponivel"`, o upload de áudio
responde `503` sozinho, e o aviso vem pelo log `warn` `ready_armazenamento_indisponivel` e pela
métrica `ready_dependencia_degradada_total{dependencia="armazenamento"}` — é nela que se põe o
alerta, não no monitor HTTP.

O `HEALTHCHECK` do `Dockerfile` e do `docker-compose.yml` aponta para `/api/ready`, e o motivo é
esse: o healthcheck do Docker não reinicia nada — ele marca `unhealthy`, e quem lê esse estado
(`depends_on: service_healthy`, Swarm, proxy reverso) decide **rotear**. Isso é readiness. Enquanto
ele apontava para `health`, uma instância que subisse com o banco na versão anterior seria declarada
saudável.

**Provedores de IA ficam de fora do `ready`, de propósito.** Eles são terceiros: um provedor fora do
ar tiraria todas as réplicas do balanceador ao mesmo tempo, transformando uma degradação em queda.
Para saber se a IA está respondendo, veja o disjuntor (§5).

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://<host>/api/health
curl -s https://<host>/api/ready | jq .
```

---

## 2. Ler o diário

Uma **linha JSON por evento**, no stdout. O logger tem allowlist de campos: chave fora da lista é
descartada, o que é a garantia — por construção — de que transcrição, prompt e chave de API não vão
para o diário.

No Worker, o mesmo diário sai pelo `wrangler tail` e pelo painel da Cloudflare (Workers → `frasy` → Logs; a
observabilidade está ligada em `wrangler.jsonc`):

```bash
npx wrangler tail -c wrangler.jsonc               # produção (ambiente raiz); no staging, acrescente --env staging
```

No self-host (Docker):

```bash
docker logs babel-play 2>&1 | jq -c 'select(.level=="error")'
docker logs babel-play 2>&1 | jq -c 'select(.requestId=="<id>")'   # tudo de UM request
```

**Todo request tem `request_id`**, e ele volta ao cliente no header `x-request-id`. Uma pessoa que
reporta "deu erro interno (req: abc123)" está entregando a chave de busca do diário: a resposta ao
cliente é estável de propósito (nunca deriva da mensagem do erro, para não vazar com ela) e o
`requestId` é o elo com a linha que tem a causa.

O id é preenchido **sozinho** dentro do ciclo de um request, inclusive nas funções de domínio que
não têm um `Request` em mãos. Fora de request — boot, cron, worker — o campo simplesmente não
aparece; isso é a resposta certa, não uma falha.

**Os valores do usuário são redigidos antes de virar log** (`server/lib/redacao.ts`). O que sai
cortado: os parâmetros vinculados que o ORM anexa à mensagem de erro (`params: [redigido]`, a
consulta fica), e-mail, `Bearer`, chave de provedor e JWT. Se você precisa do valor exato para
investigar, ele **não** está no diário — reproduza com dados de teste.

Em produção o stack vai **dentro** da linha JSON, no campo `stack`, e não num dump ao lado: um
agregador consegue ler uma linha por evento, e não consegue ler um despejo multilinha.

---

## 3. Métricas

`GET /metrics`, formato Prometheus, **na raiz** — `/api/metrics` é outra coisa (perfil e seeds do
jogo, atrás do auth).

- Só existe com `METRICS_ENABLED=1`. Desligado, a rota responde o mesmo `404` de qualquer caminho
  inexistente — de propósito: uma rota montada respondendo `403` confirmaria a um estranho que o
  servidor é instrumentado e que há segredo a adivinhar.
- Com `METRICS_TOKEN` definida, exige `Authorization: Bearer <token>` (comparação em tempo
  constante). **Sem ela o scrape é aberto**: aceitável em rede interna fechada, não em rede pública
  — o corpo de um scrape descreve todas as rotas, o volume de cada uma e a taxa de erro.

```bash
curl -s -H "Authorization: Bearer $METRICS_TOKEN" https://<host>/metrics | head -40
```

**Porta interna 9091 (aposentada, Task 10 da Fase 2).** O listener próprio sem token não existe mais
(`METRICS_PORTA_INTERNA` é ignorada): o `/metrics` mora sempre na porta do app, e em produção
`METRICS_ENABLED=1` **exige** `METRICS_TOKEN` (o boot aborta sem). Um raspador que manda
`Authorization: Bearer` (agente próprio, Grafana Alloy) é o caminho. Num Worker, o `/metrics` não existe: as 6
famílias de métricas vão para o Analytics Engine (seção 3.1). O painel (`ops/dashboards/babel-play.json`) e as
regras de `ops/alertas/regras.yml` valem para quem raspa o `/metrics` (self-host).

**Cada instância tem o seu `/metrics`** (o cluster saiu; escala-se por instâncias). O header
`x-metrics-processo` e a métrica `processo_info` dizem qual respondeu; some por `sum(...)`.

A label de rota é o **padrão** (`/api/sessions/:id`), nunca o caminho pedido, e o que não casou rota
cai num balde `desconhecida`. É o que impede um scanner de porta de criar mil séries temporais.

### 3.1 Métricas do Worker: Analytics Engine

No Worker não há `/metrics` (404). Doze famílias saem como pontos de dados para o dataset `frasy_metricas`
(`frasy_metricas_staging` no staging), binding `METRICAS`, gravados por `server/http/metricasDoAnalyticsEngine.ts`.
Sem o binding (dev local, testes) nada é gravado. Falha do binding vira um único `analytics_engine_falhou`
(`warn`) por isolate. Blobs e índice são cortados em 96 bytes; um número não finito derruba o ponto.

`blob1` é sempre a família; o `index1` é a chave de amostragem; `double1..` são as medidas.

| Família             | blob2                                       | blob3            | blob4                                                                                                                   | blob5  | double1                            | double2                       | index1   |
| ------------------- | ------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------- | ------ | ---------------------------------- | ----------------------------- | -------- |
| `requisicao`        | rota (padrão)                               | método           | status                                                                                                                  |        | ms                                 |                               | rota     |
| `admissao_recusada` | motivo                                      | plano            |                                                                                                                         |        | 1                                  |                               | motivo   |
| `custo_por_plano`   | plano                                       |                  |                                                                                                                         |        | custo (USD)                        |                               | plano    |
| `r2`                | recurso (`armazenamento`, `ops_a`, `ops_b`) |                  |                                                                                                                         |        | fração de uso                      |                               | recurso  |
| `provedor`          | provedor                                    | função           | fornecedor                                                                                                              | modelo | ms                                 | custo (USD, 0 se não cobrado) | provedor |
| `job`               | nome                                        | `ok` ou `falhou` |                                                                                                                         |        | ms                                 |                               | nome     |
| `resposta_invalida` | função                                      | modelo           |                                                                                                                         |        | 1                                  |                               | função   |
| `tokens_de_entrada` | função                                      | modelo           |                                                                                                                         |        | tokens                             | tokens em cache               | função   |
| `feedback_ia`       | função                                      | `up` ou `down`   | motivo                                                                                                                  |        | 1                                  |                               | função   |
| `saida_filtrada`    | função                                      | categoria        |                                                                                                                         |        | 1                                  |                               | função   |
| `captura_latencia`  | classe de aparelho                          | idioma-base      | `balde`, `falas`, `falhas` ou `sem_traducao`                                                                            |        | limite do balde (ms; 0 nos demais) | contagem de falas             | classe   |
| `captura_carga`     | classe de aparelho                          | modelo           | fase                                                                                                                    |        | limite do balde (ms)               | contagem de cargas            | classe   |
| `captura_roteador`  | classe de aparelho                          | idioma-base      | `decisao` ou `trocas` (+ decisão que tomaria, degrau efetivo, motivo, balde do RTF 0–3, balde da fila 0–2 em `decisao`) |        | contagem de falas ou de trocas     |                               | classe   |

Consultas pela API SQL (`POST https://api.cloudflare.com/client/v4/accounts/<conta>/analytics_engine/sql`,
token com "Account Analytics: Read"; o corpo é o SQL). Some `_sample_interval` para corrigir a amostragem:

```sql
-- requisicao: p95 de latência e taxa de 5xx por rota, última hora
SELECT blob2 AS rota, SUM(_sample_interval) AS n,
       quantileWeighted(0.95)(double1, _sample_interval) AS p95_ms,
       SUM(IF(blob4 LIKE '5%', _sample_interval, 0)) / SUM(_sample_interval) AS taxa_5xx
FROM frasy_metricas WHERE blob1 = 'requisicao' AND timestamp > NOW() - INTERVAL '1' HOUR
GROUP BY rota ORDER BY n DESC LIMIT 20

-- admissao_recusada: recusas por motivo e plano, 24 h
SELECT blob2 AS motivo, blob3 AS plano, SUM(_sample_interval * double1) AS recusas
FROM frasy_metricas WHERE blob1 = 'admissao_recusada' AND timestamp > NOW() - INTERVAL '1' DAY
GROUP BY motivo, plano ORDER BY recusas DESC

-- custo_por_plano: gasto de IA por plano, 24 h
SELECT blob2 AS plano, SUM(_sample_interval * double1) AS custo_usd
FROM frasy_metricas WHERE blob1 = 'custo_por_plano' AND timestamp > NOW() - INTERVAL '1' DAY
GROUP BY plano ORDER BY custo_usd DESC

-- r2: último uso medido de cada recurso (fração do teto gratuito), 6 h
SELECT blob2 AS recurso, argMax(double1, timestamp) AS fracao
FROM frasy_metricas WHERE blob1 = 'r2' AND timestamp > NOW() - INTERVAL '6' HOUR
GROUP BY recurso

-- provedor: latência média, custo e volume por provedor/função/fornecedor, 24 h
SELECT blob2 AS provedor, blob3 AS funcao, blob4 AS fornecedor,
       SUM(_sample_interval) AS chamadas,
       SUM(_sample_interval * double1) / SUM(_sample_interval) AS ms_medio,
       SUM(_sample_interval * double2) AS custo_usd
FROM frasy_metricas WHERE blob1 = 'provedor' AND timestamp > NOW() - INTERVAL '1' DAY
GROUP BY provedor, funcao, fornecedor ORDER BY custo_usd DESC

-- job: execuções, falhas e duração média por job, 7 dias
SELECT blob2 AS job, SUM(_sample_interval) AS execucoes,
       SUM(IF(blob3 = 'falhou', _sample_interval, 0)) AS falhas,
       SUM(_sample_interval * double1) / SUM(_sample_interval) AS ms_medio
FROM frasy_metricas WHERE blob1 = 'job' AND timestamp > NOW() - INTERVAL '7' DAY
GROUP BY job ORDER BY falhas DESC
```

### 3.2 Latência da legenda em campo: p75 por classe e taxa de falha

Só existe com a flag `rum_latencia` ligada (nasce desligada; **ligar em produção depende do parecer de privacidade do dono**,
tarefa 5.7 da change `lab-medicao-legenda-traduzida`; sem o parecer, não ligue). O cliente manda baldes fixos
(250, 500, 1000, 1500, 2000, 3000, 5000, 10000 ms e "acima de 10 s"), nunca o valor de cada fala; por isso o p75 é
**aproximado ao limite do balde** (o valor observado é o limite do balde; o último balde vale 30000). Nunca tire a média
de p75 por sessão: some os baldes.

**Express/self-host (Prometheus)**: métricas `captura_fim_da_fala_ate_legenda_ms{classe,idioma}`,
`captura_legenda_falas_total`, `captura_legenda_falhas_total`, `captura_legenda_sem_traducao_total` (mesmos rótulos) e
`captura_carga_modelo_ms{classe,modelo,fase}`. `classe` é um dos 5 perfis (`quest`, `celular-fraco`, `celular-bom`,
`desktop-sem-gpu`, `desktop-com-gpu`) ou `outro`; `idioma` é `pt`, `en`, `es` ou `outro`.

```promql
# p75 por classe, última hora
histogram_quantile(0.75, sum by (le, classe) (rate(captura_fim_da_fala_ate_legenda_ms_bucket[1h])))
# taxa de falha por classe (falhas ÷ falas contadas)
sum by (classe) (increase(captura_legenda_falhas_total[1h])) / sum by (classe) (increase(captura_legenda_falas_total[1h]))
# p75 do download do modelo por classe e modelo
histogram_quantile(0.75, sum by (le, classe, modelo) (rate(captura_carga_modelo_ms_bucket{fase="download"}[6h])))
```

**Worker (Analytics Engine)**: o binding `METRICAS` está configurado em `wrangler.jsonc` (produção e staging), e o lote `v: 2`
grava as famílias `captura_latencia` e `captura_carga` (tabela da §3.1; índice = classe). Um ponto por balde não vazio:

```sql
-- p75 por classe e idioma, 24 h (soma dos baldes; limite do balde = double1, contagem = double2)
SELECT blob2 AS classe, blob3 AS idioma,
       quantileExactWeighted(0.75)(double1, double2 * _sample_interval) AS p75_ms,
       SUM(double2 * _sample_interval) AS falas_com_legenda
FROM frasy_metricas WHERE blob1 = 'captura_latencia' AND blob4 = 'balde' AND timestamp > NOW() - INTERVAL '1' DAY
GROUP BY classe, idioma ORDER BY classe

-- taxa de falha por classe, 24 h
SELECT blob2 AS classe,
       SUM(IF(blob4 = 'falhas', double2 * _sample_interval, 0)) / SUM(IF(blob4 = 'falas', double2 * _sample_interval, 0)) AS taxa_falha
FROM frasy_metricas WHERE blob1 = 'captura_latencia' AND timestamp > NOW() - INTERVAL '1' DAY
GROUP BY classe
```

Os histogramas do Prometheus não existem no Worker (o backend lá só soma num `Map`): no Worker o campo só aparece no
Analytics Engine. As consultas SQL acima não foram executadas contra dados reais (a flag está desligada); valide-as na primeira
semana depois da ligação.

### 3.3 Latência publicada por aparelho (flag `latencia_publicada`)

Transforma a §3.2 em um número público e honesto (change `latencia-publicada-por-aparelho`). Peças: o agregador
`scripts/producao/publicar-latencia.mjs`, o workflow semanal `.github/workflows/publicar-latencia.yml`, o selo no app (perto do
Iniciar e do preparo do modelo), a página `/desempenho` do site e a seção "Latência da legenda por aparelho" no Resumo do admin.

**Gerar e conferir (não grava nada):**

```bash
CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... \
  npx tsx scripts/producao/publicar-latencia.mjs --fonte analytics-engine --dataset frasy_metricas_staging --saida-dono latencia-dono.json --dry-run
# self-host: --fonte prometheus (PROMETHEUS_URL); dump local: --fonte arquivo --entrada dump.json
```

Confira uma célula contra a consulta manual da §3.2 (o p50/p75 publicado é o LIMITE do balde que cruza o quantil; célula com
menos de 200 falas sai `insuficiente`, sem número). O token da conta é SÓ de leitura do Analytics Engine; nunca fica versionado.

**Publicar (ato do dono, depois do parecer de privacidade sobre `rum_latencia` e de uma semana com 6 ou mais das 15 células `ok`):**

1. No Environment do GitHub: secrets `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` (leitura) e `CLOUDFLARE_R2_TOKEN` (R2 Edit);
   variáveis `LATENCIA_BUCKET` (público), `LATENCIA_BUCKET_DONO` (PRIVADO) e `LATENCIA_PUBLICAR=1`.
2. Apontar o app para o arquivo: `VITE_LATENCIA_URL` (padrão `/latencia.json`; fora da origem entra no `connect-src` da CSP) e,
   para o painel, `VITE_LATENCIA_DONO_URL` (atrás de acesso; sem ela o painel mostra só o público). Para a página `/desempenho`,
   o build recebe `SITE_FLAGS_DE_VENDA` com `latencia_publicada` e `SITE_LATENCIA_ARQUIVO` com o caminho do `latencia.json`.
3. Ligar `rum_latencia` e depois `latencia_publicada` (`flags listar` para conferir). A flag sozinha não faz nada: sem
   `rum_latencia` o app não pede o arquivo.

**Reverter:** desligar `latencia_publicada` (o app para de pedir o arquivo; o selo some) e apagar `latencia.json` do bucket;
tirar `latencia_publicada` de `SITE_FLAGS_DE_VENDA` e publicar o site de novo remove `/desempenho` e a linha do sitemap. Arquivo
com mais de 35 dias já não é mostrado por conta própria.

---

## 4. Reiniciar, atualizar e parar

O servidor trata `SIGTERM` e `SIGINT`: para de aceitar conexões, **drena as em curso** (teto de
`DESLIGAMENTO_TIMEOUT_MS`, padrão 10.000 ms), fecha o banco e sai com `0`. Estourado o teto, sai com `1` — a requisição foi abandonada, e o código de saída é o
único canal para dizer isso.

O padrão de 10 s é o prazo que o `docker stop` dá antes do `SIGKILL`; um teto maior nunca chegaria a
ser usado. Se você roda com `docker stop -t` menor ou `terminationGracePeriodSeconds` diferente,
ajuste a variável junto.

```bash
docker stop babel-play          # SIGTERM, drena, sai 0
docker compose up -d --build    # atualizar
```

Este roteiro vale para o self-host em Node. No Worker não há processo para parar: o deploy troca a versão (§0.3).

**Jobs periódicos** (limpezas, podas, reconciliação): `npm run job` lista, `npm run job -- <nome>` roda um à mão; um job "preso" (`job_pulado` com `situacao: em_andamento` sem passada rodando) se resolve sozinho em 15 min, quando a lease em `travas` (`g:job:<nome>`) vence. Tabela e mecanismo em [`docs/deploy.md`](deploy.md), "Jobs periódicos".

### Se o processo morrer de morte matada (`kill -9`, OOM)

Medido (em SQLite, set/2026): `health` volta a `200` em **~1,6 s** com supervisor (`restart: unless-stopped`), e o
teste de perda registrou **zero** requisições que o cliente viu como `2xx` sem a linha correspondente no banco.
Requisições cortadas no meio (sem `2xx`) são aceitáveis: o cliente repete. Com Postgres o commit é do servidor de
banco: um processo Node morto não corrompe nada.

---

## 5. Quando a IA para de responder

Há um **disjuntor por provedor** (`base·modelo`): cinco falhas seguidas o abrem por 30 s, e depois
ele volta meio-aberto, com **uma** sondagem. Enquanto está aberto, a chamada nem toca o provedor e
cai direto na reserva — antes disso, cada tradução pagava os 12 s de timeout antes de chegar lá.

- `413` **não** conta como falha: é o nosso teto de prompt, decidido antes de qualquer socket.
- Há retry **só no STT**, que não tem cascata, e **só em 429 e 5xx**. Não há retry em timeout: o
  timeout é o nosso `AbortSignal`, e a requisição pode estar sendo processada — e cobrada — naquele
  momento.

O que o usuário vê quando o provedor cai é `code: 'provedor_indisponivel'` mais o `requestId`. O
corpo do upstream **não** vai na resposta; ele vai para o log.

Configurar a reserva exige as **três** variáveis (`LLM_RESERVA_BASE_URL`, `LLM_RESERVA_API_KEY`,
`LLM_RESERVA_MODEL`): meia configuração viraria uma segunda tentativa contra um endereço incompleto,
o que atrasa a falha sem evitá-la.

---

## 6. Rotação de segredos

| segredo                       | onde                                                             | ao rotacionar                                                                                         |
| ----------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `SECRET_KEY`                  | cifra as credenciais de IA guardadas por usuário                 | **as credenciais existentes deixam de abrir.** Não rotacione sem plano de recifra                     |
| `LLM_API_KEY` / `STT_API_KEY` | chave gerenciada do dono                                         | troca e reinicia; nada persistido depende dela                                                        |
| `ASAAS_SAQUE_TOKEN`           | autoriza o estorno por Pix pedido pelo Frasy                     | desmarcar a opção no painel, trocar dos dois lados, marcar de novo (docs/asaas-estorno-automatico.md) |
| `ASAAS_WEBHOOK_TOKEN`         | autentica o webhook de cobrança                                  | trocar dos dois lados na mesma janela; o Asaas reentrega o evento que não recebeu `200`               |
| `SUPABASE_JWT_SECRET` / JWKS  | verifica o token de login                                        | invalida as sessões em voo                                                                            |
| `METRICS_TOKEN`               | protege o scrape                                                 | trocar aqui e no scraper                                                                              |
| `SECRET_KEY` do Worker        | formato `hkdf:<64 hex>` (`docs/deploy.md`, "Gerar a SECRET_KEY") | mesma regra da linha da `SECRET_KEY`: trocar invalida o que está cifrado                              |

**Como trocar no Worker.** Um secret: `npx wrangler secret put NOME -c wrangler.jsonc` (produção é o ambiente raiz;
o staging leva `--env staging`). Vários: preencha `.secrets.<ambiente>.json` (ignorado pelo git) e rode
`npx tsx scripts/cloudflare/secrets.ts <staging|production>` (`--dry-run` só confere os nomes). O valor vale a
partir da próxima requisição.

O histórico do repositório é varrido por `gitleaks` a cada push (`.github/workflows/seguranca.yml`).
A allowlist é por **valor** e não por caminho, para não abrir um arquivo inteiro; hoje ela tem uma
entrada só, a constante de teste `segredo-e2e-hs256-marco1`, que nunca foi chave de nada.

---

## 7. Limites que respondem 429, e o que cada um protege

| balde                                                | teto               | chave  | protege              |
| ---------------------------------------------------- | ------------------ | ------ | -------------------- |
| autenticação (só requisição com `Authorization`)     | 30 falhas / 15 min | IP     | adivinhação de token |
| rotas caras (`/api/ai`, `/api/import`, `/api/tutor`) | 60 / min           | tenant | gasto com terceiros  |
| escrita (CRUD, admin, áudio)                         | 120 / min          | tenant | memória do processo  |

Os três contam **no banco**, não no heap: em memória o teto viraria "teto × número de réplicas", e
atrás de proxy a chave seria a do proxy, fazendo um visitante esgotar a cota de todos.

**Atenção ao balde de autenticação**: ele fica **antes** do `authMiddleware`, que é o que faz dele
proteção de verdade (recusa a requisição, em vez de só trocar a resposta). O preço é que, uma vez
estourado, ele bloqueia tudo daquela origem na janela, **inclusive requisição com token bom**. É o
comportamento de qualquer bloqueio por origem — e é por isso que `TRUST_PROXY` precisa estar certo:
sem ela, atrás de proxy, a chave é o IP do proxy e o bloqueio de um atacante pega todo mundo junto.

**O balde só olha quem traz credencial** (desde 2026-11-12). Visitante sem conta abre o app e dispara
~10 chamadas `/api/*` sem `Authorization`, todas 401; antes elas somavam, e na 3ª abertura o IP inteiro
levava 429 (`muitas_falhas_de_autenticacao`) por 15 minutos. Agora requisição sem `Authorization` (ou com
ele vazio) nem consulta o balde: recebe o 401 de sempre e não soma. Qualquer conteúdo no `Authorization`,
até esquema errado, conta como tentativa. Com o IP bloqueado, quem traz credencial recebe 429; quem não
traz continua no 401. A regra está em `server/lib/credencialDaRequisicao.ts`.

`TRUST_PROXY` **não liga sozinha**, e o motivo é que o erro para o outro lado é pior: confiar em
`X-Forwarded-For` sem proxy à frente entrega a chave do balde ao cliente, e o limitador deixa de
existir **em silêncio**.

---

## 8. Banco

```bash
# Postgres: pg_restore --list <dump>; /api/health devolve banco: 'postgres' (ou 'pglite' em dev)
node scripts/backup.mjs                        # cópia consistente
```

**Exercício de restauração do dump semanal (Postgres).** Uma vez por mês: baixe o `semanal/AAAA-MM-DD.dump` mais
recente do bucket `frasy-backups`, crie um banco VAZIO (nunca o de produção), restaure com
`create schema drizzle` e `pg_restore --no-owner --no-privileges --schema=public --schema=drizzle` (ver §0.2; credenciais por `PG*`, passo a passo em `docs/deploy.md`,
"Backup semanal do Postgres no R2"), compare `select count(*)` das tabelas grandes e de `drizzle.__drizzle_migrations`
com o banco vivo e apague o banco do exercício (ele guarda dados pessoais). Se o último dump tiver mais de 8 dias, o
workflow `backup-pg-dump.yml` falhou: veja a execução em Actions antes de qualquer outra coisa.

Dois atalhos, ambos em `docs/deploy.md` ("Exercício de restauração"): `node scripts/backup/drill-restauracao.mjs`
(local; faz o dump da origem, restaura num banco vazio e compara as contagens) e o workflow manual
`restauracao-drill.yml` (restaura o último dump do R2 num Postgres descartável do runner; só roda depois que o dono
criar o Environment `restauracao` com chaves S3 de leitura). Registre aqui a data e o resultado de cada exercício.

Restaurar é **restaurar backup e subir** — não há migração reversa. As migrações são aplicadas no
boot (`server/boot/preparar.ts`) com `statement_timeout = 0`: no `pg`, numa conexão própria; no PGlite, na mesma
conexão do app, com o prazo restaurado no fim. A `DATABASE_URL` de quem migra precisa ser conexão direta ou pooler
em modo sessão (5432): um pooler em modo transação (Supavisor na 6543) perde o `SET`, e o boot recusa migrar
com "migrations exigem conexão direta ou pooler em modo sessão". Se a pasta não estiver no disco, `/api/ready` responde `desconhecida` para esse item e **não**
reprova, porque é a topologia legítima de uma imagem que já subiu migrada.

**Prazos de sessão no papel do banco** (migration `0004`; o pooler e o Hyperdrive ignoram o `options` do pool):

```sql
SELECT rolconfig FROM pg_roles WHERE rolname = current_user;   -- {statement_timeout=30s,lock_timeout=10s,…}
ALTER ROLE postgres SET statement_timeout = '45s';             -- vale nas sessões NOVAS (as abertas não mudam)
ALTER ROLE postgres RESET statement_timeout;                   -- volta ao padrão do servidor
```

Conferir pelo caminho real: abra uma conexão nova pelo pooler e rode `SHOW statement_timeout;`. No Supabase o
papel é `postgres` (pelo pooler, `postgres.<ref>`); a Supavisor reaproveita servidor, então o valor aparece
na sessão nova do cliente.

**`fillfactor` da `travas` no projeto de São Paulo.** A tabela `travas` do projeto Supabase de São Paulo foi
criada ANTES de o `fillfactor = 50` entrar na migration `0003` (o journal já marca a 0003 como aplicada, então
o `ALTER` não roda de novo). Aplique à mão, uma vez, e confira:

```sql
ALTER TABLE travas SET (fillfactor = 50);
SELECT reloptions FROM pg_class WHERE relname = 'travas';   -- {fillfactor=50}
```

Nunca aponte um script de medição para o banco de produção: todos eles escrevem de verdade. Use cópia.

---

## 9. Medir de novo

Os mesmos comandos da linha de base e do relatório final, para comparar com números e não com
impressões. Todos exigem `NODE_ENV=production`, `SECRET_KEY` definida e **cópia** do banco.

```bash
node scripts/perf/latencia.mjs --api=http://127.0.0.1:3101 --duracao=15 --conexoes=10 --card=<id>
node scripts/perf/arranque.mjs --db=<COPIA.db>
node scripts/perf/recuperacao.mjs --db=<COPIA.db> --porta=3104 --carga=30 --matar=10
node scripts/perf/concorrencia.mjs --db=<COPIA.db> --porta=3105 --gastos=40 --ondas=12
k6 run scripts/perf/carga.k6.js          # BASE=... CARTAO=...
```

`127.0.0.1`, nunca `localhost`: no Windows a resolução tenta IPv6 primeiro e some ~200 ms fantasma
em cada requisição.

**Cópia nova a cada corrida de carga.** Cada corrida grava ~16 mil linhas em `exercise_results`, e
reaproveitar o banco da anterior derruba a seguinte — medido, 108 req/s numa cópia limpa contra 59
req/s no banco já engordado. Comparar corridas sobre bancos de tamanhos diferentes não compara nada.

---

## 10. Sintomas conhecidos

| sintoma                                                         | causa provável                                                                                             | o que fazer                                  |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `/api/ready` em 503 e `/api/health` em 200                      | banco inalcançável, migração pendente ou boot incompleto (S3 recusando dá `200` + `degradado`, não 503)    | ler o corpo do `ready`, que nomeia o item    |
| `429` em massa de uma origem só                                 | balde de autenticação estourado (§7)                                                                       | conferir `TRUST_PROXY`; a janela é de 15 min |
| gráficos de `/metrics` oscilando entre patamares                | scrape alternando de instância (§3)                                                                        | ler `x-metrics-processo`                     |
| tradução lenta e depois instantânea falhando                    | disjuntor abriu (§5)                                                                                       | ver o log do provedor; a reserva assume      |
| `ECONNREFUSED` disparando centenas de conexões novas de uma vez | limite do **cliente**, não do servidor (medido: com o pool quente o mesmo servidor atende 300 simultâneas) | mandar em ondas                              |

---

## 11. O que este runbook não cobre

- **Tracing distribuído.** Não há OpenTelemetry. A correlação existente é o `request_id` no log e o
  histograma por rota no `/metrics`; ligar spans é decisão aberta, e o arranque já custa ~400 ms a
  mais desde a Fase 5.
- **Roteamento das notificações.** As regras de alerta estão versionadas (§13), mas QUEM recebe
  (e-mail, Telegram, PagerDuty) é configurado no Grafana/Alertmanager pelo dono — pendência do
  relatório da Fase 5 de prontidão.
- **Agregação de métricas em cluster** (§3).

---

## 12. Segurança que o servidor passou a cobrar (Fase 6)

| o quê                                                                      | onde                             | sintoma quando falta                                                                  |
| -------------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------- |
| `TRUST_PROXY` declarada em produção                                        | `server/lib/config.ts`           | boot aborta com a instrução                                                           |
| `ORIGEM_SEGREDO` (cabeçalho do Cloudflare)                                 | `server/http/origemProtegida.ts` | acesso direto à origem (sem passar pelo Cloudflare) recebe 403; as sondas passam      |
| corpo JSON de 100 KB antes do login, 5 MB só em rotas listadas depois dele | `server/http/limitesDeCorpo.ts`  | `413 corpo_grande_demais`                                                             |
| 2FA (AAL2) nas rotas sensíveis para quem o ativou                          | `server/lib/aal.ts`              | `403 aal2_requerido`; `503 aal_indisponivel` se a Admin API do Supabase não responder |
| CSP com `connect-src` fechado                                              | `server/http/csp.ts`             | recurso bloqueado no console do navegador — um host novo precisa entrar na lista      |

---

## 13. Alertas sobre métricas — um por regra de `ops/alertas/regras.yml`

Entraram na Fase 5 de prontidão (25/09/2026). Cada regra do arquivo tem `runbook_url` apontando para
uma âncora daqui (o teste `tests/integration/alertas-e-painel.test.ts` cobra que ela exista).
Severidade: **página** = agir em minutos; **aviso** = no mesmo dia útil; **planejamento** = na semana
(`docs/escala.md`).

**Como silenciar, em geral.** No Grafana: _Alerting → Silences → New silence_, com o matcher
`alertname=<nome>` e uma duração — **sempre** com comentário dizendo por quê e até quando. No
Alertmanager: `amtool silence add alertname=<nome> --duration=2h --comment="…"`. Silêncio sem prazo é
alerta apagado; se a regra está errada, corrija o `regras.yml` (com teste) em vez de silenciar.

<a id="alerta-erros-5xx"></a>

### 13.1 `BabelErros5xxAltos` — mais de 2 % de 5xx em 5 min (página)

- **Significa:** o servidor está falhando em respostas que deveria dar (erro nosso, banco, provedor
  sem tratamento). Só dispara com tráfego mínimo (> 3 req/min) para 1 erro em 2 pedidos não acordar ninguém.
- **Primeira ação:** painel "Erros por rota" → qual rota; Sentry → a exceção; `wrangler tail` (ou o painel de
  Logs da Cloudflare) filtrando `"level":"error"`. Se começou num deploy, **rollback** (§0.3) antes de investigar.
- **Silenciar:** só durante um rollback em andamento (30 min).

<a id="alerta-latencia-p95"></a>

### 13.2 `BabelLatenciaP95Alta` — p95 fora da IA acima de 1 s por 10 min (aviso)

- **Significa:** o processo está saturado (CPU sem folga, rotas caras — `vocab`,
  `profile`, `gastar` — em rajada) ou o banco está lento. A IA fica de fora: o p95 dela é de segundos.
- **Primeira ação:** painel "p95 por rota" (qual rota) e "CPU" (estrangulada?). Se é CPU, veja o passo 1
  de `docs/escala.md` (no Worker, CPU-ms por requisição; no self-host, uma instância maior). Se é uma rota, `BabelEventLoopTravado` costuma
  disparar junto.
- **Silenciar:** durante carga planejada (teste de carga), pela duração do teste.

<a id="alerta-event-loop"></a>

### 13.3 `BabelEventLoopTravado` — p99 do atraso do event loop acima de 500 ms (página)

- **Significa:** algo **síncrono** está segurando o único processo — e ninguém é atendido enquanto
  isso. A Fase 2 mediu o driver libsql (SQLite, já removido) prendendo o loop pela consulta inteira.
- **Primeira ação:** painel "p95 por rota" para achar a rota cara e o "Banco: p95 da consulta". Se o
  `/api/ready` começar a falhar, o balanceador tira a instância do roteamento — reiniciar o container alivia, não cura.
- **Silenciar:** não. Se for falso positivo, ajuste o limiar no `regras.yml`.

<a id="alerta-ready-degradado"></a>

### 13.4 `BabelReadyDegradado` — `/api/ready` achou o armazenamento fora (aviso)

- **Significa:** o R2/S3 não respondeu à sonda (ADR 0009). O site segue no ar; áudio novo não grava,
  o upload volta sozinho quando o R2 voltar.
- **Primeira ação:** status da Cloudflare (R2); linha **R2** da tabela do §0.4.
- **Silenciar:** pela duração do incidente declarado pela Cloudflare.

<a id="alerta-metricas-ausentes"></a>

### 13.5 `BabelMetricasAusentes` — nenhum scrape há 10 min (aviso)

- **Significa:** sem métricas, nenhum outro alerta daqui dispara. O servidor está fora, o
  `METRICS_ENABLED` saiu do ambiente, o token do raspador não confere ou o alvo do raspador mudou (a 9091 foi aposentada).
- **Primeira ação:** `docker ps` (self-host); `curl -s -H "Authorization: Bearer $METRICS_TOKEN" https://<host>/metrics | head`.
- **Silenciar:** durante manutenção planejada com a máquina parada.

<a id="alerta-provedor-429"></a>

### 13.6 `BabelProvedorIaLimitando` — mais de 5 respostas 429 do provedor em 10 min (aviso)

- **Significa:** o tier contratado do Groq (ou da reserva) não aguenta o tráfego. A admissão já fecha
  o balde pelo `Retry-After` e o cliente cai no motor local — o usuário não vê erro, vê legenda mais lenta.
- **Primeira ação:** painel "429 do provedor" (qual modelo); se é recorrente no pico, **suba o tier**
  do provedor (é a pendência do dono no ADR 0008) e ajuste os limites da admissão (`IA_ADMISSAO_*`).
- **Silenciar:** até o upgrade do tier ser feito, no máximo 24 h por vez.

<a id="alerta-admissao"></a>

### 13.7 `BabelAdmissaoRecusando` — mais de 10 recusas de admissão por minuto (aviso)

- **Significa:** o próprio servidor está recusando chamadas de IA (429 `nuvem_ocupada`) antes de
  gastar o limite do provedor (ADR 0007).
- **Primeira ação:** painel "Admissão: recusas por minuto". `minuto`/`dia` na faixa `premium` = o limite
  do provedor é pequeno demais, suba o tier. Só `gratis`/`alivio` = a reserva de quem paga trabalhando
  (normal no pico). `em_voo` alto = um cliente mandando em paralelo.
- **Silenciar:** se for só `gratis` (é onde o convidado entra) num evento previsto, pela duração do evento.

<a id="alerta-disjuntor"></a>

### 13.8 `BabelDisjuntorAberto` — disjuntor de provedor aberto há 2 min (aviso)

- **Significa:** um provedor falhou 5 vezes seguidas e está sendo pulado por janelas de 30 s (§5).
- **Primeira ação:** status do Groq/OpenRouter; o log (`wrangler tail`) com `mt_indisponivel`/`stt_upstream_erro`.
  Se a reserva também cair: `AI_ENABLED=0` e aviso na página de status (§0.4).
- **Silenciar:** pela duração do incidente do provedor.

<a id="alerta-gasto-diario"></a>

### 13.9 `BabelGastoDiarioAlto` / `BabelGastoMensalAlto` / `BabelOrcamentoEsgotado` — orçamento de IA

- **Significa:** gasto estimado do dia (`AI_BUDGET_USD_DAY`) ou do mês (`AI_BUDGET_USD_MONTH`) passou
  de 80 % (aviso) ou chegou a 100 % (página: a nuvem está **fechada** e todos estão no modelo local).
  Os mesmos limiares saem como eventos de log `ia_orcamento_diario_alerta_80`/`_esgotado` e
  `ia_orcamento_alerta_80`/`_esgotado` (Sentry, §0.5).
- **Primeira ação:** painel "Custo por plano (24 h)" e "Gasto anômalo por usuário" — é crescimento
  legítimo ou abuso? `GET /api/admin/ia` mostra o dia e o mês. Legítimo: suba o teto
  (`npx wrangler secret put AI_BUDGET_USD_DAY -c wrangler.jsonc`). Abuso: veja §13.10.
- **Silenciar:** o de 80 % até a virada do período, depois de decidido; o de 100 % não se silencia —
  ou sobe o teto, ou aceita a nuvem fechada até a virada.

<a id="alerta-gasto-anomalo"></a>

### 13.10 `BabelGastoAnomaloUsuario` — um usuário gastando fora do padrão hoje (aviso)

- **Significa:** o gasto de IA de um usuário no dia passou de `AI_USUARIO_ALERTA_USD_DIA` (padrão
  US$ 0,50) ou de `AI_USUARIO_ALERTA_FATOR`× a mediana do dia (padrão 10×, com ≥ 5 usuários).
  Nada é bloqueado — quem bloqueia é a cota do plano.
- **Primeira ação:** o warn `ia_gasto_anomalo_usuario` no Sentry/log traz o **pseudônimo** `u_…` (nunca
  o id). É o mesmo `usuario` dos rastros no Langfuse: filtre lá para ver função, modelo e horário.
  Laço de cliente (mesma frase repetida)? Conta compartilhada? O id real só se descobre dentro do
  servidor (`pseudonimoDoUsuario` sobre a lista de ids) — faça isso só se for agir sobre a conta.
- **Silenciar:** por usuário não dá (a métrica não tem o usuário); se for um cliente legítimo pesado,
  suba `AI_USUARIO_ALERTA_USD_DIA`.

<a id="alerta-uploads"></a>

### 13.11 `BabelUploadsNoTeto` — semáforo de uploads grandes cheio por 10 min (aviso)

- **Significa:** `UPLOADS_GRANDES_POR_PROCESSO` (padrão 2) uploads grandes em voo o tempo todo, e
  gente recebendo 429 `upload_ocupado`. O teto existe porque 4 uploads de 120 MB derrubavam uma VM de 1 GB.
- **Primeira ação:** é um usuário só repetindo (motivo `usuario`) ou demanda real (`processo`)? Demanda
  real: suba a memória do container (self-host; o Worker tem limite fixo) **e depois** o teto do semáforo — nunca o contrário.
- **Silenciar:** durante uma importação em massa planejada.

<a id="alerta-memoria"></a>

### 13.12 `BabelMemoriaAlta` — RSS acima de 80 % de 1 GB por 10 min (aviso)

- **Significa:** perto do OOM do container (self-host com limite de 1 GB), que mata o processo.
- **Primeira ação:** coincide com uploads (§13.11)? Se é crescimento contínuo, é
  vazamento: reinicie o container e abra defeito. Se é carga, suba a memória (`docs/escala.md`).
- **Silenciar:** não; ajuste o limiar se a VM mudar de tamanho.
