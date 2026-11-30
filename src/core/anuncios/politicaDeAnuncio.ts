/**
 * A POLÍTICA DE ANÚNCIOS DO GRÁTIS (change `planos-v3-e-rota-inteligente`, `design.md` §7 e §11.13;
 * spec `anuncios-no-gratis`) — decide SE um espaço de anúncio pode aparecer.
 *
 * PURA: sem DOM, sem storage, sem relógio, sem rede. Tudo o que ela sabe entra pelo pedido; quem lê o
 * plano, o perfil, o aparelho, a tela e o consentimento é `src/lib/anuncios/pedido.ts`. É isso que
 * deixa cada regra testável sozinha (`tests/politicaDeAnuncio.test.ts`).
 *
 * NÃO É GUARDA DE SEGURANÇA: é regra de PRODUTO, avaliada no cliente. A recompensa de um premiado,
 * quando existir, é creditada e limitada pelo servidor.
 *
 * AS REGRAS, na ordem em que são aplicadas (a primeira que nega dá o motivo):
 *
 *  1. FLAG `anuncios` desligada: nada. É o estado de fábrica.
 *  2. LISTAS FECHADAS: o espaço e o formato são os do protótipo (`anuncios-no-gratis-src/anuncios.js`,
 *     `ESPACOS`, mais `jogar-faixa` de `cartoes-enxuto-src/fontes.js:152-164`: a faixa no alto do Jogar,
 *     no lugar que era da "Sugestão para hoje"); um nome de fora, ou um formato que não é o do espaço, não aparece.
 *  3. EDIÇÃO ESTÁTICA: sem anúncio (ali todo mundo é "sem conta"; decisão 13 do design).
 *  4. PLANO com `semAnuncios` (os pagos e o self-host) e o TESTE de 3 dias: nada.
 *  5. PERFIL PROTEGIDO (menor, idade não declarada ou não conferida, sem conta): NENHUM anúncio, de nenhum formato (comum ou
 *     premiado). Openspec `economia-de-uso`, D5 e tarefa 3.1 (28/11/2026): o ECA Digital veda a pressão comercial sobre o menor, e
 *     o Grátis do menor se sustenta sem anúncio (o Ao vivo no aparelho custa zero). A regra entra já, sem flag própria: a flag
 *     `anuncios` está desligada. Antes, o anúncio COMUM (sem personalização, com o tratamento de idade do Google) era permitido ao
 *     perfil protegido; o tratamento de idade abaixo segue como defesa extra, e só o adulto chega até ele.
 *  6. HEADSET: nada neste aparelho. SEM REDE: nada (não há de onde o anúncio vir, e a tela não reserva
 *     lugar para o que não chega).
 *  7. TELA OCUPADA: captura ativa, intérprete aberto ou rodada em andamento. Vale também para o
 *     premiado: a pessoa escolher não fura a regra.
 *  8. CONTA com menos de três dias (ou de idade desconhecida): os primeiros dias são sem anúncio.
 *  9. CONSENTIMENTO de anúncios: sem o "sim" próprio, nada.
 * 10. INTERSTICIAL: o último há menos de cinco minutos nega.
 *
 * ACRESCENTADAS pela economia de uso (openspec `economia-de-uso`, D5; a ordem das regras acima não muda):
 *  - TETO DE COMUNS (entre a 9 e a 10): no máximo `LIMITE_DE_COMUNS_POR_DIA` (2) anúncios comuns por dia local por
 *    pessoa; o terceiro nega (`teto_de_comuns`). O premiado não conta: ele tem os tetos do servidor.
 *  - O ESPAÇO `minutos-20` (premiado, +20 min de Ao vivo no aparelho) só existe com a flag `premiado_minutos` (logo
 *    depois da regra 5, `flag_desligada`).
 *
 * REGRAS DE PAUSA (decisões assumidas de 29/11/2026, `docs/backlog/decisoes-assumidas-2026-11-29.md`; reversíveis pela
 * flag-mestre `anuncios` e por `REGRAS_DE_PAUSA_DOS_ANUNCIOS` abaixo):
 *  - REVISÃO EM CURSO ocupa a tela como a rodada, a captura e o intérprete (`revisao_em_andamento`, junto da regra 7).
 *  - PAUSA NATURAL (depois da 9, antes do teto): o anúncio COMUM (nativo ou intersticial) só aparece num fim de rodada,
 *    no fim da revisão ou na volta ao Início (`fora_de_pausa`). Quem monta o espaço diz em que pausa está (`pedido.pausa`); sem
 *    isso, nega. O premiado é escolha da pessoa e não precisa de pausa (as regras de tela ocupada valem para ele).
 *  - INTERVALO entre comuns: 10 min desde o último comum mostrado, em qualquer tela (`intervalo_entre_comuns`).
 *  - Personalização: não existe consentimento próprio para ela; o anúncio é sempre não personalizado (ver o tratamento abaixo).
 *
 * O CONSENTIMENTO DO MENOR (LGPD art. 14): é a mesma folha de todo mundo (`ConsentimentoDeAnuncios`), e o "sim"
 * vale só para VER anúncio — nunca para personalizar: a página de anúncios pede a TODOS anúncios não
 * personalizados, com processamento restrito, e acrescenta o tratamento de idade (abaixo de 13 ou idade
 * desconhecida → criança, com o TFCD/TFUA junto; 13–17 → adolescente; adulto, nenhum). Abaixo de 12 a conta só tem nuvem
 * com o consentimento específico do responsável (`server/lib/idade.ts`); o anúncio de quem tem menos de 12 ou
 * idade desconhecida é sempre contextual (o tratamento de criança do Google não usa perfil nem histórico).
 */

