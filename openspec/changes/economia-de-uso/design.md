## Contexto

A produção não tem uso real: são 3 contas de teste, 0 minuto de nuvem e 0 anúncio (`dados-reais.md`). Todo número abaixo é do
simulador (`scripts/economia/simular.mjs`, porte do `simular.py` do julgamento; premissas de mercado iguais para as cinco candidatas) e precisa ser trocado pelo medido
na Fase 0. A régua (`regua.md`) foi escrita antes das candidatas e não mudou. Esta change implementa a candidata H sem alterar nenhum
número dela. Onde a spec acrescenta uma trava (D3, D4, D6), a trava não aumenta custo nem mexe em preço; o motivo está em cada item.

Câmbio de planejamento: R$ 5,60/US$. Custo por minuto de nuvem (R$, pessimista/base): rápida 0,00542/0,0026, nuance 0,00758/0,00476,
polimento 0,01288/0,00831. Voz natural: R$ 1,23/h (teto de US$ 0,22/h) e R$ 0,22/h (base). Minuto no aparelho: R$ 0.

## Fatia 0: contrato (constantes em `src/core/planos.ts`)

Tudo puro e isomórfico, no arquivo que já é a fonte única de cotas. Mudar o contrato depois exige aviso no PR e rebase das fatias.

```ts
// Flags novas, todas DESLIGADAS e sem regra de plano.
export const FLAG_MEDICAO_DE_USO = 'medicao_de_uso';
export const FLAG_VENDA_PLANOS_V5 = 'venda_planos_v5';
export const FLAG_MINUTOS_AO_VIVO = 'minutos_ao_vivo';
export const FLAG_GANHOS_POR_ESTUDO = 'ganhos_por_estudo';
export const FLAG_PREMIADO_MINUTOS = 'premiado_minutos';
export const FLAG_LEGENDAS_PRONTAS_NA_NUVEM = 'legendas_prontas_na_nuvem';
export const FLAG_CREDITOS_DE_USO = 'creditos_de_uso';

/** Ao vivo no aparelho do Grátis (custo zero; o teto é de produto, não de custo). */
export const MINUTOS_AO_VIVO = {
  tetoDiaGratisMin: 180, // renova à meia-noite do fuso gravado (decidirFuso)
  ganhoTetoDiaMin: 60, // soma de todos os ganhos por estudo no dia
  ganhos: {
    metaDoDia: { min: 30, vezesDia: 1 }, // as 3 missões fechadas (missoes.ts); nenhuma mede tempo
    rodada80: { min: 10, vezesDia: 4 }, // rodada com precisão ≥ 80%, conferida nas linhas gravadas
    revisoes20: { min: 5, vezesDia: 4 }, // cada 20 revisões CORRETAS no dia
  },
  premiado: { min: 20, vezesDia: 3 }, // espaço novo `minutos-20`, só adulto
} as const;

/** Aparelho sem IA local (decidido pelo servidor, server/lib/nuvemDeAlivio.ts). */
export const NUVEM_DO_APARELHO_FRACO = {
  ganhoPorMetaMin: 2, // só a meta do dia rende nuvem
  ganhoTetoMesMin: 20,
  saldoGanhoMaxMin: 60, // o ganho fica guardado; acima de 60 min não acumula (D4)
} as const;

// FRANQUIA_DE_ALIVIO passa de 3 h para 1 h (sttSegundosMes 3_600, tokensMes 180_000, chamadasMes 1_400, tetoUsdMes 0.06).

/** Legendas que o vídeo já traz, traduzidas na nuvem (texto, nunca áudio), fora da franquia. */
export const LEGENDAS_PRONTAS = { tokensMesPorConta: 60_000, tetoUsdMesPorConta: 0.01 } as const;

/** Créditos de uso. 1 crédito = 1 min de nuvem rápida = 10 min de Ao vivo no aparelho além do teto. */
export const CREDITOS_DE_USO = {
  pacotes: [
    { sku: 'u60', creditos: 60, precoCentavos: 690 },
    { sku: 'u150', creditos: 150, precoCentavos: 1490 },
    { sku: 'u330', creditos: 330, precoCentavos: 2990 },
  ],
  creditosPorMinuto: { rapida: 1, nuance: 2, polimento: 4 },
  minutosNoAparelhoPorCredito: 10,
  mesadaPlus: 60,
  diasParaEstorno: 7,
} as const;
```

