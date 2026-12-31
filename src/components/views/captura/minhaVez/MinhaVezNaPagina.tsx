import { contextoDaFala } from '../../../../core/legendas/minhaVez';
import { useFalasComParcialVivo } from '../../../../lib/captura/parcialVivo';
import type { LegendaAoVivo } from '../legendas/LinhaDaLegenda';
import MinhaVez, { type ConfigDaMinhaVez } from './MinhaVez';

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
