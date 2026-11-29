# Bancada do "Ao vivo" — ENSAIO (grátis)

> **ENSAIO: os números abaixo são do roteiro simulado e NÃO valem para o portão do spike.** Nenhuma rede, chave ou chamada paga. O
> modo real (Gemini Live Translate, Hibiki-Zero, Seamless; COMET; LAAL; erros de voz e gênero) depende do dono: chave, termos e limite
> de custo por hora (decisão de 02/10/2026). Ligar o nível "Ao vivo" depende de custo.

## O que o ensaio prova (o desenho funciona)

| Cenário                              | Nível no fim | Queda     | Observação                               |
| ------------------------------------ | ------------ | --------- | ---------------------------------------- |
| Conversa normal                      | ao-vivo      | nenhuma   | atraso médio 1620 ms, p95 1900 ms        |
| 3 falas lentas seguidas (> 4000 ms)  | cascata      | latencia  | cai para a cascata sem fechar a conversa |
| Provedor sem cobertura de um sentido | cascata      | cobertura | nem abre                                 |
| Erro de rede depois da 1ª fala       | cascata      | rede      | aviso único                              |
| Teto de minutos atingido             | cascata      | teto      | cai para "Precisão", não bloqueia        |

## Atraso até o fim da fala traduzida (End Offset), em ms — do ROTEIRO

| Sistema                                                 | Média | p95  |
| ------------------------------------------------------- | ----- | ---- |
| Cascata modelada (VAD 800 + STT 900 + MT 350 + voz 600) | 2650  | 2650 |
| Provedor de ensaio                                      | 1620  | 1900 |

## Custo

Referência: US$ 0.12 por hora. O ensaio mediu 0.2 min (0.0034 h) = US$ 0.0004 — custo simulado, nada foi cobrado.

## Pares do portão (d)

O portão exige cobertura dos 8 sentidos: pt→en, en→pt, pt→es, es→pt, pt→zh, zh→pt, en→zh, zh→en.

## O que falta (só com o dono)

- 1.1 chave, termos e limite de custo por hora do provedor;
- 1.3 COMET sobre a transcrição e contagem de erros de voz e gênero numa amostra ouvida (pt↔en, pt↔es, pt↔zh, en↔zh);
- 1.4 Hibiki-Zero e Seamless nos pares que cobrem;
- 1.5 relatório com IC 95% pareado e a decisão do portão (este arquivo é só o ensaio).
