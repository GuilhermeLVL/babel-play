# Leitura em voz alta com Moonshine: simulação offline (método escrito ANTES de medir)

Change `leitura-ativa-com-moonshine`, tarefa 1.2. Data: 29/11/2026. Commitado antes de qualquer resultado. Os limites são os de `2026-11-25-leitura-voz-local-reguas.md`, sem mudança: sensibilidade >= 90%, falso positivo <= 5%, atraso p95 <= 1,5 s no desktop (2,5 s no fraco), alucinação <= 1% (esta vem da simulação da sombra, mesmo pipeline e mesmos modelos: `2026-11-29-sombra-local-simulacao.md`).

## Método (sem custo: TTS do macOS e modelos locais)

- 5 textos de `src/data/leitura/textos.json` (índices 0, 2, 5, 8 e 11), voz Samantha a 160 palavras por minuto, ruído branco a 25 dB, uma pausa de 0,6 s entre frases.
- O trecho é a frase. A cada cadência (0,5, 0,7 e 1,0 s de áudio) o trecho inteiro até agora é decodificado no Moonshine q8 (tiny e base) SE o worker estiver ocioso (a decodificação ocupa tempo de parede; parcial que cai com o worker ocupado é descartado, como `transcribeIfIdle`); ao fim da frase, a decodificação final. Quarta coluna: "por pausa", só o final (modo `soPorPausa`).
- Cada texto vira parcial para o `aplicarParcial` do alinhador real. Condições: texto inteiro e texto pulando UMA palavra de conteúdo (>= 4 letras, que não reaparece nas 7 palavras seguintes), duas palavras diferentes por texto.
- Sensibilidade = palavras marcadas `lida` / palavras faladas, no texto inteiro. Falso positivo = a palavra pulada ficou marcada `lida`. Atraso = instante do fim da decodificação que marcou a palavra, menos o fim da palavra falada (estimado pela duração do prefixo sintetizado), em segundos; para o final de trecho, conta a pausa de 0,4 s que fecha o trecho.
- "Perdeu-se": proxy = palavras marcadas `pulada` no texto inteiro (o que a tela diria como "O Frasy não ouviu bem"), média por texto.

## Limites

O tempo de decodificação é o deste Mac (CPU de desktop, sem carga de página): ele é um piso para o desktop e NÃO vale para o aparelho fraco, onde só a rodada [R] 4.2/4.3 decide. TTS americano não tem sotaque brasileiro (4.2 [D]).
