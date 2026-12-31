import { baseLang } from '../texto/idioma';

/**
 * A SUA VEZ: o que a PESSOA falou no microfone, à parte do que veio do computador. São duas leituras diferentes: a fala dos outros é
 * para ENTENDER (o original grande, a tradução embaixo); a dela é para DIZER (grande, a frase no idioma da conversa; pequeno, o que
 * ela pensou). Puro.
 */
export interface FalaMinha {
  id: string;
  original: string;
  traducao: string;
  lang?: string;
  parcial?: boolean;
}

export interface ParaDizer {
  /** A frase a dizer em voz alta. Vazia enquanto a tradução não chega. */
  dizer: string;
  langDizer: string;
  /** O que a pessoa pensou, no idioma dela. */
  pensei: string;
  /** Ela já falou no idioma da conversa (está praticando): a frase dela é a que se mostra grande. */
  jaFalou: boolean;
}

export function paraDizer(f: FalaMinha, langDaPessoa: string, langDaConversa: string): ParaDizer {
  const jaFalou = !!f.lang && baseLang(f.lang) !== baseLang(langDaPessoa);
  return jaFalou
    ? { dizer: f.original, langDizer: f.lang as string, pensei: f.traducao, jaFalou }
    : { dizer: f.parcial ? '' : f.traducao, langDizer: langDaConversa, pensei: f.original, jaFalou };
}

/** A última fala da pessoa e as falas dos outros, cada uma na sua ordem. */
export function separarVozes<F extends { lado: 'eles' | 'voce' }>(
  falas: readonly F[],
): { deles: F[]; minha: F | null } {
  const deles: F[] = [];
  let minha: F | null = null;
  for (const f of falas)
    if (f.lado === 'voce') minha = f;
    else deles.push(f);
  return { deles, minha };
}

/** As últimas linhas ditas ANTES da fala da pessoa: é a isso que ela está respondendo. */
export function contextoDaFala<F extends { id: string; original: string; parcial?: boolean }>(
  falas: readonly F[],
  id: string,
  quantas = 2,
): string[] {
  const i = falas.findIndex((f) => f.id === id);
  return falas
    .slice(0, i < 0 ? undefined : i)
    .filter((f) => !f.parcial && f.original.trim())
    .slice(-quantas)
    .map((f) => f.original.trim());
}

/**
 * O FIM DO TEXTO QUE CABE em `max` letras, sem partir palavra. Na tira só há uma ou duas linhas: vale o que acabou de ser dito, e as
 * reticências dizem que houve mais antes.
 */
export function fimQueCabe(texto: string, max: number): string {
  const s = texto.trim();
  if (s.length <= max) return s;
  const corte = s.slice(s.length - max);
  const espaco = corte.search(/\s/);
  return `… ${(espaco < 0 || espaco > max * 0.4 ? corte : corte.slice(espaco)).trim()}`;
}

/**
 * QUAL FALA DA PESSOA ocupa o "Diga assim". A última, menos num caso: ela acabou de ler a frase em voz alta, e o microfone ouviu a
 * leitura. Essa fala já está no idioma da conversa e não pode apagar a frase que ela está lendo.
 */
export function minhaFalaDaVez<F extends { lado: 'eles' | 'voce'; lang?: string }>(
  falas: readonly F[],
  langDaPessoa: string,
): F | null {
  const minhas = falas.filter((f) => f.lado === 'voce').slice(-3);
  const doIdiomaDela = minhas.filter((f) => !f.lang || baseLang(f.lang) === baseLang(langDaPessoa));
  return doIdiomaDela.at(-1) ?? minhas.at(-1) ?? null;
}

/**
 * DE QUEM É CADA FALA DO MICROFONE. Com o som do computador ligado, o microfone é a pessoa. Só com o microfone ele ouve a sala
 * inteira: aí é da pessoa o que está no idioma DELA (é o que se traduz para dizer), e o resto é dos outros.
 */
export function comVozCerta<F extends { lado: 'eles' | 'voce'; lang?: string }>(
  falas: F[],
  comSomDoComputador: boolean,
  langDaPessoa: string,
): F[] {
  if (comSomDoComputador) return falas;
  return falas.map((f) =>
    f.lado === 'voce' && (!f.lang || baseLang(f.lang) !== baseLang(langDaPessoa)) ? { ...f, lado: 'eles' as const } : f,
  );
}
