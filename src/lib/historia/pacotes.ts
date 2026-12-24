import type { PacoteDaHistoria } from '../../core/historia/tipos';
import { baseLang } from '../languages';

/** Os livros do catálogo que já têm história animada, com a pasta em `public/historias/` e o idioma da tradução. */
const HISTORIAS: Readonly<Record<string, { pasta: string; traducao: string }>> = {
  'se-lewis-carroll-alices-adventures-in-wonderland-john-tenniel': { pasta: 'alice-1', traducao: 'pt' },
};

/** A pasta da história do livro, ou `null` se não há história, ou se a tradução dela não é no idioma da pessoa. */
export function pastaDaHistoria(livroId: string, idiomaDaPessoa: string): string | null {
  const h = Object.prototype.hasOwnProperty.call(HISTORIAS, livroId) ? HISTORIAS[livroId] : null;
  return h && baseLang(idiomaDaPessoa) === h.traducao ? `/historias/${h.pasta}/` : null;
}

/** Baixa o pacote (texto, tempos e direção de cena). As imagens e o áudio descem depois, quando a história pede. */
export async function carregarHistoria(pasta: string, sinal?: AbortSignal): Promise<PacoteDaHistoria> {
  const r = await fetch(`${pasta}pacote.json`, { signal: sinal });
  if (!r.ok) throw new Error(`historia ${r.status}`);
  const p = (await r.json()) as PacoteDaHistoria;
  if (p.versao !== 1) throw new Error('historia: versão desconhecida');
  return p;
}
