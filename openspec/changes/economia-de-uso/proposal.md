> **Economia de uso:** minutos de Ao vivo no aparelho como moeda grátis, ganhos por resultado de estudo, modo leve depois do teto,
> créditos de uso (Pix e cartão pelo Asaas), anúncios só para adultos e três assinaturas (Essencial, Plus, Família). É a candidata
> **H** do julgamento de 28/11/2026, a única que passou nos três portões da régua (nota 7,63). Régua, ranking, candidata e números
> para a página: `docs/auditoria/2026-11-28-economia-de-uso/` (`regua.md`, `ranking.md`, `H.json`, `final.json`). Simulador:
> `scripts/economia/simular.mjs` (porte do `simular.py` do julgamento, mesmos números).
>
> **Absorve a change `economia-de-creditos`** (31/08, só especificação): o que ela previa para crédito comprado (razão por eventos,
> mesada idempotente, estorno por evento inverso, compra no servidor) entra aqui como "créditos de uso" (D7). O catálogo de enfeite
> que ela pedia fica fechado (decisão 23a). Arquivar a `economia-de-creditos` é decisão do dono (tarefa 0.3).

## O que já existe (não repetir)

- **Planos e cotas:** `src/core/planos.ts` (`PLAN_MATRIX`, `FRANQUIA_DE_ALIVIO`, `AMOSTRA_DE_IA`, tetos do premiado, `planoPeloPagamento`,
  `valoresCobraveis`, `PLANOS_LEGADOS`). Níveis `rapida`/`nuance`/`polimento` e a escada `niveisAtendidos`: `src/core/nivelDeTraducao.ts`.
- **Aparelho fraco:** `src/core/nuvemDeAlivio.ts` e `server/lib/nuvemDeAlivio.ts` (sinais do aparelho, pool diário ≤ 20% do orçamento,
  flag `nuvem_gratuita_alivio`, desligada).
- **Anúncios:** `src/core/anuncios/politicaDeAnuncio.ts` (10 regras, flag `anuncios`, desligada), `premiado.ts` (espaços, recompensas),
  `server/routes/anuncios.ts` (crédito no servidor, tetos por pessoa, IP, rede e dia).
- **Estudo por resultado:** missões e meta do dia (`src/core/missoes.ts`, `GET /api/metrics/missoes`, `meta:<dia>` conferida no servidor;
  nenhuma missão mede tempo), Seeds (`src/core/learning/economia.ts`, `REGRAS`), baú (`decidirBau`).
- **Créditos:** razão por eventos (`credit_purchases`, `creditsRepo.saldo/debitar/jaGastou`), compra avulsa `POST /api/billing/comprar`,
  `autorizarPagamento` (o responsável paga pelo menor), catálogo `src/core/creditos.ts` (hoje só enfeite).
- **Família e menores:** `server/routes/responsavel.ts`, tabelas de menores e responsáveis (SQLite 0028), perfil protegido, `saidaFiltrada`.
- **Ofertas e avisos:** `src/core/ofertas.ts` (`GATILHOS_FUNCIONAIS`, momentos `cota_proxima`, `fim_de_cota`), `AvisoDoUsoDoDia.tsx`.
- **Texto pronto do vídeo:** cache de tradução (SQLite 0038) e a pré-tradução de legendas no aparelho (`pre_traducao_de_legendas`, ligada).
- **Medir custo:** `npm run ia:custo`, `gasto_de_ia`, `usage_counters`.

## Why

1. **Grátis que custa zero e não trava.** Um minuto de Ao vivo no aparelho custa R$ 0; o de nuvem custa de R$ 0,0026 a 0,0054
   (`dados-reais.md`). A moeda grátis tem de ser o minuto local. O minuto de nuvem fica para quem paga e para o aparelho fraco, com teto.
2. **A régua reprovou as quatro candidatas puras no G3.** A, B, C e D dão prejuízo no cenário pessimista com 10 mil usuários ativos
   (de −R$ 331 a −R$ 2.631 por mês). A híbrida H dá +R$ 54 e não vende nenhum item abaixo do custo.
