/**
 * O MODELO DE CUSTO DOS PLANOS PAGOS, puro (sem I/O): `scripts/ia/simular-custo.ts` o imprime e
 * `tests/planos-v4-matriz.test.ts` o cobra. As cotas vêm da matriz (`src/core/planos.ts`): se uma cota mudar,
 * a margem muda aqui sem editar nada.
 *
 * Os números de referência são os da spec (`docs/specs/2026-10-24-planos-v4.md`, "Custos"):
 *   - PIOR CASO de nuvem: R$ 0,65 por hora (transcrição + tradução; o esperado é ~R$ 0,16 a R$ 0,33);
 *   - IA de texto fora da legenda (explicação da frase, resumo→cartões, tutor): R$ 1,40 por 1M de tokens da cota;
 *   - voz natural: US$ 4,00 por 1M de caracteres (o Kokoro pelo OpenRouter no endpoint mais caro com retenção zero, a
 *     Together; o esperado é ~US$ 0,62 na DeepInfra; change `voz-natural-openrouter`, 17/11/2026), câmbio de R$ 5,60;
 *   - o ANUAL são 10 mensalidades, pagas de uma vez (ou em 12x) e cobrindo 12 meses de serviço.
 * A taxa do anual (cartão em 12x) é calibrada na tabela da spec (6,3% a 6,7% do valor); usa-se 7%, do lado
 * conservador. É estimativa: o uso real precisa ser medido (docs/alternativas-de-custo-e-eficiencia.md).
 */
import { FUNCOES_DE_IA } from '../../server/ai/funcoesDeIa';
import { compraDeCreditos } from '../../src/core/economia/creditosDeUso';
import { AMOSTRA_DE_IA, CREDITOS_DE_USO, PLAN_MATRIX, type PlanoDeAssinatura } from '../../src/core/planos';

export const CAMBIO_BRL_POR_USD = 5.6;
/** Pior custo da hora de legenda na nuvem, em R$ (spec dos planos v4). */
export const PIOR_CUSTO_BRL_POR_HORA_DE_NUVEM = 0.65;
/**
 * O pior custo do MINUTO de nuvem POR NÍVEL da tradução (planos v5, `openspec/changes/economia-de-uso/design.md`, "Contexto"),
 * em R$: rápida, nuance e polimento. Vale para o plano que separa a nuvem por nível (`nuvemPorNivelSegundosMes`); os demais
 * seguem o R$ 0,65 por hora.
 */
export const PIOR_CUSTO_BRL_POR_MINUTO_POR_NIVEL = { rapida: 0.00542, nuance: 0.00758, polimento: 0.01288 } as const;
/** Tokens da cota de IA de texto: R$ por milhão. Calibrado no Plus da spec (2 M tokens ≈ R$ 2,80). */
export const CUSTO_BRL_POR_MILHAO_DE_TOKENS = 1.4;
/** A voz `basica` (o Kokoro pelo OpenRouter) no PIOR endpoint de retenção zero: o OpenRouter não aceita `order` na voz. */
export const USD_POR_MILHAO_DE_CARACTERES_DE_VOZ = 4;
/** A voz `boa` (MAI-Voice 2.1 Flash pelo OpenRouter, só a Azure): desligada por padrão; a conta está em `margemDaVozBoa`. */
export const USD_POR_MILHAO_DE_CARACTERES_DA_VOZ_BOA = 15;
/** Taxa do anual (cartão em 12x), sobre o valor bruto. */
export const TAXA_DO_ANUAL = 0.07;
/** O anual são 10 mensalidades de preço e cobre 12 meses de serviço. */
export const MESES_DO_ANUAL = 12;
/**
 * Extra do Pro que a matriz ainda não tem: 5 h de conversa por voz com o tutor, ESTIMADO (a medir) em R$ 4,20.
 * Só o `pro4` paga isto no modelo; some quando a medição trocar o número por uma cota.
 */
export const EXTRA_DO_TUTOR_POR_VOZ_BRL: Partial<Record<PlanoDeAssinatura, number>> = { pro4: 4.2 };