Campo novo em `QuotasDoPlano`: `nuvemPorNivelSegundosMes: { rapida: number; nuance: number; polimento: number } | null`. A soma é o
`sttSegundosMes` de sempre, que continua sendo o teto total e o que o webhook e o `ia:custo` leem.

## D1. A moeda grátis é o minuto no aparelho

O teto de 180 min/dia deixa 3,1% dos dias de Ao vivo acima dele (distribuição log-normal, mediana 20 min, p90 90 min). Com 120 min
seriam 6,3%. A persona típica (40 min, às vezes 90) e um dia de 180 min precisam de 0 ação. O contador fica NO APARELHO: burlar o teto
local não custa nada a ninguém, então não precisa de guarda no servidor (é regra de produto, como `politicaDeAnuncio`). O que vem do
servidor é o SALDO DE GANHOS (creditado por resultado) e o débito de créditos (que é dinheiro).

Sem conta: o mesmo teto de 180 min, sem ganhos (não há onde conferir o resultado) e sem anúncio.

## D2. Modo leve: o Ao vivo nunca para

Atingido o teto, a captura continua sem interrupção. A transcrição segue no aparelho e a tradução automática de cada fala para. A pessoa
toca numa frase para traduzi-la (no aparelho, sem custo). A troca acontece entre duas falas, nunca no meio de uma. O painel do modo leve
mostra três saídas, nesta ordem: esperar a renovação (com a hora), ganhar estudando (o que falta para o próximo ganho), créditos (só
adulto, e só se `creditos_de_uso` estiver ligada).

## D3. Ordem de consumo da nuvem

`franquia do nível pedido → créditos → nível inferior (polimento → nuance → rápida, reaproveitando niveisAtendidos) → aparelho`.

Trava acrescentada: créditos só entram na fila se a pessoa permitiu. Na primeira vez que a franquia acaba, o app pergunta uma vez
("Quando a nuvem do mês acabar, usar seus créditos?"). A resposta fica gravada e muda em Ajustes. Gasto automático de dinheiro sem
consentimento é cobrança surpresa (skill `copy-br-etica`). Sem permissão, a fila pula direto para o nível inferior.

Avisos, para adulto: um a 80% e outro a 100% de cada franquia, com a data de renovação e o que continua funcionando. Para o perfil
protegido, o mesmo aviso, só informativo, sem plano, preço nem crédito. Nada de aviso entre 22h e 8h.

## D4. Aparelho fraco

- O servidor já decide quem é aparelho fraco (`SinaisDoAparelhoParaAlivio`, `gpuRealDaRota`). A franquia cai de 3 h para 1 h/mês.
- A meta do dia rende +2 min de nuvem rápida (no lugar dos +30 min no aparelho), até 20 min/mês. O ganho fica guardado como saldo, até
  60 min. Acima disso não acumula, e o aviso diz isso. O limite de 60 min mantém o custo acumulado em ≤ R$ 0,33 por conta.
- **Legendas prontas:** quando o vídeo já tem legenda (faixa importada ou legenda do conteúdo), o texto é traduzido na nuvem no nível
  rápida, com o cache de tradução, sem gastar a franquia. Só texto: nenhum áudio sai do aparelho. Teto por conta: 60 mil tokens/mês e
  US$ 0,01. A premissa do simulador é R$ 0,05 por usuário de aparelho fraco por mês.
- **Teto absoluto:** o pool diário do alívio (≤ 20% do orçamento do dia, `FRACAO_DO_ALIVIO_NO_ORCAMENTO`) vale para franquia, ganho e
  legendas prontas somados. É ele que segura o estresse de 15% de aparelho fraco: com o pool cheio, a conta recebe o aviso de que a nuvem
  grátis do dia acabou, e estudo, leitor e legendas no aparelho seguem.

## D5. Anúncios

Mudanças na `politicaDeAnuncio` (a ordem das regras não muda):

- **Regra 5 fica mais restrita:** o perfil protegido (menor, idade não declarada ou não conferida, sem conta) não vê NENHUM anúncio,
  nem comum. Como a flag `anuncios` está desligada, a mudança entra já, sem flag própria.
