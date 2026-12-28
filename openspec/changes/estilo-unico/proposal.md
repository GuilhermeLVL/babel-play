# Estilo é a única tela do visual

## Why

Pedido do dono (26 e 27/12/2026): tirar as telas que ficaram de antes do Sinal e que não fazem sentido. "Personalizar" tinha cinco abas (Estilo,
Maestria, Temporada, Conquistas e Loja), uma folha "Meu visual" e um editor de layout; parte do que se vendia nem aparecia mais no desenho novo
(a capa dos cartões). A decisão dele: saem as quatro abas, e tudo o que a Loja vendia passa a ser de graça no Estilo.

## What Changes

- Estilo é uma tela só: tema, letra, matéria do som, faíscas (com cor), rastro, legenda, efeitos dos jogos, conjuntos e leitura.
- **BREAKING** Loja, Maestria, Temporada, Conquistas, o modal de resgate, o baú da rodada, o editor de layout e a capa dos cartões saem.
- Toda compra feita na Loja volta em Seeds, uma vez, pela rota de reembolso que já existe. Nada é apagado do banco.
- O servidor recusa compra nova com Seeds (`loja:`, `croma:`) e com Créditos (`/gastar`, `/comprar` responde 410), e deixa de conferir posse.
- Os anúncios premiados que davam Seeds saem.
- O modo de leitura antigo da gravação e a aba de jogos dentro dela saem: o documento abre no leitor e "Jogar" abre Jogar com a gravação.
- A Memória dos cartões passa para o Progresso, em "Mais números".
- Os endereços antigos abrem na tela onde o conteúdo ficou.

## Impact

- Specs: `estilo`, `gating-da-galeria`, `cromas`, `creditos`, `comunicacao-de-obtencao`, `personalizar-unificado`, `coerencia-e-recompensa`.
- XP, nível, missões do dia e sequência continuam. Seeds continuam no razão do servidor, sem aparecer na tela.
