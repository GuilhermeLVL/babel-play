/**
 * A MEDIÇÃO DO AO VIVO NA CAPTURA (openspec `economia-de-uso`, 1.1). Com a flag `medicao_de_uso` DESLIGADA o hook não conta, não
 * grava e não pede nada (só apaga o que tenha sobrado de quando ela estava ligada). Ligada:
 *   - enquanto `ativo` (gravando e sem pausa), soma o tempo de captura do dia local a cada `PASSO_MS` e no fim;
 *   - ao montar, manda os relatos dos dias que já acabaram (`POST /api/me/medicao-do-dia`) e tira da fila o que o servidor aceitou
 *     ou recusou de vez.
 * O aparelho "sem IA local" é o perfil leve (`src/lib/dispositivo/perfil.ts`), o mesmo sinal da nuvem de alívio.
 */
import { useEffect, useRef } from 'react';

import { FLAG_MEDICAO_DE_USO } from '../../core/planos';
import { enviarRelatoDoDia } from '../../data/rotas/medicaoDeUso';
import { perfilDoDispositivo } from '../dispositivo/perfil';
import { useFlag } from '../flags';
import { esquecerDia, esquecerTudo, relatosPendentes, somarAoVivo } from './minutosDoDia';

/** De quanto em quanto tempo o contador grava (uma aba fechada no meio perde no máximo isto). */
export const PASSO_MS = 30_000;

function armazem(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Manda os relatos pendentes, um por vez; para no primeiro "tentar depois". */
export async function enviarPendentes(agora = new Date()): Promise<void> {
  const a = armazem();
  if (!a) return;
  for (const relato of relatosPendentes(agora, a, perfilDoDispositivo().leve)) {
    const r = await enviarRelatoDoDia(relato);
    if (r === 'tentar_depois') return;
    esquecerDia(relato.dia, a);
  }
}

export function useMedicaoDoAoVivo(ativo: boolean): void {
  const ligada = useFlag(FLAG_MEDICAO_DE_USO);
  const ultimo = useRef<number | null>(null);

  useEffect(() => {
    /* Desligada: só APAGA o que sobrou de quando estava ligada (nenhum dado de uso fica parado no aparelho). */
    if (!ligada) esquecerTudo(armazem());
    else void enviarPendentes();
  }, [ligada]);

  useEffect(() => {
    const a = armazem();
    if (!ligada || !ativo || !a) return;
    ultimo.current = Date.now();
    const somarAteAgora = () => {
      const agora = Date.now();
      if (ultimo.current !== null) somarAoVivo(agora - ultimo.current, new Date(agora), a);
      ultimo.current = agora;
    };
    const id = setInterval(somarAteAgora, PASSO_MS);
    return () => {
      clearInterval(id);
      somarAteAgora();
      ultimo.current = null;
    };
  }, [ligada, ativo]);
}