- Comum: no máximo 2 por dia por adulto (contador por dia local). As regras 6 a 10 seguem valendo (nada durante a legenda, o intérprete
  ou a rodada; nada nos 3 primeiros dias; consentimento; 5 min entre intersticiais).
- Premiado, sempre opcional: espaço novo `minutos-20` (+20 min no aparelho, até 3 por dia) e o `fim-premiado` que já existe (+10 Seeds).
  Os dois somam no teto de 5 por dia que já existe e nos tetos por IP e rede. O `nuvem-30` fica fora de `ESPACOS_PREMIADOS_ATIVOS` para
  sempre: ele dá prejuízo a cada exibição.

## D6. Menores

- Nunca veem preço, plano, paywall, oferta nem crédito. Quem compra é o responsável (assinatura Família ou presente de créditos por
  `autorizarPagamento`).
- Nenhum anúncio (D5).
- **Trava acrescentada:** no perfil protegido, os resultados de estudo rendem Seeds, não minutos de Ao vivo. O juiz jurídico apontou que
  dar mais tempo de tela como prêmio a menor pode ser lido como incentivo a uso prolongado. O teto de 180 min já cobre 96,9% dos dias. As
  Seeds seguem a tabela atual (`REGRAS`) e custam zero.
- Família: o responsável define o teto diário de nuvem de cada menor (padrão 30 min, de 0 a 120). Recebe toda segunda-feira um resumo
  agregado (minutos de Ao vivo, revisões, metas do dia), sem transcrição, sem palavras e sem nomes de vídeo, e pode apagar tudo de um
  menor com um toque. Retenção zero e `saidaFiltrada` como hoje.

## D7. Créditos de uso

> **Substituído em parte em 01/01/2027** pela change `creditos-valor-livre`: os pacotes fixos deram lugar ao valor livre com bônus, e a
> devolução passou a separar o pago do bônus. O razão, o débito, a mesada e a identificação pelo pedido continuam os daqui.

- **Razão (implementado em 29/11/2026):** os pacotes `u60`, `u150` e `u330` têm razão PRÓPRIO por eventos (`uso_creditos_pedidos` e
  `uso_creditos_eventos`, PG 0070), e não o `credit_purchases`: a unidade é outra (minuto de nuvem, não enfeite) e as duas moedas nunca se
  somam. Débito idempotente por `spendId`, devolução quando a nuvem não responde, estorno e mesada são eventos. O saldo é derivado dos
  eventos, nunca guardado como campo mutável. O catálogo de enfeite (`c100`, `c300`, `c700`) fica fechado para
  venda (decisão 23a), e quem tem saldo dele continua usando.
- **Pagamento (revisto em 29/11/2026): SEMPRE pelo Asaas**, Pix e cartão, pagamento único (`criarCobrancaAvulsa` com `billingType` PIX ou
  CREDIT_CARD). Reusa o webhook atual e a idempotência por evento. Não há adaptador de outro provedor. A taxa registrada é a tarifa fixa
  do Asaas no Pix (R$ 1,08 a 1,99 por cobrança, o pior caso da conta abaixo); a do cartão é a do contrato (a conferir no sandbox, 4.8).
- **Identificação pelo pedido, nunca pelo valor.** Os pacotes de R$ 14,90 e R$ 29,90 coincidem com mensalidades (Plus v4 e Família v5).
  O webhook de crédito casa pelo id do pedido em `credit_purchases` e confere o valor contra o pacote. Um pagamento de crédito nunca passa
  por `planoPeloPagamento`.
- **Estorno:** o não usado volta em até 7 dias da compra (CDC, art. 49), num evento inverso do razão. Depois de 7 dias, o saldo continua
  e não vence.
- **Mesada:** 60 por mês no Plus, creditados uma vez por mês e idempotentes (molde do `seed_credits`), sem validade. A mesada é a última a
  ser gasta: o comprado sai antes, porque é o que tem estorno.
- **Voz natural** não se compra com crédito (C reprovou por vendê-la abaixo do custo).
- **Folga por crédito** (pessimista, Pix do Asaas, o pior caso): receita líquida de R$ 0,075 a 0,080, custo de R$ 0,0054 (rápida), 0,0038
  (nuance) e 0,0032 (polimento). Esse pior caso é o ÚNICO: o Pix fixo do Asaas custa até R$ 1,99 por cobrança (R$ 4,91 líquidos no `u60`).

