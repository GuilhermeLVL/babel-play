/**
 * O MOTOR COMUM DOS JOGOS — porte de `jogos.js:196-222` (o retorno de acerto e erro) e de
 * `prototipo.js:230-252` (a saída de tela), com os mesmos números. Cada função diz a linha de onde veio.
 *
 * QUEM CHAMA. A casca da rodada (`components/minigames/casca/HudDaRodada.tsx`) ouve o aviso que todo
 * jogo já dá a cada jogada (`EVENTO_DA_JOGADA`) e dispara o retorno comum: vinheta, "+N" que sobe,
 * tremida e, quando o multiplicador sobe de degrau, o selo "Combo ×N". O tabuleiro só precisa destas
 * funções quando quer dizer algo a mais, como o protótipo faz: `flutuar(el, 'achei as pontas')`,
 * `flutuar(el, 'Ordem incorreta', 'erro')`, `tremer(linha)`.
 *
 * O CSS é o de produção (`styles/prototipo.css`: `.ganho`, `.fx-vinheta`, `.selo-combo`, `treme`) com
 * os acertos da camada (`styles/polimento/jogos.css`, `jogos4.css`). Aqui não há estilo.
 */
import { t } from '../i18n';
import { zoomDoCorpo } from '../zoomDoCorpo';
import { anima, EO, limpar, polido, reduz } from './base';
import { guardarNome } from './continuidade';
import { anunciarChegada } from './telas';

/** Tom do texto que sobe: verde, vermelho ou o da marca (`.ganho`, `.ganho.good`, `.ganho.erro`). */
export type TomDoGanho = 'good' | 'erro' | '';
export type TipoDeVinheta = 'acerto' | 'erro' | 'combo';

/** Quanto cada peça fica na tela, em ms (`jogos.js:200, 207, 214, 221`; `jogos4.js:135`). */
export const VIDA_DO_GANHO = 1200;
export const VIDA_DA_VINHETA = 650;
export const VIDA_DA_TREMIDA = 450;
export const VIDA_DO_SELO = 1050;
export const VIDA_DO_PULSO = 3600;
/** No segundo erro seguido, e só nele, o jogo aponta uma ajuda (`jogos4.js:128`). */
export const ERROS_ATE_O_PULSO = 2;
/** Até esta altura (px) o alvo é uma peça (opção, carta, linha); acima, é o tabuleiro. */
const ALVO_DE_UMA_PECA = 160;

const noDocumento = () => typeof document !== 'undefined';
/**
 * NO DESENHO DO SINAL (papel, tinta e uma cor) o retorno mora no próprio elemento, e não na tela inteira: sem clarão na borda,
 * o acerto assenta com peso e o erro balança a cabeça. Nos outros desenhos vale o protótipo, com os números dele.
 */
const noSinal = () => noDocumento() && document.documentElement.dataset.visual === 'sinal';

/** `centro()` de `prototipo.js:897-900`. */
export function centro(el: Element): [number, number] {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
}

/** O palco da rodada em curso (`palco()` de `jogos.js:120`). */
export const palcoDaRodada = (): HTMLElement | null =>
  noDocumento() ? document.querySelector<HTMLElement>('#palco.palco-jogo, .palco-jogo') : null;

/**
 * `flutuar()` de `jogos.js:196-201`: o texto nasce 8 px acima do centro do elemento (ou do palco, se
 * o elemento já saiu da tela), sobe e some em 1,2 s.
 */
export function flutuar(el: Element | null | undefined, texto: string, tom: TomDoGanho = 'good'): void {
  if (!noDocumento()) return;
  const alvo = el?.isConnected ? el : palcoDaRodada();
  if (!alvo) return;
  const [x, y] = centro(alvo);
  const g = document.createElement('span');
  g.className = `ganho ${tom}`.trim();
  const z = zoomDoCorpo(); // px da janela → px do body (zoom do A±)
  /* No Sinal o número nasce em cima da peça, e não no meio dela: ali ele cobria a palavra que a pessoa acabou de acertar.
     Num alvo grande (o tabuleiro inteiro) o alto dele fica longe da jogada, e vale o meio. */
  const caixa = noSinal() ? alvo.getBoundingClientRect() : null;
  const deCima = caixa && caixa.height <= ALVO_DE_UMA_PECA ? caixa.top + 6 : y;
  g.style.top = `${deCima / z - 8}px`;
  g.textContent = texto;
  document.body.append(g);
  /* Uma frase em cima de um botão da beirada saía cortada pela janela: ela encosta na borda. */
  const meia = g.offsetWidth / 2 + 8;
  const largo = window.innerWidth / z;
  g.style.left = `${Math.max(meia, Math.min(largo - meia, x / z))}px`;
  window.setTimeout(() => g.remove(), VIDA_DO_GANHO);
}