export interface CustoDoPlano {
  horasDeNuvem: number;
  nuvemBrl: number;
  iaDeTextoBrl: number;
  vozBrl: number;
  extraBrl: number;
  totalMensalBrl: number;
}

/** Custo mensal de UMA conta que usa 100% de cada cota, no pior preço. */
export function custoDoPlanoNoPiorCaso(plano: PlanoDeAssinatura): CustoDoPlano {
  const q = PLAN_MATRIX[plano].quotas;
  const horasDeNuvem = ((q.sttSegundosMes ?? 0) + (q.sttAoVivoSegundosMes ?? 0)) / 3600;
  const porNivel = q.nuvemPorNivelSegundosMes;
  const nuvemBrl = porNivel
    ? (porNivel.rapida * PIOR_CUSTO_BRL_POR_MINUTO_POR_NIVEL.rapida +
        porNivel.nuance * PIOR_CUSTO_BRL_POR_MINUTO_POR_NIVEL.nuance +
        porNivel.polimento * PIOR_CUSTO_BRL_POR_MINUTO_POR_NIVEL.polimento) /
        60 +
      ((q.sttAoVivoSegundosMes ?? 0) / 3600) * PIOR_CUSTO_BRL_POR_HORA_DE_NUVEM
    : horasDeNuvem * PIOR_CUSTO_BRL_POR_HORA_DE_NUVEM;
  const iaDeTextoBrl = ((q.tokensMes ?? 0) / 1_000_000) * CUSTO_BRL_POR_MILHAO_DE_TOKENS;
  const vozBrl = ((q.vozCaracteresMes ?? 0) / 1_000_000) * USD_POR_MILHAO_DE_CARACTERES_DE_VOZ * CAMBIO_BRL_POR_USD;
  const extraBrl = EXTRA_DO_TUTOR_POR_VOZ_BRL[plano] ?? 0;
  return {
    horasDeNuvem,
    nuvemBrl,
    iaDeTextoBrl,
    vozBrl,
    extraBrl,
    totalMensalBrl: nuvemBrl + iaDeTextoBrl + vozBrl + extraBrl,
  };
}

export interface MargemDoAnual extends CustoDoPlano {
  receitaBrutaAnualBrl: number;
  receitaLiquidaMensalBrl: number;
  margemMensalBrl: number;
  margemAnualBrl: number;
}

/** A margem de quem paga o ANO e usa tudo: receita líquida do ano ÷ 12 meses, menos o custo mensal no pior caso. */
export function margemDoAnual(plano: PlanoDeAssinatura): MargemDoAnual {
  const anual = PLAN_MATRIX[plano].precoAnualBrl;
  if (anual === null) throw new Error(`o plano ${plano} não tem preço anual`);
  const custo = custoDoPlanoNoPiorCaso(plano);
  const receitaLiquidaMensalBrl = (anual * (1 - TAXA_DO_ANUAL)) / MESES_DO_ANUAL;
  const margemMensalBrl = receitaLiquidaMensalBrl - custo.totalMensalBrl;
  return {
    ...custo,
    receitaBrutaAnualBrl: anual,
    receitaLiquidaMensalBrl,
    margemMensalBrl,
    margemAnualBrl: margemMensalBrl * MESES_DO_ANUAL,
  };
}

/** A margem de um plano de voz `boa` se a voz dele fosse o MAI-Voice (mensal, uma conta, cota cheia, pior caso). */
export interface MargemDaVozBoa {
  plano: PlanoDeAssinatura;
  receitaLiquidaMensalBrl: number;
  custoSemVozBrl: number;
  vozBoaBrl: number;
  margemMensalBrl: number;
  /** Os caracteres de voz boa por mês que a margem aguenta (≥ 0), no pior caso. */
  caracteresQueFecham: number;
}

