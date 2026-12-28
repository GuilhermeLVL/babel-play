/**
 * O CACHE DAS FEATURE FLAGS — memória + `localStorage['babel.flags']`, leitura síncrona.
 *
 * Saiu de `lib/flags.ts` na Fase 7 por causa do GRAFO, não da lógica: `lib/flags.ts` busca as flags
 * pelo `apiFetch` (`data/funil`), e o funil passou a precisar de LER flags (a nuvem do convidado só
 * sai para a rede com `modo_convidado` + `nuvem_convidado` ligadas — `lib/convidado`). Com a leitura
 * em `lib/flags.ts`, o ciclo `funil → convidado → flags → funil` derrubaria o portão
 * `npm run morto:ciclos`. Esta folha não importa nada do app; `lib/flags.ts` a reexporta, então
 * quem já lia `flagLigada`/`flagsAtuais` de lá continua igual.
 */
import type { FlagAvaliada, FlagsAvaliadas } from '../core/flags';
import { definirMatrizDaVitrine, FLAG_VENDA_PLANOS_V5, versaoPelaFlag } from '../core/planos';

export const CHAVE_DO_CACHE = 'babel.flags';

/** O evento que `lib/flags.ts` dispara quando o servidor muda alguma flag (o mesmo nome escrito lá). */
export const EVENTO_DAS_FLAGS = 'babel_flags_changed';

/** Aceita só a forma do servidor; flag com forma estranha é descartada (e vira "desligada"). */
export function normalizar(v: unknown): FlagsAvaliadas | null {
  if (!v || typeof v !== 'object') return null;
  const flags = (v as { flags?: unknown }).flags;
  if (!flags || typeof flags !== 'object' || Array.isArray(flags)) return null;
  const out: FlagsAvaliadas = {};
  for (const [chave, f] of Object.entries(flags as Record<string, unknown>)) {
    if (!f || typeof f !== 'object') continue;
    const { ligada, payload } = f as { ligada?: unknown; payload?: unknown };
    if (typeof ligada !== 'boolean') continue;
    out[chave] = payload === undefined ? { ligada } : { ligada, payload };
  }
  return out;
}

let estado: FlagsAvaliadas | null = null;

/**
 * A TELA segue a flag `venda_planos_v5` como o servidor a avaliou PARA ESTA CONTA (`GET /api/flags`). É só a vitrine: preço
 * cobrado, cota e webhook são decididos no servidor com a versão explícita (`core/planos.ts`, `matrizDe`).
 */
const seguirAMatriz = (flags: FlagsAvaliadas | null): void =>
  definirMatrizDaVitrine(versaoPelaFlag(flags?.[FLAG_VENDA_PLANOS_V5]?.ligada === true));

/**
 * A PRIMEIRA VISITA, antes de o servidor responder: as flags que este build presume ligadas (`VITE_FLAGS_DE_FABRICA`, lista
 * separada por vírgula, só no deploy). Sem elas, quem chegava pela primeira vez baixava e via o desenho antigo por um instante,
 * e só depois o de hoje. A resposta do servidor manda sempre: desligar a flag lá continua desligando aqui.
 */
const DE_FABRICA: FlagsAvaliadas = Object.fromEntries(
  String(import.meta.env.VITE_FLAGS_DE_FABRICA ?? '')
    .split(',')
    .map((f) => f.trim())
    .filter(Boolean)
    .map((f) => [f, { ligada: true }]),
);

function lerCacheDuravel(): FlagsAvaliadas {
  try {
    const bruto = localStorage.getItem(CHAVE_DO_CACHE);
    return (bruto && normalizar({ flags: JSON.parse(bruto) })) || DE_FABRICA;
  } catch {
    return DE_FABRICA;
  }
}

/** Síncrono: o último valor conhecido (memória → localStorage → vazio). */
export function flagsAtuais(): FlagsAvaliadas {
  if (estado === null) {
    estado = lerCacheDuravel();
    seguirAMatriz(estado);
  }
  return estado;
}

/** Troca o estado em memória (`null` = esquecer; a próxima leitura volta ao `localStorage`). */
export function definirEstadoDasFlags(novas: FlagsAvaliadas | null): void {
  estado = novas;
  seguirAMatriz(novas);
}

export function flag(chave: string): FlagAvaliada | undefined {
  return flagsAtuais()[chave];
}

/** A flag está ligada? Ausente = desligada. Síncrono. */
export function flagLigada(chave: string): boolean {
  return flag(chave)?.ligada === true;
}
