# Desenho

## Decisões

- **Motor próprio, sem Three.** Uma lista de pontos refeita a cada quadro em JavaScript e pintada de uma vez (WebGL 2; canvas comum de reserva). A cena
  é uma função pura da folha e do tempo: a tela, o cartão do tema e o teste usam a mesma.
- **O palco antigo continua dono da partícula com função.** `aVivaCuida` (`daVez.ts`) decide de quem é cada pedido de `cenas.ts`; o outro descansa.
  Assim nunca há duas camadas, e palavra, gráfico e mapa não mudaram de código.
- **O silêncio é medido, não desenhado à mão.** A cada 12 quadros o motor lê as caixas dos textos e controles à vista e faz um campo em células de 12 px.
- **O lugar acaba antes do texto, por igual na largura toda.** Recorte só em volta de uma frase parecia um buraco.
- **Objetos são as gravuras que já existem** (`public/sinal/desenhos` e `objetos`), em retícula: beira acesa, miolo ralo.
- **Um arquivo por tema**, descoberto pelo nome (`import.meta.glob`). Nenhuma peça conhece nome de tema.

## Custos

Trinta quadros por segundo no máximo. Dorme com a aba escondida, atrás do leitor, em tela sem cena e depois de 90 s sem ninguém mexer.
Menos movimento, animações desligadas e Modo desempenho: um quadro parado.
