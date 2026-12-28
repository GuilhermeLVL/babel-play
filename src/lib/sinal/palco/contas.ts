/**
 * AS CONTAS DO MOVIMENTO DO PALCO: tempos, curvas e o casamento dos pontos. Puras e testadas (`tests/palco-contas.test.ts`);
 * o motor (`motor.js`) escreve estes mesmos números dentro do shader.
 *
 * FOLHA DE BATIDAS de uma troca de forma, com D = 1,3 s (a troca de tela). Tudo é fração de D: a de 0,62 s é a mesma, mais viva.
 *
 *   0,00  pensamento   os primeiros pontos recuam um nada, para longe de onde vão. É movimento já no primeiro quadro: a tela
 *                      responde na hora, e a antecipação não vira atraso.
 *   0,00 a 0,42  partida   em onda: a partir do dedo, se foi um toque; senão, das bordas para o miolo. Quem está longe sai antes
 *                      e chega junto com quem está perto.
 *   0,05 a 1,15  viagem    em arco, todos virando para o mesmo lado (uma multidão que gira, não um cruzamento), com um pouco de
 *                      redemoinho no meio do caminho. Quem quase não muda de lugar quase não faz arco: forma parecida se ajusta.
 *   0,85 a 1,25  chegada   freia longo; a mola passa uns 2 % do ponto e assenta. Cada ponto tem a sua massa.
 *   1,10 a 1,50  cor       o destaque acende por último, sobre a forma pronta. Em viagem é tudo tinta.
 *   até 1,75  pausa    a forma parada e de frente por `PAUSA_S`, para ser lida; só então volta a girar e a respirar.
 */
export const BATIDAS = {
  /** Fração do tempo em que os pontos vão saindo. O resto é a viagem de cada um. */
  LEQUE: 0.32,
  /** Quanto da ordem de saída é a onda; o que falta é sorte, para a frente da onda não ser uma linha. */
  ONDA: 0.82,
  /** O recuo antes de sair: fração do caminho, com teto (em unidades do palco; a tela tem 6,3 de altura). */
  RECUO: 0.12,
  RECUO_MAX: 0.24,
  RECUO_ATE: 0.26,
  /** A viagem começa antes de o recuo acabar: a volta é redonda. */
  SAI: 0.06,
  /** A curva: o primeiro expoente é a arrancada, o segundo é a freada. */
  ARRANCA: 1.4,
  FREIA: 2.5,
  /** Desvio do arco, em fração do caminho, e o caminho a partir do qual ele não cresce mais. */
  ARCO: 0.27,
  ARCO_MAX: 3.4,
  PROFUNDO: 0.42,
  REDEMOINHO: 0.075,
  /** Abaixo de PERTO o ponto só se ajusta (sem arco, sem fila); a partir de LONGE faz a viagem inteira. */
  PERTO: 0.12,
  LONGE: 0.75,
  /** Trocada no meio do caminho, a forma ainda desliza este tanto no embalo que tinha (s) antes de virar. */
  EMBALO_S: 0.16,
  /** A mola se atrasa em relação ao caminho; o caminho acaba antes, para a forma ficar pronta no tempo pedido. */
  FOLGA_DA_MOLA_S: 0.12,
} as const;
/** Quanto a forma pronta fica parada antes de voltar a girar. */
export const PAUSA_S = 0.45;

const prende = (v: number) => Math.min(1, Math.max(0, v));

/** Quanto do caminho foi feito (0 a 1) com `u` da viagem (0 a 1): sai com vontade, freia longo, para sem degrau. */
export function caminho(u: number): number {
  const x = prende((u - BATIDAS.SAI) / (1 - BATIDAS.SAI));
  return 1 - (1 - x ** BATIDAS.ARRANCA) ** BATIDAS.FREIA;
}
/** O recuo (0 a 1 a 0) do começo da viagem. */
export const recuo = (u: number): number => Math.sin(Math.PI * prende(u / BATIDAS.RECUO_ATE)) ** 2;

/**
 * Aproxima `de` de `para` com constante de tempo `tau` (s). Vale igual a 30, 60 ou 120 quadros por segundo: dois passos de meio
 * quadro dão exatamente um passo inteiro.
 */
export const aproxima = (de: number, para: number, tau: number, dt: number): number =>
  para + (de - para) * Math.exp(-dt / tau);

/**
 * Um passo EXATO de mola amortecida (a solução da equação, não uma aproximação por passos): não explode com quadro longo e dá a
 * mesma curva em qualquer taxa de quadros. `w` = rapidez (rad/s), `z` = amortecimento (abaixo de 1). É a do shader.
 */
export function mola(x: number, v: number, alvo: number, w: number, z: number, dt: number): [number, number] {
  const a = z * w;
  const wd = w * Math.sqrt(1 - z * z);
  const e = Math.exp(-a * dt);
  const c = Math.cos(wd * dt);
  const s = Math.sin(wd * dt) / wd;
  const d = x - alvo;
  return [alvo + e * (d * (c + a * s) + v * s), e * (v * (c - a * s) - d * w * w * s)];
}

/** O volume com inércia: sobe com a sílaba, desce devagar. Um degrau no volume vira uma ladeira. */
export const SOBE_S = 0.035;
export const DESCE_S = 0.26;
export const envelope = (agora: number, volume: number, dt: number): number =>
  aproxima(agora, volume, volume > agora ? SOBE_S : DESCE_S, dt);

/** O grito não estoura o palco: o volume alto cresce cada vez menos na altura da onda. */
export const alturaDaVoz = (voz: number): number => voz / (1 + 0.4 * voz);

