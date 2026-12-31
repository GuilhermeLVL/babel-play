# SLOs iniciais do Babel Play (Fase 4 da prontidão, 25/09/2026)

Os números abaixo são **a fonte de verdade humana**; a fonte de máquina é
[`scripts/perf/suite/slo.json`](../scripts/perf/suite/slo.json), lida pela suíte de carga
(`scripts/perf/suite/rodar.mjs`), pela carga leve do CI (`scripts/perf/ci-carga.mjs`) e pelo orçamento do
bundle (`scripts/perf/orcamento-bundle.mjs`). **Mudar um limiar é mudar os dois arquivos no mesmo commit**,
com a justificativa. As medições que sustentam cada número estão em
`openspec/audits/2026-09-25-prontidao/fase4-carga.md`.

## Servidor (medido no servidor, por requisição)

| Classe                        | Rotas                                                                                                                    | SLO                                                                                                                                          | Por quê                                                                                                                                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Leitura / navegação**       | `GET /api/settings`, `/api/sessions`, `/api/vocab` (com `If-None-Match`), `/api/metrics/profile`, `/api/vocab/para-jogo` | **p95 < 300 ms**, p99 < 1 s                                                                                                                  | a tela troca e o conteúdo tem que aparecer "na hora"; 300 ms de servidor deixam ~700 ms para rede móvel e render dentro do 1 s que o usuário percebe como imediato. Medido (r3): p95 5,7–34 ms de 10 a 1.000 VUs numa máquina local |
| **Gravação**                  | `POST /api/vocab/:id/review`, `/api/exercises/rodada`, `/api/metrics/seeds/gastar`, `/api/sessions`                      | **p95 < 800 ms**, p99 < 2 s                                                                                                                  | o cliente já mostrou o resultado (otimista); a gravação só não pode atrasar a próxima carta/rodada. Medido: p95 6,3–22 ms                                                                                                           |
| **Upload de áudio** (~200 KB) | `POST /api/sessions/:id/audio`                                                                                           | **p95 < 2 s**                                                                                                                                | acontece no fim da captura, com indicador de progresso. Medido: p95 5,1–49,5 ms                                                                                                                                                     |
| **IA ao vivo**                | `POST /api/ai/stt`, `/api/ai/mt`                                                                                         | **p95 < 100 ms SOBRE o provedor** (latência medida menos o que o provedor segurou; a recusa da admissão, 429 `nuvem_ocupada`, conta inteira) | a legenda ao vivo já paga ~400 ms (STT) e ~700 ms (MT) do provedor; o nosso lado — plano, admissão, cota, proxy — não pode dobrar isso. Medido: p95 16,4–18,9 ms                                                                    |
| **Erro**                      | todas                                                                                                                    | **< 0,5 %** das respostas (5xx, erro de socket, timeout, 4xx inesperado)                                                                     | 1 em 200 ações falhando é o máximo que ainda parece "instabilidade rara"; **quebra** = acima de 1 %.                                                                                                                                |

**Não é erro** (é a degradação desenhada, ADR 0007/0009): 429 `nuvem_ocupada` e 503 `provedor_em_disjuntor`
na IA (o cliente usa o motor local e volta sozinho), 429 `upload_ocupado` no semáforo de uploads. Esses
entram como **% de degradação**, acompanhada à parte.

**Ponto de quebra** de um nível de carga: p95 de qualquer classe acima do SLO **ou** erro > 1 %.

## Banco (tamanho por usuário)

| Métrica                                             | Orçamento                                      | Cobrado por                                                      |
| --------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------- |
| Usuário pesado em Postgres (heap + TOAST + índices) | **≤ `banco.porUsuarioPesadoMaxKB`** (7.100 KB) | `scripts/perf/escala/tamanho-por-usuario.mjs`, job `carga` do CI |

