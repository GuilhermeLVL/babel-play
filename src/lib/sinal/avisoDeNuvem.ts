import { useSyncExternalStore } from 'react';

/**
 * O AVISO "a IA de nuvem do seu plano está desligada" no Ao vivo do Sinal. Ele aparece na tela pronta até a pessoa dizer
 * "Agora não" (preferência do aparelho) e nunca toma lugar da legenda; em "Ajustes" ele volta quando a pessoa quiser.
 */
const CHAVE = 'sinal:vivo:aviso-de-nuvem';

let pedido = false;
let dispensado: boolean | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

function lerDispensado(): boolean {
  if (dispensado === null) {
    try {
      dispensado = localStorage.getItem(CHAVE) === '0';
    } catch {
      dispensado = false;
    }
  }
  return dispensado;
}

/** "Agora não": some daqui e não volta sozinho. */
export function dispensarAvisoDeNuvem(): void {
  pedido = false;
  dispensado = true;
  try {
    localStorage.setItem(CHAVE, '0');
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
  avisar();
}

/** A pessoa pediu em "Ajustes": mostra mesmo legendando. */
export function pedirAvisoDeNuvem(): void {
  pedido = true;
  avisar();
}

const assinar = (f: () => void) => {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
};

/** O aviso cabe agora? `pronta`: nada sendo legendado ainda. */
export function useAvisoDeNuvemAVista(pronta: boolean): boolean {
  return useSyncExternalStore(assinar, () => pedido || (pronta && !lerDispensado()));
}