import { LIMITE_DE_COMUNS_POR_DIA } from '../planos';

/** A chave da flag (`docs/flags.md`, migração 0051). Nasce DESLIGADA. */
export const FLAG_ANUNCIOS = 'anuncios';

/** A flag do espaço premiado `minutos-20` (migração PG 0058). Nasce DESLIGADA. */
export const FLAG_PREMIADO_MINUTOS = 'premiado_minutos';

/** Os espaços do protótipo (`ESPACOS` em `anuncios.js:67-82`). Lista FECHADA. */
export const ESPACOS_DE_ANUNCIO = [
  'inicio-nativo',
  'bib-infeed',
  'fim-premiado',
  'fim-bloco',
  'ajuda-premiada',
  'tema-24h',
  'nuvem-30',
  'minutos-20',
  'loja-seeds',
  'trilha-oferecida',
  'jogar-miniatura',
  'jogar-faixa',
  'loja-tema',
  'intersticial',
  'ancora',
  'estat-faixa',
] as const;
export type EspacoDeAnuncio = (typeof ESPACOS_DE_ANUNCIO)[number];

/** Os formatos. Lista FECHADA. */
export const FORMATOS_DE_ANUNCIO = ['nativo', 'premiado', 'intersticial'] as const;
export type FormatoDeAnuncio = (typeof FORMATOS_DE_ANUNCIO)[number];

/**
 * O formato de cada espaço. O protótipo fala em in-feed, display, âncora e patrocínio de conteúdo: para
 * a política são todos `nativo` (ficam dentro da tela, sem cobri-la e sem ser pedidos pela pessoa).
 */
export const FORMATO_DO_ESPACO: Readonly<Record<EspacoDeAnuncio, FormatoDeAnuncio>> = {
  'inicio-nativo': 'nativo',
  'bib-infeed': 'nativo',
  'fim-premiado': 'premiado',
  'fim-bloco': 'nativo',
  'ajuda-premiada': 'premiado',
  'tema-24h': 'premiado',
  'nuvem-30': 'premiado',
  'minutos-20': 'premiado',
  'loja-seeds': 'premiado',
  'trilha-oferecida': 'nativo',
  'jogar-miniatura': 'nativo',
  'jogar-faixa': 'nativo',
  'loja-tema': 'nativo',
  intersticial: 'intersticial',
  ancora: 'nativo',
  'estat-faixa': 'nativo',
};

/** A conta precisa ter pelo menos isto para ver anúncio. */
export const IDADE_MINIMA_DA_CONTA_MS = 3 * 24 * 60 * 60_000;
/** Distância mínima entre dois intersticiais. */
export const INTERVALO_DO_INTERSTICIAL_MS = 5 * 60_000;

/** Os momentos em que o anúncio comum pode aparecer: o espaço, ao ser montado, diz em qual está. */
export const PAUSAS_NATURAIS = ['fim_de_rodada', 'fim_da_revisao', 'volta_ao_inicio'] as const;
export type PausaNatural = (typeof PAUSAS_NATURAIS)[number];

/**
 * As regras de pausa das decisões de 29/11/2026. Desligar uma delas aqui devolve o comportamento anterior; o interruptor de
 * produção continua sendo a flag `anuncios` (desligada).
 */
