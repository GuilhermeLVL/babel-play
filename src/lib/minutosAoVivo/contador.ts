/**
 * O ARMAZÉM DO CONTADOR DE AO VIVO (openspec `economia-de-uso`, 2.5): uma chave do `localStorage`, `babel.minutos-ao-vivo`, que é DA
 * CONTA e entra no conjunto `minutos-ao-vivo` de `armazensDoAparelhoDaConta` (a guarda apaga ao trocar de conta, sair, esquecer o
 * navegador e excluir a conta). Guarda só números e datas: o dia, o fuso gravado, os ms usados e os minutos ganhos do dia.
 * `localStorage` indisponível (janela privada, cota) = o contador vale só na memória da página, sem erro.
 */
import { CONTADOR_VAZIO, type ContadorDoAoVivo, contadorValido } from '../../core/economia/minutosAoVivo';

export const CHAVE_DO_CONTADOR = 'babel.minutos-ao-vivo';

function armazem(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function lerContador(): ContadorDoAoVivo {
  try {
    const bruto = armazem()?.getItem(CHAVE_DO_CONTADOR);
    return bruto ? contadorValido(JSON.parse(bruto)) : CONTADOR_VAZIO;
  } catch {
    return CONTADOR_VAZIO;
  }
}

export function gravarContador(c: ContadorDoAoVivo): void {
  try {
    armazem()?.setItem(CHAVE_DO_CONTADOR, JSON.stringify(c));
  } catch {
    /* sem armazenamento: o contador desta página não sobrevive a ela */
  }
}

/** A flag foi desligada: nenhum dado de uso fica parado no aparelho. */
export function esquecerContador(): void {
  try {
    armazem()?.removeItem(CHAVE_DO_CONTADOR);
  } catch {
    /* nada guardado */
  }
}

/** O fuso do navegador, só como PEDIDO (quem decide o que vale é `decidirFuso`, e o servidor para quem tem conta). */
export function fusoDoNavegador(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}