## D8. Planos v5

| Plano     | `precoMensalBrl` | `precoAnualBrl` | `nuvemPorNivelSegundosMes` (r/n/p)               | `sttSegundosMes` | `vozCaracteresMes` | `semAnuncios` | `traducaoNuance` | Ao vivo no aparelho |
| --------- | ---------------- | --------------- | ------------------------------------------------ | ---------------- | ------------------ | ------------- | ---------------- | ------------------- |
| free      | null             | null            | 0 / 0 / 0 (aparelho fraco: `FRANQUIA_DE_ALIVIO`) | 0                | 0                  | não           | não              | 180 min/dia         |
| essencial | 11,90            | 99,90           | 18.000 / 0 / 0                                   | 18.000           | 0                  | sim           | não (só rápida)  | sem teto            |
| plus      | 19,90            | 189,00          | 54.000 / 18.000 / 3.600                          | 75.600           | 108.000 (2 h)      | sim           | sim              | sem teto            |
| familia   | 29,90            | 279,00          | 54.000 / 14.400 / 3.600 (pool)                   | 72.000           | 108.000 (pool)     | sim           | sim              | sem teto            |

O Essencial v5 sai sem `traducaoNuance` porque a frase dele só promete a rápida. O Essencial v3 tinha nuance, e quem assina v3 a mantém (D9).
Tokens, chamadas, IA de estudo, assistente, parceiro e ajustes de nível ficam nos valores atuais de cada id. `sttSegundosDia` (uso justo
de 2 h/dia) também. Voz: 2 h ≈ 108 mil caracteres (~15 por segundo), US$ 0,43 no teto de US$ 4 por milhão. Depois do teto, a voz do
aparelho lê, sem parar. O `pro4` sai de `planosEmBreve` (o Família ocupa o lugar dele). O `aovivo` segue com `encerradoPor`.

`venda_planos_v5` encerra a venda da v3, da v4 e do Premium (`encerradoPor`) e abre só o mensal. O anual aparece só com `ANUAL_ENABLED`, depois do
parecer. A frase de cada plano é montada a partir do que está ligado: o Plus não promete voz natural com `voz_natural` desligada, nem
créditos com `creditos_de_uso` desligada.

## D9. Planos atuais: SEM garantia de legado (decisão do dono, 28/11/2026)

O app ainda não foi lançado e não há assinantes: só uma assinatura de teste do dono, cancelada. A versão anterior desta seção previa uma
coluna `garantia_de_legado` com a definição antiga congelada; ela SAIU (tarefa 2.2 cancelada, PG 0062 e SQLite 0100 não são usadas).

- Os planos v5 SUBSTITUEM os atuais quando `venda_planos_v5` ligar: os ids `essencial`, `plus` e `familia` passam à definição da D8 (preço e
  cotas). Com a flag desligada, a matriz é a de hoje, campo a campo.
- Premium, Ao Vivo e Pro saem da venda (`encerradoPor`) e da tela; o `pro4` sai de `planosEmBreve`.
- ~~A troca é global (`definirMatrizV5`)~~ **Revisto em 28/11 (revisão de segurança):** a versão da matriz é decidida POR PEDIDO e
  gravada; nada no servidor guarda uma matriz global. Ver "Regras da matriz por pedido" abaixo. A flag pode ter regras de `ids`,
  `percentual` e `planos`.
- Créditos comprados, cartões, histórico, Seeds e itens da loja nunca dependem do plano. Assinatura que termina volta ao Grátis sem perder nada disso.
- Se um dia houver assinante antes do lançamento da v5, a decisão volta ao dono: a garantia precisaria ser reaberta.

## D10. Cobrança: um valor, um plano

Sem assinantes legados, `valoresCobraveis` e `planoPeloPagamento` olham só a matriz da VERSÃO recebida (parâmetro obrigatório). Com a v5 ligada, o plano que a v5 encerra
(Premium, Ao Vivo) NÃO tem valor cobrável, então não há colisão de R$ 19,90 nem de R$ 12,49: cada valor pertence a um plano.

