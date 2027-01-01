/**
 * O QUE CADA PLANO DA v4 TEM, EM PALAVRAS — a fonte única do texto que a tela de Planos do app
 * (`components/views/planos/quatroPlanos.ts`) e a página pública `/planos` (`scripts/site/planosDoSite.ts`)
 * mostram. Antes cada uma escrevia o seu, e o site prometia o que o app dizia "em breve" (voz natural com a
 * flag `voz_natural` desligada) e números que o app não mostra.
 *
 * Puro: devolve as frases em português com os números à parte (`valores`). O app passa cada frase pelo
 * `t()` (o português é a chave do catálogo) e formata os números no idioma da pessoa; o site formata em
 * pt-BR. O número vem sempre da matriz (`planos.ts`), nunca escrito aqui.
 *
 * Só promete o que existe: item cuja flag está desligada sai com `emBreve` (o app desenha o relógio; o site
 * escreve "em breve").
 */
import {
  AMOSTRA_DE_IA,
  CREDITOS_DE_USO,
  definicaoDaV5,
  FRANQUIA_DE_ALIVIO,
  horasDeTranscricao,
  horasDoUsoJusto,
  PLAN_MATRIX,
  type PlanoDeAssinatura,
} from './planos';

/** Uma frase do catálogo e os números que entram nela (`{horas}`, `{n}`…). */
export interface Frase {
  texto: string;
  valores?: Record<string, number>;
}

export interface ItemDoPlano {
  /** Deixa o plano de cima trocar o item do de baixo com o mesmo tema. */
  tema: string;
  texto: Frase;
  /** A letra miúda; mais de uma frase vai junta, separada por " · ". */
  nota?: Frase[];
  /** Ainda não existe para ninguém: o item diz "em breve". */
  emBreve?: boolean;
}

/** As flags que mudam o que se promete. */
interface FlagsDaVitrine {
  /** `ia_de_estudo`: explicação da frase e resumo da sessão existem (e a amostra do Grátis). */
  iaDeEstudo: boolean;
  /** `voz_natural`: a voz neural chega a quem tem o plano. */
  vozNatural: boolean;
  /** `anuncios`: o Grátis tem anúncio, então "sem anúncios" é um benefício. */
  comAnuncios: boolean;
  /** `nuvem_gratuita_alivio`: o Grátis tem horas de nuvem no aparelho fraco; desligada, nada se promete. */
  comAlivio?: boolean;
  /** `creditos_de_uso`: os créditos existem; sem ela o Plus não promete a mesada (planos v5, D8). */
  creditosDeUso?: boolean;
}

/** Os planos da v4 que a vitrine descreve item a item. */
type PlanoDaVitrine = 'gratis' | 'essencial' | 'plus' | 'familia' | 'pro4';

/** Quantas pessoas cabem na Família ("até 4" da spec dos planos v4). */
export const PESSOAS_NA_FAMILIA = 4;

/** Horas com uma casa decimal, como a tela mostra. */
const horas = (segundos: number | null): number => (segundos === null ? 0 : Math.round((segundos / 3600) * 10) / 10);

/**
 * As horas de nuvem do Grátis para aparelho fraco (a franquia de alívio), com DUAS casas: os 45 min viram "0,75 h", e a uma casa
 * da tela virariam "0,8 h", mais do que a pessoa tem.
 */
export const horasDoAlivioDoGratis = (): number => Math.round((FRANQUIA_DE_ALIVIO.sttSegundosMes / 3600) * 100) / 100;

