/** As cenas do capítulo 8 de Alice (`j0` a `j8`): as peças de cada desenho da folha `cenas.webp` do pacote `alice-8`. */
import { balanco, boia, cabeca, cena, cx, mato, pulo, tremor, voo } from './pecas.js';

export const ALICE_8 = {
  j0: cena(0, [
    balanco('pincel1', cx(215, 113, 325, 198), [228, 183], 4, 1.2),
    balanco('pincel2', cx(305, 278, 389, 394), [312, 376], 5, 1.1),
    balanco('pincel3', cx(525, 229, 596, 336), [589, 324], 4, 1),
    cabeca('carta1', cx(186, 65, 256, 139), [215, 141], 2, 3),
    cabeca('carta2', cx(254, 265, 328, 336), [292, 339], 2, 2.6),
    cabeca('carta3', cx(589, 188, 664, 259), [628, 261], 2, 2.4),
    mato('roseira', cx(279, 4, 608, 317), 4),
    voo('pingo1', cx(395, 317, 411, 343), 0, 5, 1.6),
    voo('pingo2', cx(535, 317, 550, 345), 0, 5, 1.3),
  ]),
  j1: cena(1, [
    pulo('soldados', cx(7, 121, 249, 434), 4, 0.9),
    pulo('coelho', cx(249, 100, 459, 469), 5, 0.8),
    balanco('orelhas', cx(252, 100, 337, 184), [312, 185], 5, 0.9, 'coelho'),
    pulo('rei', cx(456, 144, 594, 466), 4, 0.85),
    pulo('rainha', cx(594, 63, 795, 449), 4, 0.95),
  ]),
  j2: cena(2, [
    balanco('dedo', cx(386, 147, 526, 207), [388, 181], 4, 0.9),
    cabeca('rainha', cx(269, 4, 386, 190), [328, 192], 3, 0.9),
    cabeca('rei', cx(51, 100, 168, 255), [120, 257], 2.4, 2.6),
    cabeca('alice', cx(617, 86, 736, 190), [674, 192], 2, 3),
    tremor('riscos', cx(399, 60, 448, 125), 2),
  ]),
  j3: cena(3, [
    cabeca('alice', cx(206, 4, 391, 174), [292, 177], 2, 3.4),
    voo('jardineiros', cx(404, 181, 582, 310), 0, 3, 1.8),
    pulo('soldados', cx(505, 16, 743, 267), 4, 0.8),
    balanco('laco', cx(70, 178, 173, 273), [166, 231], 4, 3),
    mato('mato', cx(568, 438, 615, 511), 4),
  ]),
  j4: cena(4, [
    pulo('rainha', cx(392, 40, 612, 373), 7, 0.7),
    voo('fumaca', cx(388, 17, 586, 76), 0, -5, 1.4),
    balanco('flamingo1', cx(217, 26, 279, 239), [267, 201], 5, 1.6),
    voo('ourico1', cx(267, 294, 377, 373), 9, 0, 3),
    balanco('ourico2', cx(336, 409, 445, 516), [390, 518], 7, 1.2),
    balanco('martelo', cx(517, 332, 642, 504), [618, 385], 6, 1.4),
    balanco('flamingo2', cx(638, 29, 705, 225), [677, 168], 5, 1.5),
    balanco('taco', cx(35, 151, 198, 278), [130, 213], 3, 1.7),
  ]),
  j5: cena(5, [
    balanco('pescoco', cx(428, 67, 554, 262), [475, 265], 6, 2.2),
    cabeca('cabeca', cx(428, 67, 551, 161), [523, 120], 5, 1.4, 'pescoco'),
    cabeca('alice', cx(261, 4, 419, 140), [346, 143], 2, 3),
    balanco('pernas', cx(261, 319, 419, 527), [327, 319], 3, 1.7),
    voo('ourico', cx(462, 388, 631, 515), 6, 0, 2.4),
  ]),
  j6: cena(6, [
    boia('gato', cx(330, 5, 686, 271), 7, 3, 4.6),
    cabeca('alice', cx(151, 125, 262, 228), [206, 230], 2, 4),
    balanco('pescoco', cx(275, 178, 355, 335), [293, 335], 5, 2),
  ]),
  j7: cena(7, [
    boia('gato', cx(270, 18, 525, 200), 5, 3, 4),
    balanco('machado', cx(47, 106, 214, 288), [255, 347], 2, 2.4),
    cabeca('carrasco', cx(176, 147, 279, 261), [232, 263], 2, 3),
    balanco('dedo', cx(505, 177, 595, 273), [590, 266], 4, 0.9),
    cabeca('rainha', cx(601, 144, 695, 296), [648, 299], 3, 0.9),
    cabeca('rei', cx(446, 226, 537, 329), [486, 331], 3, 1.8),
  ]),
  j8: cena(8, [
    cabeca('coelho', cx(234, 81, 389, 216), [286, 219], 2, 2.6),
    balanco('orelhas', cx(150, 4, 292, 126), [273, 122], 5, 2, 'coelho'),
    cabeca('alice', cx(395, 35, 547, 180), [486, 183], 2, 4),
    balanco('rabo', cx(124, 309, 180, 361), [177, 346], 7, 1.2),
    balanco('laco', cx(570, 171, 654, 274), [576, 216], 4, 3),
  ]),
};
