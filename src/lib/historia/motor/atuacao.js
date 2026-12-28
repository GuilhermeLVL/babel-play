/**
 * A ATUAÇÃO: as contas de tempo que fazem um desenho parecer vivo. Só números, sem tela: `pecas.js` e as cenas usam os
 * sinais, `esqueleto.js` usa as molas, e `tests/historia-atuacao.test.ts` confere tudo.
 *
 * A folha de batidas de um gesto (o que `gesto` e `pulinho` seguem):
 *   pensamento   a pose anterior, quase parada              (o resto da batida)
 *   antecipação  um pouco para o lado contrário             (24 % do movimento)
 *   ação         o movimento, que sai devagar e chega devagar (48 %)
 *   acomodação   passa um tico do ponto e volta             (28 %)
 *   pausa        a pose fica tempo de ser lida
 */

const VOLTA = 2 * Math.PI;

/* ── ondas ── */

/* Quanto o compasso de uma onda varia sem nunca dar um salto: dois vaivéns lentos somados dão ±8 % na velocidade. */
const DERIVA = 0.22;
const DERIVA_FINA = 0.1;
/**
 * A fase de uma onda viva: nenhum ciclo dura igual ao anterior. Duas peças com o mesmo período continuam casadas (a
 * deriva só depende do período), então a bota nunca se descola da perna.
 */
export const onda = (t, T, f = 0) => {
  const x = (t * VOLTA) / T;
  return x + DERIVA * Math.sin(x * 0.31) + DERIVA_FINA * Math.sin(x * 0.173 + 2) - DERIVA_FINA * 0.9093 + f;
};

/** Encher é mais curto que esvaziar, e no fim do ar há um descanso. De -1 a 1. */
export const folego = (t, T, f = 0) => {
  const x = onda(t, T, f);
  return Math.sin(x + 0.42 * Math.cos(x) - 0.42);
};

/** A asa desce depressa (é o que segura o bicho no ar) e sobe com calma: a mesma onda, com a fase torta. */
export const batida = (t, T, f = 0) => {
  const x = onda(t, T, f);
  return x + 0.45 * Math.sin(x);
};

/** O vento vem em rajadas: a onda cresce e míngua devagar, entre 0,6 e 1,3 vez o tamanho. */
export const rajada = (t, f = 0) => 0.95 + 0.24 * Math.sin(t * 0.61 + f) + 0.11 * Math.sin(t * 1.37 + f * 2.3);

/* ── poses ── */

