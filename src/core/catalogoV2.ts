import { PECAS } from './avatar/pecas';
import type { ItemDaLoja } from './tiposDaLoja';

/**
 * O CATÁLOGO NOVO DAS RECOMPENSAS V2 (onda 4): temas completos, estilos de legenda e peles de
 * cartão. Mora num arquivo próprio para a onda só ACRESCENTAR — `CATALOGO_DA_LOJA` (loja.ts)
 * concatena esta lista numa linha, e o que a onda 2 removeu lá não briga com o que entra aqui.
 *
 * SÓ SEEDS, NUNCA NÍVEL. A simulação da onda 2 (`docs/economia-v2.md`) mostrou que o XP cresce
 * 1,5–3× mais rápido que as Seeds: com o nível abrindo o item, o preço nunca chegava a valer. Por
 * isso todo item PAGO daqui tem `nivel: NIVEL_SO_SEEDS` — um nível que ninguém alcança — e a régua
 * (`soPorSeeds`) tira esses itens da vitrine de nível, da próxima recompensa e do Passe. Só os
 * padrões (legenda clássica, cartão padrão) são livres.
 *
 * Preços dentro das faixas calibradas: comum 350–450, raro 1.000–1.300, épico 2.600–3.000. Os três
 * candidatos à temporada (Observatório, Letreiro, Constelação) viraram exclusivos da Temporada 1 na
 * onda 5: sem preço (o `NIVEL_SO_SEEDS` fica: nível nenhum os abre), com `origemTemporada` (`temporada.ts` diz em que casa caem).
 */

/** Nível que nenhuma conta alcança: o item só se abre com Seeds (ou, na onda 5, pela temporada). */
export const NIVEL_SO_SEEDS = 999;

/* ── TEMAS COMPLETOS (equipam via persistTheme; tokens em `src/styles/temas-v2.css`): de graça desde 26/12/2026 ── */
export const TEMAS_V2: ItemDaLoja[] = [
  {
    id: 'tema-radio',
    tipo: 'tema',
    alvo: 'radio',
    nome: 'Rádio',
    desc: 'Baquelite e mostrador âmbar, com o ponteiro na estação e a tela do alto-falante. Som de válvula quente.',
    raridade: 'raro',
    nivel: 1,
    previa: ['#EDE3D1', '#FBF6EC', '#B8501A', '#2A1F16'],
  },
  {
    id: 'tema-papel',
    tipo: 'tema',
    alvo: 'papel',
    nome: 'Papel e tinta',
    desc: 'Folha pautada, margem vermelha e o arabesco da pena em tinta azul. Som de lápis: curto e seco.',
    raridade: 'raro',
    nivel: 1,
    previa: ['#F1EDE3', '#FFFDF7', '#1F4F8C', '#1C2230'],
  },
  {
    id: 'tema-jardim',
    tipo: 'tema',
    alvo: 'jardim',
    nome: 'Jardim',
    desc: 'Ramos de herbário e lavanda subindo pelos cantos; botões cortados em folha. Acertos em forma de coração.',
    raridade: 'raro',
    nivel: 1,
    previa: ['#E8F0E1', '#F9FCF4', '#2E7D4F', '#1C291D'],
  },
  {
    id: 'tema-agua',
    tipo: 'tema',
    alvo: 'agua',
    nome: 'Água',
    desc: 'A tela vista de dentro d’água: raios de luz, bolhas e o fundo em ondas.',
    raridade: 'epico',
    nivel: 1,
    previa: ['#D3EDF3', '#F2FBFD', '#0A7EA4', '#0B2A3B'],
  },
  {
    id: 'tema-neon',
    tipo: 'tema',
    alvo: 'neon',
    nome: 'Neon noturno',
    desc: 'A avenida em perspectiva, os prédios acesos e o sol cortado no horizonte. Acertos em raio.',
    raridade: 'epico',
    nivel: 1,
    previa: ['#0A0714', '#140F24', '#FF4FD8', '#F2EEFF'],
  },
  {
    id: 'tema-fliperama',
    tipo: 'tema',
    alvo: 'fliperama',
    nome: 'Fliperama',
    desc: 'Uma fase inteira em quadradinhos, títulos em pixel e som de onda quadrada. Acertos em quadradinhos.',
    raridade: 'epico',
    nivel: 1,
    previa: ['#0A0D19', '#14192C', '#FFD23F', '#F5F7FF'],
  },
  {
    id: 'tema-observatorio',
    tipo: 'tema',
    alvo: 'observatorio',
    nome: 'Observatório',
    desc: 'A carta do céu com círculos graduados e constelações, em títulos finos. Acertos em cometa.',
    raridade: 'epico',
    nivel: 1,
    previa: ['#070A16', '#0F1426', '#A3ACFF', '#E4E9F7'],
  },
];

