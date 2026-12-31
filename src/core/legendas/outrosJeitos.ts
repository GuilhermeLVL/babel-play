import { regrasDaFala } from './fala/indice';
import type { RegrasDaFala, Troca } from './fala/regras';

/**
 * OUTROS JEITOS DE DIZER, SEM MODELO DE LINGUAGEM. A ideia: mudar a frase da PESSOA (no idioma dela, com regras que se conferem) e pedir
 * ao tradutor que já está no aparelho que traduza cada versão. O sentido vem sempre do que ela disse; nada é inventado.
 *
 *   partes  — a fala comprida em frases curtas, uma ideia em cada: mais fácil de ler e de falar.
 *   formal  — o registro cuidadoso ("posso" vira "eu poderia", "acho" vira "acredito").
 *
 * Aqui fica só o motor; as regras de cada idioma são dados (`fala/pt.ts`, `fala/es.ts`, `fala/en.ts`). Puro.
 */
export type JeitoLocal = 'partes' | 'formal';
export interface VersaoDaFala {
  jeito: JeitoLocal;
  /** Cada frase vai sozinha ao tradutor. */
  frases: string[];
}

type Regra = readonly [RegExp, string];
interface Prontas {
  hesitacoes: Regra[];
  girias: Regra[];
  formais: Regra[];
  muletasDoFim: RegExp;
  muletaSemVirgula: RegExp;
  aberturas: RegExp;
  naoEAbertura?: RegExp;
  gagueira: RegExp;
  novaIdeia: RegExp;
  ligacao: RegExp;
  perguntaColada: RegExp;
  porFavorRepetido: RegExp;
  abrePergunta: string;
}

const palavra = ([de, por]: Troca): Regra => [
  new RegExp(`(?<![\\p{L}\\p{N}-])(?:${de})(?![\\p{L}\\p{N}-])`, 'giu'),
  por,
];
const montar = (r: RegrasDaFala): Prontas => ({
  hesitacoes: r.hesitacoes.map(palavra),
  girias: r.girias.map(palavra),
  formais: r.formais.map(palavra),
  muletasDoFim: new RegExp(`\\s*,\\s*¿?(?:${r.muletasDoFim})(?:\\s*\\?|(?=\\s*[,.!]|\\s*$))`, 'giu'),
  muletaSemVirgula: new RegExp(`(?<=(?:\\S+\\s+){3}\\S+)\\s+(?:${r.muletasDoFim})(?=[.!?]*\\s*$)`, 'iu'),
  aberturas: new RegExp(`^\\s*(?:${r.aberturas}(?=[\\s,]+)[\\s,]*)+(?=[¿¡\\p{L}])`, 'iu'),
  naoEAbertura: r.naoEAbertura,
  gagueira: new RegExp(`(?<![\\p{L}])(${r.gagueira})(?:,?\\s+\\1)+(?![\\p{L}])`, 'giu'),
  novaIdeia: new RegExp(
    `(?:,\\s*|(?<!\\s${r.e})\\s+)(?=(?:${r.conectivos})(?![\\p{L}]))|,\\s*(?=(?:${r.sujeitos})\\s)`,
    'iu',
  ),
  porFavorRepetido: new RegExp(`(${r.porFavor}[^.!?]*?),?\\s+${r.porFavor}(?![\\p{L}])`, 'giu'),
  abrePergunta: r.abrePergunta ?? '',
  ligacao: new RegExp(`^(?:${r.ligacao})\\s+`, 'iu'),
  perguntaColada: new RegExp(
    `(?<=(?:^|[.!?]\\s+)(?:[^\\s.!?,]+\\s+){4,})(?<!(?<![\\p{L}])(?:${r.perguntaColada.continua})\\s)(?=${r.perguntaColada.abre}\\s)`,
    'iu',
  ),
});
const montadas = new Map<RegrasDaFala, Prontas>();
const regrasDe = (lang: string): Prontas | undefined => {
  const r = regrasDaFala(lang);
  if (!r) return undefined;
  let p = montadas.get(r);
  if (!p) montadas.set(r, (p = montar(r)));
  return p;
};