export function itensDaVitrine(id: PlanoDaVitrine, f: FlagsDaVitrine): ItemDoPlano[] {
  if (id === 'gratis')
    return [
      {
        tema: 'legenda',
        texto: { texto: 'Legenda bilíngue no aparelho, sem limite' },
        nota: [{ texto: 'com o modelo Preciso nos aparelhos que o rodam' }],
      },
      { tema: 'jogos', texto: { texto: 'Jogos, vocabulário e revisão' } },
      { tema: 'biblioteca', texto: { texto: 'Cartões, leitura, biblioteca e Anki' } },
      ...(f.iaDeEstudo
        ? [
            {
              tema: 'amostra-ia',
              texto: {
                texto: 'Amostra da IA: {explicacoes} explicações por dia e {resumos} resumo por semana',
                valores: { explicacoes: AMOSTRA_DE_IA.explicacoesDia, resumos: AMOSTRA_DE_IA.resumosSemana },
              },
            },
          ]
        : []),
      ...(f.comAlivio
        ? [
            {
              tema: 'nuvem' as const,
              texto: {
                texto: 'Nuvem: até {horas} h por mês, para aparelho fraco, quando disponível',
                valores: { horas: horasDoAlivioDoGratis() },
              },
            },
          ]
        : []),
    ];
  if (id === 'pro4')
    return [
      {
        tema: 'conversa',
        texto: { texto: 'Conversa por voz com um tutor, a partir da cena' },
        nota: [{ texto: 'com pronúncia e intérprete automático; só para adultos no começo' }],
        emBreve: true,
      },
    ];
  /* O Plus na v4; na v5 também o Essencial e a Família (a matriz ativa responde por cada um). */
  const plano: 'essencial' | 'plus' | 'familia' = id;
  const { entitlements: e, quotas: q } = PLAN_MATRIX[plano];
  const dia = horasDoUsoJusto(plano);
  const porNivel = q.nuvemPorNivelSegundosMes;
  const voz = e.vozNatural ? q.vozCaracteresMes : null;
  return [
    ...(e.traducaoNuance
      ? [
          {
            tema: 'nuance',
            texto: { texto: 'Nuance, polir a sessão e glossário' },
            nota: [{ texto: 'outras formas de dizer, formal ou informal' }],
          },
        ]
      : []),
    ...(e.managedCloudLlm
      ? [
          {
            tema: 'tutor',
            texto: { texto: 'Tutor de IA por texto (iChat)' },
            nota: [{ texto: 'sobre o seu material' }],
          },
        ]
      : []),
    ...(voz
      ? [
          {
            tema: 'voz',
            texto: { texto: 'Voz natural para ouvir as frases' },
            nota: [{ texto: 'até {mil} mil caracteres por mês', valores: { mil: Math.round(voz / 1000) } }],
            ...(f.vozNatural ? {} : { emBreve: true }),
          },
        ]
      : []),
    ...(plano === 'familia'
      ? [
          {
            tema: 'pessoas',
            texto: { texto: 'Para até {n} pessoas da casa', valores: { n: PESSOAS_NA_FAMILIA } },
            nota: [{ texto: 'a nuvem e a voz são divididas entre todos' }],
          },
        ]
      : []),
    porNivel
      ? {
          /* v5: a nuvem é por nível (rápida, nuance, polimento); o teto do dia vai ao lado (CDC, art. 6º, III). */
          tema: 'nuvem',
          texto: { texto: '{horas} h de tradução rápida na nuvem por mês', valores: { horas: horas(porNivel.rapida) } },
          nota: [
            ...(porNivel.nuance > 0
              ? [
                  {
                    texto: 'e {nuance} h com nuance e {polimento} h de polimento da sessão',
                    valores: { nuance: horas(porNivel.nuance), polimento: horas(porNivel.polimento) },
                  },
                ]
              : []),
            ...(dia === null ? [] : [{ texto: 'até {dia} h por dia', valores: { dia } }]),
          ],
        }
      : {
          tema: 'nuvem',
          texto: { texto: '{horas} h de nuvem por mês', valores: { horas: horasDeTranscricao(plano) ?? 0 } },
          /* O teto do dia vai AO LADO das horas do mês (CDC, art. 6º, III: a limitação não se esconde). */
          nota: [
            { texto: 'no nível Precisão, para o áudio difícil' },
            ...(dia === null ? [] : [{ texto: 'até {dia} h por dia', valores: { dia } }]),
          ],
        },
    ...(plano === 'plus' && porNivel && f.creditosDeUso === true
      ? [
          {
            tema: 'creditos',
            texto: { texto: '{n} créditos de uso por mês', valores: { n: CREDITOS_DE_USO.mesadaPlus } },
            nota: [{ texto: 'não vencem; você escolhe quando usar' }],
          },
        ]
      : []),
    ...(f.comAnuncios && e.semAnuncios
      ? [
          {
            tema: 'anuncios',
            texto: { texto: 'Sem anúncios' },
            nota: [{ texto: 'nenhum espaço patrocinado, intersticial ou faixa' }],
          },
        ]
      : []),
    {
      tema: 'contexto',
      texto: { texto: 'Explicação da frase no contexto' },
      nota: [{ texto: 'por que essa tradução, gramática, formal ou informal, gíria' }],
      ...(f.iaDeEstudo ? {} : { emBreve: true }),
    },
    {
      tema: 'resumo',
      texto: { texto: 'Resumo da sessão que vira cartões' },
      nota: [{ texto: 'com a frase da cena' }],
      ...(f.iaDeEstudo ? {} : { emBreve: true }),
    },
  ];
}

/** Horas de voz natural por mês: ~15 caracteres por segundo (D8). */
const CARACTERES_DE_VOZ_POR_HORA = 54_000;