/**
 * A VOZ BOA FECHA A CONTA? (change `voz-natural-openrouter`, 17/11/2026) Para cada plano VENDÁVEL de `nivelDeVoz: 'boa'`,
 * a margem mensal com a cota de voz inteira no MAI-Voice (US$ 15/1M) e a mesma taxa do modelo. Margem < 0 = o MAI fica
 * desligado por padrão (fora dos `ops/ia-provedores*.json`).
 */
export function margemDaVozBoa(): MargemDaVozBoa[] {
  return (Object.keys(PLAN_MATRIX) as PlanoDeAssinatura[])
    .filter((p) => PLAN_MATRIX[p].entitlements.nivelDeVoz === 'boa' && PLAN_MATRIX[p].precoMensalBrl !== null)
    .map((plano) => {
      const custo = custoDoPlanoNoPiorCaso(plano);
      const receitaLiquidaMensalBrl = (PLAN_MATRIX[plano].precoMensalBrl as number) * (1 - TAXA_DO_ANUAL);
      const custoSemVozBrl = custo.totalMensalBrl - custo.vozBrl;
      const brlPorCaractere = (USD_POR_MILHAO_DE_CARACTERES_DA_VOZ_BOA * CAMBIO_BRL_POR_USD) / 1_000_000;
      const vozBoaBrl = (PLAN_MATRIX[plano].quotas.vozCaracteresMes ?? 0) * brlPorCaractere;
      const margemMensalBrl = receitaLiquidaMensalBrl - custoSemVozBrl - vozBoaBrl;
      const caracteresQueFecham = Math.max(0, Math.floor((receitaLiquidaMensalBrl - custoSemVozBrl) / brlPorCaractere));
      return { plano, receitaLiquidaMensalBrl, custoSemVozBrl, vozBoaBrl, margemMensalBrl, caracteresQueFecham };
    });
}

/**
 * A AMOSTRA DA IA DE ESTUDO DO GRÁTIS (planos v4, etapa 2; `AMOSTRA_DE_IA`), em US$ por conta Grátis que a usa INTEIRA
 * no mês: 5 explicações por dia (30 dias) e 1 resumo por semana (52 ÷ 12 no mês). Os tokens de SAÍDA são o teto
 * da função (`FUNCOES_DE_IA[...].maxTokens`); os de ENTRADA, o pior caso pela estimativa conservadora do servidor
 * (metade dos caracteres do prompt, `estimarTokens`): explicação ~3.900 caracteres (system + instrução de menor +
 * frase, tradução e 3 falas de contexto no teto) ≈ 2.000 tokens; resumo ~14.000 caracteres ≈ 7.000 tokens.
 * Os preços do RESUMO são os da cascata RÁPIDA do tutor (`ops/ia-provedores.openrouter.json`): conservador = Llama 3.3
 * 70B (a perna mais cara do nível), esperado = Gemma 4 26B (a primeira). A EXPLICAÇÃO tem cascata própria desde
 * 25/10/2026 (DeepSeek V4.1 Flash sem raciocínio → Gemma → Llama) e usa o preço DECLARADO do DeepSeek nos dois modos,
 * US$ 0,15/1M de entrada e US$ 0,65 de saída: conservador de propósito (o endpoint que o OpenRouter escolheu na chamada
 * real cobra 0,10/0,65), e não o endpoint mais barato da lista. É a perna mais cara do nível dela.
 */
export const TOKENS_DE_ENTRADA_DA_AMOSTRA = { explicacao: 2_000, resumo: 7_000 } as const;
export const PRECO_DO_TEXTO_RAPIDO_USD_POR_MILHAO = {
  conservador: { entrada: 0.1, saida: 0.32 },
  esperado: { entrada: 0.0675, saida: 0.225 },
} as const;
/**
 * A explicação da amostra (cascata própria) no DeepSeek V4.1 Flash, nos dois modos: o preço declarado no registro
 * (0,15/0,65), acima do endpoint que o OpenRouter de fato escolheu na chamada real de 25/10/2026 (Wafer, 0,10/0,65) e
 * não o mais barato da lista (Decart, 0,09/0,18) — para o orçamento não contar metade do gasto real.
 */