const aplicar = (s: string, regras: readonly Regra[]): string => regras.reduce((t, [de, por]) => t.replace(de, por), s);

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
  return `${t.replace(/\p{L}/u, (l) => l.toUpperCase())}${/[.!?…]$/.test(t) ? '' : '.'}`;
};

export function semHesitacao(fala: string, lang = 'pt'): string {
  const r = regrasDe(lang);
  if (!r) return fala;
  const inteira = arrumar(fala);
  let s = arrumar(aplicar(inteira, r.hesitacoes).replace(r.muletasDoFim, ''));
  if (!r.naoEAbertura?.test(s)) s = s.replace(r.aberturas, '');
  /* "…testar antes sabe", sem vírgula: só em fala que já vinha hesitando. Em "meu irmão mais velho sabe" é o verbo, e fica. */
  if (s !== inteira) s = s.replace(r.muletaSemVirgula, '');
  return arrumar(s.replace(r.gagueira, '$1'));
}

/** A fala em frases curtas. Com uma ideia só, devolve uma. */
export function emPartes(fala: string, lang = 'pt'): string[] {
  const frases = fala.split(/(?<=[.!?…])\s+/);
  const r = regrasDe(lang);
  if (!r) return frases.map((f) => f.trim()).filter(Boolean);
  const palavras = (s: string) => s.trim().split(/\s+/).length;
  return frases
    .flatMap((f) => {
      /* pedaço de até 2 palavras não se sustenta sozinho: volta para o vizinho */
      const juntos: string[] = [];
      for (const x of f.split(r.novaIdeia).filter((p) => p?.trim())) {
        if (juntos.length && (palavras(x) < 3 || palavras(juntos[juntos.length - 1]) < 2))
          juntos[juntos.length - 1] += `, ${x.trim()}`;
        else juntos.push(x.trim());
      }
      return juntos.map((x) => comoFrase(x.replace(r.ligacao, '')));
    })
    .filter(Boolean);
}

/** A pergunta colada na frase de antes, sem pausa na transcrição: "não entendi direito você pode explicar". */
const separarPergunta = (s: string, r: Prontas): string => {
  const [antes, pergunta] = s.split(r.perguntaColada);
  return pergunta && !/[.!?]/.test(pergunta)
    ? `${antes.trim()}. ${r.abrePergunta}${comoFrase(pergunta).replace(/\.$/, '?')}`
    : s;
};

const soLetras = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** A fala pronta para o tradutor: sem hesitação e sem gíria. O sentido é o mesmo; sem nada a tirar, ou em idioma sem regras, volta como veio. */
export function falaParaTraduzir(fala: string, langDaPessoa: string): string {
  const r = regrasDe(langDaPessoa);
  if (!r) return fala;
  const limpa = separarPergunta(aplicar(semHesitacao(fala, langDaPessoa), r.girias), r);
  if (!limpa || (soLetras(limpa) === soLetras(fala) && !/[.!?]\s+\S/.test(limpa))) return fala;
  return comoFrase(limpa);
}

/** As versões da fala que valem traduzir, além da tradução de sempre: só as que mudam alguma coisa. */
export function versoesDaFala(fala: string, langDaPessoa: string): VersaoDaFala[] {
  const base = falaParaTraduzir(fala, langDaPessoa);
  const saida: VersaoDaFala[] = [];
  const partes = emPartes(base, langDaPessoa);
  if (partes.length > 1) saida.push({ jeito: 'partes', frases: partes });
  const r = regrasDe(langDaPessoa);
  if (r) {
    const formal = comoFrase(aplicar(base, r.formais).replace(r.porFavorRepetido, '$1')).replace(
      /([.!?]\s+)(\p{Ll})/gu,
      (_, a: string, b: string) => a + b.toUpperCase(),
    );
    if (formal.toLowerCase() !== base.toLowerCase()) saida.push({ jeito: 'formal', frases: [formal] });
  }
  return saida;
}
