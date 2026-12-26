/** As cenas do capítulo 6 de Alice (`h0` a `h8`): as peças de cada desenho da folha `cenas.webp` do pacote `alice-6`. */
import { agua, balanco, boia, cabeca, cena, cx, mato, pulo, respiro, voo } from './pecas.js';

export const ALICE_6 = {
  h0: cena(0, [
    balanco('peixe', cx(75, 112, 295, 409), [163, 443], 2.6, 3),
    balanco('sapo', cx(508, 112, 740, 409), [652, 443], 2.6, 3.2),
    balanco('carta', cx(301, 221, 508, 381), [404, 303], 3, 2.4),
  ]),
  h1: cena(
    1,
    [
      balanco('braco', cx(417, 145, 526, 240), [521, 223], 7, 0.7),
      cabeca('alice', cx(530, 106, 627, 198), [575, 201], 1.6, 3),
      cabeca('sapo', cx(221, 223, 334, 322), [279, 324], 2, 6),
      balanco('hera1', cx(143, 9, 260, 238), [192, 9], 2, 5),
      balanco('hera2', cx(606, 6, 735, 203), [668, 8], 3, 4.4),
      mato('planta', cx(29, 343, 124, 497), 4),
    ],
    { bd: 1 },
  ),
  h2: cena(
    2,
    [
      balanco('bebe', cx(245, 232, 341, 325), [295, 323], 4, 1.4),
      cabeca('duquesa', cx(121, 65, 316, 220), [239, 223], 2, 4),
      balanco('colher', cx(462, 171, 592, 270), [481, 241], 5, 1.5),
      agua('vapor', cx(518, 9, 673, 239), 8, 3, 3),
      agua('fogo', cx(518, 307, 679, 387), 4, 4, 0.9),
      respiro('gato', cx(487, 390, 679, 514), [598, 516], 1, 3),
      balanco('rabo', cx(679, 462, 737, 517), [683, 507], 5, 2),
    ],
    { bd: 1 },
  ),
  h3: cena(3, [
    voo('pinca', cx(55, 13, 210, 176), 6, 9, 1.3),
    voo('prato1', cx(22, 198, 128, 313), -5, 8, 1.1),
    voo('panela', cx(19, 313, 187, 498), 6, -9, 1.4),
    voo('frigideira', cx(587, 296, 779, 472), -6, 9, 1.2),
    voo('prato2', cx(642, 189, 759, 294), 5, -9, 1),
    voo('chave', cx(370, 396, 562, 523), 7, 8, 1.5),
    voo('caneca', cx(389, 6, 507, 128), -6, 7, 1.2),
    balanco('braco1', cx(121, 128, 306, 357), [290, 341], 5, 0.9),
    balanco('braco2', cx(498, 115, 644, 325), [507, 296], 5, 0.8),
    cabeca('cabeca', cx(262, 87, 447, 294), [389, 296], 3, 0.9),
    agua('nuvem', cx(504, 19, 727, 230), 4, 2, 2),
  ]),
  h4: cena(
    4,
    [
      voo('bebe', cx(445, 38, 641, 234), 4, 20, 1.1),
      balanco('maos', cx(395, 218, 584, 336), [383, 336], 5, 1.1),
      cabeca('duquesa', cx(112, 65, 395, 324), [321, 326], 3, 1.1),
      balanco('veu', cx(112, 100, 222, 326), [209, 125], 4, 1.6, 'duquesa'),
      agua('vapor1', cx(619, 262, 743, 336), 4, 2, 2),
      agua('vapor2', cx(66, 280, 116, 336), 4, 2, 2.2),
    ],
    { bd: 1 },
  ),
  h5: cena(5, [
    balanco('bebe', cx(237, 178, 529, 501), [355, 501], 2.4, 1.8),
    cabeca('cara', cx(361, 178, 529, 312), [430, 314], 4, 1.2, 'bebe'),
    cabeca('alice', cx(150, 36, 378, 235), [281, 237], 2, 4),
    balanco('folhas', cx(402, 8, 700, 244), [678, 14], 2.4, 4.4),
    balanco('laco', cx(101, 396, 206, 511), [200, 417], 4, 3),
  ]),
  h6: cena(
    6,
    [
      pulo('porco', cx(154, 282, 458, 502), 4, 0.8),
      cabeca('cara', cx(154, 282, 303, 422), [290, 390], 3, 0.8, 'porco'),
      balanco('rabo', cx(399, 301, 439, 332), [408, 330], 10, 0.6, 'porco'),
      cabeca('alice', cx(501, 93, 594, 170), [548, 173], 2, 3),
      mato('fetos', cx(582, 344, 774, 527), 4),
      mato('mato', cx(27, 344, 191, 437), 4),
      agua('folhas', cx(27, 9, 483, 114), 3, 1, 5),
    ],
    { bd: 1 },
  ),
  h7: cena(
    7,
    [
      balanco('rabo', cx(514, 245, 715, 450), [691, 251], 7, 3),
      cabeca('gato', cx(303, 80, 514, 241), [465, 241], 2, 5),
      respiro('corpo', cx(514, 92, 701, 276), [601, 278], 1, 3.6),
      cabeca('alice', cx(266, 373, 380, 481), [326, 483], 2, 5),
      balanco('folhas1', cx(542, 9, 778, 152), [725, 10], 2, 5),
      balanco('folhas2', cx(626, 319, 778, 487), [651, 363], 3, 4),
    ],
    { bd: 1 },
  ),
  h8: cena(
    8,
    [
      boia('sorriso', cx(353, 141, 507, 240), 5, 2, 4),
      agua('fumo', cx(313, 39, 730, 269), 9, 4, 5),
      agua('fumo2', cx(394, 337, 612, 443), 6, 3, 5),
      cabeca('alice', cx(268, 372, 381, 481), [325, 483], 2, 5),
      balanco('galho', cx(612, 335, 749, 449), [624, 350], 2, 5),
    ],
    { bd: 1 },
  ),
};