Medido em 28/11/2026 com as migrações PG reais e o usuário pesado do semeador (3.000 cartões, 1.000 revisões, 1.000 exercícios, 20 sessões x 100 falas): **6.437 KB**; teto = o medido + 10%. Maiores: `vocab_cards` 2,3 MB, `vocab_occurrences` 1,7 MB, `versoes_de_dados` 0,8 MB, `utterances` 0,7 MB, `exercise_results` 0,5 MB. O 3,9 MB do SQLite (`docs/escala.md`) não vale mais em PG. A conta atribui a cada usuário a parte das linhas dele no tamanho total de cada tabela com `user_id`; `agregados_diarios` e `estado_por_item` entram quando o semeador passar a derivá-los. Se o teto subir de propósito, mude `slo.json` e este arquivo juntos.

## Frontend

| Métrica                                                        | Orçamento                                             | Cobrado por                                                                                 |
| -------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| JS inicial (entrada + `modulepreload` do `index.html`), gzip 6 | **≤ `frontend.jsInicialGzipMaxKB`** (o medido + 10 %) | `orcamento-bundle.mjs`, job `carga` do CI                                                   |
| CSS inicial, gzip 6                                            | **≤ `frontend.cssInicialGzipMaxKB`**                  | idem                                                                                        |
| JS para abrir cada tela principal (KB gzip e nº de arquivos)   | **≤ o anotado em `frontend.telas` + 20 %**            | idem                                                                                        |
| Arquivos só de desenvolvimento no `dist`                       | **nenhum** (`prototipo-*.html`, `lucide.min.js`)      | idem                                                                                        |
| LCP (p75 de campo)                                             | < 2,5 s (mobile) — meta "bom" do Core Web Vitals      | `scripts/perf/frontend.mjs` (manual: workflow `lighthouse`)                                 |
| CLS                                                            | < 0,1                                                 | idem                                                                                        |
| INP                                                            | < 200 ms                                              | `scripts/perf/telas/medir-telas.mjs` (Event Timing por interação, celular médio, CPU 4×/6×) |

Nota do teto de JS inicial (28/12/2026): subiu de 188 para 245 KB gzip sem código novo. O menu, o Início e os ícones já desciam em toda primeira visita, numa segunda rodada de rede; agora o HTML os pede com `modulepreload` (`scripts/vite/preCarregarCasca.ts`) e por isso entram na conta. A guarda que importa para uma tela ficar pesada passou a ser `frontend.telas`. Em 31/12/2026 foi a 248: o movimento do app e os temas em forma somaram 0,3 KB acima do teto na entrada, com o motor e as cenas sob demanda.

Nota do teto de JS inicial (25/11/2026): subiu de 181 para 184 KB gzip porque a onda 3 do backlog deixou o medido em 182,3 KB (flags novas em `planos.ts`, armazém do áudio do cartão e medidor da conversa virtual na captura). Se a próxima mudança passar de 184, antes de subir o teto procure o que pode descer para um chunk sob demanda.

Nota (28/11/2026): o teto subiu de 184 para 186 KB gzip porque a economia de uso (fases 1 e 2) deixou o medido em 184,4 KB: a matriz v5 e as regras de planos ficam em `core/planos.ts`, que o app inicial importa. As telas novas (modo leve, Família, avisos) já estão em chunks sob demanda.

Nota (25/12/2026): o teto subiu de 186 para 188 KB gzip porque o visual Sinal deixou o medido em 186,8 KB: o tema, a flag e a
lista de pedaços sob demanda das telas novas entram no início; o motor de partículas e as telas não.

### Medido em 03/10/2026 (build de produção, `scripts/perf/frontend.mjs --execucoes=3`, Lighthouse 13)

Mediana de 3 execuções (a de celular em 4G lento simulado oscila: algumas falham no Chrome sem cabeçalho).
CLS do Lighthouse, antes -> depois das correções de salto de layout:

