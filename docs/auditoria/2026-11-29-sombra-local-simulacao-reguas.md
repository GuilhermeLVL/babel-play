# Sombra local e leitura por voz: simulação offline (réguas e método escritos ANTES de medir)

Changes `sombra-sem-web-speech` (1.2 e 5.1) e `leitura-ativa-com-moonshine` (1.2). Data: 29/11/2026. Commitado antes de qualquer resultado. As réguas de limite são as já escritas em `2026-11-25-sombra-local-reguas.md` e `2026-11-25-leitura-voz-local-reguas.md`; este arquivo só fixa o método da simulação e estende as MESMAS réguas aos idiomas pt, es e fr (5.1), sem afrouxá-las.

## Método (sem custo: TTS do macOS e modelos locais; nenhuma API de IA paga)

- Voz: `say` do macOS (en: Samantha e Daniel; pt-BR: Luciana; es: Paulina; fr: Thomas), 16 kHz mono, ritmos 150, 180 e 210 palavras por minuto, ruído branco em SNR de 25, 15 e 10 dB (rodízio por frase).
- Pipeline fiel ao app: `analisarFala` (VAD de energia, `src/core/fala/pcm.ts`) apara a frase, o modelo decodifica com as opções do `whisperWorker.ts` (Moonshine q8; Whisper base híbrido fp32/q4, `language` informado, `no_repeat_ngram_size` 3) e `filtrarAlucinacao` limpa o texto.
- Modelos: moonshine-tiny, moonshine-base e whisper-base em en; whisper-base em pt, es e fr (Moonshine não transcreve esses idiomas).
- Corpus: en = 100 frases de `src/data/leitura/textos.json`; pt, es e fr = 30 frases curtas escritas para a simulação (A2/B1), no próprio script.
- Silêncio e ruído: 40 trechos de 0,8 a 3 s (silêncio digital e ruído de sala RMS 0,0005 a 0,005) por modelo; mede-se a alucinação do MODELO cru (sem VAD) e a do pipeline (com VAD e filtro).
- "Nota": `scorePronunciation(frase, transcrição).fluency`, a mesma do app; comparada com a nota da transcrição perfeita (100).

## Réguas aplicadas (idênticas às de 25/11)

| Régua                                                                  | Limite |
| ---------------------------------------------------------------------- | ------ |
| WER (frase lida, ruído e ritmo)                                        | <= 20% |
| Alucinação do pipeline em silêncio e ruído de sala                     | <= 1%  |
| Idioma só liga se passar as duas, em TODAS as faixas de SNR reportadas | sim    |

## O que a simulação NÃO prova

TTS não tem sotaque, hesitação nem respiração; WER de TTS é piso otimista. Spearman contra o Web Speech (1.3), tempo no Quest e Firefox (3.4) e sotaque brasileiro em inglês seguem [R]/[D].
