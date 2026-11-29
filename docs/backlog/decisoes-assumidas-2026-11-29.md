# Decisões assumidas em 29/11/2026 (frente estudo, branch `bk/estudo`)

O dono delegou estas decisões para matar o backlog rápido, tudo local e atrás de flags desligadas. Cada uma abaixo diz o que
foi assumido, o motivo e como reverter. Nada foi para produção; ligar qualquer flag é ato do dono.

Só as decisões que ESTA frente usou estão com o código ao lado. As demais da lista (pagamento pelo Asaas, anúncios, créditos,
medição de uso) valem para as outras frentes e não foram tocadas aqui.

| Decisão                                                                                                          | Onde entrou                                                                                                                                           | Motivo                                                                                                                                                                                                                                                                                                           | Como reverter                                                                                       |
| ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Alvo de acerto dos jogos 85% e dificuldade adaptativa atrás de flag desligada (D.1 de `modelo-do-aluno-e-dados`) | `ALVO_ADAPTATIVO` (80 a 90%) em `src/core/minigames/autoDificuldade.ts`; `Play.tsx` só usa com a flag `jogos_do_aluno_v2`                             | É a opção (a) recomendada no proposal: medir primeiro, flag desligada. O ajuste é de um degrau por vez, como o automático de sempre                                                                                                                                                                              | Desligar `jogos_do_aluno_v2` (ou `DELETE FROM flags WHERE chave = 'jogos_do_aluno_v2'`)             |
| Jogo de reconhecer não mexe na agenda (D.2), um efeito por palavra por dia                                       | `src/core/minigames/agendaDoJogo.ts`; `Play.tsx` com a flag `jogos_do_aluno_v2`; limite do dia em `src/lib/jogos/efeitosDoDia.ts` (armazém por conta) | É a opção (a) recomendada: só recordação sem alternativas conta como revisão. Recordação livre = Termo, Tênis e Choseong (a pessoa escreve a palavra a partir da tradução); Memória, Caça-palavras, Blitz, Karuta, Koffer, Bão, Vitendawili, Shiritori e Taboo viram exercício                                   | Mesma flag; desligada, o `writesSrs` de cada jogo vale como antes                                   |
| "Mover" = baralhos pessoais do usuário                                                                           | Coluna `vocab_cards.baralho_pessoal` (PG 0091); ação `mover` de `POST /api/vocab/lote`; botão "Mover" na aba Palavras                                 | O baralho de um cartão é a origem dele (idioma, sessão, Anki, Trilha) e não se troca; o baralho pessoal é uma camada por cima, com nome livre de até 40 caracteres e teto de 50 por conta                                                                                                                        | Flag `estudo_palavras_v2` desligada (rota dá 404 e a UI some); a coluna é nula para quem nunca usou |
| Bandeira no cartão = sim                                                                                         | Coluna `vocab_cards.bandeira` (PG 0091); `PUT /api/vocab/:id/bandeira`; `BandeiraDoCartao` na folha da palavra                                        | Decisão do dono. Só marca: sete cores, sem efeito em agenda, fila ou jogo                                                                                                                                                                                                                                        | Flag `estudo_revisao_v2` desligada                                                                  |
| Perfil do Mapeador Anki na conta = sim                                                                           | Tabela `anki_perfis_de_mapeamento` (PG 0090); `GET/PUT/DELETE /api/anki/perfis`; `src/lib/anki/perfisNaConta.ts`                                      | Decisão do dono. Só hash da estrutura (16 hex) e nomes de papel: nenhum conteúdo de nota nem nome de baralho, então a retenção zero e o ECA Digital seguem valendo. O aparelho continua sendo a primeira fonte; a conta só complementa. Entra na exportação e sai com a exclusão da conta (`TABELAS_DO_TITULAR`) | Flag `anki_mapeador` desligada (rota 404; o cliente trata 404 como "sem perfis")                    |
| Balde do dia = fuso gravado da conta                                                                             | Já era assim em `agregados_diarios` (`agregadosRepo.fusoGravado`); no cliente, o limite diário dos jogos usa o dia local do aparelho (`diaDeHoje`)    | Mantém a mesma régua do contador de revisões do dia                                                                                                                                                                                                                                                              | n/a                                                                                                 |
| Abas de análise do Vocabulário ficam em Palavras                                                                 | Nenhuma mudança de código: nada foi movido                                                                                                            | Decisão do dono, já é o desenho atual da aba Palavras                                                                                                                                                                                                                                                            | n/a                                                                                                 |

