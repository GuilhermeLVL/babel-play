# Modelos pequenos na tradução de nuvem: vale trocar o Gemma 4 26B A4B?

## Critério (escrito e commitado ANTES de medir, 31/12/2026)

**Cenário de uso.** Legenda ao vivo, conversa entre duas pessoas e estudo a partir do que a pessoa ouviu. São falas curtas, informais, com gíria, pronome sem
antecedente e hesitação. Um erro que troca o sentido pesa mais que uma frase sem graça: quem estuda guarda o erro no cartão.

**Frases.** As 60 de `gold-traducao-v1.jsonl` (en→pt: pronome, gênero, idiomático, registro, literal, fala espontânea), escritas antes desta comparação.

**Candidatos.** Só com retenção zero no OpenRouter, pesos abertos, menores ou mais baratos que o atual: 1,7 a 24 bilhões de parâmetros.

**Medidas.** (1) erro grave, em leitura CEGA: sentido trocado, inventado, frase sem sentido, idioma errado ou resposta que não é a tradução; (2) frase aceitável,
que um brasileiro diria; (3) chrF++ contra a referência, só como apoio; (4) tempo e preço por 1.000 frases.

**Troca-se o modelo principal só se** o candidato: não tiver mais erros graves que o atual; não perder mais de 3 frases aceitáveis em 60; e for mais barato OU mais
rápido em pelo menos 25%. **Vira candidato a cascata** (o pequeno responde e o atual assume no difícil) se passar nas categorias literal, pronome, gênero e fala
espontânea e falhar só em idiomático ou registro.

**Limites já sabidos.** 60 frases, uma direção, leitor cego que é uma IA. Isto escolhe quem vai para a bancada completa (FLEURS, COMET, falante nativo); não
autoriza trocar a produção sozinho.

## Resultado (31/12/2026)

**Desvios do critério, ditos antes dos números.** A leitura NÃO foi cega: quem leu sabia o nome do modelo. Os candidatos receberam as 60 frases num pedido só, pelo
comparador do OpenRouter; a produção recebeu uma por vez, como no uso real. O pedido em lote FAVORECE o candidato (ver "Gênero"), então a conclusão contra eles fica
mais forte, não mais fraca. chrF++ e falante nativo não foram feitos.

| Modelo (pedido igual para todos) | Parâmetros          | Erros graves em 60 | Preço entrada/saída por 1M (retenção zero) |
| -------------------------------- | ------------------- | ------------------ | ------------------------------------------ |
| **Gemma 4 26B A4B, produção**    | 26 B, ~4 B ativos   | **2**              | 0,031 a 0,13 / 0,113 a 0,40                |
| Mistral Small 3.2                | 24 B                | 4 a 5              | 0,06 / 0,16                                |
| Gemma 3 12B                      | 12 B                | 6                  | 0,04 / 0,12                                |
| gpt-oss-20b                      | 21 B, ~3,6 B ativos | 6 a 7              | 0,024 / 0,112                              |
| Gemma 3 4B                       | 4 B                 | cerca de 11        | 0,04 / 0,05                                |
| Ministral 3 8B                   | 8 B                 | cerca de 11        | 0,15 / 0,15                                |
| Llama 3.1 8B                     | 8 B                 | cerca de 19        | 0,02 / 0,04                                |

Exemplos: "Let's call it a day" virou "Vamos chamar isso de dia" (Llama 8B) e "Vamos chamar um dia" (Ministral 8B); "It's raining cats and dogs", "Está chovendo à
cátedra" (Ministral 8B) e "Está chovendo a maresia" (gpt-oss-20b); "platform two", "segundo andar" (Mistral Small). Nemotron 3.5 Lightning e Qwen3.5 9B não terminaram.

**Adaptar o pedido (regra de gênero e 10 exemplos diferentes das frases do teste) não resolveu.** Gemma 3 12B piorou ("He kicked the bucket" → "Ele deu o troco"),
Mistral Small também, e três copiaram do exemplo ("platform two" → "portão dois"). Nenhum passa no critério, nem para cascata: eles falham também em gênero.

**O preço não muda a conta.** Uma fala usa ~330 tokens de entrada e ~15 de saída: ~US$ 0,012 a 0,030 por 1.000 falas no Gemma 4. Trocar pelo mais barato economizaria
menos de US$ 0,01 por 1.000 falas. Quem pesa na conta é a transcrição.

### Tempo

60 falas em produção, uma por vez, da rede do dono: p50 0,68 s, p75 1,11 s, p95 1,61 s, máximo 4,18 s. Com a tradução já no cache: 0,12 s; `/api/health`: 0,08 s.
Logo, rede e servidor somam ~0,1 s e o resto é o provedor. O mesmo Gemma 4, na mesma hora (tempo até a primeira palavra, últimos 30 min):

| Provedor                    | US$ por 1.000 falas | p50    | p90    | p99    |
| --------------------------- | ------------------- | ------ | ------ | ------ |
| PrimeIntellect (o + barato) | 0,012               | 0,41 s | 1,22 s | 2,90 s |
| Inworld                     | 0,018               | 0,32 s | 0,52 s | 1,51 s |
| NextBit                     | 0,024               | 0,23 s | 0,52 s | 1,49 s |
| CoreWeave                   | 0,038               | 0,21 s | 0,39 s | 1,74 s |

**Mudança:** `ROTEAMENTO_DA_LEGENDA` passa a cortar também pelo p90. Falta medir em staging quem atende de fato e o novo p95.

### Gênero

20 falas novas, uma por vez, em produção: **6 com o gênero trocado** ("The secretary answered. He was polite." → "A secretária atendeu. Ele foi educado."). As mesmas 20
num pedido só: 0 erros. Com a regra nova no pedido, 4 das 6 foram corrigidas; "recepcionista" e "babá", iguais nos dois gêneros, continuaram erradas.

**Mudança:** a regra entrou no prompt da fala. Próximo passo: o app detectar o pronome e dizer o gênero ao modelo, em código, para essas duas.

## Decisão proposta

Manter o Gemma 4 26B A4B (que já ativa ~4 B por palavra) e adaptar o que está em volta dele. Não trocar por modelo de 4 a 24 B. Antes de ligar: as mesmas 80 falas em
staging, p95 abaixo de 1,2 s, erros de gênero de 6 para no máximo 2 e nenhum erro novo nas outras.
