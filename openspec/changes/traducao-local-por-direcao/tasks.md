Legenda: **[D]** = ato ou decisão do dono (ou de humano); **[R]** = exige aparelho real. Nenhuma tarefa de ligar (6.x) começa antes
dos portões 1 a 4 estarem marcados.

> **Revisão de 25/11/2026** (main `897c9d25`): 8 tarefas feitas (1.3, 2.1, 2.2, 3.1 a 3.3, 4.3 só a ferramenta) e o resto bloqueado por
> dono, dependência nova ou aparelho real. A numeração final das migrações na `main` é **PG 0026 e SQLite 0068** (o relatório de 21/11
> dizia 0027/0069). O que ficou velho está em `proposal.md`, "Revisão de 25/11/2026".

## 1. Portões e critério escrito (antes de qualquer número)

- [x] 1.1a Critério e protocolo do TESTE CEGO pt-BR (D4). Feito: `docs/auditoria/2026-11-21-criterio-da-traducao-local-por-direcao.md`,
      commitado em `ad4a09ed`; nenhum A/B de decisão rodou antes dele (as medições de 21/11 são exploratórias e marcadas `emulado`).
- [x] 1.1b (feito em `scripts/perf/latencia-legenda/resultados/2026-11-25/traducao-local-por-direcao/criterio.md`, 25/11) Escrever e commitar o critério dos três A/B (D6: qualidade, memória/latência do runtime, `fimDaFalaAteLegendaMs`) ANTES de
      qualquer rodada de decisão, no padrão dos `criterio.md` de `scripts/perf/latencia-legenda/resultados/`.
      Verificar: `git log` mostra o commit do critério anterior ao primeiro resultado de decisão; `ab.mjs` o aceita.
- [ ] 1.2 **[D]** (decisão assumida: recomendação a, 25/11: par a par, começando por es, fr, it e de; aprovar no catálogo segue ato do dono) Portão 1, licença: o dono lê o checklist (README dos pesos Mozilla = MPL-2.0; corpora não informados; sem campo
      no registro) e decide, por par, se o R2 pode hospedar. EuroNano segue ADIADO (TED2020 CC BY-NC-ND); contato com a Tether só
      com OK do dono. Verificar: decisão registrada em `docs/auditoria/` com a data.
- [x] 1.3 Catálogo: campos `licencaPesos`, `licencaDados` (`"não informada"` enquanto for o caso) e `aprovadoPeloDono` (padrão
      `false`) por par em `modelosDoBergamot.json`; `publicar-bergamot-no-r2.ts` recusa par sem `aprovadoPeloDono`. Verificar:
      teste do script em `--seco` recusa o par não aprovado.

## 2. Flag

- [x] 2.1 Flag `traducao_local_por_direcao`: migrações PG 0026 e SQLite 0068, JÁ NA `main` (semente idempotente, sem regra de plano,
      reversão `DELETE FROM flags`), snapshots, journals, `PainelFlags`, `docs/flags.md`, baseline. Verificar: nasce desligada;
      numeração conferida contra a `main` no PR.
- [x] 2.2 Gate no uso: desligada, `parDoBergamot`/`bergamotOferecido` só atendem pt→en e o runtime é o 0.4.9, mesmo com
      `VITE_BERGAMOT_MODELOS_URL` definida. Verificar: teste em grade (flag × URL × par): só flag ligada + URL abre `paresDoCdn`.

## 3. Rota por direção e perfis

- [x] 3.1 Tabela pura da rota por direção em `src/core/` (D2) com veredito por par lido de dado; `routeMt` a consome. Verificar:
      testes de X→en, en→pt-BR e pivô nas duas situações do veredito (nenhuma mudança com a flag desligada).
- [x] 3.2 Confirmar por teste que o en→pt do opus-mt envia o alvo `pt_br` (token por id, `mtWorker.ts`). Verificar: teste do
      worker (ou do adaptador) que falha se o token mudar.
- [x] 3.3 Perfis: `bergamot-local` antes de `opus-mt-local` nos três perfis nativos; `resolveMt` com o caso novo compartilhando o
      `OpusMtLocal`; `registroDeMotores.ts` com `adapterId` próprio; perfil salvo só com `opus-mt-local` segue válido. Verificar:
      testes de perfis e de `resolveMt`; falha do Bergamot cai no opus-mt sem erro visível.

