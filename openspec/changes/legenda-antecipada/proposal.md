# Legenda antecipada

## Why

A legenda já saía bem, mas a pessoa sentia a espera: o texto só aparecia depois do silêncio que fecha a fala, e durante ela crescia a cada 2 s.

## What Changes

- Flag `legenda_antecipada`, desligada: o texto do fim da fala e a tradução no aparelho vão à tela quando o decode acaba; o final confirma.
- O texto durante a fala cresce no ritmo que o decode medido permite.
- A fala que passa do tempo é cortada na próxima respiração, e não no meio da frase.
- Com a nuvem em pausa ou indisponível, a captura usa as regras do aparelho. Com a aba escondida, o texto continua andando.

## Impact

Só o navegador. Nenhum pedido a mais à nuvem, nenhuma cota ou rota. Medição e limites: `docs/auditoria/2026-12-31-legenda-antecipada.md`.