/**
 * A FRASE DE CADA PLANO v5, MONTADA PELO QUE ESTÁ LIGADO (openspec `economia-de-uso`, tarefa 2.4, D8): o Plus não promete voz
 * natural com `voz_natural` desligada, nem créditos com `creditos_de_uso` desligada. Os números são da matriz v5 (nunca escritos
 * aqui). Uma frase por combinação, para a tradução ficar inteira no catálogo.
 */
export function fraseDoPlanoV5(
  id: 'essencial' | 'plus' | 'familia',
  f: { vozNatural: boolean; creditosDeUso: boolean },
): Frase {
  const q = definicaoDaV5(id).quotas;
  const n = q.nuvemPorNivelSegundosMes;
  const rapida = horas(n?.rapida ?? 0);
  if (id === 'essencial')
    return {
      texto: 'Sem anúncios, Ao vivo no aparelho sem limite e {rapida} h por mês de tradução rápida na nuvem.',
      valores: { rapida },
    };
  const valores = {
    rapida,
    nuance: horas(n?.nuance ?? 0),
    polimento: horas(n?.polimento ?? 0),
    voz: Math.round(((q.vozCaracteresMes ?? 0) / CARACTERES_DE_VOZ_POR_HORA) * 10) / 10,
    creditos: CREDITOS_DE_USO.mesadaPlus,
    pessoas: PESSOAS_NA_FAMILIA,
  };
  if (id === 'familia')
    return f.vozNatural
      ? {
          texto:
            'Até {pessoas} pessoas da casa, sem anúncios, com {rapida} h de nuvem rápida, {nuance} h com nuance e {voz} h de voz natural divididas entre todos.',
          valores,
        }
      : {
          texto:
            'Até {pessoas} pessoas da casa, sem anúncios, com {rapida} h de nuvem rápida e {nuance} h com nuance divididas entre todos.',
          valores,
        };
  if (f.vozNatural && f.creditosDeUso)
    return {
      texto:
        'Para quem usa muito: {rapida} h de tradução rápida, {nuance} h com nuance (gíria, tom, contexto), {polimento} h de polimento da sessão, {voz} h de voz natural e {creditos} créditos por mês.',
      valores,
    };
  if (f.vozNatural)
    return {
      texto:
        'Para quem usa muito: {rapida} h de tradução rápida, {nuance} h com nuance (gíria, tom, contexto), {polimento} h de polimento da sessão e {voz} h de voz natural por mês.',
      valores,
    };
  if (f.creditosDeUso)
    return {
      texto:
        'Para quem usa muito: {rapida} h de tradução rápida, {nuance} h com nuance (gíria, tom, contexto), {polimento} h de polimento da sessão e {creditos} créditos por mês.',
      valores,
    };
  return {
    texto:
      'Para quem usa muito: {rapida} h de tradução rápida, {nuance} h com nuance (gíria, tom, contexto) e {polimento} h de polimento da sessão por mês.',
    valores,
  };
}

/** Os planos que a v5 vende (a vitrine e o site mostram estes, com o Grátis). */
export const PLANOS_DA_V5: readonly Extract<PlanoDeAssinatura, 'essencial' | 'plus' | 'familia'>[] = [
  'essencial',
  'plus',
  'familia',
];

/** "Para quem" de cada plano da v4 (o cartão do app e a página pública dizem o mesmo). */
export const PARA_QUEM_DA_V4 = {
  plus: 'Para quem quer transformar o que assiste em estudo, com tutor, Nuance e nuvem para o áudio difícil.',
  pro4: 'Para quem quer praticar falando com um tutor de voz. Só para adultos no começo.',
} as const;

/**
 * Os planos "em breve" da v4, numa linha cada: o mesmo texto no app e no site, SEM preço (o que não se
 * vende não anuncia valor).
 */
export const EM_BREVE_DA_V4: Record<'familia' | 'pro4', { resumo: Frase; detalhe: string }> = {
  familia: {
    resumo: { texto: 'para até {n} pessoas', valores: { n: PESSOAS_NA_FAMILIA } },
    detalhe: 'Um perfil para cada pessoa e o responsável cuidando da conta, sem ver o que foi ouvido.',
  },
  pro4: {
    resumo: { texto: 'conversa por voz com um tutor' },
    detalhe: PARA_QUEM_DA_V4.pro4,
  },
};

/** Monta a frase com os números já formatados (`numero` decide vírgula e idioma). */
export function montarFrase(
  f: Frase,
  traduzir: (texto: string, valores?: Record<string, string>) => string,
  numero: (n: number) => string,
): string {
  if (!f.valores) return traduzir(f.texto);
  const valores: Record<string, string> = {};
  for (const [k, v] of Object.entries(f.valores)) valores[k] = numero(v);
  return traduzir(f.texto, valores);
}
