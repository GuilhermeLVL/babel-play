/** O nome de cada motor de tradução, como a tela mostra. */
export const MT_ENGINE_LABELS: Record<string, string> = {
  // As duas chaves de propósito: sessões antigas gravaram 'groq-llm'; as novas gravam o id neutro.
  'groq-llm': 'Tradutor IA (servidor)',
  'server-llm-mt': 'Tradutor IA (servidor)',
  mymemory: 'MyMemory (web)',
  'opus-mt-local': 'Tradutor local (opus-mt)',
  // O pt→en do tradutor local (A9b): o Bergamot traduz no aparelho, como o opus-mt.
  'bergamot-local': 'Tradutor local (Bergamot)',
  'versormt-local': 'Tradutor local (versorMT)',
  'chrome-translator': 'Tradutor do navegador',
  // Degrau M1: palavra solta respondida por dicionário, sem MT (`lib/traducaoDePalavra.ts`).
  'dicionario-local': 'Dicionário do app',
  wiktionary: 'Wikcionário',
};

/** Estes "motores" são dicionários: a tradução é um verbete, não uma saída de máquina. */
export const DE_DICIONARIO = new Set(['dicionario-local', 'wiktionary']);