/** `vinheta()` de `jogos.js:203-208`: um clarão na borda da tela, que some em 0,6 s e sempre sai. */
export function vinheta(tipo: TipoDeVinheta): void {
  if (!noDocumento() || reduz() || noSinal()) return;
  const v = document.createElement('div');
  v.className = `fx-vinheta ${tipo}`;
  v.setAttribute('aria-hidden', 'true');
  document.body.append(v);
  window.setTimeout(() => v.remove(), VIDA_DA_VINHETA);
}

/** `tremer()` de `jogos.js:209-215`: `.pj-treme` (0,4 s), recomeçando se já estava tremendo. */
export function tremer(el: Element | null | undefined): void {
  if (!(el instanceof HTMLElement) || reduz()) return;
  if (noSinal()) return balancarACabeca(el);
  el.classList.remove('pj-treme');
  void el.offsetWidth;
  el.classList.add('pj-treme');
  window.setTimeout(() => el.classList.remove('pj-treme'), VIDA_DA_TREMIDA);
}

/**
 * O "NÃO" DO SINAL: três vaivéns que diminuem, em 340 ms, já fora do lugar no segundo quadro. Curto e pequeno de propósito:
 * diz que não era essa, sem susto e sem bronca. Pela WAAPI, e não por classe: o React reescreve a classe da peça que errou, e
 * o balanço morria antes do primeiro quadro. Um novo recomeça do zero em vez de empilhar.
 */
function balancarACabeca(el: HTMLElement): void {
  if (!polido()) return;
  for (const a of el.getAnimations?.() ?? []) if (a.id === 'nao') a.cancel();
  const x = (px: number, offset?: number): Keyframe => ({
    transform: `translateX(${px}px)`,
    easing: 'ease-in-out',
    ...(offset === undefined ? {} : { offset }),
  });
  const a = anima(el, [x(0), x(-7, 0.12), x(5, 0.36), x(-3, 0.6), x(1, 0.82), x(0)], { d: 340, e: 'linear' });
  a.id = 'nao';
}

/**
 * O ACERTO ASSENTA: a peça cresce um nada, passa do ponto para baixo e para. O crescimento é em px (até 6 de cada lado), e não
 * em porcentagem: 4 % num botão é um toque, na frase inteira é um pulo.
 */
export function assentar(el: Element | null | undefined): void {
  if (!(el instanceof HTMLElement) || !polido() || reduz()) return;
  const cresce = Math.min(0.045, 12 / Math.max(1, el.offsetWidth));
  anima(
    el,
    [
      { transform: 'scale(1)', easing: EO },
      { transform: `scale(${(1 + cresce).toFixed(4)})`, offset: 0.36, easing: 'ease-in-out' },
      { transform: `scale(${(1 - cresce * 0.2).toFixed(4)})`, offset: 0.72, easing: 'ease-in-out' },
      { transform: 'scale(1)' },
    ],
    { d: 340, e: 'linear' },
  );
}

/** `selo()` de `jogos.js:216-222`: o letreiro que estoura no meio do palco ("Combo ×3"). */
export function selo(texto: string, classe = '', palco: Element | null = palcoDaRodada()): void {
  if (!palco || reduz()) return;
  const s = document.createElement('div');
  s.className = `selo-combo ${classe}`.trim();
  s.setAttribute('aria-hidden', 'true');
  s.textContent = texto;
  palco.append(s);
  window.setTimeout(() => s.remove(), VIDA_DO_SELO);
}

/** O texto do ganho (`jogos.js:236`): "+20 ×2", ou só "+10" sem multiplicador. */
export const textoDoGanho = (ganho: number, mult: number): string => `+${ganho}${mult > 1 ? ` ×${mult}` : ''}`;

/** O retorno visual de um ACERTO: a vinheta do protótipo ou, no Sinal, o peso na própria peça. */
export function retornoDeAcerto(el: Element | null | undefined): void {
  vinheta('acerto');
  if (noSinal()) assentar(el);
}

/** O retorno visual de um ERRO (`pjErro`, `jogos.js:247-249`): vinheta vermelha, tremida e a mensagem. */
export function retornoDeErro(el: Element | null | undefined, msg?: string | null): void {
  vinheta('erro');
  tremer(el);
  if (msg) flutuar(el, msg, 'erro');
}

