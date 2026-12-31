import type { ObjetoDoSinal } from '../cenas';
import type { NomeDoDesenho } from '../desenhos';

/** O que o app está dizendo agora. `som` é a forma do tema, com a voz passando por ela. */
export type Momento = 'som' | 'emDia' | 'vazio' | 'ouvir' | 'ler' | 'jogar';

/** Como vive, em repouso, o que é desenho ou palavra. A ordem é o número que o programa da placa conhece (`comum.vert.glsl`). */
const REPOUSO = [
  'quieto',
  'ondula',
  'cintila',
  'esfarela',
  'letreiro',
  'quadradinho',
  'brisa',
  'pincelada',
  'reflexo',
] as const;
type Repouso = (typeof REPOUSO)[number];
/** O que a forma faz de tempos em tempos, sozinha. A ordem, a partir de 1, é a do programa da placa (`principal.vert.glsl`). */
const ATOS = ['sopro', 'pulso', 'floresce', 'cometa', 'dispersa', 'vira', 'brilho', 'chove'] as const;
export type Ato = (typeof ATOS)[number];
export const numeroDoAto = (a: Ato): number => ATOS.indexOf(a) + 1;
/** Quanto dura cada um, em segundos. */
export const DURA: Readonly<Record<Ato, number>> = {
  sopro: 2.6,
  pulso: 2.2,
  floresce: 4.2,
  cometa: 3,
  dispersa: 4.4,
  vira: 3.4,
  brilho: 2.4,
  chove: 3.6,
};
interface TemaEmForma {
  repouso: Repouso;
  /** Os atos deste tema, na ordem em que se revezam. */
  atos: readonly Ato[];
  objetos: Record<Exclude<Momento, 'som'>, NomeDoDesenho>;
}