3. **Hoje só o Premium (R$ 19,90) está à venda.** O Plus (R$ 14,90), o Família e o Pro estão atrás de flags. A v4 com cota cheia deixa o
   Plus anual com R$ 0,19 de margem (`npm run ia:custo`).
4. **Lei.** O Decreto 12.880/2026 (art. 9º) proíbe recompensa por tempo de uso. O ECA Digital (Lei 15.211/2025) veda pressão comercial sobre
   menor. O CDC (art. 49) dá 7 dias de arrependimento na compra online.
5. **Anúncio premiado que dá nuvem perde dinheiro.** Um `nuvem-30` custa US$ 0,014 a 0,029 e rende US$ 0,003 a 0,010. Pagando em minuto
   local ou em Seeds, o anúncio nunca dá prejuízo.

## What Changes

### Planos e valores finais

| Plano         | Mensal   | Anual (só com parecer) | Em uma frase                                                                                                                                                                  | Ao vivo no aparelho                   | Nuvem por mês                                      | Voz natural | Anúncios                                                                          | Créditos/mês |
| ------------- | -------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | -------------------------------------------------- | ----------- | --------------------------------------------------------------------------------- | ------------ |
| **Grátis**    | R$ 0     | –                      | Ao vivo no aparelho até 3 h por dia, estudo sem limite.                                                                                                                       | 180 min/dia, +até 60 ganhos estudando | 0 (aparelho fraco: 1 h rápida + até 20 min ganhos) | não         | adulto: até 2 comuns/dia + premiado opcional; menor e idade não conferida: nenhum | 0            |
| **Essencial** | R$ 11,90 | R$ 99,90               | Sem anúncios, Ao vivo no aparelho sem limite e 5 h por mês de tradução rápida na nuvem.                                                                                       | sem limite                            | 5 h rápida                                         | não         | não                                                                               | 0            |
| **Plus**      | R$ 19,90 | R$ 189,00              | Para quem usa muito: 15 h de tradução rápida, 5 h com nuance (gíria, tom, contexto), 1 h de polimento da sessão, 2 h de voz natural e 60 créditos por mês.                    | sem limite                            | 15 h rápida + 5 h nuance + 1 h polimento           | 2 h         | não                                                                               | 60           |
| **Família**   | R$ 29,90 | R$ 279,00              | Até 5 pessoas da casa, sem anúncios, com 15 h de nuvem rápida, 4 h com nuance e 2 h de voz natural divididas entre todos, teto por menor e resumo semanal para o responsável. | sem limite                            | 15 h rápida + 4 h nuance + 1 h polimento (pool)    | 2 h (pool)  | não                                                                               | 0            |

Pacotes de créditos (só adulto compra; o responsável pode dar de presente): **R$ 6,90 = 60**, **R$ 14,90 = 150**, **R$ 29,90 = 330**.
1 crédito = 1 min de nuvem rápida = 10 min de Ao vivo no aparelho além do teto do dia; nuance gasta 2 por minuto e polimento 4.
Sem validade, saldo no servidor, estorno do que não foi usado em 7 dias. Voz natural não se compra com crédito.

### O que muda, em blocos

- **Minutos de Ao vivo no aparelho:** teto diário de 180 min no Grátis, renovado à meia-noite local. Depois dele, o Ao vivo NÃO para:
  entra no modo leve (transcrição no aparelho, tradução ao tocar), com três saídas: esperar a renovação, ganhar estudando, usar créditos
  (só adulto). Assinante não tem teto no aparelho.
- **Ganhos por resultado** conferidos no servidor: meta do dia (as 3 missões) +30 min; rodada com 80% ou mais +10 min (até 4 por dia);
  cada 20 revisões certas +5 min (até 4 por dia); teto de 60 min por dia. Nada por tempo de tela ou presença. No perfil protegido, os mesmos
  resultados rendem Seeds, não minutos (ver `design.md`, D6).