export const REGRAS_DE_PAUSA_DOS_ANUNCIOS = {
  soEmPausas: true,
  /** Entre dois anúncios comuns, em qualquer tela. */
  intervaloEntreComunsMs: 10 * 60_000,
} as const;

/** O que a tela está fazendo. Qualquer um destes ocupa a tela. */
export interface TelaDoAnuncio {
  capturaAtiva: boolean;
  interpreteAberto: boolean;
  rodadaEmAndamento: boolean;
  /** Uma sessão de revisão em curso (as cartas na tela). Ausente = não. */
  revisaoEmAndamento?: boolean;
}

export interface PedidoDeAnuncio {
  /** `string` de propósito: o nome pode vir de fora (config, provedor) e a política confere a lista. */
  espaco: string;
  formato: string;
  /** A flag `anuncios`, como o servidor a avaliou para esta pessoa. */
  flagLigada: boolean;
  /** A capacidade `semAnuncios` do plano (`getEntitlements()`), nunca o nome do plano. */
  semAnuncios: boolean;
  /** O teste de 3 dias do Premium está valendo. */
  emTeste: boolean;
  /** Menor, idade não declarada ou sem conta (`perfilProtegido()`). */
  perfilProtegido: boolean;
  noHeadset: boolean;
  /** O navegador diz que não há internet (`navigator.onLine === false`). */
  semRede: boolean;
  edicaoEstatica: boolean;
  tela: TelaDoAnuncio;
  /** Quando a conta foi criada (ms). `null` = não se sabe, e quem não se sabe não vê anúncio. */
  contaCriadaEm: number | null;
  /** O consentimento `anuncios` (`src/lib/preferencias.ts`). */
  consentimento: boolean;
  /** O último intersticial mostrado neste aparelho (ms), ou `null`. */
  ultimoIntersticialEm: number | null;
  agora: number;
  /**
   * Quantos anúncios COMUNS esta conta já viu no dia local (`src/lib/anuncios/comunsDoDia.ts`). Ausente = 0: quem monta
   * o pedido sem contar não tem teto, como antes da economia de uso.
   */
  comunsHoje?: number;
  /** A flag `premiado_minutos`, como o servidor a avaliou. Ausente = desligada. */
  flagPremiadoMinutosLigada?: boolean;
  /** Em que pausa natural o espaço está sendo montado. Ausente ou `null` = em nenhuma (o comum nega). */
  pausa?: PausaNatural | string | null;
  /** Quando o último anúncio COMUM foi mostrado a esta conta neste aparelho (ms), ou `null`. */
  ultimoComumEm?: number | null;
}

export type MotivoDoAnuncio =
  | 'pode'
  | 'flag_desligada'
  | 'espaco_desconhecido'
  | 'formato_desconhecido'
  | 'formato_nao_cabe'
  | 'edicao_estatica'
  | 'sem_anuncios_no_plano'
  | 'em_teste'
  | 'perfil_protegido'
  | 'headset'
  | 'sem_rede'
  | 'captura_ativa'
  | 'interprete_aberto'
  | 'rodada_em_andamento'
  | 'revisao_em_andamento'
  | 'conta_nova'
  | 'sem_consentimento'
  | 'teto_de_comuns'
  | 'fora_de_pausa'
  | 'intervalo_entre_comuns'
  | 'intersticial_recente';

export interface DecisaoDeAnuncio {
  pode: boolean;
  motivo: MotivoDoAnuncio;
}

const nega = (motivo: MotivoDoAnuncio): DecisaoDeAnuncio => ({ pode: false, motivo });

const ehEspacoDeAnuncio = (v: unknown): v is EspacoDeAnuncio => (ESPACOS_DE_ANUNCIO as readonly unknown[]).includes(v);
const ehFormatoDeAnuncio = (v: unknown): v is FormatoDeAnuncio =>
  (FORMATOS_DE_ANUNCIO as readonly unknown[]).includes(v);