/* ── OS TEMAS EM BOLINHAS (openspec `temas-em-bolinhas`; tokens em `src/styles/temas-v3.css`): grão e cenário feitos só de bolinhas ── */
export const TEMAS_V3: ItemDaLoja[] = (
  [
    ['cordel', 'Cordel', 'Sol talhado, mandacaru e papel de feira.', ['#F3E6CF', '#FAF6ED', '#B3261E', '#1B130C']],
    ['giz', 'Giz', 'Lousa verde, traço falhado e pó de giz.', ['#E2EAE2', '#F4F7F4', '#1E6B4E', '#18261F']],
    ['neve', 'Neve', 'Pinheiros, neve funda e silêncio azul.', ['#E9F0F7', '#F7F9FC', '#1F6FA8', '#13212F']],
    ['areia', 'Areia', 'Dunas penteadas pelo vento ao fim da tarde.', ['#F2E3CC', '#FAF4EC', '#A8501C', '#2B1D10']],
    ['vinil', 'Vinil', 'O disco, o selo vermelho e a agulha no sulco.', ['#ECEAE6', '#F8F7F6', '#A3221C', '#151313']],
    ['vagalume', 'Vaga-lume', 'Mato alto no escuro e luzes que piscam.', ['#E6ECDD', '#F6F8F2', '#5F6600', '#16201A']],
    ['origami', 'Origami', 'Tsurus de papel e cantos dobrados.', ['#F6EEEF', '#FCF9F9', '#B82350', '#23161B']],
    ['cinema', 'Cinema', 'A contagem do rolo e a luz do projetor.', ['#EBE7E1', '#F7F6F4', '#8A5A00', '#16130F']],
  ] as const
).map(([alvo, nome, desc, previa]) => ({
  id: `tema-${alvo}`,
  tipo: 'tema',
  alvo,
  nome,
  desc,
  raridade: 'raro',
  nivel: 1,
  previa: [...previa],
}));

/* ── ESTILOS DE LEGENDA (equipam em `transcriptSettings.estilo`; desenho em `src/lib/estilosDeLegenda.ts`
   e `src/styles/legendas.css`). A clássica é o padrão livre; o resto, só Seeds. ── */
const legenda = (
  alvo: string,
  nome: string,
  desc: string,
  raridade: 'comum' | 'raro',
  precoSeeds: number,
): ItemDaLoja => ({
  id: `leg-${alvo}`,
  tipo: 'legenda',
  alvo,
  nome,
  desc,
  raridade,
  nivel: NIVEL_SO_SEEDS,
  precoSeeds,
});

export const LEGENDAS_V2: ItemDaLoja[] = [
  {
    id: 'leg-classica',
    tipo: 'legenda',
    alvo: 'classica',
    nome: 'Legenda clássica',
    desc: 'O texto limpo, sem caixa. A palavra que você já aprendeu ganha um sublinhado verde.',
    raridade: 'comum',
    nivel: 1,
  },
  legenda(
    'cinema',
    'Legenda Cinema',
    'Faixa por trás da fala e entrada suave; a palavra aprendida muda de cor.',
    'comum',
    350,
  ),
  legenda(
    'fita',
    'Legenda Fita',
    'Marca-texto sob a fala; a palavra aprendida ganha o seu próprio destaque.',
    'comum',
    380,
  ),
  legenda(
    'contorno',
    'Legenda Contorno',
    'Contorno forte em volta das letras, para ler sobre qualquer vídeo.',
    'comum',
    420,
  ),
  legenda('vidro', 'Legenda Vidro', 'Caixa de vidro com borda fina; a fala surge de leve.', 'raro', 1000),
  legenda('maquina', 'Legenda Máquina', 'A fala aparece como se fosse datilografada.', 'raro', 1100),
  legenda('karaoke', 'Legenda Karaokê', 'Vidro, sombra e a fala escrita da esquerda para a direita.', 'raro', 1180),
  // Exclusivo da Temporada 1 (onda 5): trilha grátis. Volta à Loja por 1.190 Seeds depois de um ano.
  {
    id: 'leg-letreiro',
    tipo: 'legenda',
    alvo: 'letreiro',
    nome: 'Legenda Letreiro',
    desc: 'Fita luminosa, contorno forte e entrada suave: legenda de letreiro.',
    raridade: 'raro',
    nivel: NIVEL_SO_SEEDS,
    origemTemporada: { temporada: 't1', precoSeedsDepois: 1190 },
  },
];

