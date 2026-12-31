import React, { type ReactNode, type RefObject, useCallback, useEffect, useMemo, useRef } from 'react';

import type { OpcaoDe, PecaDoJeito, Pecas } from '../../../core/sinal/jeitoDoTema';
import { burstFromElement } from '../../../lib/effects';
import { t } from '../../../lib/i18n';
import type { Linha } from '../../../lib/leitor/caminhoDoDestaque';
import {
  contarPalavras,
  desenharFraseNarrada,
  desenharVoz,
  duracaoDaFala,
  palavrasDoTrecho,
} from '../../../lib/leitor/destaqueDaVoz';
import { apagarDestaque } from '../../../lib/leitor/movimentoDoLeitor';
import { entrarLinhaALinha, quadrosDaVirada } from '../../../lib/leitor/viradaDaPagina';
import { chegarTela, duracaoDaTela } from '../../../lib/movimento/entradaDaTela';
import { levarMarca } from '../../../lib/movimento/marcaDoMenu';
import { movimentoReduzido } from '../../../lib/movimento/reduzido';
import { CURVA } from '../../../lib/movimento/tempos';
import { viajarMarca } from '../../../lib/movimento/viagemDaMarca';
import { anima, limpar } from '../../../lib/polimento/base';
import { responderNaPeca } from '../../../lib/polimento/resposta';
import { levarCarta } from '../../../lib/polimento/rodadaSinal';
import { jeitoAgora } from '../../../lib/sinal/gosto';
import { zoomDoCorpo } from '../../../lib/zoomDoCorpo';

/**
 * AS PRÉVIAS DE "MONTE O SEU": cada peça numa maquete pequena, movida pelas MESMAS funções do app (nada é imitado aqui). Toca uma
 * vez ao escolher e de novo quando a pessoa pede: nenhuma fica em laço.
 */
type ComPrevia = Exclude<PecaDoJeito, 'transformacao' | 'grao'>;
export const temPrevia = (p: PecaDoJeito): p is ComPrevia => p !== 'transformacao' && p !== 'grao';

/** O roteiro de uma prévia. `espera` morre com ela: trocar de opção no meio não deixa duas tocando. */
type Tocar = (caixa: HTMLElement, espera: (ms: number) => Promise<void>) => Promise<void>;
class Trocou extends Error {}

const um = <T extends HTMLElement = HTMLElement>(r: ParentNode, s: string) => r.querySelector<T>(s)!;

const tela =
  (jeito: OpcaoDe<'tela'>): Tocar =>
  async (caixa, espera) => {
    const [a, b] = [um(caixa, '[data-a]'), um(caixa, '[data-b]')];
    const { passo } = jeitoAgora();
    const r = um(caixa, '[data-tocada]').getBoundingClientRect();
    const toque = { x: r.left + r.width / 2, y: r.top + r.height / 2, caixa: r };
    a.hidden = false;
    b.hidden = true;
    for (const lado of [1, -1] as const) {
      await espera(lado > 0 ? 500 : 900);
      a.hidden = lado > 0;
      b.hidden = lado < 0;
      chegarTela(lado > 0 ? b : a, jeito, passo, { lado, toque, passo: `translateX(${10 * lado}px)` });
      await espera(duracaoDaTela(jeito, passo));
    }
  };

const marca =
  (jeito: OpcaoDe<'marca'>): Tocar =>
  async (caixa, espera) => {
    const nav = um(caixa, '.s-nav');
    const nomes = [...nav.querySelectorAll<HTMLElement>('button')];
    for (const i of [2, 1, 0]) {
      await espera(480);
      levarMarca(nav, nomes[i], true, (...a) => viajarMarca(jeito, ...a));
    }
  };

const resposta =
  (jeito: OpcaoDe<'resposta'>): Tocar =>
  async (caixa, espera) => {
    const peca = um(caixa, '.st-monte-palavra');
    const legenda = um(caixa, 'small');
    for (const certo of [true, false]) {
      legenda.textContent = certo ? t('resposta certa') : t('resposta errada');
      await espera(certo ? 260 : 560);
      responderNaPeca(peca, certo, jeito);
      if (certo && jeito === 'respingo') burstFromElement(peca, 'xp');
      await espera(700);
    }
  };

