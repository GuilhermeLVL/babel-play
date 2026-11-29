/**
 * AS ROTAS DO CLIPE DE ÁUDIO DO CARTÃO NA CONTA (`/api/vocab/:id/audio`). Arquivo próprio e não `vocabulario.ts`: o `deleteCard` de lá
 * importa `lib/cartoes/audioDoCartao`, e a porta do áudio chama estas rotas (um ciclo, que o `madge` barra).
 */
import { apiFetch } from '../funil'

/**
 * O CLIPE DE ÁUDIO DO CARTÃO NA CONTA (openspec `cartao-com-audio-do-trecho` 3.1): só o adulto declarado com conta que escolheu "Na minha
 * conta" chega aqui (`lib/cartoes/audioDoCartao`); o servidor confere de novo (flag, idade, posse). Nenhuma delas lança: o cartão vale sem clipe.
 */
export async function enviarClipeDoCartao(id: string, audio: Blob, durMs: number): Promise<boolean> {
  try {
    const res = await apiFetch(`/api/vocab/${encodeURIComponent(id)}/audio`, {
      method: 'PUT',
      headers: { 'Content-Type': audio.type.split(';')[0] || 'audio/ogg', 'X-Duracao-Ms': String(Math.round(durMs)) },
      body: audio,
    })
    return res.ok
  } catch {
    return false
  }
}

/** O clipe da conta, ou `null` (o cartão não tem, a flag está desligada ou deu erro). */
export async function baixarClipeDoCartao(id: string): Promise<Blob | null> {
  try {
    const res = await apiFetch(`/api/vocab/${encodeURIComponent(id)}/audio`)
    return res.ok ? await res.blob() : null
  } catch {
    return null
  }
}

/** "Apagar todos os áudios" na conta. Devolve se tudo saiu. */
export async function apagarClipesDaConta(): Promise<boolean> {
  try {
    return (await apiFetch('/api/vocab/audio', { method: 'DELETE' })).ok
  } catch {
    return false
  }
}