## 4. Laboratório: qualidade e variante

- [ ] 4.1 [B] (critério A escrito; roda na sessão de bancada única) Rodar a bancada de qualidade (`scripts/eval-fala/bancada/mt.mjs` + `pontuar.py`) com `local:opus-mt` × `bergamot:<par>` em
      `fleurs:pt-en` e, ao fim da 4.2, nos demais X→en. Verificar: COMET e chrF++ com IC 95% pareado por par, gold junto.
- [ ] 4.2 (parcial: `montar-fleurs-x-en.mjs` pronto; manifesto local só de es e pt, n = 51 e 100; fr, de, it pedem `baixar-bancada.py` [B]) Acrescentar corpora FLEURS `X→en` dos pares a publicar à bancada (hoje nenhum corpus tem origem em es e demais X;
      `baixar-corpus.py`). Verificar: o relatório lista n por par.
- [ ] 4.3 **[D]** (decisão assumida: recomendação c, 25/11: ADIADO até a 6.1 mostrar ganho em X→en) Portão 2, teste cego pt-BR (D4; a ferramenta `scripts/eval-fala/teste-cego-ptbr/` está PRONTA, falta recrutar e aplicar): montar a planilha embaralhada e o gabarito; o dono recruta ≥ 2 avaliadores
      brasileiros; aplicar; calcular pt-PT por sistema, kappa e IC. Verificar: relatório com o veredito por sistema
      (`aprovado`, `reprovado`, `inconclusivo`); só `aprovado` muda a rota de en→pt.
- [x] 4.4 (29/11: veredito segue `nao-avaliado` em `vereditoPorDirecao.json` e no relatório; o en→pt fica no opus-mt) Registrar o veredito no catálogo e no relatório. Verificar: com `reprovado` ou `inconclusivo` o en→pt segue opus-mt.
- [ ] 4.5 [B] (critério escrito em 1.1b, seção D; `juiz-traducao.mjs` não está neste repositório e não há modelo direto es→pt publicado; o pivô segue "tradução aproximada") Meta de qualidade es→pt (herdada de `traducao-sem-rota-no-celular` 5.2/6.2): com o modelo direto, nota média do juiz (`celular/juiz-traducao.mjs`) de pelo menos 3/5 nas traduções es→pt. Hoje o pivô pelo inglês mede 2,33 a 2,89 e segue rotulado "tradução aproximada". Verificar: relatório com a nota por rota.

## 5. Laboratório: runtime, memória, latência e download

- [ ] 5.1 (decisão assumida: recomendação b, 25/11: ficar no 0.4.9; FORA do caminho curto, só reabre se a 5.5 estourar a memória) Script de build do WASM do `inference/` (Mozilla, `BERGAMOT_VERSION`), vendorizado sem modificação, com aviso MPL e
      `FONTES.md`; chave de build `antigo|novo`. Verificar: build com cada chave carrega pt-en e traduz.
