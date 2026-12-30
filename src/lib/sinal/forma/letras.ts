/**
 * A LETRA DOS TÍTULOS DE CADA TEMA (openspec `temas-em-forma`). Cada uma é um arquivo pequeno, do próprio site, baixado só por quem veste
 * o tema (ou abre a tela Estilo). O nome da família está em `styles/temasEmForma.css`; aqui, só de onde ela vem.
 */
const arquivos = import.meta.glob('../../../styles/fontes/temas/*.css');
const LETRA: Readonly<Record<string, string>> = {
  agua: 'quicksand',
  areia: 'marcellus',
  jardim: 'fraunces',
  vagalume: 'gloock',
  neve: 'jost',
  aurora: 'syne',
  observatorio: 'forum',
  origami: 'zen-maru-gothic',
  cordel: 'alfa-slab-one',
  vinil: 'righteous',
  cinema: 'limelight',
  neon: 'tilt-neon',
  premium: 'playfair-display',
  noite: 'young-serif',
  onda: 'shippori-mincho',
  ninfeia: 'cormorant-garamond',
  klimt: 'poiret-one',
  aguaviva: 'comfortaa',
  saturno: 'unbounded',
  brasa: 'bitter',
  chuva: 'josefin-sans',
  vitral: 'cinzel',
  borboleta: 'italiana',
};
const DE_ANTES: Readonly<Record<string, () => Promise<unknown>>> = {
  giz: () => import('../../../styles/fontes/caveat.css'),
  notion: () => import('../../../styles/fontes/newsreader.css'),
};
const pedidas = new Set<string>();
export function carregarLetraDoTema(tema: string | undefined): void {
  if (!tema || pedidas.has(tema)) return;
  const carregar = DE_ANTES[tema] ?? arquivos[`../../../styles/fontes/temas/${LETRA[tema]}.css`];
  if (!carregar) return;
  pedidas.add(tema);
  /* sem rede fica a letra de reserva, e a próxima escolha tenta de novo */
  carregar().catch(() => pedidas.delete(tema));
}