| Rota      | Celular: nota | Celular: LCP | Celular: TBT  | Celular: CLS | Desktop: nota | Desktop: LCP | Desktop: CLS |
| --------- | ------------- | ------------ | ------------- | ------------ | ------------- | ------------ | ------------ |
| /         | 70 -> 73      | 5,5 -> 4,6 s | 223 -> 273 ms | 0 -> 0       | 94 -> 96      | 1,3 s        | 0,090 -> 0   |
| /capturar | 62 -> 62      | 10,4 s       | 185 -> 211 ms | 0 -> 0       | 87 -> 87      | 2,3 s        | 0 -> 0       |
| /jogar    | 45 -> 52      | 10,4 s       | 531 -> 597 ms | 0,163 -> 0   | 84 -> 86      | 2,3 s        | 0,098 -> 0   |
| /planos   | 64 -> 64      | 6,1 s        | 351 -> 347 ms | 0 -> 0       | 95 -> 95      | 1,4 s        | 0 -> 0       |

O LCP e a nota de celular seguem acima da meta (< 2,5 s): o custo é execução de JS (`vendor-react` e as telas
sob demanda) em CPU 4x mais lenta, não rede nem fonte. Sem número novo de campo (p75): continua sem dados de produção.

### Execução de JS sob demanda (03/10/2026, Lighthouse 13 mobile, build completo, 3-4 execuções por rota)

Três cortes de JS que a tela não precisa no primeiro instante, cada um medido antes e depois:

1. `/capturar`: `@ricky0123/vad-web` + `onnxruntime-web` (92 KB gzip) saíram do chunk da tela e entram por
   `import()` quando se abre a captura (`gateway/capture/systemAudio.ts`, `aquecerVad()` roda antes do diálogo
   de permissão). JS não usado do Lighthouse: 181 KB / 1210 ms -> 94 KB / 620 ms; nota 62 -> 66, TBT 234 -> 162 ms.
2. `/jogar`: os 18 tabuleiros, a antessala, a casca, o resultado, o tour, "Como se joga", o mapa, a curadoria e
   os recordes viraram chunks próprios (`views/play/jogosSobDemanda.ts`, `telaDoJogo.ts`; o tabuleiro é baixado
   ao abrir a antessala). `Play` 380 KB / 113 KB gzip -> 182 KB / 57 KB gzip. JS não usado: 102 KB / 800 ms ->
   58 KB / 440 ms; bytes totais 1235 -> 1166 KB. Nota e TBT sem mudança mensurável (a nota de `/jogar` é dominada
   pela carga de 3.000 cartões e dezenas de `seeds/creditar` no banco de teste, não por bundle).
3. `App.tsx`: o canvas de partículas (`ParticleCanvas` + `motorDeParticulas`) desce por `usePedacoDoQuest`
   fora do modo leve. JS inicial da edição estática 179,7 -> 175,8 KB gzip (teto 180); do build completo
   171,3 -> 167,8 KB gzip.

| Rota      | Nota antes -> depois | LCP antes -> depois | TBT antes -> depois |
| --------- | -------------------- | ------------------- | ------------------- |
| /         | 68-73 -> 70          | 4,6-5,5 -> 5,2 s    | 223-434 -> 275 ms   |
| /capturar | 62 -> 64             | 10,6 -> 10,0 s      | 234 -> 199 ms       |
| /jogar    | 53 -> 54             | 10,6 -> 9,5 s       | 525 -> 505 ms       |
| /planos   | 63 -> 64             | 6,1 s -> 6,1 s      | 387 -> 332 ms       |

O ruído entre execuções é de +-3 pontos de nota e +-100 ms de TBT (o mesmo build deu `/` com TBT 239 e 434): só o
corte 1 sai do ruído. CSS inicial inalterado (303,5 KB bruto, 54,6 KB gzip): os sete arquivos importados em
`main.tsx` são todos globais; nenhuma folha de tela sob demanda entra no inicial.

**Rejeitado por medida:** adiar para depois do `load` o pedido de `RecompensaDesbloqueada` e `HostDeOfertas`
(pareciam disputar banda no 1º segundo): `/jogar` TBT 533 -> 639 ms, sem ganho de LCP nem nota; e abrir
`EncerrarSessao`/`AjudaDoMicrofone`/`FolhaDeOpcoes` etc. sob demanda em `LiveCapture` (-5 KB gzip, nota sem mudança).

## Legenda ao vivo: do fim da fala à tradução na tela (21/11/2026)

