/**
 * O PAR CLARO/ESCURO DE CADA TEMA — a prévia `.paleta.duas` do protótipo aprovado ("o tema é um
 * par, não uma cor só"): três cores do claro (cartão, fundo, destaque) e três do escuro.
 *
 * Tabela e não leitura do CSS em tempo de execução: com o app no escuro, um elemento de sonda
 * `[data-theme=x]` herda `.dark` do `<html>` e não há como medir o claro. Os valores são os de
 * `src/index.css` (e de `src/styles/temas-v2.css`), e `tests/parDoTema.test.ts` falha se divergirem.
 */
export const PAR_DO_TEMA: Record<string, { claro: [string, string, string]; escuro: [string, string, string] }> = {
  babel: { claro: ['#F5F2EA', '#E6E2D6', '#F04E23'], escuro: ['#211C17', '#17130F', '#FF6B3D'] },
  linear: { claro: ['#ffffff', '#f9f9fb', '#5e6ad2'], escuro: ['#121216', '#08080a', '#5e6ad2'] },
  vercel: { claro: ['#fafafa', '#ffffff', '#000000'], escuro: ['#111111', '#000000', '#ffffff'] },
  mochi: { claro: ['#fdf6e3', '#f3efdf', '#87c095'], escuro: ['#343f44', '#2d353b', '#a7c080'] },
  notion: { claro: ['#f7f7f5', '#ffffff', '#2383e2'], escuro: ['#202020', '#191919', '#2eaadc'] },
  premium: { claro: ['#FDFCF8', '#F3F0E8', '#85631F'], escuro: ['#15171A', '#0B0C0E', '#D9B978'] },
  aurora: { claro: ['#0E1626', '#070B14', '#4ADE80'], escuro: ['#0E1626', '#070B14', '#4ADE80'] },
  /* Recompensas v2, onda 4: os valores são os de `src/styles/temas-v2.css`. */
  radio: { claro: ['#FBF6EC', '#EDE3D1', '#B8501A'], escuro: ['#241A12', '#19120C', '#FFA451'] },
  papel: { claro: ['#FFFDF7', '#F1EDE3', '#1F4F8C'], escuro: ['#1B1E25', '#13151A', '#8FB6F2'] },
  neon: { claro: ['#FFFFFF', '#F3F0FA', '#B5157F'], escuro: ['#140F24', '#0A0714', '#FF4FD8'] },
  fliperama: { claro: ['#FFFFFF', '#E6ECF6', '#D1143A'], escuro: ['#14192C', '#0A0D19', '#FFD23F'] },
  jardim: { claro: ['#F9FCF4', '#E8F0E1', '#2E7D4F'], escuro: ['#17231A', '#0F1912', '#7FD18F'] },
  observatorio: { claro: ['#F8FAFD', '#E7EBF3', '#3543A8'], escuro: ['#0F1426', '#070A16', '#A3ACFF'] },
  agua: { claro: ['#F2FBFD', '#D3EDF3', '#0A7EA4'], escuro: ['#0E2634', '#06141D', '#4FD3EA'] },
  sinal: { claro: ['#FAF9F5', '#F1EFE9', '#BF3A0D'], escuro: ['#181715', '#0C0C0B', '#FF6633'] },
  /* Os temas em bolinhas: `src/styles/temas-v3.css`. */
  cordel: { claro: ['#faf6ed', '#f3e6cf', '#b3261e'], escuro: ['#251e17', '#17100a', '#f2a33a'] },
  giz: { claro: ['#f4f7f4', '#e2eae2', '#1e6b4e'], escuro: ['#223129', '#14231c', '#f5d76e'] },
  neve: { claro: ['#f7f9fc', '#e9f0f7', '#1f6fa8'], escuro: ['#19222b', '#0b141d', '#8ccbf2'] },
  areia: { claro: ['#faf4ec', '#f2e3cc', '#a8501c'], escuro: ['#292117', '#1b130b', '#f0a35b'] },
  vinil: { claro: ['#f8f7f6', '#eceae6', '#a3221c'], escuro: ['#1c1b1b', '#0e0d0d', '#ff7a5c'] },
  vagalume: { claro: ['#f6f8f2', '#e6ecdd', '#5f6600'], escuro: ['#151b19', '#070d0b', '#d9f24f'] },
  origami: { claro: ['#fcf9f9', '#f6eeef', '#b82350'], escuro: ['#261d21', '#170f13', '#ff8fa8'] },
  cinema: { claro: ['#f7f6f4', '#ebe7e1', '#8a5a00'], escuro: ['#1a1917', '#0b0a09', '#f2c14e'] },
  /* Os temas em forma: `src/styles/temas-v4.css`. */
  noite: { claro: ['#f9fafe', '#e8ecf6', '#88610c'], escuro: ['#101732', '#060a1c', '#f6c945'] },
  onda: { claro: ['#fbf6ea', '#f0e7d2', '#8d592e'], escuro: ['#15212f', '#0a1420', '#e9b872'] },
  ninfeia: { claro: ['#f8fcfa', '#e4eee9', '#2c7454'], escuro: ['#152225', '#0b1518', '#86c59a'] },
  klimt: { claro: ['#fdf8ec', '#f4ead2', '#8c600a'], escuro: ['#1f190f', '#120e08', '#e3b13c'] },
  aguaviva: { claro: ['#fbfaff', '#ecebf8', '#b02c7c'], escuro: ['#12142a', '#080a1a', '#ff8fc8'] },
  saturno: { claro: ['#fcfaf8', '#f0ebe6', '#9a5718'], escuro: ['#17141d', '#0b0910', '#eab27a'] },
  brasa: { claro: ['#fff8f1', '#f7e9dc', '#b24806'], escuro: ['#1f130e', '#120906', '#ff8a2b'] },
  chuva: { claro: ['#f8fafb', '#e6ebee', '#1c6f7c'], escuro: ['#171e25', '#0c1116', '#8fd0d8'] },
  vitral: { claro: ['#fbf9fc', '#efebf2', '#955c02'], escuro: ['#191522', '#0d0a14', '#f2b63c'] },
  borboleta: { claro: ['#fdfbf6', '#f3efe6', '#ad510b'], escuro: ['#191c22', '#0d0f14', '#ff9a3d'] },
};
