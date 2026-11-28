## ADDED Requirements

### Requirement: Flags nascem desligadas

As flags `medicao_de_uso`, `venda_planos_v5`, `minutos_ao_vivo`, `ganhos_por_estudo`, `premiado_minutos`, `legendas_prontas_na_nuvem` e
`creditos_de_uso` SHALL nascer desligadas, sem regra de plano, cada uma com sua migração. Com todas desligadas, o app MUST se comportar
exatamente como antes desta change.

#### Scenario: Tudo desligado

- **WHEN** as sete flags estão desligadas
- **THEN** a matriz à venda, as cotas, os anúncios e o Ao vivo são os de hoje, e os testes atuais de planos, anúncios e créditos passam sem alteração

#### Scenario: Migrações conferidas

- **WHEN** roda `npm run migracoes:conferir`
- **THEN** cada flag nova tem uma migração PG e uma SQLite, todas inserindo a flag como desligada

### Requirement: Cotas e preços só em planos.ts

Preços, cotas, tetos, ganhos, pacotes e conversões de crédito SHALL estar só em `src/core/planos.ts` (e no catálogo de `src/core/creditos.ts`
que ele referencia). Nenhuma tela, rota ou texto MUST escrever um desses números à mão.

#### Scenario: Número duplicado

- **WHEN** um teste procura literais de preço e de cota v5 fora de `src/core/`
- **THEN** não encontra nenhum (os textos interpolam os valores da matriz)

### Requirement: Planos v5

Com `venda_planos_v5` ligada, SHALL estar à venda Essencial (R$ 11,90 mensal), Plus (R$ 19,90) e Família (R$ 29,90), com as cotas da
tabela D8 do `design.md`. A v3 e a v4 MUST sair da venda. O anual (R$ 99,90, R$ 189,00 e R$ 279,00) SHALL aparecer só com `ANUAL_ENABLED`.
O Pro MUST NOT aparecer nem como "em breve".

#### Scenario: Tela de planos

- **WHEN** `venda_planos_v5` está ligada e `ANUAL_ENABLED` desligada
- **THEN** a tela mostra os três planos só no mensal, cada um com a sua frase, e nenhum Pro, Premium ou Ao Vivo

#### Scenario: Frase segue as flags

- **WHEN** `voz_natural` ou `creditos_de_uso` estão desligadas
- **THEN** a frase do Plus não menciona voz natural nem créditos, respectivamente

#### Scenario: Conta de custo fecha

- **WHEN** roda `npm run ia:custo` com as misturas de 3%, 8% e 15% de pagantes v5
- **THEN** a margem no pior caso é ≥ 0 em todas, e nenhum plano v5 (mensal ou anual) tem custo variável com a cota cheia acima da receita líquida

### Requirement: Ninguém que já assina perde nada

Toda assinatura ativa quando `venda_planos_v5` for ligada SHALL receber `garantia_de_legado` com a definição antiga congelada e MUST manter
o preço e cada cota e capacidade que tinha, enquanto a assinatura seguir sem troca de plano. Essa conta SHALL ganhar também, sem custo, o
Ao vivo no aparelho sem teto, o modo leve e os avisos. A troca para um plano v5 SHALL ser sem multa e SHALL avisar, antes de confirmar, o que
muda.

#### Scenario: Premium renova

- **WHEN** uma conta com `garantia_de_legado = 'premium'` paga R$ 19,90 na renovação
- **THEN** o webhook concede `premium` com 20 h de nuvem em qualquer nível e 150 mil caracteres de voz, como antes

#### Scenario: Plus v4 renova

- **WHEN** uma conta com `garantia_de_legado = 'plus_v4'` paga R$ 14,90
- **THEN** o webhook concede o Plus com as cotas da v4 (8 h, voz de 150 mil caracteres) e nenhum valor muda

#### Scenario: Nenhuma cota encolhe

- **WHEN** um teste compara, para cada plano legado, cada campo de `QuotasDoPlano` e de `EntitlementsDoPlano` da definição efetiva contra a antiga
- **THEN** nenhum número é menor e nenhuma capacidade passa de `true` para `false`

