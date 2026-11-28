# Economia de uso: como a candidata H foi escolhida (28/11/2026)

Registro do processo de decisão que gerou a change `openspec/changes/economia-de-uso/`. O dono delegou a escolha do modelo de
planos e economia; esta pasta guarda o que é preciso para conferir a escolha depois.

| Arquivo      | O que é                                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `regua.md`   | A régua (portões G1 a G3 e pesos), escrita ANTES das candidatas e não alterada depois.                                      |
| `ranking.md` | O resultado: notas por critério, números do simulador, o que a híbrida H pegou de cada candidata e as ressalvas dos juízes. |
| `H.json`     | A candidata vencedora, no formato que o simulador lê. Cópia de trabalho em `scripts/economia/candidatas/H.json`.            |
| `final.json` | Os números de H para a página de planos e para o relatório (planos, grátis, créditos, cenários, robustez, fases).           |

## Como foi feito

1. A régua foi escrita primeiro.
2. Quatro candidatas puras (A a D) foram rodadas no simulador determinístico, com as MESMAS premissas de mercado para todas.
   Nenhuma passou no G3 (lucro pessimista com 10 mil usuários ativos ≥ 0).
3. Três juízes LLM julgaram às cegas (código P-1 a P-5 no lugar do nome), cada um num papel: usuários brasileiros, analista
   financeiro e jurídico/ética. Os juízes foram `claude -p` (sem ferramentas e sem créditos de API), no máximo 3 em paralelo.
   Vale a mediana dos três por critério, combinada com o simulador onde há número.
4. A régua permite uma rodada de refino. A híbrida H (base B, com ideias de A, C e D) passou nos três portões e teve a maior
   nota ponderada (7,63), então venceu.

## O que NÃO está aqui, e por quê

- Os dossiês cegos, os prompts e as respostas brutas dos juízes ficaram no rascunho de trabalho. São texto gerado sem dado
  pessoal, mas grande e sem uso depois da decisão; o resultado e as regras de agregação estão em `ranking.md`.
- Nenhum dado de pessoa: a produção tinha 3 contas de teste, 0 minuto de nuvem e 0 anúncio. Todo número é do simulador.

## Como reproduzir

O simulador foi portado do Python para `scripts/economia/simular.mjs` sem mudar nenhum número
(`tests/economia-simulador.test.ts` confere os valores de H desta pasta). O portão da Fase 0 é
`node scripts/economia/portao.mjs --agregado <arquivo.json>`, que troca as premissas pelo que foi medido e roda o mesmo simulador.