const PALAVRAS = ['borrow', 'bridge', 'whisper'];
const carta =
  (jeito: OpcaoDe<'carta'>): Tocar =>
  async (caixa, espera) => {
    const mesa = um(caixa, '.st-monte-mesa');
    const [frente, conta] = [um(mesa, 'b'), um(caixa, 'small')];
    frente.textContent = PALAVRAS[0];
    conta.textContent = '3';
    for (const lado of [1, -1] as const) {
      await espera(520);
      const sai = frente.cloneNode(true) as HTMLElement;
      sai.classList.add('sai');
      mesa.append(sai);
      frente.textContent = PALAVRAS[lado > 0 ? 1 : 2];
      anima(frente, [{ transform: 'translateY(8px) scale(.95)' }, { transform: 'none' }], { d: 300, e: CURVA.move });
      void levarCarta(sai, jeito, lado, conta).then(() => sai.remove());
      await espera(320);
      conta.textContent = lado > 0 ? '2' : '1';
    }
  };

const narracao =
  (jeito: OpcaoDe<'narracao'>): Tocar =>
  async (caixa, espera) => {
    const svg = um(caixa, 'svg') as unknown as SVGElement;
    svg.replaceChildren();
    const cor = getComputedStyle(caixa);
    const [acento, fundo] = [cor.getPropertyValue('--accent').trim(), cor.backgroundColor];
    const z = zoomDoCorpo();
    const dentro = <T extends Linha>(l: T, r: DOMRect): T => ({
      ...l,
      x: (l.x - r.left) / z,
      y: (l.y - r.top) / z,
      w: l.w / z,
      h: l.h / z,
    });
    let antes: Linha[] = [];
    let desenho: SVGElement | null = null;
    for (const frase of caixa.querySelectorAll('span')) {
      const alcance = document.createRange();
      alcance.selectNodeContents(frase);
      const r = svg.getBoundingClientRect();
      const linhas = [...alcance.getClientRects()].map((l) =>
        dentro({ x: l.left, y: l.top, w: l.width, h: l.height }, r),
      );
      const palavras = palavrasDoTrecho(alcance).map((p) => dentro(p, r));
      const ms = duracaoDaFala(frase.textContent?.length ?? 0, 1);
      if (desenho) {
        desenho.remove();
        apagarDestaque(svg, desenho);
      }
      if (jeito === 'desenrola') {
        const rects = linhas.map((l) => ({ left: l.x, top: l.y, width: l.w, height: l.h }) as DOMRect);
        desenho = desenharFraseNarrada(rects, { cor: acento, opacidade: 0.25, antes, aoDesenhar: () => undefined });
        svg.append(desenho);
        await espera(ms);
      } else {
        const voz = desenharVoz(linhas, { jeito, cor: acento, fundo, palavras });
        desenho = voz.g;
        svg.append(desenho);
        const conta = contarPalavras(palavras, voz.palavra);
        voz.comecou(ms);
        conta.comecou(ms);
        await espera(ms).finally(conta.parar);
      }
      antes = linhas;
    }
  };

const pagina =
  (jeito: OpcaoDe<'pagina'>): Tocar =>
  async (caixa, espera) => {
    const [a, b] = [um(caixa, '[data-a]'), um(caixa, '[data-b]')];
    b.hidden = true;
    for (const sentido of [1, -1] as const) {
      await espera(sentido > 0 ? 500 : 700);
      const [velha, nova] = sentido > 0 ? [a, b] : [b, a];
      nova.hidden = false;
      if (jeito === 'folha' || jeito === 'pilha') {
        const q = quadrosDaVirada(jeito, sentido, 1);
        velha.style.zIndex = q.porCima === 'velha' ? '1' : '0';
        nova.style.zIndex = q.porCima === 'nova' ? '1' : '0';
        for (const [el, f] of [
          [velha, q.velha],
          [nova, q.nova],
        ] as const)
          anima(el, f.quadros, { d: f.ms, e: f.curva, fill: 'both' });
        await espera(q.nova.ms);
        limpar(velha);
        limpar(nova);
      } else if (jeito === 'linhas') {
        entrarLinhaALinha([...nova.children], sentido);
      } else {
        const anda = (de: number, ate: number) => [
          { transform: `translateX(${de}%)` },
          { transform: `translateX(${ate}%)` },
        ];
        anima(velha, anda(0, -100 * sentido), { d: 300, e: 'ease-out', fill: 'both' });
        anima(nova, anda(100 * sentido, 0), { d: 300, e: 'ease-out' });
        await espera(300);
        limpar(velha);
      }
      velha.hidden = true;
    }
  };