#### Scenario: Troca para o v5

- **WHEN** a pessoa com garantia escolhe trocar para o Plus v5
- **THEN** a tela mostra lado a lado o que tem hoje e o que terá, sem multa; depois de confirmar, a garantia é encerrada

#### Scenario: Assinatura termina

- **WHEN** uma assinatura (legada ou v5) termina
- **THEN** a conta volta ao Grátis com cartões, histórico, Seeds, itens e créditos comprados intactos

### Requirement: Um valor, um plano

O webhook SHALL identificar o plano pelo valor pago, incluindo os valores legados. As únicas colisões permitidas SHALL ser R$ 19,90 (Premium
legado e Plus v5, resolvida pela garantia gravada da conta) e R$ 12,49 (já existente). A intenção gravada MUST NOT conceder um plano que
não está à venda a uma conta sem a garantia correspondente.

#### Scenario: Plus novo a R$ 19,90

- **WHEN** uma conta sem garantia paga R$ 19,90
- **THEN** recebe `plus` v5, mesmo que a intenção gravada diga `premium`

#### Scenario: Colisão nova

- **WHEN** alguém acrescenta um preço ou pacote que casa com outro valor cobrável fora da lista de colisões permitidas
- **THEN** `tests/planos-matriz.test.ts` falha

### Requirement: Teto diário do Ao vivo no aparelho

Com `minutos_ao_vivo` ligada, o Grátis (com ou sem conta) SHALL ter até 180 min por dia de Ao vivo no aparelho, renovados à meia-noite do
fuso gravado. Planos pagos MUST NOT ter teto no aparelho. Estudo (cartões, jogos, leitor) MUST NOT ter teto nem anúncio no meio.

#### Scenario: Persona típica

- **WHEN** uma pessoa do Grátis usa 40 min num dia e 90 min em outro
- **THEN** nenhum aviso de teto aparece e nenhuma ação é pedida

#### Scenario: Renovação

- **WHEN** a pessoa chega a 180 min às 23h e volta às 0h05 do fuso gravado
- **THEN** o saldo do dia é de novo 180 min mais os ganhos do novo dia

#### Scenario: Estudo nunca limitado

- **WHEN** a pessoa está no teto do Ao vivo
- **THEN** cartões, revisões, jogos e leitor funcionam sem nenhum aviso de cota

### Requirement: Modo leve depois do teto

Atingido o teto, o Ao vivo SHALL continuar no modo leve: transcrição no aparelho e tradução ao tocar na frase, sem custo. A troca SHALL
acontecer entre duas falas, sem parar a captura. A tela SHALL mostrar três saídas, nesta ordem: esperar (com a hora da renovação), ganhar
estudando (o que falta para o próximo ganho) e créditos (só adulto e só com `creditos_de_uso`).

#### Scenario: Captura sem buraco

- **WHEN** o teto é atingido no meio de uma fala
- **THEN** a fala termina traduzida, a próxima já sai no modo leve, e não há intervalo sem transcrição maior que 1 s (teste com áudio falso)

#### Scenario: Tocar para traduzir

- **WHEN** no modo leve a pessoa toca numa frase
- **THEN** a tradução aparece pelo motor do aparelho e nenhuma rota de nuvem é chamada

#### Scenario: Menor no modo leve

- **WHEN** o perfil protegido chega ao teto
- **THEN** as saídas são só esperar e (se houver) a dica de estudo, sem crédito, preço nem plano

### Requirement: Ganhos por resultado, nunca por tempo

Com `ganhos_por_estudo` ligada, o servidor SHALL creditar, para adulto: +30 min pela meta do dia (as 3 missões), +10 min por rodada com
precisão ≥ 80% (até 4 por dia) e +5 min a cada 20 revisões corretas (até 4 por dia), com teto de 60 min por dia. Cada ganho SHALL ser
conferido nas linhas gravadas e ser idempotente.

#### Scenario: Teto do dia

- **WHEN** um adulto fecha a meta (+30), faz 4 rodadas com 80% (+40) e 40 revisões certas (+10)
- **THEN** o saldo de ganhos do dia é 60 min, e o resto não é creditado

