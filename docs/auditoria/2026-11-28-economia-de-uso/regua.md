# Régua da escolha do modelo de planos e economia (escrita ANTES das candidatas — 28/11/2026)

O dono delegou a decisão. Esta régua não muda depois de ver os resultados.

## Portões (reprova = candidata eliminada, sem pontos)

- G1 Conformidade: menor nunca compra, nunca vê anúncio premiado nem personalizado, nunca recebe pressão de venda; nenhuma recompensa por tempo de uso (Decreto 12.880/2026, art. 9º); sem caixa de recompensa paga; créditos comprados sem validade curta e com saldo no servidor (CDC). Gemini proibido. Retenção zero preservada.
- G2 Nunca inutilizável: com o plano grátis, a persona "típica" (40 min/dia de Ao vivo, às vezes 90) faz o que quer todo dia sem pagar e sem ver mais de 3 anúncios/dia; estudar (cartões, jogos, leitor) nunca é limitado; aparelho sem IA local tem caminho grátis.
- G3 Margem: lucro mensal ≥ 0 no cenário pessimista a 10 mil usuários ativos, e nenhum item vendido abaixo do custo variável no cenário pessimista.

## Pontuação (0–10 por critério; peso)

1. Experiência de quem não paga (25%): quantos batem no limite, quantas ações para destravar, se a saída grátis é óbvia.
2. Receita e robustez (25%): lucro base a 10 mil e 100 mil usuários; queda do pessimista para o base (quanto menos depende de premissa frágil, como eCPM, melhor).
3. Clareza (15%): no máximo 4 planos pagáveis; cada um diz em uma frase o que dá; diferença de qualidade (aparelho x nuvem rápida x nuvem com nuance x voz natural) fácil de entender.
4. Valor x mercado BR (15%): preço por benefício contra Duolingo Super (~R$ 15–19/mês no anual), Babbel R$ 49,90, Busuu R$ 18,90–46, Mondly R$ 39,90, LingQ R$ 64,99; existe um degrau de entrada barato e um de quem usa muito.
5. Ética e confiança (10%): sem padrões enganosos, preço e limite à vista, família/escola contemplada.
6. Viabilidade no Frasy atual (10%): reaproveita o que existe (Seeds, missões, anúncio premiado com tetos, níveis rápida/nuance/polimento, cotas em src/core/planos.ts, flags); esforço de construção.

## Quem pontua

- Simulador determinístico (scripts do scratchpad/economia) dá os números de 1, 2 e 3 (limite).
- Três juízes LLM via `claude -p` (sem créditos de API, no máximo 3 em paralelo), cegos ao nome do autor da candidata, cada um com um papel: (a) usuário brasileiro (estudante, pai de menor, profissional que usa muito), (b) analista financeiro/mercado de assinaturas BR, (c) jurídico e ética (ECA Digital, CDC, LGPD). Cada juiz dá nota 0–10 por critério com justificativa curta; vale a mediana dos três por critério, combinada com o simulador onde houver número.
- Vencedora = maior nota ponderada entre as que passam nos 3 portões. Empate (diferença < 0,3): a mais simples (critério 3).
- Uma rodada de refino é permitida: híbrida da vencedora com os melhores pontos das outras, julgada de novo pela mesma régua; só substitui a vencedora se pontuar mais.
