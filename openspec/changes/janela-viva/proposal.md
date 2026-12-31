# Janela flutuante com a cara do tema e a "sua vez"

## Por que

A janela flutuante não parecia o app: outra letra, outras cores, sem os temas. E o que a pessoa fala no microfone aparecia misturado com o
que vem do computador, embora sejam leituras diferentes: a fala dos outros é para entender, a dela é para dizer. Pedidos do dono em
30/12/2026, depois de aprovar o protótipo.

## O que muda

- Com `cena_viva` ligada, no computador, a janela é a `LegendaViva`: letra, cores e partículas do tema, em quatro formas que saem do
  tamanho dela (tira, cartão, coluna, grande).
- Os desenhos e as partículas são da pessoa: um botão no pé (ou a tecla D) desliga e liga, e a escolha fica guardada. Desligados, o motor
  deles não roda.
- "Diga assim" (`MinhaVez`), na janela e no Ao vivo: a pessoa fala no idioma dela e lê, grande, a frase no idioma da conversa, com Ouvir e
  Devagar. "Outros jeitos de dizer" pede a mesma ideia mais simples, natural e formal (`POST /api/ai/assistente/como-digo`).
- No Safari a janela é um vídeo, só para ler: ganha as cores, a letra e o "Diga assim", sem partículas nem botões.

## Custo e privacidade

"Outros jeitos" só sai com um toque, conta na mesma cota do assistente (`assistenteDia`), usa os mesmos provedores com retenção zero e pede
o consentimento de nuvem no próprio toque. Perfil protegido: vai só a fala da pessoa, sem as linhas anteriores. Sem o assistente, a tradução
e as duas velocidades de voz continuam.
