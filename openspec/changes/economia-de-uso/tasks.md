# Tarefas

> **[D]** = ato do dono; **[R]** = aparelho ou dado real. Em toda tarefa: `npm run typecheck`, `npm run lint` e os testes dos arquivos
> tocados; mexendo em plano, cota ou preço, também `npm run ia:custo` e `tests/planos-matriz.test.ts` (skill `custo-de-ia`). Texto de UI
> pela skill `copy-br-etica`; `npm run i18n` só no PR de fechamento de cada fase. Migrações RENUMERADAS em 28/11 (a `main` já ia até PG
> 0053 e SQLite 0092; a spec citava PG 0049 a 0056 e SQLite 0088 a 0095): as sete flags em PG 0054 a 0060 e SQLite 0093 a 0099, nesta
> ordem: medicao_de_uso, venda_planos_v5, minutos_ao_vivo, ganhos_por_estudo, premiado_minutos, legendas_prontas_na_nuvem,
> creditos_de_uso; as tabelas da medição em PG 0061 (só Postgres); `garantia_de_legado` (2.2) foi CANCELADA em 28/11 (sem assinantes, ver D9).
> Conferir no `pre-envio` se outra frente já as tomou.

## 0. Contrato e decisões (1 PR pequeno, antes das fases)

- [x] 0.1 Constantes da Fatia 0 do `design.md` em `src/core/planos.ts` (flags, `MINUTOS_AO_VIVO`, `NUVEM_DO_APARELHO_FRACO`, `LEGENDAS_PRONTAS`,
      `CREDITOS_DE_USO`) e o campo `nuvemPorNivelSegundosMes` (`null` em todos os planos atuais). Verificar: teste de que a soma por nível é igual a
      `sttSegundosMes` quando definida; teste de que, com as flags desligadas, `planosAVenda` e `PLAN_MATRIX` respondem como hoje.
      Feito (28/11): constantes e `FLAGS_DA_ECONOMIA_DE_USO` em `planos.ts`, `nuvemPorNivelSegundosMes: null` nos 8 planos e no convidado,
      `nuvemPorNivelConfere`. `tests/economia-de-uso-planos.test.ts` compara a matriz campo a campo com a de antes
      (`tests/fixtures/economia/planos-antes-da-economia.json`) e `planosAVenda` em toda combinação das chaves de venda, com as sete
      desligadas e ligadas. `FRANQUIA_DE_ALIVIO` continua 3 h: a queda para 1 h é a 3.4.
- [x] 0.2 Sete flags novas desligadas, com migrações. Verificar: `npm run migracoes:conferir`; teste de flags.
      Feito (28/11): PG 0054 a 0060 e SQLite 0093 a 0099 (semente idempotente, `regras = '{}'`), `PainelFlags` (sensíveis), `docs/flags.md`,
      baseline do PG (62 flags, 48 tabelas). `tests/economia-de-uso-flags.test.ts`.
- [ ] 0.3 **[D]** Decisões 1 a 4 do `proposal.md` (preços v5 no pedido jurídico único; provedor do Pix; parecer de privacidade; arquivar `economia-de-creditos`).
      Aberta: atos do dono. A `economia-de-creditos` já está marcada como absorvida na proposal dela.
      Nota (29/11, branch `bk/creditos`, delegação do dono): o provedor do Pix é o ASAAS (decisão 2 fechada) e a `economia-de-creditos` foi
      ARQUIVADA (`openspec/changes/archive/2026-11-29-economia-de-creditos`). Preços v5 e parecer seguem do dono.

## 1. Fase 0: medir antes de cobrar

- [x] 1.1 Agregado diário de `medicao_de_uso` (minutos no aparelho por pessoa-dia, aparelho fraco, franquia, custo por nível), grupos < 5 suprimidos.
      Verificar: teste do payload (só números e datas); teste de supressão.
      Feito (28/11): contrato puro em `src/core/economia/medicaoDeUso.ts`; servidor em `server/lib/medicaoDeUso.ts` (relato em
      `POST /api/me/medicao-do-dia`, leitura em `GET /api/admin/medicao-de-uso`, tabela `medicao_de_uso_diaria` sem `user_id`, PG 0061);
      cliente em `src/lib/medicao/` (contador do dia local na captura, envio dos dias que acabaram). Perfil protegido só na contagem total;
      leitura só por bloco fixo de 28 dias já fechado, arredondada a 5, com supressão complementar e sem detalhe por dia (regra no
      `design.md`, depois da revisão de privacidade; trava em `tests/seguranca/medicao-janela-fixa.test.ts`); a única marca por conta
      é a janela do dia em `usage_counters` (`medicao_relato_dia`, podada em 3 dias) e a tabela não guarda horário.
      Testes: `tests/economia-medicao-de-uso.test.ts`, `tests/caracterizacao/medicao-de-uso.test.ts`, `tests/medicao-minutos-do-dia.test.tsx`.
      Fora daqui (vem de agregados que já existem e entra no portão por `--premissas`): DAU/MAU, % de menores, conversão.
