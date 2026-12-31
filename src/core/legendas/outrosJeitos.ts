import { baseLang } from '../texto/idioma';

/**
 * OUTROS JEITOS DE DIZER, SEM MODELO DE LINGUAGEM. A ideia: mudar a frase da PESSOA (no idioma dela, com regras que se conferem) e pedir
 * ao tradutor que já está no aparelho que traduza cada versão. O sentido vem sempre do que ela disse; nada é inventado.
 *
 *   partes  — a fala comprida em frases curtas, uma ideia em cada: mais fácil de ler e de falar.
 *   formal  — o registro cuidadoso ("posso" vira "eu poderia", "acho" vira "acredito").
 *
 * As regras são do português (o idioma de quem usa o app hoje). Em outro idioma só sai `partes`, que depende só da pontuação. Puro.
 */
export type JeitoLocal = 'partes' | 'formal';
export interface VersaoDaFala {
  jeito: JeitoLocal;
  /** Cada frase vai sozinha ao tradutor. */
  frases: string[];
}

const P = '(?<![\\p{L}\\p{N}-])';
const F = '(?![\\p{L}\\p{N}-])';
const troca = (de: string, por: string | ((...m: string[]) => string)): [RegExp, typeof por] => [
  new RegExp(`${P}(?:${de})${F}`, 'giu'),
  por,
];
const aplicar = (s: string, regras: ReadonlyArray<ReturnType<typeof troca>>): string =>
  regras.reduce((t, [de, por]) => (typeof por === 'string' ? t.replace(de, por) : t.replace(de, por)), s);

