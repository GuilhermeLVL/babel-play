## 1. Base

- [x] 1.1 Contrato do pacote e conferência (`src/core/historia/tipos.ts`, `conferir.ts`)
- [x] 1.2 Motor, bonecos e cenas trazidos do protótipo, com encerramento limpo (`src/lib/historia/motor/`)
- [x] 1.3 Flag `livro_em_historia` (PG 0079, SQLite 0108), painel do admin e `docs/flags.md`

## 2. A história

- [x] 2.1 Palco, narrador e tocador (`src/lib/historia/`)
- [x] 2.2 Tela: episódios, leitura, interações opcionais, jogo e fim (`src/components/views/livros/historia/`)
- [x] 2.3 Palavra tocada mostra a tradução e entra nos cartões
- [x] 2.4 Progresso por conta neste aparelho; voz e tradução por aparelho
- [x] 2.5 Tema claro e escuro, celular, teclado, menos movimento e aparelho sem WebGL 2
- [x] 2.6 Capítulo 2 inteiro (5 episódios e resumo) e a troca de capítulo no menu e no fim

- [x] 2.7 Capítulos 3 a 12: o livro inteiro, com 90 cenas animadas, e o menu com os doze capítulos
- [x] 2.8 Aparelho sem WebGL 2 vê a mesma cena em imagem parada
- [x] 2.9 A cena cabe inteira acima da lista de episódios, do jogo e do fim, seja a folha alta ou baixa (26/12/2026)

## 3. Prova

- [x] 3.1 Testes do pacote, do jogo, do relógio, do tocador e da flag
- [x] 3.2 E2E do percurso inteiro
- [x] 3.2b Todo número das 108 cenas conferido (`tests/historia-cenas.test.ts`) e as 108 olhadas uma a uma no navegador
- [ ] 3.3 Conferir num celular de verdade e no Safari
- [ ] 3.4 O dono ouvir a narração do capítulo inteiro
- [ ] 3.5 Ligar a flag no staging e depois na produção (ato do dono)
