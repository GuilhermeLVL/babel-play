/**
 * O GUIA DA TELA (protótipo "Frasy Sinal"; openspec `caminhos-a-vista`): as partículas mostram onde tocar. Cada botão que vale
 * a pena apresentar diz isso nele mesmo, com `{...guia(...)}`, e o `GuiaDoSinal` cuida do resto:
 *
 *  - `passo`: na primeira visita, a tela se apresenta: um botão depois do outro, na ordem dos passos;
 *  - `espera`: a dica do próximo passo, para quem ficou parado por tantos segundos (ou tocou várias vezes onde não há nada).
 *
 * Cada dica aparece uma vez por aparelho, some no primeiro toque e se desliga no menu da conta.
 */
export function guia(id: string, frase: string, o: { passo?: number; espera?: number } = {}) {
  return {
    'data-guia': id,
    'data-guia-frase': frase,
    'data-guia-passo': o.passo,
    'data-guia-espera': o.espera,
  };
}

const LS_GUIA = 'frasy.guia';
const LS_VISTAS = 'frasy.guia.vistas';
const ouvintes = new Set<() => void>();

const ler = (chave: string): string | null => {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
};
const gravar = (chave: string, valor: string) => {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
};

export const guiaLigado = (): boolean => ler(LS_GUIA) !== '0';
/** Religar traz de volta também as dicas que já tinham aparecido. */
export function ligarGuia(v: boolean): void {
  gravar(LS_GUIA, v ? '1' : '0');
  if (v) {
    vistas = new Set();
    gravar(LS_VISTAS, '');
  }
  for (const f of ouvintes) f();
}
export function assinarGuia(f: () => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

let vistas: Set<string> | null = null;
const lerVistas = () => (vistas ??= new Set((ler(LS_VISTAS) ?? '').split(' ').filter(Boolean)));
export const jaViu = (id: string): boolean => lerVistas().has(id);
export function marcarVista(id: string): void {
  if (jaViu(id)) return;
  lerVistas().add(id);
  gravar(LS_VISTAS, [...lerVistas()].join(' '));
}

/** O ponto `u` (0 a 1) do contorno de um retângulo, com folga: o trilho por onde as partículas andam. */
export function trilho(r: { left: number; top: number; width: number; height: number }, u: number): [number, number] {
  const folga = 9;
  const w = r.width + folga * 2;
  const h = r.height + folga * 2;
  const x = r.left - folga;
  const y = r.top - folga;
  let d = (((u % 1) + 1) % 1) * 2 * (w + h);
  if (d < w) return [x + d, y];
  d -= w;
  if (d < h) return [x + w, y + d];
  d -= h;
  if (d < w) return [x + w - d, y + h];
  return [x, y + h - (d - w)];
}

/** Está à vista, por inteiro, ligado e sem nada por cima? */
export function aVista(el: HTMLElement): boolean {
  if ((el as HTMLButtonElement).disabled || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 8 || r.height < 8 || r.top < 0 || r.left < 0 || r.bottom > innerHeight + 2 || r.right > innerWidth + 2)
    return false;
  const noMeio = document.elementFromPoint?.(r.left + r.width / 2, r.top + r.height / 2);
  return !noMeio || el.contains(noMeio) || noMeio.contains(el);
}

const naTela = (atributo: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-guia][${atributo}]`)].filter(
    (el) => !jaViu(el.dataset.guia!) && aVista(el),
  );
/** Os botões que esta tela ainda não apresentou, na ordem. */
export const porApresentar = (): HTMLElement[] =>
  naTela('data-guia-passo').sort((a, b) => Number(a.dataset.guiaPasso) - Number(b.dataset.guiaPasso));
/** O próximo passo de quem ficou parado: o de menor espera. */
export const proximoPasso = (): HTMLElement | undefined =>
  naTela('data-guia-espera').sort((a, b) => Number(a.dataset.guiaEspera) - Number(b.dataset.guiaEspera))[0];