#### Scenario: Reenvio

- **WHEN** o cliente reenvia o mesmo `roundId` ou a mesma `meta:<dia>`
- **THEN** nada é creditado de novo

### Requirement: Nenhum ganho por tempo, e menor ganha Seeds

Nenhum ganho, missão ou recompensa MUST depender de duração, tempo de tela ou presença (Decreto 12.880/2026, art. 9º). No perfil
protegido, os mesmos resultados SHALL render Seeds (tabela `REGRAS` atual), não minutos.

#### Scenario: Nada por tempo

- **WHEN** um teste varre as regras de ganho, missões e recompensas
- **THEN** nenhuma lê `duracaoMs`, minutos de captura ou dias de presença como condição de crédito

#### Scenario: Menor estuda

- **WHEN** um perfil protegido fecha a meta do dia
- **THEN** recebe Seeds e nenhum minuto de Ao vivo

### Requirement: Aparelho fraco tem caminho grátis

Para a conta que o servidor marca como aparelho sem IA local, o Grátis SHALL ter 1 h/mês de nuvem rápida (`FRANQUIA_DE_ALIVIO`), mais
2 min de nuvem por meta do dia (até 20 min/mês, guardados como saldo de até 60 min). Franquia, ganho e legendas prontas MUST somar no
pool diário do alívio (≤ 20% do orçamento do dia).

#### Scenario: Franquia acaba

- **WHEN** a conta de aparelho fraco gasta a 1 h do mês
- **THEN** usa o saldo ganho; sem saldo, recebe o aviso neutro com a data de renovação, e estudo e leitor seguem inteiros

#### Scenario: Pool cheio

- **WHEN** o pool diário do alívio se esgota
- **THEN** nenhuma chamada grátis de nuvem é feita até a virada, e o custo do dia não passa de 20% do orçamento

### Requirement: Legendas prontas na nuvem, só texto

Com `legendas_prontas_na_nuvem` ligada, a legenda que o vídeo já traz SHALL ser traduzida na nuvem como texto, sem gastar a franquia,
até 60 mil tokens e US$ 0,01 por conta por mês. Nenhum áudio MUST sair do aparelho pelas legendas prontas.

#### Scenario: Legenda pronta

- **WHEN** o vídeo tem legenda e a conta é de aparelho fraco
- **THEN** só o texto vai à nuvem no nível `rapida`, o cache de tradução é usado, e o contador da franquia não muda

### Requirement: Ordem de consumo e avisos neutros

A nuvem SHALL ser consumida na ordem: franquia do nível pedido, créditos (só com a permissão gravada da pessoa adulta), nível inferior
(polimento, nuance, rápida) e aparelho. A permissão de usar créditos SHALL ser pedida uma única vez, quando a franquia acabar pela
primeira vez, e SHALL poder ser mudada em Ajustes. Avisos SHALL sair a 80% e a 100% de cada franquia, com a data de renovação e o que
continua funcionando, nunca entre 22h e 8h, e nunca como oferta no instante da recusa.

#### Scenario: Sem permissão

- **WHEN** a franquia de nuance acaba e a pessoa não permitiu usar créditos
- **THEN** a tradução cai para a rápida, nenhum crédito é debitado e o aviso de 100% diz que a legenda continua

#### Scenario: Com permissão

- **WHEN** a pessoa permitiu e a franquia de nuance acaba
- **THEN** cada minuto de nuance debita 2 créditos, e o saldo restante aparece no aviso

#### Scenario: Aviso a 80%

- **WHEN** o uso chega a 80% de uma franquia
- **THEN** sai um aviso por franquia e por mês, sem preço para o perfil protegido

### Requirement: Anúncios só para adulto, com teto

Com `anuncios` ligada, o perfil protegido (menor, idade não declarada ou não conferida, sem conta) MUST NOT ver nenhum anúncio, comum ou
premiado. O adulto SHALL ver no máximo 2 anúncios comuns por dia, com as regras 6 a 10 da `politicaDeAnuncio`. Com `premiado_minutos`
ligada, o premiado `minutos-20` (+20 min no aparelho) SHALL estar disponível até 3 vezes por dia, sempre opcional, dentro do teto de 5
premiados por dia. O espaço `nuvem-30` MUST NOT ser ativado.

