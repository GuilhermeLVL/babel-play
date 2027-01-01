# Tarefas

- [x] 1. `credito_ia` no vigia e `ia_credito_esgotado` na chamada real, com teste (`tests/credito-de-ia.test.ts`).
- [x] 2. A nuvem do Grátis atrás da flag, na tela e no site, com teste.
- [x] 3. Política de privacidade igual ao código (menores sem anúncio).
- [x] 4. Jogar sem "Nenhum jogo aqui" durante o carregamento.
- [ ] 5. **[D]** Carregar o crédito do OpenRouter e pôr na chave do Frasy um limite igual ou menor que ele. Em 31/12/2026 a conta tinha menos saldo que o
     limite da chave, e o saldo é dividido com outra chave: assim o vigia fica verde com a conta no fim. Ligar também o aviso de saldo baixo do
     próprio OpenRouter (Settings → Notifications).
- [x] 6. Fechar o leitor durante a carga não lança mais erro (Sentry FRASY-3 e FRASY-4); o aviso do ResizeObserver (FRASY-2) deixa de ser reportado como erro.