const TOCAR: { [P in ComPrevia]: (valor: Pecas[P]) => Tocar } = { tela, marca, resposta, carta, narracao, pagina };

const linhas = (n: number) => Array.from({ length: n }, (_, i) => <i key={i} />);
/* Texto de amostra em inglês, como o que se estuda: não é da interface e não se traduz. */
const MAQUETES: Record<ComPrevia, ReactNode> = {
  tela: (
    <div className="st-monte-tela">
      <div data-a className="estante">
        <i />
        <i data-tocada />
        <i />
        <i />
      </div>
      <div data-b className="ficha" hidden>
        <b lang="en">Alice in Wonderland</b>
        {linhas(3)}
      </div>
    </div>
  ),
  marca: (
    <div className="s-nav">
      {['Início', 'Livros', 'Cartões'].map((n, i) => (
        <button key={n} type="button" tabIndex={-1} ref={(b) => void (i || b?.setAttribute('aria-current', 'page'))}>
          {t(n)}
        </button>
      ))}
    </div>
  ),
  resposta: (
    <>
      <b className="st-monte-palavra" lang="en">
        bridge
      </b>
      <small />
    </>
  ),
  carta: (
    <>
      <div className="st-monte-mesa" lang="en">
        <u />
        <b>{PALAVRAS[0]}</b>
      </div>
      <small>3</small>
    </>
  ),
  narracao: (
    <p lang="en">
      <span>The rabbit took a watch out of its pocket.</span> <span>Then it hurried on.</span>
      <svg aria-hidden />
    </p>
  ),
  pagina: (
    <div className="st-monte-livro" lang="en">
      <div data-a>
        <b>Down the Rabbit-Hole</b>
        {linhas(5)}
      </div>
      <div data-b hidden>
        <b>The Pool of Tears</b>
        {linhas(5)}
      </div>
    </div>
  ),
};

function useTocar(caixa: RefObject<HTMLElement | null>, tocar: Tocar) {
  const vez = useRef(0);
  const comecar = useCallback(() => {
    const eu = ++vez.current;
    const el = caixa.current;
    if (!el || movimentoReduzido()) return;
    const espera = (ms: number) =>
      new Promise<void>((ok, nao) =>
        window.setTimeout(() => (eu === vez.current && el.isConnected ? ok() : nao(new Trocou())), ms),
      );
    tocar(el, espera).catch((e: unknown) => {
      if (!(e instanceof Trocou)) throw e;
    });
  }, [caixa, tocar]);
  useEffect(() => {
    comecar();
    const v = vez;
    return () => void v.current++;
  }, [comecar]);
  return comecar;
}

function Palco({ peca, tocar }: { peca: ComPrevia; tocar: Tocar }) {
  const caixa = useRef<HTMLDivElement>(null);
  const deNovo = useTocar(caixa, tocar);
  return (
    <div className="st-previa" data-previa={peca}>
      {/* a maquete é um desenho: nada nela se toca, e quem lê com leitor de tela tem a descrição embaixo */}
      <div ref={caixa} className="st-previa-caixa" aria-hidden inert>
        {MAQUETES[peca]}
      </div>
      <button type="button" className="st-lk" onClick={deNovo}>
        {t('Ver de novo')}
      </button>
    </div>
  );
}

export default function PreviaDoJeito({ peca, valor }: { peca: ComPrevia; valor: string }) {
  const tocar = useMemo(() => (TOCAR[peca] as (v: string) => Tocar)(valor), [peca, valor]);
  /* outra opção, outra maquete: a de antes pode ter parado no meio */
  return <Palco key={valor} peca={peca} tocar={tocar} />;
}
