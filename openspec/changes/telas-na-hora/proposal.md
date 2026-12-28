# Telas na hora

## Why

O dono apontou em 28/12/2026 que "Entrar" e "Criar conta" pareciam quebrados e que várias telas demoram. Medido em produção, com a
conta dele:

- todo carregamento com conta parava 4 s em "Carregando…": o App armava duas vezes a espera da proteção de menor, e a segunda
  largava quem esperava pela primeira até o teto;
- cada visita a uma tela repetia os mesmos pedidos (12 no Jogar), e a cascata de entrada levava mais 0,7 s;
- com 2.700 palavras, o Jogar calculava 0,6 s com a tela travada, contando palavras a cada comparação de uma ordenação;
- quem já estava conectado clicava em "Entrar" no site e caía no Início sem explicação.

## What Changes

- Armar a proteção de novo antes da resposta mantém a mesma espera.
- `src/data/memoriaDeLeituras.ts`: a mesma leitura em até 90 s, sem escrita no meio, responde da memória; vencida, revalida com ETag.
- O ponteiro sobre um nome do menu adianta o código e os dados da tela; no computador, o código das telas do menu desce no ocioso.
- No Sinal a tela entra inteira em cerca de 0,2 s, sem cascata.
- "Entrar" no cabeçalho do app para quem está sem conta; "Abrir o Frasy" no site para quem já está conectado, e um aviso no app.

## Impact

- Specs: `desempenho-do-sinal`
- Código: `protecaoDoMenor.ts`, `funil.ts`, `memoriaDeLeituras.ts`, `telas.ts`, `CabecalhoSimples.tsx`, `escuta.ts`, `entrarNaUrl.ts`,
  `public/site/conta.js`