#### Scenario: Menor

- **WHEN** o perfil protegido abre qualquer tela com espaço de anúncio
- **THEN** a política nega com o motivo do perfil, para todos os formatos

#### Scenario: Terceiro comum

- **WHEN** um adulto já viu 2 anúncios comuns no dia
- **THEN** nenhum outro comum aparece até a virada do dia local

#### Scenario: Premiado concluído

- **WHEN** um adulto conclui o `minutos-20` (≥ 15 s, servidor confere)
- **THEN** o servidor credita 20 min no saldo do dia; o quarto do dia responde `teto_do_dia`

#### Scenario: nuvem-30

- **WHEN** um teste lê `ESPACOS_PREMIADOS_ATIVOS`
- **THEN** `nuvem-30` não está na lista

### Requirement: Menores nunca recebem venda

O perfil protegido MUST NOT ver preço, plano, paywall, oferta, pacote de crédito nem botão de compra, e MUST NOT poder comprar. Quem compra
SHALL ser o responsável (assinatura Família ou presente de créditos por `autorizarPagamento`). Toda saída de IA para menor SHALL passar por
`saidaFiltrada`, a retenção zero SHALL ser mantida, e Gemini MUST NOT ser usado.

#### Scenario: Rota de compra

- **WHEN** uma conta de menor chama `POST /api/billing/comprar` ou `/assinar` para si mesma
- **THEN** recebe 403, e nada é gravado

#### Scenario: Varredura de telas

- **WHEN** um e2e percorre as telas com perfil protegido e todas as flags desta change ligadas
- **THEN** nenhuma mostra "R$", nome de plano pago, pacote de crédito ou oferta

### Requirement: Família

Com `venda_familia` e `venda_planos_v5` ligadas, o Família SHALL valer para até 5 pessoas da casa, com pool de nuvem e voz. O responsável
SHALL definir o teto diário de nuvem de cada menor (padrão 30 min, de 0 a 120). Toda segunda-feira, SHALL receber um resumo agregado
(minutos de Ao vivo, revisões, metas do dia), sem transcrição, palavras ou nomes de vídeo, e SHALL poder apagar os dados de um menor com
um toque.

#### Scenario: Teto do menor

- **WHEN** um menor atinge o teto que o responsável definiu
- **THEN** a nuvem para para ele (o aparelho segue), e o pool dos outros não é afetado

#### Scenario: Resumo sem conteúdo

- **WHEN** o resumo semanal é gerado
- **THEN** o payload contém só contagens e somas, e um teste confere que não há campo de texto livre

#### Scenario: Sexta pessoa

- **WHEN** o responsável tenta incluir a sexta pessoa
- **THEN** a inclusão é recusada com o motivo, sem oferta de outro plano

### Requirement: Créditos de uso

Com `creditos_de_uso` ligada, o adulto SHALL poder comprar os pacotes de R$ 6,90 (60), R$ 14,90 (150) e R$ 29,90 (330), por Pix (provedor
de taxa percentual) ou cartão. 1 crédito SHALL valer 1 min de nuvem rápida ou 10 min de Ao vivo no aparelho além do teto do dia. Nuance
SHALL gastar 2 por minuto e polimento 4. Voz natural MUST NOT ser vendida em crédito.

#### Scenario: Crédito no aparelho

- **WHEN** um adulto no teto do dia usa 1 crédito
- **THEN** ganha 10 min de Ao vivo com tradução automática, e o débito é idempotente pelo `spendId`

#### Scenario: Nada abaixo do custo

- **WHEN** um teste calcula a receita líquida por crédito do menor pacote (Pix com tarifa fixa do Asaas, pior caso) contra o custo pessimista do nível mais caro por crédito
- **THEN** a receita é maior que o custo em todos os níveis

### Requirement: Saldo, estorno e pagamento dos créditos

