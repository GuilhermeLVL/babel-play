import { useMemo, useState } from 'react';

import { comVozCerta, contextoDaFala, minhaFalaDaVez } from '../../../../core/legendas/minhaVez';
import { useFalasComParcialVivo } from '../../../../lib/captura/parcialVivo';
import type { LegendaAoVivo } from '../legendas/LinhaDaLegenda';
import MinhaVez, { type ConfigDaMinhaVez } from './MinhaVez';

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

/** A "sua vez" presa embaixo da legenda do Ao vivo, com o texto que ainda está chegando. */
export default function MinhaVezNaPagina({
  falas,
  id,
  config,
  aoFechar,
}: {
  falas: LegendaAoVivo[];
  id: string;
  config: ConfigDaMinhaVez;
  aoFechar: () => void;
}) {
  const vivas = useFalasComParcialVivo(falas);
  const fala = vivas.find((f) => f.id === id);
  if (!fala) return null;
  return <MinhaVez fala={fala} contexto={contextoDaFala(vivas, id)} config={config} aoFechar={aoFechar} />;
}
