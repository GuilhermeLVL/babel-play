> **Oito temas novos, feitos só de bolinhas.** Pedido do dono (29/12/2026) depois de ver o "Laboratório de movimento": mais temas, cada um com grão,
> cenário e jeito próprios.

## Why

Os temas do Sinal ganharam jeito próprio de se mexer (`movimento-por-tema`), mas os cenários ainda eram desenho a traço. O dono pediu que tudo
seguisse a proposta do app: bolinhas.

## What Changes

- Entram Cordel, Giz, Neve, Areia, Vinil, Vaga-lume, Origami e Cinema, de graça e no claro e no escuro.
- Cada um traz um cenário só de bolinhas (`src/lib/sinal/cenarioEmBolinhas.ts`) e um grão novo no palco, que também aparece em "Monte o seu".
- A folha de cores deles (`src/styles/temas-v3.css`) só é baixada por quem usa um deles ou abre a tela Estilo (`src/lib/fontesDosTemas.ts`).
- `THEME_OPTIONS`, a lista de temas de uma tela que não existe mais, sai: quem oferece tema é o catálogo.

## Impact

- Só desenho. Sem dependência, rota ou banco. O JS inicial cai de 244,5 para 243,9 KB (gzip).
- Quem abre o app com um desses temas espera a folha dele por até 1,5 s antes da primeira pintura, em vez de ver as cores da casa piscarem.