export const PRECO_DA_EXPLICACAO_RAPIDA_USD_POR_MILHAO = {
  conservador: { entrada: 0.15, saida: 0.65 },
  esperado: { entrada: 0.15, saida: 0.65 },
} as const;

export interface CustoDaAmostra {
  explicacoesMes: number;
  resumosMes: number;
  usdPorExplicacao: number;
  usdPorResumo: number;
  usdMes: number;
}

export function custoDaAmostraPorConta(modo: 'conservador' | 'esperado'): CustoDaAmostra {
  const usd = (p: { entrada: number; saida: number }, entrada: number, saida: number) =>
    (entrada * p.entrada + saida * p.saida) / 1_000_000;
  const usdPorExplicacao = usd(
    PRECO_DA_EXPLICACAO_RAPIDA_USD_POR_MILHAO[modo],
    TOKENS_DE_ENTRADA_DA_AMOSTRA.explicacao,
    FUNCOES_DE_IA.explicacao.maxTokens,
  );
  const usdPorResumo = usd(
    PRECO_DO_TEXTO_RAPIDO_USD_POR_MILHAO[modo],
    TOKENS_DE_ENTRADA_DA_AMOSTRA.resumo,
    FUNCOES_DE_IA.resumo.maxTokens,
  );
  const explicacoesMes = AMOSTRA_DE_IA.explicacoesDia * 30;
  const resumosMes = (AMOSTRA_DE_IA.resumosSemana * 52) / 12;
  return {
    explicacoesMes,
    resumosMes,
    usdPorExplicacao,
    usdPorResumo,
    usdMes: explicacoesMes * usdPorExplicacao + resumosMes * usdPorResumo,
  };
}

/**
 * O TETO DA AMOSTRA NA BASE INTEIRA, em US$ por mês: o pool diário global (`AMOSTRA_DE_IA.poolChamadasDia`) × 30 dias,
 * com toda chamada no preço da mais cara (o resumo) — o pior caso, qualquer que seja o tamanho da base.
 */
export function custoDoPoolDaAmostraNoMes(modo: 'conservador' | 'esperado'): number {
  const c = custoDaAmostraPorConta(modo);
  return AMOSTRA_DE_IA.poolChamadasDia * 30 * Math.max(c.usdPorExplicacao, c.usdPorResumo);
}

/**
 * O ASSISTENTE AO VIVO (`docs/specs/2026-10-25-assistente-ao-vivo.md`) NÃO TEM CUSTO À PARTE: os tokens de cada chamada
 * contam na `tokensMes` do plano (o mesmo pote da IA de texto já somado em `iaDeTextoBrl`) E na subcota própria
 * `assistenteTokensMes` (25% da `tokensMes`), que é o teto do assistente no mês; o teto do dia (`assistenteDia`) é o uso
 * justo. Como a subcota está DENTRO da `tokensMes`, o custo não soma: o assistente pode ocupar no máximo 25% do que a
 * coluna "IA de texto" já paga, e a legenda fica com pelo menos 75%. Esta conta mostra o pior caso de uma conta que usa o teto TODO dia, com os números da
 * bancada (`docs/auditoria/eval-assistente-v1.md`, 25/10/2026): até ~640 tokens por chamada (arredondado para 650) e o
 * Gemma 4 26B com o roteamento da legenda a ≤ US$ 0,12 por 1M tokens medidos. O preço usado é o da perna MAIS CARA do
 * nível rápido, a reserva Llama 3.3 70B (US$ 0,10 de entrada e 0,32 de saída por 1M), na mistura medida de ~75% de
 * entrada: ~US$ 0,16/1M — abaixo do R$ 1,40/1M que a `tokensMes` já paga. O que passa da subcota não acontece: o núcleo
 * recusa antes (402 `cota_do_assistente`).
 */
export const TOKENS_POR_CHAMADA_DO_ASSISTENTE = 650;
export const USD_POR_MILHAO_DE_TOKENS_DO_ASSISTENTE = 0.16;

