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
interface TemaEmForma {
  repouso: Repouso;
  objetos: Record<Exclude<Momento, 'som'>, NomeDoDesenho>;
}

/** OS OBJETOS DE CADA TEMA, tirados do acervo do próprio Frasy. A forma principal é o arquivo de mesmo nome em `formas/`. */
export const TEMAS_EM_FORMA: Readonly<Record<string, TemaEmForma>> = {
  sinal: {
    repouso: 'quieto',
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
