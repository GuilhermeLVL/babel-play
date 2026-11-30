> **Nota 29/11/2026 (bk/interprete):** o CÓDIGO que não depende de chave está pronto atrás da flag `interprete_ao_vivo` (nasce desligada; PG 0076,
> SQLite 0105): interface `ProvedorAoVivo`, provedor de ENSAIO (grátis, sem rede), duas sessões por sentido, queda para a cascata e medidor, com a
> bancada em modo ensaio (`scripts/eval-fala/bancada/ao-vivo.mjs`, `docs/auditoria/eval/ao-vivo-ensaio.md`). **Ligar depende de custo e do spike**
> (decisão do dono de 02/10/2026; referência US$ 0,12 por hora). Nenhuma chave foi lida e nenhuma chamada paga foi feita.

## 1. Spike de medição (sem código de produto)

- [ ] 1.1 Confirmar com o dono a chave e os termos do provedor do nível "Ao vivo" e o limite de custo por hora **Nota 29/11 (bk/interprete):** **[D]** continua com o dono: chave, termos e limite de custo por hora. Nada foi assumido além de "sem provedor real".
- [x] 1.2 Criar `scripts/eval-fala/bancada/ao-vivo.mjs`: mesmo áudio (FLEURS e conversa curta) na cascata e no provedor; medir End Offset, LAAL e custo por hora **Nota 29/11 (bk/interprete):** bancada pronta em modo ENSAIO grátis (relógio virtual, sem rede, sem chave). `--real` recusa e diz por quê. O modo real depende da 1.1.
- [ ] 1.3 Pontuar a qualidade com COMET e contar erros de voz e de gênero em uma amostra ouvida, nos pares pt↔en, pt↔es, pt↔zh, en↔zh **Nota 29/11 (bk/interprete):** NÃO feito: COMET e a amostra ouvida de erros de voz e gênero só fazem sentido com o provedor real.
- [ ] 1.4 Avaliar Hibiki-Zero e Seamless só onde cobrem os pares; registrar o que não cobre **Nota 29/11 (bk/interprete):** NÃO feito: Hibiki-Zero e Seamless exigem rodar os modelos (GPU ou API paga).
- [ ] 1.5 Escrever `docs/auditoria/eval/ao-vivo.md` com IC 95% pareado e a decisão do portão **Nota 29/11 (bk/interprete):** só o ensaio: `docs/auditoria/eval/ao-vivo-ensaio.md` (números do ROTEIRO, não valem para o portão). `ao-vivo.md` com IC 95% e a decisão do portão fica aberto.

## 2. Produto (só se o portão passar)

- [x] 2.1 Interface `ProvedorAoVivo` e `server/ai/aoVivo.ts` (WebSocket para o provedor, autenticação, contagem de minutos, teto), com testes de contrato **Nota 29/11 (bk/interprete):** interface `ProvedorAoVivo` em `src/core/aoVivo/provedorAoVivo.ts` e provedor de ensaio com teste de contrato. `server/ai/aoVivo.ts` (WebSocket com o provedor, autenticação, contagem) NÃO foi criado: sem provedor e sem chave não há o que conectar, e o portão ainda não passou.
- [ ] 2.2 Entitlement e tetos em `core/planos.ts` (horas inclusas e pacote por Pix); testes da matriz **Nota 29/11 (bk/interprete):** NÃO feito: entitlement, horas inclusas e pacote por Pix são decisão de preço/custo do dono, e dinheiro e cota não se mexem sem ela. O medidor já recebe o teto como parâmetro (`criarMedidorAoVivo({ tetoMin })`).
- [ ] 2.3 Fonte "fala→fala" em `controleDoInterprete.ts` com duas sessões por sentido, `echoTargetLanguage: false` e transcrição ligada **Nota 29/11 (bk/interprete):** o orquestrador das duas sessões (`abrirInterpreteAoVivo`, `configsDasSessoes`: `echoTargetLanguage: false`, transcrição ligada, modelo fixado) está pronto e testado; a fonte "fala→fala" em `controleDoInterprete` NÃO foi ligada (precisa do provedor real e de áudio real).
- [ ] 2.4 Escolha do nível em `ModoInterprete.tsx` (No aparelho, Precisão, Ao vivo), cadeado no Grátis, limites declarados e "Usar Precisão" **Nota 29/11 (bk/interprete):** NÃO feito: a escolha do nível na tela e o cadeado do Grátis dependem do entitlement (2.2).
- [x] 2.5 Queda automática para a cascata (rede, crédito, cobertura, latência em três falas) com aviso único **Nota 29/11 (bk/interprete):** queda UMA vez, com motivo (cobertura, rede, crédito, teto, latência em três falas seguidas); o aviso na tela fica para a 2.4.
- [x] 2.6 Medidor de minutos e custo (reaproveita o da Fase 2) e chave `babel.interprete.aoVivo` **Nota 29/11 (bk/interprete):** `criarMedidorAoVivo` (minutos, custo, teto, restantes). A chave `babel.interprete.aoVivo` virou a flag `interprete_ao_vivo` (servidor, desligada). Não reaproveita o medidor da Fase 2: não há ligação com a carteira ainda.

## 3. Verificação

- [x] 3.1 Typecheck e testes dos arquivos tocados; e2e com provedor simulado (queda para a cascata, teto) **Nota 29/11 (bk/interprete):** typecheck, lint e testes (`tests/interprete-ao-vivo.test.ts`: contrato, queda, teto). E2E com provedor simulado NÃO feito: sem tela de nível, não há o que clicar.
- [ ] 3.2 Conferir com fala real e anotar atraso medido; liberar primeiro só para o dono **Nota 29/11 (bk/interprete):** **[R]** NÃO feito: fala real e atraso medido dependem do provedor real.
