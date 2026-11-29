> **Nota 29/11/2026 (bk/interprete):** o CÓDIGO está pronto atrás da flag `interprete_voz_por_falante` (nasce desligada; PG 0075, SQLite 0104).
> Ligar continua **dependendo de custo** (decisão do dono de 02/10/2026): vozes selecionáveis exigem Qwen3-TTS ou Chirp 3 HD, 20 a 30 vezes o
> Chatterbox. Decisões assumidas em `docs/backlog/decisoes-assumidas-2026-11-29.md` (seção `bk/interprete`). Pendências [R]/[D] ficam abertas.

## 1. Catálogo no servidor

- [x] 1.1 Registrar gênero e idioma por voz em `provedoresDeVoz.ts` (Qwen3-TTS, Chirp 3 HD), conferido na documentação de cada provedor; teste de contrato que falha se uma voz sem gênero for exposta **Nota 29/11 (bk/interprete):** gênero por voz em `server/ai/catalogoDeVozes.ts` (Qwen3-TTS e Chirp 3 HD pela tabela; Kokoro pelo prefixo do id). O MAI-Voice fica FORA do catálogo até o gênero de cada voz ser conferido. Contrato em `tests/catalogo-de-vozes.test.ts`.
- [x] 1.2 Criar `GET /api/ai/vozes?idioma=` e validar `voz` contra o catálogo em `ttsProxy.ts`, mantendo `CAMPOS_DE_CLONAGEM`; testes **Nota 29/11 (bk/interprete):** `GET /api/ai/vozes?idioma=` (`server/ai/rotaDeVozes.ts`): flag (404), Zod estrito (400), plano pela voz natural (sem ela, 200 com lista vazia), `private, max-age=300`; consumidor `src/data/rotas/vozes.ts`; caracterização em `tests/caracterizacao/ia.test.ts`. O `ttsProxy` continua com o comportamento de sempre para `voz` fora da lista (cai na padrão do modelo, sem erro); clonagem segue barrada por `CAMPOS_DE_CLONAGEM`.
- [ ] 1.3 Aceitar `voz` em `functions/quest/tts.js` onde o motor aceita; teste **Nota 29/11 (bk/interprete):** NÃO feito: `functions/quest/tts.js` usa o Aura-2 do Workers AI, sem catálogo de vozes por gênero, e o site estático não tem a rota. Reabrir quando o motor do site oferecer vozes selecionáveis.

## 2. Cliente: catálogo e escolha

- [x] 2.1 Criar `src/lib/voz/catalogoDeVozes.ts` (nuvem + aparelho, gênero desconhecido no aparelho salvo tabela curta), com teste **Nota 29/11 (bk/interprete):** o catálogo do aparelho já existia em `src/lib/voz/catalogoDeVozes.ts` (seletor); o da NUVEM por idioma fica em `src/lib/voz/vozesDoInterprete.ts` (cache por idioma, falha vira lista vazia). Voz do aparelho segue com gênero desconhecido (sem tabela nova).
- [x] 2.2 Fazer `pickVoice` em `lib/tts.ts` aceitar uma voz pedida; `vozDaNuvem.ts` enviar `voz` **Nota 29/11 (bk/interprete):** `SpeakOptions.vozDaNuvem` e `ItemDeFala.voz` levam o id até `vozDaNuvem.ts`, que o manda em `voz`; a chave do áudio guardado na memória inclui a voz. O `pickVoice` do aparelho NÃO muda: a voz por falante é da nuvem.
- [x] 2.3 Folha de voz (lista, prévia, velocidade) e chip "Voz" na faixa do meio de `ModoInterprete.tsx`; guardar em `babel.interprete.vozes` com `try/catch` **Nota 29/11 (bk/interprete):** a escolha mora na folha das vozes que já existia (`FolhaDasVozes` > `VozDoFalante`): lista por pessoa, "Parecida com quem fala (automática)", "A voz de sempre" e "Sempre a mesma voz". Prévia, velocidade e persistência por idioma NÃO entraram (decisão assumida: escolha vale na sessão; guardar na conta fica para depois do custo). Sem e2e: a flag nasce desligada.

## 3. Estimativa e fixação por falante

- [x] 3.1 Criar `src/lib/voz/generoDoFalante.ts` (F0 por YIN, mediana de ≥ 1,5 s, três faixas, confiança), puro, com teste usando sinais sintéticos de 110 Hz, 220 Hz e 170 Hz **Nota 29/11 (bk/interprete):** `src/core/voz/generoDoFalante.ts` (YIN, mediana de >= 1,5 s com voz, 155/185 Hz, reduz para 16 kHz). Teste com 110, 170 e 220 Hz em `tests/voz-por-falante.test.ts`.
- [x] 3.2 Criar `src/lib/voz/vozPorFalante.ts` (casar com o catálogo, fixar por lado, indeterminado tenta até 3 vezes, override manual), com teste **Nota 29/11 (bk/interprete):** `src/core/voz/vozPorFalante.ts` (casar por gênero, fixa por falante, indeterminado tenta até 3 vezes, manual vence). A voz é de QUEM fala (dono do lado), não da metade da tela.
- [x] 3.3 Ligar no `controleDoInterprete.ts` e no pipeline: entregar o PCM da fala ao estimador sem gravar; "Sempre a mesma voz" desliga **Nota 29/11 (bk/interprete):** ligado em `controleDoInterprete` (`vozDoFalante`, `medidorDeFalante`) e na `pipelineDeFala` (o PCM é entregue só enquanto o lado precisa e some depois da chamada). Só o caminho VAD + Whisper tem PCM: com a Web Speech do navegador não há estimativa e a voz de sempre lê.
- [x] 3.4 Rótulos "voz aproximada" e "voz escolhida" na faixa do meio e aviso "sem voz parecida neste idioma" **Nota 29/11 (bk/interprete):** rótulos "Voz aproximada", "Voz escolhida" e "Não há voz parecida neste idioma" na folha das vozes; textos em en/es/ar. Nenhum texto afirma o gênero da pessoa.

## 4. Medir e verificar

- [ ] 4.1 Avaliar o F0 num conjunto de falas de teste (FLEURS, vozes masculinas e femininas): acerto, % indeterminado; decidir se o classificador ONNX entra **Nota 29/11 (bk/interprete):** NÃO feito: precisa baixar o FLEURS e medir (trabalho do dono/laboratório). Os limiares 155/185 Hz vêm do design e estão cobertos só por sinais sintéticos; medir antes de ligar.
- [ ] 4.2 Typecheck e testes dos arquivos tocados; ampliar `tests/e2e/modo-interprete.e2e.ts` (escolher voz, voz fixa) **Nota 29/11 (bk/interprete):** typecheck, lint e testes das áreas feitos. E2E ampliado NÃO feito: com a flag desligada por padrão o e2e atual (`modo-interprete`) passou sem mudança.
- [ ] 4.3 Conferir com fala real de voz grave e aguda, fone e alto-falante **Nota 29/11 (bk/interprete):** **[R]** NÃO feito: precisa de fala real, fone e alto-falante.