/** OS OBJETOS DE CADA TEMA, tirados do acervo do próprio Frasy. A forma principal é o arquivo de mesmo nome em `formas/`. */
export const TEMAS_EM_FORMA: Readonly<Record<string, TemaEmForma>> = {
  sinal: {
    repouso: 'quieto',
    atos: ['pulso', 'cometa', 'sopro', 'floresce'],
    objetos: {
      emDia: 'palavra:749',
      vazio: 'objeto:microfone',
      ouvir: 'objeto:fone',
      ler: 'objeto:livro',
      jogar: 'objeto:controle',
    },
  },
  agua: {
    repouso: 'ondula',
    atos: ['pulso', 'floresce', 'dispersa'],
    objetos: {
      emDia: 'palavra:515',
      vazio: 'palavra:799',
      ouvir: 'palavra:10',
      ler: 'palavra:355',
      jogar: 'palavra:364',
    },
  },
  areia: {
    repouso: 'esfarela',
    atos: ['sopro', 'sopro', 'dispersa', 'brilho'],
    objetos: {
      emDia: 'palavra:324',
      vazio: 'palavra:774',
      ouvir: 'palavra:799',
      ler: 'palavra:319',
      jogar: 'palavra:759',
    },
  },
  jardim: {
    repouso: 'brisa',
    atos: ['sopro', 'floresce', 'brilho'],
    objetos: {
      emDia: 'palavra:292',
      vazio: 'palavra:42',
      ouvir: 'palavra:339',
      ler: 'palavra:291',
      jogar: 'palavra:358',
    },
  },
  vagalume: {
    repouso: 'cintila',
    atos: ['cometa', 'pulso', 'dispersa'],
    objetos: {
      emDia: 'palavra:370',
      vazio: 'palavra:20',
      ouvir: 'palavra:1041',
      ler: 'palavra:18',
      jogar: 'palavra:354',
    },
  },
  neve: {
    repouso: 'cintila',
    atos: ['sopro', 'vira', 'brilho', 'chove'],
    objetos: {
      emDia: 'palavra:763',
      vazio: 'palavra:18',
      ouvir: 'palavra:11',
      ler: 'palavra:854',
      jogar: 'palavra:366',
    },
  },
  aurora: {
    repouso: 'reflexo',
    atos: ['brilho', 'sopro', 'dispersa'],
    objetos: {
      emDia: 'palavra:313',
      vazio: 'palavra:16',
      ouvir: 'palavra:350',
      ler: 'palavra:769',
      jogar: 'palavra:1030',
    },
  },
  observatorio: {
    repouso: 'cintila',
    atos: ['cometa', 'floresce', 'pulso'],
    objetos: {
      emDia: 'palavra:304',
      vazio: 'palavra:303',
      ouvir: 'palavra:1144',
      ler: 'palavra:1217',
      jogar: 'palavra:417',
    },
  },
  linear: {
    repouso: 'reflexo',
    atos: ['brilho', 'vira', 'pulso'],
    objetos: {
      emDia: 'palavra:21',
      vazio: 'palavra:1164',
      ouvir: 'palavra:15',
      ler: 'palavra:204',
      jogar: 'palavra:516',
    },
  },
  vercel: {
    repouso: 'quieto',
    atos: ['vira', 'pulso', 'brilho'],
    objetos: {
      emDia: 'palavra:415',
      vazio: 'palavra:23',
      ouvir: 'palavra:902',
      ler: 'palavra:733',
      jogar: 'palavra:623',
    },
  },
  notion: {
    repouso: 'esfarela',
    atos: ['sopro', 'vira', 'dispersa'],
    objetos: {
      emDia: 'palavra:351',
      vazio: 'palavra:459',
      ouvir: 'palavra:14',
      ler: 'palavra:475',
      jogar: 'palavra:17',
    },
  },
  papel: {
    repouso: 'quieto',
    atos: ['brilho', 'dispersa', 'sopro'],
    objetos: {
      emDia: 'palavra:24',
      vazio: 'palavra:458',
      ouvir: 'palavra:678',
      ler: 'palavra:5',
      jogar: 'palavra:761',
    },
  },
  origami: {
    repouso: 'reflexo',
    atos: ['vira', 'sopro', 'brilho'],
    objetos: {
      emDia: 'palavra:947',
      vazio: 'palavra:16',
      ouvir: 'palavra:339',
      ler: 'palavra:620',
      jogar: 'palavra:759',
    },
  },
  giz: {
    repouso: 'esfarela',
    atos: ['dispersa', 'chove', 'sopro'],
    objetos: {
      emDia: 'palavra:266',
      vazio: 'palavra:881',
      ouvir: 'palavra:126',
      ler: 'palavra:731',
      jogar: 'palavra:372',
    },
  },
  cordel: {
    repouso: 'quieto',
    atos: ['pulso', 'vira', 'brilho'],
    objetos: {
      emDia: 'palavra:345',
      vazio: 'palavra:1050',
      ouvir: 'palavra:9',
      ler: 'palavra:5',
      jogar: 'palavra:344',
    },
  },
  babel: {
    repouso: 'esfarela',
    atos: ['cometa', 'chove', 'brilho'],
    objetos: {
      emDia: 'palavra:1229',
      vazio: 'palavra:44',
      ouvir: 'palavra:1057',
      ler: 'palavra:1216',
      jogar: 'palavra:461',
    },
  },
  vinil: {
    repouso: 'reflexo',
    atos: ['floresce', 'brilho', 'pulso'],
    objetos: {
      emDia: 'palavra:664',
      vazio: 'palavra:1172',
      ouvir: 'palavra:756',
      ler: 'palavra:1115',
      jogar: 'palavra:894',
    },
  },
  radio: {
    repouso: 'letreiro',
    atos: ['pulso', 'pulso', 'dispersa'],
    objetos: {
      emDia: 'palavra:899',
      vazio: 'palavra:446',
      ouvir: 'palavra:756',
      ler: 'palavra:455',
      jogar: 'palavra:674',
    },
  },
  cinema: {
    repouso: 'reflexo',
    atos: ['brilho', 'cometa', 'dispersa'],
    objetos: {
      emDia: 'palavra:424',
      vazio: 'palavra:879',
      ouvir: 'palavra:395',
      ler: 'palavra:5',
      jogar: 'palavra:931',
    },
  },
  fliperama: {
    repouso: 'quadradinho',
    atos: ['chove', 'pulso', 'brilho'],
    objetos: {
      emDia: 'objeto:trofeu',
      vazio: 'palavra:504',
      ouvir: 'palavra:474',
      ler: 'palavra:406',
      jogar: 'palavra:760',
    },
  },
  neon: {
    repouso: 'letreiro',
    atos: ['brilho', 'vira', 'cometa'],
    objetos: {
      emDia: 'palavra:1022',
      vazio: 'palavra:3',
      ouvir: 'palavra:897',
      ler: 'palavra:612',
      jogar: 'palavra:661',
    },
  },
  mochi: {
    repouso: 'ondula',
    atos: ['pulso', 'floresce', 'vira'],
    objetos: {
      emDia: 'palavra:1045',
      vazio: 'palavra:1162',
      ouvir: 'palavra:1154',
      ler: 'palavra:641',
      jogar: 'palavra:481',
    },
  },
  premium: {
    repouso: 'reflexo',
    atos: ['brilho', 'vira', 'floresce'],
    objetos: {
      emDia: 'palavra:793',
      vazio: 'palavra:1051',
      ouvir: 'palavra:896',
      ler: 'palavra:798',
      jogar: 'palavra:761',
    },
  },
  noite: {
    repouso: 'pincelada',
    atos: ['cometa', 'floresce', 'sopro'],
    objetos: {
      emDia: 'palavra:292',
      vazio: 'palavra:303',
      ouvir: 'palavra:384',
      ler: 'palavra:228',
      jogar: 'palavra:304',
    },
  },
  onda: {
    repouso: 'ondula',
    atos: ['sopro', 'pulso', 'dispersa'],
    objetos: {
      emDia: 'palavra:22',
      vazio: 'palavra:16',
      ouvir: 'palavra:316',
      ler: 'palavra:404',
      jogar: 'palavra:340',
    },
  },
  ninfeia: {
    repouso: 'ondula',
    atos: ['pulso', 'sopro', 'brilho'],
    objetos: {
      emDia: 'palavra:1070',
      vazio: 'palavra:293',
      ouvir: 'palavra:354',
      ler: 'palavra:7',
      jogar: 'palavra:340',
    },
  },
  klimt: {
    repouso: 'reflexo',
    atos: ['brilho', 'floresce', 'chove'],
    objetos: {
      emDia: 'palavra:291',
      vazio: 'palavra:514',
      ouvir: 'palavra:339',
      ler: 'palavra:185',
      jogar: 'palavra:293',
    },
  },
  aguaviva: {
    repouso: 'ondula',
    atos: ['pulso', 'dispersa', 'cometa'],
    objetos: {
      emDia: 'palavra:515',
      vazio: 'palavra:799',
      ouvir: 'palavra:10',
      ler: 'palavra:355',
      jogar: 'palavra:944',
    },
  },
  saturno: {
    repouso: 'cintila',
    atos: ['cometa', 'brilho', 'pulso'],
    objetos: {
      emDia: 'palavra:325',
      vazio: 'palavra:303',
      ouvir: 'palavra:902',
      ler: 'palavra:805',
      jogar: 'palavra:417',
    },
  },
  brasa: {
    repouso: 'brisa',
    atos: ['sopro', 'dispersa', 'pulso'],
    objetos: {
      emDia: 'palavra:313',
      vazio: 'palavra:907',
      ouvir: 'palavra:9',
      ler: 'palavra:769',
      jogar: 'palavra:906',
    },
  },
  chuva: {
    repouso: 'ondula',
    atos: ['chove', 'pulso', 'sopro'],
    objetos: {
      emDia: 'palavra:302',
      vazio: 'palavra:3',
      ouvir: 'palavra:311',
      ler: 'palavra:205',
      jogar: 'palavra:492',
    },
  },
  vitral: {
    repouso: 'reflexo',
    atos: ['brilho', 'vira', 'pulso'],
    objetos: {
      emDia: 'palavra:678',
      vazio: 'palavra:205',
      ouvir: 'palavra:749',
      ler: 'palavra:384',
      jogar: 'palavra:228',
    },
  },
  borboleta: {
    repouso: 'brisa',
    atos: ['sopro', 'vira', 'floresce'],
    objetos: {
      emDia: 'palavra:358',
      vazio: 'palavra:800',
      ouvir: 'palavra:359',
      ler: 'palavra:293',
      jogar: 'palavra:1026',
    },
  },
};
const DA_CASA = TEMAS_EM_FORMA.sinal;
export const doTema = (tema: string | undefined): TemaEmForma => TEMAS_EM_FORMA[tema ?? ''] ?? DA_CASA;
export const numeroDoRepouso = (tema: string | undefined): number => REPOUSO.indexOf(doTema(tema).repouso);