| Valor                                                               | Quem cobra        | Resolução                                                                                                                      |
| ------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| R$ 11,90; 99,90 (8,32 / 8,38); 19,90; 189,00 (15,75); 29,90; 279,00 | só v5             | um plano cada; o `preferido` nunca decide                                                                                      |
| R$ 6,90; 14,90; 29,90 de crédito                                    | pedido de crédito | nunca passa por `planoPeloPagamento` (D7); 14,90 e 29,90 coincidem com mensalidade de propósito, a identificação é pelo pedido |

O `tests/planos-matriz.test.ts` falha para qualquer colisão entre valores cobráveis da matriz v5 (a lista de colisões permitidas da v4,
R$ 12,49, só vale com a v5 desligada). A assinatura de teste antiga e cancelada do dono não importa.

## Regras da matriz por pedido e da autoridade da Família (revisão de segurança de 28/11/2026)

A primeira versão ligava a matriz v5 para o PROCESSO inteiro pela coluna `habilitada` de `venda_planos_v5` (ignorando as regras da
flag), deixava a matriz antiga quando o banco caía, decidia o webhook pela flag de agora, deixava a Família agir com a autoridade de
quando a linha foi gravada e não aplicava o teto do menor no STT ao vivo. As regras que valem:

1. **Nenhum estado global decide dinheiro, cota ou autorização.** `src/core/planos.ts` expõe `matrizDe(versao)`; `planoPeloPagamento`,
   `valoresCobraveis`, `planosEmBreve`, `planoPagoMaisBarato` e `definicaoDoPlano` recebem a versão (`'atual' | 'v5'`) como parâmetro
   obrigatório. O que é igual nas duas versões (rótulo, quem tem preço, as cotas fora de `sttSegundosMes`, `vozCaracteresMes` e
   `nuvemPorNivelSegundosMes`) se lê sem versão (`rotuloDoPlano`, `ehPlanoPago`, `quotasQueNaoMudam`), e
   `tests/planos-matriz-explicita.test.ts` falha se a v5 passar a diferir num desses campos.
2. **Checkout, troca e teste:** a versão é a flag avaliada PARA O PEDIDO (`vendaDoPedido`/`testeDoPedido` em `server/routes/billing.ts`,
   com `flagLigadaOuFalha`). A leitura que falha LANÇA: 503 `matriz_indisponivel`, nada vai ao Asaas, nada é gravado. A versão é
   gravada junto da intenção (`subscriptions.matriz_da_cobranca`; `testes_premium.matriz`; PG 0069, só expand).
3. **Webhook:** o valor pago é lido na versão GRAVADA no checkout, nunca na flag de agora (a flag nem é lida). Linha de antes da 0069
   = `atual`. Versão ilegível = `nao-aplicado` (nada é concedido). Ao conceder, grava `matriz_do_plano`. Banco fora = 500 e o Asaas
   reenvia (como antes).
4. **Cotas:** `resolverPlano` devolve `matriz` (a do plano concedido: `matriz_do_plano` ou `testes_premium.matriz`; Grátis, convidado
   e self-host são `atual`, que nesses planos é igual à v5). `getEntitlements`, `capSegundosParaPlano` e `capCaracteresDeVozParaPlano`
   recebem essa versão.
5. **Troca entre versões é recusada** (409 `troca_entre_matrizes`): o webhook leria o valor novo na versão antiga. Quem muda de matriz
   assina de novo no fim do período.
6. **Vitrine do navegador:** a única versão "guardada" é a da tela (`definirMatrizDaVitrine`, alimentada pelo cache de `GET /api/flags`,
   que o servidor já avaliou para a conta). `PLAN_MATRIX` é só apresentação.
7. **Autoridade da Família reconferida em cada ação** (`server/lib/familiaTeto.ts`): `responsavelVigente(resp, menor)` exige que o alvo
   AINDA seja perfil protegido (idade não adulta ou não declarada) e que o vínculo aceito ATUAL dele (o mais recente) seja de `resp`.
   `membroVigente` aplica isso à linha de `familia_membros` e APAGA a linha (com as contagens) de quem fez 18 anos ou teve o vínculo
   trocado; o aceite de um vínculo novo tira o menor do grupo do responsável anterior na hora. `vinculosRepo.ehResponsavelDe` passou a
   olhar só o vínculo aceito atual. Vale para teto, tirar do grupo, apagar a conta do menor, o relato do dia, o resumo e para o
   `paraUsuario` da cobrança (assinar, comprar, trocar e o teste pelo responsável).
