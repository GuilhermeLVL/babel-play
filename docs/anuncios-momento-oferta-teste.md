# Anúncios: momento × oferta × teste

Tabela da tarefa 1.4 de `openspec/changes/anuncios-no-gratis-fechamento` (reaproveitada pela fase 2 de `economia-de-uso`). Regras: ver
`src/core/anuncios/politicaDeAnuncio.ts` e `docs/backlog/decisoes-assumidas-2026-11-29.md`. Tudo atrás da flag `anuncios` (desligada).
Cada linha tem pelo menos um teste em `tests/anuncios-pausas-e-momentos.test.tsx` (a política, linha a linha), salvo onde outro é citado.

## Quando o anúncio COMUM pode aparecer

| Momento (pausa natural)             | Oferta                         | Espaço                                              | Teste                                                                                  |
| ----------------------------------- | ------------------------------ | --------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Fim de rodada de jogo               | Bloco nativo abaixo dos botões | `fim-bloco` (`pausa="fim_de_rodada"`)               | `fim de rodada (bloco nativo): pode`                                                   |
| Entre duas rodadas                  | Intersticial, 1 a cada 10 min  | `intersticial` (`useIntersticial`)                  | `fim de rodada (intersticial entre rodadas): pode`; `tests/anuncios-encaixes.test.tsx` |
| Fim da revisão ("Sessão concluída") | Bloco nativo no fim da tela    | `fim-bloco` (`pausa="fim_da_revisao"`, `Study.tsx`) | `fim da revisão: pode`                                                                 |
| Volta ao Início                     | Cartão nativo no fim do Início | `inicio-nativo` (`pausa="volta_ao_inicio"`)         | `volta ao Início: pode`; `a primeira abertura do Início não é "volta"`                 |

## Quando NUNCA aparece (comum e premiado)

| Momento                               | Motivo                              | Teste                                                    |
| ------------------------------------- | ----------------------------------- | -------------------------------------------------------- |
| Legenda ao vivo                       | `captura_ativa`                     | `durante a legenda (captura ativa)`                      |
| Intérprete                            | `interprete_aberto`                 | `durante o intérprete`                                   |
| Rodada em andamento                   | `rodada_em_andamento`               | `no meio de uma rodada`                                  |
| Revisão em andamento                  | `revisao_em_andamento`              | `no meio da revisão`; marca em `useRevisaoEmCurso`       |
| Menor, idade não conferida, sem conta | `perfil_protegido`                  | `perfil protegido` (e `tests/politicaDeAnuncio.test.ts`) |
| Assinante e teste do plano pago       | `sem_anuncios_no_plano`, `em_teste` | linhas de mesmo nome                                     |
| 3 primeiros dias da conta             | `conta_nova`                        | `nos 3 primeiros dias da conta`                          |
| Sem consentimento de anúncios         | `sem_consentimento`                 | `sem consentimento`                                      |

## Limites do comum

| Regra                                                                 | Motivo                   | Teste                                                        |
| --------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------ |
| Fora de pausa natural (Estatísticas, Biblioteca, Loja, Jogar, âncora) | `fora_de_pausa`          | `sem pausa nenhuma`, `pausa que não existe`, `pausa ausente` |
| 10 min entre dois comuns                                              | `intervalo_entre_comuns` | `o intervalo entre comuns é de 10 min`                       |
| 2 comuns por dia local                                                | `teto_de_comuns`         | `até 2 comuns por dia`                                       |

## Premiado opcional `minutos-20` (+20 min de Ao vivo, 3 por dia)

| Momento                                                               | Oferta                                                                        | Teste                                                                                                                                    |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Painel do modo leve (depois do teto de 180 min, com a captura parada) | "Se quiser, veja um anúncio e ganhe mais 20 min de Ao vivo hoje. É opcional." | `tests/oferta-de-minutos-premiados.test.tsx`                                                                                             |
| Início do Grátis                                                      | Mesma oferta, antes do cartão nativo                                          | idem, e `tests/anuncios-encaixes.test.tsx` (demonstração)                                                                                |
| Qualquer momento sem tela ocupada                                     | Sem pausa e sem intervalo, por ser escolha                                    | `o premiado minutos-20 de um adulto pode sem pausa e sem intervalo`                                                                      |
| Recompensa no servidor, dia do fuso gravado, 3 por dia                | +20 min, `premiadoMin` no saldo                                               | `tests/integration/anuncios-premiado.test.ts`, `tests/integration/ganhos-de-minutos.test.ts`, `o minuto do premiado soma ao teto do dia` |

Copy: convite curto e opcional, sem contagem regressiva, sem preço e sem pressão; o perfil protegido nunca o vê (skill `copy-br-etica`).