export function podeMostrar(p: PedidoDeAnuncio): DecisaoDeAnuncio {
  // 1. A flag: o estado de fábrica.
  if (!p.flagLigada) return nega('flag_desligada');

  // 2. Listas fechadas.
  if (!ehEspacoDeAnuncio(p.espaco)) return nega('espaco_desconhecido');
  if (!ehFormatoDeAnuncio(p.formato)) return nega('formato_desconhecido');
  if (FORMATO_DO_ESPACO[p.espaco] !== p.formato) return nega('formato_nao_cabe');

  // 3. Edição estática.
  if (p.edicaoEstatica) return nega('edicao_estatica');

  // 4. Quem paga, e quem está no teste.
  if (p.semAnuncios) return nega('sem_anuncios_no_plano');
  if (p.emTeste) return nega('em_teste');

  // 5. O perfil protegido não vê NENHUM anúncio: antes do consentimento, que nem se pede a ele.
  if (p.perfilProtegido) return nega('perfil_protegido');

  // 5b. O espaço dos minutos de Ao vivo tem flag própria (depois do perfil: o protegido nunca o vê, com ou sem flag).
  if (p.espaco === 'minutos-20' && !p.flagPremiadoMinutosLigada) return nega('flag_desligada');

  // 6. O aparelho.
  if (p.noHeadset) return nega('headset');
  if (p.semRede) return nega('sem_rede');

  // 7. Tela ocupada (vale para o premiado também).
  if (p.tela.capturaAtiva) return nega('captura_ativa');
  if (p.tela.interpreteAberto) return nega('interprete_aberto');
  if (p.tela.rodadaEmAndamento) return nega('rodada_em_andamento');
  if (p.tela.revisaoEmAndamento) return nega('revisao_em_andamento');

  // 8. A idade da conta. Data no futuro (relógio errado) dá idade negativa, e nega.
  if (p.contaCriadaEm === null || p.agora - p.contaCriadaEm < IDADE_MINIMA_DA_CONTA_MS) return nega('conta_nova');

  // 9. O consentimento próprio.
  if (!p.consentimento) return nega('sem_consentimento');

  // 9b. O teto de comuns do dia (o premiado tem os tetos do servidor).
  if (p.formato !== 'premiado' && (p.comunsHoje ?? 0) >= LIMITE_DE_COMUNS_POR_DIA) return nega('teto_de_comuns');

  // 9c. Só em pausa natural, e com 10 min entre dois comuns (o premiado é escolha: fora destas duas).
  if (p.formato !== 'premiado') {
    if (REGRAS_DE_PAUSA_DOS_ANUNCIOS.soEmPausas && !(PAUSAS_NATURAIS as readonly unknown[]).includes(p.pausa))
      return nega('fora_de_pausa');
    if (p.ultimoComumEm != null && p.agora - p.ultimoComumEm < REGRAS_DE_PAUSA_DOS_ANUNCIOS.intervaloEntreComunsMs)
      return nega('intervalo_entre_comuns');
  }

  // 10. O intervalo do intersticial.
  if (
    p.formato === 'intersticial' &&
    p.ultimoIntersticialEm !== null &&
    p.agora - p.ultimoIntersticialEm < INTERVALO_DO_INTERSTICIAL_MS
  )
    return nega('intersticial_recente');

  return { pode: true, motivo: 'pode' };
}

/**
 * O TRATAMENTO DE IDADE que a página de anúncios passa ao Google (`tagForAgeTreatment` do GPT, o TFAT que
 * substitui o TFCD/TFUA). Vai na query (`tratamento=`) e a página o traduz (`anuncios/espaco.js`):
 * `crianca` → `CHILD`, `adolescente` → `TEEN`, `nenhum` → `UNSPECIFIED`. Em TODOS os casos o anúncio é não
 * personalizado: o tratamento só acrescenta proteção, nunca tira.
 */
export const TRATAMENTOS_DE_IDADE = ['crianca', 'adolescente', 'nenhum'] as const;
export type TratamentoDeIdade = (typeof TRATAMENTOS_DE_IDADE)[number];

/** Pela idade em anos completos: abaixo de 13 ou desconhecida (ou absurda) → criança; 13–17 → adolescente. */
export function tratamentoDeIdade(idade: number | null | undefined): TratamentoDeIdade {
  if (typeof idade !== 'number' || !Number.isFinite(idade) || idade < 13) return 'crianca';
  return idade < 18 ? 'adolescente' : 'nenhum';
}

/**
 * Pela FAIXA etária do servidor (`server/lib/idade.ts`), quando a idade exata não veio. `12-15` vira criança
 * porque inclui quem tem 12 (o lado mais protetivo); faixa desconhecida, também.
 */
export function tratamentoDaFaixa(faixa: string | null | undefined): TratamentoDeIdade {
  if (faixa === 'adulto') return 'nenhum';
  if (faixa === '16-17') return 'adolescente';
  return 'crianca';
}
