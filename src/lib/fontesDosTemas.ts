/**
 * FONTES EXCLUSIVAS DE TEMA E DE SKIN, CARREGADAS SÓ QUANDO ESCOLHIDAS.
 *
 * As fontes vêm do próprio site (pacotes `@fontsource`, subsets latin e latin-ext; os `@font-face`
 * estão em `src/styles/fontes/`) — nada é pedido ao Google, que receberia o IP do visitante
 * (LGPD, ver docs/lgpd/operadores.md). As de BASE (Inter, Archivo, IBM Plex Mono, Silkscreen) ficam
 * em `fontes/base.css`, carregado no início. Aqui ficam as demais: o CSS de cada uma só é baixado
 * quando o tema (`data-theme`) ou a fonte (`data-fonte`) que a usa é aplicado — quem fica no tema
 * padrão não paga por Orbitron, Caveat etc. Enquanto a fonte não chega, a pilha `font-family` do
 * token cai na reserva (Archivo, Inter, Georgia, ...), com `font-display: swap`.
 */
type Pacote =
  | 'geist'
  | 'merriweather'
  | 'jetbrains-mono'
  | 'orbitron'
  | 'rajdhani'
  | 'arredondada'
  | 'caveat'
  | 'bolinhas'
  | 'emForma';

const CARREGADORES: Record<Pacote, () => Promise<unknown>> = {
  geist: () => import('../styles/fontes/geist.css'),
  merriweather: () => import('../styles/fontes/merriweather.css'),
  'jetbrains-mono': () => import('../styles/fontes/jetbrains-mono.css'),
  orbitron: () => import('../styles/fontes/orbitron.css'),
  rajdhani: () => import('../styles/fontes/rajdhani.css'),
  arredondada: () => import('../styles/fontes/arredondada.css'),
  caveat: () => import('../styles/fontes/caveat.css'),
  /* Não é fonte: a folha inteira (cores e acabamento) dos temas em bolinhas. Quem não usa um deles não a baixa. */
  bolinhas: () => import('../styles/temas-v3.css'),
  /* O mesmo para os temas em forma (openspec `temas-em-forma`). */
  emForma: () => import('../styles/temas-v4.css'),
};

const EM_BOLINHAS: readonly Pacote[] = ['bolinhas', 'geist'];
const EM_FORMA: readonly Pacote[] = ['emForma', 'geist'];

/** Tema (`data-theme`) → pacotes. Os de paleta sem fonte própria (babel, linear, ...) não entram. */
export const FONTES_POR_TEMA: Readonly<Record<string, readonly Pacote[]>> = {
  vercel: ['geist'],
  aurora: ['geist'],
  observatorio: ['geist'],
  sinal: ['geist'],
  cordel: EM_BOLINHAS,
  giz: EM_BOLINHAS,
  neve: EM_BOLINHAS,
  areia: EM_BOLINHAS,
  vinil: EM_BOLINHAS,
  vagalume: EM_BOLINHAS,
  origami: EM_BOLINHAS,
  cinema: EM_BOLINHAS,
  noite: EM_FORMA,
  onda: EM_FORMA,
  ninfeia: EM_FORMA,
  klimt: EM_FORMA,
  aguaviva: EM_FORMA,
  saturno: EM_FORMA,
  brasa: EM_FORMA,
  chuva: EM_FORMA,
  vitral: EM_FORMA,
  borboleta: EM_FORMA,
  radio: ['rajdhani'],
  papel: ['merriweather'],
  neon: ['orbitron'],
  jardim: ['arredondada'],
  /* A Água não tem fonte própria: no protótipo os títulos dela são os de sempre (Archivo). */
};

/** Fonte (`data-fonte`) → pacotes. `padrao`, `pixel` e `display` usam só as de base. */
export const FONTES_POR_FONTE: Readonly<Record<string, readonly Pacote[]>> = {
  serif: ['merriweather'],
  mono: ['jetbrains-mono'],
  cyber: ['orbitron', 'rajdhani', 'geist'],
  rounded: ['arredondada'],
  handwriting: ['caveat'],
};

const pedidos = new Set<Pacote>();

function carregar(pacotes: readonly Pacote[] | undefined): void {
  for (const p of pacotes ?? []) {
    if (pedidos.has(p)) continue;
    pedidos.add(p);
    // Falha de rede não pode quebrar a tela: fica a fonte de reserva, e uma nova escolha tenta de novo.
    CARREGADORES[p]().catch(() => pedidos.delete(p));
  }
}

export function carregarFontesDoTema(tema: string): void {
  carregar(FONTES_POR_TEMA[tema]);
}

/** A folha de cores do tema já chegou? `null` = as cores dele vêm no CSS inicial, não há o que esperar. */
export const folhaDoTema = (tema: string): Promise<unknown> | null => {
  const pacotes = FONTES_POR_TEMA[tema];
  const folha = pacotes === EM_BOLINHAS ? 'bolinhas' : pacotes === EM_FORMA ? 'emForma' : null;
  return folha && CARREGADORES[folha]().catch(() => undefined);
};

export function carregarFontesDaFonte(fonte: string): void {
  carregar(FONTES_POR_FONTE[fonte]);
}
