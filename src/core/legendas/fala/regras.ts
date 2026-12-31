/**
 * AS REGRAS DE FALA DE UM IDIOMA, só dados: o motor (`outrosJeitos.ts`) é o mesmo para todos. Para somar um idioma, escreva um arquivo como
 * `es.ts`, registre em `REGRAS_POR_IDIOMA` e some casos em `tests/fala-por-idioma.test.ts`. Idioma sem arquivo continua funcionando: a fala vai
 * ao tradutor como veio, e as frases curtas saem só da pontuação.
 *
 * Cada troca é [o que procurar, o que pôr no lugar], sem diferenciar maiúsculas e só em palavra inteira.
 */
export type Troca = readonly [de: string, por: string];

/*
 * SÓ MEXA QUANDO NÃO HÁ DÚVIDA. Isto passa em TODA legenda traduzida no aparelho, filme e aula inclusive: "o que isso quer dizer?" não tem muleta,
 * "valeu a pena" não é "obrigado", e "bom dia" não abre com hesitação. Na dúvida, exija o começo da frase (`COMECO`) ou o fim dela (`FIM`).
 */
/** A palavra abre a fala, ou vem logo depois de uma pontuação. */
export const COMECO = '(?<=^\\s*|[,.!?;:]\\s*)';
/** Depois dela a frase acaba, ou faz uma pausa. */
export const FIM = '(?=\\s*(?:[,.!?;]|$))';

export interface RegrasDaFala {
  /** O que a voz solta enquanto pensa. */
  hesitacoes: readonly Troca[];
  /** Palavras que só abrem a fala ("então", "bom"): saem do começo. */
  aberturas: string;
  /** Palavra curta que se repete quando a pessoa gagueja ("eu eu acho"). "Muito muito" e "tchau tchau" são de propósito. */
  gagueira: string;
  /** Hesitação que só vale depois de uma vírgula ("…, sabe?"): sem ela, "você sabe?" é a pergunta. A pergunta de verdade no fim ("right?") fica. */
  muletasDoFim: string;
  /** Gíria e contração na forma que o tradutor entende, SEM mudar o sentido. */
  girias: readonly Troca[];
  /** O registro cuidadoso. */
  formais: readonly Troca[];
  /** Conectivos que abrem uma ideia nova. */
  conectivos: string;
  /** O "e" que junta: um conectivo logo depois dele é a mesma ideia. */
  e: string;
  /** "Por favor": o segundo na mesma frase sai. */
  porFavor: string;
  /** O sinal que abre a pergunta, no idioma que tem um. */
  abrePergunta?: string;
  /** Sujeitos (ou verbos) que abrem uma ideia nova depois de uma vírgula. */
  sujeitos: string;
  /** Conectivos que só ligam: no começo de uma frase curta, saem. */
  ligacao: string;
  /** A pergunta que a transcrição colou na frase de antes, e as palavras depois das quais é a MESMA frase. */
  perguntaColada: { abre: string; continua: string };
  /** Abertura que não é hesitação e fica como está. */
  naoEAbertura?: RegExp;
}
