/** Utilitários dos PoCs da F4. Só local: o app sobe numa porta efêmera em 127.0.0.1. */
import type { AppDeTeste } from '../../../tests/caracterizacao/_app'

export { type AppDeTeste, subirApp } from '../../../tests/caracterizacao/_app'

/** Os baldes do banco são o MINUTO DO RELÓGIO: com menos de `folgaMs` no minuto, espera o próximo. */
export async function noComecoDeUmMinuto(folgaMs = 40_000): Promise<void> {
  const resta = 60_000 - (Date.now() % 60_000)
  if (resta < folgaMs) await new Promise((r) => setTimeout(r, resta + 50))
}

/** `n` chamadas em série; devolve a contagem por status e o índice (1-based) do primeiro 429. */
export async function rajada(
  s: AppDeTeste,
  n: number,
  metodo: string,
  caminho: string,
  opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<{ porStatus: Record<number, number>; primeiro429: number; retryAfter: string | null }> {
  const porStatus: Record<number, number> = {}
  let primeiro429 = 0
  let retryAfter: string | null = null
  for (let i = 0; i < n; i++) {
    const r = await s.chamar(metodo, caminho, opts)
    await r.arrayBuffer()
    porStatus[r.status] = (porStatus[r.status] ?? 0) + 1
    if (r.status === 429 && !primeiro429) {
      primeiro429 = i + 1
      retryAfter = r.headers.get('retry-after')
    }
  }
  return { porStatus, primeiro429, retryAfter }
}

export function registrar(titulo: string, dados: unknown): void {
  // Saída legível no console do vitest: é o que vai para `resultado.txt` de cada PoC.
  console.log(`[F4] ${titulo}: ${JSON.stringify(dados)}`)
}
