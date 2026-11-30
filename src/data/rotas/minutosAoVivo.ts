/**
 * O SALDO DE AO VIVO, OS GANHOS POR ESTUDO E A PERMISSÃO DE CRÉDITOS (openspec `economia-de-uso`, 2.5 a 2.8). Só com conta (ou no
 * self-host): o modo sem conta não tem servidor para conferir resultado, então não há ganho nem pergunta. Toda função devolve
 * `null` quando não houve resposta boa (rede, 404 de flag desligada, 401): quem chama segue com o que sabe, sem erro na tela.
 *
 * O pedido de ganhos NÃO leva ganho nenhum: o servidor apura o dia das linhas que ele mesmo gravou (`ganhosPorEstudo.ts`).
 */
import type { ProximoGanho } from '../../core/economia/ganhosPorEstudo';
import { apiFetch } from '../funil';

export interface SaldoDoServidor {
  /** O dia e o fuso GRAVADOS da conta (o servidor é a autoridade). */
  dia: string;
  fuso: string;
  /** Minutos ganhos estudando hoje. */
  ganhosMin: number;
  /** Minutos ganhos hoje com o premiado `minutos-20` (flag `premiado_minutos`); 0 sem a flag. */
  premiadoMin: number;
  semTeto: boolean;
  protegido: boolean;
  /** A flag `ganhos_por_estudo`: sem ela, "ganhar estudando" não existe. */
  ganhosAtivos: boolean;
  proximo: ProximoGanho;
}

const forma = (v: unknown): SaldoDoServidor | null => {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o.dia !== 'string' || typeof o.fuso !== 'string' || typeof o.ganhosMin !== 'number') return null;
  return {
    dia: o.dia,
    fuso: o.fuso,
    ganhosMin: o.ganhosMin,
    premiadoMin: typeof o.premiadoMin === 'number' && o.premiadoMin > 0 ? o.premiadoMin : 0,
    semTeto: o.semTeto === true,
    protegido: o.protegido === true,
    ganhosAtivos: o.ganhosAtivos === true,
    proximo: (o.proximo as ProximoGanho) ?? null,
  };
};

async function ler(r: Response): Promise<SaldoDoServidor | null> {
  if (!r.ok) return null;
  return forma(await r.json().catch(() => null));
}

/** `GET /api/me/minutos-ao-vivo`. */
export async function buscarSaldoDeMinutos(fuso: string | null): Promise<SaldoDoServidor | null> {
  try {
    const q = fuso ? `?fuso=${encodeURIComponent(fuso)}` : '';
    return await ler(await apiFetch(`/api/me/minutos-ao-vivo${q}`));
  } catch {
    return null;
  }
}

/** `POST /api/me/ganhos-de-minutos`: pede ao servidor que confira o dia e credite o que falta (idempotente). */
export async function conferirGanhosDeMinutos(fuso: string | null): Promise<SaldoDoServidor | null> {
  try {
    return await ler(
      await apiFetch('/api/me/ganhos-de-minutos', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(fuso ? { fuso } : {}),
      }),
    );
  } catch {
    return null;
  }
}

/** `GET /api/me/permissao-de-creditos`: `true`/`false` gravados, `null` = nunca perguntada, `undefined` = sem resposta. */
export async function lerPermissaoDeCreditos(): Promise<boolean | null | undefined> {
  try {
    const r = await apiFetch('/api/me/permissao-de-creditos');
    if (!r.ok) return undefined;
    const j = (await r.json().catch(() => null)) as { permite?: unknown } | null;
    return typeof j?.permite === 'boolean' ? j.permite : null;
  } catch {
    return undefined;
  }
}

/** `PUT /api/me/permissao-de-creditos`. */
export async function gravarPermissaoDeCreditos(permite: boolean): Promise<boolean> {
  try {
    const r = await apiFetch('/api/me/permissao-de-creditos', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ permite }),
    });
    return r.ok;
  } catch {
    return false;
  }
}