- [x] 1.2 `gasto_de_ia` separado por nível (`rapida`/`nuance`/`polimento`) e por voz. Verificar: teste de que cada chamada grava o nível.
      Feito (28/11): `ContextoDoGasto.nivel` em `registrarGastoDeIa`; `gasto_de_ia_por_nivel` (PG 0061) com microdólares, chamadas e
      unidades (tokens, caracteres ou segundos faturados) por dia e categoria (também `stt`, para o custo por minuto). Só com a flag
      ligada (`server/lib/gastoPorNivel.ts`). `tests/integration/gasto-por-nivel.test.ts` (tradução e STT de verdade, e varredura dos
      quatro pontos que pagam).
- [x] 1.3 Script `scripts/economia/portao.mjs`, que lê os agregados e roda `scripts/economia/simular.mjs` (com `candidatas/H.json`) com as premissas medidas.
      Verificar: teste com agregados sintéticos: um caso passa e outro reprova o portão.
      Feito (28/11): `simular.py` portado para `scripts/economia/simular.mjs` (saída idêntica à do Python para H, com o `round` do
      Python) e `scripts/economia/portao.mjs` (`--agregado` ou `--de-api`; sai 0, 1 ou 2). `tests/economia-portao.test.ts`.
- [ ] 1.4 **[D][R]** Ligar `medicao_de_uso` (depois do parecer) e esperar 4 semanas ou 200 usuários ativos.
      Aberta: depende do parecer de privacidade (decisão 3) e de uso real.
- [ ] 1.5 **[R]** Portão da Fase 0. Verificar, com números no relatório: aparelho fraco que esgota a franquia ≤ 10% do MAU; custo por minuto de nuance
      ≤ R$ 0,0076 e de polimento ≤ R$ 0,0129; voz ≤ US$ 0,22/h; lucro pessimista com 10 mil ≥ 0. Reprovado: aplicar as alavancas da D12 e repetir.
      Aberta: roda `node scripts/economia/portao.mjs --de-api <base>` depois da 1.4.

## 2. Fase 1: planos v5, migração e minutos no aparelho

