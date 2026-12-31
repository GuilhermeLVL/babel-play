/**
 * QUANTAS PALAVRAS HOJE: UM NÚMERO SÓ, EM TODA TELA (etapa 2 do plano de 28/12/2026).
 *
 * O Início e o menu mostravam tudo o que está vencido na conta ("Revisar 804 palavras, uns 281 min") e Cartões mostrava a rodada
 * de hoje, com o limite do dia ("20 palavras querem voltar"). Quem abre o app via uma dívida que a tela seguinte desmentia. Aqui
 * sai a mesma conta de Cartões (`hojeDosCartoes`: conteúdo escolhido, limites e o que já foi feito hoje) para quem precisar dela.
 */
import { useEffect, useState } from 'react';

import { FLAG_ESTUDO_REVISAO_V2 } from '../../core/planos';
import { useConteudo } from '../conteudo/loja';
import { useFlag } from '../flags';
import { useLangConfig } from '../langConfig';
import { baseLang } from '../languages';
import type { Hoje } from './estadoDeHoje';

/** O número que as telas dizem: a rodada de agora; sem rodada possível, o que espera; com o limite do dia feito, nenhuma. */
export const quantasHoje = (dia: Pick<Hoje, 'rodada' | 'vencem' | 'tetoDeHoje'>): number =>
  dia.tetoDeHoje ? 0 : dia.rodada || dia.vencem;

/**
 * A revisão de hoje, ou `null` enquanto não se sabe (sem conta, sem rede): quem mostra não inventa número. `versao` muda quando
 * algo do estudo mudou (o App troca `metrics` depois de cada escrita). As leituras são as de Cartões, na memória curta do app.
 */
export function useRevisaoDeHoje(ligado: boolean, versao?: unknown): Hoje | null {
  const conteudo = useConteudo();
  const { studying } = useLangConfig();
  const v2 = useFlag(FLAG_ESTUDO_REVISAO_V2);
  const [hoje, setHoje] = useState<Hoje | null>(null);
  const idioma = conteudo.idioma || baseLang(studying);
  useEffect(() => {
    if (!ligado) {
      setHoje(null);
      return;
    }
    let vivo = true;
    void import('./lerRevisaoDeHoje')
      .then((m) => m.lerRevisaoDeHoje(conteudo, idioma, v2))
      .then((h) => vivo && setHoje(h))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [ligado, versao, conteudo, idioma, v2]);
  return hoje;
}
