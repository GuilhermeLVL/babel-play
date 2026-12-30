import type { Pedido } from '../cenas';
import { momentoDe } from './contas';
import type { CenaViva } from './tipos';

/** Um arquivo por tema em `temas/`, descoberto pelo nome e baixado só por quem veste o tema (ou abre a tela Estilo). */
const arquivos = import.meta.glob<{ default: CenaViva }>('./temas/*.ts');
const caminho = (tema: string) => `./temas/${tema}.ts`;
export const TEMAS_COM_CENA_VIVA: readonly string[] = Object.keys(arquivos).map((a) => a.slice(8, -3));
export const cenaVivaDe = async (tema: string): Promise<CenaViva | null> =>
  (await arquivos[caminho(tema)]?.())?.default ?? null;

/** A flag `cena_viva` está ligada neste aparelho. Quem diz é o `PalcoSinal`. */
let ligada = false;
export function ligarCenaViva(sim: boolean): void {
  ligada = sim;
}
export const existeCenaViva = (tema: string): boolean => caminho(tema) in arquivos;
export const temCenaViva = (tema: string | undefined): tema is string => !!tema && ligada && existeCenaViva(tema);

/** Este pedido é do lugar do tema, e o palco das partículas descansa. O leitor é opaco: lá dentro quem desenha é o palco. */
export const aVivaCuida = (p: Pedido | null): boolean =>
  !!p &&
  temCenaViva(document.documentElement.dataset.theme) &&
  momentoDe(p.cena) !== null &&
  !p.lugar.closest('.leitor');
