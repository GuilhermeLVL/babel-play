> **A história em bolinhas coloridas:** o capítulo 1 de Alice deixa de ser desenhado numa tinta só e passa a ser pintado por dezenas de
> milhares de bolinhas, cada uma com cor, tamanho, volume e movimento próprios, de dia e de noite. Pedido do dono de 28 e 29/12/2026,
> validado antes no protótipo "Alice em bolinhas".

## Why

O modo Ver funcionava, mas o desenho parecia só um traço. O dono testou uma versão pintada, gostou da vida e recusou o estilo: "fogem da
proposta do nosso app, que é a ideia das bolinhas". A versão em bolinhas com a mesma qualidade foi aprovada, com um pedido: alternar
bolinha fina e grande, dia e noite.

## What Changes

- Palco novo (`src/lib/historia/palcoEmBolinhas.ts`) com o mesmo contrato do atual; telas, voz, jogos e progresso não mudam.
- O capítulo que tem `bolinhas: true` no pacote usa o palco novo. Os outros seguem no de uma tinta. Se o novo não abrir, entra o antigo.
- Cada trecho pode dizer `luz` (`dia`, `noite`) e `bola` (`fina`, `grande`). O texto e os botões acompanham o papel da cena.
- `public/historias/alice-1/pontos/`: 10 cenas e 66 desenhos em dois tamanhos (cerca de 7 MB no total; cada cena desce quando é usada).
- A fábrica dos arquivos em `scripts/historia/`.

Fora daqui: os capítulos 2 a 12.

## Impact

- Cliente e arquivos estáticos. Nenhuma rota, cota, IA nem dado novo.
- Sai com a flag `livro_em_historia`, que já existe. Reverter só o desenho: tirar `bolinhas` do `pacote.json`.
- Celular usa a bolinha grande (menos da metade delas); aparelho que não acompanha baixa a nitidez e depois troca para a grande.