/* ── PELES DE CARTÃO (a moldura muda com a palavra: nova → aprendida → dominada; desenho em
   `src/lib/pelesDeCartao.ts` e `src/styles/cartoes.css`). A padrão é livre; o resto, só Seeds. ── */
const cartao = (
  alvo: string,
  nome: string,
  desc: string,
  raridade: 'comum' | 'raro',
  precoSeeds: number,
): ItemDaLoja => ({
  id: `cartao-${alvo}`,
  tipo: 'cartao',
  alvo,
  nome,
  desc,
  raridade,
  nivel: NIVEL_SO_SEEDS,
  precoSeeds,
});

export const CARTOES_V2: ItemDaLoja[] = [
  {
    id: 'cartao-padrao',
    tipo: 'cartao',
    alvo: 'padrao',
    nome: 'Cartão padrão',
    desc: 'O cartão de sempre: a borda fica verde quando você aprende e dourada quando domina.',
    raridade: 'comum',
    nivel: 1,
  },
  cartao(
    'caderno',
    'Cartão Caderno',
    'Folha pautada: a margem acende ao aprender e a orelha dobra ao dominar.',
    'comum',
    360,
  ),
  cartao('selo', 'Cartão Selo', 'Picote de selo que vira moldura dupla quando a palavra é sua.', 'comum', 440),
  cartao('vitral', 'Cartão Vitral', 'Borda em gradiente que esquenta de nova para dominada.', 'raro', 1050),
  // Exclusivo da Temporada 1 (onda 5): trilha grátis. Volta à Loja por 1.150 Seeds depois de um ano.
  {
    id: 'cartao-constelacao',
    tipo: 'cartao',
    alvo: 'constelacao',
    nome: 'Cartão Constelação',
    desc: 'Estrelas que acendem com a palavra; a dominada brilha devagar.',
    raridade: 'raro',
    nivel: NIVEL_SO_SEEDS,
    origemTemporada: { temporada: 't1', precoSeedsDepois: 1150 },
  },
];

/** Tudo o que a onda 4 acrescenta ao catálogo, na ordem da vitrine. */
/* ── PEÇAS DO AVATAR (M6) ──
   Só as peças `tipo: 'loja'` de `core/avatar/pecas.ts` entram aqui, e só com Seeds (nunca Créditos: o perfil
   protegido não compra com dinheiro). As livres ficam FORA do catálogo (fora do catálogo = livre) e as de
   acessibilidade (aparelho auditivo, implante coclear, óculos) NUNCA são item: representação não é recompensa. */
const PRECO_DAS_PECAS_DA_LOJA: Record<string, { raridade: ItemDaLoja['raridade']; precoSeeds: number; desc: string }> =
  {
    cartola: { raridade: 'comum', precoSeeds: 400, desc: 'Cartola preta para o seu avatar.' },
    'chapeu-de-explorador': { raridade: 'comum', precoSeeds: 450, desc: 'Chapéu de aba larga para o seu avatar.' },
    capa: { raridade: 'raro', precoSeeds: 1100, desc: 'Uma capa que cai pelas costas do seu avatar.' },
  };
export const AVATAR_V2: ItemDaLoja[] = PECAS.filter((p) => p.tipo === 'loja').map((p) => ({
  id: `avatar-${p.id}`,
  tipo: 'avatar',
  alvo: p.id,
  nome: p.nome,
  desc: PRECO_DAS_PECAS_DA_LOJA[p.id].desc,
  raridade: PRECO_DAS_PECAS_DA_LOJA[p.id].raridade,
  nivel: NIVEL_SO_SEEDS,
  precoSeeds: PRECO_DAS_PECAS_DA_LOJA[p.id].precoSeeds,
}));

/**
 * O TEMA SINAL (openspec `visual-sinal`): de graça desde o começo, como o Babel. Só aparece nas listas com a flag
 * `visual_sinal` ligada (`itemVisivel` em `src/lib/loja.ts`).
 */
export const TEMA_SINAL: ItemDaLoja = {
  id: 'tema-sinal',
  tipo: 'tema',
  alvo: 'sinal',
  nome: 'Sinal',
  desc: 'Papel cru e tinta preta, com uma cor só para o que é seu. No escuro vira noite de estúdio.',
  raridade: 'comum',
  nivel: 1,
  previa: ['#F1EFE9', '#FAF9F5', '#BF3A0D', '#161512'],
};

export const CATALOGO_V2: ItemDaLoja[] = [
  TEMA_SINAL,
  ...TEMAS_V2,
  ...TEMAS_V3,
  ...LEGENDAS_V2,
  ...CARTOES_V2,
  ...AVATAR_V2,
];