8. **O teto do dia do menor vale em todo caminho de STT** (trechos, ao vivo e alívio), num contador do dia COMPARTILHADO pelos níveis
   (`METRIC_STT_SEGUNDOS_DIA`, o mesmo que `nuvemHojeMin` do resumo lê). Teto 0 recusa sem contar; passar recusa `dia`; o estorno do
   ao vivo devolve o dia. Fora da Família, nada muda (o ao vivo não toca o dia).
9. **A flag que decide dinheiro é avaliada sem cabeçalho do cliente.** No modo estrito (`flagLigadaOuFalha`: checkout, troca, teste),
   o contexto é só a conta e o plano dela, com a versão do servidor: instalação, idioma e versão do bundle (cabeçalhos que o cliente
   escolhe) não entram, então uma regra de `idiomas`/`versaoMinima` não deixa quem paga escolher a matriz. Para venda, use regra
   de `ids`, `percentual` ou `planos`.
10. **O relato do dia só grava com a Família em vigor:** o menor ainda é do responsável e o responsável ainda tem o plano Família.
    Plano cancelado ou vencido: nada é gravado, mas o grupo não é desfeito (pagamento atrasado não desfaz a Família).
11. **Travas:** `tests/seguranca/matriz-explicita.test.ts` e a regra `audit/rules/ast-grep/matriz-explicita.yml` (AST: toda chamada passa a versão; o corpo dessas funções não lê `PLAN_MATRIX`
    nem a vitrine; o servidor não importa `PLAN_MATRIX`, `definirMatrizDaVitrine`, `matrizDaVitrine` nem os ajudantes da tela; só o
    cache de flags, o simulador e os testes mudam a vitrine), `tests/integration/matriz-por-pedido.test.ts` (achados 1 a 3) e
    `tests/caracterizacao/familia.test.ts` (achados 4 e 5). Mudar uma destas regras é mudar esta seção primeiro.

## D11. Textos de UI (revisados pela skill `copy-br-etica`)

Regra: benefício antes do recurso; o fato e a saída; preço em contexto; nada de urgência, contagem regressiva, "só hoje", "últimas
vagas", culpa ou medo de perder; oferta nunca no instante da recusa, nunca a menor. Uma oferta de plano por conta adulta, depois de uma
sessão boa, e só uma vez; recusada, não volta por 30 dias.

| Momento                  | Texto (adulto)                                                                                                                                                                                                                  | Perfil protegido                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Teto do dia no aparelho  | "Hoje você já usou 3 h de Ao vivo. A legenda continua: o texto aparece e a tradução vem quando você tocar na frase. Para ter a tradução automática de novo: ganhe minutos estudando, use créditos ou espere até amanhã, às 0h." | "Hoje você já usou 3 h de Ao vivo. A legenda continua: toque na frase para ver a tradução. Amanhã, às 0h, volta ao normal." |
| Ganho por estudo         | "Meta do dia fechada: mais 30 min de Ao vivo hoje."                                                                                                                                                                             | "Meta do dia fechada: +15 Seeds."                                                                                           |
| Premiado (botão)         | "Ver um anúncio de até 30 s e ganhar 20 min de Ao vivo. É opcional."                                                                                                                                                            | (não aparece)                                                                                                               |
| 80% da franquia          | "Você usou 4 h das 5 h de tradução na nuvem deste mês. Renova em 1º/12. Quando acabar, a legenda continua no aparelho."                                                                                                         | igual, sem plano nem crédito                                                                                                |
| 100% da franquia         | "A tradução na nuvem deste mês acabou. Renova em 1º/12. A legenda continua no aparelho, e você pode tocar numa frase para traduzir."                                                                                            | igual                                                                                                                       |
| Pedir para usar créditos | "Quando a nuvem do mês acabar, usar seus créditos? Você tem 150. Dá para mudar em Ajustes quando quiser."                                                                                                                       | (não aparece)                                                                                                               |
| Voz natural acabou       | "As 2 h de voz natural deste mês acabaram. A leitura continua com a voz do aparelho. Renova em 1º/12."                                                                                                                          | igual                                                                                                                       |
| Aparelho fraco           | "Este aparelho não consegue rodar a legenda sozinho. Você tem 1 h por mês de tradução na nuvem, e legendas que já vêm com o vídeo são traduzidas sem gastar esse tempo. Cartões, jogos e leitor funcionam sem limite."          | igual                                                                                                                       |
| Pacote de créditos       | "60 créditos por R$ 6,90. Cada crédito vale 1 min de tradução na nuvem ou 10 min a mais de Ao vivo no dia. Não vencem. Se não usar, devolvemos em até 7 dias."                                                                  | (não aparece)                                                                                                               |
| Oferta (uma vez)         | "Gostou da sessão? Com o Essencial, por R$ 11,90 por mês, o Ao vivo não tem limite e não aparece anúncio. Cancele quando quiser, em dois toques."                                                                               | (não aparece)                                                                                                               |
| Anual (com parecer)      | "Plus por R$ 189 no ano: pague uma vez e economize cerca de 20%." (Essencial ~30%, Família ~22%)                                                                                                                                | (não aparece)                                                                                                               |
| Assinatura terminou      | "Sua assinatura terminou. Seus cartões, histórico e créditos continuam aqui."                                                                                                                                                   | (não aparece)                                                                                                               |
| Resumo da Família        | "Resumo da semana de Ana: 3 h de Ao vivo, 120 revisões, 2 metas do dia. Não guardamos o que foi dito nem o que foi assistido."                                                                                                  | (vai ao responsável)                                                                                                        |

