import { useMemo, useState } from 'react';

import { comVozCerta, minhaFalaDaVez } from '../../../../core/legendas/minhaVez';
import type { LegendaAoVivo } from '../legendas/LinhaDaLegenda';

/**
 * Qual fala da pessoa está na "sua vez" da tela do Ao vivo, e como fechá-la. Quem desenha a legenda tira essa fala do meio das outras:
 * a mesma frase em dois lugares confunde o que é para entender com o que é para dizer.
 */
export function useVezNaPagina(
  falas: LegendaAoVivo[],
  comSomDoComputador: boolean,
  langDaPessoa: string,
  ligada: boolean,
) {
  const [fechada, setFechada] = useState<string | null>(null);
  const id = useMemo(
    () => (ligada ? minhaFalaDaVez(comVozCerta(falas, comSomDoComputador, langDaPessoa), langDaPessoa)?.id : undefined),
    [falas, comSomDoComputador, langDaPessoa, ligada],
  );
  return { id: id === fechada ? undefined : id, fechar: () => setFechada(id ?? null) };
}
