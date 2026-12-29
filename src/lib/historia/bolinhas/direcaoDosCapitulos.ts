import type { Quatro } from './direcao';

/**
 * A DIREÇÃO DAS CENAS DOS CAPÍTULOS 2 A 12, só em dados: todas têm duas camadas, o chão e o céu (0) e as figuras (1). Medidas em
 * pontos da gravura (800 × 538). O palco pisca só as DUAS primeiras elipses de `olhos`: quando há mais gente na cena, estão
 * aqui os de quem conduz a conversa, ou os maiores. A `boca` mexe em toda fala entre aspas, seja de quem for: é a de quem mais
 * fala na cena.
 *
 * Nenhuma é `fechado`: ali só a bolinha de parede (tipo 5) escurece longe da luz, e estas cenas não têm nenhuma, então o salão e
 * o poço ficariam claros como de dia. Eles são escuros porque `luzes` os conta sempre à noite, com o lampião em `luzDaNoite`.
 */
export interface Ficha {
  /** Como a cena chega na primeira vez do episódio: [viagem, segundos]. As viagens estão em `sombras.ts` (`VIAGEM`). */
  chega: [number, number];
  cy: number;
  cabe: [number, number];
  largo?: [number, number];
  alto?: [number, number];
  luz: Quatro;
  luzDaNoite?: Quatro;
  fechado?: boolean;
  raios?: Quatro;
  olhos?: Quatro[];
  boca?: [number, number, number];
}

