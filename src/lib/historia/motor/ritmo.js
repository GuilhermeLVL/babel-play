/**
 * O RITMO DO PALCO: quando a animação engasga, baixa a resolução; no mínimo e ainda engasgando, desenha um quadro sim, um não.
 *
 * Só vale enquanto AJUDA. Bateria fraca (Modo Pouca Energia do Mac e do iPhone, economia do Chrome) segura a página em 30
 * quadros por segundo, e aí menos resolução não muda nada: antes o palco perdia nitidez e ainda caía para 15. Agora, se o
 * corte não acelerou, a nitidez volta e o palco segue no ritmo que o navegador dá.
 */

/**
 * A NITIDEZ COM QUE O PALCO COMEÇA. Um tablet tem quase a tela de um computador com a placa de um celular: aberto na resolução
 * cheia, ele engasgava por um segundo e meio até o ritmo abaixo cortar. Em tela de toque, começa dentro de um teto de pontos.
 */
const TETO_DE_PONTOS_NO_TOQUE = 3e6;
export function nitidezInicial({ largura, altura, razao, toque, leve }) {
  const cheia = Math.min(razao || 1, leve ? 1.25 : 2);
  if (!toque) return cheia;
  return Math.max(1, Math.min(cheia, Math.sqrt(TETO_DE_PONTOS_NO_TOQUE / (largura * altura))));
}

const JANELA = 90;
/** Um quadro acima disto é um engasgo, em qualquer tela (60 Hz = 16,7 ms; 120 Hz = 8,3 ms). */
const ENGASGO_MS = 26;

export function criarRitmo({ q, minimo }) {
  let n = 0,
    lentos = 0,
    soma = 0,
    /** A média antes do último corte, para saber se ele ajudou. */
    antes = 0,
    anterior = q,
    preso = false;
  const eu = {
    meio: false,
    /** Um quadro desenhado, com o tempo desde o último. Devolve a resolução nova quando ela muda. */
    quadro(ms) {
      if (preso || ms >= 250) return 0; /* a aba voltou, o palco acordou: não é engasgo */
      const d = ms / (eu.meio ? 2 : 1);
      n++;
      soma += d;
      if (d > ENGASGO_MS) lentos++;
      if (n < JANELA) return 0;
      const media = soma / n,
        engasga = lentos / n > 0.25;
      n = lentos = soma = 0;
      if (antes) {
        const ajudou = media < antes * 0.88;
        antes = 0;
        if (engasga && !ajudou) {
          preso = true;
          q = anterior;
          return q;
        }
      }
      if (!engasga) return 0;
      if (q > minimo) {
        antes = media;
        anterior = q;
        q = Math.max(minimo, q * 0.7);
        return q;
      }
      eu.meio = true;
      preso = true;
      return 0;
    },
  };
  return eu;
}
