import { useSyncExternalStore } from 'react';

/**
 * "TESTAR SEM INTERNET" (openspec `rota-inteligente-valendo` 2.1): a pessoa vê, sem desligar o wi-fi, que a legenda segue no
 * aparelho. Enquanto ativo, o app se comporta como sem rede: o selo e a faixa dizem "sem internet" (`semRedeAgora`), a rota da
 * transcrição não prefere a nuvem (`pipelineDeFala`) e a tradução é só do aparelho (`traducaoDaFala`, `soAparelho`). SÓ RESTRINGE:
 * nunca abre uma rota que o plano, o consentimento ou o perfil fechou. Fica na memória da página: recarregar volta ao normal e
 * nada é gravado (nem no aparelho, nem no servidor).
 */
let ativo = false;
const ouvintes = new Set<() => void>();

export const testeSemInternetAtivo = (): boolean => ativo;

export function definirTesteSemInternet(valor: boolean): void {
  if (ativo === valor) return;
  ativo = valor;
  for (const o of [...ouvintes]) o();
}

const assinar = (cb: () => void): (() => void) => {
  ouvintes.add(cb);
  return () => ouvintes.delete(cb);
};

/** O estado do teste e a chave para ligá-lo e desligá-lo. */
export function useTesteSemInternet(): [boolean, (valor: boolean) => void] {
  return [useSyncExternalStore(assinar, testeSemInternetAtivo, () => false), definirTesteSemInternet];
}

/** Sem internet agora: o que o navegador diz (`navigator.onLine`) OU o teste ligado pela pessoa. */
export const semRedeAgora = (): boolean =>
  testeSemInternetAtivo() || (typeof navigator !== 'undefined' && navigator.onLine === false);
