/**
 * O RELATO DO DIA da medição de uso (openspec `economia-de-uso`, 1.1): `POST /api/me/medicao-do-dia`, só com conta (o modo sem
 * conta não tem para onde mandar; `tests/contratos/rotas-espelhadas.test.ts` cobre `/api/me`). O corpo é o `RelatoDoDia` do core,
 * e nada mais.
 *
 * O que a resposta diz ao cliente: `enviado` (2xx) e `descartar` (4xx: fora do contrato, flag desligada no servidor, sem conta)
 * tiram o dia da fila; `tentar_depois` (rede, 5xx) o mantém para a próxima abertura.
 */
import type { RelatoDoDia } from '../../core/economia/medicaoDeUso';
import { apiFetch } from '../funil';

export type ResultadoDoEnvio = 'enviado' | 'descartar' | 'tentar_depois';

export async function enviarRelatoDoDia(relato: RelatoDoDia): Promise<ResultadoDoEnvio> {
  try {
    const r = await apiFetch('/api/me/medicao-do-dia', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(relato),
    });
    if (r.ok) return 'enviado';
    return r.status >= 400 && r.status < 500 ? 'descartar' : 'tentar_depois';
  } catch {
    return 'tentar_depois';
  }
}
