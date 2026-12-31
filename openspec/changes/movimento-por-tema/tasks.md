# Tarefas

## 1. O jeito de cada tema

- [x] 1.1 Tabela pura e testada: `src/core/sinal/jeitoDoTema.ts` (`tests/jeito-do-tema.test.ts`)
- [x] 1.2 Partículas: cinco viagens e cinco grãos novos em `src/lib/sinal/palco/motor.js`
- [x] 1.3 Troca de tela (`src/lib/movimento/entradaDaTela.ts`) e marca do menu (`marcaDoMenu.ts`, `viagemDaMarca.ts`), carregadas depois da primeira pintura (`jeitoNaTroca.ts`)
- [x] 1.4 Acerto e erro (`src/lib/polimento/resposta.ts`) e carta da revisão (`rodadaSinal.ts`)
- [x] 1.5 Narração (`src/lib/leitor/destaqueDaVoz.ts`) e página do livro (`viradaDaPagina.ts`)

## 2. Monte o seu

- [x] 2.1 Menu e prévias: `MonteOSeu.tsx`, `PreviaDoJeito.tsx`; e2e `tests/e2e/monte-o-seu.e2e.ts`
- [x] 2.2 Guardar, voltar ao do tema e migrar a "Matéria do som": `src/lib/sinal/gosto.ts`
- [x] 2.3 Textos em inglês, espanhol e árabe

## 3. Em aberto

- [ ] 3.1 **[R]** Ver os temas num celular e num computador com placa de vídeo (aqui só houve WebGL por software).
      Verificar: trocar de tela, revisar dez cartas e virar dez páginas em Água, Jardim e Fliperama, sem engasgo.
- [ ] 3.2 Leitura ativa (`TextoComPalavras.tsx`) segue com o marca-texto em todo tema.
- [ ] 3.3 WebKit: rodar `playwright.webkit.config.ts` antes de mergear (a página usa View Transitions onde existe).
