/**
 * O CATÁLOGO DE VOZES DA NUVEM (openspec `interprete-vozes-por-falante`, 2.1): `GET /api/ai/vozes?idioma=`. Atrás da flag
 * `interprete_voz_por_falante` (404 desligada) e só com a voz natural no plano (`nuvem: false` e lista vazia nos outros).
 * Devolve `null` quando não houve resposta boa (rede, 404, 401, forma estranha): quem chama segue com a voz de sempre.
 */
import type { VozDoCatalogo } from '../../core/voz/vozPorFalante';
import { apiFetch } from '../funil';

export interface CatalogoDeVozesDoServidor {
  idioma: string;
  /** A pessoa pode ESCOLHER entre vozes neste idioma (o Chatterbox sozinho não deixa). */
  selecionavel: boolean;
  /** O plano tem a voz natural da nuvem; sem ela a lista vem vazia. */
  nuvem: boolean;
  vozes: VozDoCatalogo[];
}

const GENEROS = new Set(['feminina', 'masculina']);

function forma(v: unknown): CatalogoDeVozesDoServidor | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o.idioma !== 'string' || !Array.isArray(o.vozes)) return null;
  const vozes: VozDoCatalogo[] = [];
  for (const x of o.vozes) {
    const r = x as Record<string, unknown> | null;
    if (
      r &&
      typeof r.id === 'string' &&
      typeof r.nome === 'string' &&
      typeof r.genero === 'string' &&
      GENEROS.has(r.genero) &&
      typeof r.motor === 'string'
    )
      vozes.push({
        id: r.id,
        nome: r.nome,
        genero: r.genero as VozDoCatalogo['genero'],
        idioma: o.idioma,
        motor: r.motor,
      });
  }
  return { idioma: o.idioma, selecionavel: o.selecionavel === true, nuvem: o.nuvem === true, vozes };
}

/** `GET /api/ai/vozes?idioma=`. */
export async function buscarVozesDoIdioma(idioma: string): Promise<CatalogoDeVozesDoServidor | null> {
  try {
    const r = await apiFetch(`/api/ai/vozes?idioma=${encodeURIComponent(idioma)}`);
    if (!r.ok) return null;
    return forma(await r.json().catch(() => null));
  } catch {
    return null;
  }
}