Métrica `fimDaFalaAteLegendaMs`: por fala, o tempo do fim da voz até o primeiro quadro pintado com a tradução FINAL (parciais não
encerram a medida). Fala sem tradução e fala com falha ficam fora do percentil e são contadas; o p75 sempre vem com a taxa de falha. A
régua é a bancada (`scripts/perf/latencia-legenda/`, protocolo em `docs/auditoria/protocolo-do-laboratorio-de-latencia.md`); a linha de
base fica em `slo-captura.json`, por ambiente e perfil, com `origem` (`medido` ou `emulado`), `aparelho`, `commit` e `data`.

Linha de base `local-darwin` (Mac Apple M5 Pro, commit `efd0c702`, 12 rodadas válidas por perfil, fixture `fleurs-en-8`, 8 falas por rodada):

| Perfil                                                          | Origem    | p50      | p75      | p95      | Taxa de falha | Tolerância (reprova acima de base × (1 + tol) + folga)           |
| --------------------------------------------------------------- | --------- | -------- | -------- | -------- | ------------- | ---------------------------------------------------------------- |
| `desktop` (Chromium headless, sem GPU)                          | `medido`  | 931,5 ms | 967 ms   | 1 613 ms | 0             | 25% + 300/400 ms (p50/p75), 30% + 600 ms (p95), falha 50% + 0,15 |
| `fraco` (notebook de entrada simulado: CPU 4×, 2 núcleos, 2 GB) | `emulado` | 1 140 ms | 1 373 ms | 1 956 ms | 0             | as mesmas                                                        |

- `emulado` serve para achar regressão e ordenar opções. Nunca aprova ganho de celular, Quest ou iPhone nem a meta de 2,0 s desses aparelhos.
- A base reprova uma tradução atrasada de propósito: +1,5 s na tradução (injetado só na bancada) leva p50/p75/p95 do `desktop` a
  2 432 / 2 467 / 3 113 ms e `comparar.mjs` sai com código 1; +0,4 s passa (a tolerância do p75 é 1 609 ms).
- O marcador de campo (`frasy:fala:fim`, o último quadro de voz do VAD) tem erro contra o fim da voz no arquivo de mediana 19 ms e p95
  330 ms (3 rodadas, 24 falas): acima de 50 ms no p95, então o campo mede "VAD → tela", não "fim da fala → tela". Relatório:
  `docs/auditoria/2026-11-21-linha-de-base-da-legenda.md`.
- O `primeiroTextoNaTelaMs` do `desktop` é bimodal neste Mac (~1,0 s em 5 de 12 rodadas, ~3,2 s nas outras 7); a base pegou o modo alto
  (3 186 ms), e a tolerância dele (25% + 500 ms) deixou de pegar o tique de 2 s que a base provisória de 1 067 ms pegava.

### Tempo de carga dos modelos (desktop sem GPU, `medido`, 21/11/2026)

Download, compilação e aquecimento por modelo, cache frio (rede) e quente; detalhes e limites em
`docs/auditoria/2026-11-21-tempo-de-carga-dos-modelos.md`. Total frio / quente: Whisper tiny 8,0 s / 1,5 s; Whisper base 10,3 s / 1,9 s;
Moonshine base 5,6 s / 0,8 s; Parakeet v3 33,9 s / 1,3 s; opus-mt en-ROMANCE 5,6 s / 0,3 s; Bergamot pt→en 0,3 s / 0,3 s. Ainda sem
meta: o que se vigia é a regressão contra estes números.

## O que os SLOs NÃO dizem

- **Capacidade.** Estar dentro do SLO numa máquina local não é estar dentro no Worker: lá o que
  conta é a CPU por requisição e as conexões do Hyperdrive. A tabela de capacidade está em
  `docs/escala.md` e no relatório da Fase 4.
- **Latência do provedor de IA.** É do provedor; o SLO de IA cobre só o nosso lado.
- **Janela e orçamento de erro.** Ainda não há dados de produção: quando houver (métricas da Fase 5), os
  SLOs viram objetivos de 28 dias com orçamento de erro e alerta de queima — até lá são limiares de teste.