As datas e os números vêm da conta (fuso gravado). O português é a chave do catálogo: mudar a frase tira a tradução en/es/ar
(`node scripts/i18n/orfas.mjs`).

## D12. Fase 0: o que medir (agregado, grupos ≥ 5, depois do parecer de privacidade)

| Medida                                                      | Fonte                                                                | Premissa que substitui        |
| ----------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------- |
| Minutos de Ao vivo por pessoa-dia (p50, p90, % > 180)       | contador local, enviado só como agregado diário com `medicao_de_uso` | log-normal mediana 20, p90 90 |
| % do MAU em aparelho sem IA local e % que esgota a franquia | `nuvemDeAlivio`, `usage_counters`                                    | 7,5% (estresse 15%)           |
| Custo por minuto de rápida, nuance e polimento              | `gasto_de_ia` por nível                                              | preço de lista                |
| Custo por hora da voz natural                               | `gasto_de_ia`                                                        | teto de US$ 0,22/h            |
| Custo das legendas prontas por conta                        | `gasto_de_ia`                                                        | R$ 0,05                       |
| DAU/MAU, % de menores, conversão                            | agregados que já existem                                             | 10%, 35%, 1,5% (pessimista)   |
| eCPM comum e premiado (Fase 2)                              | relatório da rede                                                    | R$ 3/mil e US$ 1/mil          |

Com os números medidos, `scripts/economia/simular.mjs` (com `candidatas/H.json`) roda de novo. Se o lucro pessimista com 10 mil usuários ficar abaixo de 0, a fase
seguinte não abre. As alavancas, em ordem: (1) pool do alívio menor; (2) franquia do aparelho fraco de 1 h para 45 min; (3) preço do
Família. Depois do lançamento, nunca cortar a cota de quem já assina.

Sem o plano Família no lançamento (29/11/2026, decisão delegada pelo dono; E1 em `docs/backlog/decisoes-assumidas-2026-11-29.md`), a H
reprovava o G3 (-R$ 51 no pessimista de 10 mil). Aplicada a alavanca (2): a franquia do aparelho fraco caiu de 1 h para 45 min
(`FRANQUIA_DE_ALIVIO`: 2.700 s, US$ 0,045) e o pool do dia do alívio, proporcional, de 20% para 15% do orçamento diário; a reserva de 80%
dos pagantes não muda. Com `candidatas/H-sem-familia.json`, o pessimista de 10 mil fica em +R$ 10 e o G3 passa. Onde o texto acima diz
"1 h" para o aparelho fraco, vale 45 min.

## Regra de publicação da medição (revisão de privacidade de 28/11)