## Migrações usadas (faixa reservada)

- PG 0089 `flag_jogos_do_aluno_v2` (semente da flag, desligada, sem regra de plano).
- PG 0090 `anki_perfis_de_mapeamento` (tabela nova, só EXPAND, com RLS e REVOKE como 0061 e 0067).
- PG 0091 `bandeira_e_baralho_pessoal` (duas colunas anuláveis em `vocab_cards`).
- SQLite 0119 `flag_jogos_do_aluno_v2`. SQLite 0120 e 0121 ficaram SEM USO de propósito: a cadeia SQLite está congelada para tabelas
  novas (nenhuma tabela nova nasce lá desde a 0090), como `familia_membros` e `medicao_de_uso_diaria`. Uma tabela e duas colunas só PG
  não têm par SQLite.

## Dicionário por idioma (6.1): licença e tamanho

Já existe e já é embarcado: `public/glosas/<idioma>-pt.json` traz `glosas` e `formas` (forma → lema), gerado por
`scripts/trilha/gerar.mjs` a partir do Wikidata Lexemes (**CC0**, sem exigência de atribuição) e, para o que falta, do Wikcionário em
português via Wiktextract/kaikki (**CC BY-SA 3.0**, exige atribuição; ver `docs/FONTES.md`). A faixa de frequência é o CEFR de
`public/trilha/<idioma>.json` (`niveis`). Medido em 29/11/2026:

| Idioma | Arquivo | Glosas | Formas → lema |
| ------ | ------- | -----: | ------------: |
| ar     | 92 KB   |  3.148 |           452 |
| de     | 843 KB  | 11.752 |        16.685 |
| es     | 1,03 MB |  8.434 |        25.633 |
| fr     | 1,15 MB | 10.047 |        32.385 |
| he     | 408 KB  |  3.106 |        12.472 |
| hi     | 29 KB   |  1.020 |             0 |
| it     | 953 KB  |  8.897 |        26.409 |
| ja     | 144 KB  |  2.226 |           415 |
| ko     | 54 KB   |  2.316 |             9 |
| nl     | 430 KB  |  7.119 |         4.841 |
| pl     | 270 KB  |  6.255 |         3.966 |
| ru     | 1,48 MB |  7.373 |        29.416 |
| sv     | 739 KB  |  7.138 |        18.897 |
| tr     | 120 KB  |  3.677 |           395 |
| zh     | 124 KB  |  4.392 |             7 |

Lacunas: o inglês NÃO tem pacote `en-pt` (o mapa forma → lema do inglês cai nas regras de `src/core/texto/lemas.ts`); hi, ko e zh têm
praticamente zero formas (sem flexão relevante ou sem cobertura no Wikidata); ar e tr têm cobertura baixa. Os pacotes são
carregados sob demanda, por idioma (não entram no bundle principal). Não foi gerado nada novo: rodar o gerador pede a rede (SPARQL
público) e o ganho seria só o inglês, que fica como próxima fatia.

## Tarefas que pedem APARELHO REAL ou GASTO de créditos de API

Nenhuma foi feita. As que a frente tocaria e dependem de [R]: conferência com o 4000EW no Mapeador (`motor-anki-mapeador` 4.2) e e2e com
`.apkg` sintético (4.3), que seguem abertas como já estavam.