/** Um sorteio que dá sempre o mesmo número para a mesma batida (0 a 1). */
export const acaso = (n, semente) => {
  const s = Math.sin(n * 127.1 + semente * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const macio = (x) => x * x * (3 - 2 * x);

const ANTECIPA = 0.13,
  PASSA = 0.08,
  FIM_DA_ANTECIPACAO = 0.24,
  FIM_DA_ACAO = 0.72;
/** De 0 a 1 com recuo antes e um tico além depois. A velocidade é zero em cada pose: nada arranca nem para de estalo. */
export const acao = (u) => {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (u < FIM_DA_ANTECIPACAO) return -ANTECIPA * macio(u / FIM_DA_ANTECIPACAO);
  if (u < FIM_DA_ACAO)
    return -ANTECIPA + (1 + ANTECIPA + PASSA) * macio((u - FIM_DA_ANTECIPACAO) / (FIM_DA_ACAO - FIM_DA_ANTECIPACAO));
  return 1 + PASSA * (1 - macio((u - FIM_DA_ACAO) / (1 - FIM_DA_ACAO)));
};

/* Um lado de cada vez, com força diferente; uma vez em cada quatro a pessoa quase não sai de onde está. */
const pose = (n, semente) => {
  const forca = 0.5 + 0.5 * acaso(n, semente);
  return (n & 1 ? 1 : -1) * (acaso(n + 0.5, semente) < 0.25 ? -0.3 : 1) * forca;
};
/* Quanto dura o movimento dentro da batida: uma cabeça vira em meio segundo, mesmo quando só vira a cada três. */
const MOVIMENTO_S = 0.5,
  MOVIMENTO_POR_BATIDA = 0.12,
  MOVIMENTO_MAXIMO = 0.8;
const parteQueAnda = (T) => Math.min(MOVIMENTO_MAXIMO, MOVIMENTO_S / (T / 2) + MOVIMENTO_POR_BATIDA);

/**
 * De pose em pose, no lugar do vaivém de metrônomo: `T` é o tempo de ir e voltar. De -1,1 a 1,1; parada, a pose ainda
 * deriva um pouco, porque gente parada não congela.
 */
export const gesto = (t, T, semente = 0) => {
  const x = onda(t, T) / Math.PI + semente * 0.318,
    n = Math.floor(x),
    a = pose(n, semente),
    b = pose(n + 1, semente);
  return a + (b - a) * acao((x - n) / parteQueAnda(T)) + 0.05 * Math.sin(t * 1.3 + semente);
};
/** A cabeça que vira passa por baixo: sobe de 0 a 1 no meio do movimento e volta. É o que faz do giro um arco. */
export const mergulho = (t, T, semente = 0) => {
  const x = onda(t, T) / Math.PI + semente * 0.318,
    u = (x - Math.floor(x)) / parteQueAnda(T);
  if (u >= 1) return 0;
  const s = Math.sin(Math.PI * u);
  return s * s;
};

/* ── corpo ── */

const CHAO = 0.36,
  ESTICA = 0.5;
/**
 * Um pulo inteiro em `u` (0 a 1), escrito em `r`: `alto` (0 no chão, 1 no topo) e `estica` (-1 amassado, 1 esticado).
 * No chão amassa e empurra; no ar, a altura é uma parábola e o corpo só estica quando vai depressa.
 */
export const pulinho = (u, r) => {
  u -= Math.floor(u);
  if (u < CHAO) {
    /* amassa mais depressa do que se levanta */
    const s = Math.sin(Math.PI * Math.pow(u / CHAO, 0.8));
    r.alto = 0;
    r.estica = ESTICA - (1 + ESTICA) * s * s;
  } else {
    const v = (u - CHAO) / (1 - CHAO),
      q = 1 - 2 * v;
    r.alto = 1 - q * q;
    r.estica = ESTICA * q * q;
  }
  return r;
};

/* Quatro poses de uma corrida aos saltos, por instante do ciclo: junta, empurra, voa, toca com a frente. Em graus e pontos. */
const PASSADA = {
  quando: [0, 0.2, 0.48, 0.8],
  /* + é para baixo */ y: [6, -1, -22, -4],
  /* + baixa o focinho */ inclina: [1.5, -4.2, -0.6, 4],
  estica: [-1, 0.9, 0.1, 0.35],
  /* + joga para trás */ tras: [-13, 15, 11, -4],
  /* - joga para a frente */ frente: [12, -2, -15, -9],
};
const PARTES = ['y', 'inclina', 'estica', 'tras', 'frente'];
/** A passada na fase `f` (em voltas de 2π), escrita em `r`. Curva suave que passa pelas quatro poses e fecha o ciclo. */
export const passada = (f, r) => {
  const q = PASSADA.quando,
    n = q.length;
  let u = f / VOLTA;
  u -= Math.floor(u);
  let i = n - 1;
  while (i > 0 && u < q[i]) i--;
  const t = (k) => q[((k % n) + n) % n] + Math.floor(k / n),
    a = t(i),
    b = t(i + 1),
    antes = t(i - 1),
    depois = t(i + 2),
    L = b - a,
    s = (u - a) / L,
    s2 = s * s,
    s3 = s2 * s;
  for (const p of PARTES) {
    const v = PASSADA[p],
      p0 = v[(i + n - 1) % n],
      p1 = v[i],
      p2 = v[(i + 1) % n],
      p3 = v[(i + 2) % n],
      m1 = ((p2 - p0) / (b - antes)) * L,
      m2 = ((p3 - p1) / (depois - a)) * L;
    r[p] = (2 * s3 - 3 * s2 + 1) * p1 + (s3 - 2 * s2 + s) * m1 + (3 * s2 - 2 * s3) * p2 + (s3 - s2) * m2;
  }
  return r;
};

/* O sono que pesa (em partes do ciclo): cede devagar, cada vez mais depressa; cai em si; olha em volta. */
const CEDE = 0.58,
  ACORDA = 0.66,
  ASSENTA = 0.8;
/** Quem cochila sentado: 0 acordado, 1 com o queixo no peito, um pouco abaixo de 0 no susto de acordar. */
export const cochilo = (t, T) => {
  const x = onda(t, T) / VOLTA,
    u = x - Math.floor(x);
  if (u < CEDE) {
    const c = u / CEDE;
    /* os dois empurrões do sono: a cabeça desce em degraus, não numa rampa */
    return macio(c) * c * (1 - 0.16 * Math.sin(c * VOLTA * 1.5) * (1 - c));
  }
  if (u < ACORDA) return 1 - 1.28 * macio((u - CEDE) / (ACORDA - CEDE));
  if (u < ASSENTA) return -0.28 + 0.28 * macio((u - ACORDA) / (ASSENTA - ACORDA));
  return 0;
};

/* ── molas ── */

/**
 * Prepara um passo de mola: `f` oscilações por segundo, `z` o amortecimento (1 = chega sem passar). A conta é a solução
 * exata, não uma soma de passinhos: 30 ou 280 quadros por segundo dão o mesmo movimento, e um quadro longo não estoura.
 */
export const passoDaMola = (f, z, dt, r) => {
  const w = f * VOLTA,
    e = Math.exp(-z * w * dt);
  if (z >= 0.999) {
    r.xx = e * (1 + w * dt);
    r.xv = e * dt;
    r.vx = -e * w * w * dt;
    r.vv = e * (1 - w * dt);
    return r;
  }
  const d = w * Math.sqrt(1 - z * z),
    c = Math.cos(d * dt),
    s = Math.sin(d * dt) / d;
  r.xx = e * (c + z * w * s);
  r.xv = e * s;
  r.vx = -e * w * w * s;
  r.vv = e * (c - z * w * s);
  return r;
};
/** Leva `[lugar, velocidade]` (em `m[i]`, `m[i + 1]`) na direção do alvo. Devolve o lugar novo. */
export const andaMola = (m, i, alvo, p) => {
  const x = m[i] - alvo,
    v = m[i + 1];
  m[i] = alvo + p.xx * x + p.xv * v;
  m[i + 1] = p.vx * x + p.vv * v;
  return m[i];
};
