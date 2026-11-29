import { corrigirNomes, nomesDoTexto } from '../../core/fala/correcaoDeNomes';

/** Quantas falas finais recentes a conversa lembra para saber como os nomes dela se escrevem. */
const JANELA = 80;

/**
 * OS NOMES DA CONVERSA (openspec `rota-inteligente-valendo` 3.1): uma instância por captura. Cada fala final passa por
 * `corrigir`, que a acerta contra os nomes que a PRÓPRIA conversa já escreveu duas vezes ou mais (a regra e as travas de falso
 * positivo estão em `core/fala/correcaoDeNomes.ts`). Memória da captura: nada é gravado nem enviado, e a instância some com ela.
 * Nunca lança: qualquer erro devolve o texto como veio.
 */
export interface CorretorDeNomes {
  corrigir(texto: string): string;
}

export function criarCorretorDeNomes(): CorretorDeNomes {
  const finais: string[] = [];
  return {
    corrigir(texto) {
      try {
        const novo = corrigirNomes(texto, { nomes: nomesDoTexto(finais) }).texto;
        finais.push(novo);
        if (finais.length > JANELA) finais.shift();
        return novo;
      } catch {
        return texto;
      }
    },
  };
}