export const DIRECAO_DOS_CAPITULOS: Record<string, Ficha> = {
  /* ── capítulo 2 ── */
  /* Alice comprida demais, de cabeça no teto do salão */
  d0: {
    chega: [4, 1.7],
    cy: 274,
    cabe: [480, 555],
    largo: [-50, 840],
    alto: [-90, 630],
    luz: [400, 40, 340, 1],
    luzDaNoite: [400, 200, 290, 1.15],
    olhos: [
      [331.5, 107, 8.5, 8.5],
      [317.5, 136, 8, 7],
    ],
    boca: [354, 138, 5],
  },
  /* Alice deitada, espiando o jardim pela portinha */
  d1: {
    chega: [3, 1.8],
    cy: 271,
    cabe: [780, 500],
    largo: [-50, 850],
    alto: [-70, 600],
    luz: [712, 320, 340, 1],
    luzDaNoite: [690, 320, 330, 1.2],
    olhos: [
      [530, 254, 12, 9.5],
      [570, 279.5, 10.5, 9],
    ],
    boca: [523, 305, 10],
  },
  /* o Coelho Branco de volta, com o leque */
  d2: {
    chega: [0, 1.5],
    cy: 278,
    cabe: [490, 535],
    largo: [50, 730],
    alto: [-80, 620],
    luz: [640, -20, 330, 1],
    luzDaNoite: [470, 180, 230, 1.05],
    olhos: [[391, 158, 16, 11.5]],
    boca: [430, 206, 9],
  },
  /* Alice se abanando: quem sou eu? */
  d3: {
    chega: [5, 1.7],
    cy: 273,
    cabe: [600, 540],
    largo: [0, 780],
    alto: [-90, 620],
    luz: [620, 20, 330, 1],
    luzDaNoite: [450, 150, 240, 1.1],
    olhos: [
      [358, 118, 11, 8],
      [399, 106.5, 8.5, 7.5],
    ],
    boca: [391, 152, 8],
  },
  /* o pequeno crocodilo do Nilo */
  d4: {
    chega: [7, 1.8],
    cy: 277,
    cabe: [710, 550],
    largo: [-50, 880],
    alto: [-90, 630],
    luz: [620, 10, 380, 1],
    luzDaNoite: [480, 300, 280, 1.05],
    raios: [620, 10, 2.3, 1],
    olhos: [[413, 268.5, 12.5, 10.5]],
  },
  /* tchibum no lago de lágrimas, ao pé da mesa */
  d5: {
    chega: [3, 1.5],
    cy: 278,
    cabe: [710, 535],
    largo: [-80, 870],
    alto: [-80, 620],
    luz: [300, -30, 380, 1],
    luzDaNoite: [280, 300, 260, 1.1],
    olhos: [
      [254, 306.5, 7.5, 7.5],
      [285, 294.5, 6.5, 6],
    ],
    boca: [283, 332, 9],
  },
  /* Alice e o Rato nadando */
  d6: {
    chega: [7, 1.8],
    cy: 256,
    cabe: [740, 430],
    largo: [-50, 850],
    alto: [-50, 550],
    luz: [560, -20, 380, 1],
    luzDaNoite: [400, 210, 270, 1.1],
    olhos: [[471, 298, 12, 10]],
    boca: [320, 192.5, 9],
  },
  /* o Rato salta de medo dos gatos */
  d7: {
    chega: [4, 1.4],
    cy: 264,
    cabe: [750, 515],
    largo: [-70, 850],
    alto: [-80, 600],
    luz: [420, -30, 370, 1],
    luzDaNoite: [400, 200, 290, 1.1],
    olhos: [
      [596.5, 151, 9.5, 9.5],
      [637, 156, 10, 9.5],
    ],
    boca: [146, 190, 8],
  },
  /* todos nadam para a margem */
  d8: {
    chega: [7, 1.8],
    cy: 282,
    cabe: [780, 535],
    largo: [-50, 850],
    alto: [-80, 620],
    luz: [540, 0, 390, 1],
    luzDaNoite: [430, 270, 310, 1.05],
    raios: [540, 0, 2.1, 1],
    olhos: [
      [224, 291, 8.5, 7],
      [255.5, 285, 7, 6.5],
    ],
    boca: [244, 318, 9],
  },
  /* ── capítulo 3 ── */
  /* o grupo pingando na margem */
  e0: {
    chega: [7, 1.8],
    cy: 276,
    cabe: [780, 575],
    largo: [-50, 850],
    alto: [-100, 640],
    luz: [560, -20, 400, 1],
    luzDaNoite: [420, 190, 310, 1.05],
    olhos: [
      [526, 314.5, 7.5, 7],
      [429, 78.8, 9.3, 9.8],
    ],
    boca: [506, 334, 7],
  },
  /* o Rato no toco e a roda em volta */
  e1: {
    chega: [0, 1.6],
    cy: 276,
    cabe: [780, 560],
    largo: [-50, 850],
    alto: [-90, 630],
    luz: [600, -20, 390, 1],
    luzDaNoite: [390, 140, 310, 1.05],
    olhos: [
      [383.5, 66.5, 7, 7],
      [441.5, 311, 7.5, 7.5],
    ],
    boca: [364, 93, 8],
  },
  /* o Dodô pensando, de dedo no bico */
  e2: {
    chega: [0, 1.5],
    cy: 276,
    cabe: [480, 590],
    largo: [60, 740],
    alto: [-110, 650],
    luz: [240, -20, 330, 1],
    luzDaNoite: [340, 130, 240, 1.1],
    olhos: [[332, 63.5, 12.5, 11.5]],
    boca: [318, 95, 10],
  },
  /* a corrida maluca */
  e3: {
    chega: [6, 1.9],
    cy: 276,
    cabe: [780, 550],
    largo: [-50, 850],
    alto: [-90, 630],
    luz: [400, -50, 420, 1],
    luzDaNoite: [400, 260, 340, 1.05],
    olhos: [
      [191, 128, 6, 5],
      [211.5, 129.5, 3.8, 4.5],
    ],
  },
  /* Alice distribui os prêmios */
  e4: {
    chega: [3, 1.6],
    cy: 276,
    cabe: [780, 565],
    largo: [-50, 850],
    alto: [-100, 630],
    luz: [620, -20, 400, 1],
    luzDaNoite: [420, 200, 310, 1.1],
    olhos: [
      [389, 88.5, 8, 5.5],
      [416.5, 90, 6, 4.5],
    ],
    boca: [205, 144, 11],
  },
  /* o Dodô entrega o dedal */
  e5: {
    chega: [0, 1.6],
    cy: 276,
    cabe: [780, 525],
    largo: [-50, 850],
    alto: [-80, 610],
    luz: [380, -30, 400, 1],
    luzDaNoite: [425, 235, 300, 1.1],
    olhos: [[95, 102, 8.5, 9]],
    boca: [333, 169, 10],
  },
  /* o Rato conta, e o rabo dá voltas */
  e6: {
    chega: [1, 1.9],
    cy: 276,
    cabe: [780, 545],
    largo: [-50, 850],
    alto: [-90, 620],
    luz: [420, -30, 380, 1],
    luzDaNoite: [400, 180, 300, 1.1],
    olhos: [
      [509.5, 127, 8.5, 9],
      [548, 121.5, 10.5, 9.5],
    ],
    boca: [264, 222, 10],
  },
  /* Fúria, o cachorro juiz */
  e7: {
    chega: [4, 1.5],
    cy: 276,
    cabe: [700, 590],
    largo: [-60, 860],
    alto: [-110, 650],
    luz: [640, -20, 370, 1],
    luzDaNoite: [470, 170, 280, 1.1],
    olhos: [
      [368, 133, 13, 11],
      [449, 131, 6.5, 6],
    ],
    boca: [425, 195, 15],
  },
  /* Alice sozinha na beira do lago */
  e8: {
    chega: [0, 1.8],
    cy: 276,
    cabe: [710, 575],
    largo: [-50, 850],
    alto: [-100, 640],
    luz: [660, 30, 390, 1],
    luzDaNoite: [340, 190, 250, 1.1],
    raios: [660, 20, 2.4, 1],
    olhos: [
      [286, 134, 11, 7],
      [323.5, 133, 8.5, 6.5],
    ],
    boca: [307, 169, 8],
  },
  /* ── capítulo 4 ── */
  /* o Coelho Branco procura o leque */
  f0: {
    chega: [0, 1.4],
    cy: 276,
    cabe: [480, 590],
    largo: [-10, 800],
    alto: [-110, 650],
    luz: [640, -10, 330, 1],
    luzDaNoite: [490, 190, 240, 1.05],
    olhos: [[488.5, 164.5, 16, 15.5]],
    boca: [513, 221, 10],
  },
  /* Alice corre para a casinha do Coelho */
  f1: {
    chega: [0, 1.5],
    cy: 276,
    cabe: [710, 590],
    largo: [-50, 850],
    alto: [-110, 650],
    luz: [420, -20, 390, 1],
    luzDaNoite: [490, 270, 280, 1.15],
    raios: [420, -10, 2.2, 1],
    olhos: [[282.7, 167, 3.5, 4.5]],
    boca: [285, 187, 3.5],
  },
  /* Alice bebe da garrafinha, junto à janela */
  f2: {
    chega: [4, 1.6],
    cy: 276,
    cabe: [570, 590],
    largo: [10, 790],
    alto: [-110, 650],
    luz: [600, 130, 340, 1],
    luzDaNoite: [500, 170, 290, 1.05],
    olhos: [
      [276, 108.5, 8, 6],
      [303.5, 102, 6, 5.5],
    ],
    boca: [299, 132, 6],
  },
  /* Alice grande demais para o quarto */
  f3: {
    chega: [4, 1.7],
    cy: 276,
    cabe: [690, 590],
    largo: [-50, 850],
    alto: [-110, 650],
    luz: [650, 200, 390, 1],
    luzDaNoite: [400, 190, 290, 1.1],
    olhos: [
      [344.5, 132.5, 12, 8],
      [384.5, 142.5, 9, 7],
    ],
    boca: [353, 174, 9],
  },
  /* o braço na janela e o Coelho na estufa */
  f4: {
    chega: [4, 1.4],
    cy: 276,
    cabe: [630, 590],
    largo: [-70, 870],
    alto: [-110, 650],
    luz: [620, -20, 390, 1],
    luzDaNoite: [440, 230, 310, 1.05],
    olhos: [[624, 269.8, 9.5, 7.8]],
    boca: [598, 290, 7],
  },
  /* Bill na escada, o Coelho manda */
  f5: {
    chega: [3, 1.6],
    cy: 276,
    cabe: [640, 590],
    largo: [-20, 820],
    alto: [-110, 650],
    luz: [640, -20, 370, 1],
    luzDaNoite: [430, 290, 300, 1.05],
    olhos: [[544, 318, 9.5, 8]],
    boca: [523, 344, 7],
  },
  /* lá vai o Bill pela chaminé */
  f6: {
    chega: [5, 1.7],
    cy: 276,
    cabe: [680, 590],
    largo: [-40, 840],
    alto: [-110, 650],
    luz: [600, -20, 370, 1],
    luzDaNoite: [330, 260, 320, 1.15],
    olhos: [
      [577, 364, 11, 9],
      [459.5, 31.8, 9, 7.5],
    ],
    boca: [546.5, 385.5, 7],
  },
  /* o filhote gigante e o graveto */
  f7: {
    chega: [0, 1.4],
    cy: 276,
    cabe: [780, 590],
    largo: [-50, 850],
    alto: [-110, 650],
    luz: [250, -20, 400, 1],
    luzDaNoite: [450, 210, 310, 1.05],
    olhos: [
      [384, 172, 17, 15],
      [448, 167, 12, 13],
    ],
    boca: [607.5, 300, 5],
  },
  /* Alice espia a Lagarta em cima do cogumelo */
  f8: {
    chega: [5, 1.8],
    cy: 276,
    cabe: [610, 590],
    largo: [-10, 810],
    alto: [-110, 650],
    luz: [210, 0, 380, 1],
    luzDaNoite: [390, 160, 280, 1.1],
    raios: [210, 0, 0.9, 1],
    olhos: [[297.3, 188.5, 5.5, 5.5]],
    boca: [311, 208, 4.5],
  },
  /* ── capítulo 5 ── */
  /* a Lagarta no cogumelo e Alice lá embaixo */
  g0: {
    chega: [5, 2],
    cy: 276,
    cabe: [570, 590],
    largo: [10, 780],
    alto: [-110, 650],
    luz: [230, -10, 380, 1],
    luzDaNoite: [480, 170, 270, 1.1],
    raios: [230, -10, 0.9, 1],
    olhos: [
      [447, 94, 12.5, 8],
      [479.5, 95.5, 8, 7.5],
    ],
  },
  /* a Lagarta zangada, de pé */
  g1: {
    chega: [5, 1.7],
    cy: 276,
    cabe: [500, 590],
    largo: [50, 750],
    alto: [-110, 650],
    luz: [620, -10, 360, 1],
    luzDaNoite: [450, 140, 250, 1.1],
    boca: [448, 118, 9],
  },
  /* Pai William plantando bananeira */
  g2: {
    chega: [6, 1.7],
    cy: 276,
    cabe: [660, 590],
    largo: [-30, 830],
    alto: [-110, 650],
    luz: [600, -20, 380, 1],
    luzDaNoite: [400, 300, 300, 1.05],
    olhos: [
      [510.5, 106, 6.5, 8],
      [533, 102, 7.5, 8],
    ],
    boca: [532, 138.5, 8],
  },
  /* a enguia na ponta do nariz */
  g3: {
    chega: [0, 1.5],
    cy: 277,
    cabe: [540, 590],
    largo: [30, 770],
    alto: [-110, 650],
    luz: [420, -30, 370, 1],
    luzDaNoite: [410, 260, 290, 1.05],
    olhos: [
      [271, 269, 11, 10],
      [299, 254, 8, 7],
    ],
    boca: [309, 306, 8],
  },
  /* Alice encolhida, de queixo no pé */
  g4: {
    chega: [3, 1.6],
    cy: 274,
    cabe: [560, 590],
    largo: [20, 780],
    alto: [-110, 650],
    luz: [250, 10, 360, 1],
    luzDaNoite: [450, 180, 260, 1.1],
    olhos: [
      [392.5, 139, 16, 15],
      [458.5, 138, 13, 14.5],
    ],
    boca: [426, 197, 12],
  },
  /* o pescoço de serpente por cima das árvores */
  g5: {
    chega: [5, 1.8],
    cy: 270,
    cabe: [600, 555],
    largo: [0, 800],
    alto: [-110, 600],
    luz: [640, 10, 390, 1],
    luzDaNoite: [440, 140, 280, 1.1],
    olhos: [
      [420.5, 94.5, 7.5, 8],
      [454.5, 93, 9, 8],
    ],
    boca: [440, 126.5, 8],
  },
  /* a Pomba briga com Alice */
  g6: {
    chega: [0, 1.5],
    cy: 276,
    cabe: [630, 590],
    largo: [-10, 810],
    alto: [-110, 650],
    luz: [300, -20, 390, 1],
    luzDaNoite: [440, 210, 290, 1.05],
    olhos: [
      [488, 207.5, 8, 9],
      [527, 217, 10, 9],
    ],
    boca: [407, 183, 7],
  },
  /* Alice mordisca o cogumelo no bosque */
  g7: {
    chega: [3, 1.7],
    cy: 270,
    cabe: [590, 555],
    largo: [-20, 820],
    alto: [-110, 600],
    luz: [290, 0, 390, 1],
    luzDaNoite: [430, 200, 260, 1.1],
    raios: [290, 0, 1.1, 1],
    olhos: [
      [410, 160, 12, 7.5],
      [450.5, 165, 9.5, 7.5],
    ],
    boca: [422, 198, 8],
  },
  /* a casinha na clareira */
  g8: {
    chega: [1, 1.8],
    cy: 270,
    cabe: [610, 555],
    largo: [-10, 810],
    alto: [-110, 600],
    luz: [420, 0, 400, 1],
    luzDaNoite: [390, 320, 290, 1.15],
    raios: [420, 0, 1.9, 1],
    olhos: [
      [520, 182.5, 3.5, 4.2],
      [538, 178.5, 4, 4.8],
    ],
    boca: [536, 199.5, 5],
  },
  /* ── capítulo 6 ── */
  /* o Lacaio-Peixe entrega o convite ao Lacaio-Sapo */
  h0: {
    chega: [0, 1.6],
    cy: 270,
    cabe: [710, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [560, -30, 400, 1],
    luzDaNoite: [405, 180, 300, 1.1],
    olhos: [
      [272.7, 176.7, 13, 13],
      [572.3, 164.5, 16.5, 15.5],
    ],
  },
  /* Alice bate, o Lacaio-Sapo não liga */
  h1: {
    chega: [3, 1.7],
    cy: 270,
    cabe: [570, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [250, -30, 390, 1],
    luzDaNoite: [420, 200, 290, 1.1],
    olhos: [
      [254.3, 250.8, 16, 15.5],
      [308, 232.5, 7, 7],
    ],
    boca: [291, 266, 9],
  },
  /* a cozinha da Duquesa: o fogo do caldeirão */
  h2: {
    chega: [5, 1.9],
    cy: 270,
    cabe: [740, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [560, 60, 390, 1],
    luzDaNoite: [590, 345, 330, 1.2],
    olhos: [
      [231, 174.5, 10, 6.5],
      [261.5, 174, 7.5, 6],
    ],
    boca: [246, 208, 11],
  },
  /* a cozinheira joga tudo para o ar */
  h3: {
    chega: [4, 1.4],
    cy: 270,
    cabe: [720, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [500, -20, 390, 1],
    luzDaNoite: [430, 330, 310, 1.15],
    olhos: [
      [376, 205.5, 12, 9.5],
      [415, 199.5, 10.5, 10],
    ],
    boca: [402, 249, 14],
  },
  /* a Duquesa joga o bebê para cima */
  h4: {
    chega: [5, 1.6],
    cy: 270,
    cabe: [610, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [430, -20, 390, 1],
    luzDaNoite: [480, 290, 310, 1.15],
    olhos: [
      [314, 226, 12, 8.5],
      [353, 214.5, 9, 9],
    ],
    boca: [350, 266, 13],
  },
  /* Alice com o bebê que vira porco */
  h5: {
    chega: [0, 1.6],
    cy: 270,
    cabe: [620, 555],
    largo: [-20, 810],
    alto: [-110, 600],
    luz: [250, -20, 370, 1],
    luzDaNoite: [350, 190, 250, 1.1],
    olhos: [
      [285, 157, 13.5, 11],
      [336.5, 160.5, 11, 10],
    ],
    boca: [302.5, 206, 10],
  },
  /* o porquinho some no bosque */
  h6: {
    chega: [5, 1.9],
    cy: 270,
    cabe: [590, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [420, 0, 400, 1],
    luzDaNoite: [390, 270, 300, 1.05],
    raios: [420, 0, 2, 1],
    olhos: [
      [523, 143, 5, 5],
      [545, 142.5, 5.5, 5.2],
    ],
    boca: [535.7, 163.5, 5.5],
  },
  /* o Gato de Cheshire no galho */
  h7: {
    chega: [5, 2.1],
    cy: 270,
    cabe: [710, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [520, -10, 390, 1],
    luzDaNoite: [440, 200, 300, 1.1],
    olhos: [
      [392, 169.5, 17, 15],
      [456, 167.5, 18, 15],
    ],
    boca: [423, 221, 15],
  },
  /* o sorriso sem gato */
  h8: {
    chega: [0, 1.6],
    cy: 270,
    cabe: [630, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [520, -10, 390, 1],
    luzDaNoite: [430, 200, 270, 1.2],
    olhos: [
      [392, 165.5, 21, 17],
      [468, 163, 20, 17],
    ],
    boca: [431, 221, 15],
  },
  /* ── capítulo 7 ── */
  /* a mesa do chá debaixo da árvore */
  i0: {
    chega: [0, 1.6],
    cy: 270,
    cabe: [770, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [620, -10, 410, 1],
    luzDaNoite: [400, 340, 310, 1.1],
    olhos: [[506, 289.5, 9, 9.5]],
    boca: [488, 329, 9],
  },
  /* Alice zangada, a Lebre e o Chapeleiro */
  i1: {
    chega: [0, 1.5],
    cy: 276,
    cabe: [780, 540],
    largo: [-50, 850],
    alto: [-90, 620],
    luz: [400, -30, 400, 1],
    luzDaNoite: [390, 230, 320, 1.1],
    olhos: [
      [154, 187, 9, 6.5],
      [185.5, 187, 6.5, 6],
    ],
    boca: [171, 214, 7],
  },
  /* o relógio que diz o dia */
  i2: {
    chega: [1, 1.9],
    cy: 270,
    cabe: [750, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [400, -30, 390, 1],
    luzDaNoite: [370, 220, 310, 1.1],
    olhos: [
      [240, 187, 12.5, 14],
      [284, 181, 8, 11],
    ],
    boca: [263, 254, 13],
  },
  /* o Chapeleiro canta para a Rainha */
  i3: {
    chega: [3, 1.8],
    cy: 270,
    cabe: [780, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [300, -20, 400, 1],
    luzDaNoite: [310, 170, 290, 1.2],
    olhos: [[600, 332, 8.5, 7.5]],
    boca: [314.5, 138, 10],
  },
  /* o Leirão acorda gritando */
  i4: {
    chega: [4, 1.5],
    cy: 270,
    cabe: [760, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [400, -30, 390, 1],
    luzDaNoite: [400, 290, 300, 1.1],
    olhos: [
      [252.5, 187, 12.5, 12],
      [294, 187.5, 7.5, 10],
    ],
    boca: [403, 309, 14],
  },
  /* as três irmãs no fundo do poço: o lampião */
  i5: {
    chega: [1, 2.1],
    cy: 270,
    cabe: [550, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [400, 140, 300, 1],
    luzDaNoite: [400, 150, 290, 1.25],
  },
  /* todo mundo muda de lugar */
  i6: {
    chega: [6, 1.8],
    cy: 276,
    cabe: [780, 580],
    largo: [-50, 850],
    alto: [-100, 640],
    luz: [400, -30, 400, 1],
    luzDaNoite: [360, 220, 330, 1.1],
    olhos: [
      [156, 196.5, 8, 6],
      [184.5, 194.5, 6.5, 5.5],
    ],
    boca: [171.5, 223, 7],
  },
  /* o Leirão enfiado no bule */
  i7: {
    chega: [4, 1.5],
    cy: 270,
    cabe: [750, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [400, -30, 390, 1],
    luzDaNoite: [400, 270, 310, 1.1],
    olhos: [
      [238, 177, 11, 12],
      [277, 172, 9, 9.5],
    ],
  },
  /* enfim, o jardim maravilhoso */
  i8: {
    chega: [1, 1.9],
    cy: 270,
    cabe: [770, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [640, 10, 420, 1],
    luzDaNoite: [350, 270, 330, 1.1],
    raios: [640, 10, 2.4, 1],
    olhos: [[238, 224.7, 3.2, 3.3]],
  },
  /* ── capítulo 8 ── */
  /* os jardineiros pintam as rosas */
  j0: {
    chega: [3, 1.7],
    cy: 275,
    cabe: [680, 585],
    largo: [-40, 840],
    alto: [-110, 640],
    luz: [620, -20, 390, 1],
    luzDaNoite: [410, 210, 300, 1.05],
    olhos: [
      [233.8, 102.6, 3, 4],
      [613, 223, 3, 4],
    ],
    boca: [608, 242.5, 5],
  },
  /* o desfile da Rainha de Copas */
  j1: {
    chega: [0, 1.6],
    cy: 276,
    cabe: [780, 470],
    largo: [-50, 850],
    alto: [-50, 590],
    luz: [300, -30, 410, 1],
    luzDaNoite: [540, 190, 340, 1.05],
    olhos: [[338.5, 198.7, 11.5, 9.5]],
    boca: [680, 175, 9],
  },
  /* cortem a cabeça dela! */
  j2: {
    chega: [4, 1.5],
    cy: 276,
    cabe: [780, 590],
    largo: [-50, 850],
    alto: [-110, 650],
    luz: [420, -30, 390, 1],
    luzDaNoite: [380, 150, 310, 1.1],
    olhos: [
      [332, 100.5, 8, 7],
      [364, 103.5, 5.5, 5.5],
    ],
    boca: [341, 139, 12],
  },
  /* os jardineiros escondidos no vaso */
  j3: {
    chega: [3, 1.6],
    cy: 276,
    cabe: [700, 590],
    largo: [-60, 860],
    alto: [-110, 650],
    luz: [260, -20, 380, 1],
    luzDaNoite: [380, 240, 290, 1.1],
    olhos: [
      [321, 106.5, 12, 8],
      [362, 114, 9.5, 7.5],
    ],
    boca: [332, 147, 9],
  },
  /* o croqué de ouriços e flamingos */
  j4: {
    chega: [6, 1.8],
    cy: 276,
    cabe: [780, 565],
    largo: [-50, 850],
    alto: [-100, 630],
    luz: [620, -20, 400, 1],
    luzDaNoite: [480, 190, 330, 1.05],
    olhos: [
      [484, 120, 7.5, 6.5],
      [460, 122.5, 4.5, 4.5],
    ],
    boca: [479, 146, 10],
  },
  /* Alice e o flamingo que olha para trás */
  j5: {
    chega: [0, 1.6],
    cy: 276,
    cabe: [490, 590],
    largo: [50, 750],
    alto: [-110, 650],
    luz: [240, -10, 360, 1],
    luzDaNoite: [430, 120, 260, 1.1],
    olhos: [
      [355.5, 83.5, 10, 7.5],
      [390, 85.5, 7.5, 6.5],
    ],
    boca: [369, 116, 7],
  },
  /* a cabeça do Gato aparece no ar */
  j6: {
    chega: [5, 1.9],
    cy: 276,
    cabe: [600, 590],
    largo: [0, 800],
    alto: [-110, 650],
    luz: [640, -20, 370, 1],
    luzDaNoite: [470, 180, 290, 1.2],
    olhos: [
      [446, 132, 23.5, 21],
      [543, 140.5, 30, 22],
    ],
    boca: [482, 214, 16],
  },
  /* o carrasco, o Rei e a Rainha discutem o Gato */
  j7: {
    chega: [5, 1.8],
    cy: 276,
    cabe: [760, 560],
    largo: [-50, 850],
    alto: [-90, 630],
    luz: [400, -40, 400, 1],
    luzDaNoite: [410, 190, 330, 1.1],
    olhos: [
      [362, 107.5, 20, 17.5],
      [436, 105, 22, 17.5],
    ],
    boca: [467.5, 314.5, 5],
  },
  /* o Coelho cochicha no ouvido de Alice */
  j8: {
    chega: [0, 1.6],
    cy: 276,
    cabe: [570, 590],
    largo: [10, 790],
    alto: [-110, 650],
    luz: [600, -20, 360, 1],
    luzDaNoite: [390, 150, 260, 1.1],
    olhos: [[309, 134.5, 16.5, 14.5]],
    boca: [346.5, 188, 8],
  },
  /* ── capítulo 9 ── */
  /* a Duquesa enfia o braço no de Alice */
  k0: {
    chega: [0, 1.6],
    cy: 276,
    cabe: [530, 590],
    largo: [30, 760],
    alto: [-110, 650],
    luz: [620, -20, 370, 1],
    luzDaNoite: [450, 170, 260, 1.1],
    olhos: [
      [389, 148.5, 13.5, 8.5],
      [424.5, 146, 8.5, 8],
    ],
    boca: [406, 189, 12],
  },
  /* a Duquesa e a moral de tudo */
  k1: {
    chega: [0, 1.5],
    cy: 276,
    cabe: [600, 590],
    largo: [0, 800],
    alto: [-110, 650],
    luz: [500, -30, 380, 1],
    luzDaNoite: [450, 170, 280, 1.1],
    olhos: [
      [344, 141, 11.5, 8],
      [377.5, 139.5, 9, 8],
    ],
    boca: [358, 187, 11],
  },
  /* a Rainha manda a Duquesa sumir */
  k2: {
    chega: [4, 1.4],
    cy: 276,
    cabe: [750, 590],
    largo: [-70, 870],
    alto: [-110, 650],
    luz: [420, -30, 390, 1],
    luzDaNoite: [400, 160, 320, 1.05],
    olhos: [
      [247, 106.5, 9.5, 6.5],
      [280.5, 106, 7.5, 6],
    ],
    boca: [266, 136.5, 11],
  },
  /* o Rei, a Rainha e Alice: não sobrou ninguém no jogo */
  k3: {
    chega: [0, 1.6],
    cy: 276,
    cabe: [710, 535],
    largo: [-50, 850],
    alto: [-80, 620],
    luz: [560, -20, 400, 1],
    luzDaNoite: [300, 190, 320, 1.05],
    olhos: [
      [273, 134.5, 6.5, 5.5],
      [296.5, 133, 5.5, 5],
    ],
    boca: [286, 157, 7],
  },
  /* o Grifo dorme ao sol */
  k4: {
    chega: [5, 1.9],
    cy: 280,
    cabe: [780, 585],
    largo: [-50, 850],
    alto: [-100, 650],
    luz: [580, 175, 420, 1],
    luzDaNoite: [540, 210, 360, 1.1],
  },
  /* o Grifo leva Alice pela mão */
  k5: {
    chega: [0, 1.5],
    cy: 276,
    cabe: [780, 590],
    largo: [-50, 850],
    alto: [-110, 650],
    luz: [640, -20, 400, 1],
    luzDaNoite: [440, 170, 310, 1.05],
    olhos: [[406, 88.5, 12.5, 9.5]],
    boca: [430, 118, 9],
  },
  /* a Falsa Tartaruga chora ao pôr do sol */
  k6: {
    chega: [7, 1.9],
    cy: 276,
    cabe: [690, 565],
    largo: [-50, 850],
    alto: [-100, 630],
    luz: [607, 205, 420, 1],
    luzDaNoite: [560, 225, 370, 1.15],
    olhos: [
      [350, 108.5, 15, 11.5],
      [414, 105, 8.5, 9],
    ],
    boca: [396, 185, 15],
  },
  /* a escola no fundo do mar */
  k7: {
    chega: [4, 1.9],
    cy: 270,
    cabe: [780, 555],
    largo: [-50, 850],
    alto: [-100, 600],
    luz: [430, -30, 420, 1],
    luzDaNoite: [340, 190, 330, 1.05],
    raios: [430, -20, 1.75, 1],
    olhos: [[300.5, 123, 9.5, 11]],
    boca: [314, 153, 12],
  },
  /* o Grifo consola a Falsa Tartaruga e Alice escuta */
  k8: {
    chega: [3, 1.7],
    cy: 276,
    cabe: [770, 575],
    largo: [-50, 850],
    alto: [-100, 640],
    luz: [300, -30, 400, 1],
    luzDaNoite: [430, 200, 320, 1.05],
    olhos: [
      [624, 222.5, 6, 5],
      [603, 220.5, 4, 4.5],
    ],
    boca: [613.3, 243.5, 5],
  },
  /* ── capítulo 10 ── */
  /* Alice no meio da dança */
  l0: {
    chega: [7, 1.8],
    cy: 282,
    cabe: [780, 555],
    largo: [-50, 850],
    alto: [-90, 630],
    luz: [560, -30, 400, 1],
    luzDaNoite: [430, 200, 330, 1.05],
    olhos: [
      [275.5, 128, 11.5, 8.5],
      [612.5, 170, 11.5, 8.5],
    ],
    boca: [291, 151, 13],
  },
  /* a Quadrilha das Lagostas */
  l1: {
    chega: [4, 1.6],
    cy: 284,
    cabe: [780, 390],
    largo: [-50, 850],
    alto: [-10, 560],
    luz: [300, -20, 400, 1],
    luzDaNoite: [420, 230, 350, 1.1],
    olhos: [
      [188.3, 129, 7, 6.5],
      [438.8, 167, 8, 7.5],
    ],
    boca: [450, 183, 8],
  },
  /* as lagostas voam para o mar */
  l2: {
    chega: [7, 1.8],
    cy: 284,
    cabe: [780, 550],
    largo: [-50, 850],
    alto: [-80, 640],
    luz: [600, -20, 410, 1],
    luzDaNoite: [320, 190, 340, 1.05],
    olhos: [
      [161.8, 150, 5.5, 5],
      [280.6, 323.2, 6.3, 6.3],
    ],
  },
  /* o peixe chama a dona Lesma para dançar */
  l3: {
    chega: [7, 1.7],
    cy: 278,
    cabe: [720, 505],
    largo: [-50, 850],
    alto: [-70, 610],
    luz: [560, -20, 400, 1],
    luzDaNoite: [410, 230, 330, 1.05],
    olhos: [
      [301.5, 93, 17, 16.5],
      [544, 137, 8, 8],
    ],
    boca: [347, 114, 12],
  },
  /* a Lagosta se penteia no espelho */
  l4: {
    chega: [1, 1.9],
    cy: 280,
    cabe: [630, 590],
    largo: [-10, 810],
    alto: [-110, 650],
    luz: [240, -20, 370, 1],
    luzDaNoite: [430, 190, 290, 1.1],
    olhos: [
      [256.8, 172.5, 9.2, 9.2],
      [584, 185, 8, 8],
    ],
    boca: [288, 208, 8],
  },
  /* a Coruja e a Pantera dividem a torta */
  l5: {
    chega: [0, 1.6],
    cy: 280,
    cabe: [770, 580],
    largo: [-50, 850],
    alto: [-100, 650],
    luz: [400, -30, 390, 1],
    luzDaNoite: [390, 200, 310, 1.1],
    olhos: [
      [220.5, 120.5, 19.5, 18],
      [277.5, 119.5, 13, 17.5],
    ],
  },
  /* Alice conta suas aventuras */
  l6: {
    chega: [7, 1.7],
    cy: 292,
    cabe: [780, 545],
    largo: [-50, 850],
    alto: [-70, 640],
    luz: [520, 70, 420, 1],
    luzDaNoite: [430, 200, 330, 1.05],
    olhos: [
      [407, 161, 8, 6],
      [434.5, 159, 6, 5.5],
    ],
    boca: [420, 186.5, 9],
  },
  /* a sopa da noite: a Falsa Tartaruga canta */
  l7: {
    chega: [5, 1.8],
    cy: 280,
    cabe: [710, 575],
    largo: [-50, 850],
    alto: [-100, 640],
    luz: [250, -20, 400, 1],
    luzDaNoite: [480, 220, 310, 1.1],
    olhos: [
      [347, 92, 16, 12],
      [405.5, 86.5, 6.5, 9],
    ],
    boca: [394, 156, 14],
  },
  /* o Grifo puxa Alice para o julgamento */
  l8: {
    chega: [0, 1.3],
    cy: 276,
    cabe: [780, 590],
    largo: [-50, 850],
    alto: [-110, 650],
    luz: [640, -20, 400, 1],
    luzDaNoite: [480, 180, 310, 1.05],
    olhos: [
      [404, 130, 13, 10],
      [678, 156, 6, 5.5],
    ],
    boca: [422, 158, 13],
  },
  /* ── capítulo 11 ── */
  /* o tribunal: o Rei, a Rainha e o Valete */
  m0: {
    chega: [3, 1.8],
    cy: 276,
    cabe: [780, 590],
    largo: [-50, 850],
    alto: [-110, 650],
    luz: [400, -40, 420, 1],
    luzDaNoite: [400, 180, 340, 1.1],
    olhos: [
      [256.5, 110.5, 7, 6],
      [282, 110.5, 7, 6],
    ],
    boca: [269.5, 143.5, 6],
  },
  /* os jurados e suas lousas */
  m1: {
    chega: [0, 1.6],
    cy: 282,
    cabe: [780, 530],
    largo: [-50, 850],
    alto: [-70, 620],
    luz: [560, -30, 400, 1],
    luzDaNoite: [400, 180, 350, 1.05],
    olhos: [
      [450, 234.5, 11.5, 10.5],
      [278, 118.7, 7, 7.5],
    ],
  },
  /* o Coelho toca a trombeta */
  m2: {
    chega: [0, 1.5],
    cy: 276,
    cabe: [560, 590],
    largo: [20, 780],
    alto: [-110, 650],
    luz: [240, -20, 360, 1],
    luzDaNoite: [430, 180, 270, 1.1],
    olhos: [[418, 140, 15, 12.5]],
  },
  /* o Chapeleiro, primeira testemunha */
  m3: {
    chega: [0, 1.5],
    cy: 276,
    cabe: [480, 590],
    largo: [110, 680],
    alto: [-110, 650],
    luz: [560, -20, 350, 1],
    luzDaNoite: [420, 180, 240, 1.1],
    olhos: [
      [421, 143, 11.5, 13.5],
      [456, 137, 6.5, 9],
    ],
    boca: [437, 196, 12],
  },
  /* o Chapeleiro morde a xícara */
  m4: {
    chega: [4, 1.5],
    cy: 276,
    cabe: [480, 590],
    largo: [70, 730],
    alto: [-110, 650],
    luz: [240, -20, 350, 1],
    luzDaNoite: [370, 190, 240, 1.1],
    olhos: [
      [377, 147.5, 12, 14],
      [339, 141, 7.5, 9.5],
    ],
    boca: [356, 200, 15],
  },
  /* o porquinho-da-índia vai para o saco */
  m5: {
    chega: [1, 1.8],
    cy: 276,
    cabe: [740, 590],
    largo: [-70, 870],
    alto: [-110, 650],
    luz: [400, -30, 380, 1],
    luzDaNoite: [380, 240, 290, 1.1],
    olhos: [[369.3, 235.5, 9.5, 11]],
  },
  /* o Chapeleiro foge sem os sapatos */
  m6: {
    chega: [0, 1.3],
    cy: 276,
    cabe: [560, 590],
    largo: [20, 780],
    alto: [-110, 650],
    luz: [620, -20, 370, 1],
    luzDaNoite: [500, 190, 270, 1.05],
    olhos: [
      [553, 147, 11.5, 13],
      [585, 142, 6.5, 8],
    ],
    boca: [563, 201, 12],
  },
  /* a cozinheira e a pimenta no tribunal */
  m7: {
    chega: [4, 1.4],
    cy: 276,
    cabe: [780, 570],
    largo: [-50, 850],
    alto: [-100, 630],
    luz: [560, -20, 390, 1],
    luzDaNoite: [430, 190, 310, 1.1],
    olhos: [
      [360.5, 180.5, 11, 9.5],
      [402, 179, 9.5, 10.5],
    ],
    boca: [380, 224, 14],
  },
  /* Alice começa a crescer ao lado do Leirão */
  m8: {
    chega: [3, 1.7],
    cy: 277,
    cabe: [610, 590],
    largo: [-50, 850],
    alto: [-110, 650],
    luz: [600, -20, 390, 1],
    luzDaNoite: [450, 180, 280, 1.1],
    olhos: [
      [447.5, 106.5, 8.5, 9],
      [487.5, 102.5, 10.5, 10.5],
    ],
    boca: [475, 142, 8],
  },
  /* ── capítulo 12 ── */
  /* Alice derruba o banco dos jurados */
  n0: {
    chega: [4, 1.4],
    cy: 280,
    cabe: [680, 590],
    largo: [-40, 840],
    alto: [-110, 650],
    luz: [560, -20, 390, 1],
    luzDaNoite: [380, 180, 300, 1.05],
    olhos: [
      [326, 85, 9, 7.5],
      [356, 91.5, 6, 6.5],
    ],
    boca: [330.5, 116.3, 7.5],
  },
  /* a Regra Quarenta e Dois: o Rei aponta para Alice */
  n1: {
    chega: [0, 1.5],
    cy: 276,
    cabe: [660, 590],
    largo: [-30, 830],
    alto: [-110, 650],
    luz: [420, -30, 390, 1],
    luzDaNoite: [430, 160, 310, 1.1],
    olhos: [
      [255.5, 180, 9, 9],
      [284, 176.5, 7.5, 8.5],
    ],
    boca: [275, 218, 8],
  },
  /* o Coelho lê os versos */
  n2: {
    chega: [3, 1.6],
    cy: 276,
    cabe: [480, 590],
    largo: [110, 690],
    alto: [-110, 650],
    luz: [240, -20, 350, 1],
    luzDaNoite: [370, 210, 240, 1.1],
    boca: [386, 209, 10],
  },
  /* o Valete acorrentado e as tortinhas */
  n3: {
    chega: [0, 1.6],
    cy: 276,
    cabe: [700, 590],
    largo: [-50, 850],
    alto: [-110, 650],
    luz: [400, -30, 380, 1],
    luzDaNoite: [390, 180, 290, 1.1],
    olhos: [
      [167.5, 133.3, 4.3, 3.8],
      [191.7, 133, 4, 3.5],
    ],
    boca: [386, 142, 10],
  },
  /* a Rainha atira o tinteiro no Lagarto */
  n4: {
    chega: [4, 1.5],
    cy: 276,
    cabe: [780, 585],
    largo: [-50, 850],
    alto: [-110, 640],
    luz: [620, -20, 400, 1],
    luzDaNoite: [380, 190, 340, 1.1],
    olhos: [
      [250.5, 119.5, 9.5, 8],
      [286.5, 121.5, 8, 7],
    ],
    boca: [260, 162, 13],
  },
  /* Alice enfrenta o Rei e a Rainha */
  n5: {
    chega: [4, 1.6],
    cy: 276,
    cabe: [670, 590],
    largo: [-40, 840],
    alto: [-110, 650],
    luz: [260, -20, 380, 1],
    luzDaNoite: [430, 180, 310, 1.1],
    olhos: [
      [479, 92, 9.5, 8.5],
      [448, 101.5, 7, 6.5],
    ],
    boca: [478, 127, 10],
  },
  /* o baralho voa para cima dela */
  n6: {
    chega: [6, 2.1],
    cy: 270,
    cabe: [660, 555],
    largo: [-30, 830],
    alto: [-110, 600],
    luz: [420, -20, 390, 1],
    luzDaNoite: [370, 250, 300, 1.1],
    olhos: [
      [340, 247.5, 9.5, 8.5],
      [372.5, 231.5, 7.5, 6.5],
    ],
    boca: [372, 272.5, 8],
  },
  /* Alice acorda no colo da irmã */
  n7: {
    chega: [3, 2],
    cy: 276,
    cabe: [780, 565],
    largo: [-50, 850],
    alto: [-100, 630],
    luz: [600, -10, 410, 1],
    luzDaNoite: [500, 200, 320, 1.05],
    raios: [600, -10, 2.2, 1],
    boca: [538, 129.5, 7],
  },
  /* a irmã sonha ao pôr do sol */
  n8: {
    chega: [5, 2.3],
    cy: 270,
    cabe: [780, 555],
    largo: [-50, 850],
    alto: [-110, 600],
    luz: [570, 315, 430, 1],
    luzDaNoite: [555, 310, 400, 1.2],
  },
};
