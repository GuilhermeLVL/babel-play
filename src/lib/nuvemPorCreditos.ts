/**
 * A NUVEM PAGA COM CRÉDITOS NO CLIENTE (change `creditos-valor-livre`, design §2): o Grátis adulto, com saldo e com a permissão de gasto
 * dada, manda a fala à nuvem sem ter plano. O que abre é o servidor (`nuvemPorCreditos` de `GET /api/me/entitlements`, e a porta a cada
 * pedido); aqui a captura só deixa de fazer a pergunta cuja resposta já se sabe.
 *
 * FOLHA, como `nuvemDeAlivio/estado.ts`: os adaptadores de nuvem a importam.
 */
import { CREDITOS_DE_USO } from '../core/planos';
import { criarChaveLocalPorConta } from './armazemLocalPorConta';
import { carregarEntitlements, getEntitlements } from './entitlements';

const CHAVE_DO_NIVEL = 'babel.creditos.nivel';
export type NivelPagoComCreditos = 'rapida' | 'nuance';

/* DA CONTA: a nuance custa o dobro, e a escolha de uma pessoa não pode gastar os créditos de outra no mesmo navegador. */
const nivelGuardado = criarChaveLocalPorConta<NivelPagoComCreditos>(CHAVE_DO_NIVEL, { nome: 'nivel-dos-creditos' });

/** A última fala que a nuvem transcreveu nesta aba (ms): a tradução na nuvem acompanha a fala paga. */
let ultimaFalaPaga = 0;

/** A fala desta conta pode ir à nuvem pelos créditos? */
export function creditosAbremANuvem(): boolean {
  return getEntitlements().nuvemPorCreditos === true;
}

/** A tradução também? Só perto de uma fala paga: fora disso o servidor recusa, e a ida só atrasaria a legenda. */
export function creditosAbremATraducao(agora = Date.now()): boolean {
  return creditosAbremANuvem() && agora - ultimaFalaPaga < CREDITOS_DE_USO.minutosDaTraducaoPaga * 60_000;
}

/** O nível em que os créditos são gastos no Grátis; a rápida, a mais barata, até a pessoa escolher outro. */
export function nivelDosCreditos(): NivelPagoComCreditos {
  return nivelGuardado.ler() === 'nuance' ? 'nuance' : 'rapida';
}

export function escolherNivelDosCreditos(nivel: NivelPagoComCreditos): void {
  nivelGuardado.gravar(nivel);
}

/** O cabeçalho do nível: só na fala paga com créditos. Quem tem plano segue no pool único do mês. */
export function cabecalhoDoNivelPago(): Record<string, string> {
  return creditosAbremANuvem() ? { 'x-nivel-traducao': nivelDosCreditos() } : {};
}

export function marcarFalaPaga(agora = Date.now()): void {
  if (creditosAbremANuvem()) ultimaFalaPaga = agora;
}

/** O servidor disse que os créditos acabaram: relê os direitos, e a captura volta ao aparelho. `true` se era isso. */
export function registrarCreditosEsgotados(status: number, corpo: unknown): boolean {
  if (status !== 402 || (corpo as { code?: unknown } | null)?.code !== 'creditos_esgotados') return false;
  void carregarEntitlements();
  return true;
}

/** Só para os testes. */
export function _esquecerFalaPaga(): void {
  ultimaFalaPaga = 0;
}
