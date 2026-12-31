# Prontidão do lançamento

## Why

A auditoria de 31/12/2026, feita antes de abrir a venda, achou quatro defeitos: o crédito pré-pago do OpenRouter podia acabar sem aviso; `/planos` e a tela
Planos prometiam ao Grátis horas de nuvem que estão desligadas; a política de privacidade dizia que menores podem ver anúncios, e o código proíbe;
e Jogar mostrava "Nenhum jogo aqui" enquanto as palavras chegavam.

## What Changes

- O vigia de hora em hora ganha `credito_ia`: o limite que resta na chave do OpenRouter, com aviso abaixo de US$ 5 ou com a chave recusada.
- O 402 de um provedor numa chamada real vira o erro `ia_credito_esgotado` (e-mail e Sentry), no máximo um por hora.
- As horas de nuvem do Grátis só aparecem com a flag `nuvem_gratuita_alivio` (no site, na lista `SITE_FLAGS_DE_VENDA`).
- A política de privacidade passa a dizer o que o código faz: perfil protegido e pessoa sem conta não veem anúncio.
- Jogar diz que está carregando enquanto o catálogo não chega.

## Impact

Nenhum preço, cota, plano ou porta muda. A venda e os anúncios seguem fechados.