const arrumar = (s: string): string =>
  s
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,;:])(?:\s*[,;:])+/g, '$1')
    .replace(/^[\s,;:.]+/, '')
    .replace(/,\s*([.!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
const comoFrase = (s: string): string => {
  const t = arrumar(s).replace(/[,;:]+$/, '');
  if (!t) return '';
  return `${t[0].toLocaleUpperCase('pt')}${t.slice(1)}${/[.!?…]$/.test(t) ? '' : '.'}`;
};

/** O que a voz solta enquanto pensa. "É" e "então" só no começo: no meio, são palavras de verdade. */
const HESITACOES: ReadonlyArray<ReturnType<typeof troca>> = [
  troca('(?:o que eu (?:queria|quero) (?:dizer|falar) é que|quer dizer|a primeira coisa é que)\\s*,?', ''),
  troca('(?:h+u+m+|a+hn*|e+h+|né|tipo assim|tá ligado|e tal)\\s*,?', ''),
  [/[\s,]+(?:sabe|entendeu|viu)(?=\s*[,.!?]|\s*$)/giu, ''],
  troca('(queria|quero|preciso) é(?= \\p{L}+[aei]r(?:$|\\W))', '$1'),
  troca('(?:tipo)(?= (?:a|o|eu|ele|ela|que|assim|você)(?:$|\\W))', ''),
];
const ABERTURAS =
  /^\s*(?:(?:é(?=\s*,|\s+(?:então|assim|tipo|bom)(?![\p{L}]))|então|bom|olha|ah|assim|tipo|aí|e aí|cara|gente)(?=[\s,]+)[\s,]*)+(?=\p{L})/iu;

export function semHesitacao(fala: string): string {
  let s = arrumar(aplicar(fala, HESITACOES));
  /* "É caro" e "É que" não são hesitação: só tira o "é" quando vem outra abertura ou uma vírgula depois. */
  if (!/^\s*é\s+(?!então|assim|tipo|que)/iu.test(s)) s = s.replace(ABERTURAS, '');
  return arrumar(s.replace(/(?<![\p{L}])(\p{L}+)(?:,?\s+\1)+(?![\p{L}])/giu, '$1'));
}

/**
 * A GÍRIA NO PORTUGUÊS QUE O TRADUTOR ENTENDE, sem mudar o sentido: medido em 30/12/2026, "bora comer alguma coisa?" saía "is it going to eat
 * something?" e "foi mal o atraso", "it was bad the delay". Vale para toda versão, também para a tradução de sempre. "Queria" pedindo algo
 * é "gostaria": ao pé da letra viraria "I wanted".
 */
const GIRIAS = [
  troca('(vou|vai|vamos|vão|pode|deve) tá', '$1 estar'),
  troca('tô', 'estou'),
  troca('tá', 'está'),
  troca('tava', 'estava'),
  troca('pra', 'para'),
  troca('pro', 'para o'),
  troca('pros', 'para os'),
  troca('pras', 'para as'),
  troca('cê', 'você'),
  troca('foi mal (o|a|pelo|pela)', (_, art) => `desculpe pel${/a$/i.test(art) ? 'a' : 'o'}`),
  troca('foi mal', 'desculpe'),
  troca('(?:bora|vambora|simbora) (\\p{L}+r)', 'vamos $1'),
  troca('bora', 'vamos'),
  troca('valeu', 'obrigado'),
  troca('(?:eu )?queria (\\p{L}+[aeio]r)', 'eu gostaria de $1'),
  troca('coloc(ar|amos|ou) no ar', 'public$1'),
  troca('um caos', 'muito ruim'),
  troca('(prazo|tempo|dinheiro|espaço) não dá', '$1 não é suficiente'),
  troca('não dá para (\\p{L}+r)', 'não é possível $1'),
];

const FORMAIS = [
  troca('desculpa|desculpe', 'peço desculpas'),
  troca('peço desculpas (p\\p{L}+)', 'peço desculpas $1'),
  troca('obrigad[oa]', 'muito obrigado'),
  troca('muito muito', 'muito'),
  troca('morrendo de fome', 'com muita fome'),
  troca('vamos (\\p{L}+r)', 'você gostaria de $1'),
  troca('deixa comigo', 'eu cuidarei disso'),
  troca('(?:você )?pode (\\p{L}+[aei]r)', 'você poderia, por favor, $1'),
  troca('posso (\\p{L}+[aei]r)', 'eu poderia $1'),
  troca('(?:eu )?quero (\\p{L}+r)', 'eu gostaria de $1'),
  troca('acho que', 'acredito que'),
  troca('você sabe (onde|quando|como|quanto|se)', 'você poderia me dizer $1'),
];

const NOVA_IDEIA =
  /(?:,\s*|(?<!\se)\s+)(?=(?:mas|porém|porque|por isso|então|só que|aí|e por isso|e aí)(?![\p{L}]))|,\s*(?=(?:a gente|eu|você|nós|ele|ela|isso|posso|pode|bora|vamos|conseguimos|os|as|o|a)\s)/iu;
/** Palavras que só ligam: no começo da frase curta, saem. "Mas" e "porque" dizem algo e ficam. */
const LIGACAO = /^(?:e por isso|e aí|aí|então|e)\s+/iu;

/** A fala em frases curtas. Com uma ideia só, devolve uma. */
export function emPartes(fala: string, lang = 'pt'): string[] {
  const frases = fala.split(/(?<=[.!?…])\s+/);
  if (baseLang(lang) !== 'pt') return frases.map((f) => f.trim()).filter(Boolean);
  const pedacos = frases.flatMap((f) => {
    const pergunta = /\?\s*$/.test(f);
    const p = f.split(NOVA_IDEIA).filter((x) => x?.trim());
    /* pedaço de até 2 palavras não se sustenta sozinho: volta para o vizinho */
    const juntos: string[] = [];
    for (const x of p) {
      if (
        juntos.length &&
        (x.trim().split(/\s+/).length < 3 || juntos[juntos.length - 1].trim().split(/\s+/).length < 2)
      )
        juntos[juntos.length - 1] += `, ${x.trim()}`;
      else juntos.push(x.trim());
    }
    return juntos.map((x, i) => comoFrase(x.replace(LIGACAO, '')) + (pergunta && i === juntos.length - 1 ? '' : ''));
  });
  return pedacos.filter(Boolean);
}

/** A pergunta colada na frase de antes, sem pausa na transcrição: "não entendi direito você pode explicar". Depois de "que" ou "se", é a mesma frase. */
const PERGUNTA_COLADA =
  /(?<=(?:^|[.!?]\s+)(?:[^\s.!?,]+\s+){4,})(?<!(?<![\p{L}])(?:que|se|quando|como|onde|e|mas|porque|ou|de|para|quem)\s)(?=(?:você (?:pode|poderia|sabe|consegue)|será que)\s)/iu;
const separarPergunta = (s: string): string => {
  const [antes, pergunta] = s.split(PERGUNTA_COLADA);
  return pergunta && !/[.!?]/.test(pergunta) ? `${antes.trim()}. ${comoFrase(pergunta).replace(/\.$/, '?')}` : s;
};

/** A fala pronta para o tradutor: sem hesitação e sem gíria. O sentido é o mesmo; em outro idioma, volta como veio. */
export function falaParaTraduzir(fala: string, langDaPessoa: string): string {
  if (baseLang(langDaPessoa) !== 'pt') return fala;
  const limpa = separarPergunta(aplicar(semHesitacao(fala), GIRIAS));
  return limpa ? comoFrase(limpa) : fala;
}

/** As versões da fala que valem traduzir, além da tradução de sempre: só as que mudam alguma coisa. */
export function versoesDaFala(fala: string, langDaPessoa: string): VersaoDaFala[] {
  const base = falaParaTraduzir(fala, langDaPessoa);
  const saida: VersaoDaFala[] = [];
  const partes = emPartes(base, langDaPessoa);
  if (partes.length > 1) saida.push({ jeito: 'partes', frases: partes });
  if (baseLang(langDaPessoa) === 'pt') {
    const formal = comoFrase(aplicar(base, FORMAIS)).replace(
      /([.!?]\s+)(\p{Ll})/gu,
      (_, a: string, b: string) => a + b.toUpperCase(),
    );
    if (formal.toLowerCase() !== base.toLowerCase()) saida.push({ jeito: 'formal', frases: [formal] });
  }
  return saida;
}