- [ ] 5.2 (FORA, mesma decisão da 5.1; fica só a leitura 0.4.9 × opus-mt, critério B) Portão 3: A/B de memória e latência 0.4.9 × WASM novo no laboratório (D6.1), com o 2º modelo em sequência (issue #1488).
      Verificar: relatório com heap e pico da aba, p75 de ms/frase e erros do 2º modelo; só troca o runtime se a memória cair no
      IC 95% e não houver erro no 2º modelo.
- [ ] 5.3 [B] (critério C escrito; roda na sessão de bancada única) A/B de `fimDaFalaAteLegendaMs`: opus-mt × Bergamot nos pares X→en (D6.2), `ab.mjs` pareado, taxa de falha ao lado,
      todo resultado marcado `emulado` enquanto não houver aparelho real. Verificar: tabela com p50/p75/p95 e IC, qualidade e
      memória lado a lado.
- [ ] 5.4 Medir download frio e quente por par (`carga-de-modelos.mjs`): a 2ª carga sai do Cache Storage sem rede. Verificar:
      bytes da rede por par no relatório e o texto do aviso de download conferindo com `mbDoDownload`.
- [ ] 5.5 **[R]** Portão 4, aparelho real: Android de entrada (~4 GB), iPhone ≥ 12 e Quest 3, sessão de 10 min com STT + MT locais
      (REQ-018: pico ≤ 1,2 GB no Android, 0 abas derrubadas no iPhone; p75 do MT ≤ 150 ms). Verificar: linhas com origem `medido`
      em `slo-captura.json`; sem elas, nenhum ganho de celular é declarado.

## 6. Publicar e ligar (só com os portões)

- [ ] 6.1 **[D]** Publicar os pares aprovados no R2, no MESMO ato da tarefa 1.3 da change arquivada `bergamot-multi-idioma-via-cdn`
      (bucket, CORS, `VITE_BERGAMOT_MODELOS_URL`; um só ato do dono para as duas) (`publicar-bergamot-no-r2.ts --seco` primeiro; depois sem `--seco`,
      segredo só no host) e definir `VITE_BERGAMOT_MODELOS_URL`. Verificar: a flag segue desligada e nada muda para as pessoas.
- [ ] 6.2 **[D]** Ligar a flag por etapa (desktop primeiro; celular só após 5.5), acompanhando a taxa de falha e o p75 de campo
      (quando `rum_latencia` estiver ligada). Verificar: reversão ensaiada (flag off; depois URL vazia).
- [x] 6.3 (feito em 29/11: LANCAMENTO passo 8, alternativas de custo e o relatório; lint/typecheck/testes rodaram nesta branch) Atualizar `docs/LANCAMENTO.md` (passo 8), `docs/alternativas-de-custo-e-eficiencia.md` (seção de MT local) e o relatório
      em `docs/auditoria/`. Verificar: `npm run lint`, `npm run typecheck` e `npm test` verdes na CI (não rodados nesta proposta).

## Notas da implementação (2026-11-21) — parte não bloqueada

Medido no laboratório (desktop, pt→en, Bergamot atual × opus-mt, 10 rodadas, diferença pareada com IC 95%):

- latência p50 por frase 13 ms × 87 ms (−74 [−74, −74]); p75 14,5 × 101 ms;
- RSS de pico 974 MB × 1.587 MB (−613 MB [−625, −603]); download frio 30,9 MB;
- chrF++ (Bergamot − opus-mt): fleurs pt-en +4,14 [2,39; 5,83]; es-en +0,30 [−1,60; 2,36] (empate);
  fleurs en-pt +5,38 [3,58; 7,10] e gold en-pt −0,83 [−4,48; 3,17] — en→pt segue PROIBIDO ao Bergamot até o teste
  cego pt-BR (risco pt-PT). COMET pendente (exige instalar `unbabel-comet` + ~2,3 GB).
  Parciais: 1.1 (critério escrito, não commitado: não houve A/B de latência na captura), 4.1 (só chrF++), 4.2 (só pt/es→en),
  4.3 (ferramenta do teste cego pronta, sem avaliadores), 5.3/5.4 (pares X→en não estão no R2).
  Bloqueadas: 1.2/4.4/6.x [D]; 5.1/5.2 dependência nova (runtime da Mozilla) — precisa de aprovação; 5.5 [R]; publicação
  no R2 recusada pelo script até `aprovadoPeloDono`.
  Relatório: `docs/auditoria/2026-11-21-traducao-local-por-direcao.md`. Migrações PG 0026 / SQLite 0068.

## Nota de 29/11/2026 (backlog `bk/conteudo`): o que ficou de fora e por quê

Fechamento local e de graça: só 4.4 e 6.3 eram possíveis sem baixar corpus ou modelo, sem pessoas e sem aparelho real. Registrado, não feito:
4.1 e 5.3 (sessão de bancada única, COMET de ~2,3 GB); 4.2 (FLEURS fr/de/it pedem `baixar-bancada.py`); 4.3 (adiado, decisão assumida c; recrutar avaliadores
é do dono); 4.5 (`juiz-traducao.mjs` fora do repositório e sem modelo direto es→pt); 5.1 e 5.2 (FORA, ficar no 0.4.9); 5.4 (pares X→en não estão no R2);
5.5 (**[R]** aparelho real); 1.2 e 6.1 e 6.2 (**[D]** licença por par, publicar no R2 e ligar a flag). A flag `traducao_local_por_direcao` segue desligada.