- **Aparelho fraco** (sem IA local): 1 h/mês de nuvem rápida (a `FRANQUIA_DE_ALIVIO` cai de 3 h para 1 h), mais 2 min por meta do dia
  (até 20 min/mês, guardados como saldo), mais as legendas que o vídeo já traz traduzidas na nuvem sem gastar a franquia.
- **Ordem de consumo da nuvem:** franquia do plano, créditos (só se a pessoa permitiu), nível inferior (polimento, nuance, rápida), aparelho.
  Avisos neutros a 80% e 100%, com a data de renovação.
- **Anúncios:** só para adulto com idade conferida. No máximo 2 comuns por dia, nunca durante a legenda ou a rodada. Premiado sempre
  opcional, até 3 por dia: +20 min no aparelho ou +10 Seeds. `nuvem-30` não é ativado. Perfil protegido (menor, idade não conferida,
  sem conta) não vê nenhum anúncio, nem comum.
- **Créditos de uso:** pacotes novos num razão por eventos próprio (`uso_creditos_pedidos` e `uso_creditos_eventos`), separado da moeda de
  enfeite. Pix e cartão, sempre pelo ASAAS (decisão assumida em 29/11/2026, que troca o Mercado Pago e o Stripe; ver `docs/backlog/decisoes-assumidas-2026-11-29.md`).
  Taxa registrada: a tarifa FIXA do Asaas no Pix (R$ 1,08 a 1,99 por cobrança, o pior caso usado nas contas da D7), que pesa 29% do pacote de
  R$ 6,90, 13% do de R$ 14,90 e 6% do de R$ 29,90; a taxa do cartão é a do contrato. Mesada de 60 por mês no Plus.
- **Família:** até 5 pessoas, pool de nuvem e voz, teto diário de nuvem por menor definido pelo responsável, resumo semanal agregado sem
  transcrição, apagar tudo com um toque.
- **Planos atuais (decisão do dono, 28/11/2026):** o app ainda não foi lançado e NÃO há assinantes (só uma assinatura de teste do dono,
  cancelada). Por isso a "garantia de legado" SAIU desta change (tarefa 2.2 e a coluna `garantia_de_legado`; D9 e D10 do `design.md`):
  os planos v5 SUBSTITUEM os atuais quando `venda_planos_v5` ligar, com o mesmo id (`essencial`, `plus`, `familia`). Com a flag desligada,
  tudo responde como hoje. Premium, Ao Vivo e Pro saem da venda e da tela; o Família ocupa o lugar do Pro. A medição liga junto com o
  lançamento (não há fase de 4 semanas antes).

### Fases e flags (todas novas nascem DESLIGADAS; ligar é ato do dono)

| Fase | O quê                                                                                               | Flags                                                                                                   | Portão para a próxima                                                                                                                                                                                                                                                         |
| ---- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Medir antes de cobrar (agregado, depois do parecer de privacidade)                                  | `medicao_de_uso`                                                                                        | ≥ 200 usuários ativos ou 4 semanas; aparelho fraco que esgota a franquia ≤ 10% do MAU; custo medido de nuance, polimento e voz ≤ premissa pessimista; o simulador com números medidos dá lucro pessimista ≥ 0                                                                 |
| 1    | Planos v5 (só mensal), migração, minutos no aparelho, ganhos por estudo, modo leve, avisos, Família | `venda_planos_v5`, `minutos_ao_vivo`, `ganhos_por_estudo` (+ `venda_familia`, que já existe)            | ≤ 5% dos dias de Ao vivo grátis no teto; retenção D7 do grátis cai ≤ 2 p.p. contra a Fase 0; 0 assinante legado com cota menor; conversão de adultos ≥ 1,5%; lucro do mês ≥ 0                                                                                                 |
| 2    | Anúncios (só adultos), premiado de minutos, aparelho fraco com 1 h, legendas prontas na nuvem       | `premiado_minutos`, `legendas_prontas_na_nuvem` (+ `anuncios`, `nuvem_gratuita_alivio`, que já existem) | eCPM medido; queixas de anúncio < 1% das sessões; 0 exibição a perfil protegido; custo do grátis ≤ R$ 0,04 por MAU/mês; lucro pessimista recalculado ≥ 0                                                                                                                      |
| 3    | Créditos de uso (Pix e cartão pelo Asaas), mesada do Plus, anual                                    | `creditos_de_uso` (+ `ANUAL_ENABLED`, que já existe)                                                    | Abrir: parecer jurídico (CDC, decreto, ECA Digital) anexado; taxa do Pix e do cartão conferida em sandbox e registrada. Manter (30 dias): margem líquida por crédito (já descontada a taxa fixa) ≥ 10 vezes o custo medido; estornos < 2%; custo por crédito medido ≤ R$ 0,02 |