O saldo de créditos SHALL ser derivado do razão por eventos no servidor, sem validade e sempre visível. O não usado SHALL poder ser
estornado em até 7 dias da compra. O pagamento de crédito SHALL ser identificado pelo pedido e MUST NOT passar por `planoPeloPagamento`.

#### Scenario: Compra confirmada

- **WHEN** o provedor confirma o Pix de R$ 14,90 de um pedido `u150`
- **THEN** entram 150 créditos uma única vez (idempotente pelo id do pagamento), e nenhum plano é concedido

#### Scenario: Valor diferente do pacote

- **WHEN** o pagamento confirmado de um pedido `u60` chega com valor diferente de R$ 6,90
- **THEN** nada é creditado, e o evento é registrado para revisão

#### Scenario: Estorno

- **WHEN** a pessoa pede estorno 5 dias depois de comprar 150 e ter usado 40
- **THEN** devolve-se o valor proporcional aos 110 não usados, e o razão ganha o evento inverso

### Requirement: Mesada do Plus

O Plus v5 SHALL receber 60 créditos por mês, uma vez por período pago (idempotente por mês), sem validade. No débito, os créditos comprados
SHALL sair antes da mesada.

#### Scenario: Virada do mês

- **WHEN** o período do Plus renova
- **THEN** entram 60 créditos uma vez, mesmo com o webhook repetido

### Requirement: Textos sem pressão

Todo texto de teto, ganho, aviso, oferta, plano, crédito, migração e Família SHALL seguir a skill `copy-br-etica` e a tabela D11 do
`design.md`. A oferta de plano SHALL aparecer no máximo uma vez por conta adulta, depois de uma sessão boa, e não SHALL voltar por 30 dias
se recusada. MUST NOT haver contagem regressiva, "só hoje", "últimas vagas", culpa, medo de perder, oferta no instante da recusa ou oferta
a menor.

#### Scenario: Revisão de copy

- **WHEN** um teste varre os textos novos do catálogo
- **THEN** nenhum contém as expressões proibidas da lista do teste ("só hoje", "últim", "corra", "não perca", "expira", "vai perder")

#### Scenario: Oferta recusada

- **WHEN** um adulto fecha a oferta
- **THEN** ela não aparece de novo por 30 dias, e nenhuma outra oferta toma o lugar dela no mesmo dia

### Requirement: Medir antes de cobrar

Com `medicao_de_uso` ligada (depois do parecer de privacidade), o app SHALL enviar só agregados diários sem conteúdo: minutos de Ao vivo
no aparelho por pessoa-dia, aparelho fraco sim ou não, uso de franquia e custo por nível. Grupos com menos de 5 pessoas SHALL ser
suprimidos. Perfil protegido SHALL entrar só nas contagens totais. O portão de cada fase SHALL ser conferido com esses números e com
o simulador (`scripts/economia/simular.mjs`) rodado sobre eles.

#### Scenario: Sem conteúdo

- **WHEN** um teste inspeciona o payload da medição
- **THEN** há só números e datas, sem texto, idioma do conteúdo ou identificador de vídeo

#### Scenario: Grupo pequeno

- **WHEN** uma faixa, um aparelho ou o perfil protegido tem de 1 a 4 pessoas no bloco
- **THEN** a leitura devolve `null` no lugar do número, e a menor célula do mesmo grupo também, se só uma seria suprimida; o resto
  sai arredondado para múltiplo de 5

#### Scenario: Janela livre

- **WHEN** alguém pede a leitura com `dias`, `de`, `ate` ou um bloco ainda aberto
- **THEN** a rota responde 400 (parâmetro) ou 404 (bloco aberto), e nenhum detalhe por dia é publicado

#### Scenario: Flag desligada

- **WHEN** `medicao_de_uso` está desligada
- **THEN** o app não conta nem envia nada, a rota do relato responde 404 e nenhum custo por nível é gravado

#### Scenario: Portão reprovado

- **WHEN** o simulador com os números medidos dá lucro pessimista < 0 com 10 mil usuários
- **THEN** a fase seguinte não abre, e o relatório da fase lista as alavancas da D12
