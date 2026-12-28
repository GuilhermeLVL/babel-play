/**
 * OS NÚMEROS DO FIM DE UMA RODADA SOBEM, um depois do outro, até o valor de verdade.
 *
 * O nó de texto é o do React: só o conteúdo dele muda, e no fim (ou se a tela sair no meio) volta exatamente ao que o React
 * escreveu. Enquanto conta, a caixa fica com a largura do valor final: sem isso a fileira centralizada andava a cada algarismo.
 */
import { polido, reduz } from './base';

const SUBIDA_MS = 620;
const ENTRE_NUMEROS_MS = 90;
/** Contar de 0 a 3 não é subir, é piscar: abaixo disto o número só aparece. */
const VALE_CONTAR = 5;

interface NumeroNoTexto {
  antes: string;
  valor: number;
  depois: string;
}
/** "194", "88%", "7 de 8", "×3": o primeiro número e o que vem em volta. Hora ("0:22") e milhar escrito não contam. */
export function numeroNoTexto(texto: string): NumeroNoTexto | null {
  const m = /^(\D*)(\d+)(.*)$/s.exec(texto);
  if (!m || /^[.,:\u00a0\u202f]\d/.test(m[3])) return null;
  const valor = Number(m[2]);
  return valor < VALE_CONTAR ? null : { antes: m[1], valor, depois: m[3] };
}

/** Quanto do valor se mostra em `p` (0 a 1): começa depressa e pousa devagar, sem passar do ponto. */
export const quantoSubiu = (valor: number, p: number): number =>
  p >= 1 ? valor : p <= 0 ? 0 : Math.round(valor * (1 - Math.pow(1 - p, 3)));

/** Sobe os números de `nos`. Devolve como parar: todos ficam no valor final. */
export function subirNumeros(nos: Iterable<HTMLElement>): () => void {
  if (!polido() || reduz()) return () => undefined;
  const lista: { el: HTMLElement; no: Text; final: string; n: NumeroNoTexto; largura: string }[] = [];
  for (const el of nos) {
    const no = el.childNodes.length === 1 ? el.firstChild : null;
    if (!(no instanceof Text)) continue;
    const n = numeroNoTexto(no.data);
    if (n) lista.push({ el, no, final: no.data, n, largura: el.style.minWidth });
  }
  if (!lista.length) return () => undefined;
  /* primeiro todas as medidas, depois todas as escritas */
  const larguras = lista.map((x) => x.el.offsetWidth);
  const escrever = (x: (typeof lista)[number], v: number) => (x.no.data = `${x.n.antes}${v}${x.n.depois}`);
  lista.forEach((x, i) => {
    x.el.style.minWidth = `${larguras[i]}px`;
    escrever(x, 0);
  });
  const t0 = performance.now();
  let quadro = 0;
  const parar = () => {
    cancelAnimationFrame(quadro);
    for (const x of lista) {
      x.no.data = x.final;
      x.el.style.minWidth = x.largura;
    }
  };
  const passo = (t: number) => {
    let falta = false;
    lista.forEach((x, i) => {
      const p = (t - t0 - i * ENTRE_NUMEROS_MS) / SUBIDA_MS;
      if (p < 1) falta = true;
      escrever(x, quantoSubiu(x.n.valor, p));
    });
    if (falta) quadro = requestAnimationFrame(passo);
    else parar();
  };
  quadro = requestAnimationFrame(passo);
  return parar;
}