## Fora do escopo

Nuvem ao vivo em fluxo (plano Ao Vivo, `stt_ao_vivo`; decisões 7 e 39); escola/turma; novos itens de enfeite pagos (o catálogo de enfeite
fica fechado, decisão 23a); qualquer provedor Gemini; mudar a IA de estudo, o parceiro de leitura ou o assistente (cotas atuais mantidas);
ligar flag em produção (ato do dono); preço por região.

## Decisões do dono que esta change pede

1. **Preços v5** (Essencial R$ 11,90, Plus R$ 19,90, Família R$ 29,90). Substituem a "opção B" (Plus R$ 14,90 de entrada). A régua veio da
   delegação do dono, mas preço é ato dele e entra no pedido jurídico único (decisão 6).
2. ~~Provedor do Pix com taxa percentual~~ **Decidido (delegação, 29/11/2026): tudo pelo Asaas** (Pix e cartão). A taxa fixa do Pix pesa
   no pacote pequeno; se o dono quiser um provedor de taxa percentual no futuro, a mudança é um adaptador novo atrás da mesma tabela de pedidos.
3. **Parecer de privacidade** (decisão 5) antes da `medicao_de_uso`.
4. **Arquivar `economia-de-creditos`** (decisão 23a) e registrar que esta change a substitui no que é crédito de uso.

## Impact

- **Menores:** nunca compram nem veem preço, plano ou oferta; nenhum anúncio; ganhos só por resultado e em Seeds; teto e resumo pelo
  responsável; aviso de cota só informativo; retenção zero; Gemini proibido.
- **Custo:** nuvem grátis com teto em US$ por conta e pool diário ≤ 20% do orçamento (já existe), que segura o estresse de 15% de aparelho
  fraco; cotas só em `src/core/planos.ts`; `npm run ia:custo` precisa fechar com margem ≥ 0 no pior caso nas misturas de 3%, 8% e 15%.
- **Cobrança:** o webhook identifica o plano pelo valor. Sem assinantes legados, cada valor cobrável pertence a UM plano: com a v5 ligada,
  os planos que a v5 encerra (Premium, Ao Vivo) não têm mais valor cobrável, e o R$ 19,90 é só do Plus (ver `design.md`, D10). Créditos são identificados pelo pedido, nunca pelo valor (R$ 14,90 e R$ 29,90
  coincidem com mensalidades).
- **Migrações (renumeradas em 28/11, a `main` já ia até PG 0053 e SQLite 0092):** as sete flags em PG 0054 a 0060 e SQLite 0093 a
  0099; as tabelas da medição em PG 0061 (só Postgres); a faixa PG 0062 a 0063 e SQLite 0100 a 0101 ficou livre (a `garantia_de_legado` foi cancelada em 28/11, sem assinantes).
- **Texto de UI:** todo texto de plano, cota, oferta e crédito passa pela skill `copy-br-etica`; catálogo novo pelo `npm run i18n` no PR de
  fechamento de cada fase.
