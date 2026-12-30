/**
 * O JEITO DE CADA TEMA SE MEXER (openspec `movimento-por-tema`). Uma tabela só, pura: quem desenha (o palco das partículas, a
 * troca de tela, a marca do menu, a carta, a resposta, a narração, a página) pergunta a ela, e nenhuma peça conhece tema nenhum.
 *
 * Um jeito são OITO PEÇAS, que a pessoa também troca uma a uma em "Monte o seu" (tela Estilo), mais o que é só do tema: o passo
 * da troca de tela e a física das partículas.
 */

/** As opções de cada peça. A ordem de `transformacao` e a de `grao` são os números que o shader conhece (`palco/motor.js`). */
export const OPCOES_DO_JEITO = {
  /** Como um desenho de partículas vira outro. */
  transformacao: [
    'fluxo',
    'redemoinho',
    'desmorona',
    'varredura',
    'explosao',
    'onda',
    /* só no motor de formas (`lib/sinal/forma/`); o de antes as leva como `fluxo` */
    'dobra',
    'chuva',
    'pincelada',
  ],
  /** Do que as partículas são feitas. */
  grao: [
    'ponto',
    'traco',
    'pixel',
    'letra',
    'bolha',
    'tinta',
    'folha',
    'estrela',
    'risco',
    'hachura',
    'listra',
    /* os dos temas em bolinhas */
    'lasca',
    'migalha',
    'floco',
    'areia',
    'sulco',
    'luz',
    'dobra',
    'quadro',
  ],
  /** Como uma tela dá lugar à outra. */
  tela: ['sobe', 'lado', 'abre', 'circulo', 'faixa'],
  /** Como a marca do menu vai de um nome ao outro. */
  marca: ['desliza', 'elastica', 'salta', 'onda'],
  /** O acerto e o erro. */
  resposta: ['respingo', 'anel', 'tinta', 'carimbo'],
  /** Para onde vai a carta que já recebeu a nota. */
  carta: ['direcao', 'guarda', 'ladrilho', 'conta'],
  /** Como o texto acompanha a voz. */
  narracao: ['desenrola', 'palavra', 'bolinha', 'foco', 'risco'],
  /** Como a página do livro vira. */
  pagina: ['desliza', 'folha', 'pilha', 'linhas'],
} as const;

export type PecaDoJeito = keyof typeof OPCOES_DO_JEITO;
export type OpcaoDe<P extends PecaDoJeito> = (typeof OPCOES_DO_JEITO)[P][number];
export type Pecas = { [P in PecaDoJeito]: OpcaoDe<P> };
export const PECAS_DO_JEITO = Object.keys(OPCOES_DO_JEITO) as PecaDoJeito[];

/** O passo da troca de tela: quanto do tempo da casa ela leva e a curva. */
export const PASSOS = {
  firme: { vezes: 1, curva: 'cubic-bezier(.22, 1, .36, 1)' },
  seco: { vezes: 0.8, curva: 'cubic-bezier(.2, .9, .2, 1)' },
  macio: { vezes: 1.2, curva: 'cubic-bezier(.32, .72, 0, 1)' },
  /** Aos saltos, como jogo antigo. */
  saltos: { vezes: 1, curva: 'steps(8, end)' },
} as const;

/** k: rapidez da mola; c: amortecimento; w: o quanto o ponto passeia; f: força da mão; u: o quanto flutua para cima. */
type FisicaDoGrao = Record<'k' | 'c' | 'w' | 'f' | 'u', number>;
export interface JeitoDoTema extends Pecas {
  passo: keyof typeof PASSOS;
  /** O tamanho do grão em relação ao da casa. */
  escala: number;
  fisica: FisicaDoGrao;
}

const FISICA: FisicaDoGrao = { k: 38, c: 7.2, w: 0.22, f: 3.2, u: 0 };

/** O jeito de antes desta tabela: vale fora do desenho do Sinal e no tema de cores próprias, que não tem história para contar. */
export const JEITO_DA_CASA: JeitoDoTema = {
  transformacao: 'fluxo',
  grao: 'ponto',
  tela: 'sobe',
  carta: 'direcao',
  resposta: 'respingo',
  marca: 'desliza',
  narracao: 'desenrola',
  pagina: 'desliza',
  passo: 'firme',
  escala: 1,
  fisica: FISICA,
};
const jeito = (j: Partial<Omit<JeitoDoTema, 'fisica'>> & { fisica?: Partial<FisicaDoGrao> }): JeitoDoTema => ({
  ...JEITO_DA_CASA,
  ...j,
  fisica: { ...FISICA, ...j.fisica },
});

