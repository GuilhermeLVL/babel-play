import { type EpisodioDaHistoria, palavrasDoTrecho, type TrechoDaHistoria } from '../../core/historia/tipos';
import type { Narrador } from './narrador';
import type { Palco } from './palco';

export interface EstadoDoTocador {
  trecho: number;
  /** A última palavra dita (as até ela ficam acesas). */
  palavra: number;
  tocando: boolean;
  /** O áudio não abriu e a história seguiu sem voz. */
  semAudio: boolean;
}

export interface OpcoesDoTocador {
  episodio: EpisodioDaHistoria;
  pasta: string;
  palco: Pick<Palco, 'mostrar' | 'preparar' | 'palavra' | 'ritmo'>;
  narrador: Pick<Narrador, 'falar' | 'calar' | 'adiantar'>;
  comVoz: () => boolean;
  /** `esperando` enquanto a interação do trecho não tem resposta; `respondida` logo depois dela. */
  interacao: () => 'nenhuma' | 'esperando' | 'respondida';
  aoMudar: (e: EstadoDoTocador) => void;
  aoAcabar: () => void;
  esperar?: (ms: number) => Promise<void>;
}

const TUDO = Number.MAX_SAFE_INTEGER;
const esperarDeVerdade = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/**
 * QUEM CONDUZ O EPISÓDIO: troca a cena, manda narrar, espera um instante e segue. Cada ida (tocar, pular, pausar) ganha um
 * número novo; o que sobrou da anterior percebe que ficou velho e para sozinho.
 */
export function criarTocador(o: OpcoesDoTocador) {
  const esperar = o.esperar ?? esperarDeVerdade;
  const trechos = o.episodio.trechos;
  let vez = 0;
  let cena: TrechoDaHistoria | null = null;
  let estado: EstadoDoTocador = { trecho: 0, palavra: -1, tocando: false, semAudio: false };
  const mudar = (p: Partial<EstadoDoTocador>) => {
    estado = { ...estado, ...p };
    o.aoMudar(estado);
  };
  const mesmaCena = (a: TrechoDaHistoria | null, b: TrechoDaHistoria) =>
    !!a && a.cena === b.cena && (b.cena !== 'desenhos' || a === b);
  const gravacao = (i: number) => {
    const v = Object.values(o.episodio.vozes)[0];
    return v ? { url: o.pasta + v.audio[i], tempos: v.tempos[i], volume: v.volume[i] } : undefined;
  };

  async function tocar(de: number): Promise<void> {
    const eu = ++vez;
    o.narrador.calar();
    for (let i = Math.max(0, Math.min(trechos.length - 1, de)); i < trechos.length; i++) {
      const t = trechos[i];
      const muda = !mesmaCena(cena, t);
      const primeira = !trechos.slice(0, i).some((a) => a.cena === t.cena && t.cena !== 'desenhos');
      const comeco = !cena;
      cena = t;
      mudar({ trecho: i, palavra: -1, tocando: true });
      void o.palco.mostrar(t, { muda, primeira });
      const seguinte = trechos[i + 1];
      if (seguinte && !mesmaCena(t, seguinte)) void esperar(1900).then(() => eu === vez && o.palco.preparar(seguinte));
      await esperar(muda ? (comeco ? 1100 : t.cena === 'desenhos' ? 950 : 1500) : 120);
      if (eu !== vez) return;

      const palavras = palavrasDoTrecho(t.en);
      const aoFalar = (n: number) => {
        if (eu !== vez) return;
        mudar({ palavra: n });
        o.palco.palavra(n);
      };
      const grava = o.comVoz() && !estado.semAudio ? gravacao(i) : undefined;
      if (grava && seguinte) o.narrador.adiantar(o.pasta + Object.values(o.episodio.vozes)[0].audio[i + 1]);
      const fim = await o.narrador.falar({ palavras, gravacao: grava, aoFalar });
      if (eu !== vez) return;
      if (fim === 'sem-audio') {
        mudar({ semAudio: true });
        await o.narrador.falar({ palavras, aoFalar });
        if (eu !== vez) return;
      }
      mudar({ palavra: TUDO });
      await esperar(/[.!?][”’)]*$/.test(t.en) ? 620 : 170);
      if (eu !== vez) return;
      /* Interação sem resposta: espera só mais um instante e segue. Ela nunca prende a história. */
      for (let q = 0; q < 11 && o.interacao() === 'esperando'; q++) {
        await esperar(240);
        if (eu !== vez) return;
      }
      if (o.interacao() === 'respondida') await esperar(700);
      if (eu !== vez) return;
    }
    mudar({ tocando: false });
    o.palco.ritmo(false);
    o.aoAcabar();
  }

  return {
    tocar: (de = estado.trecho) => tocar(de),
    pausar() {
      vez++;
      o.narrador.calar();
      o.palco.ritmo(false);
      mudar({ tocando: false });
    },
    /** Sai de cena sem avisar ninguém. */
    encerrar() {
      vez++;
      o.narrador.calar();
    },
    /** A janela mudou de tamanho: monta a cena de novo no lugar. */
    refazer() {
      if (cena) void o.palco.mostrar(cena, { muda: true, primeira: false, ms: 700 });
    },
  };
}
export type Tocador = ReturnType<typeof criarTocador>;
