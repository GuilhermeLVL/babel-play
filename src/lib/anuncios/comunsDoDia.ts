/**
 * OS ANÚNCIOS COMUNS DO DIA (openspec `economia-de-uso`, D5/3.2): no máximo `LIMITE_DE_COMUNS_POR_DIA` (2) por dia local
 * por pessoa. A política (`podeMostrar`) lê `comunsDoDia()` pelo pedido; quem reserva a vaga ao mostrar é
 * `EspacoDeAnuncio` (`reservarComum`), de modo que dois espaços montando juntos não passem do teto.
 *
 * O contador é USO DA PESSOA e fica SÓ NESTE APARELHO, pelo armazém por conta (`criarChaveLocalPorConta`): trocar de
 * conta ou sair o apaga, e a conta B não herda a contagem da A. Sem storage, vale uma memória da página, também
 * marcada com o dono. O dia é o LOCAL do aparelho (o da pessoa), como na `politicaDeAnuncio`.
 */
import { LIMITE_DE_COMUNS_POR_DIA } from '../../core/planos';
import { criarChaveLocalPorConta } from '../armazemLocalPorConta';
import { donoDaIdentidade } from '../identidade';

interface Contagem {
  dia: string;
  n: number;
  /** Quando o último comum foi reservado (ms). Atravessa a virada do dia: o intervalo de 10 min não zera à meia-noite. */
  ultimo?: number;
}

export const CHAVE_DOS_COMUNS_DO_DIA = 'babel.anuncios.comunsDoDia';

const guardado = criarChaveLocalPorConta<Contagem>(CHAVE_DOS_COMUNS_DO_DIA, { nome: 'anuncios-comuns-do-dia' });

/* Sem storage: a memória da página, com o dono (a contagem de uma conta nunca vale para outra). */
let naMemoria: (Contagem & { dono: string | null }) | null = null;

/** O dia LOCAL (`AAAA-MM-DD`) de `agora`. */
export function diaLocalDe(agora: number): string {
  const d = new Date(agora);
  const dois = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

function ler(dia: string): number {
  const g = guardado.ler();
  if (g && g.dia === dia && Number.isFinite(g.n) && g.n > 0) return Math.trunc(g.n);
  if (naMemoria && naMemoria.dia === dia && naMemoria.dono === donoDaIdentidade()) return naMemoria.n;
  return 0;
}

/** Quando esta conta viu o último anúncio comum neste aparelho (ms), ou `null`. */
export function ultimoComumEm(): number | null {
  const g = guardado.ler();
  const u = g && Number.isFinite(g.ultimo) && (g.ultimo as number) > 0 ? (g.ultimo as number) : null;
  const m = naMemoria && naMemoria.dono === donoDaIdentidade() ? (naMemoria.ultimo ?? null) : null;
  return Math.max(u ?? 0, m ?? 0) || null;
}

/** Quantos anúncios comuns esta conta já viu hoje neste aparelho. */
export function comunsDoDia(agora: number = Date.now()): number {
  return ler(diaLocalDe(agora));
}

/**
 * Reserva UMA vaga de comum para hoje. `false` = o teto do dia já foi usado (nada é gravado); `true` = a vaga é sua e a
 * contagem sobe. Síncrono: dois espaços na mesma tela reservam um depois do outro.
 */
export function reservarComum(agora: number = Date.now()): boolean {
  const dia = diaLocalDe(agora);
  const n = ler(dia);
  if (n >= LIMITE_DE_COMUNS_POR_DIA) return false;
  const novo = { dia, n: n + 1, ultimo: agora };
  if (!guardado.gravar(novo)) naMemoria = { ...novo, dono: donoDaIdentidade() };
  return true;
}

/** SÓ PARA TESTES: esquece a contagem da memória da página e a do armazém. */
export function _reiniciarComunsDoDia(): void {
  naMemoria = null;
  guardado.apagar();
}