export const JEITO_DOS_TEMAS: Readonly<Record<string, JeitoDoTema>> = {
  /* o som é o assunto: tudo passa por uma onda */
  sinal: jeito({ transformacao: 'onda', marca: 'onda' }),
  /* barro e carimbo */
  babel: jeito({
    transformacao: 'desmorona',
    tela: 'abre',
    resposta: 'carimbo',
    narracao: 'risco',
    pagina: 'folha',
    fisica: { k: 46 },
  }),
  /* a luz que entra pela fresta e varre a parede */
  linear: jeito({
    transformacao: 'varredura',
    grao: 'traco',
    tela: 'lado',
    resposta: 'tinta',
    marca: 'elastica',
    narracao: 'foco',
    passo: 'macio',
    fisica: { k: 30, c: 6 },
  }),
  /* sem enfeite: reto e depressa */
  vercel: jeito({
    tela: 'lado',
    resposta: 'tinta',
    narracao: 'risco',
    pagina: 'linhas',
    passo: 'seco',
    escala: 0.86,
    fisica: { k: 64, c: 11, w: 0.08 },
  }),
  /* tudo pula e é macio */
  mochi: jeito({
    transformacao: 'explosao',
    grao: 'bolha',
    tela: 'circulo',
    carta: 'guarda',
    marca: 'salta',
    narracao: 'bolinha',
    pagina: 'pilha',
    passo: 'macio',
    fisica: { k: 22, c: 5 },
  }),
  /* carvão que se esfarela sobre o caderno */
  notion: jeito({
    transformacao: 'desmorona',
    grao: 'tinta',
    carta: 'guarda',
    resposta: 'tinta',
    pagina: 'folha',
    escala: 0.9,
    fisica: { k: 30, c: 7 },
  }),
  /* a máquina do relógio: gira, conta e fecha no lugar */
  premium: jeito({
    transformacao: 'redemoinho',
    tela: 'circulo',
    carta: 'conta',
    resposta: 'anel',
    marca: 'elastica',
    narracao: 'risco',
    pagina: 'folha',
    passo: 'macio',
    escala: 0.92,
    fisica: { k: 34, c: 8, w: 0.12 },
  }),
  custom: JEITO_DA_CASA,
  /* a cortina de luz que passa no alto */
  aurora: jeito({
    transformacao: 'varredura',
    grao: 'tinta',
    carta: 'ladrilho',
    resposta: 'anel',
    marca: 'onda',
    narracao: 'foco',
    pagina: 'linhas',
    passo: 'macio',
    fisica: { k: 18, c: 4.6, w: 0.36 },
  }),
  /* a estação mal sintonizada, o ponteiro que corre */
  radio: jeito({
    transformacao: 'onda',
    grao: 'listra',
    tela: 'lado',
    carta: 'guarda',
    resposta: 'anel',
    marca: 'elastica',
    narracao: 'palavra',
    fisica: { k: 52 },
  }),
  /* caneta, carimbo e folha */
  papel: jeito({
    transformacao: 'varredura',
    grao: 'hachura',
    tela: 'abre',
    carta: 'guarda',
    resposta: 'carimbo',
    pagina: 'folha',
    fisica: { k: 24, c: 6, w: 0.24 },
  }),
  /* folhas no vento */
  jardim: jeito({
    transformacao: 'desmorona',
    grao: 'folha',
    carta: 'ladrilho',
    marca: 'salta',
    narracao: 'palavra',
    pagina: 'pilha',
    passo: 'macio',
    fisica: { k: 22, c: 4.8, w: 0.4 },
  }),
  /* gira como água e abre em círculo a partir da gota */
  agua: jeito({
    transformacao: 'redemoinho',
    grao: 'bolha',
    tela: 'circulo',
    marca: 'onda',
    narracao: 'bolinha',
    passo: 'macio',
    fisica: { k: 14, c: 3, w: 0.4, f: 6, u: 0.3 },
  }),
  /* o letreiro que varre e falha */
  neon: jeito({
    transformacao: 'varredura',
    grao: 'risco',
    tela: 'faixa',
    carta: 'ladrilho',
    resposta: 'tinta',
    marca: 'elastica',
    narracao: 'risco',
    pagina: 'linhas',
    passo: 'seco',
    fisica: { k: 26, c: 4, w: 0.4, f: 4.5 },
  }),
  /* jogo antigo: explode em quadradinhos e anda aos saltos */
  fliperama: jeito({
    transformacao: 'explosao',
    grao: 'pixel',
    tela: 'faixa',
    carta: 'ladrilho',
    resposta: 'carimbo',
    marca: 'salta',
    narracao: 'bolinha',
    pagina: 'pilha',
    passo: 'saltos',
    fisica: { k: 80, c: 13, w: 0.02 },
  }),
  /* o céu que gira em volta do polo */
  observatorio: jeito({
    transformacao: 'redemoinho',
    grao: 'estrela',
    tela: 'circulo',
    carta: 'conta',
    resposta: 'anel',
    narracao: 'foco',
    pagina: 'linhas',
    passo: 'macio',
    fisica: { k: 16, c: 4, w: 0.26 },
  }),
  /* ── os temas em bolinhas (openspec `temas-em-bolinhas`) ── */
  /* a goiva: corte seco, impressão e varal */
  cordel: jeito({
    transformacao: 'varredura',
    grao: 'lasca',
    tela: 'faixa',
    carta: 'guarda',
    resposta: 'carimbo',
    marca: 'salta',
    narracao: 'palavra',
    pagina: 'pilha',
    passo: 'seco',
    fisica: { k: 58, c: 10, w: 0.06 },
  }),
  /* o apagador passa e a aula recomeça */
  giz: jeito({
    transformacao: 'desmorona',
    grao: 'migalha',
    tela: 'lado',
    carta: 'conta',
    resposta: 'anel',
    narracao: 'risco',
    pagina: 'linhas',
    fisica: { k: 40, c: 8, w: 0.1 },
  }),
  /* cai devagar e assenta */
  neve: jeito({
    transformacao: 'desmorona',
    grao: 'floco',
    tela: 'circulo',
    carta: 'ladrilho',
    marca: 'onda',
    narracao: 'foco',
    pagina: 'folha',
    passo: 'macio',
    fisica: { k: 15, c: 4.4, w: 0.42 },
  }),
  /* o vento leva de um lado ao outro */
  areia: jeito({
    transformacao: 'varredura',
    grao: 'areia',
    tela: 'lado',
    resposta: 'tinta',
    marca: 'onda',
    pagina: 'linhas',
    passo: 'macio',
    fisica: { k: 20, c: 5, w: 0.34 },
  }),
  /* tudo gira em volta do eixo */
  vinil: jeito({
    transformacao: 'redemoinho',
    grao: 'sulco',
    tela: 'abre',
    carta: 'guarda',
    resposta: 'anel',
    marca: 'elastica',
    pagina: 'pilha',
    fisica: { k: 36, c: 7, w: 0.14 },
  }),
  /* apaga aqui, acende ali */
  vagalume: jeito({
    transformacao: 'explosao',
    grao: 'luz',
    tela: 'circulo',
    carta: 'conta',
    marca: 'salta',
    narracao: 'bolinha',
    pagina: 'linhas',
    passo: 'macio',
    fisica: { k: 13, c: 3.6, w: 0.5 },
  }),
  /* dobra, vinca e desdobra */
  origami: jeito({
    transformacao: 'dobra',
    grao: 'dobra',
    tela: 'abre',
    carta: 'ladrilho',
    resposta: 'carimbo',
    marca: 'elastica',
    narracao: 'foco',
    pagina: 'folha',
    passo: 'seco',
    fisica: { k: 44, c: 8, w: 0.12 },
  }),
  /* o rolo que corre, quadro a quadro */
  cinema: jeito({
    transformacao: 'onda',
    grao: 'quadro',
    tela: 'faixa',
    carta: 'direcao',
    resposta: 'tinta',
    marca: 'desliza',
    narracao: 'palavra',
    pagina: 'linhas',
    passo: 'saltos',
    fisica: { k: 60, c: 10, w: 0.05 },
  }),
  /* ── os temas em forma (openspec `temas-em-forma`) ── */
  noite: jeito({
    transformacao: 'pincelada',
    grao: 'risco',
    tela: 'abre',
    resposta: 'anel',
    marca: 'onda',
    pagina: 'linhas',
    passo: 'macio',
    fisica: { k: 20, c: 5, w: 0.3 },
  }),
  onda: jeito({
    transformacao: 'onda',
    grao: 'traco',
    tela: 'lado',
    marca: 'onda',
    narracao: 'risco',
    passo: 'macio',
    fisica: { k: 20, c: 5, w: 0.3 },
  }),
  ninfeia: jeito({
    grao: 'bolha',
    tela: 'circulo',
    carta: 'guarda',
    resposta: 'anel',
    marca: 'onda',
    narracao: 'bolinha',
    pagina: 'folha',
    passo: 'macio',
    fisica: { k: 20, c: 5, w: 0.3 },
  }),
  klimt: jeito({
    transformacao: 'redemoinho',
    grao: 'quadro',
    tela: 'abre',
    carta: 'conta',
    resposta: 'tinta',
    marca: 'elastica',
    narracao: 'risco',
    pagina: 'folha',
    passo: 'macio',
    fisica: { k: 20, c: 5, w: 0.3 },
  }),
  aguaviva: jeito({
    grao: 'luz',
    tela: 'circulo',
    carta: 'guarda',
    marca: 'elastica',
    narracao: 'foco',
    passo: 'macio',
    fisica: { k: 20, c: 5, w: 0.3 },
  }),
  saturno: jeito({
    transformacao: 'redemoinho',
    grao: 'estrela',
    tela: 'circulo',
    carta: 'conta',
    resposta: 'anel',
    marca: 'elastica',
    narracao: 'foco',
    pagina: 'folha',
    passo: 'macio',
    fisica: { k: 20, c: 5, w: 0.3 },
  }),
  brasa: jeito({
    transformacao: 'desmorona',
    grao: 'lasca',
    carta: 'ladrilho',
    resposta: 'tinta',
    marca: 'salta',
    pagina: 'folha',
    fisica: { k: 40, c: 8, w: 0.12 },
  }),
  chuva: jeito({
    transformacao: 'chuva',
    grao: 'tinta',
    marca: 'onda',
    narracao: 'bolinha',
    pagina: 'linhas',
    passo: 'macio',
    fisica: { k: 20, c: 5, w: 0.3 },
  }),
  vitral: jeito({
    transformacao: 'dobra',
    grao: 'dobra',
    tela: 'abre',
    carta: 'ladrilho',
    resposta: 'anel',
    marca: 'elastica',
    narracao: 'foco',
    pagina: 'folha',
    fisica: { k: 40, c: 8, w: 0.12 },
  }),
  borboleta: jeito({
    transformacao: 'dobra',
    grao: 'folha',
    tela: 'abre',
    carta: 'ladrilho',
    marca: 'salta',
    narracao: 'palavra',
    pagina: 'folha',
    passo: 'macio',
    fisica: { k: 20, c: 5, w: 0.3 },
  }),
};

const existe = <P extends PecaDoJeito>(peca: P, valor: unknown): valor is OpcaoDe<P> =>
  (OPCOES_DO_JEITO[peca] as readonly unknown[]).includes(valor);

/** Só o que esta versão conhece: uma escolha guardada que não existe mais volta a ser a do tema. */
export function lerPecas(bruto: unknown): Partial<Pecas> {
  if (!bruto || typeof bruto !== 'object') return {};
  return Object.fromEntries(
    PECAS_DO_JEITO.map((p) => [p, (bruto as Record<string, unknown>)[p]]).filter(([p, v]) =>
      existe(p as PecaDoJeito, v),
    ),
  );
}

/** O jeito que vale: o do tema, com as peças que a pessoa escolheu por cima. */
export const jeitoDe = (tema: string | undefined, escolhidas: Partial<Pecas> = {}): JeitoDoTema => ({
  ...(JEITO_DOS_TEMAS[tema ?? ''] ?? JEITO_DA_CASA),
  ...escolhidas,
});
