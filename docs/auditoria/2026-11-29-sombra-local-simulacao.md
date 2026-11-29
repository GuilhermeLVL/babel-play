# Sombra local: simulação offline (resultado)

Changes `sombra-sem-web-speech` 1.2 e 5.1. Método e réguas: `2026-11-29-sombra-local-simulacao-reguas.md` (commitado antes). Script: `scripts/eval-fala/sombra-local-simulacao.ts`. TTS do macOS, 16 kHz, 150/180/210 palavras por minuto, ruído branco a 25/15/10 dB em rodízio; pipeline do app (VAD `analisarFala`, modelo com as opções do worker, `filtrarAlucinacao`). Máquina de desktop; os `ms` são decodificação por frase e NÃO valem para celular fraco ou Quest (3.4 [R]).

## Tabelas

| idioma | modelo         | n   | WER médio | WER mediana | WER p95 | nota média | semFala (VAD) | ms mediana | WER SNR25 | WER SNR15 | WER SNR10 |
| ------ | -------------- | --- | --------- | ----------- | ------- | ---------- | ------------- | ---------- | --------- | --------- | --------- |
| en     | moonshine-tiny | 100 | 12.1%     | 8.0%        | 40.0%   | 89         | 0             | 36         | 8.4%      | 9.9%      | 18.2%     |
| en     | moonshine-base | 100 | 14.3%     | 0.0%        | 71.4%   | 89         | 0             | 61         | 8.3%      | 15.7%     | 19.0%     |
| en     | whisper-base   | 100 | 11.6%     | 0.0%        | 40.0%   | 90         | 0             | 208        | 6.5%      | 9.3%      | 19.1%     |
| pt     | whisper-base   | 30  | 28.4%     | 11.8%       | 100.0%  | 78         | 0             | 228        | 4.9%      | 16.9%     | 71.2%     |
| es     | whisper-base   | 30  | 29.5%     | 25.0%       | 100.0%  | 75         | 0             | 242        | 14.6%     | 19.6%     | 59.2%     |
| fr     | whisper-base   | 30  | 16.3%     | 11.8%       | 57.1%   | 85         | 0             | 238        | 18.5%     | 9.1%      | 20.5%     |

| idioma | modelo         | trechos sem fala | alucinação do modelo cru | passaram no VAD | alucinação do pipeline (VAD + filtro) |
| ------ | -------------- | ---------------- | ------------------------ | --------------- | ------------------------------------- |
| en     | moonshine-tiny | 40               | 0 (0.0%)                 | 0               | 0 (0.0%)                              |
| en     | moonshine-base | 40               | 0 (0.0%)                 | 0               | 0 (0.0%)                              |
| en     | whisper-base   | 40               | 40 (100.0%)              | 0               | 0 (0.0%)                              |
| pt     | whisper-base   | 40               | 40 (100.0%)              | 0               | 0 (0.0%)                              |
| es     | whisper-base   | 40               | 40 (100.0%)              | 0               | 0 (0.0%)                              |
| fr     | whisper-base   | 40               | 0 (0.0%)                 | 0               | 0 (0.0%)                              |

## Leitura contra as réguas

- **Inglês passa.** WER médio de 12,1% (moonshine-tiny), 14,3% (moonshine-base) e 11,6% (whisper-base) em 100 frases; em TODAS as faixas de ruído (25, 15 e 10 dB) fica <= 20% (pior caso: 19,1%, whisper-base a 10 dB). A nota média (a mesma `scorePronunciation` do app) é 89 a 90, contra 100 da transcrição perfeita. Moonshine tiny e base seguem no desenho; o base não ganha do tiny em WER nesta amostra (14,3% contra 12,1%, mediana 0%): a diferença é ruído de amostra (a cauda de 71% do base é uma frase), e o tiny é 1,7x mais rápido (36 contra 61 ms de mediana). Nenhum modelo sai do desenho.
- **pt e es reprovam; fr reprova por pouco.** whisper-base: pt 28,4% e es 29,5% de WER médio (a 10 dB: 71% e 59%; a 25 dB ficam em 4,9% e 14,6%); fr 16,3% no geral, mas 20,5% a 10 dB, acima da régua em UMA faixa e com só 30 frases. Pela régua escrita antes ("só liga se passar em todas as faixas"), nenhum dos três liga: `IDIOMAS_DA_SOMBRA_LOCAL` continua só com `en`.
- **Alucinação.** O Whisper cru inventa texto em 100% dos 40 trechos de silêncio e ruído de sala (en, pt, es); o Moonshine em 0%. O VAD de energia barra todos os 40 antes do modelo (0 passaram), então o pipeline tem 0% (régua: <= 1%). Limite: com este ruído branco de sala o VAD nunca deixa passar nada, então a medição do pipeline é, na prática, a do VAD; ruído com estrutura (música, TV, conversa de fundo) não foi simulado e é onde o Whisper cru inventa. Por isso a guarda de duração mínima (400 ms de fala de verdade) entra para pt, es e fr em `ouvirFraseNoAparelho`.
- **Tamanho do aviso.** Achado lateral: `MB_DO_MOTOR_LOCAL['local-whisper-base']` dizia 117 MB (o tamanho do Whisper TINY); o Whisper base híbrido que o worker carrega tem 209 MB (`MODEL_DOWNLOAD_MB`). Corrigido junto, para o aviso de consentimento dizer a verdade (perfil protegido).

## O que ficou aberto

1.3 (Spearman contra o Web Speech, 20 gravações reais), 3.4 (Firefox e Quest) e a repetição de pt/es/fr com fala humana (o TTS do macOS em pt e es sofre com ruído branco forte; fala real pode ser melhor ou pior) são [R]/[D]. Repetir esta simulação com mais frases e outro TTS é barato: `npx tsx scripts/eval-fala/sombra-local-simulacao.ts`.