/** Um número entre -1 e 1 que passeia devagar e não se repete: a variação de um fôlego para o outro. */
export const vagar = (t: number, semente = 0): number =>
  0.5 * Math.sin(t * 0.73 + semente) +
  0.31 * Math.sin(t * 1.27 + semente * 2.3) +
  0.19 * Math.sin(t * 2.11 + semente * 5.1);

export const FAIXAS = 24;
/** Quanto a voz demora de uma faixa para a vizinha (s): ela nasce no meio da onda e corre para as pontas. */
const PASSO_DA_VOZ_S = 0.016;
/**
 * O desenho da voz ao longo da onda, do meio (0) para a ponta. `correndo` guarda a voz em viagem, `saida` é o que o shader lê.
 * As duas são reusadas a cada quadro: nada é criado aqui.
 */
export function correrAVoz(correndo: Float32Array, saida: Float32Array, voz: number, t: number, dt: number): void {
  const k = 1 - Math.exp(-dt / PASSO_DA_VOZ_S);
  for (let i = FAIXAS - 1; i > 0; i--) correndo[i] += (correndo[i - 1] - correndo[i]) * k;
  correndo[0] += (voz - correndo[0]) * k;
  for (let i = 0; i < FAIXAS; i++) {
    /* perto do meio a voz chega quase junta: é o que arredonda a crista, que com a fila reta saía em bico */
    const q = (i * i) / (i + 3);
    const a = Math.trunc(q);
    const v = correndo[a] + (correndo[Math.min(FAIXAS - 1, a + 1)] - correndo[a]) * (q - a);
    saida[i] = v * Math.exp(-(i * i) / 90) * (0.92 + 0.3 * vagar(t * 3.1, i * 0.7));
  }
}

/* ── O CASAMENTO: quem vai para onde ─────────────────────────────────────────── */
/** Fatias verticais com o mesmo número de pontos. Dentro de cada uma, de baixo para cima. */
const FATIAS = 96;
/** Quanto uma fatia entra na outra, em larguras de fatia. */
const MISTURA = 3;
/** Um número entre 0 e 1 que é sempre o mesmo para o mesmo ponto. */
const sorte = (i: number): number => (Math.imul(i + 1, 2654435761) >>> 0) / 4294967296;
const COLUNAS = 4096;
const LINHAS = 512;

/**
 * A ordem canônica dos pontos de uma forma: fatia por fatia da esquerda para a direita e, na fatia, de baixo para cima. O motor
 * leva cada ponto ao de mesmo número na forma seguinte; com as duas nesta ordem, vizinho continua vizinho e quase ninguém se
 * cruza. É feita uma vez por forma, por contagem (sem comparar pontos dois a dois): uns 3 ms para 65 mil, e nada por quadro.
 * `p` tem `passo` números por ponto; os dois primeiros são x e y.
 */
export function ordemDosPontos(p: ArrayLike<number>, passo: number): Uint32Array {
  const n = Math.floor(p.length / passo);
  let ax = Infinity;
  let bx = -Infinity;
  let ay = Infinity;
  let by = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = p[i * passo];
    const y = p[i * passo + 1];
    if (x < ax) ax = x;
    if (x > bx) bx = x;
    if (y < ay) ay = y;
    if (y > by) by = y;
  }
  const kx = (COLUNAS - 1) / (bx - ax || 1);
  const ky = (LINHAS - 1) / (by - ay || 1);
  /* 1. a posição de cada um na fila por x */
  const vezes = new Uint32Array(COLUNAS + 1);
  for (let i = 0; i < n; i++) vezes[Math.trunc((p[i * passo] - ax) * kx) + 1]++;
  for (let i = 1; i <= COLUNAS; i++) vezes[i] += vezes[i - 1];
  /* 2. as fatias se misturam na emenda: com um corte reto, cada uma viajava como uma tira, e o meio do caminho ficava riscado de
     cima a baixo. A fila é refeita depois da mistura, para toda fatia continuar com o mesmo tanto: uma sobra de dez pontos
     mandava o alto de uma fatia para o pé da vizinha. */
  const meia = (MISTURA * n) / FATIAS;
  const chave = new Uint32Array(n);
  const refeita = new Uint32Array(n + 1);
  for (let i = 0; i < n; i++) {
    const lugar = vezes[Math.trunc((p[i * passo] - ax) * kx)]++;
    chave[i] = Math.min(n - 1, Math.max(0, lugar + Math.trunc((sorte(i) - 0.5) * meia)));
    refeita[chave[i] + 1]++;
  }
  for (let i = 1; i <= n; i++) refeita[i] += refeita[i - 1];
  const porFatia = Math.ceil(n / FATIAS) || 1;
  for (let i = 0; i < n; i++)
    chave[i] = Math.trunc(refeita[chave[i]]++ / porFatia) * LINHAS + Math.trunc((p[i * passo + 1] - ay) * ky);
  /* 3. a posição final: fatia e altura */
  const fila = new Uint32Array(FATIAS * LINHAS + 1);
  for (let i = 0; i < n; i++) fila[chave[i] + 1]++;
  for (let i = 1; i < fila.length; i++) fila[i] += fila[i - 1];
  const ordem = new Uint32Array(n);
  for (let i = 0; i < n; i++) ordem[fila[chave[i]]++] = i;
  return ordem;
}
/** A mesma lista na ordem dada, com `passo` números por ponto. Devolve uma nova: a de origem pode ser de várias formas. */
export function naOrdem(lista: Float32Array, ordem: Uint32Array, passo: number): Float32Array {
  const nova = new Float32Array(lista.length);
  for (let i = 0; i < ordem.length; i++)
    for (let j = 0, de = ordem[i] * passo, para = i * passo; j < passo; j++) nova[para + j] = lista[de + j];
  return nova;
}
