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
