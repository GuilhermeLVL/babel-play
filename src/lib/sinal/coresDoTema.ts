import type { CoresDoCenario } from './cenario';

/** As três cores de tudo o que é feito de partículas, em `#rrggbb`. */
export interface CoresDoSinal {
  fundo: string;
  traco: string;
  destaque: string;
}

/** Qualquer cor de CSS (variável, `oklch`, `color-mix`) como `#rrggbb`: quem converte é o próprio navegador, num pixel. */
function emHex(cor: string, fundo: string): string {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const x = c.getContext('2d', { willReadFrequently: true });
  if (!x) return fundo;
  x.fillStyle = fundo;
  x.fillRect(0, 0, 1, 1);
  x.fillStyle = cor;
  x.fillRect(0, 0, 1, 1);
  const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** As três cores, lidas do tema que está valendo em `el`. */
export function coresDoTema(el: Element): CoresDoSinal {
  const s = getComputedStyle(el);
  const token = (nome: string, reserva: string) => s.getPropertyValue(nome).trim() || reserva;
  const fundo = emHex(token('--canvas', '#0c0c0b'), '#000000');
  return {
    fundo,
    traco: emHex(token('--ink', '#efece4'), fundo),
    destaque: emHex(token('--accent-ink', '#ff8c66'), fundo),
  };
}

/** As cinco do cenário (`cenario.ts`): as de cima, com a segunda e a terceira cor do tema. */
export function coresDoCenario(el: Element): CoresDoCenario {
  const s = getComputedStyle(el);
  const cor = (nome: string, fundo = '#808080') => emHex(s.getPropertyValue(nome).trim() || fundo, fundo);
  const fundo = cor('--canvas', '#000000');
  return {
    fundo,
    traco: cor('--ink', fundo),
    destaque: cor('--accent', fundo),
    raro: cor('--rare', fundo),
    bom: cor('--good', fundo),
  };
}

/** Avisa quando o tema, o modo claro/escuro ou a cor escolhida mudam no `<html>` ou no `<body>`. */
export function aoMudarOTema(avisar: () => void): () => void {
  const o = new MutationObserver(avisar);
  for (const el of [document.documentElement, document.body])
    o.observe(el, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
  return () => o.disconnect();
}