- [x] 2.1 Matriz v5 (D8): `essencial`, `plus` e `familia` com os preços e cotas novos; `pro4` fora de `planosEmBreve`. Verificar:
      `tests/planos-v5-matriz.test.ts` com a tabela D8 campo a campo. (`DEFINICOES_LEGADAS` saiu junto com a garantia: ver 2.2.)
      Feito (28/11): `MATRIZ_V5` em `planos.ts`; desligada, campo a campo a de hoje. **Revisto no mesmo dia (revisão de segurança):** a
      chave global `definirMatrizV5` saiu; a versão da matriz é por pedido e gravada (`matrizDe(versao)`; design.md, "Regras da matriz por
      pedido"). O cliente só a usa na vitrine (`definirMatrizDaVitrine`, em `flagsCache.ts`). `planosAVenda`,
      `planoDoTeste`, `planoDeEntrada`, `planoSemAnuncios` e `menorPrecoDeAssinatura` escolhem a matriz pela flag do chamador. Tela de
      planos com Grátis, Essencial, Plus e Família (`Planos.tsx`, `quatroPlanos.ts`). `ia:custo --v5` (custo da nuvem por nível,
      `modeloDeCusto.ts`): margem ≥ 0 nas misturas de 3%, 8% e 15% e em cada plano (`tests/planos-v5-custo.test.ts`). Pendente de decisão:
      o texto do intérprete automático (`planoDeEntrada.ts`) ainda fala do Pro "em breve".
- [x] 2.2 ~~`garantia_de_legado` e `definicaoEfetiva`~~ **CANCELADA (28/11, decisão do dono):** o app não foi lançado e não há assinantes (só uma assinatura de
      teste do dono, cancelada). PG 0062 e SQLite 0100 não foram usadas. Se houver assinante antes de a v5 ligar, a decisão volta ao dono (D9).
- [x] 2.3 (simplificada) Um valor, um plano: com a v5 ligada, `valoresCobraveis` e `planoPeloPagamento` ignoram o plano que a v5 encerra (Premium, Ao Vivo, Pro),
      então não há colisão de R$ 19,90 nem de R$ 12,49. Verificar: `tests/planos-v5-matriz.test.ts` (nenhum valor de dois planos) e
      `tests/integration/billing-planos-v5.test.ts` (webhook: R$ 19,90 é o Plus mesmo com a intenção do Premium; R$ 14,90 e 9,90 já não pagam plano).
      O webhook casa o valor na versão da matriz GRAVADA no checkout (`matriz_da_cobranca`, PG 0069), nunca na flag de agora
      (`tests/integration/matriz-por-pedido.test.ts`).
- [x] 2.4 Frase do plano montada a partir das flags. Verificar: teste com `voz_natural` e `creditos_de_uso` ligadas e desligadas.
      Feito (28/11): `fraseDoPlanoV5` em `oQueOPlanoTem.ts` (quatro variantes do Plus, duas da Família; a Família não promete teto por
      menor nem resumo semanal, que são da 2.10) e os itens da vitrine; `tests/planos-v5-matriz.test.ts`.
- [x] 2.5 Contador de Ao vivo no aparelho (por dia do fuso gravado, no aparelho) e saldo de ganhos vindo do servidor, atrás de `minutos_ao_vivo`.
      Verificar: teste com relógio falso (virada à meia-noite, troca de fuso só a cada 24 h); persona de 40 e 90 min sem aviso.
      Feito (28/11, ramo `eco/minutos`, atrás de `minutos_ao_vivo`): regra pura em `src/core/economia/minutosAoVivo.ts` (dia do fuso
      gravado por `decidirFuso`, troca de fuso só a cada 24 h, teto 180 min, ganhos do servidor até 60, plano pago e self-host sem
      teto, perfil protegido sem ganhos); armazém `babel.minutos-ao-vivo` no conjunto `minutos-ao-vivo` da guarda por conta;
      hook `src/lib/minutosAoVivo/useMinutosAoVivo.ts`; saldo do servidor em `GET /api/me/minutos-ao-vivo` (flag desligada = 404).
      Com a decisão de 28/11 (sem assinantes) não há garantia de legado: a 2.2 e a parte da 2.3 saíram do escopo.
      Testes: `tests/economia-minutos-ao-vivo.test.tsx` (relógio falso, virada à meia-noite, fuso, personas de 40 e 90 min),
      `tests/armazens-do-aparelho-da-conta.test.ts`.
- [x] 2.6 Modo leve (D2): troca entre falas, tocar para traduzir no aparelho, painel com as três saídas. Verificar: e2e com áudio falso (intervalo
      ≤ 1 s, nenhuma rota de nuvem no modo leve); perfil protegido sem crédito nem preço.
      Feito (28/11, atrás de `minutos_ao_vivo`): ao atingir o teto a captura NÃO para; a tradução automática para como no modo
      `pedir` (`modoLeveDaFala` em `traducaoDaFala.ts`), a troca é entre falas (as que já existiam terminam traduzidas) e o toque
      traduz só no aparelho (`soAparelho` no gateway: sem nuvem, sem porta de qualidade). Painel `PainelDoModoLeve.tsx` com as
      saídas esperar, ganhar estudando e créditos (só adulto com `creditos_de_uso`); perfil protegido sem crédito, preço nem minutos.
      Testes: `tests/economia-modo-leve-traducao.test.ts`, `-gateway.test.ts`, `economia-painel-do-modo-leve.test.tsx` e o e2e
      `tests/e2e/ao-vivo-modo-leve.e2e.ts` (microfone falso do Chromium; legenda pela bancada `__simFalas`, sem modelos).
      Fora: o intérprete segue traduzindo tudo; a transcrição na nuvem do alívio (franquia própria) não é cortada pelo modo leve.
- [x] 2.7 Ganhos por resultado no servidor (meta, rodada ≥ 80%, 20 revisões), teto de 60/dia, idempotência; Seeds no perfil protegido.
      Verificar: testes de cada ganho, do teto, do reenvio e da varredura "nada lê duração".
      Feito (28/11, atrás de `ganhos_por_estudo`): `src/core/economia/ganhosPorEstudo.ts` + `server/lib/ganhosDeMinutos.ts`; o POST
      `/api/me/ganhos-de-minutos` não leva ganho nenhum, o servidor apura o dia das linhas gravadas e lança no razão
      `ganhos_de_minutos` (PG 0064, idempotente por `ganhoId`, teto 60). Perfil protegido: Seeds (`meta:<dia>`, o mesmo id da rota
      de crédito), nunca minutos. Rodada boa exige 3 respostas no mínimo (a menor rodada de jogo). Testes:
      `tests/integration/ganhos-de-minutos.test.ts`, `tests/economia-ganhos-por-estudo.test.ts` (inclui a varredura "nada lê duração").
- [x] 2.8 Ordem de consumo (D3) com permissão gravada para créditos e queda por `niveisAtendidos`. Verificar: testes dos cenários com e sem permissão.
      Feito em parte (28/11): decisão pura `src/core/economia/ordemDeConsumo.ts` (franquia -> créditos só com permissão -> nível
      inferior por `niveisAtendidos` -> aparelho; a pergunta única) e permissão gravada (`estado_da_conta.permite_creditos_de_uso`,
      `GET/PUT /api/me/permissao-de-creditos`, atrás de `creditos_de_uso`, 403 para menor). Testes: `tests/economia-ordem-de-consumo.test.ts`,
      `tests/integration/ganhos-de-minutos.test.ts`. FALTA ligar a decisão às rotas de IA e à tela da pergunta: dependem das franquias
      por nível (`nuvemPorNivelSegundosMes`, 2.1) e do débito de créditos (4.5), que ainda não existem.
      Fechada em 29/11 (branch `bk/creditos`): ver a nota da 4.5 (a ordem de consumo roda no STT, com a tela da pergunta e o débito).
- [x] 2.9 Avisos de 80% e 100% por franquia (`AvisoDoUsoDoDia.tsx`, `GATILHOS_FUNCIONAIS`), sem aviso entre 22h e 8h e sem preço para protegido.
      Verificar: teste de componente e de horário.
      Feito (28/11, atrás de `minutos_ao_vivo`): regra pura `src/core/economia/avisoDeFranquia.ts`, `src/lib/avisoDaFranquia.ts` e
      `AvisoDaFranquia.tsx` (80% e 100% da nuvem e da IA, uma vez por limiar e mês, nunca 22h-8h, sem preço, plano nem crédito, igual
      para o perfil protegido). Não passou por `GATILHOS_FUNCIONAIS`: é informação, não oferta. Teste: `tests/economia-avisos-da-franquia.test.tsx`.
- [x] 2.10 Família (D6): até 5 pessoas, pool, teto por menor, resumo semanal agregado, apagar com um toque (`server/routes/responsavel.ts`).
      Verificar: testes do teto, do payload do resumo (sem texto livre), da sexta pessoa e da exclusão.
      Feito (28/11, branch `eco/familia-anuncios`), atrás de `venda_familia`: PG 0067 (`familia_membros`, `familia_atividade_dia`, só números, sem
      texto; entram em `TABELAS_DO_TITULAR`); regras puras em `src/core/familia/familia.ts` (5 pessoas contando o responsável, teto 0 a 120
      min, padrão 30; semana fechada de segunda a domingo); rotas em `server/routes/responsavel.ts` (`/familia`, `/familia/menores` com PATCH e
      DELETE, `/familia/resumo-semanal`, `/familia/menores/:id/apagar`, `/familia/relato-do-dia`), todas com Zod `strict`, flag, adulto
      declarado, plano Família e posse pelo vínculo aceito; teto do menor aplicado na reserva de STT do dia (`server/lib/familiaTeto.ts` em
      `reservarSegundosDeStt`); tela `PainelDaFamilia` (lazy, em Planos). Testes: `tests/caracterizacao/familia.test.ts` (teto, payload do
      resumo, sexta pessoa com corrida, exclusão, conta que sai), `tests/economia-familia-anuncios.test.ts`.
      PULADO (depende de outra frente): o POOL de nuvem do grupo (contadores mensais no id do responsável) e o plano herdado pelo menor
      dependem da matriz v5 (2.1) e mexem em todos os contadores de `usageQuota.ts`; o aparelho do menor ainda não envia o relato do dia
      (a fonte dos minutos de Ao vivo é o contador local da 2.5), então o resumo sai zerado até lá; o envio semanal por e-mail não existe
      (o responsável lê o resumo na tela). "Apagar tudo" é a exclusão da conta do menor (`contaRepo.excluir`): desfaz o vínculo e não remove
      o login no Supabase.
      **Fechado em 29/11 (`bk/planos`):** o POOL e o plano herdado entraram. O menor do grupo sem plano pago nem teste próprio resolve
      `familia` (`responsavelDoPool` em `entitlements.ts`, só com o plano do responsável em vigor e a autoridade reconferida), e o MÊS
      de STT (trechos e ao vivo), tokens, voz e chamadas vai para o contador do responsável (`contaDoPool` em `usageQuota.ts`); o dia
      e o teto do menor seguem por pessoa. Com o plano vencido o responsável ainda vê o grupo, baixa o teto e tira o menor (só o que
      reduz acesso: `podeGerirFamilia(..., { semPlano: true })`). `tests/caracterizacao/familia-pool.test.ts`. Segue sem o relato do
      aparelho do menor e sem e-mail semanal. Decisões P4 a P6 em `docs/backlog/decisoes-assumidas-2026-11-29.md`.
      **Revisão de segurança (29/11, `bk/seguranca-a`):** o pool passou a cobrir TODA cota mensal do plano (explicações, resumos,
      escritas, ajustes, subcotas de tokens do assistente e do parceiro, franquia por nível, teto em US$ da conta) e o armazenamento
      (teto sobre a soma do grupo); a herança inteira só vale com `venda_familia` ligada PARA O RESPONSÁVEL (decisões S4 e S5).
      `tests/caracterizacao/familia-pool-todas-as-metricas.test.ts` enumera os campos `*Mes` da matriz.
- [x] 2.11 Oferta única por conta adulta, depois de sessão boa, com 30 dias de silêncio se recusada. Verificar: `tests/ofertas-*.test.ts`.
      Feito (28/11): `src/core/ofertaUnica.ts` + motor (`lib/ofertas/motor.ts`) + `HostDeOfertas`; vale com `venda_planos_v5`, só no fim de sessão,
      sessão boa = resultado (rodada ≥ 80% com 5 itens, ou captura salva com 60 palavras; nunca duração). Silêncio de 30 dias depois de
      cada exibição; quem foi ver os planos não a recebe mais. Perfil protegido, convidado e pagantes nunca. `tests/ofertas-v5.test.ts`,
      `tests/seguranca/oferta-nada-le-duracao.test.ts`.
- [~] 2.12 Textos da D11 no catálogo, revisados pela `copy-br-etica`. Verificar: teste das expressões proibidas; `node scripts/i18n/orfas.mjs`.
  Parcial (28/11): entraram em en/es/ar os textos que o código já usa (frases dos planos, oferta única, itens da vitrine; 17 chaves, sem
  urgência nem pressão, `tests/planos-v5-matriz.test.ts` e `tests/ofertas-v5.test.ts`). Os demais da D11 (teto do dia, ganho, premiado,
  80%/100%, permissão de crédito, voz que acabou, aparelho fraco, pacote, anual, resumo da Família) entram com a tarefa que os usa
  (2.5, 2.7 a 2.10, 3.x, 4.x), para não deixar chave órfã. Os gerados (`xx.json`, `cobertura.json`) ficam para `npm run i18n` no PR de fechamento.
  Arabe: revisão por falante nativo pendente.
- [ ] 2.13 **[D]** Conferir no Asaas os valores v5 no sandbox e que não há cobrança manual em valor fora da tabela D10. Verificar: registro em `docs/LANCAMENTO.md`.
- [ ] 2.14 **[D][R]** Ligar `venda_planos_v5` (só mensal), `minutos_ao_vivo`, `ganhos_por_estudo` e `venda_familia`.
- [ ] 2.15 **[R]** Portão da Fase 1 (30 dias). Verificar: ≤ 5% dos dias de Ao vivo grátis no teto; retenção D7 do grátis cai ≤ 2 p.p. contra a Fase 0;
      0 assinante legado com cota menor (auditoria por consulta só de leitura); conversão de adultos ≥ 1,5%; lucro do mês ≥ 0; 0 cobrança indevida.

## 3. Fase 2: anúncios e aparelho fraco

- [x] 3.1 Regra 5 da `politicaDeAnuncio`: perfil protegido sem nenhum anúncio (entra já; a flag `anuncios` está desligada). Verificar: `tests/politicaDeAnuncio.test.ts`
      (menor, idade não conferida, sem conta: todos os formatos negados).
      Feito (28/11): motivo `perfil_protegido` para todo formato e espaço, antes do consentimento; os testes de tela do protegido
      (`anuncios-*.test.tsx`, `espacoDeAnuncio.test.tsx`) passaram a exigir "nenhum anúncio".
- [x] 3.2 Teto de 2 comuns por dia local por adulto. Verificar: teste do terceiro comum.
      Feito (28/11): `LIMITE_DE_COMUNS_POR_DIA` em `planos.ts`; regra `teto_de_comuns` na `politicaDeAnuncio` (entre as regras 9 e 10); contador por
      dia local e por conta (`src/lib/anuncios/comunsDoDia.ts`, armazém por conta) com reserva de vaga em `EspacoDeAnuncio`. Testes em
      `tests/economia-familia-anuncios.test.ts` (terceiro comum, premiado fora da conta, legenda/intérprete/rodada e 3 dias).
- [x] 3.3 Espaço premiado `minutos-20` atrás de `premiado_minutos` (+20 min, 3 por dia, dentro dos 5, tetos por IP e rede); `nuvem-30` fora dos ativos.
      Verificar: testes de rota (`server/routes/anuncios.ts`) e de `ESPACOS_PREMIADOS_ATIVOS`.
      Feito (28/11): espaço `minutos-20` (premiado, +20 min de Ao vivo, 3 por dia dentro dos 5 e dos tetos por IP e rede) atrás de `premiado_minutos`
      (rotas `iniciar`/`concluir` e `GET /premiado/minutos-do-dia`); `nuvem-30` segue fora de `ESPACOS_PREMIADOS_ATIVOS`. Testes:
      `tests/integration/anuncios-premiado.test.ts`, `tests/caracterizacao/anuncios-minutos.test.ts`. Sem tela que monte o espaço ainda
      (o painel do modo leve é da 2.6); perfil protegido sem nenhum anúncio é a 3.1, de outra frente.
- [x] 3.3b Tela do premiado `minutos-20` e regras de pausa (29/11, branch `bk/anuncios`, decisões em `docs/backlog/decisoes-assumidas-2026-11-29.md`).
      `OfertaDeMinutosPremiados` no painel do modo leve e no Início do Grátis; o provedor real passa a desenhar o `minutos-20` com a flag
      `premiado_minutos`; o servidor soma o minuto premiado ao saldo (`premiadoMin`, por fora dos 60 min de estudo) e o balde dos 3/dia é
      o dia do fuso gravado. Política: anúncio comum só em pausa natural (fim de rodada, fim da revisão, volta ao Início), 10 min entre
      comuns, revisão em curso é tela ocupada. Testes: `tests/anuncios-pausas-e-momentos.test.tsx`, `tests/oferta-de-minutos-premiados.test.tsx`,
      `tests/integration/anuncios-premiado.test.ts`, `tests/integration/ganhos-de-minutos.test.ts`. 3.6 a 3.8 seguem do dono.
- [ ] 3.4 `FRANQUIA_DE_ALIVIO` de 3 h para 1 h (tetos em US$ revistos), ganho de 2 min por meta, saldo de até 60 min, tudo no pool do alívio.
      Verificar: testes de `nuvemDeAlivio` (franquia, saldo, pool cheio).
      Feito em parte (28/11): `FRANQUIA_DE_ALIVIO` em 1 h (3.600 s, 180.000 tokens, 1.400 chamadas, US$ 0,06); regra pura do ganho (2 min por meta,
      20 min por mês, saldo de 60 min) e o saldo no servidor, idempotente por dia (`server/lib/alivioExtras.ts`, `ganhoDoAparelhoFraco.ts`).
      PULADO: ligar o saldo ao teto do alívio (`avaliarAlivio`, `reservarSegundosDeStt`) e chamar `creditarGanhoDeMeta`: a meta do dia
      conferida no servidor é da 2.7. Sem isso o saldo não vale nada, de propósito (somar sem consumir daria nuvem infinita).
- [~] 3.5 Legendas prontas na nuvem (`legendas_prontas_na_nuvem`): só texto, nível rápida, cache, teto por conta, no pool do alívio. Verificar: teste de
  que nenhum áudio sai; teste do contador da franquia inalterado; teste do teto.
  Feito em parte (28/11): reserva de tokens e dólar por conta (60 mil e US$ 0,01 por mês), pool diário do alívio e estorno em
  `server/lib/alivioExtras.ts`, sem tocar nenhum contador da franquia (`tests/integration/alivio-extras.test.ts`).
  **Feito em 29/11 (`bk/planos`):** o modo de legenda pronta em `traduzirNoNivel`/`mtProxy`. O cliente marca `legendaPronta: true` no
  corpo (`MtOptions.legendaPronta`, `ServerLlmMt`); o servidor só a aceita para a conta Grátis, flag ligada, texto escrito e fora do
  alívio, força o nível rápida, usa o cache, reserva no teto próprio (`reservarLegendaPronta`) e nunca toca a franquia.
  `tests/integration/legendas-prontas-mt.test.ts` (nenhum áudio no pedido, contadores da franquia inalterados, teto, estorno,
  onde a marca NÃO vale), `tests/economia-legenda-pronta-cliente.test.ts`. FALTA: a tela de pré-tradução mandar a marca (hoje usa só
  o tradutor local) e a decisão do dono sobre isso; sem isso a flag ligada não muda nada na prática.
- [ ] 3.6 **[R]** Teste real de anúncio com isolamento (tarefa 1.1 de `anuncios-no-gratis-fechamento`).
- [ ] 3.7 **[D][R]** Ligar `anuncios`, `premiado_minutos`, `nuvem_gratuita_alivio` e `legendas_prontas_na_nuvem`.
- [ ] 3.8 **[R]** Portão da Fase 2 (30 dias). Verificar: eCPM comum e premiado medidos (substituem as premissas no simulador); queixas de anúncio < 1%
      das sessões; 0 exibição a perfil protegido (contador do servidor); custo da nuvem grátis ≤ R$ 0,04 por MAU/mês; lucro pessimista recalculado ≥ 0.

## 4. Fase 3: créditos de uso, mesada e anual

- [ ] 4.1 **[D]** Parecer jurídico (CDC art. 49, Decreto 12.880 art. 9º, ECA Digital) sobre créditos, ganhos e anual, anexado em `docs/`.
- [x] 4.2 Pacotes `u60`, `u150` e `u330` no catálogo e no razão; catálogo de enfeite fechado para venda, com saldo antigo preservado.
      Verificar: testes de `creditsRepo` (compra, débito idempotente, saldo derivado).
      Feito (29/11, branch `bk/creditos`, atrás de `creditos_de_uso`): regras puras em `src/core/economia/creditosDeUso.ts`; razão PRÓPRIO por
      eventos (`uso_creditos_pedidos` e `uso_creditos_eventos`, PG 0070, `server/db/repositories/usoCreditos.ts`), e não o `credit_purchases`
      (unidade diferente; ver `docs/backlog/decisoes-assumidas-2026-11-29.md`, C3). O catálogo de enfeite (`c100`...) segue como estava, sem
      mudança. Testes: `tests/integration/creditos-de-uso.test.ts`, `tests/economia-creditos-de-uso.test.ts`.
- [x] 4.3 Adaptador de Pix com taxa percentual em `server/lib/cobranca/` (provedor da decisão 2), com idempotência por evento e conferência de valor
      contra o pacote. Verificar: testes do webhook (pedido certo, valor errado, repetido); crédito de R$ 14,90 nunca concede plano.
      Feito (29/11), SEM adaptador novo: o pagamento é sempre pelo ASAAS (decisão assumida C1; `criarCobrancaAvulsa` ganhou `billingType` PIX ou
      CREDIT_CARD). O webhook acha o pedido pelo ID DO PAGAMENTO (nunca pelo valor), confere o valor e credita uma vez
      (`server/lib/billingEventos.ts`). Compra em `POST /api/billing/uso-creditos/comprar` (`server/routes/creditosDeUso.ts`). Testes:
      `tests/integration/creditos-de-uso.test.ts` (pedido certo, valor errado, repetido, R$ 14,90 sem plano) e
      `tests/integration/creditos-de-uso-rotas-e-consumo.test.ts`.
- [x] 4.4 Estorno do não usado em 7 dias (evento inverso). Verificar: teste dos cenários de estorno, inclusive depois de 7 dias (recusado e saldo mantido).
      Feito (29/11): `estornoDoPedido` (core, FIFO sobre o saldo comprado, dinheiro proporcional), `POST /api/billing/uso-creditos/estornar` (razão
      primeiro, Asaas depois, compensação se o Asaas recusar) e o estorno/chargeback do provedor, que reusa a mesma chave de idempotência. Testes:
      `tests/economia-creditos-de-uso.test.ts` (7 dias, no dia 7 vale, parcial, FIFO) e o de integração.
      **Revisão de segurança (29/11, `bk/seguranca-a`):** o estorno da pessoa ganhou chave própria (`estorno-da-pessoa:<pedido>`), a
      compensação nunca desfaz estorno/chargeback do provedor e só acontece depois de o Asaas confirmar o pagamento recebido e sem
      estorno (senão 409 `estorno_em_analise`); as decisões de cobrança releem o pedido com `FOR UPDATE` na transação (decisões S1 a S3).
      `tests/integration/creditos-de-uso-estorno-seguro.test.ts` e a regra estática `tests/seguranca/regras-de-cobranca.test.ts`.
- [x] 4.5 Débito: 1/min rápida, 2/min nuance, 4/min polimento, 10 min no aparelho por crédito; comprado antes da mesada; voz fora.
      Verificar: testes de conversão e da ordem; teste "nada abaixo do custo".
      Feito em parte (29/11): débito por nível com acúmulo de segundos e teto do acumulado (`creditosDevidos`), comprado antes da mesada,
      devolução se a nuvem não responde, voz fora. A ORDEM DE CONSUMO (2.8) está ligada ao STT: `server/ai/nucleo/transcrever.ts` com
      `server/lib/creditosDeUso.ts` (`abrirConsumoDeNuvem`, só com `creditos_de_uso` ligada para o pedido), a franquia POR NÍVEL (2.1) quando o
      cliente declara `x-nivel-traducao` (sem o cabeçalho vale o pool único) e a tela da pergunta (`PerguntaDeCreditos`, mesma resposta de
      `/api/me/permissao-de-creditos`). PULADO: os "10 min no aparelho por crédito" (depende do contador do aparelho e de aparelho real [R]; C11);
      a tradução por tokens e o polimento (ainda sem rota) seguem as cotas de hoje; o cliente ainda não envia `x-nivel-traducao`.
- [x] 4.6 Mesada de 60 no Plus, idempotente por período. Verificar: teste com webhook repetido.
      Feito (29/11): `garantirMesada` (preguiçosa: ao abrir o saldo e quando a franquia do nível acaba), chave `mesada:AAAA-MM` no fuso gravado da
      conta; só adulto pagante do Plus fora do teste. Testes: `tests/integration/creditos-de-uso.test.ts`, `...-rotas-e-consumo.test.ts`
      (o Essencial não recebe; abrir duas vezes lança uma). Sem webhook: a mesada não depende de evento do provedor.
- [x] 4.7 Compra só por adulto; presente do responsável por `autorizarPagamento`. Verificar: 403 para menor; e2e de varredura do perfil protegido.
      Feito em parte (29/11): compra, estorno, saldo e extrato só para adulto (menor e sem idade: 403) e o perfil protegido nunca entra na fila
      de créditos. O presente do responsável NÃO existe (C8: o menor não vê nem gasta crédito). Teste de rotas; o e2e de varredura do perfil
      protegido não foi escrito (as telas novas só montam com a flag e o painel some com 403).
- [ ] 4.8 **[D]** Conferir no sandbox a taxa do Pix e do cartão e ligar `creditos_de_uso`; `ANUAL_ENABLED` só com o parecer.
      Aberta: ato do dono. O critério antigo "Pix ≤ 2% do pacote" valia para provedor percentual e foi trocado (C2).
- [ ] 4.9 **[R]** Portão de permanência (30 dias). Verificar: margem líquida por crédito ≥ 10 vezes o custo medido; estornos < 2%; custo por crédito medido ≤ R$ 0,02.
      Aberta: depende de uso real.

> **Anual (D8) e concessão manual, 29/11 (`bk/planos`):** o anual 99,90 / 189 / 279 já estava na matriz v5 e atrás de `ANUAL_ENABLED`
> (`billing.ts`, webhook por valor e 12x); entraram só os testes do Essencial e da Família (`tests/integration/billing-planos-v5.test.ts`).
> A concessão manual do admin (`PATCH /api/admin/users/:id/plan` e `conta plano <id> <plano> [atual|v5]`) passou a gravar
> `matriz_do_plano`: a versão dita ou a da flag `venda_planos_v5` avaliada para a conta que recebe (`versaoDaMatrizDaConta`).
> **Temporada 2 "Aurora"** (01/12 a 30/12/2026): em `TEMPORADAS`, trilhas e itens em `catalogoTemporada.ts`; `npm run temporada:conferir -- t2`
> só confere (não há tabela: aplicar é publicar o build).

## 5. Fechamento

- [ ] 5.1 Rodar o simulador com tudo o que foi medido e registrar o resultado no `design.md` (antes e depois).
- [ ] 5.2 Sincronizar a spec `economia-de-uso`; reconciliar `anuncios-no-gratis` (regra 5) e arquivar `economia-de-creditos`.
      Nota (29/11, `bk/creditos`): `economia-de-creditos` foi ARQUIVADA em `openspec/changes/archive/2026-11-29-economia-de-creditos` (sem sincronizar spec, decisão 23a). O resto segue aberto.

## Notas da branch `eco/familia-anuncios` (decisão do dono de 28/11/2026)

O app ainda não foi lançado e não há assinantes (só uma assinatura de teste, cancelada). Por isso a garantia de legado (2.2, a parte de
legado da 2.3 e a D9/D10) SAI: os planos v5 substituem os atuais quando `venda_planos_v5` ligar, e com a flag desligada tudo responde como
hoje. A medição liga junto com o lançamento (não há fase de 4 semanas antes da 1.4). Esta branch usou as flags que já existiam
(`venda_familia`, `premiado_minutos`, `legendas_prontas_na_nuvem`) e só a faixa PG 0067 (SQLite 0105 a 0107 não usada: a Família é só
Postgres, como a medição). A queda da `FRANQUIA_DE_ALIVIO` para 1 h entrou direto na constante porque a nuvem do Grátis segue atrás de
`nuvem_gratuita_alivio` (desligada).