/** O multiplicador subiu de degrau (`pjHud`, `jogos.js:189-193`): selo, vinheta e o salto do combo. */
export function retornoDeCombo(mult: number, combo: Element | null, mola: string): void {
  selo(`Combo ×${mult}`, '', combo?.closest('.palco-jogo') ?? palcoDaRodada());
  vinheta('combo');
  /* No Sinal o "×2" é um número miúdo na barra: um salto curto, sem girar a letra. */
  if (combo && noSinal() && polido() && !reduz())
    anima(combo, [{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { d: 420, e: mola });
  else if (combo && polido() && !reduz())
    anima(combo, [{ transform: 'scale(1)' }, { transform: 'scale(1.5) rotate(-8deg)' }, { transform: 'scale(1)' }], {
      d: 640,
      e: mola,
    });
}

/**
 * O PULSO DA AJUDA depois de dois erros seguidos (`jogos4.js:129-136`). O protótipo escreveu `$` onde
 * queria `$$` e quebra no segundo erro; aqui vale a intenção: entre as ajudas ainda habilitadas, menos
 * o "+10 s", pulsa primeiro a dica do próprio jogo (a que custa e não é "Ver resposta"); sem ela, a
 * primeira que houver. Devolve o botão que pulsou.
 */
export function chamarAjuda(ajudas: Element | null): HTMLElement | null {
  if (!ajudas) return null;
  const livres = [...ajudas.querySelectorAll<HTMLButtonElement>('.ajuda-jogo:not(:disabled)')].filter(
    (x) => x.dataset.ajuda !== 'tempo',
  );
  const b = livres.find((x) => x.title.startsWith('Conta') && x.dataset.ajuda !== 'resposta') ?? livres[0];
  if (!b) return null;
  b.classList.add('pj-chama');
  window.setTimeout(() => b.classList.remove('pj-chama'), VIDA_DO_PULSO);
  flutuar(b, t('quer uma ajuda?'), '');
  return b;
}

/** Ao sair da rodada nada fica pendurado na tela (`encerrarPartida`, `jogos.js:157`). */
export function limparRetorno(): void {
  if (!noDocumento()) return;
  document.querySelectorAll('.fx-vinheta, .ganho').forEach((x) => x.remove());
}

/* ---- As telas de dentro do Jogar saem como as outras (`prototipo.js:230-252`) -------------------- */

/**
 * A ordem das telas (`prototipo.js:232`): a partida vale −1 (não está nas rotas) e o Jogar, 3. Quem
 * vai para uma tela de ordem menor sai para baixo. A antessala é do app e fica entre as duas.
 */
export const ORDEM_NO_JOGAR = { partida: -1, antessala: -0.5, jogar: 3 } as const;
export type TelaDoJogar = keyof typeof ORDEM_NO_JOGAR;

let vezDaTela = 0;

/**
 * Troca uma tela de dentro do Jogar por outra, com a SAÍDA do protótipo: a de agora some para o lado do
 * destino (150 ms, `ease-out`, 18 px, 0,985, desfoque 5) e só então `trocar` roda. É o `mostrar()` de
 * `prototipo.js:233-252`; a entrada da tela nova continua com `lib/polimento/telas.ts`, que a vê montar.
 *
 * Como lá: mesma tela não sai (recomeçar, próximo jogo), e só a última troca pedida vale. Como em
 * `trocarDeTela`, um relógio de 400 ms garante a troca se o navegador congelar a animação.
 */
export function sairDaTelaDoJogar(de: TelaDoJogar, para: TelaDoJogar, trocar: () => void): void {
  const tela = noDocumento() ? document.querySelector<HTMLElement>('.px-tela') : null;
  const vez = ++vezDaTela;
  if (!tela || !tela.firstElementChild || !polido() || reduz() || de === para) return trocar();
  const dir = ORDEM_NO_JOGAR[para] < ORDEM_NO_JOGAR[de] ? -1 : 1;
  limpar(tela);
  let feito = false;
  /* No Sinal a tela sai curta e sem desfoque (desfocar a janela inteira custa pintura a cada quadro), e o nome do jogo fica
     guardado: a tela que chega o recebe de onde ele estava (`continuidade.ts`). */
  if (noSinal()) guardarNome(tela.querySelector('.st-jogar .st-vi h2, .st-mesa-nome'));
  const saida = anima(
    tela,
    noSinal()
      ? [{ opacity: 0, transform: `translateY(${-8 * dir}px)` }]
      : [{ opacity: 0, transform: `translateY(${-18 * dir}px) scale(0.985)`, filter: 'blur(5px)' }],
    { d: noSinal() ? 120 : 150, e: 'ease-out', fill: 'forwards' },
  );
  const fim = () => {
    if (feito || vez !== vezDaTela) return;
    feito = true;
    anunciarChegada(dir);
    trocar();
    /* Quem solta a tela é a entrada da nova (`telas.ts` cancela esta saída ao vê-la montar). Se nenhuma
       tela nova montar em `.px-tela` (jogo embutido, erro), a de agora reaparece em vez de ficar sumida. */
    window.setTimeout(() => {
      saida.finished.catch(() => undefined);
      saida.cancel();
    }, 600);
  };
  window.setTimeout(fim, 400);
  saida.finished.then(fim, fim);
}
