import type { NomeDoDesenho } from '../desenhos';

/**
 * A CENA VIVA DE UM TEMA (openspec `cena-viva-por-tema`): um lugar só, feito das próprias bolinhas, no lugar da onda genérica, dos
 * objetos genéricos e do cenário parado que ficava atrás deles.
 *
 * COMO ACRESCENTAR UM TEMA: crie `temas/<id do tema>.ts` com `export default` de uma `CenaViva`. É só isso: o motor, a tela Estilo e
 * o palco descobrem o arquivo pelo nome (`daVez.ts`), e enquanto ele não existe o tema continua com o cenário e os objetos de antes.
 * `temas/neve.ts` é o modelo. Tudo se mede em `f.u` (1 numa janela de 760 de altura) e nada guarda estado: a mesma folha com o
 * mesmo tempo sai igual, na tela, no cartão do tema e no teste.
 */

/** O que o app está dizendo agora. `som` é o lugar sem objeto, só com o som passando por ele. */
export type Momento = 'som' | 'emDia' | 'vazio' | 'ouvir' | 'ler' | 'jogar';
export const MOMENTOS: readonly Momento[] = ['som', 'emDia', 'vazio', 'ouvir', 'ler', 'jogar'];

/** 0 = a tinta (a cor da letra), 1 = o destaque do tema, 2 = a segunda cor dele. */
export type Cor = 0 | 1 | 2;

export interface Folha {
  readonly w: number;
  readonly h: number;
  /** A unidade: 1 numa janela de 760 de altura. */
  readonly u: number;
  /** O tempo da cena, em segundos. Parado, é sempre o mesmo. */
  readonly t: number;
  /** O som de agora (0 a 1). Em silêncio, 0: a cena respira sozinha, mas nunca finge que ouviu. */
  readonly som: number;
  /** O som de `s` segundos atrás: é com ele que o som ANDA pelo lugar. */
  eco(s: number): number;
  /** O lugar que a tela reservou para a cena: o centro e o tamanho. */
  readonly lugar: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  /** Onde fica o chão. Embaixo dele mora o texto. */
  readonly chao: number;
  /** O alto livre: abaixo do cabeçalho. */
  readonly topo: number;
  /** Para onde a pessoa olha (perto de -2 a 2): quem está mais perto anda mais. */
  readonly olhar: number;
  /** 1 = o objeto está chegando (ou já está aqui); -1 = está indo embora. */
  readonly indo: 1 | -1;
  /** Sobe a 1 quando a tela muda de momento e volta a 0 em cerca de um segundo: a agulha levanta, a rajada passa, a película corta. */
  readonly troca: number;
  /** 0 = só o lugar; 1 = há um objeto formado no meio dele. */
  readonly ocupado: number;
  readonly claro: boolean;
  /** Multiplica a força do que vier depois; quem mexe devolve. */
  forca: number;
  /** Uma bolinha. */
  p(x: number, y: number, r: number, cor?: Cor, forca?: number): void;
  /** Um clarão macio: janela acesa, lua, facho. Poucos por cena. */
  luz(x: number, y: number, r: number, cor?: Cor, forca?: number): void;
  /** O que está na frente esconde o que está atrás: desenhe da frente para o fundo e diga até onde cada coisa sobe. */
  cobre(x: number, y: number, meia?: number): void;
  escondido(x: number, y: number): boolean;
}

/** O que se ergue no meio do lugar: uma gravura do conjunto próprio do Frasy, ou uma palavra. */
export interface ObjetoDaCena {
  gravura?: NomeDoDesenho;
  escrita?: string;
  /** Altura em relação ao lugar reservado; o padrão é 1. */
  tamanho?: number;
  /** Está no ar (ou na água, ou na tela), e não de pé no chão. */
  solto?: boolean;
  /** Quanto sobe (positivo) além do pouso normal, em unidades. */
  sobe?: number;
}

/** Uma bolinha do objeto, já no lugar dela. O tema pode mexer nela: o peixe nada, a flor balança, a luz pisca. */
export interface Grao {
  x: number;
  y: number;
  r: number;
  a: number;
  cor: Cor;
}

export interface CenaViva {
  /** O chão, a bruma: o pouco que fica quando a tela mostra um desenho dela: ele pisa neste chão. */
  chao(f: Folha): void;
  /** O lugar inteiro, com o som passando por ele. */
  lugar(f: Folha): void;
  objetos: Readonly<Record<Exclude<Momento, 'som'>, ObjetoDaCena>>;
  /** Onde vive o que está solto, se não for o meio do lugar inteiro (a tela do cinema). */
  janela?(f: Folha): { readonly y: number; readonly w: number; readonly h: number };
  /** Onde pisa o que fica de pé, se não for logo à frente do chão (o selo do disco). */
  pe?(f: Folha): number;
  /** De que ponto do cenário nasce (e para onde volta) cada bolinha do objeto; `a` e `b` são sorteios de 0 a 1. */
  materia(f: Folha, a: number, b: number): readonly [x: number, y: number];
  /** Como a bolinha viaja da matéria (`mx`, `my`) até o lugar dela (`g.x`, `g.y`): `e` de 0 a 1. Sem isto, um arco comum a todos. */
  viaja?(f: Folha, g: Grao, mx: number, my: number, e: number, s: number): void;
  /** Quanto o objeto leva para se formar e para se desfazer, em segundos; o padrão é 1,7 e 0,8. */
  readonly tempos?: readonly [forma: number, desfaz: number];
  /** `x` e `y` em fração do objeto (-0,5 a 0,5; o pé é 0,5), `s` um sorteio da bolinha, `l` o tamanho dele em pixels. */
  mexe?(f: Folha, g: Grao, x: number, y: number, s: number, l: number): void;
}
