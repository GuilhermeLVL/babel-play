> **O livro em história animada:** o capítulo inteiro contado em episódios de poucos minutos, com partículas que formam cada cena no ritmo
> da voz e um jogo curto no fim. Pedido do dono de 24/12/2026, validado antes no protótipo "Frasy Sinal". É a primeira peça do
> protótipo a entrar no app (`docs/planejamento/2026-12-24-frasy-sinal-no-app.md`).

## Why

Ler um capítulo em inglês do começo ao fim cansa quem está no A2/B1. O protótipo mostrou que dividir o capítulo em episódios de 3 minutos,
com imagem, voz e tradução na mesma tela, segura a atenção sem cortar o texto. A versão curta continua como opção ("resumo animado").

## What Changes

- Botão **Ver a história** na página do livro que tem história, atrás da flag `livro_em_historia` (nasce desligada, sem regra de plano).
- Tela cheia com: escolha de episódio, leitura com voz, cinco rodadas de jogo e o fim com as palavras para guardar nos cartões.
- Motor de partículas em `src/lib/historia/motor/`, baixado só quando a pessoa abre a história.
- Conteúdo estático em `public/historias/alice-1/` (5,4 MB: texto, tempos, imagens e um MP3 por trecho; cada um desce quando é usado).

Fora daqui: outros capítulos e livros, voz americana, outros idiomas de tradução, modo VR e o redesenho das outras telas.

## Impact

- Cliente e arquivos estáticos. Nenhuma rota, cota, IA nem dado novo no servidor.
- `ficharCartao` ganha `aoRepetida` e `bulkAddCards` passa adiante as `repetidas` que o servidor já devolvia.
- Menores: sem moeda, sem tempo correndo, sem punição; o progresso fica só no aparelho e na conta de quem viu.
- Reverter: desligar a flag.