export interface CustoDoAssistente {
  chamadasMes: number;
  /** Tokens no teto do dia × 30, limitados pela subcota `assistenteTokensMes` (25% da `tokensMes`). */
  tokensMes: number;
  /** Quanto da `tokensMes` o assistente no teto ocupa (no máximo 0,25). */
  fracaoDaCota: number;
  brlMes: number;
}

export function custoDoAssistenteNoPiorCaso(plano: PlanoDeAssinatura): CustoDoAssistente {
  const q = PLAN_MATRIX[plano].quotas;
  const chamadasMes = (q.assistenteDia ?? 0) * 30;
  const semTeto = chamadasMes * TOKENS_POR_CHAMADA_DO_ASSISTENTE;
  const tokensMes = q.assistenteTokensMes === null ? semTeto : Math.min(semTeto, q.assistenteTokensMes);
  return {
    chamadasMes,
    tokensMes,
    fracaoDaCota: q.tokensMes ? tokensMes / q.tokensMes : 0,
    brlMes: (tokensMes / 1_000_000) * USD_POR_MILHAO_DE_TOKENS_DO_ASSISTENTE * CAMBIO_BRL_POR_USD,
  };
}

/* ─────────────── créditos de uso (valor livre, change `creditos-valor-livre`) ─────────────── */

/** O Pix do Asaas, por cobrança: a tarifa cheia, cobrada na prova real de 01/01/2027. */
export const TAXA_DO_PIX_BRL = 1.99;
/** O cartão à vista do Asaas: percentual e parte fixa. */
export const TAXA_DO_CARTAO = { pct: 0.0299, fixaBrl: 0.49 } as const;
/** Imposto ESTIMADO sobre a receita (a confirmar com o contador). */
export const IMPOSTO_ESTIMADO = 0.06;
/**
 * O pior custo do MINUTO de nuvem para os créditos: o maior entre o do nível e o R$ 0,65 por hora da spec. O crédito pago cobre um
 * uso que o plano não previu, então a conta usa o número mais alto dos dois.
 */
const piorMinutoBrl = (nivel: keyof typeof PIOR_CUSTO_BRL_POR_MINUTO_POR_NIVEL): number =>
  Math.max(PIOR_CUSTO_BRL_POR_MINUTO_POR_NIVEL[nivel], PIOR_CUSTO_BRL_POR_HORA_DE_NUVEM / 60);

export interface MargemDosCreditos {
  reais: number;
  creditos: number;
  bonusPct: number;
  /** A receita depois da PIOR taxa (Pix ou cartão) e do imposto. */
  liquidoBrl: number;
  /** O custo de gastar TUDO no nível em que o crédito sai mais caro para nós. */
  custoBrl: number;
  nivelMaisCaro: string;
  margemBrl: number;
}

/** A margem de uma compra de créditos no pior caso: gasta inteira, no nível mais caro por crédito, com a pior taxa. */
export function margemDosCreditos(reais: number): MargemDosCreditos {
  const compra = compraDeCreditos(reais);
  if (!compra) throw new Error(`R$ ${reais} está fora do intervalo de compra`);
  const taxa = Math.max(TAXA_DO_PIX_BRL, reais * TAXA_DO_CARTAO.pct + TAXA_DO_CARTAO.fixaBrl);
  const liquidoBrl = reais * (1 - IMPOSTO_ESTIMADO) - taxa;
  const porCredito = (
    Object.keys(CREDITOS_DE_USO.creditosPorMinuto) as Array<keyof typeof CREDITOS_DE_USO.creditosPorMinuto>
  )
    .map((nivel) => ({ nivel, custo: piorMinutoBrl(nivel) / CREDITOS_DE_USO.creditosPorMinuto[nivel] }))
    .sort((a, b) => b.custo - a.custo)[0];
  const custoBrl = compra.creditos * porCredito.custo;
  return {
    reais,
    creditos: compra.creditos,
    bonusPct: compra.bonusPct,
    liquidoBrl,
    custoBrl,
    nivelMaisCaro: porCredito.nivel,
    margemBrl: liquidoBrl - custoBrl,
  };
}
