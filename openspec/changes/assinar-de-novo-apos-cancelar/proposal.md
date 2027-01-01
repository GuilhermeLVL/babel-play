# Quem cancelou o mensal pode assinar de novo pela tela

## Why

O servidor aceita a nova assinatura de quem cancelou, mas o checkout barrava com "Você já tem uma assinatura" até o período acabar, e o
"Reativar" só levava ao suporte. Achado na prova real do dono, em 31/12/2026.

## What Changes

- Mensal cancelado: o checkout abre e avisa que a cobrança é hoje e o mês novo começa já. "Reativar" leva a ele.
- Anual e 12x cancelados, e assinatura ativa: seguem barrados, para não cobrar duas vezes.

## Impact

`src/lib/assinatura.ts`, `Planos.tsx`, `planos/Checkout.tsx`, catálogos de i18n. Nada muda no servidor.
