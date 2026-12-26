import type { PacoteDaHistoria } from '../../core/historia/tipos';
import { baseLang } from '../languages';

/** Os livros do catálogo que já têm história animada, com uma pasta por capítulo em `public/historias/`, na ordem, e o idioma da tradução. */
const HISTORIAS: Readonly<Record<string, { capitulos: readonly string[]; traducao: string }>> = {
  'se-lewis-carroll-alices-adventures-in-wonderland-john-tenniel': {
    capitulos: [
      'alice-1',
      'alice-2',
      'alice-3',
      'alice-4',
      'alice-5',
      'alice-6',
      'alice-7',
      'alice-8',
      'alice-9',
      'alice-10',
      'alice-11',
      'alice-12',
    ],
    traducao: 'pt',
  },
};

/** As pastas dos capítulos já animados do livro; `null` sem história ou com a tradução em outro idioma que o da pessoa. */
export function capitulosDaHistoria(livroId: string, idiomaDaPessoa: string): string[] | null {
  const h = Object.prototype.hasOwnProperty.call(HISTORIAS, livroId) ? HISTORIAS[livroId] : null;
  return h && baseLang(idiomaDaPessoa) === h.traducao ? h.capitulos.map((c) => `/historias/${c}/`) : null;
}

/** Baixa o pacote (texto, tempos e direção de cena). As imagens e o áudio descem depois, quando a história pede. */
export async function carregarHistoria(pasta: string, sinal?: AbortSignal): Promise<PacoteDaHistoria> {
  const r = await fetch(`${pasta}pacote.json`, { signal: sinal });
  if (!r.ok) throw new Error(`historia ${r.status}`);
  const p = (await r.json()) as PacoteDaHistoria;
  if (p.versao !== 1) throw new Error('historia: versão desconhecida');
  return p;
}