/** O que cada objeto genérico das telas quer dizer. Os outros (relógio, mala...) continuam sendo eles mesmos. */
export const DIZ: Partial<Record<ObjetoDoSinal, Momento>> = {
  trofeu: 'emDia',
  fone: 'ouvir',
  livro: 'ler',
  controle: 'jogar',
  baloes: 'som',
};

/* ── O DETALHE: em Ao vivo e na Conversa a cena é um selo, e uma paisagem inteira nesse tamanho vira borrão ─────────── */
type Detalhe = readonly [x: number, y: number, aumento: number, oval: number];
export const INTEIRA: Detalhe = [0, 0, 1, 0];
const DETALHES: Readonly<Record<string, Detalhe>> = {
  /* o redemoinho grande do céu */
  noite: [-0.1, 0.02, 1.7, 1.05],
  /* a ninfeia da frente e as folhas em volta */
  ninfeia: [-0.5, -0.42, 2.1, 1.25],
  /* a peônia, sem o resto do jardim */
  jardim: [0, 0, 1.5, 1.2],
  /* o guarda-chuva e a poça embaixo dele */
  chuva: [0.05, -0.02, 1.6, 1.15],
  /* o miolo da escada */
  vercel: [-0.01, -0.09, 1.4, 1.1],
  /* os letreiros, com o beco ao fundo */
  neon: [-0.1, 0.12, 1.4, 1.2],
  /* o alto da árvore */
  klimt: [0, 0.12, 1.3, 1.3],
};
/** A maioria das formas cabe inteira: só some para a beira. */
export const detalheDoTema = (tema: string): Detalhe => DETALHES[tema] ?? [0, 0, 1, 1.78];
