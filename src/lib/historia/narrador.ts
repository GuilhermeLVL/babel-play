import { palavraNoTempo, temposDeLeitura, volumeNoTempo } from '../../core/historia/relogio';
import type { VozDoEpisodio } from '../../core/historia/tipos';

export interface FalaDaHistoria {
  palavras: string[];
  /** Ausente = sem voz: o texto anda no ritmo de quem lê. */
  gravacao?: { url: string; tempos: VozDoEpisodio['tempos'][number]; volume: string };
  aoFalar: (palavra: number) => void;
}
export type FimDaFala = 'fim' | 'parou' | 'sem-audio';

/**
 * A VOZ DA HISTÓRIA. O relógio é o do próprio áudio (`currentTime`), então as palavras e as partículas nunca se adiantam
 * nem ficam para trás quando a rede engasga. Uma fala por vez: começar outra encerra a anterior.
 */
export function criarNarrador() {
  const audio = new Audio();
  audio.preload = 'auto';
  const proximo = new Audio();
  proximo.preload = 'auto';
  let parar: (() => void) | null = null;
  let volume = 0;

  return {
    /** O volume da voz agora (0 a 1), para as partículas. */
    volume: () => volume,
    adiantar(url: string) {
      if (proximo.src !== new URL(url, location.href).href) proximo.src = url;
    },
    calar() {
      parar?.();
    },
    falar({ palavras, gravacao, aoFalar }: FalaDaHistoria): Promise<FimDaFala> {
      parar?.();
      return new Promise((ok) => {
        const tempos = gravacao?.tempos ?? temposDeLeitura(palavras);
        const inicio = performance.now();
        let quadro = 0;
        let limite = 0;
        let dita = -1;
        let feito = false;
        const acabar = (como: FimDaFala) => {
          if (feito) return;
          feito = true;
          cancelAnimationFrame(quadro);
          clearTimeout(limite);
          audio.onended = audio.onerror = null;
          if (gravacao) audio.pause();
          volume = 0;
          parar = null;
          ok(como);
        };
        parar = () => acabar('parou');
        const passo = () => {
          const t = gravacao ? audio.currentTime : (performance.now() - inicio) / 1000;
          const ate = palavraNoTempo(tempos.palavras, t);
          while (dita < ate) aoFalar(++dita);
          volume = gravacao ? volumeNoTempo(gravacao.volume, t) : 0;
          if (!gravacao && t >= tempos.dura) return acabar('fim');
          quadro = requestAnimationFrame(passo);
        };
        if (!gravacao) {
          passo();
          return;
        }
        audio.onended = () => acabar('fim');
        audio.onerror = () => acabar('sem-audio');
        audio.src = gravacao.url;
        /* A rede parou no meio: não deixa a história presa num trecho. */
        limite = window.setTimeout(() => acabar('sem-audio'), (tempos.dura + 20) * 1000);
        audio.play().then(
          () => !feito && passo(),
          () => acabar('sem-audio'),
        );
      });
    },
    encerrar() {
      parar?.();
      audio.removeAttribute('src');
      proximo.removeAttribute('src');
    },
  };
}
export type Narrador = ReturnType<typeof criarNarrador>;
