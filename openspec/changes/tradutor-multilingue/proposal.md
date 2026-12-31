# Tradutor multilíngue no aparelho, regras de fala por idioma e frases prontas

## Why

Para falar outro idioma, a pessoa precisa de uma tradução boa, rápida e sem custo. Hoje cada direção baixa um modelo de ~113 MB e os pares sem inglês passam
por ele no meio. As regras que limpam a fala só existiam em português, presas no código.

## What Changes

- Um modelo só (versorMT-EU10, 73 MB) traduz do português para es, fr, de, it e de en, es, fr, de, it para o português, direto. Flag `tradutor_multilingue`,
  desligada. O pt→en segue no Bergamot, e o inglês com es, fr, de, it, no opus-mt: ali o modelo novo não ganhou.
- As regras de fala viram dados por idioma (`src/core/legendas/fala/`), com português, espanhol e inglês.
- 39 situações do dia a dia com a frase já escrita, natural e formal, em seis idiomas, sem modelo e sem rede.

## Impact

Só o navegador. Nenhuma rota, cota ou custo de nuvem. Medição e limites: `docs/auditoria/2026-12-30-tradutor-multilingue.md`.