A primeira versão publicava janelas de tamanho livre (`?dias=`), detalhe por dia e as faixas de minutos e de franquia divididas por
aparelho. A revisão mostrou três ataques: (1) duas janelas vizinhas subtraídas isolam um dia suprimido; (2) a franquia por aparelho
somava a mesma margem que os minutos por aparelho, e a diferença revelava a célula suprimida; (3) o resumo da janela contava dias
suprimidos. A regra que vale (`src/core/economia/medicaoDeUso.ts`, `server/lib/medicaoDeUso.ts`):

- **Guardado:** contagens por dia, sem `user_id` e sem horário de escrita (o horário, cruzado com a marca em `usage_counters`,
  ligaria a conta às células). A marca "já relatou este dia" vive 3 dias. O relato soma numa instrução só; se a soma falha, a
  marca é devolvida.
- **Publicado:** só BLOCOS fixos de 28 dias, alinhados a 30/11/2026, que não se sobrepõem, e só depois de fechados e passado o
  prazo do relato atrasado (3 dias). Não há janela de tamanho livre nem detalhe por dia: a rota aceita só `?bloco=N` (qualquer
  outro parâmetro é 400) e o bloco aberto é 404.
- **Grupos e margens:** os minutos saem por faixa para todos os adultos, sem divisão por aparelho; o aparelho é uma margem à parte;
  a franquia sai só para o aparelho sem IA local. Cada grupo tem uma margem publicada só.
- **Supressão e arredondamento:** célula de 1 a 4 pessoas vira `null`; se só uma célula de um grupo ficaria `null`, a menor das
  outras também fica; toda contagem publicada é arredondada para múltiplo de 5. Perfil protegido só na contagem total.
- **Resumo:** calculado só com o que foi publicado. Fração de numerador suprimido sai como limite superior (`5 / total`).
- **Trava:** `tests/seguranca/medicao-janela-fixa.test.ts` falha se uma rota repassar `dias`/`de`/`ate` para a medição ou se
  alguém além do lib ler as contagens. Mudar a regra é mudar esta seção primeiro.

## Números de H (simulador, R$/mês)

| Cenário    | 1 mil: receita / lucro | 10 mil: receita / lucro | 100 mil: receita / lucro |
| ---------- | ---------------------- | ----------------------- | ------------------------ |
| Pessimista | 183 / −152             | 1.831 / **+54**         | 18.315 / 4.074           |
| Base       | 491 / 219              | 4.906 / 3.408           | 49.055 / 36.792          |
| Otimista   | 1.078 / 742            | 10.776 / 8.508          | 107.759 / 87.527         |

Receita base com 10 mil: assinaturas 3.684 (75%), créditos 788 (16%), anúncio comum 220 e premiado 214 (9% juntos). Sem anúncio, o lucro
base cai 12%. Folga por item vendido no pessimista com a cota cheia: Plus anual R$ 1,73, o menor. Com 1 mil usuários o custo fixo
(R$ 219) pesa mais que a receita no pessimista. É esperado, e a régua mede 10 mil.

## Riscos

1. **Margem pessimista quase zero (R$ 54).** Vira −R$ 305 com 15% de aparelho fraco. Mitigação: pool do alívio como teto absoluto (D4),
   portão da Fase 0 (≤ 10%) e as alavancas da D12.
2. **Grátis magro no aparelho fraco** (91,5% dos dias passam da franquia). Mitigação: legendas prontas, estudo e leitor sem limite, texto
   que diz isso sem rodeio. A métrica é acompanhada separadamente na Fase 2.
3. **"Meta do dia" medida por tempo** fere o art. 9º. Ela já é feita de 3 missões por resultado (`missoes.ts`). Teste de regressão: nenhuma
   missão, ganho ou recompensa lê duração.
4. **Créditos e eCPM sem medição.** São 25% da receita base. Sem os dois, o lucro base com 10 mil cai para ~R$ 2,3 mil (estimativa: o simulador só mede "sem anúncio", R$ 3.000). O pessimista
   assume o piso.
5. **Colisão de valor** (R$ 19,90). Coberta pela D10 e pelo teste de colisões permitidas.
6. **Anual fechado até o parecer.** O simulador supõe 35% de anual. Sem anual, a receita por assinante sobe e a margem melhora.
