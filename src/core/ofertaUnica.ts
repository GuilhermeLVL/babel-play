/**
 * A OFERTA ÚNICA DA v5 (openspec `economia-de-uso`, tarefa 2.11 e D11): UMA oferta de plano por conta adulta, depois de uma
 * sessão boa, e, se não for aproveitada, 30 dias de silêncio. Puro e isomórfico: o motor (`lib/ofertas/motor.ts`) a usa.
 *
 * O QUE É UMA "SESSÃO BOA" (Decreto 12.880/2026, art. 9º: nada aqui lê duração, tempo de tela ou presença): só RESULTADO.
 * Uma rodada com precisão de 80% ou mais (o mesmo limiar do ganho por estudo, `MINUTOS_AO_VIVO.ganhos.rodada80`), ou uma
 * sessão de captura salva com volume de palavras (`PALAVRAS_DA_SESSAO_BOA`, contagem de palavras, não de minutos).
 *
 * O QUE ELA NUNCA FAZ: aparecer ao perfil protegido, ao convidado (primeiro vem a conta) ou a quem já paga; vir em cima de uma
 * tela ocupada; voltar antes de 30 dias da última vez (aceita ou ignorada); ser pedida no instante de uma recusa; ter
 * contagem regressiva, "só hoje" ou culpa (skill `copy-br-etica`; `tests/ofertas-v5.test.ts` varre as expressões).
 */
import type { GatilhoDeOferta } from './ofertas';

/** O id do gatilho embutido. Vale como rótulo de métrica sem consultar a flag `oferta_planos` (ver `IDS_FUNCIONAIS`). */
export const ID_OFERTA_UNICA = 'oferta_unica_essencial';

/** Dias de silêncio depois de uma exibição (recusada, ignorada ou fechada). Aceita, a oferta não volta mais. */
export const SILENCIO_DA_OFERTA_UNICA_DIAS = 30;

/** A rodada boa: precisão mínima e itens mínimos (uma rodada de 2 itens acertada não diz nada). */
export const PRECISAO_DA_RODADA_BOA = 0.8;
export const ITENS_DA_RODADA_BOA = 5;

/** A sessão de captura salva com pelo menos tantas palavras (contagem de palavras, nunca de minutos). */
export const PALAVRAS_DA_SESSAO_BOA = 60;

/** A rodada foi boa? Só o resultado: itens certos sobre itens da rodada. */
export function rodadaFoiBoa(itens: readonly { correct: boolean }[]): boolean {
  if (itens.length < ITENS_DA_RODADA_BOA) return false;
  return itens.filter((i) => i.correct).length / itens.length >= PRECISAO_DA_RODADA_BOA;
}

/** A sessão de captura salva foi boa? Só o volume de palavras que ela deixou para estudar. */
export function capturaFoiBoa(palavras: number): boolean {
  return Number.isFinite(palavras) && palavras >= PALAVRAS_DA_SESSAO_BOA;
}

/**
 * O gatilho embutido. Os textos são chaves do catálogo (português); `{preco}` e `{horas}` o host preenche com a matriz. Com
 * `minutos_ao_vivo` desligada o Grátis NÃO tem teto de Ao vivo, então "sem limite" não é diferença: a frase muda para o que
 * o plano de fato entrega a mais (a nuvem rápida).
 */
export function gatilhoDaOfertaUnica(comMinutosAoVivo: boolean): GatilhoDeOferta {
  return {
    id: ID_OFERTA_UNICA,
    momento: 'fim_de_sessao',
    componente: 'banner',
    titulo: 'Gostou da sessão?',
    texto: comMinutosAoVivo
      ? 'Com o Essencial, por R$ {preco} por mês, o Ao vivo não tem limite e não aparece anúncio. Cancele quando quiser, em dois toques.'
      : 'Com o Essencial, por R$ {preco} por mês, não aparece anúncio e você ganha {horas} h por mês de tradução rápida na nuvem. Cancele quando quiser, em dois toques.',
    cta: 'Ver planos',
    maxPorDia: 1,
    maxPorSemana: 1,
    intervaloMinHoras: SILENCIO_DA_OFERTA_UNICA_DIAS * 24,
    planos: ['free'],
    variante: 'unica_v5',
  };
}

/** Quando a oferta pode voltar: a última exibição mais os dias de silêncio. */
export const semSilencio = (ultimaEm: number | null, agora: number): boolean =>
  ultimaEm === null || agora - ultimaEm >= SILENCIO_DA_OFERTA_UNICA_DIAS * 86_400_000;
